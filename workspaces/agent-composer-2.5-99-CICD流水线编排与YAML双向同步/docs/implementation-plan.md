# PipeOps CI 分阶段实施计划

依据 `docs/plan.md` 拆分为 5 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs` / `artifacts/screenshots`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/template.html`、`src/styles.css`、`src/yaml.js`、`src/engine.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/*.test.cjs`（Node 单测 + Playwright E2E）

## Phase 1 — 骨架、构建与默认流水线视图

- 暗黑 DevOps UI：顶栏、YAML 编辑器（行号/着色）、DAG 区、构建历史侧栏占位
- 预置微服务 CI/CD YAML；YAML→模型→DAG 首屏渲染
- 验收：`node tests/phase1.test.cjs`

## Phase 2 — YAML 解析/序列化与 YAML→DAG 同步

- `src/yaml.js` 轻量解析/序列化、循环/未知依赖/语法行号报错
- 左侧编辑实时重绘 DAG
- 验收：`node tests/yaml.test.cjs` + `node tests/phase2.test.cjs`

## Phase 3 — DAG 可视化编辑与 YAML 回写

- 贝塞尔依赖线、Job 卡片、添加 Job / 改 needs / manual / retry 弹窗
- 验收：`node tests/phase3.test.cjs`

## Phase 4 — 并发构建引擎、人工门禁与 ANSI 日志

- Run Pipeline、状态机、日志抽屉、批准上线
- 验收：`node tests/phase4.test.cjs`

## Phase 5 — 故障演练、Retry Failed 与构建历史

- 故障开关、仅重跑失败、历史对比条、全量验收
- 验收：`node tests/all.test.cjs`

---

## 验收记录（2026-12-26）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1.test.cjs` | 通过 |
| Phase 2 | `node tests/yaml.test.cjs` + `node tests/phase2.test.cjs` | 通过 |
| Phase 3 | `node tests/phase3.test.cjs` | 通过 |
| Phase 4 | `node tests/phase4.test.cjs` | 通过 |
| Phase 5 | `node tests/all.test.cjs` | 通过 |

打开方式：浏览器直接打开项目根目录 `index.html`。