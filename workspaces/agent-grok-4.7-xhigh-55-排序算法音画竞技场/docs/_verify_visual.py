# -*- coding: utf-8 -*-
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(r"D:\source\test-md\workspaces\agent-grok-4.7-xhigh-55-排序算法音画竞技场\docs\_verify_out")
OUT.mkdir(parents=True, exist_ok=True)
URL = "http://127.0.0.1:54840/index.html"

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_function("() => window.SortArena")
    page.screenshot(path=str(OUT / "teach-idle2.png"))
    code_h = page.evaluate("() => document.getElementById('pseudo').getBoundingClientRect().height")
    code_lines = page.evaluate("() => document.querySelectorAll('#pseudo div').length")
    print("pseudo height", code_h, "lines", code_lines)

    page.evaluate(
        """() => {
          window.SortArena.ui.speed = 18;
          document.getElementById('speedRange').value = 18;
          document.querySelector('#algoGrid button[data-id="quick"]').click();
          document.getElementById('btnStart').click();
        }"""
    )
    time.sleep(1.2)
    page.evaluate("() => document.getElementById('btnPause').click()")
    page.screenshot(path=str(OUT / "teach-mid-quick.png"))
    snap = page.evaluate("() => window.SortArena.snapshot()")
    print("mid", snap["state"], snap["comparisons"], snap["writes"])

    page.click('button[data-vis="scatter"]')
    time.sleep(0.1)
    page.screenshot(path=str(OUT / "vis-scatter2.png"))

    page.click('#modeSeg button[data-mode="race"]')
    page.evaluate(
        """() => {
          const el = document.getElementById('sizeRange');
          el.value = 90; el.dispatchEvent(new Event('input'));
          window.SortArena.ui.speed = 28;
          document.getElementById('speedRange').value = 28;
          document.getElementById('btnStart').click();
        }"""
    )
    time.sleep(1.6)
    page.screenshot(path=str(OUT / "race-mid.png"))
    print("race", page.evaluate("() => window.SortArena.snapshot().race"))
    print("errors", errors)
    browser.close()
