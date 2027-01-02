# 汉语新解 · 0.3

> 说吧，他们又用哪个词来忽悠你了？

输入一个词，以“年轻、批判现实、语言风趣”的汉语老师口吻给出辛辣、隐喻式的新解，并即时刻成一张 **400 × 600 的蒙德里安风格 SVG 卡片**。

成品是根目录的单文件 **`index.html`**：样式、脚本、40 条词库、版式算法与双渲染器全部内联，双击即可打开。字体走自托管镜像，加载失败时自动回退系统楷体 / 宋体。

![桌面端默认界面](docs/screenshots/desktop-default.png)

| 人工校对展开 | 移动端 |
| --- | --- |
| ![人工校对](docs/screenshots/desktop-editor.png) | ![移动端](docs/screenshots/mobile.png) |

## 使用

- **直接使用**：用浏览器打开根目录 `index.html`。
- **修改源码后重建**：在项目根目录执行 `npm run build`。
- 出题：输入最多 12 个字符的中文或英文词，回车或点「拆解」；也可以点 10 个快捷词（委婉、内卷、调休、PPT、消费降级、画饼、躺平、摸鱼、优化、早八）。
- 换一版式：只更换蒙德里安几何、强调色与底部色带，**不改文案**；当前选中快捷词时再点一次也会换版式。
- 人工校对：展开「校对这张卡」，可覆盖英文、日文、释义、总结（上限 40 / 24 / 96 / 32 字）；留空沿用自动解读，可一键还原。
- 导出：`下载为 PNG`（3×，1200 × 1800）、`下载 SVG`（带 XML 声明的矢量原稿）、`复制文案`（自动拼好三语与总结）。
- 深链：`?w=调休&v=2` 直接打开指定词与版式；页面变化会同步到地址栏（`file://` 下静默跳过）。
- 脚本接口：控制台可用 `window.HanYuXinjie`，含 `getState()`、`setWord(word, opts)`、`shuffleLayout()`、`applyOverrides(obj)`、`resetOverrides()`、`getCopyText()`、`downloadPng()`、`downloadSvg()`、`copyText()`、`openOverridesEditor()`。

## 目录结构

```text
.
├─ index.html                  # 构建产物：单文件应用（交付物）
├─ build.mjs                   # 零依赖打包器：内联 CSS/JS 与 11 个模块
├─ package.json
├─ src/
│  ├─ index.template.html      # 页面模板（含字体、DOM 结构、占位符）
│  ├─ core/
│  │  ├─ constants.js          # 画布、调色板、字体栈、快捷词
│  │  ├─ prng.js               # 字符串哈希与确定性 PRNG
│  │  ├─ lexicon.js            # 40 条收录词库 + 单字碎片表
│  │  ├─ interpret.js          # 解读、现场拆解、人工校对与来源
│  │  ├─ typography.js         # 宽度估算、禁则换行、自动缩放与省略
│  │  ├─ mondrian.js           # 蒙德里安几何（安全区内随机组合）
│  │  ├─ motifs.js             # 38 个线条图母题 + 3 种总结线条
│  │  └─ layout.js             # 400×600 场景与 9 个图层
│  ├─ render/
│  │  ├─ svg.js                # SVG 渲染（<tspan> 换行、无障碍、转义）
│  │  └─ canvas.js             # Canvas 3× 渲染（PNG 导出）
│  └─ ui/
│     ├─ app.js                # 出题、校对、换版式、下载、深链与 API
│     └─ styles.css            # 暖米色网格纸、双栏/响应式、动效
├─ tests/
│  ├─ phase1-core.test.mjs     # 12 项
│  ├─ phase2-layout.test.mjs   # 14 项
│  ├─ phase3-render.test.mjs   # 14 项
│  ├─ phase4-ui.test.mjs       # 13 项
│  └─ e2e.py                   # Playwright + Edge 浏览器端到端测试
└─ docs/
   ├─ plan.md                  # 原始设定（李继刚《汉语新解》0.3）
   ├─ phase-log.md             # 分阶段实现、测试与修复记录
   ├─ screenshots/             # 桌面、校对展开、移动端截图
   ├─ samples/                 # 应用实际导出的 3× PNG 与 SVG 样例
   └─ visual-audit/            # 40 词 / 38 母题 / 极值 / 版式视觉巡检拼图
```

## 测试与验证

```powershell
npm run build       # 重新生成 index.html
npm test            # 53 项 Node 单元/静态测试
npm run test:e2e    # 浏览器端到端测试
npm run check       # 依次执行 build + test + test:e2e
```

- **单元与静态测试 53/53 通过**：阶段 1 核心 12 项、阶段 2 版式 14 项、阶段 3 渲染 14 项、阶段 4 界面与构建 13 项。
- **浏览器 E2E 全通过**（`tests/e2e.py`，自动定位系统 Edge / Playwright Chromium；可设 `E2E_SCREENSHOT_DIR` 保存过程截图）：覆盖默认桌面、出题（含 `PPT` 大小写归一、空词报错）、快捷词、换版式、人工校对（含 `& < >` 特殊字符、日文、超长截断、还原、空提交、Ctrl+Enter）、复制文案、下载 SVG/PNG、深链、移动端两栏重排、`prefers-reduced-motion`，并验证下载的 SVG 可独立打开渲染；全程无 `pageerror`、`console.error`、`requestfailed`。
- **视觉验收**：40 个收录词条、38 个线条图母题、12 字长词、38 字英文、96 字释义、32 字总结、未收录中英文词、版式 01–06 均已生成拼图目检，无溢出、压图、截断异常；详见 `docs/phase-log.md` 与 `docs/visual-audit/`。
- **真实导出样例**：`docs/samples/汉语新解-委婉-版式01.png`（1200 × 1800）与 `docs/samples/汉语新解-委婉-版式01.svg`（矢量，7.3 KB）。

## 实现要点

### 解读引擎（确定性，不调用外部模型）

1. **词库收录**：`src/core/lexicon.js` 内置 40 条精校词条；英文大小写不敏感并规范为词库词形（如 `ppt` → `PPT`）；「委婉」严格保留设定里的原句“刺向他人时，决定在剑刃上撒上止痛药。”
2. **现场拆解**：未收录词按单字碎片表的成对/单字/兜底模板生成释义；线条图母题优先按字面提示命中（如「早九」→ 早八闹钟、「卷铺盖」→ 切蛋糕），只有提示命中时才使用该母题的专属总结，随机母题改用中性金句，避免图文各说各话。纯英文未收录词不会硬套中文翻译，英文渲染为大写、日文保留原词。
3. **人工校对**：在自动解读结果之上按字段覆盖，清理控制字符与多余空白并按上限截断；`overridden` 与来源徽章同步更新。
4. **可复现**：`wordSeed = hash(词)`，`layoutSeed = hash(wordSeed + 版式序号)`；同一词条结果完全确定，换版式不动文案。
5. **空词保护**：规范化后为空时抛出 `EMPTY_WORD`，界面提示“先说一个词，再开拆。”并抖动输入框。

### 版式与蒙德里安几何

- 画布 400 × 600、边距 20；9 个渲染层依次为：纸底、蒙德里安几何、分隔线、居中标题、中英日词头、解释、批判内核线条图、极简总结、总结线条。
- 标题毛笔体居中；词头、三语、解释、总结自动缩放且最小字号 16px；解释按中文禁则换行并对超长文本二分求“最长前缀 + …”；所有文字、母题、装饰都被约束在内容安全区，几何色块不侵入正文。
- 蒙德里安几何由 3 套顶角模板、3 种左右线条模式、3 套底部色带与红/蓝/黄主色轮换组合而成；强调色随版式变化，整体保持克制留白。
- 38 个线条图母题统一绘制在 260 × 104 画框内，使用墨线 + 红蓝黄点缀；实线在页面带 `hn-draw` 落笔动画，虚线不参与。

| 调色板 | 色值 | 用途 |
| --- | --- | --- |
| paper | `#F1EBDD` | 暖米色纸底 |
| paperDeep | `#E5DDCB` | 纸底深色 / 次要块 |
| ink | `#1E1E1A` | 主文字、墨线 |
| chalk | `#55534C` | 正文灰 |
| chalkLight | `#8A877D` | 辅助文字 |
| red | `#C44A32` | 蒙德里安红 / 印章 |
| blue | `#2E5B8C` | 蒙德里安蓝 |
| yellow | `#D7A33D` | 蒙德里安黄 |

字体栈以 `'Ma Shan Zheng'`（标题）、`'Noto Serif SC'`（正文）、`'Noto Serif JP'`（日文）开头，来源为 `https://miaoda.feishu.cn/fonts/css2?family=Ma+Shan+Zheng&family=Noto+Serif+SC&family=Noto+Serif+JP&display=swap`；镜像只提供 400 字重，粗体由浏览器合成，并保留楷体 / 宋体 / 明朝体回退。

### 双渲染器与单文件构建

- **SVG**：每个连续文本块输出一个 `<text>`，多行解释合并为多个 `<tspan x y>`；根元素带 `role="img"`、`<title>`、`<desc>`、`aria-labelledby`、`data-word`、`data-seed`。属性与文本分别转义，剔除控制字符；输出不含 `<script>`、外链、`href` 或事件属性，可独立作为文件打开。
- **Canvas**：`Path2D` 绘制路径，逐字 `measureText` 实现字距，按 3× 逻辑坐标缩放输出 1200 × 1800；导出前最多等字体 1.5 秒。
- **打包**：`build.mjs` 用固定模块顺序把 11 个 ES 模块转换为独立的函数作用域与 `__require(...)`，再内联 CSS/JS 进模板，转义 `</script`，保持 `<!doctype html>` 为第一行；构建结果确定可复现（约 160 KB）。
- **交互细节**：动效克制（0.32 秒轻微上移 + 淡入，落笔 0.82 秒），`prefers-reduced-motion` 下完全关闭；移动端 ≤ 860px 自动单列，出题面板在上、卡片在下；复制优先 `navigator.clipboard`，失败回退 `execCommand('copy')`；全页有跳转链接、可见焦点与 `#appStatus` 屏幕阅读器播报。

## 已知边界

- 解读为浏览器本地确定性模板引擎，不是在线大模型生成；收录词条之外的解释质量取决于单字碎片表与模板。
- 未收录词的英文 / 日文为固定占位（「A Word of Our Time」/「時代のことば」），可用人工校对逐项覆盖。
- 标题毛笔字体与正文宋体依赖字体镜像；完全离线时会使用系统字体回退，版式仍会按估算宽度安全排布。
- 不保存历史记录，刷新后回到默认「委婉」；导出文件通过浏览器 Blob 下载，不经过服务器。