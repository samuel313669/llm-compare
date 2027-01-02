from playwright.sync_api import sync_playwright
from pathlib import Path

ROOT = Path(r"D:\source\test-md\workspaces\agent-grok-4.7-xhigh-60-高端球鞋定制与电商购物页")
URL = "http://127.0.0.1:8760/index.html"


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL, wait_until="domcontentloaded")
        page.wait_for_timeout(500)
        page.screenshot(path=str(ROOT / "verify-desktop.png"))
        page.locator("#shoeSvg").screenshot(path=str(ROOT / "verify-shoe.png"))

        page.get_by_role("button", name="查看美码 / 欧码对照").click()
        print("size-modal", page.locator("#sizeModal").is_visible())
        page.locator('[data-close="sizeModal"]').click()

        page.locator("#surpriseBtn").click()
        page.wait_for_timeout(300)
        print("surprise-price", page.locator("#priceLive").inner_text().replace("\n", " "))

        page.get_by_role("button", name="重置").click()
        page.get_by_role("button", name="东京赤焰").click()
        page.locator("#embInput").fill("LIN")
        page.get_by_role("button", name="加入购物袋 · Add to Bag").click()
        page.wait_for_timeout(600)
        page.locator("#closeDrawer").click()
        page.get_by_role("button", name="赛博抹茶").click()
        page.locator("#embInput").fill("MAX")
        page.get_by_role("button", name="EU 40").click()
        page.get_by_role("button", name="加入购物袋 · Add to Bag").click()
        page.wait_for_timeout(600)
        page.locator("#promoInput").fill("AERO20")
        page.locator("#promoBtn").click()
        print("totals", page.locator("#totals").inner_text().replace("\n", " | "))
        page.screenshot(path=str(ROOT / "verify-cart2.png"))

        page.locator("#checkoutBtn").click()
        page.wait_for_timeout(250)
        page.screenshot(path=str(ROOT / "verify-order.png"))
        with page.expect_download(timeout=20000) as dlinfo:
            page.get_by_role("button", name="下载定制球鞋高清 PNG").click()
        download = dlinfo.value
        dest = ROOT / "verify-export.png"
        download.save_as(str(dest))
        print("png", download.suggested_filename, dest.stat().st_size)

        page.locator('[data-close="orderModal"]').click()
        page.set_viewport_size({"width": 390, "height": 844})
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(250)
        page.screenshot(path=str(ROOT / "verify-mobile-view.png"))
        page.screenshot(path=str(ROOT / "verify-mobile.png"), full_page=True)
        print("h1", page.locator("h1").inner_text().replace("\n", " "))
        print("errors", errors)
        browser.close()


if __name__ == "__main__":
    main()
