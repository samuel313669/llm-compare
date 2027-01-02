# 阶段执行记录

按 `docs/plan.md`（李继刚《汉语新解》0.3）拆成五个阶段推进。每个阶段都先跑通对应测试，再进入下一阶段；阶段 5 完成视觉验收、文档与最终交付。

| 阶段 | 内容 | 关键验证 | 结果 |
| --- | --- | --- | --- |
| 1 | 词条与解读核心 | `npm run test:phase1` | 12/12 通过 |
| 2 | 版式与蒙德里安几何 | `npm run test:phase2` | 14/14 通过 |
| 3 | SVG / Canvas 双渲染器 | `npm run test:phase3` | 14/14 通过 |
| 4 | 交互界面与单文件构建 | `npm run test:phase4` + `npm run test:e2e` | 13/13 通过，E2E 五组场景全通过 |
| 5 | 视觉验收、文档与交付 | `npm run check` + 人工目检 | 53/53 通过，E2E 全通过 |

## 阶段 1 · 词条与解读核心

**产出**：`src/core/constants.js`、`src/core/prng.js`、`src/core/lexicon.js`、`src/core/interpret.js`、`tests/phase1-core.test.mjs`。

- 常量严格对齐设定：画布 400 × 600、边距 20、最小字号 16、启动语“说吧，他们又用哪个词来忽悠你了？”、10 个快捷词。
- 40 条精校词库，无重复词；「委婉」严格保留原句“刺向他人时，决定在剑刃上撒上止痛药。”
- 确定性 PRNG（字符串哈希 + 可复现随机流），同一词条永远生成同一结果；版式序号只改 `layoutSeed`，不改文案。
- 未收录词：约 80 个单字碎片，按成对模板 / 单字模板 / 兜底模板现场拆解；纯英文词不硬套中文翻译，英文渲染为大写、日文保留原词。
- 人工校对：按字段覆盖，上限 40 / 24 / 96 / 32 字，清理控制字符与空白；`describeSource` 返回“词库收录 / 现场拆解 / 手动校对”。
- 空词抛 `EMPTY_WORD`；`normalizeWord` 去除首尾书名号、引号、括号与多余空白，按码点截断到 12 字。

**验证**：12/12 通过。阶段 5 追加一条质量修正并补了断言：随机母题不再套用特定母题的专属金句（见阶段 5）。

## 阶段 2 · 版式与蒙德里安几何

**产出**：`src/core/typography.js`、`src/core/mondrian.js`、`src/core/motifs.js`、`src/core/layout.js`、`tests/phase2-layout.test.mjs`。

- 9 层场景：纸底、蒙德里安几何、分隔线、居中标题、中英日词头、解释、批判内核线条图、极简总结、总结线条。
- 38 个线条图母题绘制在 260 × 104 画框内；总结线条 3 种变体位于底部安全区。
- 蒙德里安几何只在安全区随机组合：3 套顶角模板 × 3 种左右线条模式 × 3 套底部色带 × 主色轮换，不侵入文字、母题与总结区域。
- 排版：中文禁则换行、英文按词换行、自动缩放至最小 16px；标题、词头、三语、解释、总结均参与越界检查。

**修复**：`forceEllipsisWithinWidth` 原实现先调用 `truncateTextToWidth(source)`，当源文本本身不超宽时会原样返回、漏掉省略号。改为在函数内直接二分查找“前缀 + …”可放入 `maxWidth` 的最长长度，无论原文是否已超宽都强制补 `…`。修复后 14/14 通过。

## 阶段 3 · SVG / Canvas 双渲染器

**产出**：`src/render/svg.js`、`src/render/canvas.js`、`tests/phase3-render.test.mjs`。

- SVG：连续同块文本合并为一个 `<text>`，解释行输出多个 `<tspan x y>`；根元素 400 × 600、`viewBox`、`role="img"`、`aria-labelledby`、`<title>`、`<desc>`、`data-word`、`data-seed`。
- 转义：属性用 `escapeAttr`（保留字体族里的单引号），文本用 `escapeXml`（含五字符与控件剔除）；输出无脚本、外链、`href` 与事件属性，可独立打开。
- 线条图实线带 `class="hn-draw" pathLength="1"` 供页面落笔动画；虚线不带。`normalizePrimitive` 为描边补充默认 `lineCap/lineJoin: 'round'`。
- Canvas：`Path2D` 绘制路径，逐字 `measureText` 实现字距，每个图元独立 `save/restore`，`drawSceneOnCanvas(ctx, scene, { scale: 3 })` 输出 1200 × 1800 逻辑。

**测试期望校准**：字体族断言匹配单引号写法；英文词头按大写断言（`Tact` → `TACT`）；“换版式不改文案”只比较文本节点，因为解释层的强调色会随版式变化；Canvas 记录顺序为 `save → scale → …`；描边调用阈值按图元实际数量调整。最终 14/14 通过。

## 阶段 4 · 交互界面、构建与端到端测试

**产出**：`src/ui/app.js`、`src/ui/styles.css`、`src/index.template.html`、`build.mjs`、`tests/phase4-ui.test.mjs`、`tests/e2e.py`。

