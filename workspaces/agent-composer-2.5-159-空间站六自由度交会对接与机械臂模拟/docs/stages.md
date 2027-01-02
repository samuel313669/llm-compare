# ISS Docking Sim 分阶段实施与验收

主交付物为单文件 [`index.html`](../index.html)（Three.js @0.170.0 经 importmap CDN，程序化几何与 HUD）。

| 阶段 | 对应 plan.md | 验收命令 |
|------|----------------|----------|
| 1 | 6-DoF 物理、RCS、地球/ISS 场景、座舱 HUD、Web Audio | `npm run test:phase1` |
| 2 | 对接包线、碰撞反弹、评分卡、自动驾驶仪 | `npm run test:phase2` |
| 3 | 机械臂、货运船、Grapple Cam、捕获通关 | `npm run test:phase3` |

截图与日志写入 `artifacts/screenshots/`、`artifacts/logs/`。

## 运行

`npm run serve` 后打开 `http://127.0.0.1:3460/index.html`，或 `npm test` 跑全自动 Playwright。

## 操控摘要

- 姿态：`W/S` 俯仰，`A/D` 偏航，`Q/E` 滚转
- 平移：`I/K` 前后，`J/L` 左右，`U/O` 上下（方向键同义）
- `F` 粗/精脉冲，`G` SAS 阻尼，`P` 自动驾驶，`1/2/3` 视角，`M` 静音
- 顶栏可切换「交会对接 / 机械臂抓取」