# Neon Tetris 分阶段实施与验证计划

严格对应 `docs/plan.md` 的三个编号章节，每一阶段完成后先运行对应测试，全部通过后再进入下一阶段。

| 阶段 | 对应 `docs/plan.md` | 交付范围 | 阶段验证 |
| --- | --- | --- | --- |
| 阶段 1 | 1. 严谨的标准俄罗斯方块规则 | 10×20 棋盘、7-Bag、Next 3、Hold、Ghost、SRS 踢墙旋转、软降/硬降、Lock Delay、计分/等级/连击、Canvas 基础棋盘与预览 | `node tests/phase1-core.test.js` |
| 阶段 2 | 2. 爽感拉满的视听反馈 | 霓虹渐变方块与网格、硬降拖影/震屏、消行爆裂粒子与飘字、Web Audio 合成音效、一键静音 | `node tests/phase2-juice.test.js` |
| 阶段 3 | 3. 完整产品闭环 | 开始界面、暂停/继续、结算弹窗、最高分 `localStorage` 持久化、桌面键盘 + 移动端触控按钮、响应式布局 | `node tests/phase3-product.test.js` |

## 测试环境

- 浏览器：本机 Microsoft Edge（由 `playwright-core` 驱动无头运行）。
- 测试入口：`tests/helpers.js` 统一加载项目根目录的 `index.html`，收集控制台错误与页面异常，并通过 `window.NeoTetris` 调试接口校验内部状态。
- 运行命令（PowerShell）：

```powershell
$env:NODE_PATH = 'C:\Users\Administrator\AppData\Local\doubao_cli\agent_mode\57628498342221\workspace\pw\node_modules'
node tests/phase1-core.test.js
node tests/phase2-juice.test.js
node tests/phase3-product.test.js
```

## 阶段门槛

1. 阶段 1 测试通过后，才添加阶段 2 的粒子、飘字、震屏与音效。
2. 阶段 2 测试通过且阶段 1 回归通过后，才添加阶段 3 的菜单、暂停、结算、持久化与移动端触控。
3. 阶段 3 完成后，依次回归三个阶段测试，并确认页面不引用任何外部脚本、样式、字体或媒体资源。