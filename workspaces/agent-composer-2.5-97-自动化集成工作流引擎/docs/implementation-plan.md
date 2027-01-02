# HookFlow Engine 分阶段实施计划与验收记录

依据 `docs/plan.md`，将实现拆分为 5 个阶段。每个阶段完成后先执行对应测试脚本，确认通过并留存日志/截图，再进入下一阶段。所有源码、测试、截图、日志与临时文件均写入当前项目目录；临时产物仅放在 `.tmp/` 或 `artifacts/`。

## 交付形态

- 最终交付物：项目根目录 `index.html`（完全自包含单文件：内联 CSS / SVG / 原生 JS，无任何外部库与真实网络请求）。
- 开发源码：`src/template.html`、`src/styles.css`、`src/engine.js`、`src/app.js`，由 `scripts/build.mjs` 内联生成 `index.html`。
- 测试：`tests/*.test.cjs`（Node 引擎单测 + Playwright 端到端交互测试）。
- 证据：`artifacts/screenshots/`、`artifacts/logs/`。

## Phase 1：项目骨架、构建脚本与默认画布视图

- 深色网格无限画布（缩放/平移）、顶栏事件注入工具栏、左侧节点面板、右侧检查器、底部 Run History。
- 默认载入 9 节点电商示范流：Webhook → Transform → Router → Split → Delay → Aggregate → Retry → Action + Error DLQ。
- 滚轮缩放、空白拖动画布、节点卡片/端口/贝塞尔连线、适应画布与自动布局入口。
- 验收：`node tests/phase1.test.cjs` —— 9 节点、连线完整、无控制台错误、缩放与平移、截图 `phase1-canvas.png`。

## Phase 2：画布编排交互、检查器 Diff 与导入导出

- 节点拖拽、端口连线/删除、Delete 删节点或连线、 palette 拖入新节点。
- 检查器：节点配置表单、Input/Output JSON 结构化树与字段 Diff（增/改/删高亮）。
- 导出/导入工作流 JSON、Cron 预览、虚拟 DB / Slack / 邮件 / DLQ 抽屉。
- 验收：`node tests/phase2.test.cjs`。

## Phase 3：本地执行引擎与单元测试

- `src/engine.js`：字段映射、路由器、Split/Aggregate、Delay 令牌桶、Retry 指数退避、Action 故障模式、DLQ。
- 验收：`node tests/engine.test.cjs`。

## Phase 4：端到端事件注入、动画追踪与 Run History

- 一键常规 / VIP / 故障重试 / 持续 503 死信、自定义 Webhook JSON。
- 数据包沿连线飞行动画、节点状态角标、历史回放快照。
- 验收：`node tests/phase4.test.cjs`。

## Phase 5：边界验证与最终验收

- 导出导入往返、自包含审计（无外链脚本）。
- 验收：`node tests/all.test.cjs` 全量通过，截图 `final-canvas.png`。

---

## 验收记录（2026-12-26）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1.test.cjs` | 通过 |
| Phase 2 | `node tests/phase2.test.cjs` | 通过 |
| Phase 3 | `node tests/engine.test.cjs` | 通过 |
| Phase 4 | `node tests/phase4.test.cjs` | 通过 |
| Phase 5 | `node tests/all.test.cjs` | 通过 |