# Temporary verification helper; not part of the deliverable.
import json
import time
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:19216/index.html"

DRAW = {
    0: [[140, 50], [90, 80], [80, 140], [90, 200], [140, 230], [190, 200], [200, 140], [190, 80], [140, 50]],
    1: [[110, 90], [145, 50], [145, 230]],
    2: [[90, 90], [120, 55], [175, 60], [190, 100], [170, 140], [90, 225], [200, 225]],
    3: [[95, 70], [150, 50], [195, 80], [185, 120], [145, 140], [190, 165], [195, 205], [145, 230], [95, 210]],
    4: [[175, 50], [80, 160], [210, 160], [175, 50], [175, 230]],
    5: [[190, 55], [100, 55], [95, 130], [150, 125], [195, 155], [185, 205], [140, 230], [95, 210]],
    6: [[180, 60], [120, 55], [90, 100], [85, 170], [110, 220], [160, 230], [200, 195], [190, 150], [145, 135], [100, 155]],
    7: [[80, 60], [205, 60], [120, 230]],
    8: [[140, 50], [100, 70], [100, 110], [140, 140], [180, 110], [180, 70], [140, 50], [100, 170], [105, 215], [140, 235], [180, 215], [185, 170], [140, 140]],
    9: [[110, 200], [160, 230], [200, 190], [205, 120], [175, 60], [125, 55], [90, 95], [100, 140], [145, 155], [195, 130]],
}


def draw_digit(page, digit):
    page.evaluate(
        """(pts) => {
          const canvas = document.getElementById('board');
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#05070c';
          ctx.fillRect(0, 0, 280, 280);
          ctx.strokeStyle = '#f4f7ff';
          ctx.lineWidth = 20;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(pts[0][0] + 8, pts[0][1] - 6);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + 8, pts[i][1] - 6);
          ctx.stroke();
          window.MiniMNIST.inferFromBoard();
        }""",
        DRAW[digit],
    )


def draw_symbol(page, kind):
    page.evaluate(
        """(k) => {
          const canvas = document.getElementById('board');
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#05070c';
          ctx.fillRect(0, 0, 280, 280);
          ctx.strokeStyle = '#f4f7ff';
          ctx.lineWidth = 18;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          if (k === 'circle') ctx.arc(140, 140, 70, 0, Math.PI * 2);
          else if (k === 'tri') { ctx.moveTo(140, 50); ctx.lineTo(50, 220); ctx.lineTo(230, 220); ctx.closePath(); }
          else if (k === 'cross') { ctx.moveTo(60, 60); ctx.lineTo(220, 220); ctx.moveTo(220, 60); ctx.lineTo(60, 220); }
          else {
            const cx = 140, cy = 140, r = 80;
            for (let i = 0; i < 5; i++) {
              const a = -Math.PI / 2 + i * 4 * Math.PI / 5;
              const x = cx + r * Math.cos(a);
              const y = cy + r * Math.sin(a);
              if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.closePath();
          }
          ctx.stroke();
          window.MiniMNIST.inferFromBoard();
        }""",
        kind,
    )


def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 1100})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        t0 = time.time()
        page.goto(URL, wait_until="domcontentloaded")
        page.wait_for_function(
            """() => {
              const s = document.getElementById('status')?.textContent || '';
              return s.includes('训练结束') || s.includes('启动失败');
            }""",
            timeout=45000,
        )
        boot_s = time.time() - t0
        after = page.evaluate(
            """() => {
              const s = window.MiniMNIST.state;
              return {
                status: document.getElementById('status').textContent,
                valAcc: window.MiniMNIST.getValAcc(),
                trainLen: s.train.length,
                valLen: s.val.length,
                last: s.history[s.history.length - 1],
                nanWeights: Array.from(s.net.W1).some((v) => !Number.isFinite(v)),
                hidden: s.hidden
              };
            }"""
        )
        page.screenshot(path="verify-trained.png", full_page=True)

        preds = []
        hits = 0
        for d in range(10):
            draw_digit(page, d)
            r = page.evaluate(
                """() => ({
                  pred: document.getElementById('predLabel').textContent,
                  conf: document.getElementById('predConf').textContent,
                  mass: document.getElementById('inkMass').textContent
                })"""
            )
            preds.append({"digit": d, **r})
            if r["pred"] == str(d):
                hits += 1
        draw_digit(page, 7)
        page.screenshot(path="verify-draw7.png", full_page=True)

        com = page.evaluate(
            """() => {
              const canvas = document.getElementById('board');
              const ctx = canvas.getContext('2d');
              ctx.fillStyle = '#05070c';
              ctx.fillRect(0, 0, 280, 280);
              ctx.strokeStyle = '#f4f7ff';
              ctx.lineWidth = 16;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(40, 40);
              ctx.lineTo(70, 90);
              ctx.stroke();
              const prep = window.MiniMNIST.preprocessCanvas(canvas);
              let mass = 0, cx = 0, cy = 0;
              for (let y = 0; y < 16; y++) {
                for (let x = 0; x < 16; x++) {
                  const v = prep.x[y * 16 + x];
                  mass += v; cx += x * v; cy += y * v;
                }
              }
              return { empty: prep.empty, cx: cx / mass, cy: cy / mass, mass };
            }"""
        )

        page.click("#modeCustom")
        page.wait_for_timeout(250)
        kinds = ["circle", "tri", "cross", "star"]
        for c in range(4):
            page.evaluate("(idx) => document.querySelectorAll('#classRow button')[idx].click()", c)
            for _ in range(7):
                draw_symbol(page, kinds[c])
                page.click("#btnSaveSample")
        t1 = time.time()
        page.click("#btnTrainCustom")
        page.wait_for_function(
            """() => {
              const s = document.getElementById('status')?.textContent || '';
              return s.includes('训练结束') || s.includes('至少采集');
            }""",
            timeout=15000,
        )
        custom_s = time.time() - t1
        custom_train = page.evaluate(
            """() => ({
              status: document.getElementById('status').textContent,
              valAcc: window.MiniMNIST.getValAcc(),
              counts: window.MiniMNIST.state.customSamples.map(a => a.length)
            })"""
        )
        custom_preds = []
        custom_hits = 0
        labels = page.evaluate("() => window.MiniMNIST.state.labels")
        for i, k in enumerate(kinds):
            draw_symbol(page, k)
            r = page.evaluate(
                """() => ({
                  pred: document.getElementById('predLabel').textContent,
                  conf: document.getElementById('predConf').textContent
                })"""
            )
            custom_preds.append({"kind": k, **r})
            if r["pred"] == labels[i]:
                custom_hits += 1
        page.screenshot(path="verify-custom.png", full_page=True)
        browser.close()

    report = {
        "errors": errors,
        "bootSeconds": boot_s,
        "afterTrain": after,
        "digitHits": hits,
        "preds": preds,
        "comTest": com,
        "customSeconds": custom_s,
        "customTrain": custom_train,
        "customHits": custom_hits,
        "customPreds": custom_preds,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
