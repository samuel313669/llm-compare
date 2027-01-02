# -*- coding: utf-8 -*-
import json
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(r"D:\source\test-md\workspaces\agent-grok-4.7-xhigh-55-排序算法音画竞技场")
OUT = ROOT / "docs" / "_verify_out"
OUT.mkdir(parents=True, exist_ok=True)
URL = "http://127.0.0.1:54840/index.html"


def wait_state(page, pred, timeout=20):
    t0 = time.time()
    last = None
    while time.time() - t0 < timeout:
        last = page.evaluate("() => window.SortArena.snapshot()")
        if pred(last):
            return last
        time.sleep(0.05)
    raise TimeoutError(json.dumps(last, ensure_ascii=False))


def main():
    results = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(URL, wait_until="domcontentloaded")
        page.wait_for_function("() => window.SortArena && window.SortArena.selfTest")

        report = page.evaluate("() => window.SortArena.selfTest()")
        failed = [r for r in report if not r["ok"]]
        results["selfTest"] = {"total": len(report), "failed": len(failed), "fails": failed[:10]}

        page.screenshot(path=str(OUT / "teach-idle.png"), full_page=False)

        # teaching run: quick sort at high speed
        page.evaluate(
            """() => {
              const s = window.SortArena;
              s.ui.speed = 100;
              document.getElementById('speedRange').value = 100;
              document.querySelector('#algoGrid button[data-id="quick"]').click();
              document.getElementById('btnStart').click();
            }"""
        )
        snap = wait_state(page, lambda s: s["state"] in ("done", "error"), timeout=15)
        results["teachQuick"] = snap
        page.screenshot(path=str(OUT / "teach-quick-done.png"))

        # pause / reset mid-run
        page.evaluate(
            """() => {
              document.getElementById('btnReset').click();
              document.querySelector('#algoGrid button[data-id="bubble"]').click();
              window.SortArena.ui.speed = 20;
              document.getElementById('btnStart').click();
            }"""
        )
        time.sleep(0.4)
        page.evaluate("() => document.getElementById('btnPause').click()")
        paused = page.evaluate("() => window.SortArena.snapshot()")
        arr_paused = paused["array"]
        time.sleep(0.35)
        still = page.evaluate("() => window.SortArena.snapshot()")
        results["pause"] = {
            "state": paused["state"],
            "stillPaused": still["state"] == "paused",
            "arrayFrozen": still["array"] == arr_paused,
            "cmpFrozen": still["comparisons"] == paused["comparisons"],
        }
        page.evaluate("() => document.getElementById('btnReset').click()")
        reset = page.evaluate("() => window.SortArena.snapshot()")
        results["reset"] = {
            "state": reset["state"],
            "restored": reset["array"] == reset["original"],
            "cmp": reset["comparisons"],
        }

        # visual modes
        for vis, name in [("disk", "disk"), ("scatter", "scatter"), ("bars", "bars")]:
            page.click(f'button[data-vis="{vis}"]')
            time.sleep(0.15)
            page.screenshot(path=str(OUT / f"vis-{name}.png"))

        # distributions
        dist_ok = {}
        for dist in ["reverse", "nearly", "sawtooth", "random"]:
            page.click(f'button[data-dist="{dist}"]')
            time.sleep(0.05)
            snap = page.evaluate("() => window.SortArena.snapshot()")
            dist_ok[dist] = {"n": len(snap["array"]), "sample": snap["array"][:8]}
        results["dists"] = dist_ok

        # size bounds
        page.evaluate(
            """() => {
              const el = document.getElementById('sizeRange');
              el.value = 15; el.dispatchEvent(new Event('input'));
            }"""
        )
        n15 = page.evaluate("() => window.SortArena.snapshot().array.length")
        page.evaluate(
            """() => {
              const el = document.getElementById('sizeRange');
              el.value = 200; el.dispatchEvent(new Event('input'));
            }"""
        )
        n200 = page.evaluate("() => window.SortArena.snapshot().array.length")
        results["size"] = {"n15": n15, "n200": n200}

        # each algorithm animated completion at max speed, n=40
        page.evaluate(
            """() => {
              const el = document.getElementById('sizeRange');
              el.value = 40; el.dispatchEvent(new Event('input'));
              window.SortArena.ui.speed = 100;
            }"""
        )
        animated = []
        for algo in page.evaluate("() => window.SortArena.ALGOS"):
            page.evaluate(
                """(algo) => {
                  document.getElementById('btnReset').click();
                  document.querySelector('#algoGrid button[data-id="' + algo + '"]').click();
                  window.SortArena.ui.speed = 100;
                  document.getElementById('btnStart').click();
                }""",
                algo,
            )
            snap = wait_state(page, lambda s: s["state"] in ("done", "error"), timeout=20)
            animated.append(
                {
                    "algo": algo,
                    "state": snap["state"],
                    "sorted": snap["sorted"],
                    "cmp": snap["comparisons"],
                    "writes": snap["writes"],
                }
            )
        results["animated"] = animated

        # race mode
        page.click('#modeSeg button[data-mode="race"]')
        time.sleep(0.2)
        page.evaluate(
            """() => {
              const el = document.getElementById('sizeRange');
              el.value = 80; el.dispatchEvent(new Event('input'));
              window.SortArena.ui.speed = 100;
              document.getElementById('btnStart').click();
            }"""
        )
        page.screenshot(path=str(OUT / "race-running.png"))
        race = wait_state(
            page,
            lambda s: all(r["state"] in ("done", "error") for r in s["race"]),
            timeout=25,
        )
        results["race"] = race["race"]
        page.screenshot(path=str(OUT / "race-done.png"))

        # race pause/reset
        page.evaluate("() => document.getElementById('btnReset').click()")
        page.evaluate(
            """() => {
              window.SortArena.ui.speed = 30;
              document.getElementById('btnStart').click();
            }"""
        )
        time.sleep(0.3)
        page.evaluate("() => document.getElementById('btnPause').click()")
        mid = page.evaluate("() => window.SortArena.snapshot()")
        time.sleep(0.3)
        mid2 = page.evaluate("() => window.SortArena.snapshot()")
        results["racePause"] = {
            "states": [r["state"] for r in mid["race"]],
            "frozen": [a["comparisons"] for a in mid["race"]]
            == [b["comparisons"] for b in mid2["race"]],
        }

        # mute button exists
        results["mute"] = page.evaluate(
            """() => {
              document.getElementById('btnMute').click();
              return document.getElementById('btnMute').textContent;
            }"""
        )
        results["errors"] = errors
        results["title"] = page.title()
        browser.close()

    (OUT / "report.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
