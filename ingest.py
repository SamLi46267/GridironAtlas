import argparse
import csv
import datetime as dt
import gzip
import io
import json
import sqlite3
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "local"
DB = DATA / "atlas.sqlite"
BASE = "https://github.com/nflverse/nflverse-data/releases/download/"
STATS = "games attempts passing_yards passing_tds passing_interceptions carries rushing_yards rushing_tds receptions targets receiving_yards receiving_tds def_tackles_solo def_sacks def_interceptions def_pass_defended fg_made fg_att pt_att pt_yards kickoffs kickoff_returns kickoff_return_yards punt_returns punt_return_yards".split()
FIELDS = {
    "weekly_rosters": "gsis_id team pfr_id full_name position birth_date weeks active",
    "schedules": "season week home_team away_team",
    "rosters": "season team position depth_chart_position jersey_number status full_name birth_date height weight college gsis_id pfr_id esb_id smart_id years_exp",
    "players": "gsis_id display_name esb_id pfr_id birth_date position draft_year draft_round draft_pick draft_team headshot",
    "stats_player": "player_id recent_team " + " ".join(STATS),
    "draft_picks": "season round pick team gsis_id pfr_player_id pfr_player_name position college",
    "combine": "season player_name school pos ht wt forty bench vertical broad_jump cone shuttle pfr_id",
    "snap_counts": "gsis_id pfr_player_id game_type offense_snaps defense_snaps st_snaps game_id",
    "depth_charts": "dt team player_name gsis_id pos_grp pos_abb pos_slot pos_rank",
}


def number(value):
    return float(value) if value and value not in ("NA", "NaN") else None


def sources(end):
    for year in range(1991, end + 1):
        yield f"rosters/roster_{year}"
        if year >= 1999:
            yield f"stats_player/stats_player_reg_{year}"
        if year >= 2002:
            yield f"weekly_rosters/roster_weekly_{year}"
        if year >= 2012:
            yield f"snap_counts/snap_counts_new_{year}"
    yield "schedules/games"
    yield "players/players"
    yield "draft_picks/draft_picks"
    yield "combine/combine"
    yield f"depth_charts/depth_charts_{end}"


def extract(tag, stream):
    reader = csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))
    fields = FIELDS[tag].split()
    if not reader.fieldnames or fields[0] not in reader.fieldnames:
        raise ValueError(f"Unexpected {tag} header: {reader.fieldnames}")
    if tag == "schedules":
        return [[row[field] for field in fields] for row in reader if row["game_type"] == "REG"
                and row["home_score"] and row["away_score"]]
    if tag == "weekly_rosters":
        weekly = {}
        for row in reader:
            if row["game_type"] != "REG":
                continue
            key = (row["team"], row["gsis_id"] or row["pfr_id"] or (row["full_name"], row["birth_date"]))
            if key not in weekly:
                weekly[key] = [row[field] for field in fields[:-2]] + [[], []]
            weekly[key][-2].append(int(row["week"]))
            if row["status"] == "ACT":
                weekly[key][-1].append(int(row["week"]))
        return list(weekly.values())
    if tag == "snap_counts":
        totals = defaultdict(lambda: [0, 0, 0, 0])
        for row in reader:
            if row["game_type"] != "REG":
                continue
            key = row.get("gsis_id") or ("pfr:" + row["pfr_player_id"] if row.get("pfr_player_id") else "")
            if key:
                counts = totals[key]
                counts[0] += 1
                for index, stat in enumerate(fields[3:6], 1):
                    counts[index] += int(number(row[stat]) or 0)
        return list(totals.items())
    if tag == "depth_charts":
        latest = {}
        for row in reader:
            team = row["team"]
            if team not in latest or row["dt"] > latest[team][0]:
                latest[team] = (row["dt"], [])
            if row["dt"] == latest[team][0]:
                latest[team][1].append([row.get(field) or "" for field in fields])
        return [item for stamp, rows in latest.values() for item in rows]
    return [[row.get(field) or "" for field in fields] for row in reader]


def fetch(source):
    tag = source.split("/")[0]
    suffixes = [".csv"] if tag in ("rosters", "snap_counts", "stats_player") else [".csv.gz", ".csv"]
    for suffix in suffixes:
        for attempt in range(3):
            url = BASE + source + suffix
            try:
                with urlopen(Request(url, headers={"User-Agent": "GridironAtlas/1.0"}), timeout=75) as response:
                    rows = extract(tag, gzip.GzipFile(fileobj=response) if suffix.endswith("gz") else response)
                if not rows:
                    raise ValueError(f"Empty {source}")
                return (source, url, dt.datetime.now(dt.timezone.utc).isoformat(), len(rows),
                        json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
            except HTTPError as error:
                if error.code == 404:
                    if suffix != suffixes[-1]:
                        break
                    if tag == "snap_counts":
                        print("No snap file:", source, flush=True)
                        return None
                    raise
                if attempt == 2:
                    raise
            except (OSError, EOFError):
                if attempt == 2:
                    raise
            time.sleep(2 ** attempt)


def load(connection, source):
    result = connection.execute("select payload from feeds where source=?", (source,)).fetchone()
    if not result:
        return []
    rows = json.loads(result[0])
    tag = source.split("/")[0]
    if tag == "snap_counts":
        return rows
    fields = FIELDS[tag].split()
    return [dict(zip(fields, row, strict=True)) for row in rows]


def refresh(end, update):
    DATA.mkdir(exist_ok=True)
    with sqlite3.connect(DB) as conn:
        conn.execute("create table if not exists feeds (source text primary key, url text, fetched text, count integer, payload text)")
        existing = {row[0] for row in conn.execute("select source from feeds")}
        if "players/players" in existing:
            columns = conn.execute("select json_array_length(payload, '$[0]') from feeds where source='players/players'").fetchone()[0]
            if columns != len(FIELDS["players"].split()):
                existing.remove("players/players")
        pending = [source for source in sources(end) if source not in existing or
                   (update and (not source[-4:].isdigit() or int(source[-4:]) >= end - 1))]
        with ThreadPoolExecutor(2) as pool:
            for result in pool.map(fetch, pending):
                if result:
                    conn.execute("insert or replace into feeds values(?,?,?,?,?)", result)
                    conn.commit()
                    print(result[0], result[3], flush=True)
        print(conn.execute("select count(*),sum(count) from feeds").fetchone())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--through", type=int, default=2026)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    refresh(args.through, args.refresh)
