# MiniKSP 分阶段实施与验收

主交付物为单文件 [`MiniKSP.html`](../MiniKSP.html)（纯 HTML / CSS / Canvas / Web Audio / 原生 JS，无外部依赖）。

| 阶段 | 对应 plan.md | 验收命令 |
|------|----------------|----------|
| 1 | VAB 垂直总装、工程参数、阿波罗示范箭、发射倒计时 | `python -B tests/test_phase1_vab.py` |
| 2 | 地月物理、操控/HUD、时间加速安全限速、近景渲染 | `python -B tests/test_phase2_flight.py` |
| 3 | `M` 星图、开普勒轨道解析、Pe/Ap、月球交会预测 | `python -B tests/test_phase3_map.py` |
| 4 | 五项里程碑、软着陆插旗、坠毁爆炸、复盘与 Web Audio | `python -B tests/test_phase4_mission.py` |

截图与 JSON 日志写入 `artifacts/screenshots/`、`artifacts/logs/`。

## 运行

用浏览器直接打开 `MiniKSP.html`，或本地静态服务后访问。自动化测试需本机 Playwright Chromium。

## 操控摘要

- 油门：`W`/`Shift` 增，`S`/`Ctrl` 减，`X` 关机，`Z` 满推力
- 姿态：`A`/`D`；SAS、顺向/逆向辅助按钮
- `空格` 分级分离；`M` 近景/星图切换
- 时间：`1x` / `5x` / `20x` / `100x` / `500x`（低空或点火时自动限速）