# CryptoLab 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 引擎单测）、`tests/phase2_browser.py` / `tests/phase3_browser.py`（Playwright E2E）

## Phase 1 — 密码学引擎（SHA-256、DH 模幂、Merkle、HKDF）

- FIPS 180-4 `sha256Hex` / `sha256Bytes`，空串标准向量
- `modPow` 与 DH 共享密钥一致
- Merkle 8 叶建树、证明路径与成员验证
- HKDF/HMAC 用于 TLS 派生（供 Phase 3）
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 实验室 UI（DH 颜料动画 + SHA-256 雪崩矩阵）

- 顶部四标签骨架、模块一 DH、模块二 SHA 雪崩 16×16 点阵
- 暴露 `window.CryptoLab` 供自动化探测
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — Merkle 篡改定位 + TLS 1.3 握手 MITM 与全量 E2E

- Merkle 证明路径、TLS 泳道与 `bad_certificate` 演练
- 验收：`python -B tests/phase3_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（5/5） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |