# ISS Docking Sim

空间站六自由度交会对接与机械臂抓取模拟。单文件 `index.html`，Three.js 0.170 经 importmap CDN 引入，几何、地球、HUD 与音效均为程序化生成。

```bash
npm run serve    # http://127.0.0.1:3479
npm test         # Playwright 三阶段验收
```

阶段说明见 [docs/stages.md](docs/stages.md)。
