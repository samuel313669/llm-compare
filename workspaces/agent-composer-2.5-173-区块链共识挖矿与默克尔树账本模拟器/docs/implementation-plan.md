# ChainForge PoW 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 引擎单测）、`tests/phase2_browser.py` / `tests/phase3_browser.py`（Playwright E2E）

## Phase 1 — SHA-256、UTXO 账本与区块链验证引擎

- FIPS 180-4 `sha256`、雪崩位差统计
- UTXO 扫描、`constructSignedTx`、双花锁定检测
- Merkle 建树、`computeSpvProof`
- PoW `mineBlockSync`、`validateChain`、`createInitialChain` 预载主链
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 密码学控制台 UI（默克尔 SPV、挖矿台、雪崩面板）

- 深色布局、区块轨道、钱包与内存池、默克尔可视化与 SPV 高亮
- 异步切片挖矿与算力曲线
- 暴露 `window.ChainForge` 供自动化探测
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — 多节点拓扑、篡改雪崩与 51% 双花重组

- P2P 拓扑脉冲、历史篡改连锁、从篡改点重挖
- Eve 隔离 / 秘密分叉 / 最长链 Reorg 演练
- 验收：`python -B tests/phase3_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（6/6） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |