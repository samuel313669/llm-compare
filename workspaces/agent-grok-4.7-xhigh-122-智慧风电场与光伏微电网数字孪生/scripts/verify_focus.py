# -*- coding: utf-8 -*-
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1600, "height": 900})
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto("http://127.0.0.1:8122/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.WindGrid")
    page.wait_for_timeout(1600)
    page.evaluate("() => WindGrid.pauseCruise()")
    pt = page.evaluate("() => WindGrid.projectTurbine(0)")
    page.mouse.click(pt["x"], pt["y"])
    page.wait_for_timeout(2800)
    info = page.evaluate(
        """() => ({
          drawer: document.getElementById('drawer').classList.contains('open'),
          tele: document.getElementById('tele').innerText
        })"""
    )
    page.screenshot(path="verify/14-focus-wait.png")
    page.click("button[data-cam='ridge']")
    page.wait_for_timeout(2200)
    page.screenshot(path="verify/15-ridge.png")
    page.click("button[data-tod='dusk']")
    page.wait_for_timeout(700)
    page.screenshot(path="verify/16-dusk.png")
    print(json.dumps({"pt": pt, "info": info, "errs": errs}, ensure_ascii=False, indent=2))
    b.close()
