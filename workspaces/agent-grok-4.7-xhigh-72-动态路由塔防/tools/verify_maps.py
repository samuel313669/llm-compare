from playwright.sync_api import sync_playwright
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "out")
os.makedirs(OUT, exist_ok=True)
URL = "http://127.0.0.1:9123/index.html"
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1600, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(URL, wait_until="networkidle")
    page.get_by_role("button", name="进入关卡选择").click()
    cards = page.locator(".map-card")
    for i, name in enumerate(["intranet", "backbone", "airgap"]):
        if i:
            page.evaluate("document.getElementById('btn-menu').click()")
            page.wait_for_timeout(200)
            page.evaluate("document.getElementById('m-select').click()")
            page.wait_for_timeout(200)
        cards.nth(i).click()
        page.wait_for_timeout(900)
        page.screenshot(path=os.path.join(OUT, f"map-{name}.png"))
        info = page.evaluate("() => { const g = window.__td(); return g && { map: g.mapId, routes: Object.keys(g.routes), nodes: g.map.nodes.length }; }")
        print(name, info)
    page.evaluate("document.querySelector('[data-demo=\"demo-2\"]').click()")
    page.wait_for_timeout(1500)
    page.screenshot(path=os.path.join(OUT, "demo2.png"))
    browser.close()

print("errors", errors)
if errors:
    sys.exit(1)
