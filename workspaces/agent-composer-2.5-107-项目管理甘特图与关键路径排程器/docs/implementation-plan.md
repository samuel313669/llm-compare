# GanttCPM Pro 分阶段实施计划

依据 `docs/plan.md` 拆分为 5 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs` / `artifacts/screenshots`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 算法单测：`src/cpm.js`（与页面内 CPM 引擎逻辑一致，供 Node 验收）
- 测试：`tests/*.test.cjs`（Node 单测 + Playwright E2E）

## Phase 1 — CPM 引擎与 DAG 环路检测

- 拓扑排序、前向/后向推算、总浮动、关键边、资源冲突检测
- 验收：`node tests/cpm.test.cjs`

## Phase 2 — 双栏骨架、WBS 表与 12 任务示范数据

- 顶栏 KPI、工具栏、左 WBS 可编辑表、开屏软件发布示范
- 验收：`node tests/phase2.test.cjs`

## Phase 3 — SVG 甘特时间轴与同步滚动

- 日/周/月缩放、周末底纹、今日线、任务条与关键路径渲染
- 验收：`node tests/phase3.test.cjs`

## Phase 4 — 拖拽交互与 FS 依赖拉线

- 平移/改期、拉边改工期、进度三角、拉线建依赖与删线、环路拒绝
- 验收：`node tests/phase4.test.cjs`

## Phase 5 — 工具栏全功能与导出

- 关键路径/浮动切换、自动紧缩、Undo/Redo、JSON/CSV 导出
- 验收：`node tests/all.test.cjs`

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/cpm.test.cjs` | 通过 |
| Phase 2 | `node tests/phase2.test.cjs` | 通过 |
| Phase 3 | `node tests/phase3.test.cjs` | 通过 |
| Phase 4 | `node tests/phase4.test.cjs` | 通过 |
| Phase 5 | `node tests/all.test.cjs` | 通过 |

打开方式：浏览器直接打开项目根目录 `index.html`。