# 汉语新解 SVG 卡片生成器 (`hanyu-xinjie-svg-card`)

严格按照 [docs/plan.md](./docs/plan.md)（李继刚《汉语新解》v0.3）规范分阶段实现的零外部依赖 ES Module 项目，提供 **Web Studio 画廊工作台**、**交互式/命令行 CLI** 与 **可编程 JavaScript API**（并可选连接 OpenAI / Anthropic 兼容大模型 API）。

## 与 `docs/plan.md` 规范对照

| `docs/plan.md` 规范条款 | 实现位置与验证保障 |
| --- | --- |
| `(defun 新汉语老师 () ...)`（Oscar Wilde / 鲁迅 / 罗永浩） | `src/core/spec.js`、`src/core/runtime.js` |
| `抓住本质 → 辛辣讽刺 → 一针见血 → 隐喻 → 精练表达` | `src/core/interpreter.js`（输出 5 阶段 `pipelineTrace`） |
| `few-shots (委婉 . "刺向他人时, 决定在剑刃上撒上止痛药。")` | `src/core/lexicon.js`（精确逐字还原 + 44 精选词条 + 任意词动态合成） |
| `(设置画布 '(宽度 400 高度 600 边距 20))` | `src/core/layout.js`、`src/core/svgCard.js` |
| `(标题字体 '毛笔楷体)` & `(主要文字 (汇文明朝体 粉笔灰))` | `src/core/mondrian.js`（`FONT_STACKS` 与 3 套蒙德里安配色主题） |
| `(自动缩放 '(最小字号 16))` & 合理负空间 | `src/core/layout.js`（严格 `>= 16px` + CJK 避头尾 + 语意分句平衡断行） |
| `(装饰图案 随机几何图)` | `src/core/mondrian.js`（确定性种子 + 数学防重叠安全区校验） |
| 6 大卡片元素严格顺序（居中标题 / 分隔线 / 排版输出中英日 / 解释 / 线条图 / 极简总结） | `src/core/lineArt.js`（14 套批判内核矢量线条图 + 程序化回退）与 `validateSvgCard()` 审计器 |
| 运行规则 1 & 2（启动必须先执行 `(start)` 输出开场白，再调用 `(汉语新解 用户输入)`） | `src/core/runtime.js`、`src/index.js`、`src/cli.js`、`src/server.js` |

## 快速开始（Node.js >= 20，零外部依赖）

### 1. 启动 Web Studio 画廊工作台

```bash
npm start
# 或指定端口
PORT=3456 node src/server.js
```

浏览器打开 `http://127.0.0.1:3456` 即可体验：
- 启动自动执行 `(start)` 展示“新汉语老师”开场白：`说吧, 他们又用哪个词来忽悠你了?`
- 输入任意汉语词汇或点选 44 个精选词条
- 切换 3 套蒙德里安配色（经典纸墨 / 黑板粉笔 / 极简留白）、重随几何装饰、切换 14 套批判内核线条图、实时精修文案
- 一键下载 `.svg`、导出 2× 高清 `.png`（`800×1200`）或复制 SVG 源码
- 可选填入 OpenAI / Anthropic 兼容 API 密钥启用实时大模型模式（直接注入 `docs/plan.md` 完整 Lisp System Prompt）

### 2. 使用命令行 CLI / 交互式 REPL

```bash
# 单次生成并校验 SVG 卡片
node src/cli.js --word 委婉 --out examples/weiwan.svg --validate

# 切换蒙德里安主题并输出 JSON
node src/cli.js --word 内卷 --theme chalkboard --json

# 查看内置词库与主题
node src/cli.js --list

# 启动交互式 REPL（自动运行 start() 并循环生成卡片）
npm run cli
```

### 3. 作为 ES Module 库调用

```js
import { start, 汉语新解, generateCard } from './src/index.js';

// 严格遵循运行规则 1：先启动
const boot = start();
console.log(boot.greeting); // 说吧, 他们又用哪个词来忽悠你了?

// 运行规则 2：调用主函数生成 400×600 SVG 卡片
const card = 汉语新解('委婉', { theme: 'classic' });
console.log(card.explanation);      // 刺向他人时, 决定在剑刃上撒上止痛药。
console.log(card.validation.valid); // true
console.log(card.svg);              // 完整 400×600 SVG 字符串

// 可选：异步 LLM 模式（无密钥时自动优雅回退本地引擎）
const llmCard = await generateCard('调休', { useLlm: true });
```

## 目录结构

```text
├── docs/plan.md                  # 原始 Lisp System Prompt 规范（李继刚 v0.3）
├── src/
│   ├── core/
│   │   ├── spec.js               # 规范常量与 docs/plan.md 解析器
│   │   ├── runtime.js            # 新汉语老师人设、start() 生命周期与确定性 PRNG
│   │   ├── lexicon.js            # 44 个精选词条（含“委婉”few-shot）
│   │   ├── interpreter.js        # 五步思维管线与任意词动态批判隐喻合成
│   │   ├── lineArt.js            # 14 套批判内核矢量线条图 + 程序化几何回退
│   │   ├── mondrian.js           # 3 套蒙德里安配色体系与防重叠随机几何装饰
│   │   ├── layout.js             # 自动缩放(>=16px)、CJK 避头尾与分句平衡排版引擎
│   │   ├── svgCard.js            # 400×600 SVG 卡片渲染与全项规范校验器
│   │   └── llmAdapter.js         # OpenAI / Anthropic 实时大模型适配器
│   ├── index.js                  # 统一公共 ESM 入口
│   ├── cli.js                    # 交互式 REPL 与命令行生成器
│   └── server.js                 # 零依赖 HTTP 服务与 REST API
├── public/
│   ├── index.html                # Web Studio 画廊工作台页面
│   ├── styles.css                # 蒙德里安展厅极简视觉样式
│   └── app.js                    # 前端交互、SVG 挂载与 2× PNG 导出
├── examples/                     # CLI 生成的示例 SVG 卡片
└── tests/                        # Stage 1–5 分阶段自动化测试套件
```

## 运行自动化测试

```bash
npm test
# 或按阶段单独验证
npm run test:stage1
npm run test:stage2
npm run test:stage3
npm run test:stage4
node --test tests/stage5-e2e-showcase.test.js
```
