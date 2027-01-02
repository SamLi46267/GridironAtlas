import json
import os
import sqlite3
import sys
from hashlib import sha256
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.parse import quote, urlsplit
from urllib.request import urlopen

from ingest import DB, ROOT, load

SITE = ROOT / "site"
BASE = "https://samli46267.github.io/GridironAtlas/"


def output(name, value):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as stream:
        print(f"{name}={value}", file=stream)


def published(path):
    with urlopen(BASE + path + "?run=" + os.environ["GITHUB_RUN_ID"], timeout=40) as response:
        return json.load(response)


def check():
    digest = sha256()
    with sqlite3.connect(DB) as conn:
        for name, payload in conn.execute("select source,payload from feeds order by source"):
            digest.update(name.encode())
            digest.update(payload.encode())
        games = load(conn, "schedules/games")
    candidate = dict(commit=os.environ["GITHUB_SHA"], feeds=digest.hexdigest(),
                     lastGame=max(int(game["season"]) * 100 + int(game["week"]) for game in games))
    try:
        previous = published("release.json")
    except HTTPError as error:
        if error.code != 404 or os.environ["GITHUB_EVENT_NAME"] != "workflow_dispatch":
            raise
        previous = {}
    if candidate["lastGame"] < previous.get("lastGame", 0):
        raise ValueError("Refusing to roll back the schedule")
    if candidate == previous:
        print("No changes to feeds or application. Keeping the verified site.")
        output("publish", "false")
        return
    SITE.mkdir(exist_ok=True)
    (SITE / "release.json").write_text(json.dumps(candidate), encoding="utf-8")
    output("publish", "true")


def previous_preview(name):
    try:
        with urlopen(BASE + "previews/portraits/" + name + ".jpg", timeout=8) as response:
            image = response.read(4_000_000)
            if image.startswith(b"\xff\xd8\xff") and image.endswith(b"\xff\xd9"):
                return image
    except (OSError, HTTPException) as error:
        print(f"::warning::Could not retrieve {name}: {error}")
    return None


