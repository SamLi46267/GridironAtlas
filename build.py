import os
import sys
for variable in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[variable] = "1"

from collections import defaultdict
from hashlib import sha256
import joblib
import numpy as np
from ingest import DATA
from catalog import catalog, ROLES, SITE, save, season_tiers, team_style
from model import dataset, train, forecast, scenario, YEARS, METHODS, POSITIONS

PRESETS = [(1.25, 1, 1), (.75, 1, 1), (1, 1.15, 1), (1, 1, 0)]
WEEK_PRESETS = [17, 10, 5, 0]
BUNDLE = DATA / "models.joblib"


def templates(models):
    rows = {}
    for index, (role, (metric, scale)) in enumerate(ROLES.items()):
        seeds = [(19, 8, .25), (21, 12, .55), (22, 16, .85), (24, 17, 1.1)]
        measured = int(metric != "roster")
        inputs = np.asarray([[age, 0, games, ratio * measured, 0, 1, measured, index]
                             for age, games, ratio in seeds])
        rows[role] = [dict(age=age, games=games, volume=round(ratio * scale * measured, 1), path=path)
                      for (age, games, ratio), path in zip(seeds, forecast(models, inputs))]
    return rows


def board_scores(boards):
    capital = {}
    for year in range(min(boards), max(boards) + 2):
        picks = defaultdict(list)
        for season, group in boards.items():
            if year - 5 <= season < year:
                for pick in group:
                    if pick.get("pick"):
                        picks[pick["pos"]].append(pick["pick"])
        capital[year] = {pos: float(np.median(values)) for pos, values in picks.items() if len(values) >= 5}
        for row in boards.get(year, []):
            testing = []
            for field in ("forty", "vertical"):
                if not row[field]:
                    continue
                peers = [other[field] for season, group in boards.items() if season <= year
                         for other in group if other["pos"] == row["pos"] and other[field]]
                if len(peers) >= 10:
                    better = sum(value < row[field] if field == "vertical" else value > row[field] for value in peers)
                    testing.append(better / len(peers))
            row["testing"] = round(100 * np.mean(testing)) if testing else None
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
    source_id = sha256(repr(("active-weeks-v1", info["feeds"])).encode()).hexdigest()[:14]
    data = dataset(roster)
    keys, years, inputs, _ = data
    training_end = info["end"] - 1
    snapshots = np.r_[keys[1:] != keys[:-1], True]
    current = inputs[snapshots]
    if reuse:
        checkpoint = joblib.load(BUNDLE)
        assert checkpoint["version"] == source_id
        models, reports, replays = checkpoint["models"], checkpoint["reports"], checkpoint["replays"]
    else:
        models, reports, replays = train(data, training_end)
        temp = BUNDLE.with_suffix(".pending")
        try:
            joblib.dump(dict(version=source_id, models=models, reports=reports, replays=replays,
                             vectors=dict(zip(keys[snapshots].tolist(), current))), temp, compress=3)
            temp.replace(BUNDLE)
        finally:
            temp.unlink(missing_ok=True)
    season_tiers(roster)
    save(SITE / "prospects.json", templates(models))
    print("Generating profiles", flush=True)
    curves = forecast(models, current)
    options = []
    for settings, weeks in zip(PRESETS, WEEK_PRESETS, strict=True):
        adjusted = np.asarray([scenario(vector, *settings) if vector[3] > 0 else scenario(vector, active_weeks=weeks)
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
        index.append(dict(id=key, name=bios[key]["name"], pos=pos, team=last["team"], first=history[0]["year"],
                          last=last["year"], unit=bucket, value=last["stats"].get(metric), photo=bios[key].pop("photo"),
                          peak=example.get(metric), games=games or None, number=last["number"],
                          status=last["status"], teams=[row["teams"] for row in history], roles=[row["pos"] for row in history],
                          years=[row["year"] for row in history], grades=[grade_summary(row["tier"]) for row in history],
                          age=last.get("age"),
                          kick=sum(row["stats"].get("kickoff_returns", 0) for row in history),
                          punt=sum(row["stats"].get("punt_returns", 0) for row in history),
                          returns={role: years for role, years in returns.items() if years}, chance=curves[offset][0][0]))
        buckets[bucket][key] = dict(**bios[key], history=history, forecast=curves[offset],
                                    whatIf=[option[offset] for option in options], version=source_id)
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
    save(SITE / "teams.json", dict(depth=info.pop("depth"), style=team_style(roster)))
    save(SITE / "lab.json", dict(reports=reports, audit=info.pop("audit"), feeds=info.pop("feeds")))
    save(SITE / "index.json", dict(**info, players=index, version=source_id, trainingEnd=training_end,
                                   weekPresets=WEEK_PRESETS, methods=METHODS, horizons=YEARS))
    print(len(index), "players;", len(keys), "player seasons;", source_id, flush=True)


if __name__ == "__main__":
    export("--reuse" in sys.argv)
