# SkyRadar ATC · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部地图/图标/音频素材、零 TODO、零伪代码与零空壳按钮。打开页面即进入繁忙运转的终端进近管制空域。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 深墨绿雷达作用域、荧光扫描余辉、距离圈与方位环、海岸线/等高线、航路点、SID/STAR、双跑道与 ILS 锥 | `tests/test_phase1.py` |
| 阶段 2 | 32–36 架并发航班、完整飞行状态、方向符号、历史尾点、可拖拽防遮挡标牌、60 秒外推矢量 | `tests/test_phase2.py` |
| 阶段 3 | 风场罗盘与偏流、进程单、指令面板、雷达拖拽引导、ILS 截获着陆状态机 | `tests/test_phase3.py` |
| 阶段 4 | TCAS TA/RA、雷暴绕飞、MAYDAY/PAN-PAN、三套场景、倍速、评分与 ATC 日志、Web Audio | `tests/test_phase4.py` |
| 阶段 5 | 自包含检查、开箱即运行、全功能回归、浏览器验收与打磨 | `tests/test_phase5.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结空域几何与公共 API 后，渲染、运动学与安全模块按契约衔接。

## 架构

- `src/styles.css` + `src/body.html`：管制台外壳
- `src/js/00-core.js`：常量、状态、坐标与工具函数
- `src/js/10-airspace.js`：海岸线、航路点、SID/STAR、双跑道与 ILS 几何
- `src/js/20-flights.js`：机型库、航班生成、运动学、燃油与阶段
- `src/js/30-render.js`：荧光余辉雷达、目标、标牌、冲突与雷暴绘制
- `src/js/40-atc.js`：风场、指令、等待、ILS 状态机
- `src/js/50-safety.js`：间隔冲突、CPA、雷暴、紧急事件与评分
- `src/js/60-audio.js`：Web Audio 管制提示音
- `src/js/70-scenarios.js`：三套演练场景
- `src/js/80-ui.js`：进程单、指令面板、交互绑定与启动
- `scripts/build.py`：拼装单文件 `index.html`

## 公共 API（测试与调试）

`window.SkyRadar` 暴露：`ready`、`canvas`、`state`、`getFlights`、`getFlight`、`getSelected`、`selectFlight`、`getWaypoints`、`getRunways`、`getWind`、`setWind`、`gust`、`getActiveRunways`、`issueCommand`、`setScenario`、`setSpeed`、`setMuted`、`injectEmergency`、`getConflicts`、`getStorms`、`getScore`、`getLog`、`getStats`、`simTick`、`canvasStats`、`inspectRadar`、`dragHeading`、`searchStrips`、`filterStrips`、`getStrips`。

## 阶段勾选

- [x] 阶段 1 — `artifacts/reports/phase1.json` 16/16
- [x] 阶段 2 — `artifacts/reports/phase2.json` 15/15
- [x] 阶段 3 — `artifacts/reports/phase3.json` 19/19
- [x] 阶段 4 — `artifacts/reports/phase4.json` 20/20
- [x] 阶段 5 — `artifacts/reports/phase5.json` 13/13
