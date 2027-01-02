# TraceMesh APM 分阶段实施计划

依据 `docs/plan.md` 拆成 4 个可独立验证阶段。每阶段完成后必须跑对应测试，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零 CDN / 零外链 / 零 TODO）
- 开发拆分：`src/shell.html`、`src/app.css`、`src/core.js`（仿真内核）、`src/app.js`（拓扑 / 瀑布流 / 治理 UI），由 `node scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（离散事件内核）、`tests/phase2_browser.py`（八节点拓扑与粒子）、`tests/phase3_browser.py`（Jaeger 瀑布流）、`tests/phase4_browser.py`（混沌注入与容错治理）
- 探测句柄：`window.__TRACEMESH__`
- 临时产物仅写入本项目 `.tmp/` 与 `artifacts/`

## 阶段 1 — 八节点离散事件仿真内核

对应 plan.md 第一节调用链、第三节故障机理、第四节治理状态机。

- [x] 八服务 DAG、有界线程池 / 等待队列、阻塞式下游等待（雪崩前提）
- [x] Trace / Span 生成、父子层级、关键路径与根因标记
- [x] 三态熔断器（CLOSED / OPEN / HALF_OPEN）、令牌桶限流、超时与指数退避重试、优雅降级
- [x] 缓存击穿、支付 3s 慢下游、随机异常与重试放大
- [x] 1 秒遥测桶：P50 / P95 / P99、吞吐分通道、错误率

验证：`node tests/phase1_engine.test.mjs`

## 阶段 2 — 拓扑画布、服务卡片与发光粒子

对应 plan.md 开篇与第一节。

- [x] 深色可观测仪表盘，打开即跑健康电商流量
- [x] 八节点分层网格、连线 QPS / 延迟 / 熔断限流角标
- [x] TraceID 着色发光粒子；异常 / 限流 / 熔断用绯红与琥珀区分
- [x] 服务卡片：线程池占用、队列深度、处理器水位、健康灯

验证：`node scripts/build.mjs` 后 `python -B tests/phase2_browser.py`

## 阶段 3 — Jaeger 风格 Span 瀑布流

对应 plan.md 第二节。

- [x] 追踪列表：全部 / 错误 / 慢请求筛选、暂停采样
- [x] 嵌套甘特图、毫秒刻度尺、并行 / 串行区间、关键路径高亮
- [x] Span 侧栏：HTTP 状态、重试次数、熔断原因、分层错误堆栈与根因高亮

验证：`python -B tests/phase3_browser.py`

## 阶段 4 — 混沌故障注入与 Resilience 治理面板

对应 plan.md 第三、四节。

- [x] 缓存击穿 / 支付 3s 慢 / 随机异常一键注入与恢复
- [x] 熔断、限流、超时重试、降级开关与阈值滑块即时生效
- [x] 多通道时序折线图、事件标尺线、保护前后量化对比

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
