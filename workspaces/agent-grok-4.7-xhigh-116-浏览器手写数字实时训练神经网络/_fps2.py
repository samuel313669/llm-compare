from playwright.sync_api import sync_playwright

JS = """() => new Promise((resolve) => {
  let frames = 0;
  const t0 = performance.now();
  function tick(t) {
    frames++;
    if (t - t0 >= 1500) resolve({ frames, fps: frames * 1000 / (t - t0), status: document.getElementById('status').textContent, reported: window.MiniMNIST.state.fps });
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    idle = page.evaluate(JS)
    print("during_boot", idle)
    page.wait_for_function(
        "() => (document.getElementById('status')?.textContent || '').includes('训练结束')",
        timeout=45000,
    )
    after = page.evaluate(JS)
    print("after_train", after)
    times = page.evaluate(
        """() => {
          const s = window.MiniMNIST.state;
          const t0 = performance.now();
          s.net.evaluate(s.val);
          const t1 = performance.now();
          return { valEvalMs: t1 - t0, valN: s.val.length };
        }"""
    )
    print("eval", times)
    b.close()
