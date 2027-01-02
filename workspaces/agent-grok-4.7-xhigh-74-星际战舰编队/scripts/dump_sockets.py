from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.goto("http://127.0.0.1:8764/index.html", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("() => window.__fleetInfo", timeout=120000)
    data = page.evaluate("() => window.__fleetDebug || window.__fleetInfo")
    print(json.dumps(data, indent=2))
    browser.close()
