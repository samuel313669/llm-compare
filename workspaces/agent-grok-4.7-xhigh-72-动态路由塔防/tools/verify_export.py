from playwright.sync_api import sync_playwright

errors = []
with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page(viewport={"width": 1600, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    r = page.goto("http://127.0.0.1:9123/index.html", wait_until="networkidle")
    print("status", r.status)
    page.click('[data-demo="demo-1"]')
    page.wait_for_timeout(1000)
    info = page.evaluate(
        """async () => {
          const begin = await window.videoExport.begin('demo-3', { fps: 10 });
          await window.videoExport.frame(0);
          await window.videoExport.frame(20);
          const g = window.__td();
          const snap = g ? { wave: g.wave, map: g.mapId, enemies: g.enemies.length } : null;
          window.videoExport.end();
          return { begin, snap };
        }"""
    )
    print(info)
    print("errors", errors)
    b.close()
