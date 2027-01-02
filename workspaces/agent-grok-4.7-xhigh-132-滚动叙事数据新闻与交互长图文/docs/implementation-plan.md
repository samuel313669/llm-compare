# ScrollyData Story · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部图片、零 TODO 或空壳控件。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 构建管线、双栏粘性叙事架构、封面与 6 章卡片、40 经济体 × 1990–2025 数据集、第 1 章 Gapminder 气泡图、纸媒/深夜主题、阅读进度线与章节标尺 | `tests/test_phase1.py` |
| 阶段 2 | 16 点路径形态引擎、六章布局（气泡 / 分面 / 轨迹 / 桑基占比 / 离群聚焦 / 探索）、滚动进度驱动可逆 Morph、IntersectionObserver 章节激活 | `tests/test_phase2.py` |
| 阶段 3 | 读者模式悬停 Tooltip 与 Sparkline、探索章年份滑块 / 大洲筛选 / 轴指标切换 | `tests/test_phase3.py` |
| 阶段 4 | 编导抽屉：改标题正文形态年份筛选、增删排序章节、预览当前章、CSV 粘贴导入 | `tests/test_phase4.py` |
| 阶段 5 | 自动演讲播放、JSON 工程导入导出、方法论注脚、窄屏适配、全量回归与视觉打磨 | `tests/test_phase5.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 的数据集与视觉样式在接口冻结后可并行实现。

## 架构

- `src/template.html` + `src/body.html`：外壳
- `src/styles/*.css`：纸媒排版、舞台、编辑器、响应式
- `src/js/00-util.js`：缓动、插值、格式化
- `src/js/10-data.js`：内置数据集与 CSV 解析
- `src/js/20-story.js`：默认故事章节
- `src/js/30-layout.js`：六种图表布局，输出每国 16 点闭合路径
- `src/js/40-engine.js`：SVG 舞台、Morph 渲染、装饰层
- `src/js/50-scroll.js`：滚动进度、IntersectionObserver、可逆驱动
- `src/js/60-interact.js`：Tooltip、Sparkline、探索控件
- `src/js/70-editor.js`：编导模式
- `src/js/80-present.js`：演讲模式
- `src/js/90-app.js`：启动与 `window.ScrollyData` 公共 API
- `scripts/build.py`：拼装单文件 `index.html`

## 形态引擎约束

同一组 40 个国家路径节点全程复用。每种形态把国家编码为 16 个有限点的闭合曲线；滚动进度 `P` 在相邻章节停留点之间连续插值，向上回滚可逆退回上一形态。轨迹章年份可由停留后的自动演进与章内滚动共同驱动，离开该章时复位。

## 公共 API（测试与调试）

`window.ScrollyData` 暴露 `data`、`story`、`state`、`scrollToChapter`、`getChapterState`、`setMode`、`setTheme`、`importCSV`、`exportProject`、`importProject`。