def preview():
    from playwright.sync_api import TimeoutError as PhotoTimeout, sync_playwright

    raw = (SITE / "data/index.json").read_bytes()
    index = json.loads(raw)
    players = index["players"]
    if os.environ["GITHUB_EVENT_NAME"] == "schedule":
        old = published("data/index.json")
        missing = {row["id"] for row in old["players"]} - {row["id"] for row in players}
        if missing:
            raise ValueError(f"Review {len(missing)} disappearing player IDs before manual publication")
    receivers = sorted((row for row in players if row["last"] == index["end"] and row["pos"] == "WR"
                        and len(row["years"]) >= 4 and (row["value"] or 0) > 0),
                       key=lambda row: (row["value"], row["name"]))
    middle = (len(receivers) - 1) // 2
    representative = receivers[min((i for i, row in enumerate(receivers) if row.get("photo")),
                                   key=lambda index: abs(index - middle), default=middle)]
    others = [row for row in receivers if row != representative]
    pictured = [row for row in others if row.get("photo")]
    if len(pictured) < 2:
        pictured = others
    print("Cover:", representative["name"], "receiving yards:", representative["value"], "of", len(receivers))
    folder = SITE / "previews" / "portraits"
    folder.mkdir(parents=True, exist_ok=True)
    errors = []

    def serve(route):
        if route.request.resource_type == "image" and route.request.url.startswith("https://static.www.nfl.com/image/"):
            route.continue_()
            return
        if not route.request.url.startswith(BASE):
            route.abort()
            return
        relative = urlsplit(route.request.url[len(BASE):]).path or "index.html"
        path = (SITE / relative).resolve()
        if not path.is_relative_to(SITE) or not path.is_file():
            errors.append(relative)
            route.abort()
            return
        route.fulfill(path=path)

    with sync_playwright() as driver:
        browser = driver.chromium.launch()
        try:
            page = browser.new_page(viewport={"width": 1536, "height": 1280}, reduced_motion="reduce")
            page.set_default_timeout(10000)
            page.route("**/*", serve)
            page.on("pageerror", lambda error: errors.append(str(error)))

            def click(name):
                page.get_by_role("button", name=name, exact=True).click()

            def capture(name, selector, *photos):
                page.locator(selector).first.wait_for()
                path = folder / (name + ".jpg")
                if photos:
                    try:
                        page.wait_for_function(
                            """checks => checks.every(([selector, count]) =>
                                [...document.querySelectorAll(selector)].filter(img => {
                                    const rect = img.getBoundingClientRect()
                                    return img.naturalWidth > 0 && rect.top >= 0 && rect.bottom <= innerHeight
                                }).length >= count)""", arg=photos, timeout=8000)
                    except PhotoTimeout:
                        previous = previous_preview(name)
                        if previous:
                            path.write_bytes(previous)
                            print(f"::warning::Photos unavailable for {name}; retained published preview")
                            return
                        print(f"::warning::No prior {name} preview available; using team graphics")
                    else:
                        print(f"Verified {name} portraits")
                page.screenshot(path=path, quality=90, animations="disabled")

            hero = (".hero .portrait.loaded", 1)
            directory = (".directory .headshot.loaded", 3)
            table = ("tbody .headshot.loaded", 1)
            page.goto(BASE + "?player=" + quote(representative["id"]), wait_until="domcontentloaded")
            page.get_by_role("heading", name=representative["name"], exact=True).wait_for()
            assert page.get_by_text("Web edition", exact=True).count() == 1
            assert page.get_by_role("button", name="AI workspace", exact=True).count() == 1
            page.locator(".hero .tier").first.wait_for()
            click("10Y")
            capture("explorer", ".curve", hero, directory)
            page.locator(".tracking-lab").wait_for()
            page.locator(".tier-odds-bar").wait_for()
            page.locator(".driver-list").wait_for()
            page.get_by_label("Player hierarchy").select_option("5")
            assert page.locator(".playerrow").count() and not page.locator(".playerrow:not(:has(.tier-5))").count()
            page.get_by_label("Season", exact=True).select_option(str(index["end"]))
            page.get_by_label("Player hierarchy").select_option("rookie")
            page.locator(".playerrow .rookie").first.wait_for()
            assert not page.locator(".playerrow:not(:has(.rookie))").count()
            rookie = page.locator(".playerrow").first
            rookie_name = rookie.locator("strong").inner_text()
            rookie.click()
            page.get_by_role("heading", name=rookie_name, exact=True).wait_for()
            capture("rookies", ".playerrow .rookie", hero, directory)
            page.get_by_label("Player hierarchy").select_option("")
            page.get_by_label("Season", exact=True).select_option("2020")
            page.get_by_placeholder("Filter by name").fill("Derrick Henry")
            henry = page.locator(".playerrow").filter(has_text="Derrick Henry")
            assert henry.locator(".emblem span").text_content() == "TEN"
            henry.click()
            page.get_by_role("heading", name="Derrick Henry", exact=True).wait_for()
            assert "Tennessee Titans" in page.locator(".hero .position").inner_text()
            detail = page.locator(".hero-tiers").inner_text()
            assert "Selected 2020" in detail and "Latest" in detail and "Career peak" in detail
            assert "2,027" in page.locator(".metrics").inner_text()
            page.goto(BASE + "?player=" + quote(representative["id"]), wait_until="domcontentloaded")
            page.get_by_role("heading", name=representative["name"], exact=True).wait_for()
            click("10Y")
            click("Settings")
            click("Daylight")
            capture("themes", ".palette", hero)
            page.get_by_label("Show player photos").uncheck()
            click("Close")
            page.reload(wait_until="domcontentloaded")
            page.locator(".hero .helmet").wait_for()
            assert page.locator("html").get_attribute("data-theme") == "day"
            assert not page.locator(".portrait,.headshot").count()
            click("Settings")
            click("Dark War-Room")
            page.get_by_label("Show player photos").check()
            click("Close")
            click("What-If")
            click("More volume +25%")
            assert not page.get_by_role("button", name="Run simulation").count()
            capture("scenario", ".chartpanel", hero)
            click("Season log")
            capture("seasons", "tbody tr", hero)
            page.locator(".hero").get_by_role("button", name="Compare", exact=True).click()
            page.locator(".comparison h2").wait_for()
            for other in (pictured[len(pictured) // 3], pictured[2 * len(pictured) // 3]):
                page.get_by_placeholder("Search for a player to add").fill(other["name"])
                page.get_by_role("button", name=f"{other['name']} · WR · {other['team']}", exact=True).click()
            page.locator(".comparison section:nth-child(3)").wait_for()
            page.get_by_role("button", name="Full Career (by Age)", exact=True).wait_for()
            page.locator(".comparison").scroll_into_view_if_needed()
            capture("comparison", ".comparison section:nth-child(3)", (".comparison .headshot.loaded", 3))
            click("Custom prospect")
            capture("prospect", "tbody tr")
            click("Draft board")
            page.get_by_label("Draft year").select_option(str(index["latestDraft"]))
            page.get_by_label("Team fit", exact=True).select_option("KC")
            click("Reveal outcomes")
            capture("draft", "tbody tr", table)
            click("Depth charts")
            page.get_by_role("tab", name="2D Field", exact=True).wait_for()
            page.get_by_role("tab", name="3D / WebXR Stadium", exact=True).wait_for()
            capture("depth", "tbody tr", table)
            click("Football DNA")
            page.get_by_label("Question", exact=True).select_option("10")
            page.get_by_role("tab", name="2D Playbook", exact=True).wait_for()
            page.get_by_role("tab", name="3D / WebXR", exact=True).wait_for()
            capture("playbook", ".play svg")
            click("Model lab")
            capture("models", ".weight")
            page.locator(".replay-stage").wait_for()
            page.locator(".calibration-chart").wait_for()
            page.locator(".replay").scroll_into_view_if_needed()
            capture("replay", ".replay tbody tr", (".replay .headshot.loaded", 1))
            click("Player explorer")
            click("3Y")
            click("AI prediction")
            assert page.get_by_role("link", name="Open ChatGPT").get_attribute("href") == "https://chatgpt.com/"
            page.locator(".ai-presets").wait_for()
            assert page.locator(".ai-presets button").count() == 4
            assert not page.locator("option[value=ollama],option[value=openai]").count()
            assert '"horizon":3' in page.get_by_label("Complete brief").input_value()
            page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
            click("Copy brief")
            assert '"horizon":3' in page.evaluate("navigator.clipboard.readText()")
            capture("ai", ".ai")
            page.get_by_label("AI response", exact=True).fill("Estimate: 321")
            page.get_by_text("AI estimate", exact=True).wait_for()
            page.locator("nav").get_by_role("button", name="Player explorer").click()
            click("Player DNA")
            assert '"task":"style"' in page.get_by_label("Complete brief").input_value()
            assert not page.get_by_label("AI response", exact=True).input_value()
            click("Football DNA")
            click("Express 30")
            for question in range(30):
                for choice in range(4 if question >= 10 and question % 7 == 0 else 1):
                    page.locator(".answer").nth(choice).click()
                click("Next" if question < 29 else "Finish")
            page.locator(".dna-radar-dual").wait_for()
            click("Analyze my Football DNA")
            assert page.get_by_label("Complete brief").input_value().count('"choicesInOrder"') == 30
            click("Model lab")
            click("中文")
            page.get_by_role("heading", name="模型实验室", exact=True).wait_for()
            assert not errors, errors
        finally:
            browser.close()
    output("version", index["version"])
    output("index_hash", sha256(raw).hexdigest())


if __name__ == "__main__":
    {"check": check, "preview": preview}[sys.argv[1]]()
