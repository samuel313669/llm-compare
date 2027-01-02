# Automata Studio 分阶段实施

对照 `docs/plan.md`，每阶段完成后先跑对应测试，通过后再进入下一阶段。

| 阶段 | 范围 | 验证 |
|------|------|------|
| 1 | DFA/NFA 算法内核：ε-闭包、并行仿真、子集构造、Hopcroft、等价判定、四套预设 | `npm run test:phase1` |
| 2 | 图灵机内核：双向无限纸带、五元组步进、快照回退、五套经典预设 | `npm run test:phase2` |
| 3 | 单文件实验室壳层、自动机图编辑、并行仿真播放、批量用例 | `npm run test:phase3` |
| 4 | 子集构造向导、Hopcroft 分区细化、语言等价验证 UI | `npm run test:phase4` |
| 5 | 图灵机纸带/规则表/时间轴 UI、全链路验收与视觉规范 | `npm run test:phase5` |

交付物为完全自包含的 `index.html`（零 CDN、零外部资源）。算法模块先以 `src/` 开发与单测，再内联进单文件。
