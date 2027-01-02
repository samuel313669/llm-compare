# K8sChaos Sim 分阶段实施计划

依据 `docs/plan.md` 拆成 4 个可独立验证阶段。每阶段完成后必须构建 `index.html`（阶段 1 除外）并跑对应测试，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零 CDN / 零外链 / 零 TODO）
- 开发拆分：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，由 `node scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（调度内核）、`tests/phase2_browser.py`（画布与流量）、`tests/phase3_browser.py`（HPA/发布）、`tests/phase4_browser.py`（混沌与可观测）
- 探测句柄：`window.K8sChaos`
- 临时产物仅写入本项目 `.tmp/` 与 `artifacts/`

## 阶段 1 — 控制平面与四节点真实调度引擎

对应 plan.md 第一节。

- [x] `K8sSimulator`：四节点独立 CPU/内存容量、配额记账、装箱打分调度
- [x] 副本生命周期：Pending / ContainerCreating / Running / Terminating / Evicted / OOMKilled / CrashLoopBackOff
- [x] 待调度队列与失败原因（处理器不足 / 内存不足 / 节点不可用）
- [x] 入口流量仅转发至 Ready 且 Running 的副本
- [x] 默认健康生产集群：gateway / order / payment / cache 四套预设

验证：`node tests/phase1_engine.test.mjs`

## 阶段 2 — 集群画布、部署表单与流量脉冲 UI

对应 plan.md 开篇、第一节画布与第二节第 1 点。

- [x] 石墨深蓝运维台、控制平面心跳灯、四节点双进度条与可点击副本卡片
- [x] Ingress 发光脉冲按权重与健康状态转发
- [x] 显式 Pending 队列与失败原因
- [x] 工作负载表单：新建/调整副本、版本、CPU/内存请求与上限，由真调度器装箱

验证：`node scripts/build.mjs` 后 `python -B tests/phase2_browser.py`

## 阶段 3 — HPA、滚动更新与金丝雀

对应 plan.md 第二节第 2、3 点。

- [x] HPA：最小/最大副本、目标 CPU、冷却窗口，按实时负载计算期望副本
- [x] 滚动更新：maxSurge / maxUnavailable，新建→探针就绪→切流→摘除旧版
- [x] 金丝雀 10%→50%→100%，对比延迟与错误率，全量晋级与秒级回滚

验证：`python -B tests/phase3_browser.py`

## 阶段 4 — 混沌工程与可观测仪表盘

对应 plan.md 第三、四节。

- [x] Kill Node #2：NotReady → 驱逐 → 再调度；资源紧张时 Pending 告警；恢复后参与再均衡
- [x] OOMKilled：内存飙升、exit 137、重启计数、CrashLoopBackOff 倒计时；可调高限额或清理
- [x] 5× 流量洪峰：负载飙升、HPA 分批扩容、洪峰退去后回收
- [x] 折线图、kubectl 事件流过滤、副本抽屉

验证：`python -B tests/phase4_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（10/10） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |
| Phase 4 | `python -B tests/phase4_browser.py` | 通过 |
| 回归 | Phase 1–4 全量重跑 | 通过 |
