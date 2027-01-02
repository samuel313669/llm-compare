# 分阶段实施计划（依据 docs/plan.md）

最终交付物：项目根目录单文件 `index.html`（纯 HTML5 Canvas + 原生 JavaScript，无外部依赖）。

开发约束：`index.html` 内 `<script id="sim-core">` 为可无头运行的模拟引擎；UI 与绘制在同文件后续脚本中。测试通过 `tests/` 加载引擎与页面。每个阶段测试全部通过后才进入下一阶段。

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| Phase 1 | 网格引擎（≥240×160）、ImageData 渲染、每帧更新标记、水平扫描方向交替；沙子下落堆锥、入水密度置换；水下落与水平流动；石头静态屏障 | `node --test tests/phase1.test.js` | 完成 |
| Phase 2 | 木头 / 火 / 蒸汽 / 岩浆 / 酸液 / 火药 / 橡皮擦及交互：灭火生蒸汽、燃烧、凝结、岩浆遇水成石、酸腐蚀非石固体、火药连锁爆炸 | `node --test tests/phase2.test.js` | 完成 |
| Phase 3 | 像素色噪、鼠标/触摸线段插值绘制、深色工具栏（元素、笔刷、暂停/单步/清空、粒子数与 FPS） | `node --test tests/phase3.test.js` | 完成 |
| Phase 4 | 全元素回归、单文件/无外链审计、满屏粒子步进耗时、浏览器交互验收 | `node --test tests/phase4.test.js` | 完成 |

元素清单（至少 9 种 + 橡皮擦）：沙子、水、石头、木头、火、蒸汽、岩浆、酸液、火药、橡皮擦。
