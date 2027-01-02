from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True)
    page = b.new_page()
    page.goto("http://127.0.0.1:19216/index.html", wait_until="domcontentloaded")
    page.wait_for_function("() => window.MiniMNIST && window.MiniMNIST.state", timeout=10000)
    print(page.evaluate(
        """() => {
          const canvas = document.createElement('canvas');
          canvas.width = 280; canvas.height = 280;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, 280, 280);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 20;
          ctx.beginPath(); ctx.moveTo(80, 60); ctx.lineTo(200, 60); ctx.lineTo(120, 230); ctx.stroke();
          let t0 = performance.now();
          for (let i = 0; i < 30; i++) window.MiniMNIST.preprocessCanvas(canvas);
          const prep280 = (performance.now() - t0) / 30;
          const c2 = document.createElement('canvas');
          c2.width = 72; c2.height = 72;
          const ctx2 = c2.getContext('2d', { willReadFrequently: true });
          ctx2.fillStyle = '#000'; ctx2.fillRect(0,0,72,72);
          ctx2.fillStyle = '#fff'; ctx2.font = '48px Arial'; ctx2.fillText('7', 20, 52);
          t0 = performance.now();
          for (let i = 0; i < 30; i++) window.MiniMNIST.preprocessCanvas(c2);
          const prep72 = (performance.now() - t0) / 30;
          t0 = performance.now();
          ctx.getImageData(0,0,280,280);
          const get280 = performance.now() - t0;
          return { prep280, prep72, get280 };
        }"""
    ))
    b.close()
