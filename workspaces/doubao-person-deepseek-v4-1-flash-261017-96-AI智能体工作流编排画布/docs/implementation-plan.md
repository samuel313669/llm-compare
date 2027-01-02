# AgentFlow Studio 分阶段实施计划与验收记录

依据 `docs/plan.md`，将实现拆分为 5 个阶段。每个阶段完成后先执行对应测试脚本，确认通过并留存日志/截图，再进入下一阶段。所有源码、测试、截图、日志与临时文件均写入当前项目目录；临时产物仅放在 `.tmp/` 或 `artifacts/`。

## 交付形态

- 最终交付物：项目根目录 `index.html`（完全自包含单文件：内联 CSS / SVG / 原生 JS，无任何外部库、外链资源或 API Key）。
- 开发源码：`src/template.html`、`src/styles.css`、`src/engine.js`、`src/app.js`，由 `scripts/build.mjs` 内联生成 `index.html`。
- 测试：`tests/*.test.cjs`（Node 引擎单测 + Playwright 端到端交互测试）。
- 证据：`artifacts/screenshots/`、`artifacts/logs/`。

## Phase 1：项目骨架、构建脚本与默认画布视图

- 深色工业点阵画布（缩放/平移时网格联动）、顶栏、左侧节点库导轨、右侧检查器/追踪面板。
- 默认载入经典工作流：`Start → 意图分类 LLM → If/Else 条件分支 → [RAG | 工具调用] → Merge → 总结生成 LLM → End`（外加 Else 直连 Merge 的默认分支），节点卡片、端口、发光三次贝塞尔连线与方向箭头。
- 滚轮以光标为中心平滑缩放（40%–200%）、空格/中键/空白拖动平移、初始适应画布。
- 验收：`node tests/phase1.test.cjs` —— 8 节点 9 连线、DAG 正常、无控制台错误、缩放边界与光标锚点正确，截图 `phase1-canvas.png`。

## Phase 2：画布编排交互、检查器、知识库与导入导出

- 节点库点击/拖拽添加，节点自由拖动，端口拖线连接（发光动画虚线 + 方向箭头 + 有效目标吸附），严格 DAG 环路检测拦截。
- 点击连线选中并出现删除操作（按钮 / 双击 / Delete），选中节点 Delete 删除，双击或检查器重命名。
- 右侧 8 类节点配置表单：Start 变量、LLM 风格/Temperature/Prompt、RAG TopK/阈值/知识库、If/Else 多分支多规则、Code 5 种模式、Tool 3 类工具 + 自动路由、Merge 策略、End 输出。
- 本地知识库弹窗（10 篇文档查看/编辑/新增/删除）。
- 一键自动布局、撤销/重做、导出/导入工作流 JSON（含校验）。
- 验收：`node tests/phase2.test.cjs` —— 全交互链路、环路拦截、撤销重做、布局、导出导入往返、知识库编辑；截图 `phase2-*.png`。

## Phase 3：本地智能执行引擎与单元测试

- `src/engine.js`：模板变量解析 `{{nodeId.field}}`、意图分类（知识问答/工具调用/创意写作/通用对话）、LLM 三风格生成与 Token 计费、RAG 中文词典+二元分词 + TF-IDF 相似度检索（10 篇文档按问题变化）、If/Else 多规则、Code 文本模式、安全四则计算器（递归下降，无 eval）、按城市/日期变化的模拟天气、本地网页摘要检索、Merge、End、DAG 拓扑与 `simulateWorkflow`。
- 验收：`node tests/engine.test.cjs` —— 模板解析、RAG 不同问题召回差异与分数、`(125+75)*1.13 = 226`、天气 JSON、条件分支跳过、5 种代码模式、模拟全链路 4 个示例问题全部通过。

## Phase 4：实时执行追踪、流式输出与单步回放

- 试运行弹窗 + 4 个一键示例（RAG 知识问答 / 计算器 / 天气 / 创意写作）与自定义输入。
- 逐节点执行：当前节点呼吸光晕、边上流光脉冲、成功绿勾+耗时 ms+Token、失败标红、未命中支路整条灰显 `SKIPPED`。
- LLM 与 End 逐字流式吐字；End 聊天气泡 Markdown 渲染与来源引用；结果浮层可折叠/复制。
- 右侧 Trace：实时步骤时间线、Token 账单、运行历史；点击历史步骤单步回放整条执行链（上一步/下一步/自动回放/退出回放）。
- 检查器显示选中节点本轮 Input JSON / Output JSON / RAG 命中片段与相似度 / Token 账单。
- 验收：`node tests/phase4.test.cjs` —— 4 个示例实际跑通且分支/跳过/引用/计算/天气/创意输出正确；单步回放状态正确；截图 `phase4-run-*.png`。

## Phase 5：视觉打磨、边界验证与最终验收

- 节点运行/跳过/错误/连线流光动画细节、响应式布局、空状态、Toast、快捷键、复制/下载。
- 边界：非法导入拒绝、环路拦截、失败节点（非法正则/JSON 提取/除零）、知识库新增文档改变检索结果、导出→导入往返、重置示范流、自包含审计。
- 验收：`node tests/all.test.cjs`（引擎单测 + 全量 E2E）全部通过，最终截图 `final-*.png`，生成审计日志。