# QuantumLab Bloch 分阶段实施计划

依据 `docs/plan.md` 将实现拆为可独立验证的阶段。每阶段测试通过后才进入下一阶段。最终交付物为完全自包含的单文件 `index.html`。

## 阶段 0 — 骨架
- [x] 目录、`package.json`、构建脚本、阶段文档

## 阶段 1 — 复数线性代数与态矢量内核
- [x] 复数四则运算、模、相位、格式化
- [x] 1–5 比特态矢量（最多 32 维）、归一化误差
- [x] 测试：`npm run test:phase1`

## 阶段 2 — 量子门库、电路模型、时间片步进
- [x] 单比特门 H/X/Y/Z/S/T/RX/RY/RZ 与 CNOT/CZ/SWAP/Toffoli
- [x] 电路列放置/删除/移动、按时间片模拟与历史
- [x] 测试：`npm run test:phase2`

## 阶段 3 — 布洛赫矢量、相位色轮、三维投影
- [x] 约化密度矩阵偏迹、纯度、布洛赫矢量
- [x] 测地弧、三维投影、相位→色相映射
- [x] 测试：`npm run test:phase3`

## 阶段 4 — 五大预设与测量采样
- [x] Bell / GHZ / 隐形传态 / Deutsch–Jozsa / Grover
- [x] 单次坍缩与 1000 次累计分布采样、卡方
- [x] 测试：`npm run test:phase4`

## 阶段 5 — 单文件交互界面
- [x] 电路编辑、步进光标、布洛赫球/Q 球、相位直方图、测量面板
- [x] 构建 `index.html`，测试：`npm run test:phase5`

## 阶段 6 — 浏览器验收
- [x] 打开页面、交互主路径、截图落入 `artifacts/`
- [x] 全量测试：`npm test`
