# Playwright 测试辅助：启动静态服务器 + 打开作品页面（使用本机 GPU 的 Chromium）
import asyncio
import json
import os
import socket
import subprocess
import sys
import time
from contextlib import contextmanager

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME_CANDIDATES = [
    os.path.expandvars(r"%LOCALAPPDATA%\ms-playwright\chromium-1260\chrome-win64\chrome.exe"),
    r"C:\Users\Administrator\AppData\Local\ms-playwright\chromium-1260\chrome-win64\chrome.exe",
]
GPU_ARGS = [
    "--use-angle=d3d11",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-gpu-vsync",
    "--disable-frame-rate-limit",
    "--hide-scrollbars",
]


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def wait_port(port, timeout=10):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.3):
                return True
        except OSError:
            time.sleep(0.1)
    return False


@contextmanager
def serve(port=None):
    port = port or free_port()
    proc = subprocess.Popen(
        ["node", os.path.join(ROOT, "tools", "serve.mjs"), ROOT, str(port)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        assert wait_port(port), "static server failed to start"
        yield port
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()


class Page:
    def __init__(self, browser, page, logs, errors):
        self.browser = browser
        self.page = page
        self.logs = logs
        self.errors = errors

    async def js(self, expr, arg=None):
        if arg is None:
            return await self.page.evaluate(expr)
        return await self.page.evaluate(expr, arg)

    async def shot(self, path, full=False):
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        await self.page.screenshot(path=path, full_page=full)
        return path

    def dump_logs(self, n=30):
        for l in self.logs[-n:]:
            print("  LOG", l)
        for e in self.errors:
            print("  ERR", e)


@contextmanager
def browser_sync():
    pass


async def open_page(pw, url, width=1280, height=720, dpr=1, wait_ready=True, timeout=90000):
    chrome = next((c for c in CHROME_CANDIDATES if os.path.exists(c)), None)
    browser = await pw.chromium.launch(executable_path=chrome, args=GPU_ARGS) if chrome else await pw.chromium.launch(args=GPU_ARGS)
    ctx = await browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=dpr)
    page = await ctx.new_page()
    logs, errors = [], []
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
    page.on("pageerror", lambda e: errors.append(str(e)))
    await page.goto(url, wait_until="load")
    if wait_ready:
        try:
            await page.wait_for_function("window.__APP_READY === true || window.__APP_ERROR", timeout=timeout)
        except Exception as e:
            errors.append(f"wait_ready timeout: {e}")
        err = await page.evaluate("window.__APP_ERROR || null")
        if err:
            errors.append(f"APP_ERROR: {err}")
    p = Page(browser, page, logs, errors)
    return p


def img_stats(path):
    from PIL import Image
    import numpy as np
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(np.float32)
    return {
        "size": im.size,
        "mean": [round(float(x), 1) for x in a.mean(axis=(0, 1))],
        "std": round(float(a.std()), 2),
        "unique_ratio": round(float(len(np.unique((a // 8).astype(np.int32).reshape(-1, 3), axis=0))) / (a.shape[0] * a.shape[1]), 4),
    }


def img_diff(path_a, path_b, path_out=None):
    from PIL import Image, ImageChops
    import numpy as np
    a = Image.open(path_a).convert("RGB")
    b = Image.open(path_b).convert("RGB")
    d = ImageChops.difference(a, b)
    arr = np.asarray(d).astype(np.float32)
    if path_out:
        # 放大差异便于观察
        arr2 = np.clip(arr * 6.0, 0, 255).astype(np.uint8)
        Image.fromarray(arr2).save(path_out)
    return {"mean": round(float(arr.mean()), 3), "changed_ratio": round(float((arr.max(axis=2) > 8).mean()), 4), "max": float(arr.max())}


def run(coro):
    return asyncio.get_event_loop().run_until_complete(coro) if False else asyncio.run(coro)