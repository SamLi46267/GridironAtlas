import json
import os
import re
from math import isfinite
from collections import Counter
from unittest.mock import AsyncMock, patch
from server import SITE, app, bundle
from fastapi.testclient import TestClient
from build import PRESETS, WEEK_PRESETS, YEARS, grade_summary
from catalog import production_level, season_tiers
from pages import previous_preview
from model import ROLES
from ingest import sources


SIGNED_METRICS = ("yards", "epa", "cpoe", "pacr", "racr", "wopr", "fantasy_points")


class _FakeStreamResponse:
    def __init__(self, lines):
        self._lines = lines

    def raise_for_status(self):
        return None

    async def aiter_lines(self):
        for line in self._lines:
            yield line

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False


def read(name):
    return json.loads((SITE / (name + ".json")).read_text(encoding="utf-8"))


def verify_tiers():
    for level, cutoff in enumerate((45, 70, 85, 95), start=2):
        assert production_level(cutoff - 0.001) == level - 1
        assert production_level(cutoff) == production_level(cutoff + 0.001) == level
    roster = {}
    for index in range(12):
        roster[index] = [dict(year=2020, pos="QB", experience=0,
                              stats=dict(games=8, attempts=100, passing_yards=100 + index))]
    roster[10][0]["stats"]["passing_yards"] = 111
    season_tiers(roster)
    assert roster[10][0]["tier"] == roster[11][0]["tier"]
    roster[11][0]["stats"]["attempts"] = 500
    season_tiers(roster)
    assert roster[10][0]["tier"]["level"] > roster[11][0]["tier"]["level"]
    top = roster[10][0]
    top["stats"]["active_weeks"] = 16
    for games, level in ((5, 1), (6, 5), (7, 5)):
        top["stats"]["games"] = games
        season_tiers(roster)
        assert top["tier"]["level"] == level
    assert top["tier"]["rookie"] == 1
    for experience in (None, 1, 6):
        top["experience"] = experience
        season_tiers(roster)
        assert top["tier"]["debut"] and "rookie" not in top["tier"]
    roster.pop(11)
    season_tiers(roster)
    assert top["tier"] == {"level": 0}

    line = {index: [dict(year=2022, pos="OT", experience=0, stats=dict(appearances=8, offense_snaps=100))]
            for index in range(12)}
    line[0].append(dict(year=2023, pos="OT", status="RET", stats=dict(active_weeks=0)))
    line[12] = [dict(year=2022, pos="OT", experience=0, stats=dict(active_weeks=1))]
    for games, snaps, level in ((1, 4, 1), (7, 201, 1), (8, 199, 1), (8, 200, 2), (9, 201, 2)):
        line[0][0]["stats"].update(appearances=games, offense_snaps=snaps)
        season_tiers(line)
        tier = line[0][0]["tier"]
        assert tier["level"] == level and tier["peers"] == 12 and tier["workload"]
        assert line[0][-1]["tier"] == line[12][0]["tier"] == {"level": 0}


def verify_previews():
    with patch("pages.urlopen") as fetch:
        read_image = fetch.return_value.__enter__.return_value.read
        read_image.return_value = b"\xff\xd8\xffpreview\xff\xd9"
        assert previous_preview("explorer") == read_image.return_value
        read_image.return_value = b"error page"
        assert previous_preview("explorer") is None
        fetch.side_effect = TimeoutError("offline")
        with patch("builtins.print") as warning:
            assert previous_preview("explorer") is None
            warning.assert_called_once()


