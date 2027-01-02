import json
import re
import sqlite3
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from hashlib import sha256
from statistics import median
from ingest import CORE_STATS, DB, ROOT, STATS, load, number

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

CORE_SET = set(CORE_STATS)
PASS_EXTRA = {
    "completions", "sacks_suffered", "passing_air_yards", "passing_yards_after_catch",
    "passing_first_downs", "passing_epa", "passing_cpoe", "pacr", "passing_20", "passing_40",
}
RUSH_EXTRA = {"rushing_first_downs", "rushing_epa", "rushing_fumbles_lost", "rushing_10", "rushing_20"}
REC_EXTRA = {
    "receiving_air_yards", "receiving_yards_after_catch", "receiving_first_downs",
    "receiving_epa", "racr", "target_share", "air_yards_share", "wopr", "receiving_20", "receiving_40",
}
DEF_EXTRA = {"def_tackles_with_assist", "def_tackles_for_loss", "def_qb_hits", "def_fumbles_forced", "def_tds"}
KICK_EXTRA = {
    "fg_long", "fg_made_0_19", "fg_made_20_29", "fg_made_30_39", "fg_made_40_49", "fg_made_50_59", "fg_made_60_",
    "fg_missed_0_19", "fg_missed_20_29", "fg_missed_30_39", "fg_missed_40_49", "fg_missed_50_59", "fg_missed_60_",
    "pat_made", "pat_att", "gwfg_made",
}
PUNT_EXTRA = {"pt_inside_20", "pt_net_yards"}

COMBINE_DRILLS = ("ht", "wt", "forty", "bench", "vertical", "broad_jump", "cone", "shuttle")
HIGHER_BETTER = {"ht", "wt", "bench", "vertical", "broad_jump"}

NGS_PASS = (
    ("ttt", "avg_time_to_throw"), ("iay", "avg_intended_air_yards"), ("cay", "avg_completed_air_yards"),
    ("agg", "aggressiveness"), ("cpoe", "completion_percentage_above_expectation"), ("ays", "avg_air_yards_to_sticks"),
)
NGS_RUSH = (
    ("eff", "efficiency"), ("box8", "percent_attempts_gte_eight_defenders"), ("tlos", "avg_time_to_los"),
    ("ryoe", "rush_yards_over_expected_per_att"), ("roep", "rush_pct_over_expected"),
)
NGS_REC = (
    ("cush", "avg_cushion"), ("sep", "avg_separation"), ("iay", "avg_intended_air_yards"),
    ("ay_share", "percent_share_of_intended_air_yards"), ("yacoe", "avg_yac_above_expectation"),
)

PFR_PASS = (
    ("pocket", "pocket_time"), ("press_pct", "pressure_pct"), ("on_tgt", "on_tgt_pct"),
    ("bad_pct", "bad_throw_pct"), ("drop_pct", "drop_pct"), ("pa_att", "pa_pass_att"),
    ("rpo", "rpo_plays"), ("scrambles", "scrambles"),
)
PFR_RUSH = (("ybc", "ybc_att"), ("yac", "yac_att"), ("brk_tkl", "brk_tkl"))
PFR_REC = (
    ("adot", "adot"), ("ybc", "ybc_r"), ("yac", "yac_r"),
    ("brk_tkl", "brk_tkl"), ("drop_pct", "drop_percent"), ("rat", "rat"),
)
PFR_DEF = (
    ("prss", "prss"), ("hrry", "hrry"), ("qbkd", "qbkd"), ("bltz", "bltz"),
    ("tgt", "tgt"), ("cmp_pct", "cmp_percent"), ("yds_tgt", "yds_tgt"),
    ("rat_allowed", "rat"), ("mtkl_pct", "m_tkl_percent"), ("bats", "bats"),
)

CAP_UNITS = {
    "QB": "QB", "RB": "RB", "FB": "RB", "WR": "WR", "TE": "TE",
    "OT": "OL", "G": "OL", "C": "OL", "OL": "OL",
    "EDGE": "DL", "DT": "DL", "DL": "DL", "LB": "LB",
    "CB": "DB", "S": "DB", "DB": "DB",
    "K": "ST", "P": "ST", "LS": "ST", "KR": "ST", "PR": "ST", "ST": "ST",
}


