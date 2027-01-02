from playwright.sync_api import sync_playwright
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "out")
os.makedirs(OUT, exist_ok=True)
URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:9123/index.html"

errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1600, "height": 900})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    resp = page.goto(URL, wait_until="networkidle")
    print("status", resp.status if resp else None)
    page.wait_for_timeout(800)
    page.screenshot(path=os.path.join(OUT, "menu.png"))
    page.get_by_role("button", name="进入关卡选择").click()
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(OUT, "select.png"))
    page.locator(".map-card").first.click()
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(OUT, "battle.png"))
    page.evaluate("document.getElementById('btn-wave').click()")
    page.wait_for_timeout(2500)
    state = page.evaluate("""() => {
      const g = window.__td();
      return g ? { wave: g.wave, active: g.waveActive, enemies: g.enemies.length, spawned: g.stats } : null;
    }""")
    print("wave-state", state)
    page.screenshot(path=os.path.join(OUT, "wave.png"))
    export = page.evaluate("""async () => {
      const runs = window.videoExport.runs;
      const begin = await window.videoExport.begin('demo-1', { fps: 10 });
      await window.videoExport.frame(0);
      await window.videoExport.frame(8);
      window.videoExport.end();
      return { runs, begin };
    }""")
    print("export", json.dumps(export, ensure_ascii=False))
    page.screenshot(path=os.path.join(OUT, "after-export.png"))
    browser.close()

print("errors", errors)
if errors:
    sys.exit(1)