def verify():
    verify_tiers()
    verify_previews()
    index = read("index")
    lab = read("lab")
    ids = {row["id"]: row for row in index["players"]}
    photos = [row["photo"] for row in ids.values() if row.get("photo")]
    assert all(re.fullmatch(r"(private|upload)/[a-zA-Z0-9_-]+", photo) for photo in photos)
    if len(photos) <= len(ids) // 2:
        print("::warning::Portrait coverage below half; check the upstream photo feed")
    assert len(ids) == len(index["players"]) == len(bundle()["vectors"])
    assert index["version"] == bundle()["version"]
    assert index["weekPresets"] == WEEK_PRESETS
    assert not any(path.is_symlink() or (path.is_file() and path.suffix not in
                   {".js", ".css", ".svg", ".html", ".json", ".jpg"}) for path in SITE.parent.rglob("*"))
    allowed = set(sources(index["end"]))
    assert all(name in allowed and url.startswith("https://github.com/nflverse/nflverse-data/releases/download/" + name + ".")
               for name, url, *_ in lab["feeds"])
    assert {row["year"] for row in lab["audit"]} == set(range(1991, index["end"] + 1))
    deciles = lab["calibration"]["deciles"]
    assert isinstance(deciles, list) and len(deciles) >= 5
    for decile in deciles:
        assert decile["n"] > 0
        assert isinstance(decile["pred"], (int, float)) and isfinite(decile["pred"]) and 0 <= decile["pred"] <= 1
        assert isinstance(decile["actual"], (int, float)) and isfinite(decile["actual"]) and 0 <= decile["actual"] <= 1
    teams = read("teams")
    assert len({row["team"] for row in teams["depth"]}) == 32
    assert len(teams["style"][str(index["end"])]) == 32
    end_metrics = teams["metrics"][str(index["end"])]
    assert len(end_metrics) == 32
    for team_metric in end_metrics.values():
        for key in ("passEpa", "rushEpa"):
            val = team_metric[key]
            assert val is None or (isinstance(val, (int, float)) and isfinite(val))
        avg_age = team_metric["avgAge"]
        assert avg_age is None or (isinstance(avg_age, (int, float)) and isfinite(avg_age) and 18 <= avg_age <= 45)
        assert isinstance(team_metric["capByUnit"], dict)
        assert all(isinstance(v, (int, float)) and isfinite(v) and v >= 0 for v in team_metric["capByUnit"].values())
    assert str(index["latestDraft"] + 1) in index["capital"] and not index["capital"]["1991"]
    counts = Counter()
    weeks = Counter()
    positions = Counter()
    tiers = Counter()
    seen = set()
    for file in (SITE / "players").glob("*.json"):
        for key, profile in read("players/" + file.stem).items():
            assert key not in seen and key in ids and ids[key]["unit"] == file.stem
            seen.add(key)
            assert profile["id"] == key and profile["version"] == index["version"]
            seasons = [line["year"] for line in profile["history"]]
            assert seasons == sorted(set(seasons)) == ids[key]["years"]
            assert [grade_summary(line["tier"]) for line in profile["history"]] == ids[key]["grades"]
            assert sum("rookie" in line["tier"] for line in profile["history"]) <= 1
            counts.update(seasons)
            for line in profile["history"]:
                assert line["teams"][0] == line["team"]
                stats = line["stats"]
                tier = line["tier"]
                level = tier["level"]
                assert type(level) is int and 0 <= level <= 5
                tiers[level] += 1
                if level:
                    assert tier["basis"] in stats and tier["peers"] >= 12 and 0 <= tier["percentile"] <= 100
                    games = stats.get("appearances", stats.get("games", 0))
                    assert games > 0 and tier["limited"] == (games < 6)
                    if tier["workload"]:
                        assert stats[tier["basis"]] > 0 and level <= 2
                        assert level == 1 or (games >= 8 and tier["percentile"] >= 50)
                    else:
                        assert stats[tier["per"]] > 0 and tier["floor"] > 0
                        expected = 1 if games < 6 or stats[tier["basis"]] <= 0 else production_level(tier["percentile"])
                        assert level == expected
                        assert production_level(round(tier["percentile"], 3)) == production_level(tier["percentile"])
                    if "rookie" in tier:
                        assert 1 <= tier["rookie"] <= 5 and line["year"] == seasons[0] and line["experience"] == 0
                    if line["year"] == seasons[0]:
                        assert ("rookie" in tier) == (line["experience"] == 0)
                        assert ("debut" in tier) == (line["experience"] != 0)
                else:
                    assert tier == {"level": 0}
                assert all(isinstance(value, (int, float)) and isfinite(value) for value in stats.values())
                assert all(value >= 0 for name, value in stats.items() if not any(token in name for token in SIGNED_METRICS))
                for ext in ("ngs", "adv"):
                    if ext in line:
                        assert isinstance(line[ext], dict)
                        assert all(isinstance(v, (int, float)) and isfinite(v) for v in line[ext].values())
                positions[line["year"], line["pos"]] += 1
                assert line["year"] >= 1999 or not stats
                if "active_weeks" in stats:
                    assert line["year"] >= 2002 and 0 <= stats["active_weeks"] <= 18
                    weeks[line["year"]] += 1
            assert len(profile["whatIf"]) == len(PRESETS)
            for path in [profile["forecast"], *profile["whatIf"]]:
                assert len(path) == 10
                for step in path:
                    assert 0 <= step[0] <= 1
                    assert 0 <= step[1] <= step[2] <= step[3] <= 18
                    if step[5] is None:
                        assert step[4:7] == [None, None, None]
                    else:
                        assert 0 <= step[4] <= step[5] <= step[6]
            if "tierOdds" in profile and profile["tierOdds"] is not None:
                odds = profile["tierOdds"]
                assert isinstance(odds, list) and len(odds) == 6
                assert all(isinstance(p, (int, float)) and isfinite(p) and 0 <= p <= 1 for p in odds)
                assert abs(sum(odds) - 1.0) <= 0.01
            assert "tierOdds" in profile and "drivers" in profile
            drivers = profile["drivers"]
            assert isinstance(drivers, list) and len(drivers) == 5
            for drv in drivers:
                assert drv["key"] and drv["en"] and drv["zh"]
                assert isinstance(drv["delta"], (int, float)) and isfinite(drv["delta"])
            if "dna" in profile and profile["dna"] is not None:
                dna = profile["dna"]
                assert isinstance(dna, list) and len(dna) == 8
                assert all(v is None or (isinstance(v, (int, float)) and isfinite(v) and 0 <= v <= 100) for v in dna)
            if "combine" in profile and profile["combine"] is not None:
                ras = profile["combine"].get("ras")
                assert ras is None or (isinstance(ras, (int, float)) and isfinite(ras) and 0 <= ras <= 100)
    assert seen == set(ids)
    assert set(tiers) == set(range(6))
    assert counts == {row["year"]: row["players"] for row in lab["audit"]}
    for audit in lab["audit"]:
        assert weeks[audit["year"]] == audit["weekly"]
        assert audit["players"] >= 1500 and audit["teams"] >= 28
        if audit["year"] >= 2002:
            assert audit["teams"] == 32 and audit["weekly"] >= .85 * audit["players"]
        if audit["year"] >= 1999:
            assert audit["stats"] > 0 and audit["unmatched"] <= .01 * audit["stats"]
        if audit["year"] >= 2012:
            assert audit["snapRows"] > 0
        for pos, nplayers in audit["positions"].items():
            assert positions[audit["year"], pos] == nplayers
    for horizon in YEARS:
        replay = read(f"replay-{horizon}")
        assert len(replay) == counts[index["trainingEnd"] - horizon]
        assert all(key in seen and index["trainingEnd"] - horizon in ids[key]["years"] and
                   0 <= row[5] <= 18 for key, row in replay.items())
        for section in lab["reports"][str(horizon)].values():
            for metrics in section.values():
                assert metrics["n"] > 0 and abs(sum(metrics["weights"]) - 1) < .001
    assert set(range(1991, index["latestDraft"] + 1)) <= set(index["boards"])
    for year in index["boards"]:
        for pick in read(f"draft-{year}"):
            assert pick.get("id") is None or pick["id"] in ids
            assert pick["testing"] is None or 0 <= pick["testing"] <= 100
    assert set(read("prospects")) == set(ROLES)
    grid = read("prospect-grid")
    assert set(grid) == set(ROLES)
    for entries in grid.values():
        assert len(entries) == 24
        for entry in entries:
            assert all(isinstance(entry[k], (int, float)) and isfinite(entry[k]) for k in ("age", "games", "volume"))
            assert len(entry["path"]) == 10
            for step in entry["path"]:
                assert all(v is None or (isinstance(v, (int, float)) and isfinite(v)) for v in step)
                assert 0 <= step[0] <= 1
                assert 0 <= step[1] <= step[2] <= step[3] <= 18
                if step[5] is None:
                    assert step[4:7] == [None, None, None]
                else:
                    assert 0 <= step[4] <= step[5] <= step[6]
    career_replays = read("career-replays")
    assert career_replays["cohorts"] == [2015, 2017, 2019, 2021]
    replay_summary = career_replays["summary"]
    assert set(replay_summary) == {str(cohort) for cohort in career_replays["cohorts"]}
    for cohort_summary in replay_summary.values():
        assert cohort_summary["n"] > 0
        assert all(isinstance(cohort_summary[k], (int, float)) and isfinite(cohort_summary[k])
                   for k in ("mae", "baseline", "coverage", "brier"))
        assert cohort_summary["mae"] >= 0 and cohort_summary["baseline"] >= 0
        assert 0 <= cohort_summary["coverage"] <= 1 and 0 <= cohort_summary["brier"] <= 1
    replay_cases = career_replays["cases"]
    assert replay_cases and {case["origin"] for case in replay_cases} == set(career_replays["cohorts"])
    for case in replay_cases:
        origin = case["origin"]
        assert case["id"] in ids and case["pos"] in ROLES and origin in ids[case["id"]]["years"]
        assert case["age"] <= 25 and isinstance(case["baseline"], (int, float)) and isfinite(case["baseline"]) and case["baseline"] >= 0
        expected_steps = min(10, index["trainingEnd"] - origin)
        assert len(case["future"]) == expected_steps
        for step_idx, step in enumerate(case["future"], start=1):
            assert step["year"] == origin + step_idx <= index["trainingEnd"]
            assert step["active"] in (0, 1)
            assert isinstance(step["roster"], (int, float)) and isfinite(step["roster"]) and 0 <= step["roster"] <= 1
            assert len(step["pred"]) == 3 and all(isinstance(v, (int, float)) and isfinite(v) for v in step["pred"])
            assert 0 <= step["pred"][0] <= step["pred"][1] <= step["pred"][2]
            assert isinstance(step["last"], (int, float)) and isfinite(step["last"]) and step["last"] >= 0
            if step["actual"] is not None:
                assert step["active"] == 1 and isinstance(step["actual"], (int, float)) and isfinite(step["actual"])
                if not any(token in case["metric"] for token in SIGNED_METRICS):
                    assert step["actual"] >= 0
    with TestClient(app, base_url="http://localhost") as client:
        assert client.get("/").status_code == 200
        assert client.get("/local/atlas.sqlite").status_code == 404
        assert client.get("/api/edition").json() == {"local": True}
        assert client.post("/api/project", json={"player": "missing", "version": index["version"]}).status_code == 404
        assert client.post("/api/project", json={"pos": "QB", "games": 70, "version": index["version"]}).status_code == 422
        assert client.post("/api/project", json={"pos": "QB", "version": "old"}).status_code == 409
        for position in ("QB", "OT", "CB", "LS"):
            row = next(row for row in ids.values() if row["last"] == index["end"] and row["pos"] == position)
            profile = read("players/" + row["unit"])[row["id"]]
            body = dict(player=row["id"], version=index["version"])
            assert client.post("/api/project", json=body).json() == profile["forecast"]
            for preset, (opportunity, efficiency, availability) in enumerate(PRESETS):
                adjustment = (dict(opportunity=opportunity, efficiency=efficiency, availability=availability)
                              if (row["value"] or 0) > 0 else dict(active_weeks=WEEK_PRESETS[preset]))
                result = client.post("/api/project", json={**body, **adjustment})
                assert [point[:7] for point in result.json()] == profile["whatIf"][preset]
            assert profile["whatIf"][0] != profile["whatIf"][3]
            template = read("prospects")[position][1]
            custom = dict(version=index["version"], pos=position, age=template["age"], games=template["games"], volume=template["volume"])
            assert client.post("/api/project", json=custom).json() == template["path"]
        assert client.post("/api/project", json=dict(body, active_weeks=19)).status_code == 422
        import httpx
        body = {"model": "test", "prompt": "Review forecast", "evidence": "{}"}
        assert client.post("/api/review", json=body, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
        assert client.post("/api/review", json=dict(body, provider="unknown")).status_code == 422
        assert client.post("/api/review/stream", json=body, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
        assert client.post("/api/review/stream", json=dict(body, provider="unknown")).status_code == 422
        sync_status = client.get("/api/sync/status")
        assert sync_status.status_code == 200
        sync_payload = sync_status.json()
        assert sync_payload["running"] is False and sync_payload["stage"] == "idle" and isinstance(sync_payload["log"], list)
        assert client.get("/api/sync/status", headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
        assert client.post("/api/sync", json={"through": 2026}, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
        with patch("server.httpx.AsyncClient.get", new_callable=AsyncMock) as tags, patch("server.httpx.AsyncClient.post", new_callable=AsyncMock) as ollama:
            endpoint = "http://127.0.0.1:11434/api/generate"
            request = httpx.Request("POST", endpoint)
            tags.return_value = httpx.Response(200, request=request, json={"models": [
                {"name": "test"}, {"name": "example:cloud"}, {"name": "text-embedding"}, {"name": "alias", "remote_model": "x"}]})
            assert client.get("/api/models").json() == {"models": ["test"]}
            assert client.post("/api/review", json=dict(body, model="example:cloud")).status_code == 422
            ollama.side_effect = [httpx.Response(200, request=request, json={"capabilities": ["completion"]}),
                                   httpx.Response(200, request=request, json={"response": "Local review"})]
            assert client.post("/api/review", json=body).json() == {"review": "Local review"}
            assert ollama.await_args.args == (endpoint,) and ollama.await_args.kwargs["json"]["stream"] is False
            ollama.side_effect = [httpx.Response(200, request=request, json={"capabilities": ["completion"]})]
            fake_stream = _FakeStreamResponse([
                json.dumps({"response": "Local "}),
                json.dumps({"response": "stream", "done": True}),
            ])
            with patch("server.httpx.AsyncClient.stream", return_value=fake_stream) as stream_mock:
                streamed = client.post("/api/review/stream", json=body)
                assert streamed.status_code == 200
                assert streamed.headers["content-type"].startswith("text/event-stream")
                events = [json.loads(line[5:].strip()) for line in streamed.text.splitlines() if line.startswith("data:")]
                assert "".join(evt.get("token", "") for evt in events) == "Local stream"
                assert events[-1] == {"done": True}
                assert stream_mock.call_args.args == ("POST", endpoint) and stream_mock.call_args.kwargs["json"]["stream"] is True
            ollama.side_effect = httpx.ConnectError("offline")
            assert client.post("/api/review", json=body).status_code == 503
        with patch.dict(os.environ, {"OPENAI_API_KEY": "not-a-key", "GRIDIRON_OPENAI_MODEL": "test"}), patch("server.httpx.AsyncClient.post", new_callable=AsyncMock) as api:
            assert client.get("/api/models?provider=openai").json() == {"models": ["test"]}
            assert client.post("/api/review", json=dict(body, provider="openai", model="other")).status_code == 422
            api.assert_not_called()
            api.return_value = httpx.Response(200, request=request, json={"output": [
                {"type": "reasoning"}, {"type": "message", "content": [{"type": "output_text", "text": "External review"}]}]})
            assert client.post("/api/review", json=dict(body, provider="openai")).json() == {"review": "External review"}
            assert api.await_args.args == ("https://api.openai.com/v1/responses",)
            assert api.await_args.kwargs["json"]["store"] is False
            assert body["prompt"] in api.await_args.kwargs["json"]["input"]
    print(f"Verified {len(seen):,} profiles, {sum(counts.values()):,} seasons, {len(index['boards'])} draft boards, {len(PRESETS)} presets across 4 roles, API and offline AI checks.")


if __name__ == "__main__":
    verify()
