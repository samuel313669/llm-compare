from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    page.wait_for_timeout(1500)
    print("status", page.evaluate("() => document.getElementById('status')?.textContent"))
    print("errors", errors)
    print("hasMini", page.evaluate("() => !!window.MiniMNIST"))
    b.close()
