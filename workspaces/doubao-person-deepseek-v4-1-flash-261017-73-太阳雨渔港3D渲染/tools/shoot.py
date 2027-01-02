# 截图工具：python tools/shoot.py --out tests/output/shot.png --t 20 --pose "18,17,25,-0.15,0.3,-0.25" --size 1280x720
import argparse
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tools.pw import serve, open_page, img_stats, ROOT
from playwright.async_api import async_playwright


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "tests", "output", "shot.png"))
    ap.add_argument("--t", type=float, default=2.0)
    ap.add_argument("--pose", default="")
    ap.add_argument("--size", default="1280x720")
    ap.add_argument("--dpr", type=float, default=1.0)
    ap.add_argument("--extra", default="", help="额外执行的 JS 片段（app 可用）")
    args = ap.parse_args()
    w, h = [int(x) for x in args.size.lower().split("x")]
    out = args.out if os.path.isabs(args.out) else os.path.join(ROOT, args.out)
    with serve() as port:
        async with async_playwright() as pw:
            p = await open_page(pw, f"http://127.0.0.1:{port}/index.html", w, h, args.dpr)
            if args.extra:
                await p.js("() => { const app = window.__APP; " + args.extra + " }")
            pose = [float(x) for x in args.pose.split(",")] if args.pose else None
            await p.js("""([t, pose]) => {
                const app = window.__APP;
                app.paused = true;
                if (pose) app.rig.setPose(...pose);
                app.time = t;
                app.renderFrame(t, 0.016);
            }""", [args.t, pose])
            await p.page.wait_for_timeout(150)
            await p.shot(out)
            st = img_stats(out)
            info = await p.js("() => ({ calls: window.__APP.renderer.info.render.calls, tris: window.__APP.renderer.info.render.triangles, fps_note: 'paused' })")
            print("STATS", st, info)
            errs = [e for e in p.errors]
            if errs:
                print("ERRORS", errs)
                p.dump_logs(12)
            await p.browser.close()


if __name__ == "__main__":
    asyncio.run(main())