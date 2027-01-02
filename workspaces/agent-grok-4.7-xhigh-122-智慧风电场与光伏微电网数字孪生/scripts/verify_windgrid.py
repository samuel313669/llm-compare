# -*- coding: utf-8 -*-
"""Headless verification for WindGrid Twin."""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "verify"
OUT.mkdir(exist_ok=True)
URL = "http://127.0.0.1:8122/index.html"


def dump(page, name):
    page.screenshot(path=str(OUT / f"{name}.png"), full_page=False)


def snap(page):
    return page.evaluate(
        """() => {
          const g = window.WindGrid;
          return {
            gen: g.state.genTotal,
            windMW: g.state.genWind,
            pvMW: g.state.genPV,
            load: g.state.loadMW,
            freq: g.state.freq,
            soc: g.ess.soc,
            essMW: g.ess.powerMW,
            wind: g.state.wind,
            dir: g.state.windDir,
            timeH: g.state.timeH,
            rpm: g.turbines.map(t => +t.rpm.toFixed(2)),
            pitch: g.turbines.map(t => +t.pitch.toFixed(1)),
            yaw: g.turbines.map(t => +(t.yawAngle * 180 / Math.PI).toFixed(1)),
            faults: g.turbines.map(t => t.fault),
            online: g.state.onlineRate,
            banner: document.getElementById('banner').textContent,
            orders: document.getElementById('order-list').innerText,
            drawer: document.getElementById('drawer').classList.contains('open'),
            tele: document.getElementById('tele').innerText,
            kpiGen: document.getElementById('k-gen').innerText
          };
        }"""
    )


def poll(page, pred, timeout=40):
    t0 = time.time()
    last = None
    while time.time() - t0 < timeout:
        last = snap(page)
        if pred(last):
            return last
        page.wait_for_timeout(400)
    raise TimeoutError(json.dumps(last, ensure_ascii=False))


def yaw_err(yaw, target):
    d = abs((yaw - target + 180) % 360 - 180)
    return d


def main():
    report = {"console": [], "steps": {}}
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--ignore-gpu-blocklist", "--enable-webgl"],
        )
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("console", lambda m: report["console"].append({"type": m.type, "text": m.text}))
        page.on("pageerror", lambda e: report["console"].append({"type": "pageerror", "text": str(e)}))
        page.goto(URL, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_function("() => window.WindGrid && window.WindGrid.turbines.length === 7", timeout=30000)
        report["steps"]["boot"] = poll(page, lambda s: min(s["rpm"]) > 8, timeout=40)
        dump(page, "01-overview")

        page.evaluate("() => { WindGrid.pauseCruise(); WindGrid.setDir(180); }")
        report["steps"]["yaw"] = poll(page, lambda s: all(yaw_err(y, 180) < 12 for y in s["yaw"]), timeout=40)
        dump(page, "02-yaw")

        page.evaluate("() => WindGrid.setWind(27)")
        report["steps"]["cutout"] = poll(
            page, lambda s: min(s["pitch"]) > 80 and max(s["rpm"]) < 1.2, timeout=40
        )
        dump(page, "03-cutout")

        page.evaluate("() => { WindGrid.setWind(9.6); WindGrid.setDir(42); }")
        poll(page, lambda s: min(s["rpm"]) > 6 and max(s["pitch"]) < 25, timeout=40)

        page.click("button[data-tod='night']")
        page.wait_for_timeout(800)
        dump(page, "04-night")
        report["steps"]["night"] = snap(page)

        page.click("button[data-tod='day']")
        page.wait_for_timeout(400)
        page.click("button[data-fault='gearbox']")
        report["steps"]["fault"] = poll(page, lambda s: s["faults"][2] == "gearbox", timeout=10)
        dump(page, "05-fault")

        page.click("#order-list button[data-dispatch]")
        page.click("#order-list button[data-repair]")
        report["steps"]["repair"] = poll(page, lambda s: s["faults"][2] is None, timeout=10)
        dump(page, "06-repair")

        page.evaluate("() => WindGrid.pauseCruise()")
        page.click("button[data-cam='ridge']")
        page.wait_for_timeout(2000)
        pt = page.evaluate("() => WindGrid.projectTurbine(0)")
        page.mouse.click(pt["x"], pt["y"])
        page.wait_for_timeout(1800)
        dump(page, "07-focus")
        report["steps"]["focus"] = snap(page)
        report["click"] = pt

        page.click("button[data-fault='icing']")
        report["steps"]["icing"] = poll(page, lambda s: s["faults"][4] == "icing", timeout=10)
        dump(page, "08-icing")

        page.click("button[data-cam='pv']")
        page.wait_for_timeout(1800)
        dump(page, "09-pv")

        page.click("button[data-cam='sub']")
        page.wait_for_timeout(1800)
        dump(page, "10-sub")

        page.evaluate("() => { WindGrid.setLoad(16.8); WindGrid.setTime(19.2); }")
        page.wait_for_timeout(1500)
        dump(page, "11-peak")
        report["steps"]["peak"] = snap(page)

        browser.close()

    (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    summary = {
        "console_errors": [c for c in report["console"] if c["type"] in ("error", "pageerror")],
        "boot_rpm": report["steps"]["boot"]["rpm"],
        "yaw": report["steps"]["yaw"]["yaw"],
        "cutout_pitch": report["steps"]["cutout"]["pitch"],
        "cutout_rpm": report["steps"]["cutout"]["rpm"],
        "cutout_windMW": report["steps"]["cutout"]["windMW"],
        "faults": report["steps"]["fault"]["faults"],
        "repair_online": report["steps"]["repair"]["online"],
        "drawer": report["steps"]["focus"]["drawer"],
        "tele": report["steps"]["focus"]["tele"][:220],
        "icing": report["steps"]["icing"]["faults"],
        "peak_ess": report["steps"]["peak"]["essMW"],
        "peak_load": report["steps"]["peak"]["load"],
        "click": report.get("click"),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    bad = bool(summary["console_errors"]) or (not summary["drawer"]) or summary["cutout_windMW"] > 0.4
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
