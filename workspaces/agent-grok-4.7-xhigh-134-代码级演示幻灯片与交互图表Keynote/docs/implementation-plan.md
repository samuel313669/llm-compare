# SlideCraft Studio · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部图片、零 TODO 或占位符。打开页面即预载《2026 全球 AI 算力与能源趋势》6 页成品文稿，可编辑亦可全屏放映。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 构建管线、三栏工作室壳、三套主题、6 页成品文稿与 16:9 画布渲染 | `tests/test_phase1.py` |
| 阶段 2 | 五类元素：富文本、KPI（含计数）、柱/折/环图（表格改数即时重绘）、语法高亮代码、形状与箭头 | `tests/test_phase2.py` |
| 阶段 3 | 画布编辑：选中、拖拽、红色对齐辅助线、网格吸附、四角缩放、层级、多选对齐、双击原位编辑 | `tests/test_phase3.py` |
| 阶段 4 | 左侧缩略图（真实微缩、拖拽排序、新建/复制/删除）、右侧动态检查器、转场与演讲备注 | `tests/test_phase4.py` |
| 阶段 5 | Magic Move 跨页补间（位置/尺寸/透明度/字号/色彩）与淡入、推进、缩放转场；示例文稿至少两页默认配置 | `tests/test_phase5.py` |
| 阶段 6 | 全屏放映、←/→/Space 与分步显现、激光笔尾迹、荧光批注、倒计时进度、备注窗、概览网格 | `tests/test_phase6.py` |
| 阶段 7 | Undo/Redo、localStorage 自动保存、JSON 导入导出、当前页高分辨率 PNG | `tests/test_phase7.py` |
| 阶段 8 | 视觉打磨、无障碍、自包含检查、全量回归 | `tests/test_phase8.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 在数据模型与渲染接口冻结后，主题样式与演示文稿内容可并行实现。

## 架构

- `src/template.html` + `src/body.html`：外壳
- `src/styles/*.css`：设计系统、三栏布局、幻灯片、编辑器、放映
- `src/js/00-util.js`：DOM、颜色插值、下载、几何
- `src/js/10-model.js`：文稿模型、三套主题、6 页演示数据
- `src/js/20-charts.js`：柱状 / 折线 / 环形 SVG 图表
- `src/js/25-highlight.js`：代码语法高亮
- `src/js/30-render.js`：幻灯片与元素渲染、缩略图
- `src/js/40-editor.js`：画布选中、拖拽、缩放、对齐、原位编辑
- `src/js/50-studio.js`：缩略图栏、检查器、工具栏
- `src/js/60-magic.js`：Magic Move 与页面转场
- `src/js/70-present.js`：放映、激光笔、批注、备注、概览
- `src/js/80-persist.js`：历史栈、本地存储、JSON / PNG
- `src/js/90-app.js`：状态、事件与 `window.SlideCraft` 公共 API
- `scripts/build.py`：拼装单文件 `index.html`

画布逻辑尺寸 **1920 × 1080**。元素坐标均为该坐标系。

## 公共 API（测试与调试）

`window.SlideCraft` 暴露：`state`、`getDeck`、`getSlide`、`getCurrentSlide`、`setSlide`、`setTheme`、`getTheme`、`addSlide`、`duplicateSlide`、`deleteSlide`、`reorderSlide`、`selectElement`、`getSelected`、`moveElement`、`resizeElement`、`updateElement`、`addElement`、`deleteElement`、`bringToFront`、`sendToBack`、`alignSelected`、`updateChartData`、`startPresent`、`nextPresent`、`prevPresent`、`exitPresent`、`setLaser`、`setHighlighter`、`clearAnnotations`、`toggleNotes`、`toggleOverview`、`undo`、`redo`、`exportJSON`、`importJSON`、`exportPNG`、`save`、`load`、`resetDemo`、`magicPairs`、`interpolateMagic`、`renderSlideToCanvas`。

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
- [x] 阶段 6
- [x] 阶段 7
- [x] 阶段 8
