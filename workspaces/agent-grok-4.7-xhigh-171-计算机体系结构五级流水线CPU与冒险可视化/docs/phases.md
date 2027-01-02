# RISC-V PipeSim 分阶段实施计划

依据 `docs/plan.md` 拆成 6 个可独立验证阶段。每阶段完成后必须跑对应测试，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零 CDN / 零外链 / 零 TODO）
- 开发拆分：`src/shell.html`、`src/app.css`、`src/core.js`（汇编器 + 周期精确内核）、`src/app.js`（数据通路 / 甘特图 / 控制台），由 `node scripts/build.mjs` 内联生成
- 测试：`tests/phase1_kernel.test.mjs` 起，浏览器阶段用 Playwright Python
- 探测句柄：`window.__PIPESIM__`
- 临时产物仅写入本项目 `.tmp/` 与 `artifacts/`

## 阶段 1 — RV32I 汇编器 + 周期精确五级流水线内核

对应 plan.md 开篇内核要求与第三、四节微架构语义。

- [x] 简化 RV32I 汇编器：add/sub/addi/and/or/slt/lw/sw/beq/bne/jal/nop、标签、寄存器别名、注释
- [x] 五级流水：IF → ID → EX → MEM → WB，四级流水寄存器，x0 恒零
- [x] 数据前递（EX/MEM、MEM/WB）、无前递 RAW 停顿、Load-Use 强制气泡
- [x] 分支比较与冲刷、静态预测不跳转、2-bit 饱和计数器 + BTB
- [x] 逐拍快照、回退、甘特轨迹、前递拍点、性能计数与基准 CPI

验证：`node tests/phase1_kernel.test.mjs`

## 阶段 2 — 暗黑实验室 UI、控制栏、寄存器/存储器面板

对应 plan.md 开篇界面与第四节控制栏。

- [x] 深色极客工程实验室布局，打开即加载经典程序并预推进数拍
- [x] 运行/暂停、单步前进、单步回退、重置、时钟频率滑块
- [x] 数据前递与 2-bit 预测开关
- [x] 32 寄存器堆（别名、x0、写回差异高亮）与数据存储器网格
- [x] 汇编编辑框、预设下拉、重新汇编加载

验证：`node scripts/build.mjs` 后 `python -B tests/phase2_browser.py`

## 阶段 3 — SVG 五级数据通路与前递飞线

对应 plan.md 第一节。

- [x] PC、指令存储器、IF/ID、ID/EX、EX/MEM、MEM/WB 实时卡片
- [x] ALU、分支比较器、冒险检测/停顿冲刷单元
- [x] 两路旁路前递飞线，触发时发光脉冲并标注转发寄存器
- [x] Load-Use 冻结 PC 与 IF/ID、注入气泡；误预测冲刷高亮

验证：`python -B tests/phase3_browser.py`

## 阶段 4 — 教材级周期甘特图与点击回溯

对应 plan.md 第二节。

- [x] 纵轴动态指令序、横轴 CC 编号、当前周期竖线
- [x] 五级色块、停顿/气泡/冲刷格、误取指令删除线
- [x] 前递折线箭头连接产生阶段与消费阶段
- [x] 点击历史周期列回溯该拍数据通路快照

验证：`python -B tests/phase4_browser.py`

## 阶段 5 — 四套预设、分支预测器可视化、KPI 基准对比

对应 plan.md 第三、四节。

- [x] RAW / Load-Use / 分支控制 / 循环累加四套程序
- [x] 2-bit 四态迁移图与各分支地址历史状态表，命中/失误与跳转箭头高亮
- [x] 完成指令数、周期、CPI、IPC、停顿、冲刷、前递、预测准确率
- [x] 相对「无前递 + 静态预测」基准的 CPI 降幅百分比

验证：`node tests/phase1_kernel.test.mjs` 与 `python -B tests/phase5_browser.py`

## 阶段 6 — Playwright 全量 E2E 与截图

- [x] 首屏饱满、单步/连续运行、开关对比、四套程序、汇编错误、回退与甘特回溯
- [x] 截图写入 `artifacts/`，报告写入 `artifacts/e2e_report.json`

验证：`python -B tests/phase6_e2e.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_kernel.test.mjs` | 通过（49/49） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |
| Phase 4 | `python -B tests/phase4_browser.py` | 通过 |
| Phase 5 | Phase 1 + `python -B tests/phase5_browser.py` | 通过 |
| Phase 6 | `python -B tests/phase6_e2e.py` | 通过 |
| 回归 | Phase 1–6 全量重跑 | 通过 |
