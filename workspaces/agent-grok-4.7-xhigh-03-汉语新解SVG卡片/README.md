# 汉语新解 · 0.3

> 说吧，他们又用哪个词来忽悠你了？

输入一个词，用年轻、批判、语言风趣的口吻给出隐喻式新解，并当场生成一张 **400 × 600 的蒙德里安风格 SVG 卡片**。

交付物是根目录的单文件 **`index.html`**：样式、脚本、40 条词库、版式算法和双渲染器都已内联，用浏览器打开即可使用。字体走自托管镜像，加载失败时回退系统楷体 / 宋体。

![桌面端默认界面](docs/screenshots/desktop-default.png)

| 人工校对展开 | 移动端 |
| --- | --- |
| ![人工校对](docs/screenshots/desktop-editor.png) | ![移动端](docs/screenshots/mobile.png) |

## 使用

- **直接使用**：用浏览器打开根目录 `index.html`。
- **改源码后重建**：在项目根目录执行 `npm run build`。
- 出题：输入最多 12 个字符的中文或英文词，回车或点「拆解」；也可以点 10 个快捷词（委婉、内卷、调休、PPT、消费降级、画饼、躺平、摸鱼、优化、早八）。
- 换一版式：只更换蒙德里安几何、强调色与底部色带，文案保持不变；当前快捷词再点一次也会换版式。
- 人工校对：展开「校对这张卡」，可覆盖英文、日文、释义、总结（上限 40 / 24 / 96 / 32 字）；留空则沿用自动解读。
- 导出：`下载为 PNG`（3×，1200 × 1800）、`下载 SVG`、`复制文案`。
- 深链：`?w=调休&v=2` 打开指定词与版式；页面变化会同步到地址栏。
- 脚本接口：控制台可用 `window.HanYuXinjie`，含 `getState()`、`setWord()`、`shuffleLayout()`、`applyOverrides()`、`resetOverrides()`、`getCopyText()`、`downloadPng()`、`downloadSvg()`、`copyText()`、`openOverridesEditor()`。

## 目录结构

```text
.
├─ index.html                  # 构建产物：单文件应用
├─ build.mjs                   # 零依赖打包器
├─ package.json
├─ src/
│  ├─ index.template.html
│  ├─ core/                    # 词库、解读、排版、蒙德里安、母题、场景
│  ├─ render/                  # SVG / Canvas 双渲染器
│  └─ ui/                      # 交互与样式
├─ tests/
│  ├─ phase1-core.test.mjs
│  ├─ phase2-layout.test.mjs
│  ├─ phase3-render.test.mjs
│  ├─ phase4-ui.test.mjs
│  ├─ e2e.py
│  ├─ dump_audit.mjs           # 导出巡检 SVG 并做越界检查
│  └─ visual_audit.py          # 渲染拼图、截图与导出样例
└─ docs/
   ├─ plan.md                  # 原始设定
   ├─ phase-log.md             # 分阶段实现与测试记录
   ├─ screenshots/
   ├─ samples/
   └─ visual-audit/
```

## 测试与验证

```powershell
npm run build
npm test
npm run test:e2e
npm run check
```

- 单元与静态测试 53 项：阶段 1 共 12 项、阶段 2 共 14 项、阶段 3 共 14 项、阶段 4 共 13 项。
- 浏览器 E2E 覆盖默认桌面、出题、快捷词、换版式、人工校对、复制、下载 SVG/PNG、深链、移动端布局、减少动效，以及独立打开下载的 SVG。
- 视觉验收覆盖 40 个收录词条、38 个线条图母题、长词 / 长英文 / 长释义 / 长总结、未收录词和版式 01–06，见 `docs/visual-audit/`。
- 真实导出样例：`docs/samples/汉语新解-委婉-版式01.png`（1200 × 1800）与对应 SVG。

## 实现要点

### 解读引擎

本页在浏览器本地完成确定性解读，不调用在线模型。

1. **词库收录**：40 条精校词条；英文大小写不敏感并规范为词库词形（如 `ppt` → `PPT`）。「委婉」保留设定原句“刺向他人时，决定在剑刃上撒上止痛药。”
2. **现场拆解**：未收录词按 100 个单字碎片与固定句式生成释义。母题只在词面命中较完整的提示时使用专属总结（如「早九」「卷铺盖」）；随机母题改用中性金句。纯英文未收录词的英文渲染为大写，日文保留原词。
3. **人工校对**：按字段覆盖，清理控制字符与空白并按上限截断。
4. **可复现**：同一词条结果确定；版式序号只改变构图。
5. **空词保护**：规范化后为空时提示“先说一个词，再开拆。”

### 版式与蒙德里安几何

- 画布 400 × 600、边距 20；图层依次为纸底、几何、分隔线、标题、中英日词头、解释、线条图、总结、总结线条。
- 标题使用毛笔体；其余文字自动缩放，最小字号 16。解释按中文禁则换行，超长时补省略号。
- 蒙德里安色块只出现在安全区，不侵入正文、母题与总结。
- 38 个线条图母题画在 260 × 104 画框内，使用墨线加红蓝黄点缀。

| 调色板 | 色值 | 用途 |
| --- | --- | --- |
| paper | `#F1EBDD` | 暖米色纸底 |
| ink | `#1E1E1A` | 主文字、墨线 |
| chalk | `#55534C` | 正文灰 |
| red | `#C44A32` | 蒙德里安红 |
| blue | `#2E5B8C` | 蒙德里安蓝 |
| yellow | `#D7A33D` | 蒙德里安黄 |

字体栈以 `'Ma Shan Zheng'`、`'Noto Serif SC'`、`'Noto Serif JP'` 开头，来源为 `https://miaoda.feishu.cn/fonts/css2?family=Ma+Shan+Zheng&family=Noto+Serif+SC&family=Noto+Serif+JP&display=swap`。

### 双渲染器与单文件构建

- **SVG**：多行解释输出 `<tspan>`；根元素带 `role="img"`、`<title>`、`<desc>`。输出不含脚本、外链或事件属性。
- **Canvas**：按 3× 逻辑坐标绘制，用于 PNG 导出。
- **打包**：`build.mjs` 把 11 个 ES 模块内联进模板，生成约 148 KB 的单文件。
- **界面**：桌面双栏，卡片在左、出题在右；宽度不超过 860px 时改为单列，先出题再看卡。`prefers-reduced-motion` 下关闭动效。

## 已知边界

- 解读是本地模板引擎，未收录词的质量取决于单字碎片表与句式。
- 未收录词的英文 / 日文使用占位「A Word of Our Time」/「時代のことば」，可用人工校对覆盖。
- 标题与正文依赖字体镜像；离线时回退系统字体，版式仍按估算宽度排布。
- 不保存历史记录；刷新后回到默认「委婉」。
