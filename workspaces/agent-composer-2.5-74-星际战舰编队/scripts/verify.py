from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "verify-shots"
OUT.mkdir(exist_ok=True)

TIMES = [1.0, 10.0, 13.0, 20.0, 28.0, 36.0, 44.0, 52.0, 56.0, 60.0, 66.0, 77.5]


def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--use-gl=angle", "--ignore-gpu-blocklist"])
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.goto("http://127.0.0.1:8774/index.html", wait_until="domcontentloaded", timeout=60000)
        page.wait_for_function("() => window.__fleetInfo && window.videoExport", timeout=120000)
        info = page.evaluate("() => window.__fleetInfo")
        export_info = page.evaluate(
            """async () => {
              const r = await window.videoExport.begin('tour', { fps: 3 });
              await window.videoExport.frame(0);
              return { runs: window.videoExport.runs, frames: r.frames };
            }"""
        )
        for t in TIMES:
            page.evaluate(
                """async (t) => {
                  const fps = 3;
                  const i = Math.round(t * fps);
                  await window.videoExport.frame(i);
                }""",
                t,
            )
            page.wait_for_timeout(80)
            page.screenshot(path=str(OUT / f"t{int(t):02d}.png"), full_page=False)
        page.evaluate("() => window.videoExport.end()")
        browser.close()
    print("INFO", info)
    print("EXPORT", export_info)
    print("ERRORS", errors)
    print("SHOTS", sorted(p.name for p in OUT.glob("*.png")))


if __name__ == "__main__":
    main()