def clean_num(value, decimals=3):
    if value is None:
        return None
    if value == int(value):
        return int(value)
    return round(value, decimals)


def height_inches(value):
    if value is None or value == "":
        return None
    text = str(value).strip()
    if "-" in text:
        parts = text.split("-")
        if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
            return int(parts[0]) * 12 + int(parts[1])
    val = number(text)
    return clean_num(val, 1)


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


def _index_feed(rows, season_col, id_col, team_col=None):
    grouped = defaultdict(list)
    for row in rows:
        sid = row.get(id_col)
        yr = number(row.get(season_col))
        if sid and yr is not None:
            grouped[(int(yr), sid)].append(row)
    return grouped


def _pick_row(candidates, team, team_col):
    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]
    for cand in candidates:
        code = TEAM_CODES.get(cand.get(team_col, ""), cand.get(team_col, ""))
        if code == team:
            return cand
    return candidates[-1]


def _extract_compact(row, mapping):
    out = {}
    if not row:
        return out
    for dst, src in mapping:
        val = number(row.get(src))
        if val is not None:
            out[dst] = clean_num(val, 3)
    return out


def _parse_combine(row):
    parsed = {}
    for field in COMBINE_DRILLS:
        parsed[field] = height_inches(row.get(field)) if field == "ht" else clean_num(number(row.get(field)), 2)
    return parsed


