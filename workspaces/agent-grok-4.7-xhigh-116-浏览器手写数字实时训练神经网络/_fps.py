from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    page.wait_for_function(
        "() => (document.getElementById('status')?.textContent || '').includes('Epoch')",
        timeout=15000,
    )
    fps = page.evaluate(
        """() => new Promise((resolve) => {
          let frames = 0;
          const t0 = performance.now();
          function tick(t) {
            frames++;
            if (t - t0 >= 2000) resolve({ frames, fps: frames * 1000 / (t - t0), status: document.getElementById('status').textContent });
            else requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        })"""
    )
    print(fps)
    b.close()
