# Automata Studio 分阶段实施

与 `docs/plan.md` 模块划分对应，每阶段完成后执行 `npm run test:phaseN`。

| 阶段 | 范围 | 验证 |
|------|------|------|
| 1 | 单文件 HTML 壳层、双实验室标签、默认预设与高亮 | `test:phase1` |
| 2 | DFA/NFA 图编辑区、并行 ε-闭包仿真与批量用例 | `test:phase2` |
| 3 | 子集构造法、Hopcroft 最小化、语言等价 | `test:phase3` |
| 4 | 图灵机无限纸带、规则表联动与经典预设 | `test:phase4` |
| 5 | 时间轴回退、忙碌海狸/括号等预设与全链路 | `test:phase5` |