- 视觉：暖米色网格纸底，居中刊头（红印章“解”、品牌行、毛笔体启动语，“忽悠”红色波浪线），下方最多 900px 双栏：左卡片舞台、右编辑面板；≤ 860px 单列，出题面板在上、卡片在下。
- 功能：出题与空词抖动、10 个快捷词（再点当前词换版式）、来源徽章与状态说明、`<details>` 人工校对（计数、占位符、应用、还原、Ctrl/Cmd+Enter）、换一版式（保留文案与校对）、下载 PNG（等字体最多 1.5s）、下载 SVG（带 XML 声明）、复制文案（Clipboard + `execCommand` 回退）、`?w=&v=` 深链与 `history.replaceState`（`file://` 异常吞掉）、`window.HanYuXinjie` API、`data-app-ready="true"`、`#appStatus` 播报。
- 构建：`build.mjs` 自写轻量打包器，按固定顺序转换 11 个 ES 模块为独立函数作用域 + `__require`，内联 CSS/JS，转义 `</script`，保持 doctype 第一行；`npm run build` 输出约 160 KB 单文件。
- 字体：实测镜像 `https://miaoda.feishu.cn/fonts/css2?family=Ma+Shan+Zheng&family=Noto+Serif+SC&family=Noto+Serif+JP&display=swap` 返回三个 `font-weight: 400` 的 `@font-face`，带 `wght@700` 查询返回空，因此模板刻意不写 `wght`，粗体交给浏览器合成；另加 `data:,` favicon 避免额外请求。

**动效修正**：E2E 首轮截图在移动端点击快捷词后立即截屏，会拍到换卡动画中途。把 `hn-rise` 从 `opacity: 0` 改为 `0.3 → 1`、位移 `5px → 0`，时长缩到 0.32s，各层延迟 0–0.26s；`hn-draw` 改为 0.82s、延迟 0.16s；`is-fresh` 由应用在 1200ms 后移除；首屏默认加载不加该 class，保持静态稳定。

**E2E 校准**：`textContent` 统一去缩进空白；Windows 剪贴板把 `\n` 规范成 `\r\n`，比较前归一化；人工校对样例释义改为 21 字，确保 20px 下确实换到 2 行；浏览器优先取 `E2E_BROWSER`，其次系统 Edge，再次 Playwright 缓存 Chromium。静态测试 13/13 通过；E2E 五组全部通过，PNG 校验为 1200 × 1800、433 种颜色，墨 / 红 / 蓝 / 黄像素量均符合预期，且无页面异常、控制台错误或失败请求。

## 阶段 5 · 视觉验收、文档与交付

### 视觉巡检（6 张拼图逐张目检）

- `curated-1.png` / `curated-2.png`：40 个收录词条全部版式优雅，文案不截断，蒙德里安几何与配色变化丰富，无越界。
- `motifs-1.png` / `motifs-2.png`：38 个线条图母题全部可辨识，墨线 + 红蓝黄点缀，无越界、无压字。
- `extremes.png`：96 字极限释义 5 行 16px 末尾省略且高 125 ≤ 126，不压线条图；38 字英文截断；32 字总结截断；12 字长词字号 25 恰好放下；12 字符英文词字号 50 放下；未收录“内耗”“Serendipity”正常生成。
- `layouts.png`：版式 01–06 的蒙德里安几何、红蓝黄强调色与底部条带变化自然，标题 / 词头 / 正文位置稳定。

**巡检中发现并修复的问题**：

1. 拼图脚本两处 `extremeCells.push(...)` 漏写 `.html`，导致拼图出现 `[object Object]` 且少两张卡；补上后重新生成并确认 `extremes.png` 五张卡齐全。
2. 未收录词若随机抽到母题，会套用该母题的专属总结——例如“内耗”配到早八闹钟母题，总结误显示“钟叫醒人，课叫醒困。”。修正 `pickFallbackMotif` 返回是否命中字面提示：仅提示命中时使用母题专属总结，随机母题改用中性 `FALLBACK_SUMMARIES`；并在阶段 1 测试中加断言（“内耗”不得出现早八金句、“早九”命中早八母题与金句、“卷铺盖”命中切蛋糕母题与金句）。
3. 根目录临时探查文件 `probe.py`、`probe-desktop.png`、`probe-card-2x.png` 已移除。

### 文档与样例归档

- 写入 `README.md`、本执行记录；新增 `docs/samples/`（真实导出的 3× PNG 与 SVG）、`docs/screenshots/`（桌面默认、校对展开、移动端）、`docs/visual-audit/`（6 张巡检拼图）。
- `package.json` 增加 `check` 脚本：`build → test → test:e2e`。

### 最终验证

执行 `npm run check`：

- `npm run build`：生成 `index.html`（160.3 KB，内联 11 个模块）。
- `npm test`：**53 / 53 通过**。
- `npm run test:e2e`（Edge）：**五组场景全部通过**（默认桌面与核心交互/导出、深链与空参数、移动端布局、减少动效偏好、下载的 SVG 独立打开渲染）。

### 交付

- 按 html 交付规范执行 `lark-cli apps +deploy --file-path ./index.html` 发布为在线网页：`app_id = app_17m8wprd1pp`，`release_id = 7720862669293112623`，`+release-get` 轮询状态 `finished`，由客户端在线预览卡片交付。
- 本地根目录同时保留最新单文件 `index.html`（160.3 KB），`docs/` 中保留 README、本记录、截图、样例与视觉巡检拼图。