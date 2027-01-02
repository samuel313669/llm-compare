from pathlib import Path
from playwright.sync_api import sync_playwright
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "verify-shots"

req = urllib.request.urlopen("http://127.0.0.1:8764/index.html")
print("INDEX", req.status, req.getheader("Content-Type"))

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = browser.new_page(viewport={"width": 1600, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8764/index.html", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("() => window.__fleetInfo && window.videoExport", timeout=120000)
    info = page.evaluate("() => window.__fleetInfo")
    exp = page.evaluate(
        """async () => {
          const a = await window.videoExport.begin('tour', { fps: 60 });
          await window.videoExport.frame(0);
          await window.videoExport.frame(1);
          await window.videoExport.frame(a.frames - 1);
          const tEnd = window.__cam;
          window.videoExport.end();
          return { runs: window.videoExport.runs, frames60: a.frames, tEnd };
        }"""
    )
    page.evaluate("async () => { await window.videoExport.begin('tour', { fps: 3 }); await window.videoExport.frame(108); }")
    page.screenshot(path=str(OUT / "final-core.png"))
    page.evaluate("async () => { await window.videoExport.frame(180); }")
    page.screenshot(path=str(OUT / "final-combat.png"))
    page.evaluate("() => window.videoExport.end()")
    print("INFO", info)
    print("EXPORT", exp)
    print("ERRORS", errors)
    browser.close()

for name in ["index.html", "docs/plan.md", "设计说明.md"]:
    p = ROOT / name
    print("FILE", name, p.exists(), p.stat().st_size if p.exists() else 0)
