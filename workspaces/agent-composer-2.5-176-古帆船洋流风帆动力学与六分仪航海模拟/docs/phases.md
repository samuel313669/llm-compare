# AgeOfSail Nav · 分阶段实施

依据 `docs/plan.md` 拆解。交付物为完全自包含单文件 `index.html`（零 CDN / 外部资源）。

| 阶段 | 范围 | 验证 |
|------|------|------|
| 1 | 脚手架、风帆物理内核（视风合成、极坐标、抢风/死区）、主画布与罗盘矢量、极坐标图 | `python -B tests/test_phase1.py` |
| 2 | 群岛海图、洋流粒子、尾迹、STW/SOG、搁浅与抛锚、航位推算轨迹 | `python -B tests/test_phase2.py` |
| 3 | 黄铜六分仪、GMT 天文钟、纬经推算与海图标绘与评级 | `python -B tests/test_phase3.py` |
| 4 | 操舵与帆控、三套贸易航线、昼夜与 Web Audio、集成回归 | `python -B tests/test_phase4.py`、`python -B tests/test_full.py` |

临时产物：`.tmp/`；截图与报告：`artifacts/`。