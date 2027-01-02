from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page(viewport={"width": 1280, "height": 720})
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("crash", lambda: errs.append("CRASH"))
    page.goto("http://127.0.0.1:8123/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.SmartPort && window.SmartPort.state.simTime > 0.2", timeout=45000)
    print("LOADED", page.evaluate("() => ({t: window.SmartPort.state.simTime, n: window.SmartPort.agvs.length})"))
    page.evaluate("() => { window.SmartPort.state.speed = 5; window.SmartPort.state.paused = false; }")
    for i in range(8):
        page.wait_for_timeout(5000)
        snap = page.evaluate("""() => ({
          t:+window.SmartPort.state.simTime.toFixed(1),
          done: window.SmartPort.state.done,
          ship: window.SmartPort.shipRemaining(),
          moving: window.SmartPort.agvs.filter(a=>a.speed>0.4).length,
          yielding: window.SmartPort.agvs.filter(a=>a.yielding).length,
          parked: window.SmartPort.agvs.filter(a=>a.park && a.status==='idle').length,
          sts: window.SmartPort.stsList.map(s=>s.phase+ (s.box?':'+s.box.id:'')),
          logs: [...document.querySelectorAll('#logs div')].slice(0,4).map(d=>d.innerText)
        })""")
        print("SNAP", json.dumps(snap, ensure_ascii=False))
    print("ERRS", errs)
    page.screenshot(path="verify-running.png", timeout=60000)
    b.close()
