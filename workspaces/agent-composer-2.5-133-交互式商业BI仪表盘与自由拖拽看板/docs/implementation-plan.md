# DataDeck BI · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部数据文件、零 TODO 或空壳控件。打开页面即进入活跃分析看板。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 构建管线、三套确定性数据集（各 600+ 明细）、CSV 解析推断、看板壳、全局筛选胶囊栏、4 张 KPI（同环比 + Sparkline）、亮/暗主题 | `tests/test_phase1.py` |
| 阶段 2 | 6 类交互图表：面积趋势（日/周/月 + 十字准线）、漏斗、水平柱状排行（升降序 + Top-N + 分组/堆叠）、气泡散点（框选）、环形图、日历/矩阵热力图 | `tests/test_phase2.py` |
| 阶段 3 | 任意图表点击/框选毫秒级交叉过滤其余 5 图与 KPI；选中高亮、未选淡化；顶部可剔除 Chip | `tests/test_phase3.py` |
| 阶段 4 | 编辑态拖拽重排、1/2 列跨度、原地切换图表类型与指标、新增/移除卡片、透视表、筛选结果 CSV 导出 | `tests/test_phase4.py` |
| 阶段 5 | 高管聚光灯汇报：全屏暗场、←/→ 逐卡放大、动态洞察摘要、可拖动批注便签 | `tests/test_phase5.py` |
| 阶段 6 | 视觉打磨、响应式、无障碍名称、全量回归 | `tests/test_phase6.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 在接口冻结后，数据集模块与视觉壳可并行实现。

## 架构

- `src/template.html` + `src/body.html`：外壳
- `src/styles/*.css`：设计系统、布局、图表、编辑/汇报、响应式
- `src/js/00-util.js`：种子随机、格式化、DOM、下载
- `src/js/10-data.js`：三套数据集生成、CSV 解析与字段推断
- `src/js/20-query.js`：过滤、聚合、KPI、漏斗、洞察
- `src/js/30-charts.js`：6 类 SVG 图表与表格视图
- `src/js/40-board.js`：卡片网格、KPI、筛选栏渲染
- `src/js/50-edit.js`：编辑态拖拽、跨度、类型切换、增删卡片
- `src/js/60-pivot.js`：透视表与 CSV 导出
- `src/js/70-present.js`：汇报模式与便签
- `src/js/90-app.js`：状态、事件与 `window.DataDeck` 公共 API
- `scripts/build.py`：拼装单文件 `index.html`

## 公共 API（测试与调试）

`window.DataDeck` 暴露 `state`、`getRecords`、`getFiltered`、`getKpis`、`setDataset`、`setTheme`、`setDateRange`、`setDimFilter`、`setKeyword`、`clearFilters`、`importCSV`、`applyCrossFilter`、`setChartOption`、`setEditMode`、`moveCard`、`setCardSpan`、`addCard`、`removeCard`、`setView`、`exportFilteredCSV`、`startPresentation`、`nextSlide`、`prevSlide`、`exitPresentation`、`addNote`、`getInsight`、`lastRenderMs`。

## 阶段勾选

- [x] 阶段 1（`tests/test_phase1.py` 13/13）
- [x] 阶段 2（`tests/test_phase2.py` 11/11）
- [x] 阶段 3（`tests/test_phase3.py` 10/10）
- [x] 阶段 4（`tests/test_phase4.py` 9/9）
- [x] 阶段 5（`tests/test_phase5.py` 8/8）
- [x] 阶段 6（`tests/test_phase6.py` 6/6）
- [x] 全量回归（`tests/test_full.py` PASSED）
