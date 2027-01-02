# TraceMesh APM 分阶段实施计划

依据 `docs/plan.md` 拆分为 4 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部依赖）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`（仿真内核）、`src/app.js`（拓扑/瀑布流/治理 UI），`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 离散事件内核单测）、`tests/phase2_browser.py`（八节点拓扑与粒子 E2E）、`tests/phase3_browser.py`（Jaeger 瀑布流 E2E）、`tests/phase4_browser.py`（混沌注入与容错治理 E2E）

## Phase 1 — 八节点离散事件仿真内核

- 八服务 DAG、线程池/队列、Trace/Span、三态熔断、令牌桶、超时退避重试、遥测桶
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 拓扑画布、服务卡片与发光粒子

- SVG/Canvas 八节点网格、连线上 QPS/延迟/熔断角标、TraceID 粒子动画
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — Jaeger 风格 Span 瀑布流

- 追踪列表筛选/暂停、嵌套甘特图、关键路径、Span 元信息与错误堆栈侧栏
- 验收：`python -B tests/phase3_browser.py`

## Phase 4 — 混沌故障注入与 Resilience 治理面板

- 缓存击穿 / 支付 3s 慢调用 / 随机异常；熔断/限流/超时重试/降级；多通道时序曲线与事件标尺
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