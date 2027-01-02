from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.MiniMNIST && window.MiniMNIST.renderDigitSample", timeout=10000)
    print(page.evaluate(
        """() => {
          const rng = (() => { let a = 1; return () => { a = a * 16807 % 2147483647; return (a - 1) / 2147483646; }; })();
          const t0 = performance.now();
          for (let i = 0; i < 40; i++) window.MiniMNIST.renderDigitSample(i % 10, rng);
          const ms = (performance.now() - t0) / 40;
          return { sampleMs: ms };
        }"""
    ))
    b.close()
