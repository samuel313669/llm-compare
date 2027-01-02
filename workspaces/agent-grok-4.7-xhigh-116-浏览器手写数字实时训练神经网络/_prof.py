from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    page.wait_for_function(
        "() => (document.getElementById('status')?.textContent || '').includes('训练结束')",
        timeout=45000,
    )
    print(page.evaluate(
        """() => {
          const s = window.MiniMNIST.state;
          const batch = s.train.slice(0, 32);
          let t0 = performance.now();
          for (let i = 0; i < 50; i++) s.net.trainBatch(batch, 0.08);
          const batchMs = (performance.now() - t0) / 50;
          t0 = performance.now();
          for (let i = 0; i < 20; i++) s.net.evaluate(s.val, false);
          const evalMs = (performance.now() - t0) / 20;
          t0 = performance.now();
          s.net.forward(s.train[0].x);
          const fwd = performance.now() - t0;
          return { batchMs, evalMs, fwd, hidden: s.hidden };
        }"""
    ))
    b.close()
