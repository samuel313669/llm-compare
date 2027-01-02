# CRDT Sync Lab 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个主阶段（+ 可选全量回归）；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`crdt-sync-lab.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/styles.css`、`src/kernel.js`、`src/app.js`，`tests/build.mjs` 内联生成
- 测试：`tests/phase1-crdt.test.mjs`（Node 内核单测）、`tests/phase2-ui.test.mjs`、`tests/phase3-ui.test.mjs`（Playwright E2E）

## Phase 1 — 手写字符级 RGA CRDT 内核

- `CrdtCore`：Lamport 时钟、`{clock@site}` 全序、因果缓冲、幂等去重、墓碑删除、GC 压缩
- 验收：`node tests/phase1-crdt.test.mjs`

## Phase 2 — 双端编辑器 + 虚拟网络控制台

- Alice/Bob 独立副本、在线 / 800ms 慢网 / 断网离线、乱序重复、经典 Hello World 自动演示
- 验收：`node tests/build.mjs` + `node tests/phase2-ui.test.mjs`

## Phase 3 — 一致性徽章 + 白盒透视 + Op Log + GC

- 收敛/DIVERGED 徽章、节点链与墓碑可视化、操作日志、墓碑 GC 演示
- 验收：`node tests/phase3-ui.test.mjs`

打开方式：浏览器直接打开项目根目录 `crdt-sync-lab.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Build | `node tests/build.mjs` | 通过（127 KB 单文件） |
| Phase 1 | `node tests/phase1-crdt.test.mjs` | 通过（20/20） |
| Phase 2 | `node tests/phase2-ui.test.mjs` | 通过（7/7） |
| Phase 3 | `node tests/phase3-ui.test.mjs` | 通过（5/5） |

E2E 依赖：`npm install`（`playwright`）+ `npx playwright install chromium`，产物与截图均在 `artifacts/`。