# FlowBPM Studio 分阶段实施计划

依据 `docs/plan.md` 三大能力块拆分为 3 个阶段。每阶段完成后执行 `node tests/phaseN.mjs`，日志与截图写入 `artifacts/`，再进入下一阶段。所有产物仅限当前项目目录（临时文件放 `.tmp/`）。

## 交付形态

- **交付物**：`index.html`（单文件：HTML + CSS + SVG + 原生 JS，无外部库）
- **测试**：`tests/phase1.mjs` ~ `phase3.mjs`（Playwright E2E）
- **对外 API**：`window.FlowBPM`（`getState`、`verifyAudit` 等供测试断言）

## Phase 1：BPMN 画布与设计模式（plan.md §1）

- 11 节点 / 12 连线 SVG 流程图（Start、XOR×、AND+、任务、抄送、End）
- 设计 / 运行透视双模式切换
- 分支阈值、审批角色、会签/或签、SLA 编辑；节点拖拽与连线重排
- **验收**：`node tests/phase1.mjs`

## Phase 2：多角色状态机与审批操作（plan.md §2）

- 五角色切换、待办箱过滤、红点计数
- Approve / Reject / Delegate / Add Sign；新申请与 XOR 路由
- 并行会签合流、快速通道、驳回撤回
- **验收**：`node tests/phase2.mjs`

## Phase 3：令牌动画、SLA 与审计链（plan.md §3）

- 双并行令牌、汇聚等待、时间快进、超时催办
- 不可篡改审计日志（哈希链）
- 开屏示范单（¥3,200 / ¥18,500）
- **验收**：`node tests/phase3.mjs`

---

## 验收记录（2026-12-26）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1.mjs` | 9 passed |
| Phase 2 | `node tests/phase2.mjs` | 14 passed |
| Phase 3 | `node tests/phase3.mjs` | 8 passed |

证据：`artifacts/logs/phase*.log`、`artifacts/screenshots/phase*.png`