import json
import os
import sqlite3
import sys
from hashlib import sha256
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


def preview():
    from playwright.sync_api import sync_playwright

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
    representative = receivers[(len(receivers) - 1) // 2]
    print("Cover:", representative["name"], "receiving yards:", representative["value"], "of", len(receivers))
    folder = SITE / "previews"
    folder.mkdir(exist_ok=True)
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
            page = browser.new_page(viewport={"width": 1536, "height": 1100}, reduced_motion="reduce")
            page.set_default_timeout(10000)
            page.route("**/*", serve)
            page.on("pageerror", lambda error: errors.append(str(error)))

            def click(name):
                page.get_by_role("button", name=name, exact=True).click()

            def capture(name, selector):
                page.locator(selector).first.wait_for()
                page.screenshot(path=folder / (name + ".jpg"), quality=90, animations="disabled")

            page.goto(BASE + "?player=" + quote(representative["id"]))
            page.get_by_role("heading", name=representative["name"], exact=True).wait_for()
            assert page.get_by_text("Web edition", exact=True).count() == 1
            assert page.get_by_role("button", name="AI workspace", exact=True).count() == 1
            if representative.get("photo"):
                page.wait_for_function("!document.querySelector('.portrait') || document.querySelector('.portrait').complete", timeout=30000)
                print("Cover portrait:", "loaded" if page.locator(".portrait.loaded").count() else "team fallback")
            click("10Y")
            capture("explorer", ".curve")
            click("Settings")
            click("Daylight")
            capture("themes", ".palette")
            page.get_by_label("Show player photos").uncheck()
            click("Close")
            page.reload()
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
            page.locator(".chartpanel").scroll_into_view_if_needed()
            capture("scenario", ".chartpanel")
            click("Season log")
            capture("seasons", "tbody tr")
            page.locator(".hero").get_by_role("button", name="Compare", exact=True).click()
            page.locator(".comparison h2").wait_for()
            for other in (receivers[len(receivers) // 3], receivers[2 * len(receivers) // 3]):
                page.get_by_placeholder("Search for a player to add").fill(other["name"])
                page.get_by_role("button", name=f"{other['name']} · WR · {other['team']}", exact=True).click()
            capture("comparison", ".comparison section:nth-child(3)")
            click("Custom prospect")
            capture("prospect", "tbody tr")
            click("Draft board")
            page.get_by_label("Team fit", exact=True).select_option("KC")
            capture("draft", "tbody tr")
            click("Depth charts")
            capture("depth", "tbody tr")
            click("Football DNA")
            page.get_by_label("Question", exact=True).select_option("10")
            capture("playbook", ".play svg")
            click("Model lab")
            capture("models", ".weight")
            page.locator(".replay").scroll_into_view_if_needed()
            capture("replay", ".replay tbody tr")
            click("Player explorer")
            click("3Y")
            click("AI prediction")
            assert page.get_by_role("link", name="Open ChatGPT").get_attribute("href") == "https://chatgpt.com/"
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
