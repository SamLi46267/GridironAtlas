import json
import os
import re
from math import isfinite
from collections import Counter
from unittest.mock import AsyncMock, patch
from server import SITE, app, bundle
from fastapi.testclient import TestClient
from build import PRESETS, WEEK_PRESETS, YEARS
from model import ROLES
from ingest import sources


def read(name):
    return json.loads((SITE / (name + ".json")).read_text(encoding="utf-8"))


def verify():
    index = read("index")
    lab = read("lab")
    ids = {row["id"]: row for row in index["players"]}
    photos = [row["photo"] for row in ids.values() if row.get("photo")]
    assert len(photos) > len(ids) // 2 and all(re.fullmatch(r"(private|upload)/[a-zA-Z0-9_-]+", photo) for photo in photos)
    assert len(ids) == len(index["players"]) == len(bundle()["vectors"])
    assert index["version"] == bundle()["version"]
    assert index["weekPresets"] == WEEK_PRESETS
    assert not any(path.is_symlink() or (path.is_file() and path.suffix not in
                   {".js", ".css", ".svg", ".html", ".json", ".jpg"}) for path in SITE.parent.rglob("*"))
    allowed = set(sources(index["end"]))
    assert all(name in allowed and url.startswith("https://github.com/nflverse/nflverse-data/releases/download/" + name + ".")
               for name, url, *_ in lab["feeds"])
    assert {row["year"] for row in lab["audit"]} == set(range(1991, index["end"] + 1))
    teams = read("teams")
    assert len({row["team"] for row in teams["depth"]}) == 32
    assert len(teams["style"][str(index["end"])]) == 32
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
            assert [line["tier"] for line in profile["history"]] == ids[key]["tiers"]
            assert sum("rookie" in line["tier"] for line in profile["history"]) <= 1
            counts.update(seasons)
            for line in profile["history"]:
                stats = line["stats"]
                tier = line["tier"]
                level = tier["level"]
                assert type(level) is int and 0 <= level <= 5
                tiers[level] += 1
                if level:
                    assert tier["basis"] in stats and tier["peers"] >= 12 and 0 <= tier["percentile"] <= 100
                    if tier["workload"] or tier["limited"]:
                        assert level <= 2
                    if "rookie" in tier:
                        assert 1 <= tier["rookie"] <= 5 and line["year"] == seasons[0]
                else:
                    assert tier == {"level": 0}
                assert all(isinstance(value, (int, float)) and isfinite(value) for value in stats.values())
                assert all(value >= 0 for name, value in stats.items() if "yards" not in name)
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
