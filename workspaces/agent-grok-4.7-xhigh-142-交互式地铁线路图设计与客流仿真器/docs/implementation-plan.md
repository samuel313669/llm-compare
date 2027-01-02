# MetroCraft GIS · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部地图瓦片或字体图片、零 TODO、零占位代码与零空壳按钮。打开页面即自动加载运转中的「星港都会」地铁网络。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 指挥台壳层、浅色纸图 / 深色指挥中心双主题、河流绿地行政区底图、八向斜角布线与圆滑倒角、平行走廊偏移、换乘双圈、默认星港都会路网、平移缩放 | `tests/test_phase1.py` |
| 阶段 2 | 线网编辑：新建/删除/重命名/配色、首尾延长与中途插站、拖拽吸附八向网格、环线/支线、站点类型符号、Undo/Redo | `tests/test_phase2.py` |
| 阶段 3 | 三套城市剧本、OD 需求矩阵、换乘惩罚最短路、列车编组/停站/加减速、时段潮汐、倍速、增减列车与编组 | `tests/test_phase3.py` |
| 阶段 4 | 换乘拥堵热力图、高负荷脉冲、Web Audio 提示、KPI 与 S/A/B/C/D 评分、优化建议卡片聚焦、PNG/JSON 导入导出、重置 | `tests/test_phase4.py` |
| 阶段 5 | 自包含检查、开箱即运行、全功能回归、浏览器验收与打磨 | `tests/test_phase5.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结几何与路网契约后，底图渲染、编辑器与仿真可作为独立模块并行推进。

## 架构

- `src/styles.css` + `src/body.html`：指挥台外壳
- `src/js/00-core.js`：常量、主题、状态、工具函数
- `src/js/10-geo.js`：八向折线、倒角、走廊偏移、网格吸附
- `src/js/20-network.js`：车站/线路图、三套预设城市
- `src/js/30-render.js`：底图、线路、车站、列车、热力、OD 流
- `src/js/40-sim.js`：OD 生成、Dijkstra、列车调度、客流粒子
- `src/js/50-editor.js`：编辑工具与撤销重做
- `src/js/60-kpi.js`：KPI、评分、优化建议
- `src/js/70-audio.js`：Web Audio 拥堵提示
- `src/js/80-io.js`：PNG / JSON 导入导出
- `src/js/90-ui.js`：交互绑定与启动
- `scripts/build.py`：拼装单文件 `index.html`

## 公共 API（测试与调试）

`window.MetroCraft` 暴露：`ready`、`canvas`、`state`、`getNetwork`、`getStations`、`getLines`、`getTrains`、`setTheme`、`setPeriod`、`setSpeed`、`setScenario`、`setHeatmap`、`setMuted`、`addLine`、`deleteLine`、`renameLine`、`setLineColor`、`addStation`、`deleteStation`、`moveStation`、`extendLine`、`insertStation`、`toggleLoop`、`undo`、`redo`、`exportPNG`、`exportJSON`、`importJSON`、`resetCity`、`getKPI`、`getAdvice`、`focusAdvice`、`routeBetween`、`inspectGeometry`、`canvasStats`、`sampleHash`、`simTick`。

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
