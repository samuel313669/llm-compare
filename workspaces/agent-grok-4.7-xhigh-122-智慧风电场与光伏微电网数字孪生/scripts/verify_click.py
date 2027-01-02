# -*- coding: utf-8 -*-
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1600, "height": 900})
    page.goto("http://127.0.0.1:8122/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.WindGrid")
    page.wait_for_timeout(1800)
    page.evaluate("() => WindGrid.applyFault('icing')")
    page.wait_for_timeout(900)
    icing = page.evaluate(
        """() => ({
          onlineFlags: WindGrid.turbines.map(t => t.online),
          faults: WindGrid.turbines.map(t => t.fault),
          rate: WindGrid.state.onlineRate,
          kpi: document.getElementById('k-onl').innerText
        })"""
    )
    pts = page.evaluate(
        """() => {
          WindGrid.pauseCruise();
          return WindGrid.turbines.map((_, i) => ({ i, ...WindGrid.projectTurbine(i) }));
        }"""
    )
    vis = [pt for pt in pts if 300 < pt["x"] < 1280 and 150 < pt["y"] < 680]
    click = None
    if vis:
        page.mouse.click(vis[0]["x"], vis[0]["y"])
        page.wait_for_timeout(1400)
        click = page.evaluate(
            """() => ({
              drawer: document.getElementById('drawer').classList.contains('open'),
              tele: document.getElementById('tele').innerText
            })"""
        )
        page.screenshot(path="verify/12-click.png")
    print(json.dumps({"icing": icing, "proj": pts, "visible": vis, "click": click}, ensure_ascii=False, indent=2))
    b.close()
