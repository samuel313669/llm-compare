from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("crash", lambda: errs.append("CRASH"))
    page.goto("http://127.0.0.1:8129/index.html")
    page.wait_for_timeout(800)
    page.click("#gameSeg button[data-game='othello']")
    for i in range(10):
        page.wait_for_timeout(500)
        st = page.evaluate(
            """() => ({
              thinking: window.__MCTS_ARENA__.ui.thinking,
              ply: window.__MCTS_ARENA__.ui.state.ply,
              rootN: window.__MCTS_ARENA__.ui.root && window.__MCTS_ARENA__.ui.root.N,
              heat: document.querySelectorAll('.heat').length,
              pieces: document.querySelectorAll('.piece3d').length,
              legal: document.querySelectorAll('.legal-breathe').length
            })"""
        )
        print(i, st, "errs", errs)
    b.close()
