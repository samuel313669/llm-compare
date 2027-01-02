from playwright.sync_api import sync_playwright
import json, os, time

OUT = os.path.dirname(os.path.abspath(__file__))
URL = "http://127.0.0.1:9111/index.html"

def wait_sliced(page, timeout=120000):
    page.wait_for_function(
        """() => {
          const s = document.getElementById('status')?.textContent || '';
          const layers = document.getElementById('stLayers')?.textContent || '';
          return (s.includes('切片完成') || s.includes('切片失败')) && layers !== '—' && Number(layers) > 0;
        }""",
        timeout=timeout,
    )

def dump_state(page):
    return page.evaluate(
        """() => {
          const sf = window.__sliceflow;
          const g = sf?.state?.gcode || '';
          const moves = sf?.state?.moves || [];
          const types = {};
          for (const m of moves) types[m.type] = (types[m.type] || 0) + 1;
          const eVals = [];
          for (const line of (sf?.state?.gcodeLines || [])) {
            const m = line.match(/E([\\d.]+)/);
            if (m) eVals.push(parseFloat(m[1]));
          }
          let eMono = true;
          for (let i = 1; i < eVals.length; i++) if (eVals[i] + 1e-6 < eVals[i-1] && eVals[i] > 0.01) eMono = false;
          return {
            status: document.getElementById('status')?.textContent,
            layers: document.getElementById('stLayers')?.textContent,
            time: document.getElementById('stTime')?.textContent,
            filament: document.getElementById('stFilament')?.textContent,
            weight: document.getElementById('stWeight')?.textContent,
            lines: document.getElementById('stLines')?.textContent,
            moves: document.getElementById('stMoves')?.textContent,
            model: sf?.state?.modelId,
            meshTris: sf?.state?.mesh?.length || 0,
            gcodeHead: g.split('\\n').slice(0, 16),
            hasG28: g.includes('G28'),
            hasG90: g.includes('G90'),
            hasG0: g.includes('\\nG0 '),
            hasG1E: /G1 .*E[\\d.]+/.test(g),
            types,
            beads: sf?.state?.beads?.length || 0,
            firstLayerLoops: sf?.state?.layers?.[0]?.loops?.length || 0,
            firstLayerPaths: sf?.state?.layers?.[0]?.paths?.length || 0,
            eCount: eVals.length,
            eLast: eVals.length ? eVals[eVals.length-1] : 0,
            sLayer: document.getElementById('sLayer').value + '/' + document.getElementById('sLayer').max
          };
        }"""
    )

def set_range(page, sel, value):
    page.evaluate(
        """([sel, value]) => {
          const s = document.querySelector(sel);
          s.value = String(value);
          s.dispatchEvent(new Event('input', { bubbles: true }));
        }""",
        [sel, value],
    )

def main():
    logs = []
    results = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(90000)
        page.set_default_timeout(90000)
        page.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
        t0 = time.time()
        page.goto(URL, wait_until="networkidle", timeout=60000)
        wait_sliced(page, 120000)
        results["bracketSec"] = round(time.time() - t0, 2)
        page.screenshot(path=os.path.join(OUT, "_shot_bracket.png"), timeout=90000)
        results["bracket"] = dump_state(page)

        set_range(page, "#sLayer", 8)
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, "_shot_layer8.png"), timeout=90000)
        results["layer8"] = page.evaluate("() => ({layer: window.__sliceflow.state.layerView, loops: window.__sliceflow.state.layers[7].loops.length, paths: window.__sliceflow.state.layers[7].paths.length})")

        # upright hole layer around z=28mm -> layer 140 at 0.2mm
        set_range(page, "#sLayer", 140)
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, "_shot_layer140.png"), timeout=90000)
        results["layer140"] = page.evaluate("() => ({z: window.__sliceflow.state.layers[139].z, loops: window.__sliceflow.state.layers[139].loops.map(l => ({hole:l.hole, n:l.pts.length, area: l.pts.length}))})")

        set_range(page, "#sLayer", results["bracket"]["layers"])
        page.select_option("#pPattern", "honeycomb")
        wait_sliced(page, 120000)
        page.screenshot(path=os.path.join(OUT, "_shot_honey.png"), timeout=90000)
        results["honey"] = dump_state(page)

        page.select_option("#pPattern", "triangles")
        wait_sliced(page, 120000)
        page.screenshot(path=os.path.join(OUT, "_shot_tri.png"), timeout=90000)
        results["triangles"] = dump_state(page)

        page.select_option("#pPattern", "grid")
        wait_sliced(page, 120000)

        for mid in ["vase", "pyramid", "gear"]:
            t1 = time.time()
            page.click(f'[data-model="{mid}"]')
            wait_sliced(page, 180000)
            page.screenshot(path=os.path.join(OUT, f"_shot_{mid}.png"), timeout=90000)
            info = dump_state(page)
            info["sliceSec"] = round(time.time() - t1, 2)
            results[mid] = info

        page.click('[data-model="bracket"]')
        wait_sliced(page, 120000)
        page.click("#btnPlay")
        page.wait_for_timeout(900)
        results["play"] = page.evaluate("() => ({playing: window.__sliceflow.state.playing, layer: window.__sliceflow.state.layerView, prog: window.__sliceflow.state.layerProg, line: window.__sliceflow.state.currentLine})")
        page.screenshot(path=os.path.join(OUT, "_shot_play.png"), timeout=90000)
        page.click("#btnPause")

        page.click("#btnSketch")
        page.wait_for_timeout(200)
        canvas = page.locator("#sketch")
        box = canvas.bounding_box()
        pts = [(90, 90), (250, 80), (280, 200), (170, 260), (80, 200)]
        for x, y in pts:
            page.mouse.click(box["x"] + x * box["width"] / 520, box["y"] + y * box["height"] / 420)
        page.click("#btnClosePoly")
        page.screenshot(path=os.path.join(OUT, "_shot_sketch.png"), timeout=90000)
        page.click("#btnBuildSketch")
        wait_sliced(page, 120000)
        page.screenshot(path=os.path.join(OUT, "_shot_custom.png"), timeout=90000)
        results["custom"] = dump_state(page)

        # travel toggle
        page.click("#btnTravel")
        results["travelOff"] = page.evaluate("() => window.__sliceflow.state.showTravel")

        results["logs"] = logs
        browser.close()

    with open(os.path.join(OUT, "_verify.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    slim = {k: results[k] for k in results if k != "logs"}
    print(json.dumps(slim, ensure_ascii=False, indent=2))
    print("LOGS:")
    for line in logs:
        print(line)

if __name__ == "__main__":
    main()
