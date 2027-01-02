from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.goto("http://127.0.0.1:8764/index.html", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("() => window.videoExport", timeout=120000)
    page.evaluate("async () => { await window.videoExport.begin('tour', { fps: 3 }); }")
    out = {}
    for t in [1, 10, 13, 20, 28, 36, 44, 50, 52, 56, 60, 66, 74, 77.5]:
        i = round(t * 3)
        cam = page.evaluate(
            """async (i) => {
              await window.videoExport.frame(i);
              return null;
            }""",
            i,
        )
        # camera is not exported; sample via a debug hook if present
    info = page.evaluate(
        """async () => {
          const samples = [];
          for (const t of [1,10,13,20,28,36,44,50,52,56,60,66,74,77.5]) {
            const i = Math.round(t * 3);
            await window.videoExport.frame(i);
            samples.push({ t, i, cam: window.__cam || null });
          }
          return samples;
        }"""
    )
    print(json.dumps(info, indent=2))
    browser.close()
