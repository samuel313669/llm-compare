from playwright.sync_api import sync_playwright

JS = """() => new Promise((resolve) => {
  let frames = 0;
  const t0 = performance.now();
  function tick(t) {
    frames++;
    if (t - t0 >= 1200) resolve({ frames, fps: +(frames * 1000 / (t - t0)).toFixed(1), status: document.getElementById('status').textContent, reported: +window.MiniMNIST.state.fps.toFixed(1) });
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    page.wait_for_function(
        "() => (document.getElementById('status')?.textContent || '').includes('正在合成样本')",
        timeout=15000,
    )
    print("synth", page.evaluate(JS))
    page.wait_for_function(
        "() => (document.getElementById('status')?.textContent || '').includes('Epoch')",
        timeout=20000,
    )
    print("train", page.evaluate(JS))
    page.wait_for_function(
        "() => (document.getElementById('status')?.textContent || '').includes('训练结束')",
        timeout=45000,
    )
    print("idle", page.evaluate(JS))
    b.close()
