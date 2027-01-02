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
        """async () => {
          const s = window.MiniMNIST.state;
          s.net = new window.MiniMNIST.MLP(256, 32, 10, 1);
          const t0 = performance.now();
          await window.MiniMNIST.trainLoop(30, s.train, s.val, 0);
          return { ms: performance.now() - t0, val: window.MiniMNIST.getValAcc(), status: document.getElementById('status').textContent };
        }"""
    ))
    b.close()
