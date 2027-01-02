from playwright.sync_api import sync_playwright
import json
import os
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
URL = "http://127.0.0.1:8747/index.html"
OUT = os.path.join(ROOT, "verify-artifacts")
os.makedirs(OUT, exist_ok=True)


def shot(page, name):
    page.screenshot(path=os.path.join(OUT, name), full_page=False)


def js_click(page, selector):
    page.locator(selector).evaluate("el => el.click()")


def main():
    report = {"ok": True, "errors": [], "checks": {}}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(60000)
        cons = []
        page.on("console", lambda m: cons.append({"type": m.type, "text": m.text}))
        page.on("pageerror", lambda e: cons.append({"type": "pageerror", "text": str(e)}))
        page.goto(URL, wait_until="domcontentloaded")
        page.wait_for_timeout(1200)

        info = page.evaluate(
            """() => {
              const api = window.__PROTRADE__;
              const b1 = api.bars1m();
              const canvas = document.getElementById('chart');
              const ctx = canvas.getContext('2d');
              const sample = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
              let painted = 0;
              for (let i = 0; i < sample.length; i += 16) {
                if (sample[i] + sample[i+1] + sample[i+2] > 40) painted++;
              }
              const asks = api.state.book.asks.map(a => a.p);
              const bids = api.state.book.bids.map(b => b.p);
              const counts = {};
              for (const tf of ['1m','5m','15m','1H']) {
                const mins = { '1m':1, '5m':5, '15m':15, '1H':60 }[tf];
                counts[tf] = Math.ceil(b1.length / mins);
              }
              return {
                bars1m: b1.length,
                counts,
                last: api.state.last['BTC/USDT'],
                first: b1[0].o,
                px: document.getElementById('tkPx').textContent,
                chg: document.getElementById('tkChg').textContent,
                cash: document.getElementById('stCash').textContent,
                canvas: { w: canvas.width, h: canvas.height, cssW: canvas.clientWidth, cssH: canvas.clientHeight },
                painted,
                asks, bids,
                asksSorted: asks.every((v,i) => i===0 || v > asks[i-1]),
                bidsSorted: bids.every((v,i) => i===0 || v < bids[i-1]),
                bookRows: document.querySelectorAll('.ob-row').length,
                trades: document.querySelectorAll('.tr-row').length,
                fps: api.state.fps
              };
            }"""
        )
        report["checks"]["load"] = info
        shot(page, "01-desktop.png")

        if info["bars1m"] < 240:
            report["ok"] = False
            report["errors"].append("1m bars < 240")
        if info["counts"]["1H"] < 240:
            report["ok"] = False
            report["errors"].append("1H bars < 240")
        if not (80000 < info["last"] < 120000):
            report["ok"] = False
            report["errors"].append(f"BTC last price unrealistic: {info['last']}")
        if not info["asksSorted"] or not info["bidsSorted"]:
            report["ok"] = False
            report["errors"].append("order book not strictly sorted")
        if info["bookRows"] != 20:
            report["ok"] = False
            report["errors"].append(f"expected 20 book rows, got {info['bookRows']}")
        if info["painted"] < 200:
            report["ok"] = False
            report["errors"].append("chart canvas looks empty")
        if info["cash"] != "100,000.00":
            report["ok"] = False
            report["errors"].append(f"starting cash {info['cash']}")

        layout = page.evaluate(
            """() => {
              const wrap = document.getElementById('chartWrap').getBoundingClientRect();
              const canvas = document.getElementById('chart').getBoundingClientRect();
              const footer = document.querySelector('footer').getBoundingClientRect();
              return { wrapH: wrap.height, canvasH: canvas.height, footerTop: footer.top, canvasBottom: canvas.bottom, overlap: canvas.bottom > footer.top + 1 };
            }"""
        )
        report["checks"]["layout"] = layout
        if layout["overlap"] or layout["canvasH"] > layout["wrapH"] + 2:
            report["ok"] = False
            report["errors"].append(f"chart canvas overflow: {layout}")

        js_click(page, "button[data-tf='1H']")
        page.wait_for_timeout(300)
        h1 = page.evaluate("() => window.__PROTRADE__.bars().length")
        report["checks"]["tf_1h"] = h1
        if h1 < 240:
            report["ok"] = False
            report["errors"].append(f"1H visible series {h1}")
        shot(page, "02-1h.png")

        js_click(page, "button[data-pair='ETH/USDT']")
        page.wait_for_timeout(300)
        eth = page.evaluate("() => ({ pair: window.__PROTRADE__.state.pair, last: window.__PROTRADE__.state.last['ETH/USDT'], bars: window.__PROTRADE__.bars().length })")
        report["checks"]["eth"] = eth
        if eth["pair"] != "ETH/USDT" or not (1500 < eth["last"] < 6000):
            report["ok"] = False
            report["errors"].append(f"ETH switch failed: {eth}")
        shot(page, "03-eth.png")

        js_click(page, "button[data-pair='NVDA/USD']")
        page.wait_for_timeout(300)
        nvda = page.evaluate("() => ({ pair: window.__PROTRADE__.state.pair, last: window.__PROTRADE__.state.last['NVDA/USD'] })")
        report["checks"]["nvda"] = nvda
        if nvda["pair"] != "NVDA/USD" or not (80 < nvda["last"] < 220):
            report["ok"] = False
            report["errors"].append(f"NVDA switch failed: {nvda}")

        js_click(page, "#btnColor")
        page.wait_for_timeout(200)
        cn = page.evaluate("() => window.__PROTRADE__.state.cnColor")
        report["checks"]["cnColor"] = cn
        if not cn:
            report["ok"] = False
            report["errors"].append("color toggle failed")
        shot(page, "04-cn-color.png")
        js_click(page, "#btnColor")

        js_click(page, "button[data-pair='BTC/USDT']")
        js_click(page, "button[data-tf='1m']")
        page.wait_for_timeout(200)
        js_click(page, "button[data-pct='0.25']")
        qty = page.input_value("#inQty")
        report["checks"]["qty25"] = qty
        js_click(page, "#btnSubmit")
        page.wait_for_timeout(400)
        after_buy = page.evaluate(
            """() => ({
              pos: window.__PROTRADE__.state.positions['BTC/USDT'],
              avail: window.__PROTRADE__.available(),
              equity: window.__PROTRADE__.equity(),
              hist: window.__PROTRADE__.state.history.length,
              footer: document.getElementById('fbody').innerText
            })"""
        )
        report["checks"]["buy"] = after_buy
        shot(page, "05-after-buy.png")
        if not after_buy["pos"] or after_buy["pos"]["qty"] <= 0:
            report["ok"] = False
            report["errors"].append("market buy did not open long")
        if after_buy["avail"] > 80000:
            report["ok"] = False
            report["errors"].append(f"available cash did not drop after 25% buy: {after_buy['avail']}")

        page.wait_for_timeout(900)
        pnl = page.evaluate(
            """() => {
              const p = window.__PROTRADE__.state.positions['BTC/USDT'];
              const px = window.__PROTRADE__.state.last['BTC/USDT'];
              return { upnl: (px - p.avg) * p.qty, text: document.getElementById('stUPnL').textContent };
            }"""
        )
        report["checks"]["pnl"] = pnl

        last = page.evaluate("() => window.__PROTRADE__.state.last['BTC/USDT']")
        js_click(page, "#tabLmt")
        page.fill("#inPrice", str(round(last * 0.97, 2)))
        page.fill("#inQty", "0.0100")
        js_click(page, "#btnLong")
        js_click(page, "#btnSubmit")
        page.wait_for_timeout(300)
        orders = page.evaluate("() => window.__PROTRADE__.state.orders")
        report["checks"]["limit"] = orders
        js_click(page, "button[data-ftab='orders']")
        page.wait_for_timeout(200)
        shot(page, "06-limit-order.png")
        if not orders:
            report["ok"] = False
            report["errors"].append("limit order was not placed")

        js_click(page, "button[data-ftab='pos']")
        page.wait_for_timeout(200)
        js_click(page, "button[data-close='BTC/USDT']")
        page.wait_for_timeout(300)
        closed = page.evaluate(
            """() => ({
              pos: window.__PROTRADE__.state.positions['BTC/USDT'],
              realized: window.__PROTRADE__.state.realized,
              hist: window.__PROTRADE__.state.history.length
            })"""
        )
        report["checks"]["close"] = closed
        if closed["pos"] and abs(closed["pos"]["qty"]) > 1e-9:
            report["ok"] = False
            report["errors"].append("close position failed")
        shot(page, "07-after-close.png")

        js_click(page, "button[data-ftab='hist']")
        page.wait_for_timeout(200)
        shot(page, "08-history.png")
        js_click(page, "button[data-ftab='eq']")
        page.wait_for_timeout(300)
        shot(page, "09-equity.png")

        box = page.locator("#chart").bounding_box()
        page.mouse.move(box["x"] + box["width"] * 0.55, box["y"] + box["height"] * 0.4)
        page.wait_for_timeout(200)
        shot(page, "10-crosshair.png")
        page.mouse.wheel(0, -400)
        page.wait_for_timeout(200)
        zoom = page.evaluate("() => window.__PROTRADE__.state.view[window.__PROTRADE__.state.pair + '|' + window.__PROTRADE__.state.tf]")
        report["checks"]["zoom"] = zoom
        page.mouse.down()
        page.mouse.move(box["x"] + box["width"] * 0.35, box["y"] + box["height"] * 0.4)
        page.mouse.up()
        page.wait_for_timeout(200)
        shot(page, "11-pan-zoom.png")

        js_click(page, "#btnMA7")
        js_click(page, "#btnBB")
        page.wait_for_timeout(200)
        inds = page.evaluate("() => window.__PROTRADE__.state.inds")
        report["checks"]["inds"] = inds

        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(400)
        shot(page, "12-mobile.png")

        page_errors = [c for c in cons if c["type"] in ("error", "pageerror") and "favicon" not in c["text"]]
        report["checks"]["console"] = cons
        if page_errors:
            report["ok"] = False
            report["errors"].append(f"console errors: {page_errors}")

        browser.close()

    out = os.path.join(OUT, "report.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(json.dumps({"ok": report["ok"], "errors": report["errors"], "layout": report["checks"].get("layout"), "load": report["checks"].get("load"), "buy": report["checks"].get("buy"), "close": report["checks"].get("close"), "limit": report["checks"].get("limit")}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
