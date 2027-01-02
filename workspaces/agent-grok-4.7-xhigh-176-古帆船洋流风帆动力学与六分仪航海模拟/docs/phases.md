# AgeOfSail Nav · 分阶段实施

对照 `docs/plan.md`。交付物为完全自包含单文件 `index.html`（零 CDN、零外部字体/图片/接口）。

开发形态：`src/` 模块 + `scripts/build.py` 内联生成。测试截图与报告写入 `artifacts/`，临时文件写入 `.tmp/`。

| 阶段 | 范围 | 验证 |
|------|------|------|
| 1 | 脚手架、风帆物理内核（视风合成、极坐标、抢风/死区）、主画布与罗盘矢量、极坐标图 | `python -B tests/test_phase1.py` |
| 2 | 群岛海图、洋流粒子、尾迹、STW/SOG、搁浅与抛锚、航位推算轨迹 | `python -B tests/test_phase2.py` |
| 3 | 黄铜六分仪、GMT 天文钟、纬经推算、海图标绘与评级 | `python -B tests/test_phase3.py` |
| 4 | 操舵与帆控、三套贸易航线、昼夜与 Web Audio、集成回归 | `python -B tests/test_phase4.py`、`python -B tests/test_full.py` |

## 公共调试 API（`window.AgeOfSail`）

- `ready`：启动完成
- `getState()`：航速、航向、视风、失速、搁浅、任务等
- `physics.apparentWind(trueFrom, tws, hdg, stw)`
- `inspectPolar()` / `inspectWorld()` / `inspectNav()`
- `setHeading(deg)` / `simTick(seconds)` / `setScenario(id)`
- `openSextant()` / `setMuted(bool)` / `canvasStats(selector)`
- `teleport(x, y)` / `kedge()` / `setAnchor(on)`
- `solveNoonFix()` / `plotFix(lat, lon)` / `ratingForError(nm)`

内部模块挂在 `window.AOS`。

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| 1 | `python -B tests/test_phase1.py` | 22 项通过 |
| 2 | `python -B tests/test_phase2.py` | 11 项通过 |
| 3 | `python -B tests/test_phase3.py` | 12 项通过 |
| 4 | `python -B tests/test_phase4.py` | 12 项通过 |
| 全量 | `python -B tests/test_full.py` | 全部通过 |

打开方式：浏览器直接打开项目根目录 `index.html`。
