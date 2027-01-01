import json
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
    seen = set()
    for file in (SITE / "players").glob("*.json"):
        for key, profile in read("players/" + file.stem).items():
            assert key not in seen and key in ids and ids[key]["unit"] == file.stem
            seen.add(key)
            assert profile["id"] == key and profile["version"] == index["version"]
            seasons = [line["year"] for line in profile["history"]]
            assert seasons == sorted(set(seasons)) == ids[key]["years"]
            counts.update(seasons)
            for line in profile["history"]:
                stats = line["stats"]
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
        with patch("server.httpx.AsyncClient.post", new_callable=AsyncMock) as ollama:
            import httpx
            body = {"model": "test", "prompt": "Review forecast", "evidence": "{}"}
            endpoint = "http://127.0.0.1:11434/api/generate"
            ollama.return_value = httpx.Response(200, json={"response": "Local review"}, request=httpx.Request("POST", endpoint))
            assert client.post("/api/review", json=body).json() == {"review": "Local review"}
            assert ollama.await_args.args == (endpoint,) and ollama.await_args.kwargs["json"]["stream"] is False
            ollama.side_effect = httpx.ConnectError("offline")
            assert client.post("/api/review", json=body).status_code == 503
    print(f"Verified {len(seen):,} profiles, {sum(counts.values()):,} seasons, {len(index['boards'])} draft boards, {len(PRESETS)} presets across 4 roles, API and offline AI checks.")


if __name__ == "__main__":
    verify()
