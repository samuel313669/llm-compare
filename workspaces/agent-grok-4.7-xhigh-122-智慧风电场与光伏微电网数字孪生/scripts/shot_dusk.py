# -*- coding: utf-8 -*-
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1600, "height": 900})
    page.goto("http://127.0.0.1:8122/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.WindGrid")
    page.wait_for_timeout(1200)
    page.click("button[data-tod='dusk']")
    page.wait_for_timeout(800)
    page.screenshot(path="verify/18-dusk.png")
    page.click("button[data-cam='overview']")
    page.wait_for_timeout(1800)
    page.screenshot(path="verify/19-dusk-overview.png")
    b.close()