def compute_dna(bios, roster):
    """Compute 8-dimension Statistical Football DNA (0-100 position-relative percentiles across >=2-season peers)."""
    raw_by_pos = defaultdict(lambda: [list() for _ in range(8)])
    player_raw = {}

    for key, history in roster.items():
        pos = history[-1]["pos"]
        metric, _ = ROLES[pos]
        n_seasons = len(history)
        totals = defaultdict(float)
        peak_prod = 0.0
        weeks_list = []
        games_total = 0.0
        mtkl_vals = []
        distinct_roles = set()

        for rec in history:
            distinct_roles.add(rec["pos"])
            st = rec["stats"]
            g = st.get("appearances") or st.get("games") or st.get("active_weeks") or 0
            games_total += g
            w = st.get("active_weeks")
            if w is None and "games" in st:
                w = st["games"]
            if w is not None:
                weeks_list.append(w)
            for k, v in st.items():
                totals[k] += v
            if metric != "roster" and metric in st:
                peak_prod = max(peak_prod, st[metric])
            if rec.get("adv") and rec["adv"].get("mtkl_pct") is not None:
                mtkl_vals.append(rec["adv"]["mtkl_pct"])

        dims = [None] * 8

        # 0: Volume (career avg + peak primary production or snaps)
        if metric != "roster":
            if totals.get(metric, 0) > 0 or (games_total > 0 and metric in totals):
                dims[0] = 0.55 * (totals[metric] / max(n_seasons, 1)) + 0.45 * peak_prod
        else:
            snap_key = "st_snaps" if pos in ("LS", "ST") else "offense_snaps"
            if totals.get(snap_key, 0) > 0:
                dims[0] = totals[snap_key] / max(n_seasons, 1)

        # 1: Efficiency
        if pos == "QB" and totals["attempts"] >= 20:
            dims[1] = (totals["passing_epa"] / totals["attempts"] if "passing_epa" in totals
                       else totals["passing_yards"] / totals["attempts"])
        elif pos in ("RB", "FB") and totals["carries"] >= 20:
            dims[1] = (totals["rushing_epa"] / totals["carries"] if "rushing_epa" in totals
                       else totals["rushing_yards"] / totals["carries"])
        elif pos in ("WR", "TE") and totals["targets"] >= 15:
            dims[1] = (totals["receiving_epa"] / totals["targets"] if "receiving_epa" in totals
                       else totals["receiving_yards"] / totals["targets"])
        elif pos in ("EDGE", "DT", "DL") and games_total >= 4:
            dims[1] = (totals["def_sacks"] + 0.35 * totals["def_qb_hits"] + 0.5 * totals["def_tackles_for_loss"]) / games_total
        elif pos in ("LB", "CB", "S", "DB") and games_total >= 4:
            dims[1] = (totals["def_pass_defended"] + 2.0 * totals["def_interceptions"] + 0.25 * totals["def_tackles_solo"]) / games_total
        elif pos == "K" and totals["fg_att"] >= 5:
            dims[1] = totals["fg_made"] / totals["fg_att"]
        elif pos == "P" and totals["pt_att"] >= 10:
            dims[1] = (totals["pt_net_yards"] if totals.get("pt_net_yards", 0) > 0 else totals["pt_yards"]) / totals["pt_att"]
        elif pos in ("KR", "PR") and totals.get(OPPORTUNITIES.get(metric, ""), 0) >= 5:
            dims[1] = totals[metric] / totals[OPPORTUNITIES[metric]]
        elif pos in ("OT", "G", "C", "OL") and totals["appearances"] >= 4:
            dims[1] = totals["offense_snaps"] / totals["appearances"]
        elif pos in ("LS", "ST") and totals["appearances"] >= 4:
            dims[1] = totals["st_snaps"] / totals["appearances"]

        # 2: Explosiveness (never fabricated for OL/LS)
        if pos == "QB" and totals["attempts"] >= 20:
            dims[2] = (totals["passing_20"] + 2.0 * totals["passing_40"]) / totals["attempts"]
        elif pos in ("RB", "FB") and totals["carries"] >= 20:
            dims[2] = (totals["rushing_10"] + 2.0 * totals["rushing_20"]) / totals["carries"]
        elif pos in ("WR", "TE") and totals["targets"] >= 15:
            dims[2] = (totals["receiving_20"] + 2.0 * totals["receiving_40"]) / totals["targets"]
        elif pos in ("EDGE", "DT", "DL", "LB", "CB", "S", "DB") and games_total >= 4:
            dims[2] = (totals["def_sacks"] + totals["def_tackles_for_loss"] + 1.5 * totals["def_fumbles_forced"] + 1.5 * totals["def_interceptions"]) / games_total
        elif pos == "K" and totals["fg_att"] >= 5:
            longs = [r["stats"]["fg_long"] for r in history if r["stats"].get("fg_long")]
            dims[2] = max(longs) if longs else (totals["fg_made_50_59"] + 2.0 * totals["fg_made_60_"]) / totals["fg_att"]
        elif pos == "P" and totals["pt_att"] >= 10:
            dims[2] = totals["pt_yards"] / totals["pt_att"]
        elif pos in ("KR", "PR") and totals.get(OPPORTUNITIES.get(metric, ""), 0) >= 5:
            dims[2] = totals[metric] / totals[OPPORTUNITIES[metric]]

        # 3: Durability (average weekly availability + career longevity)
        if weeks_list:
            avg_w = sum(weeks_list) / len(weeks_list)
            dims[3] = 0.65 * (avg_w / 17.0) + 0.35 * min(n_seasons / 10.0, 1.5)

        # 4: Playmaking
        if pos == "QB" and games_total >= 4:
            dims[4] = (totals["passing_tds"] + 1.2 * totals["rushing_tds"] + 0.08 * totals["passing_first_downs"]) / games_total
        elif pos in ("RB", "FB") and games_total >= 4:
            dims[4] = (totals["rushing_tds"] + totals["receiving_tds"] + 0.08 * (totals["rushing_first_downs"] + totals["receiving_first_downs"])) / games_total
        elif pos in ("WR", "TE") and games_total >= 4:
            dims[4] = (totals["receiving_tds"] + 0.1 * totals["receiving_first_downs"]) / games_total
        elif pos in ("EDGE", "DT", "DL", "LB", "CB", "S", "DB") and games_total >= 4:
            dims[4] = (2.0 * totals["def_interceptions"] + 1.5 * totals["def_fumbles_forced"] + 3.0 * totals["def_tds"] + totals["def_sacks"] + 0.5 * totals["def_pass_defended"]) / games_total
        elif pos == "K" and games_total >= 4:
            dims[4] = (totals["fg_made"] + 2.0 * totals["gwfg_made"] + 0.2 * totals["pat_made"]) / games_total
        elif pos == "P" and totals["pt_att"] >= 10:
            dims[4] = totals["pt_inside_20"] / totals["pt_att"]

        # 5: Discipline (higher = cleaner ball security / accuracy / tackle reliability)
        if pos == "QB" and totals["attempts"] >= 25:
            dims[5] = -(totals["passing_interceptions"] + 0.35 * totals["sacks_suffered"]) / totals["attempts"]
        elif pos in ("RB", "FB") and totals["carries"] >= 25:
            dims[5] = -totals["rushing_fumbles_lost"] / totals["carries"]
        elif pos in ("WR", "TE") and totals["targets"] >= 15:
            dims[5] = totals["receptions"] / totals["targets"]
        elif pos in ("EDGE", "DT", "DL", "LB", "CB", "S", "DB") and mtkl_vals:
            dims[5] = -(sum(mtkl_vals) / len(mtkl_vals))
        elif pos == "K" and totals["pat_att"] >= 5:
            dims[5] = totals["pat_made"] / totals["pat_att"]

        # 6: Athleticism (already position-relative 0..100 from 8-drill Combine RAS!)
        comb = bios[key].get("combine")
        if comb and comb.get("ras") is not None:
            dims[6] = comb["ras"]

        # 7: Versatility
        if pos == "QB" and totals["attempts"] >= 20:
            denom = max(totals["passing_yards"] + max(totals["rushing_yards"], 0), 1.0)
            dims[7] = max(totals["rushing_yards"], 0) / denom
        elif pos in ("RB", "FB") and (totals["carries"] + totals["targets"]) >= 20:
            dims[7] = totals["targets"] / (totals["carries"] + totals["targets"])
        elif pos in ("WR", "TE") and games_total >= 4:
            dims[7] = (totals["carries"] + totals["kickoff_returns"] + totals["punt_returns"] + 0.02 * max(totals["receiving_yards_after_catch"], 0)) / games_total
        elif pos in ("EDGE", "DT", "DL", "LB", "CB", "S", "DB") and games_total >= 4:
            cats = sum(1 for c in ("def_tackles_solo", "def_sacks", "def_tackles_for_loss", "def_pass_defended", "def_interceptions", "def_fumbles_forced", "st_snaps") if totals[c] > 0)
            dims[7] = cats + 0.25 * len(distinct_roles) + 0.002 * (totals["st_snaps"] / max(n_seasons, 1))
        elif len(distinct_roles) >= 2:
            dims[7] = float(len(distinct_roles))

        player_raw[key] = (pos, dims)
        if n_seasons >= 2:
            for d in range(8):
                if d != 6 and dims[d] is not None:
                    raw_by_pos[pos][d].append(dims[d])

    sorted_pools = {pos: [sorted(vals) for vals in lists] for pos, lists in raw_by_pos.items()}
    for key, (pos, dims) in player_raw.items():
        pools = sorted_pools.get(pos)
        dna = []
        for d in range(8):
            val = dims[d]
            if val is None:
                dna.append(None)
            elif d == 6:
                dna.append(round(float(val), 1))
            elif pools and len(pools[d]) >= 15:
                pool = pools[d]
                rank = bisect_left(pool, val) + bisect_right(pool, val)
                dna.append(round(50.0 * rank / len(pool), 1))
            else:
                dna.append(None)
        if any(v is not None for v in dna):
            bios[key]["dna"] = dna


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

        ngs_pass = _index_feed(load(conn, "nextgen_stats/ngs_passing"), "season", "player_gsis_id")
        ngs_rush = _index_feed(load(conn, "nextgen_stats/ngs_rushing"), "season", "player_gsis_id")
        ngs_rec = _index_feed(load(conn, "nextgen_stats/ngs_receiving"), "season", "player_gsis_id")

        pfr_pass = _index_feed(load(conn, "pfr_advstats/advstats_season_pass"), "season", "pfr_id")
        pfr_rush = _index_feed(load(conn, "pfr_advstats/advstats_season_rush"), "season", "pfr_id")
        pfr_rec = _index_feed(load(conn, "pfr_advstats/advstats_season_rec"), "season", "pfr_id")
        pfr_def = _index_feed(load(conn, "pfr_advstats/advstats_season_def"), "season", "pfr_id")

        contracts_by_id = defaultdict(list)
        for c in load(conn, "contracts/historical_contracts"):
            gid = c.get("gsis_id")
            if not gid:
                continue
            contracts_by_id[gid].append(dict(
                signed=int(number(c.get("year_signed")) or 0),
                years=number(c.get("years")),
                value=number(c.get("value")),
                apy=number(c.get("apy")),
                guaranteed=number(c.get("guaranteed")),
                cap_pct=number(c.get("apy_cap_pct")),
                active=str(c.get("is_active", "")).upper() == "TRUE",
            ))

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
                raw = {}
                if line:
                    has_pass = (number(line.get("attempts")) or 0) > 0
                    has_rush = (number(line.get("carries")) or 0) > 0
                    has_rec = (number(line.get("targets")) or 0) > 0
                    has_def = ((number(line.get("def_tackles_solo")) or 0) + (number(line.get("def_sacks")) or 0) +
                               (number(line.get("def_interceptions")) or 0) + (number(line.get("def_pass_defended")) or 0)) > 0
                    has_kick = ((number(line.get("fg_att")) or 0) + (number(line.get("pat_att")) or 0)) > 0
                    has_punt = (number(line.get("pt_att")) or 0) > 0
                    for name in STATS:
                        val = number(line.get(name))
                        if val is None:
                            continue
                        if name in CORE_SET or val != 0:
                            raw[name] = clean_num(val)
                        elif ((name in PASS_EXTRA and has_pass) or (name in RUSH_EXTRA and has_rush) or
                              (name in REC_EXTRA and has_rec) or (name in DEF_EXTRA and has_def) or
                              (name in KICK_EXTRA and has_kick) or (name in PUNT_EXTRA and has_punt)):
                            raw[name] = 0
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

                # Join NGS (2016+)
                if year >= 2016:
                    ngs = {}
                    np_row = _pick_row(ngs_pass.get((year, key)), row["team"], "team_abbr")
                    nr_row = _pick_row(ngs_rush.get((year, key)), row["team"], "team_abbr")
                    nc_row = _pick_row(ngs_rec.get((year, key)), row["team"], "team_abbr")
                    order = ((nc_row, NGS_REC), (nr_row, NGS_RUSH), (np_row, NGS_PASS)) if pos == "QB" else (
                        (np_row, NGS_PASS), (nr_row, NGS_RUSH), (nc_row, NGS_REC))
                    for src_row, mapping in order:
                        ngs.update(_extract_compact(src_row, mapping))
                    if ngs:
                        record["ngs"] = ngs

                # Join PFR Adv (2018+)
                if year >= 2018:
                    pid = row["pfr_id"] or players.get(key, {}).get("pfr_id")
                    if pid:
                        adv = {}
                        ap = _pick_row(pfr_pass.get((year, pid)), row["team"], "team")
                        ar = _pick_row(pfr_rush.get((year, pid)), row["team"], "tm")
                        ac = _pick_row(pfr_rec.get((year, pid)), row["team"], "tm")
                        ad = _pick_row(pfr_def.get((year, pid)), row["team"], "tm")
                        if pos == "QB":
                            order = ((ad, PFR_DEF), (ac, PFR_REC), (ar, PFR_RUSH), (ap, PFR_PASS))
                        elif pos in ("RB", "FB"):
                            order = ((ad, PFR_DEF), (ap, PFR_PASS), (ac, PFR_REC), (ar, PFR_RUSH))
                        elif pos in ("WR", "TE"):
                            order = ((ad, PFR_DEF), (ap, PFR_PASS), (ar, PFR_RUSH), (ac, PFR_REC))
                        else:
                            order = ((ap, PFR_PASS), (ar, PFR_RUSH), (ac, PFR_REC), (ad, PFR_DEF))
                        for src_row, mapping in order:
                            adv.update(_extract_compact(src_row, mapping))
                        if adv:
                            record["adv"] = adv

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

    # Pre-index combine drills & position-wide RAS distributions
    combine_parsed = []
    combine_pools = defaultdict(lambda: defaultdict(list))
    combine_by_pfr_latest = {}
    by_pfr = {}
    for row in combine:
        parsed = _parse_combine(row)
        cpos = role(row["pos"])
        combine_parsed.append((row, cpos, parsed))
        for field in COMBINE_DRILLS:
            if parsed[field] is not None:
                combine_pools[cpos][field].append(parsed[field])
        if row["pfr_id"]:
            by_pfr[(row["season"], row["pfr_id"])] = parsed
            combine_by_pfr_latest[row["pfr_id"]] = (cpos, parsed)

    sorted_combine = {pos: {f: sorted(vals) for f, vals in d.items()} for pos, d in combine_pools.items()}

    def combine_profile(cpos, parsed):
        drills = sum(parsed[f] is not None for f in COMBINE_DRILLS)
        if not drills:
            return None
        scores = []
        pools = sorted_combine.get(cpos, {})
        for f in COMBINE_DRILLS:
            val = parsed[f]
            pool = pools.get(f)
            if val is None or not pool or len(pool) < 10:
                continue
            if f in HIGHER_BETTER:
                better = bisect_left(pool, val)
            else:
                better = len(pool) - bisect_right(pool, val)
            scores.append(better / len(pool))
        out = {f: parsed[f] for f in COMBINE_DRILLS}
        out["ras"] = round(100.0 * sum(scores) / len(scores), 1) if scores else None
        out["drills"] = drills
        return out

    bios = {}
    cap_lookup = {}
    for key, row in seasons.items():
        info = players.get(key, {})
        photo = re.fullmatch(r"https://static\.www\.nfl\.com/image/(upload|private)/f_auto,q_auto/(?:v\d+/)?league/([a-zA-Z0-9_-]+)", info.get("headshot", ""))
        bio = dict(name=row["full_name"] or info.get("display_name") or key, college=row["college"],
                   photo="/".join(photo.groups()) if photo else None,
                   height=number(row["height"]), weight=number(row["weight"]), pick=number(info.get("draft_pick")),
                   draft=number(info.get("draft_year")), id=key)

        pid = row["pfr_id"] or info.get("pfr_id")
        if pid and pid in combine_by_pfr_latest:
            cpos, parsed = combine_by_pfr_latest[pid]
            cprof = combine_profile(cpos, parsed)
            if cprof:
                bio["combine"] = cprof

        clist = contracts_by_id.get(key)
        if clist:
            latest_c = max(clist, key=lambda c: (c["signed"], int(c["active"]), c["apy"] if c["apy"] is not None else -1))
            if any(latest_c[k] is not None for k in ("apy", "cap_pct", "guaranteed")) or latest_c["signed"]:
                bio["contract"] = dict(
                    apy=clean_num(latest_c["apy"], 2),
                    capPct=clean_num(latest_c["cap_pct"], 4),
                    guaranteed=clean_num(latest_c["guaranteed"], 2),
                    years=int(latest_c["years"]) if latest_c["years"] is not None else None,
                    signed=latest_c["signed"] or None,
                    active=latest_c["active"],
                )
            for rec in roster[key]:
                yr = rec["year"]
                valid = [c for c in clist if 0 < c["signed"] <= yr and c["cap_pct"] is not None]
                if not valid:
                    continue
                covering = [c for c in valid if c["signed"] + max(int(c["years"] or 1), 1) >= yr]
                pool = covering or [c for c in valid if yr - c["signed"] <= 2]
                if pool:
                    best_c = max(pool, key=lambda c: (c["signed"], c["cap_pct"]))
                    cap_lookup[(key, yr)] = best_c["cap_pct"]

        bios[key] = bio

    compute_dna(bios, roster)

    boards = defaultdict(list)
    for row in draft:
        year = int(row["season"])
        if year < 1991:
            continue
        key = row["gsis_id"] if row["gsis_id"] in roster else pfr.get(row["pfr_player_id"])
        testing = by_pfr.get((row["season"], row["pfr_player_id"]), {})
        entry = dict(name=row["pfr_player_name"], pos=role(row["position"]), team=row["team"],
                     pick=int(row["pick"]), school=row["college"], id=key if key in roster else None,
                     seasons=sum(rec["active"] for rec in roster[key] if rec["year"] >= year) if key in roster else None)
        for f in COMBINE_DRILLS:
            entry[f] = testing.get(f)
        boards[year].append(entry)
    latest_draft = max(boards)
    drafted = {(int(row["season"]), row["pfr_player_id"]) for row in draft if row["pfr_player_id"]}
    for row, cpos, parsed in combine_parsed:
        year = int(row["season"])
        if (year, row["pfr_id"]) in drafted or not row["player_name"]:
            continue
        entry = dict(name=row["player_name"], pos=cpos, school=row["school"],
                     id=pfr.get(row["pfr_id"]) if pfr.get(row["pfr_id"]) in roster else None)
        for f in COMBINE_DRILLS:
            entry[f] = parsed[f]
        boards[year].append(entry)

    return bios, roster, dict(end=end, feeds=feeds, audit=audit, roles=ROLES, depth=chart,
                              boards=boards, latestDraft=latest_draft, cap_lookup=cap_lookup)


def team_style(roster, cap_lookup=None):
    totals = defaultdict(Counter)
    usage = defaultdict(Counter)
    epa = defaultdict(lambda: [0.0, 0.0, False, False])
    ages = defaultdict(list)
    cap_units = defaultdict(lambda: Counter())
    cap_lookup = cap_lookup or {}

    for key, history in roster.items():
        for row in history:
            if row["year"] < 1999:
                continue
            yk = (row["year"], row["team"])
            stats = row["stats"]
            for label in ("attempts", "carries", "targets", "receiving_yards"):
                totals[yk][label] += stats.get(label) or 0
            if "games" in stats:
                usage[yk][row["pos"]] += (stats.get("attempts", 0) if row["pos"] == "QB" else
                                          stats.get("targets", 0) + stats.get("carries", 0))
            if "passing_epa" in stats:
                epa[yk][0] += stats["passing_epa"]
                epa[yk][2] = True
            if "rushing_epa" in stats:
                epa[yk][1] += stats["rushing_epa"]
                epa[yk][3] = True
            if row["active"] and row.get("age") is not None:
                ages[yk].append(row["age"])
            cap = cap_lookup.get((key, row["year"]))
            if cap is not None and row["active"]:
                unit = CAP_UNITS.get(row["pos"])
                if unit:
                    cap_units[yk][unit] += cap

    style = defaultdict(dict)
    metrics = defaultdict(dict)
    unit_keys = ("QB", "RB", "WR", "TE", "OL", "DL", "LB", "DB", "ST")
    for (year, team), values in totals.items():
        plays = values["attempts"] + values["carries"]
        if plays > 0 and values["targets"] > 0:
            shares = {pos: round(count / plays, 3) for pos, count in usage[year, team].items()
                      if pos in ("QB", "FB", "RB", "TE", "WR")}
            style[year][team] = [round(values["attempts"] / plays, 3), round(values["receiving_yards"] / values["targets"], 2), shares]
        ep = epa[(year, team)]
        age_list = ages[(year, team)]
        cu = cap_units[(year, team)]
        metrics[year][team] = dict(
            passEpa=round(ep[0], 1) if ep[2] else None,
            rushEpa=round(ep[1], 1) if ep[3] else None,
            avgAge=round(sum(age_list) / len(age_list), 1) if age_list else None,
            capByUnit={u: round(cu.get(u, 0.0), 4) for u in unit_keys},
        )
    return style, metrics
