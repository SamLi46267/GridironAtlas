import argparse
import csv
import datetime as dt
import gzip
import io
import json
import math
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
CORE_STATS = (
    "games attempts passing_yards passing_tds passing_interceptions carries rushing_yards rushing_tds "
    "receptions targets receiving_yards receiving_tds def_tackles_solo def_sacks def_interceptions "
    "def_pass_defended fg_made fg_att pt_att pt_yards kickoffs kickoff_returns kickoff_return_yards "
    "punt_returns punt_return_yards"
).split()
EXTRA_STATS = (
    "completions sacks_suffered passing_air_yards passing_yards_after_catch passing_first_downs "
    "passing_epa passing_cpoe pacr passing_20 passing_40 "
    "rushing_first_downs rushing_epa rushing_fumbles_lost rushing_10 rushing_20 "
    "receiving_air_yards receiving_yards_after_catch receiving_first_downs receiving_epa racr "
    "target_share air_yards_share wopr receiving_20 receiving_40 "
    "def_tackles_with_assist def_tackles_for_loss def_qb_hits def_fumbles_forced def_tds "
    "fg_long fg_made_0_19 fg_made_20_29 fg_made_30_39 fg_made_40_49 fg_made_50_59 fg_made_60_ "
    "fg_missed_0_19 fg_missed_20_29 fg_missed_30_39 fg_missed_40_49 fg_missed_50_59 fg_missed_60_ "
    "pat_made pat_att gwfg_made pt_inside_20 pt_net_yards fantasy_points_ppr"
).split()
STATS = CORE_STATS + EXTRA_STATS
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
    "nextgen_stats/ngs_passing": "season player_gsis_id team_abbr avg_time_to_throw avg_intended_air_yards avg_completed_air_yards aggressiveness completion_percentage_above_expectation avg_air_yards_to_sticks",
    "nextgen_stats/ngs_rushing": "season player_gsis_id team_abbr efficiency percent_attempts_gte_eight_defenders avg_time_to_los rush_yards_over_expected_per_att rush_pct_over_expected",
    "nextgen_stats/ngs_receiving": "season player_gsis_id team_abbr avg_cushion avg_separation avg_intended_air_yards percent_share_of_intended_air_yards avg_yac_above_expectation",
    "pfr_advstats/advstats_season_pass": "season pfr_id team pocket_time pressure_pct on_tgt_pct bad_throw_pct drop_pct pa_pass_att rpo_plays scrambles",
    "pfr_advstats/advstats_season_rush": "season pfr_id tm ybc_att yac_att brk_tkl",
    "pfr_advstats/advstats_season_rec": "season pfr_id tm adot ybc_r yac_r brk_tkl drop_percent rat",
    "pfr_advstats/advstats_season_def": "season pfr_id tm prss hrry qbkd bltz tgt cmp_percent yds_tgt rat m_tkl_percent bats",
    "contracts": "gsis_id year_signed years value apy guaranteed apy_cap_pct is_active",
}


def schema_key(source):
    return source if source in FIELDS else source.split("/")[0]


def number(value):
    if value is None or value == "":
        return None
    text = str(value).strip().rstrip("%")
    if not text or text in ("NA", "NaN", "nan", "Inf", "-Inf", "inf", "-inf"):
        return None
    try:
        out = float(text)
    except ValueError:
        return None
    return out if math.isfinite(out) else None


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
    yield "nextgen_stats/ngs_passing"
    yield "nextgen_stats/ngs_rushing"
    yield "nextgen_stats/ngs_receiving"
    yield "pfr_advstats/advstats_season_pass"
    yield "pfr_advstats/advstats_season_rush"
    yield "pfr_advstats/advstats_season_rec"
    yield "pfr_advstats/advstats_season_def"
    yield "contracts/historical_contracts"


def extract(source, stream):
    reader = csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))
    key = schema_key(source)
    tag = source.split("/")[0]
    fields = FIELDS[key].split()
    if not reader.fieldnames or fields[0] not in reader.fieldnames:
        raise ValueError(f"Unexpected {source} header: {reader.fieldnames}")
    if tag == "schedules":
        return [[row[field] for field in fields] for row in reader if row["game_type"] == "REG"
                and row["home_score"] and row["away_score"]]
    if tag == "weekly_rosters":
        weekly = {}
        for row in reader:
            if row["game_type"] != "REG":
                continue
            item_key = (row["team"], row["gsis_id"] or row["pfr_id"] or (row["full_name"], row["birth_date"]))
            if item_key not in weekly:
                weekly[item_key] = [row[field] for field in fields[:-2]] + [[], []]
            weekly[item_key][-2].append(int(row["week"]))
            if row["status"] == "ACT":
                weekly[item_key][-1].append(int(row["week"]))
        return list(weekly.values())
    if tag == "snap_counts":
        totals = defaultdict(lambda: [0, 0, 0, 0])
        for row in reader:
            if row["game_type"] != "REG":
                continue
            item_key = row.get("gsis_id") or ("pfr:" + row["pfr_player_id"] if row.get("pfr_player_id") else "")
            if item_key:
                counts = totals[item_key]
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
    if tag == "nextgen_stats":
        return [[row.get(field) or "" for field in fields] for row in reader
                if row.get("season_type") == "REG" and row.get("week") == "0"]
    if tag == "contracts":
        return [[row.get(field) or "" for field in fields] for row in reader if row.get("gsis_id")]
    return [[row.get(field) or "" for field in fields] for row in reader]


def fetch(source):
    tag = source.split("/")[0]
    suffixes = [".csv"] if tag in ("rosters", "snap_counts", "stats_player", "pfr_advstats") else [".csv.gz", ".csv"]
    for suffix in suffixes:
        for attempt in range(3):
            url = BASE + source + suffix
            try:
                with urlopen(Request(url, headers={"User-Agent": "GridironAtlas/1.0"}), timeout=75) as response:
                    rows = extract(source, gzip.GzipFile(fileobj=response) if suffix.endswith("gz") else response)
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
    key = schema_key(source)
    if key == "snap_counts":
        return rows
    fields = FIELDS[key].split()
    return [dict(zip(fields, row, strict=True)) for row in rows]


def refresh(end, update):
    DATA.mkdir(exist_ok=True)
    with sqlite3.connect(DB) as conn:
        conn.execute("create table if not exists feeds (source text primary key, url text, fetched text, count integer, payload text)")
        existing = {row[0] for row in conn.execute("select source from feeds")}
        for source in list(existing):
            key = schema_key(source)
            if key not in FIELDS or key == "snap_counts":
                continue
            expected = len(FIELDS[key].split())
            row = conn.execute("select json_array_length(payload, '$[0]') from feeds where source=?", (source,)).fetchone()
            if not row or row[0] != expected:
                existing.remove(source)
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
