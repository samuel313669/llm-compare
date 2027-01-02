# ISS Docking Sim 分阶段实施与验收

主交付物为单文件 [`index.html`](../index.html)（Three.js @0.170.0 经 importmap CDN，程序化几何与 HUD）。

| 阶段 | 对应 plan.md | 验收命令 |
|------|----------------|----------|
| 1 | 6-DoF 物理、RCS、地球/ISS 场景、座舱 HUD、Web Audio | `npm run test:phase1` |
| 2 | 对接包线、碰撞反弹、评分卡、自动驾驶仪 | `npm run test:phase2` |
| 3 | 机械臂、货运船、Grapple Cam、捕获通关 | `npm run test:phase3` |

截图与日志写入 `artifacts/screenshots/`、`artifacts/logs/`。临时产物写入 `.tmp/`。

## 运行

`npm run serve` 后打开 `http://127.0.0.1:3479/index.html`，或 `npm test` 跑全自动 Playwright。
