from playwright.sync_api import sync_playwright
import json
import os

OUT = os.path.dirname(os.path.abspath(__file__))
URL = "http://127.0.0.1:18050/index.html"


def hud(page):
    return page.evaluate(
        """() => ({
      depth: document.getElementById('depthVal')?.innerText,
      atm: document.getElementById('atmVal')?.innerText,
      temp: document.getElementById('tempVal')?.innerText,
      zone: document.getElementById('zoneName')?.textContent,
      pct: document.getElementById('pctVal')?.innerText,
      bg: getComputedStyle(document.body).backgroundColor,
      flash: getComputedStyle(document.documentElement).getPropertyValue('--flash').trim(),
      abyss: document.body.classList.contains('abyss'),
      nodes: document.querySelectorAll('.node').length,
      inView: document.querySelectorAll('.node.in').length,
      height: document.documentElement.scrollHeight,
      scrollY: Math.round(scrollY),
      inner: innerHeight,
      svg: document.querySelectorAll('.art svg').length,
      titles: [...document.querySelectorAll('.node h2')].map(h => h.textContent)
    })"""
    )


def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(URL, wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(400)
        surface = hud(page)
        page.screenshot(path=os.path.join(OUT, "verify-surface.png"))

        page.get_by_role("button", name="3,800 泰坦尼克").click()
        page.wait_for_timeout(2000)
        titanic = hud(page)
        page.screenshot(path=os.path.join(OUT, "verify-titanic.png"))

        page.locator('.node[data-depth="3800"] .card').click()
        card = page.evaluate(
            """() => {
          const c = document.querySelector('.node[data-depth="3800"] .card');
          return {
            open: c.classList.contains('open'),
            more: c.querySelector('.more')?.textContent?.slice(0, 60),
            display: getComputedStyle(c.querySelector('.more')).display
          };
        }"""
        )

        page.get_by_role("button", name="4,000 深渊带").click()
        page.wait_for_timeout(2000)
        page.mouse.move(720, 450)
        abyss = hud(page)
        page.screenshot(path=os.path.join(OUT, "verify-abyss.png"))

        page.get_by_role("button", name="底 挑战者").click()
        page.wait_for_timeout(2200)
        bottom = hud(page)
        finale = page.evaluate(
            """() => {
          const f = document.getElementById('finale');
          const r = f.getBoundingClientRect();
          return { top: Math.round(r.top), bottom: Math.round(r.bottom), text: f.innerText.slice(0, 120), surfaceBtn: !!document.getElementById('surfaceBtn') };
        }"""
        )
        page.screenshot(path=os.path.join(OUT, "verify-bottom.png"))

        page.get_by_role("button", name="快速浮出水面").click()
        page.wait_for_timeout(2600)
        after = hud(page)

        page.get_by_role("button", name="自动巡航下潜").click()
        page.wait_for_timeout(900)
        cruise = page.evaluate(
            """() => ({
          label: document.getElementById('cruiseBtn').textContent,
          on: document.getElementById('cruiseBtn').classList.contains('on'),
          scrollY: Math.round(scrollY),
          depth: document.getElementById('depthVal').innerText
        })"""
        )
        page.mouse.wheel(0, 500)
        page.wait_for_timeout(250)
        cruise_stopped = page.evaluate("() => document.getElementById('cruiseBtn').textContent")

        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(URL, wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(300)
        mobile = hud(page)
        page.screenshot(path=os.path.join(OUT, "verify-mobile.png"))

        browser.close()

    result = {
        "surface": surface,
        "titanic": titanic,
        "card": card,
        "abyss": abyss,
        "bottom": bottom,
        "finale": finale,
        "afterSurface": after,
        "cruise": cruise,
        "cruiseStopped": cruise_stopped,
        "mobile": mobile,
        "errors": errors,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
