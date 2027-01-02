# RaftLab 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 引擎单测）、`tests/phase2_browser.py`（Playwright E2E）

## Phase 1 — 5 节点 Raft 状态机引擎

- `RaftSimulator`：选举、RequestVote / AppendEntries、日志提交铁律、选举安全
- 开屏 `autoSample`：NOOP + SET x=42 + SET y=7
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 网络故障、脑裂与拓扑可视化

- 环形拓扑、RPC 数据包飞行、链路切断、分区 [S1,S2] vs [S3,S4,S5]、节点杀/重启
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — 控制面板、客户端写入与全量 E2E

- 日志矩阵、延迟/丢包/倍速/暂停单步、事件流
- 验收：`python -B tests/phase3_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（7/7） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |