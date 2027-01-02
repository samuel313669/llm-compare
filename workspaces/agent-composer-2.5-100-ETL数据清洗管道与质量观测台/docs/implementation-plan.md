# DataPipe Studio 分阶段实施计划

依据 `docs/plan.md` 拆分为 4 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs` / `artifacts/screenshots`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_core.test.cjs`（Node 单测）、`tests/phase*_browser.py`（Playwright E2E）

## Phase 1 — 脏数据、CSV 解析与 9 类算子引擎

- `generateDemoTables`（300 行 raw_orders + dim_regions）
- 手写 CSV 解析/序列化、日期归一化、安全表达式
- 去重 / 缺失值 / 清洗 / 过滤 / 派生 / Join / GroupBy / DQ 与默认 7 节点管道拓扑重算
- 验收：`node tests/phase1_core.test.cjs`

## Phase 2 — DAG 画布、配置栏与拓扑编辑

- 顶栏、可拖拽缩放 DAG、节点角标与健康徽章、环路检测、上传 CSV
- 验收：`node scripts/build.mjs` + `python -B tests/phase1_browser.py` + `python -B tests/phase2_browser.py`

## Phase 3 — 数据观测台（预览 Diff、漏斗、画像、DQ 对照）

- 分页预览、Diff/脏值高亮、SVG 漏斗、字段画像、门禁 PASS/FAIL 对照开关
- 验收：`python -B tests/phase3_browser.py`

## Phase 4 — 导出与全量验收

- 导出干净 CSV 与质量报告 JSON、截图留档
- 验收：`python -B tests/phase4_final.py`

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_core.test.cjs` | 通过 |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase1_browser.py` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |
| Phase 4 | `python -B tests/phase4_final.py` | 通过 |

打开方式：浏览器直接打开项目根目录 `index.html`。