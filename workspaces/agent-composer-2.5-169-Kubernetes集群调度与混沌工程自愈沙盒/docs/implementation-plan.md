# K8sChaos Sim 分阶段实施计划

依据 `docs/plan.md` 拆分为 4 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部依赖）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 调度内核单测）、`tests/phase2_browser.py`（画布与流量 E2E）、`tests/phase3_browser.py`（HPA/发布 E2E）、`tests/phase4_browser.py`（混沌与可观测 E2E）

## Phase 1 — 控制平面与四节点调度引擎

- `K8sSimulator`：节点配额记账、装箱调度、待调度队列与失败原因、副本生命周期、入口流量权重与健康路由
- 默认健康集群：四套预设工作负载、均衡副本
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 集群画布、部署表单与流量脉冲 UI

- 控制平面心跳灯、四节点画布、待调度队列、Ingress 脉冲动画、工作负载表单
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — HPA、滚动更新与金丝雀

- HPA 状态机、滚动 maxSurge/maxUnavailable、金丝雀 10/50/100 权重与回滚
- 验收：`python -B tests/phase3_browser.py`

## Phase 4 — 混沌工程与可观测仪表盘

- Kill Node #2、OOMKilled、5x 洪峰；折线图、事件流过滤、副本抽屉
- 验收：`python -B tests/phase4_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（6/6） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |
| Phase 4 | `python -B tests/phase4_browser.py` | 通过 |