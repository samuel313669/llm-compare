import asyncio, json, sys
from playwright.async_api import async_playwright
CHROME = r"C:\Users\Administrator\AppData\Local\ms-playwright\chromium-1260\chrome-win64\chrome.exe"
async def main():
    async with async_playwright() as p:
        for args in (["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"], ["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"]):
            try:
                b = await p.chromium.launch(executable_path=CHROME, args=args)
                pg = await b.new_page(viewport={"width":800,"height":450})
                r = await pg.evaluate("""() => { const c=document.createElement('canvas'); const gl=c.getContext('webgl2'); if(!gl) return 'no webgl2'; const dbg=gl.getExtension('WEBGL_debug_renderer_info'); return {ver: gl.getParameter(gl.VERSION), renderer: dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'?', maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), float: !!gl.getExtension('EXT_color_buffer_float')}; }""")
                print(args[0], json.dumps(r))
                await b.close()
            except Exception as e:
                print("ERR", args[0], str(e)[:300])
asyncio.run(main())
