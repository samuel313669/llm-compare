# 分阶段实施（由 plan.md 拆解）

依据 `plan.md` 三大模块拆解；每阶段配套测试，**全部通过后再进入下一阶段**。

| 阶段 | plan.md 对应 | 内容 | 验证 |
|------|--------------|------|------|
| 1 | §2 公式计算与依赖图引擎 | 单元格引用/区域、四则与 7 函数、DAG 级联重算、循环引用与错误码、CSV 工具、公式偏移 | `npm run test:phase1` → `tests/engine.test.mjs` |
| 2 | §1 表格界面与键盘手感 | 26×50 网格、冻结表头、公式栏、键盘/框选、撤销重做、复制粘贴、示范表数据联动 | `npm run test:phase2` → `tests/e2e-phase2.test.mjs` |
| 3 | §3 格式化与开箱示例 | 样式/数值格式、列宽、CSV 导入导出、localStorage、完整示范表样式 | `npm run test:phase3` → `tests/e2e-phase3.test.mjs` |

## 使用

- **打开**：浏览器打开根目录 `index.html`（零依赖单文件）。
- **开发**：编辑 `src/*.mjs` 后执行 `npm run build` 重新内联到 `index.html`。
- **全量测试**：`npm test`

## 进度

- [x] 阶段 1：公式引擎
- [x] 阶段 2：界面与交互
- [x] 阶段 3：格式化与持久化