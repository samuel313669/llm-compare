# -*- coding: utf-8 -*-
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1600, "height": 900})
    page.goto("http://127.0.0.1:8122/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.WindGrid && window.WindGrid.debugCam")
    page.wait_for_timeout(1200)
    page.evaluate("() => WindGrid.pauseCruise()")
    pt = page.evaluate("() => WindGrid.projectTurbine(0)")
    page.mouse.click(pt["x"], pt["y"])
    samples = []
    for _ in range(8):
        page.wait_for_timeout(400)
        samples.append(page.evaluate("() => WindGrid.debugCam()"))
    print(json.dumps({"pt": pt, "samples": samples}, indent=2))
    b.close()
