# FormForge Low-Code 分阶段实施计划

依据 `docs/plan.md` 拆分为 5 个主阶段；每阶段完成后执行对应测试并留存 `artifacts/`，再进入下一阶段。

## 交付形态

- 最终：`formforge-lowcode.html`（单文件自包含，无外部库）
- 开发：`src/index.template.html`、`src/styles.css`、`src/js/*.js`，`build.py` 内联生成
- 测试：`tests/test_phase1.py` … `test_phase5`（`test_final.py`）

## Phase 1 — 三栏设计态工作台

- 组件库 11 种控件、画布选中/排序/拖拽、属性检查器、Undo/Redo、3 套模板与清空白纸
- 验收：`python -B tests/test_phase1.py`

## Phase 2 — 规则引擎与联动编辑器

- 安全表达式（无 `eval`）、IF→THEN 显隐/必填/禁用/公式、循环依赖检测、规则启停
- 验收：`python -B tests/test_phase2.py`

## Phase 3 — 填写预览与校验闭环

- 实时联动、子表动态行、提交校验与 JSON 凭证弹窗
- 验收：`python -B tests/test_phase3.py`

## Phase 4 — JSON Schema 双向同步

- 语法着色、应用到画布、导入/导出、格式化与撤销
- 验收：`python -B tests/test_phase4.py`

## Phase 5 — 全量回归与自包含检查

- 三模板 × 三视图、响应式、无外链与无 eval
- 验收：`python -B tests/test_final.py`

打开方式：浏览器直接打开项目根目录 `formforge-lowcode.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Build | `python -B build.py` | 通过（376.5 KB 单文件） |
| Phase 1 | `python -B tests/test_phase1.py` | 通过（70 条断言） |
| Phase 2 | `python -B tests/test_phase2.py` | 通过（87 条断言） |
| Phase 3 | `python -B tests/test_phase3.py` | 通过（125 条断言） |
| Phase 4 | `python -B tests/test_phase4.py` | 通过（105 条断言） |
| Phase 5 | `python -B tests/test_final.py` | 通过（110 条断言） |

E2E 依赖：本机 Edge（`msedge.exe`）+ `pip install playwright`；日志与截图在 `artifacts/`。