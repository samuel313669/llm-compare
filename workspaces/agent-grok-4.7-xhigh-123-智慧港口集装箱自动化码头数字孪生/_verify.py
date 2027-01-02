from playwright.sync_api import sync_playwright
import json, os

OUT = os.path.dirname(os.path.abspath(__file__))
URL = "http://127.0.0.1:8123/index.html"

def dump_state(page):
    return page.evaluate("""() => {
      const sp = window.SmartPort;
      if (!sp) return { error: 'SmartPort missing', title: document.title };
      return {
        simTime: +sp.state.simTime.toFixed(2),
        done: sp.state.done,
        ship: sp.shipRemaining(),
        yard: sp.yardOccupied(),
        mode: sp.state.mode,
        view: sp.state.view,
        paused: sp.state.paused,
        speed: sp.state.speed,
        stsFault: sp.state.stsFault,
        roadblock: sp.state.roadblock,
        agvs: sp.agvs.map(a => ({
          id: a.id, status: a.status, task: a.task,
          x: +a.x.toFixed(1), z: +a.z.toFixed(1),
          bat: +a.battery.toFixed(1), box: a.box && a.box.id,
          dest: a.dest, speed: +a.speed.toFixed(2), yielding: a.yielding
        })),
        sts: sp.stsList.map(s => ({
          id: s.id, phase: s.phase, fault: s.fault,
          agv: s.agv && s.agv.id, hoist: +s.hoist.toFixed(2),
          tz: +s.trolleyZ.toFixed(2), box: s.box && s.box.id
        })),
        rmg: sp.rmgList.map(r => ({
          id: r.id, phase: r.phase, x: +r.x.toFixed(1), z: +r.z.toFixed(1),
          agv: r.agv && r.agv.id, box: r.box && r.box.id
        })),
        kpis: {
          teu: document.getElementById('kTeu').innerText,
          done: document.getElementById('kDone').innerText,
          ship: document.getElementById('kShip').innerText,
          yard: document.getElementById('kYard').innerText,
          cycle: document.getElementById('kCycle').innerText,
          active: document.getElementById('kActive').innerText,
          yc: document.getElementById('kYc').innerText,
          mode: document.getElementById('kMode').innerText
        },
        logs: [...document.querySelectorAll('#logs div')].slice(0, 14).map(d => d.innerText)
      };
    }""")

def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.goto(URL, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_function("() => window.SmartPort && window.SmartPort.state.simTime > 0.2", timeout=45000)
        page.wait_for_timeout(1200)
        page.screenshot(path=os.path.join(OUT, "verify-bird.png"))
        s0 = dump_state(page)

        page.click("button[data-speed='5']", timeout=5000)
        page.wait_for_timeout(12000)
        s1 = dump_state(page)
        page.screenshot(path=os.path.join(OUT, "verify-running.png"))

        page.click("button[data-view='sts']", timeout=5000)
        page.wait_for_timeout(1400)
        page.screenshot(path=os.path.join(OUT, "verify-sts.png"))

        page.click("button[data-view='heat']", timeout=5000)
        page.wait_for_timeout(1400)
        page.screenshot(path=os.path.join(OUT, "verify-heat.png"))

        page.click("button[data-view='fp']", timeout=5000)
        page.wait_for_timeout(1000)
        page.screenshot(path=os.path.join(OUT, "verify-fp.png"))

        page.click("button[data-view='bird']", timeout=5000)
        page.wait_for_timeout(900)
        page.click("#btnFaultSts", timeout=5000)
        page.wait_for_timeout(1200)
        s_fault = dump_state(page)
        page.screenshot(path=os.path.join(OUT, "verify-fault.png"))

        page.click("#btnBlock", timeout=5000)
        page.wait_for_timeout(1200)
        s_block = dump_state(page)
        page.screenshot(path=os.path.join(OUT, "verify-block.png"))

        page.click("#btnPeak", timeout=5000)
        page.wait_for_timeout(2000)
        s_peak = dump_state(page)

        page.click("#btnRepair", timeout=5000)
        page.click("#btnClear", timeout=5000)
        page.wait_for_timeout(600)
        s_recover = dump_state(page)

        page.click("#btnMode", timeout=5000)
        page.wait_for_timeout(400)
        s_mode = dump_state(page)

        page.click("button[data-speed='0']", timeout=5000)
        paused_t = page.evaluate("() => window.SmartPort.state.simTime")
        page.wait_for_timeout(600)
        paused_t2 = page.evaluate("() => window.SmartPort.state.simTime")

        page.evaluate("() => { window.SmartPort.setView('bird'); }")
        page.wait_for_timeout(400)
        page.mouse.click(820, 430)
        inspect_visible = page.evaluate("() => document.getElementById('inspect').style.display")

        result = {
            "errors": errors,
            "s0": {k: s0[k] for k in ("simTime","done","ship","yard","kpis","logs") if k in s0},
            "s0_agv": s0.get("agvs"),
            "s0_sts": s0.get("sts"),
            "s1": {k: s1[k] for k in ("simTime","done","ship","yard","kpis","logs") if k in s1},
            "s1_agv": s1.get("agvs"),
            "s1_sts": s1.get("sts"),
            "s1_rmg": s1.get("rmg"),
            "fault": {"stsFault": s_fault.get("stsFault"), "sts": s_fault.get("sts"), "logs": s_fault.get("logs")},
            "block": {"roadblock": s_block.get("roadblock"), "logs": s_block.get("logs")},
            "peak": {"charging": [a for a in s_peak.get("agvs", []) if "charge" in a["status"] or a["bat"] < 22], "yc": s_peak.get("kpis", {}).get("yc"), "logs": s_peak.get("logs")},
            "recover": {"stsFault": s_recover.get("stsFault"), "roadblock": s_recover.get("roadblock")},
            "mode": s_mode.get("mode"),
            "pauseDelta": abs(paused_t2 - paused_t),
            "inspect": inspect_visible,
        }
        print(json.dumps(result, ensure_ascii=False, indent=2))
        browser.close()

if __name__ == "__main__":
    main()
