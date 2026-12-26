# 第 171 题实现方案：RISC-V PipeSim（五级流水线 CPU 与冒险可视化）

## 1. 总体架构（单文件 Zero-CDN 自足实现）
- **交付产物**：`index.html`（零外部链接、零 CDN、零外部字体与网络请求，纯原生 HTML/CSS/JS + 内联高清 SVG）。
- **界面布局**（暗黑工程示波器实验台主题，`color-scheme: dark`）：
  1. **顶栏工具条**：品牌标识、4 套经典教学程序预设选择器、汇编编辑器弹窗/抽屉入口（同时右栏嵌有实时编辑器）、十六进制/十进制（Hex/Dec）全局切换、当前周期 `CC` 与 `PC` 状态徽章。
  2. **左侧主工作区**：
     - **五级流水线微架构数据通路画布（SVG）**：精确呈现 `IF → ID → EX → MEM → WB` 五个阶段、`PC` / `IMEM` / `Register File` / `ALU` / `Branch Comparator` / `DMEM`，以及四个级间流水线寄存器卡片（`IF/ID`、`ID/EX`、`EX/MEM`、`MEM/WB` 实时展示锁存指令、控制信号位 `RW/MR/MW/M2R/ASrc/Br/Op` 与读写操作数值）；独立绘制 `Hazard Detection Unit`（停顿冻结与 `NOP` 气泡注入、误取冲刷红线）与 `Forwarding Unit`（`EX/MEM → EX` 橙色、`MEM/WB → EX` 青色发光脉冲旁路飞线与寄存器数值标注）。
     - **Cycle-by-Cycle 时空甘特图（含旁路折线箭头与点击回溯）**：同步追踪动态指令流每拍所处阶段（`IF/ID/EX/MEM/WB` 独立色块、显式 `STALL`、`NOP (Bubble)`、`FLUSH` 格），叠加 SVG 正交带箭头折线连接数据产生拍（`MEM`/`WB`）与消费拍（`EX`），支持点击任意历史周期列一键回溯该拍完整 CPU 快照。
     - **底层硬件状态面板**：32 个通用寄存器堆 `x0–x31`（含 ABI 别名，强制 `x0=0`，写回当拍触发醒目闪烁与 `old → new` 差异对比）与 32 字数据存储器网格（实时高亮读写单元与新旧值）。
  3. **右侧控制与对比侧栏**：
     - **仿真控制器**：运行/暂停、单步前进（+1）、单步回退（-1 快照）、一键跑完程序、重置程序、时钟频率滑块（0.5 Hz – 10 Hz）。
     - **微架构实验开关**：
       - **数据前递旁路开关**（开启全前递 vs 关闭旁路以停顿等待写回）；
       - **分支预测器三模式开关**（`Always-Not-Taken` / `Always-Taken` / `2-Bit 动态饱和计数器`），附带实时高亮跳转的四态状态机 SVG（`00 强不跳 / 01 弱不跳 / 10 弱跳 / 11 强跳`）与各分支 PC 历史状态表（BHT）。
     - **量化性能对比仪表盘**：实时统计 Completed、Total Cycles、CPI、IPC、Stalls、Flushes、Forwarding Hits、Branch Prediction Accuracy，并基于无前递引擎静态基准内核自动计算实时 CPI 降幅百分比。
     - **RV32I 内置汇编器**：支持 `add/sub/addi/and/or/xor/sll/srl/slt/lw/sw/beq/bne/blt/bge/j/jal/nop/mv/li` 与标签跳转、注释解析及错误行号提示。

## 2. 四套教学预设与初始状态
- **预设 1 — RAW 数据冒险链（默认加载并预推进至 CC 6）**：开屏即见 5 级流水线满载、`EX/MEM→EX` 橙色与 `MEM/WB→EX` 青色双路旁路同时激活、`x2` 寄存器 `0 → 20` 差异高亮、甘特图旁路箭头完整展现；关闭旁路后周期数从 11 激增至 20（+9 Stalls）。
- **预设 2 — Load-Use 冒险停顿**：演示 `lw` 后紧邻依赖指令即便开启全旁路仍触发 `IF/ID Stall` 冻结并向 `ID/EX` 注入 `NOP (Bubble)`（随后由 `MEM/WB→EX` 完成转发）。
- **预设 3 — 分支控制冒险**：包含多轮循环分支与不成立条件分支及 `j` 跳转，对比不同预测器误取 `FLUSH` 代价并遍历 2-Bit 预测器全部 4 个状态。
- **预设 4 — 循环累加求和**：8 元素数组循环求和并 `sw` 写回 `Mem[0x20]=152`，完整演示 `2-Bit` 动态预测器从初始 `01 (WNT)` 学习并锁定 `11 (ST)` 的动态过程。

## 3. 验证计划
- 在 `.tmp/e2e_test.py` 中使用 Playwright 实测：
  1. 零外链请求与零 console/pageerror；
  2. 首屏预设 1（CC 6）流水线级满载、前递连线激活、寄存器差异高亮与甘特图渲染；
  3. 4 套预设完整执行与寄存器/数据内存最终计算结果准确（如 Preset 4 `Mem[0x20] == 152`）；
  4. 数据前递开关（开 vs 关）总周期数与停顿气泡数严格变化；
  5. Load-Use 触发 `IF/ID Stall` 与显式 `NOP (Bubble)` 插入；
  6. Branch 误预测触发 `FLUSH`；
  7. 2-Bit 分支预测器四态状态机随分支实际跳转发生真实跳变；
  8. 甘特图任意历史周期点击回溯与单步回退功能正常、Hex/Dec 切换正常、自定义汇编编辑生效；
  9. 运行 `verify_work.py --prompt-id 171 --screenshot` 并目视审查截图后清理 `.tmp/`、写入 `cli_meta.json`。