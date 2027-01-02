import os
import sys
for variable in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[variable] = "1"

from bisect import bisect_left, bisect_right
from collections import defaultdict
from hashlib import sha256
import joblib
import numpy as np
from ingest import DATA
from catalog import COMBINE_DRILLS, HIGHER_BETTER, ROLES, SITE, catalog, save, season_tiers, team_style
from model import (
    METHODS, POSITIONS, PROD_IDX, YEARS,
    compute_drivers, dataset, forecast, multi_cohort_replays,
    predict_tier_odds, prospect_vector, scenario, train, train_tier_odds,
)

PRESETS = [(1.25, 1, 1), (.75, 1, 1), (1, 1.15, 1), (1, 1, 0)]
WEEK_PRESETS = [17, 10, 5, 0]
BUNDLE = DATA / "models.joblib"


def templates(models):
    rows = {}
    for role, (metric, scale) in ROLES.items():
        seeds = [(19, 8, .25), (21, 12, .55), (22, 16, .85), (24, 17, 1.1)]
        measured = int(metric != "roster")
        vols = [round(ratio * scale * measured, 1) for _, _, ratio in seeds]
        inputs = np.asarray([prospect_vector(role, age, games, vol)
                             for (age, games, _), vol in zip(seeds, vols)])
        rows[role] = [dict(age=age, games=games, volume=vol, path=path)
                      for (age, games, _), vol, path in zip(seeds, vols, forecast(models, inputs))]
    return rows


def prospect_grid(models):
    rows = {}
    for role, (metric, scale) in ROLES.items():
        if metric != "roster":
            points = [(age, games, round(ratio * scale, 1))
                      for age in (20, 22, 25)
                      for games in (8, 16)
                      for ratio in (0.2, 0.55, 0.95, 1.4)]
        else:
            points = [(age, games, 0.0)
                      for age in (20, 22, 24, 26)
                      for games in (2, 6, 10, 13, 15, 17)]
        inputs = np.asarray([prospect_vector(role, age, games, vol) for age, games, vol in points])
        paths = forecast(models, inputs, detailed=False)
        rows[role] = [dict(age=age, games=games, volume=vol, path=path)
                      for (age, games, vol), path in zip(points, paths)]
    return rows


def board_scores(boards):
    capital = {}
    accum = defaultdict(lambda: defaultdict(list))
    sorted_pools = defaultdict(dict)
    for year in range(min(boards), max(boards) + 2):
        picks = defaultdict(list)
        for season, group in boards.items():
            if year - 5 <= season < year:
                for pick in group:
                    if pick.get("pick"):
                        picks[pick["pos"]].append(pick["pick"])
        capital[year] = {pos: float(np.median(values)) for pos, values in picks.items() if len(values) >= 5}

        if year in boards:
            for row in boards[year]:
                pos = row["pos"]
                for field in COMBINE_DRILLS:
                    val = row.get(field)
                    if val is not None:
                        accum[pos][field].append(val)
            for pos, field_map in accum.items():
                for field, vals in field_map.items():
                    sorted_pools[pos][field] = sorted(vals)

        for row in boards.get(year, []):
            testing = []
            drills_present = 0
            pos_pools = sorted_pools.get(row["pos"], {})
            for field in COMBINE_DRILLS:
                val = row.get(field)
                if val is None:
                    continue
                drills_present += 1
                peers = pos_pools.get(field)
                if peers and len(peers) >= 10:
                    better = bisect_left(peers, val) if field in HIGHER_BETTER else len(peers) - bisect_right(peers, val)
                    testing.append(better / len(peers))
            row["testing"] = round(100 * np.mean(testing)) if testing else None
            row["drills"] = drills_present
            if row.get("pick") and row.get("seasons") is not None:
                prior = [other["firstFive"] for season, group in boards.items() if season + 4 < year
                         for other in group if other.get("firstFive") is not None and abs(other["pick"] - row["pick"]) <= 16]
                if prior:
                    row["slot"] = round(float(np.median(prior)), 1)
    return capital


def grade_summary(tier):
    if not tier["level"]:
        return None
    return [tier["level"], int(tier["percentile"] * 1000), tier.get("rookie", 0),
            int(tier["workload"]), int(tier["limited"])]


def export(reuse):
    bios, roster, info = catalog()
    cap_lookup = info.pop("cap_lookup")
    source_id = sha256(repr(("worldclass-v2", info["feeds"])).encode()).hexdigest()[:14]
    season_tiers(roster)
    data = dataset(roster, bios, cap_lookup)
    keys, years, inputs, _ = data
    training_end = info["end"] - 1
    snapshots = np.r_[keys[1:] != keys[:-1], True]
    current = inputs[snapshots]
    if reuse:
        checkpoint = joblib.load(BUNDLE)
        assert checkpoint["version"] == source_id
        models = checkpoint["models"]
        reports = checkpoint["reports"]
        replays = checkpoint["replays"]
        calibration = checkpoint["calibration"]
        tier_model = checkpoint["tier_model"]
        career_replays = checkpoint["career_replays"]
    else:
        models, reports, replays, calibration = train(data, training_end)
        print("Training 5-year career tier odds", flush=True)
        tier_model = train_tier_odds(data, roster, training_end)
        print("Building multi-cohort career replays", flush=True)
        career_replays = multi_cohort_replays(data, bios, roster, training_end)
        temp = BUNDLE.with_suffix(".pending")
        try:
            joblib.dump(dict(version=source_id, models=models, reports=reports, replays=replays,
                             calibration=calibration, tier_model=tier_model, career_replays=career_replays,
                             vectors=dict(zip(keys[snapshots].tolist(), current))), temp, compress=3)
            temp.replace(BUNDLE)
        finally:
            temp.unlink(missing_ok=True)
    save(SITE / "prospects.json", templates(models))
    save(SITE / "prospect-grid.json", prospect_grid(models))
    save(SITE / "career-replays.json", career_replays)
    print("Generating profiles", flush=True)
    curves = forecast(models, current)
    tier_odds = predict_tier_odds(tier_model, current)
    drivers = compute_drivers(models, current)
    options = []
    for settings, weeks in zip(PRESETS, WEEK_PRESETS, strict=True):
        adjusted = np.asarray([scenario(vector, *settings) if vector[PROD_IDX] > 0 else scenario(vector, active_weeks=weeks)
                               for vector in current])
        options.append(forecast(models, adjusted, detailed=False))
    index = []
    buckets = defaultdict(dict)
    for offset, key in enumerate(keys[snapshots].tolist()):
        history = roster[key]
        last = history[-1]
        pos = last["pos"]
        metric, scale = ROLES[pos]
        bucket = sha256(key.encode()).hexdigest()[:2]
        best = max(history, key=lambda row: (row["stats"].get(metric, 0), row["stats"].get("games", 0)))
        example = best["stats"]
        games = sum(row["stats"].get("appearances", row["stats"].get("active_weeks", 0)) for row in history)
        returns = {role: [row["year"] for row in history if row["stats"].get(field, 0) > 0]
                   for role, field in (("KR", "kickoff_returns"), ("PR", "punt_returns"))}
        photo = bios[key].pop("photo")
        entry = dict(id=key, name=bios[key]["name"], pos=pos, team=last["team"], first=history[0]["year"],
                     last=last["year"], unit=bucket, value=last["stats"].get(metric),
                     peak=example.get(metric), games=games or None, number=last["number"],
                     status=last["status"], teams=[row["teams"] for row in history], roles=[row["pos"] for row in history],
                     years=[row["year"] for row in history], grades=[grade_summary(row["tier"]) for row in history],
                     kick=sum(row["stats"].get("kickoff_returns", 0) for row in history),
                     punt=sum(row["stats"].get("punt_returns", 0) for row in history),
                     returns={role: yrs for role, yrs in returns.items() if yrs}, chance=curves[offset][0][0])
        if photo is not None:
            entry["photo"] = photo
        if last.get("age") is not None:
            entry["age"] = last["age"]
        index.append(entry)
        buckets[bucket][key] = dict(**bios[key], history=history, forecast=curves[offset],
                                    whatIf=[option[offset] for option in options],
                                    tierOdds=tier_odds[offset], drivers=drivers[offset], version=source_id)
    for bucket, profiles in buckets.items():
        save(SITE / "players" / f"{bucket}.json", profiles)
    assert sum(map(len, buckets.values())) == len(index) == len(roster)
    for horizon, outcomes in replays.items():
        save(SITE / f"replay-{horizon}.json", outcomes)
    for year, board in info["boards"].items():
        for row in board:
            if row.get("pick") and row.get("id") and year + 4 <= training_end:
                row["firstFive"] = sum(item["active"] for item in roster[row["id"]] if year <= item["year"] < year + 5)
    info["capital"] = board_scores(info["boards"])
    for year, board in info["boards"].items():
        save(SITE / f"draft-{year}.json", board)
    info["boards"] = sorted(info["boards"], reverse=True)
    style, team_metrics = team_style(roster, cap_lookup)
    save(SITE / "teams.json", dict(depth=info.pop("depth"), style=style, metrics=team_metrics))
    save(SITE / "lab.json", dict(reports=reports, audit=info.pop("audit"), feeds=info.pop("feeds"), calibration=calibration))
    save(SITE / "index.json", dict(**info, players=index, version=source_id, trainingEnd=training_end,
                                   weekPresets=WEEK_PRESETS, methods=METHODS, horizons=YEARS))
    print(len(index), "players;", len(keys), "player seasons;", source_id, flush=True)


if __name__ == "__main__":
    export("--reuse" in sys.argv)
