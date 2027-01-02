from playwright.sync_api import sync_playwright
import json, time

def wait_done(page, model_text, timeout=180000):
    page.wait_for_function(
        """(txt) => {
          const s = document.getElementById('status')?.textContent || '';
          const h = document.getElementById('hudModel')?.textContent || '';
          return h.includes(txt) && (s.includes('切片完成') || s.includes('切片失败'));
        }""",
        arg=model_text,
        timeout=timeout,
    )

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(180000)
    logs = []
    page.on("console", lambda m: logs.append(m.type + ": " + m.text))
    page.on("pageerror", lambda e: logs.append("pageerror: " + str(e)))
    page.goto("http://127.0.0.1:9111/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => (document.getElementById('status')||{}).textContent.includes('切片完成')", timeout=120000)
    print("bracket", page.evaluate("""() => ({
      status: document.getElementById('status').textContent,
      moves: document.getElementById('stMoves').textContent,
      layers: document.getElementById('stLayers').textContent,
      loops0: window.__sliceflow.state.layers[0].loops.length,
      paths0: window.__sliceflow.state.layers[0].paths.length
    })"""), flush=True)
    page.screenshot(path="_shot_bracket.png", timeout=90000)

    jobs = [
        ("vase", "螺旋", "螺旋花瓶"),
        ("pyramid", "阶梯", "阶梯金字塔"),
        ("gear", "齿轮", "直齿齿轮"),
    ]
    # click labels
    labels = {"vase": "螺旋花瓶", "pyramid": "阶梯金字塔", "gear": "直齿齿轮"}
    waits = {"vase": "螺旋", "pyramid": "金字塔", "gear": "齿轮"}
    for mid in ["vase", "pyramid", "gear"]:
        t0 = time.time()
        page.evaluate(f"() => document.querySelector('[data-model={mid}]').click()")
        wait_done(page, waits[mid])
        info = page.evaluate("""() => ({
          status: document.getElementById('status').textContent,
          layers: document.getElementById('stLayers').textContent,
          moves: document.getElementById('stMoves').textContent,
          lines: document.getElementById('stLines').textContent,
          filament: document.getElementById('stFilament').textContent,
          loops0: window.__sliceflow.state.layers[0].loops.length,
          paths0: window.__sliceflow.state.layers[0].paths.length,
          midLoops: window.__sliceflow.state.layers[Math.floor(window.__sliceflow.state.layers.length/2)].loops.map(l => l.hole)
        })""")
        print(mid, round(time.time()-t0,2), json.dumps(info, ensure_ascii=False), flush=True)
        page.screenshot(path=f"_shot_{mid}.png", timeout=90000)

    # sketch
    page.evaluate("() => document.getElementById('btnSketch').click()")
    page.wait_for_timeout(200)
    box = page.locator("#sketch").bounding_box()
    for x, y in [(90, 90), (250, 80), (280, 200), (170, 260), (80, 200)]:
        page.mouse.click(box["x"] + x * box["width"] / 520, box["y"] + y * box["height"] / 420)
    page.evaluate("() => document.getElementById('btnClosePoly').click()")
    page.screenshot(path="_shot_sketch.png", timeout=90000)
    page.evaluate("() => document.getElementById('btnBuildSketch').click()")
    page.wait_for_function("() => (document.getElementById('hudModel')||{}).textContent.includes('手绘') && (document.getElementById('status')||{}).textContent.includes('切片完成')", timeout=120000)
    print("custom", page.evaluate("() => document.getElementById('status').textContent"), flush=True)
    page.screenshot(path="_shot_custom.png", timeout=90000)

    page.evaluate("() => document.querySelector('[data-model=bracket]').click()")
    wait_done(page, "安装")
    page.evaluate("() => document.getElementById('btnPlay').click()")
    page.wait_for_timeout(1000)
    print("play", page.evaluate("() => ({playing: window.__sliceflow.state.playing, layer: window.__sliceflow.state.layerView, prog: window.__sliceflow.state.layerProg, line: window.__sliceflow.state.currentLine})"), flush=True)
    page.screenshot(path="_shot_play.png", timeout=90000)
    print("LOGS", logs, flush=True)
    b.close()
