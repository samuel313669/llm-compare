# TCPFlow Lab 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 引擎单测）、`tests/phase2_browser.py` / `tests/phase3_browser.py`（Playwright E2E）

## Phase 1 — TCP 发送/接收、Dup ACK 与 Tahoe/Reno 拥塞引擎

- `TcpFlowSimulator`：滑动窗口、累积确认、Dup ACK×3、快重传、RTO、Tahoe/Reno `cwnd`/`ssthresh` 状态机
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 链路与画布可视化（Sender / 路由器 FIFO / Receiver）

- 序列号格着色、Data/ACK 飞行动画、尾丢弃 Tail Drop、乱序接收槽
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — 点杀丢包、曲线图、控制面板与全量 E2E

- 悬停准星点击 LOST、60FPS `cwnd`/`ssthresh` 曲线与事件标记、调参与统计、双算法对照提示
- 验收：`python -B tests/phase3_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（5/5） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |