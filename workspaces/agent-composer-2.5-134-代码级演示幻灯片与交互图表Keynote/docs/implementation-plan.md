# SlideCraft Studio · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部图片、零 TODO。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 构建管线、三栏壳、三套主题、6 页预置文稿、缩略图与画布缩放渲染、`window.SlideCraft` 基础 API | `tests/test_phase1.py` |
| 阶段 2 | 选中/拖拽/缩放、红色对齐辅助线与网格吸附、层级与对齐、原位文本编辑 | `tests/test_phase2.py` |
| 阶段 3 | 五类元素与右侧检查器（KPI 滚动、柱状/折线/环形图+表格、代码高亮、形状箭头） | `tests/test_phase3.py` |
| 阶段 4 | Magic Move 跨页补间与页面转场，示例文稿默认惊艳效果 | `tests/test_phase4.py` |
| 阶段 5 | 全屏放映、激光笔、荧光笔、倒计时/备注/Overview、分步显现 | `tests/test_phase5.py` |
| 阶段 6 | Undo/Redo、localStorage、JSON/PNG 导出、打磨与全量回归 | `tests/test_phase6.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。

## 架构

- `src/template.html` + `src/body.html`
- `src/styles/*.css`
- `src/js/00-util.js` … `90-app.js`
- `scripts/build.py` → `index.html`

## 公共 API

`window.SlideCraft` 暴露 `state`、`getDeck`、`setTheme`、`selectElement`、`getElement`、`moveElement`、`resizeElement`、`setChartData`、`startPresent`、`advanceSlide`、`getMagicMovePairs`、`exportJSON`、`importJSON`、`undo`、`redo`、`renderSlideToPNG` 等。

## 阶段勾选

- [x] 阶段 1（`tests/test_phase1.py` 8/8）
- [x] 阶段 2（`tests/test_phase2.py` 5/5）
- [x] 阶段 3（`tests/test_phase3.py` 10/10）
- [x] 阶段 4（`tests/test_phase4.py` 4/4）
- [x] 阶段 5（`tests/test_phase5.py` 9/9）
- [x] 阶段 6（`tests/test_phase6.py` 6/6）
- [x] 全量回归（`tests/test_full.py` PASSED）