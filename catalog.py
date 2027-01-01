import json
import re
import sqlite3
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from hashlib import sha256
from ingest import DB, ROOT, STATS, load, number

SITE = ROOT / "site" / "data"
ROLES = {
    "QB": ("passing_yards", 4000), "RB": ("rushing_yards", 1100), "FB": ("rushing_yards", 120),
    "WR": ("receiving_yards", 1050), "TE": ("receiving_yards", 800),
    "OT": ("roster", 1), "G": ("roster", 1), "C": ("roster", 1), "OL": ("roster", 1),
    "EDGE": ("def_sacks", 10), "DT": ("def_sacks", 6), "DL": ("def_sacks", 8),
    "LB": ("def_tackles_solo", 80), "CB": ("def_pass_defended", 12),
    "S": ("def_tackles_solo", 65), "DB": ("def_tackles_solo", 50),
    "K": ("fg_made", 30), "P": ("pt_yards", 3700), "LS": ("roster", 1),
    "KR": ("kickoff_return_yards", 650), "PR": ("punt_return_yards", 320),
    "ST": ("roster", 1), "OTHER": ("roster", 1)
}


def season_tiers(roster, bios):
    cohorts = defaultdict(list)
    metrics = {metric for metric, scale in ROLES.values()} | {"offense_snaps", "defense_snaps", "st_snaps", "appearances", "games", "active_weeks"}
    for history in roster.values():
        for row in history:
            for metric, value in row["stats"].items():
                if metric in metrics:
                    cohorts[row["year"], row["pos"], metric].append(value)
    for values in cohorts.values():
        values.sort()
    for key, history in roster.items():
        for row in history:
            pos, stats = row["pos"], row["stats"]
            production = ROLES[pos][0]
            snaps = ("offense_snaps",) if pos in ("QB", "RB", "FB", "WR", "TE", "OT", "G", "C", "OL") else (
                ("st_snaps",) if pos in ("K", "P", "LS", "KR", "PR", "ST") else ("defense_snaps",) if pos != "OTHER" else ())
            row["tier"] = dict(level=0)
            for metric in (production, *snaps, "appearances", "games", "active_weeks"):
                values = cohorts.get((row["year"], pos, metric), ())
                if metric not in stats or len(values) < 12:
                    continue
                amount = stats[metric]
                percentile = (bisect_left(values, amount) + bisect_right(values, amount)) * 50 / len(values)
                games = max(stats.get("games", 0), stats.get("appearances", 0), stats.get("active_weeks", 0))
                limited = games < 6
                if metric == production:
                    if values[-1] <= 0:
                        continue
                    level = 1 if amount <= 0 else 5 if percentile >= 95 else 4 if percentile >= 85 else 3 if percentile >= 70 else 2 if percentile >= 45 else 1
                    if limited:
                        level = min(level, 2)
                else:
                    level = 2 if amount > 0 and (percentile >= 50 or metric in ("games", "appearances", "active_weeks") and amount >= 8) else 1
                row["tier"] = dict(level=level, basis=metric, percentile=round(percentile, 1), peers=len(values),
                                   workload=metric != production, limited=limited)
                if row is history[0] and (row["year"] > 1991 or bios[key].get("draft") == 1991) and games > 0:
                    row["tier"]["rookie"] = 1 if level == 5 else 2 if level >= 3 else 3 if level == 2 else 4 if percentile >= 30 and not limited else 5
                break


ALIASES = {
    "HB": "RB", "TB": "RB", "T": "OT", "LT": "OT", "RT": "OT", "OG": "G", "LG": "G", "RG": "G",
    "OC": "C", "DE": "EDGE", "LDE": "EDGE", "RDE": "EDGE", "NT": "DT", "IDL": "DT",
    "ILB": "LB", "MLB": "LB", "OLB": "LB", "FS": "S", "SS": "S", "SAF": "S", "PK": "K",
    "LWR": "WR", "RWR": "WR", "SPEC": "ST", "FB/RB": "FB", "LS/TE": "LS", "LNG": "LS",
}
ACTIVE = {"ACT", "RES", "INA", "PUP", "DEV", "EXE", "SUS"}
TEAM_CODES = {"ARZ": "ARI", "BLT": "BAL", "CLV": "CLE", "HST": "HOU", "SL": "STL"}


