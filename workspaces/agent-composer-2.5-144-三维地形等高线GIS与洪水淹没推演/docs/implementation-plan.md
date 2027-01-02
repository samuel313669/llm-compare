# TopoFlood GIS · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部 DEM/地图/字体、零 TODO、零伪代码与零空壳按钮。打开页面即自动生成完整流域地形并展示正在演进中的动态洪水淹没态势。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 确定性多八度噪声 + 地貌雕刻 DEM、三套预设流域、种子重生、聚落/人口/设施、开箱地形工作台 | `tests/test_phase1.py` |
| 阶段 2 | Marching Squares 主/次等高线与高程标注、可调方位/高度角山体阴影、分层设色/坡度/水深/人口风险色带 | `tests/test_phase2.py` |
| 阶段 3 | 2.5D 等轴测地形与动态水体、拖拽旋转俯仰缩放、双视图并排/单视图放大、悬停十字准星双向同步 | `tests/test_phase3.py` |
| 阶段 4 | 剖面采样线 A→B、默认跨河剖面、沿线高程/洪水位/堤坝/设施、剖面统计与地图联动高亮 | `tests/test_phase4.py` |
| 阶段 5 | 浅水邻域水力梯度扩散、降雨/剧本/入流/渗透、堤坝决口水头波峰、页面加载即演进 | `tests/test_phase5.py` |
| 阶段 6 | 灾情 KPI、时间过程线、告警列表、暂停/播放/单步/倍速/重置 | `tests/test_phase6.py` |
| 阶段 7 | 自绘防洪墙、滞洪池开挖、恢复地形、防洪前后对比差值 KPI 与双色差异图、PNG 快照导出 | `tests/test_phase7.py` |
| 阶段 8 | 自包含检查、开箱即运行、全功能回归、浏览器验收与打磨 | `tests/test_phase8.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结 DEM 网格、坐标与公共 API 后，渲染、剖面、洪水与防洪模块按契约衔接。独立算法模块（噪声地形、Marching Squares、浅水扩散）按同一网格契约实现。

## 架构

- `src/styles.css` + `src/body.html`：水文 GIS 工作台外壳
- `src/js/00-core.js`：常量、状态、坐标、种子随机与工具函数
- `src/js/10-terrain.js`：多八度噪声、地貌雕刻、三套流域、人口与设施
- `src/js/20-contour.js`：Marching Squares 等高线提取与标注
- `src/js/30-hillshade.js`：定向山体阴影与分析色带
- `src/js/40-render2d.js`：2D 等高线/阴影/设施/工具叠加
- `src/js/50-render25d.js`：2.5D 网格表面、水体、堤墙与相机
- `src/js/60-profile.js`：剖面采样、统计与剖面图
- `src/js/70-flood.js`：浅水扩散、降雨剧本、决口与水力边界
- `src/js/75-kpi.js`：淹没面积、水深、人口、设施告警与过程线
- `src/js/80-defense.js`：自绘堤坝、滞洪池、方案对比与快照
- `src/js/90-ui.js`：工具栏、双视图交互、启动与公共 API
- `scripts/build.py`：拼装单文件 `index.html`

## 公共 API（测试与调试）

`window.TopoFlood` 暴露：`ready`、`state`、`getDEM`、`getWater`、`getPop`、`getFacilities`、`getSettlements`、`generate`、`setPreset`、`setSeed`、`getContours`、`setHillshade`、`getHillshade`、`setColorMode`、`setViewMode`、`getView`、`hoverGrid`、`getHover`、`setProfile`、`getProfile`、`getProfileStats`、`setRain`、`setScenario`、`setInflow`、`setInfiltration`、`breachAt`、`getBreaches`、`play`、`pause`、`step`、`setSpeed`、`resetSim`、`getKPI`、`getAlerts`、`getTimeSeries`、`addLevee`、`addBasin`、`restoreTerrain`、`runCompare`、`getCompare`、`exportPNG`、`simTick`、`canvasStats`、`inspect`。

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
- [x] 阶段 6
- [x] 阶段 7
- [x] 阶段 8
