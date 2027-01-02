# -*- coding: utf-8 -*-
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1600, "height": 900})
    page.goto("http://127.0.0.1:8122/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.WindGrid")
    page.wait_for_timeout(1500)
    page.evaluate("() => WindGrid.pauseCruise()")
    pt = page.evaluate("() => WindGrid.projectTurbine(0)")
    page.mouse.click(pt["x"], pt["y"])
    page.wait_for_timeout(1600)
    before = page.evaluate("() => ({ drawer: document.getElementById('drawer').classList.contains('open') })")
    page.mouse.move(800, 420)
    page.mouse.down()
    page.mouse.move(980, 460, steps=12)
    page.mouse.up()
    page.wait_for_timeout(400)
    after = page.evaluate(
        """() => ({
          drawer: document.getElementById('drawer').classList.contains('open'),
          cruise: WindGrid.state.cruise
        })"""
    )
    page.screenshot(path="verify/13-orbit-after-focus.png")
    print(json.dumps({"pt": pt, "before": before, "after": after}, indent=2))
    b.close()