def role(*positions):
    for raw in positions:
        value = ALIASES.get(raw, raw)
        if value in ROLES:
            return value
    return "OTHER"


def save(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")), encoding="utf-8")


def fallback(row):
    signature = (row["full_name"].strip().lower(), row["birth_date"])
    if not signature[1]:
        signature += (row["team"], row["season"])
    return "unknown-" + sha256(repr(signature).encode()).hexdigest()[:16]


def workloads(conn, year, schedule, pfr, groups):
    if year < 2002:
        return {}
    weekly = load(conn, f"weekly_rosters/roster_weekly_{year}")
    if not weekly or not schedule:
        raise ValueError(f"Missing schedule or roster weeks for {year}")
    active = defaultdict(set)
    alternative = defaultdict(set)
    for key, entries in groups.items():
        for entry in entries:
            if not entry["gsis_id"]:
                alternative[fallback(entry)].add(key)
    for row in weekly:
        team = TEAM_CODES.get(row["team"], row["team"])
        games = schedule[team]
        if not games:
            raise ValueError(f"Unknown schedule for {team} in {year}")
        if games.intersection(row["weeks"]):
            key = row["gsis_id"] or pfr.get(row["pfr_id"])
            if not key:
                signature = fallback({**row, "season": str(year), "team": team})
                candidates = alternative[signature]
                key = next(iter(candidates)) if len(candidates) == 1 else signature
            active[key].update(games.intersection(row["active"]))
    return {key: len(weeks) for key, weeks in active.items()}


def catalog():
    with sqlite3.connect(DB) as conn:
        feeds = conn.execute("select source,url,count,fetched from feeds order by source").fetchall()
        end = max(int(name[-4:]) for name, *_ in feeds if name.startswith("rosters/"))
        players = {row["gsis_id"]: row for row in load(conn, "players/players") if row["gsis_id"]}
        pfr = {row["pfr_id"]: key for key, row in players.items() if row["pfr_id"]}
        schedule = defaultdict(lambda: defaultdict(set))
        for game in load(conn, "schedules/games"):
            for club in ("home_team", "away_team"):
                schedule[int(game["season"])][game[club]].add(int(game["week"]))
        roster = defaultdict(list)
        seasons = {}
        audit = []
        for year in range(1991, end + 1):
            records = load(conn, f"rosters/roster_{year}")
            stats = {row["player_id"]: row for row in load(conn, f"stats_player/stats_player_reg_{year}")}
            snaps = dict(load(conn, f"snap_counts/snap_counts_new_{year}"))
            if not records or (year >= 1999 and not stats):
                raise ValueError(f"Missing season {year}; finish ingest first.")
            groups = defaultdict(list)
            for row in records:
                if year >= 1999:
                    row["team"] = TEAM_CODES.get(row["team"], row["team"])
                key = row["gsis_id"] or pfr.get(row["pfr_id"]) or row["esb_id"] or fallback(row)
                groups[key].append(row)
            weeks = workloads(conn, year, schedule[year], pfr, groups)
            for key, entries in groups.items():
                line = stats.get(key, {})
                row = max(entries, key=lambda item: (item["team"] == line.get("recent_team"), item["status"] in ACTIVE))
                pos = role(row["depth_chart_position"], row["position"])
                raw = {name: number(line.get(name)) for name in STATS if line.get(name)}
                if key in weeks:
                    raw["active_weeks"] = weeks[key]
                snap = snaps.get(key) or snaps.get("pfr:" + row["pfr_id"])
                if snap:
                    raw.update(dict(zip(("appearances", "offense_snaps", "defense_snaps", "st_snaps"), snap)))
                teams = sorted({entry["team"] for entry in entries})
                record = dict(year=year, pos=pos, team=row["team"], teams=teams, number=row["jersey_number"],
                              status=row["status"], stats=raw, active=int(bool(line) or bool(weeks.get(key)) or row["status"] in ACTIVE))
                if row["birth_date"][:4].isdigit():
                    record["age"] = year - int(row["birth_date"][:4])
                roster[key].append(record)
                seasons[key] = row
            audit.append(dict(year=year, rows=len(records), players=len(groups), teams=len({r["team"] for r in records}),
                              positions=dict(Counter(roster[key][-1]["pos"] for key in groups)),
                              unresolved=sum(key.startswith("unknown-") for key in groups),
                              weekly=len(weeks.keys() & groups.keys()), weeklyUnmatched=len(weeks.keys() - groups.keys()),
                              stats=len(stats), unmatched=len(set(stats) - set(groups)), snapRows=len(snaps)))
        assert sum(item["players"] for item in audit) == sum(map(len, roster.values()))
        chart = load(conn, f"depth_charts/depth_charts_{end}")
        draft = load(conn, "draft_picks/draft_picks")
        combine = load(conn, "combine/combine")
        if not chart or not draft or not combine:
            raise ValueError("Source import incomplete")
        conn.execute("create table if not exists seasons (id text, season integer, team text, role text, status text, primary key(id,season))")
        conn.execute("delete from seasons")
        conn.executemany("insert into seasons values(?,?,?,?,?)",
                         ((key, rec["year"], rec["team"], rec["pos"], rec["status"]) for key, lines in roster.items() for rec in lines))
    bios = {}
    for key, row in seasons.items():
        info = players.get(key, {})
        photo = re.fullmatch(r"https://static\.www\.nfl\.com/image/(upload|private)/f_auto,q_auto/(?:v\d+/)?league/([a-zA-Z0-9_-]+)", info.get("headshot", ""))
        bios[key] = dict(name=row["full_name"] or info.get("display_name") or key, college=row["college"],
                         photo="/".join(photo.groups()) if photo else None,
                         height=number(row["height"]), weight=number(row["weight"]), pick=number(info.get("draft_pick")),
                         draft=number(info.get("draft_year")), id=key)
    by_pfr = {(row["season"], row["pfr_id"]): row for row in combine if row["pfr_id"]}
    boards = defaultdict(list)
    for row in draft:
        year = int(row["season"])
        if year < 1991:
            continue
        key = row["gsis_id"] if row["gsis_id"] in roster else pfr.get(row["pfr_player_id"])
        testing = by_pfr.get((row["season"], row["pfr_player_id"]), {})
        boards[year].append(dict(name=row["pfr_player_name"], pos=role(row["position"]), team=row["team"],
                                 pick=int(row["pick"]), school=row["college"], id=key if key in roster else None,
                                 forty=number(testing.get("forty")), vertical=number(testing.get("vertical")),
                                 seasons=sum(rec["active"] for rec in roster[key] if rec["year"] >= year) if key in roster else None))
    latest_draft = max(boards)
    drafted = {(int(row["season"]), row["pfr_player_id"]) for row in draft if row["pfr_player_id"]}
    for row in combine:
        year = int(row["season"])
        if (year, row["pfr_id"]) in drafted or not row["player_name"]:
            continue
        boards[year].append(dict(name=row["player_name"], pos=role(row["pos"]), school=row["school"],
                                 id=pfr.get(row["pfr_id"]) if pfr.get(row["pfr_id"]) in roster else None,
                                 forty=number(row["forty"]), vertical=number(row["vertical"])))
    return bios, roster, dict(end=end, feeds=feeds, audit=audit, roles=ROLES, depth=chart, boards=boards, latestDraft=latest_draft)


def team_style(roster):
    totals = defaultdict(Counter)
    usage = defaultdict(Counter)
    for history in roster.values():
        for row in history:
            if row["year"] < 1999:
                continue
            key = row["year"], row["team"]
            stats = row["stats"]
            for label in ("attempts", "carries", "targets", "receiving_yards"):
                totals[key][label] += stats.get(label) or 0
            if "games" in stats:
                usage[key][row["pos"]] += (stats.get("attempts", 0) if row["pos"] == "QB" else
                                          stats.get("targets", 0) + stats.get("carries", 0))
    result = defaultdict(dict)
    for (year, team), values in totals.items():
        plays = values["attempts"] + values["carries"]
        if plays > 0 and values["targets"] > 0:
            shares = {pos: round(count / plays, 3) for pos, count in usage[year, team].items()
                      if pos in ("QB", "FB", "RB", "TE", "WR")}
            result[year][team] = [round(values["attempts"] / plays, 3), round(values["receiving_yards"] / values["targets"], 2), shares]
    return result
