# 阶段执行记录

按 `docs/plan.md`（李继刚《汉语新解》0.3）拆成五个阶段推进。每个阶段先跑通对应测试，再进入下一阶段。阶段 5 完成视觉验收、文档与交付。

| 阶段 | 内容 | 关键验证 | 结果 |
| --- | --- | --- | --- |
| 1 | 词条与解读核心 | `npm run test:phase1` | 12/12 通过 |
| 2 | 版式与蒙德里安几何 | `npm run test:phase2` | 14/14 通过 |
| 3 | SVG / Canvas 双渲染器 | `npm run test:phase3` | 14/14 通过 |
| 4 | 交互界面与单文件构建 | `npm run test:phase4` + `npm run test:e2e` | 13/13 通过，E2E 五组场景全通过 |
| 5 | 视觉验收、文档与交付 | `npm run check` + 拼图目检 | 53/53 通过，E2E 全通过 |

## 阶段 1 · 词条与解读核心

**产出**：`src/core/constants.js`、`src/core/prng.js`、`src/core/lexicon.js`、`src/core/interpret.js`、`tests/phase1-core.test.mjs`。

- 常量对齐设定：画布 400 × 600、边距 20、最小字号 16、启动语“说吧，他们又用哪个词来忽悠你了？”、10 个快捷词。
- 40 条精校词库。「委婉」保留原句“刺向他人时，决定在剑刃上撒上止痛药。”
- 确定性 PRNG：同一词条结果可复现；版式序号只改布局种子。
- 未收录词按 100 个单字碎片与固定句式现场拆解；纯英文词不硬套中文翻译。
- 人工校对上限 40 / 24 / 96 / 32；空词抛出明确错误。

**验证**：12/12 通过。

## 阶段 2 · 版式与蒙德里安几何

**产出**：`src/core/typography.js`、`src/core/mondrian.js`、`src/core/motifs.js`、`src/core/layout.js`、`tests/phase2-layout.test.mjs`。

- 9 层场景：纸底、蒙德里安几何、分隔线、标题、中英日词头、解释、线条图、总结、总结线条。
- 38 个线条图母题绘制在 260 × 104 画框内。
- 蒙德里安几何只在安全区组合，不侵入文字、母题与总结区域。
- 中文禁则换行、自动缩放至最小 16px。

**修复**：总结线条初测时三种变体图元数量相同，已把其中一种改为 3 个图元以便区分。随后 14/14 通过。

## 阶段 3 · SVG / Canvas 双渲染器

**产出**：`src/render/svg.js`、`src/render/canvas.js`、`tests/phase3-render.test.mjs`。

- SVG 根元素 400 × 600，带 `viewBox`、无障碍标题与描述；多行解释输出 `<tspan>`。
- 文本与属性分别转义；输出不含脚本、外链与事件属性。
- Canvas 按 3× 缩放绘制，供 PNG 导出。

**验证**：14/14 通过。

## 阶段 4 · 交互界面、构建与端到端测试

**产出**：`src/ui/app.js`、`src/ui/styles.css`、`src/index.template.html`、`build.mjs`、`tests/phase4-ui.test.mjs`、`tests/e2e.py`。

- 桌面双栏：左卡片、右出题面板；不超过 860px 时改为单列，先出题再看卡。
- 支持出题、快捷词、换版式、人工校对、复制文案、下载 SVG / 3× PNG、`?w=&v=` 深链和 `window.HanYuXinjie`。
- `build.mjs` 将 11 个模块与 CSS 内联为单文件 `index.html`。构建时把 CRLF 规范为 LF，保证静态测试能稳定截取内联样式与脚本。

**修复**：

1. 深链 `?w=&v=` 启动时，`commitWord()` 会把版式序号重置为 0。启动流程在首次出题后恢复 URL 中的 `v`，并再次同步地址栏。
2. 移动端网格列使用 `1fr`（即 `minmax(auto, 1fr)`），卡片 SVG 的固有宽度把舞台撑到超过 390px。改为 `minmax(0, 1fr)`，并给面板与舞台加上 `min-width: 0`。窄屏下舞台宽度回到内容区，E2E 断言 `stageW <= 390` 通过。

**验证**：静态测试 13/13 通过；E2E 五组全部通过。PNG 校验为 1200 × 1800。

## 阶段 5 · 视觉验收、文档与交付

### 视觉巡检

- `docs/visual-audit/curated-1.png` / `curated-2.png`：40 个收录词条文案完整，几何与配色有变化。
- `docs/visual-audit/motifs-1.png` / `motifs-2.png`：38 个线条图母题可辨识，未压到正文或总结。
- `docs/visual-audit/extremes.png`：12 字长词、12 字英文、96 字释义、超长英文与总结、未收录中英文词均能排进卡片；超长字段以省略号收束。
- `docs/visual-audit/layouts.png`：版式 01–06 的几何与色带有变化，标题和正文位置稳定。
- 程序检查：上述卡片的文本框均落在 20px 边距内，字号不低于 16，解释高度不超过版心。

**巡检中发现并修复的问题**：

1. 未收录词的母题提示原先使用单字匹配。例如“一二三四五六七八九十甲乙”因含“八”而套用早八闹钟及其专属总结。提示改为更完整的词面（「早九」「早八」「卷铺盖」等）；随机抽到某母题时改用中性总结。阶段 1 测试补了对应断言。
2. 临时调试脚本 `tests/_debug_mobile.py` 已删除。

### 文档与样例

- 写入 `README.md`、本记录。
- `docs/screenshots/`：桌面默认、校对展开、移动端。
- `docs/samples/`：实际导出的 3× PNG 与 SVG。
- `docs/visual-audit/`：6 张巡检拼图与 `report.json`。

**最终回归**：`npm run check` 通过。53/53 单元与静态测试通过；E2E 五组场景全部通过；PNG 导出为 1200 × 1800。
