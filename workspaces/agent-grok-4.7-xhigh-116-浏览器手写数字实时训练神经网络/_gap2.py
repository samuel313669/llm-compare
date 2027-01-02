from playwright.sync_api import sync_playwright

JS = """() => new Promise((resolve) => {
  let frames = 0, last = performance.now(), maxGap = 0, longFrames = 0;
  const t0 = last;
  function tick(t) {
    const gap = t - last;
    if (gap > maxGap) maxGap = gap;
    if (gap > 20) longFrames++;
    last = t;
    frames++;
    if (t - t0 >= 1500) resolve({ frames, fps: +(frames * 1000 / (t - t0)).toFixed(1), maxGap: +maxGap.toFixed(1), longFrames, status: document.getElementById('status').textContent });
    else requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    page.wait_for_function(
        "() => (document.getElementById('status')?.textContent || '').includes('Epoch')",
        timeout=20000,
    )
    print("train", page.evaluate(JS))
    b.close()
