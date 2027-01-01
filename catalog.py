import json
import re
import sqlite3
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from hashlib import sha256
from statistics import median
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


OPPORTUNITIES = {
    "passing_yards": "attempts", "rushing_yards": "carries", "receiving_yards": "targets",
    "fg_made": "fg_att", "pt_yards": "pt_att", "kickoff_return_yards": "kickoff_returns",
    "punt_return_yards": "punt_returns", "def_sacks": "games", "def_tackles_solo": "games",
    "def_pass_defended": "games",
}


def midranks(values):
    ordered = sorted(values)
    return [bisect_left(ordered, value) + bisect_right(ordered, value) for value in values]


def production_level(percentile):
    return 1 + bisect_right((45, 70, 85, 95), percentile)


def season_tiers(roster):
    cohorts = defaultdict(list)
    for history in roster.values():
        for row in history:
            row["tier"] = dict(level=0)
            stats = row["stats"]
            games = stats.get("appearances", stats.get("games", 0))
            if games > 0:
                cohorts[row["year"], row["pos"]].append((row, games, row is history[0]))

    for (_, pos), peers in cohorts.items():
        production = ROLES[pos][0]
        opportunity = OPPORTUNITIES.get(production)
        if pos in ("QB", "RB", "FB", "WR", "TE", "OT", "G", "C", "OL"):
            snaps = "offense_snaps"
        elif pos in ("K", "P", "LS", "KR", "PR", "ST"):
            snaps = "st_snaps"
        else:
            snaps = "defense_snaps" if pos != "OTHER" else None

        for metric in (production, snaps, "appearances", "games"):
            if all(row["tier"]["level"] for row, *_ in peers):
                break
            if not metric or metric == "roster":
                continue
            workload = metric != production
            required = metric if workload else opportunity
            group = [entry for entry in peers if metric in entry[0]["stats"] and entry[0]["stats"].get(required, 0) > 0]
            if len(group) < 12:
                continue
            volume = [row["stats"][metric] for row, *_ in group]
            ranks = midranks(volume)
            if not workload:
                if max(volume) <= 0:
                    continue
                attempts = [row["stats"][opportunity] for row, *_ in group]
                floor = median(attempts)
                rates = midranks([amount / max(count, floor) for amount, count in zip(volume, attempts)])
                ranks = midranks([7 * total + 3 * rate for total, rate in zip(ranks, rates)])
            for (row, games, first), rank, amount in zip(group, ranks, volume):
                if row["tier"]["level"]:
                    continue
                percentile = 50 * rank / len(group)
                limited = games < 6
                if workload:
                    minimum = 50 if snaps == "st_snaps" else 200
                    enough_snaps = snaps not in row["stats"] or row["stats"][snaps] >= minimum
                    level = 2 if games >= 8 and enough_snaps and percentile >= 50 else 1
                else:
                    level = production_level(percentile) if amount > 0 and not limited else 1
                tier = dict(level=level, basis=metric, percentile=percentile, peers=len(group),
                            workload=workload, limited=limited)
                if not workload:
                    tier.update(per=opportunity, floor=floor)
                if first:
                    if row.get("experience") == 0:
                        tier["rookie"] = 1 if level == 5 else 2 if level >= 3 else 3 if level == 2 else 4 if percentile >= 30 and not limited else 5
                    else:
                        tier["debut"] = True
                row["tier"] = tier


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
                teams = [row["team"], *sorted({entry["team"] for entry in entries} - {row["team"]})]
                record = dict(year=year, pos=pos, team=row["team"], teams=teams, number=row["jersey_number"],
                              status=row["status"], stats=raw, active=int(bool(line) or bool(weeks.get(key)) or row["status"] in ACTIVE))
                if row["birth_date"][:4].isdigit():
                    record["age"] = year - int(row["birth_date"][:4])
                if not roster[key]:
                    experience = (number(entry["years_exp"]) for entry in entries)
                    record["experience"] = max((value for value in experience if value is not None), default=None)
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
