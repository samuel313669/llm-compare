from playwright.sync_api import sync_playwright
import json, time

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(60000)
    logs = []
    page.on("console", lambda m: logs.append(m.type + ": " + m.text))
    page.on("pageerror", lambda e: logs.append("pageerror: " + str(e)))
    page.goto("http://127.0.0.1:9111/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => (document.getElementById('status')||{}).textContent.includes('切片完成')", timeout=120000)
    print("ready", flush=True)
    try:
        info = page.evaluate("""() => {
          const sf = window.__sliceflow;
          const mesh = sf.buildModel('vase');
          const loops = sf.sliceMeshAt(mesh, 10);
          return { tris: mesh.length, loops: loops.length, pts: loops.map(l => l.pts.length) };
        }""")
        print("mesh/slice1", json.dumps(info), flush=True)
    except Exception as e:
        print("eval1 fail", e, flush=True)
    print("LOGS", logs, flush=True)
    b.close()
