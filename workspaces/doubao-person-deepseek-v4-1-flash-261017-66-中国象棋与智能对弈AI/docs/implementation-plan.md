# 国粹弈林 · 分阶段实施计划与验证门禁

> 依据 `docs/plan.md` 拆分为 5 个阶段。每个阶段必须先通过该阶段的自动化测试，才允许进入下一阶段。
> 独立模块（规则引擎 → 记谱/对局状态 → 博弈 AI 引擎 → 视觉/交互/音频）按依赖顺序推进，模块之间通过稳定接口解耦。

## 阶段划分

| 阶段 | 目标 | 产出 | 验证方式（门禁） |
| --- | --- | --- | --- |
| 阶段 1：规则引擎 | 100% 严谨的中国象棋规则引擎：棋盘编码、七类棋子走法、蹩马腿、塞象眼、炮架、过河兵、九宫、飞将禁律、将死/困毙判定 | `src/engine.js` | `node --test tests/engine.test.mjs`：各棋子单测、易漏铁律单测、初始局面 perft(1..3) 与公开基准值一致、将死/困毙局面判定 |
| 阶段 2：记谱与对局状态 | 标准纵线中文记谱（含前后兵/车/炮消歧）、对局历史、无限悔棋（人机退两步/本地退一步）、连续将军检测 | `src/notation.js`、`src/game.js` | `node --test tests/notation.test.mjs`、`node --test tests/game.test.mjs`：记谱黄金用例、随机对局记谱唯一性、悔棋逐步还原、连续将军计数与撤销重算 |
| 阶段 3：博弈 AI 引擎 | Minimax（Negamax 形式）+ Alpha-Beta 剪枝、吃子优先（MVV-LVA）排序、子力价值 + 分位置权重表、3 档难度（2/3/4 层）、可让出事件循环的异步搜索 | `src/ai.js` | `node --test tests/ai.test.mjs`：Alpha-Beta 与朴素 Minimax 分值一致、战术题（一步杀/白吃大子）、难度深度映射、异步分片不阻塞事件循环、可取消、性能基准 |
| 阶段 4：界面与体验 | 单文件 HTML 组装：木纹棋盘 SVG、32 枚圆木棋子、选子/落点/上一步/将军提示、右侧面板（模式/执子/难度/悔棋/翻转/实时记谱）、Web Audio 木质落子与将军音 | `src/template.html`、`src/styles.css`、`src/ui.js`、`scripts/build.mjs` → `index.html` | `node --test tests/build.test.mjs`（自包含/无外链静态检查）、`node --test tests/ui.test.mjs`（Playwright 真实浏览器：对弈全流程、悔棋、执黑后行、双人模式、翻转、将军动画、将死弹层、音频调用） |
| 阶段 5：打磨与回归 | 全量测试回归、桌面/移动端截图走查、视觉细节与边界体验修正、真实对局观察 | 最终单文件 `index.html`、截图、测试报告 | 全量测试通过、无控制台报错、无外部请求、截图走查通过 |

## 工程结构

```
docs/plan.md                原始需求
docs/implementation-plan.md 本文件
docs/test-report.md         各阶段测试结果记录
src/engine.js               规则引擎（UMD，可被 Node 测试与浏览器共用）
src/notation.js             中文记谱（依赖 engine）
src/game.js                 对局状态机：走子、悔棋、连续将军（依赖 engine + notation）
src/ai.js                   搜索与评估（依赖 engine）
src/template.html           页面骨架
src/styles.css              古风视觉样式
src/ui.js                   界面交互、SVG 渲染、Web Audio
scripts/build.mjs           将 src 内联为单文件 index.html
tests/*.test.mjs            node:test 自动化测试
index.html                  最终交付：完全自包含单文件
```

## 关键接口约定

- 棋盘：`Int8Array(90)`，`index = row * 9 + col`；行 0 为黑方底线，行 9 为红方底线。
- 棋子：红正黑负，`K=1 A=2 B=3 N=4 R=5 C=6 P=7`。
- 走法：`from | (to << 8)`。
- `XQEngine`：`createInitialPosition / parseFen / toFen / generateLegalMoves / generateLegalMovesFrom / isLegalMove / doMove / undoMove / isKingInCheck / isSquareAttacked / getGameStatus / perft` 等。
- `XQNotation`：`moveToNotation(pos, move)`。
- `XQGame`：`new XQGame(opts)`，`playMove / undo / undoForHuman / canUndo / checkStreak / perpetualHint / getState`。
- `XQAI`：`DIFFICULTIES`、`search(pos, {depth, ...})`、`searchAsync(pos, {depth, signal, sliceMs, onSlice, scheduler})`、`searchGenerator`、`evaluate`、`orderMoves`。
- `index.html` 暴露 `window.XQApp` 供浏览器端集成测试与调试。