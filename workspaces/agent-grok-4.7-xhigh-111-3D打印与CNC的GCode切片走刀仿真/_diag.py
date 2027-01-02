from playwright.sync_api import sync_playwright
import json, time

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page(viewport={"width": 1440, "height": 900})
    logs = []
    page.on("console", lambda m: logs.append(m.type + ": " + m.text))
    page.on("pageerror", lambda e: logs.append("pageerror: " + str(e)))
    t0 = time.time()
    page.goto("http://127.0.0.1:9111/index.html", wait_until="domcontentloaded", timeout=60000)
    print("goto", round(time.time()-t0,2), flush=True)
    page.wait_for_function(
        "() => (document.getElementById('status')||{}).textContent.includes('切片完成')",
        timeout=120000,
    )
    print("sliced", round(time.time()-t0,2), flush=True)
    info = page.evaluate(
        """() => ({
          status: document.getElementById('status').textContent,
          layers: document.getElementById('stLayers').textContent,
          lines: document.getElementById('stLines').textContent,
          moves: document.getElementById('stMoves').textContent,
          gcodeDom: document.getElementById('gcodeView').childElementCount,
          sLayer: document.getElementById('sLayer').value + '/' + document.getElementById('sLayer').max
        })"""
    )
    print(json.dumps(info, ensure_ascii=False, indent=2), flush=True)
    t1 = time.time()
    page.screenshot(path="_shot_bracket.png", timeout=60000)
    print("shot", round(time.time()-t1,2), flush=True)
    print("LOGS", logs, flush=True)
    b.close()
