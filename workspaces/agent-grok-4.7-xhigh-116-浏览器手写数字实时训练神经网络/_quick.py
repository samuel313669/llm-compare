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
        """() => ({
          status: document.getElementById('status').textContent,
          val: window.MiniMNIST.getValAcc(),
          train: window.MiniMNIST.state.train.length,
          valn: window.MiniMNIST.state.val.length,
          hist: window.MiniMNIST.state.history.length,
          last: window.MiniMNIST.state.history.at(-1)
        })"""
    ))
    b.close()
