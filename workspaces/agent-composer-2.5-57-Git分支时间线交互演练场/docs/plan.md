请在一个完全自包含的单文件 HTML 中（纯 HTML + CSS + SVG + 原生 JavaScript，零外部库依赖），致敬广受开发者喜爱的 *Learn Git Branching*，打造一款兼具真实底层图模型与丝滑动画的 **“Git 分支时间线交互式演练场（GitGraph Playground）”**。

核心 Git 状态机、DAG 图形布局与终端交互要求：
1. 真实完整的内存 Git 提交有向无环图（DAG）引擎：
   - 内部严谨维护提交对象库（每个 Commit 含唯一 7 位短哈希如 `c3a9f12`、提交信息、单个或两个父节点 `parents[]`、时间戳）、全部本地分支指针（如 `main`、`feature/login`）、标签（Tags）以及 `HEAD`（准确区分**附着分支状态**与 **游离 `Detached HEAD` 状态**！）；
   - 真实支持以下高频核心 Git 命令（同时兼容命令行输入与快捷可视化按钮一键触发）：
     * `git commit [-m "msg"]`（生成新提交节点并推进当前分支或游离 HEAD）；
     * `git branch <name>` / `git branch -d <name>` / `git branch -f <name> <target>`；
     * `git checkout <ref>` / `git checkout -b <name>` / `git switch`（支持 `HEAD~1`、`HEAD^`、`main~2` 等相对引用解析！）；
     * `git merge <branch>`（智能区分 **Fast-Forward 快进合并** 与 **双父节点三方合并提交 Merge Commit**，并在控制台说明发生了哪一种合并！）；
     * `git rebase <target>`（将当前分支独有提交按序复制重放到目标提交之上，原旧提交节点优雅灰显为历史悬空轨迹以便直观理解 Rebase 本质！）；
     * `git cherry-pick <hash>`（将任意指定提交复制摘取到当前 HEAD 之上）；
     * `git reset --hard <ref>` 与 `git revert <hash>`（清晰对比移动指针回退 vs 新增反向提交的区别！）、`git tag <name>`、`undo`（命令级撤销上一步）。
2. 精美动态 SVG 提交树可视化画布（右侧主区）：
   - 自动拓扑分层排布多条并行分支泳道，使用平滑三次贝塞尔彩色轨道连接父子提交节点（包括合并提交的双入边连线），绝不出现节点重叠挤压；
   - 每个提交节点以圆润发光圆点呈现短哈希与悬停详情卡片，旁侧以醒目圆角徽章标签紧贴标注各分支名（如 `main`、`dev`）与金色 `HEAD*` 指示箭头；
   - 执行任意 Git 命令时，新节点生长、指针滑动、Rebase 重放均配有丝滑 CSS/SVG 过渡动画，并支持画布缩放与拖拽平移。
3. 沉浸式交互终端 + 闯关教学模式（左侧栏）：
   - 仿现代暗黑终端支持命令输入、回车执行、上下方向键翻阅历史命令、`Tab` 补全与 `help` 帮助手册，同时配备便捷可视化快捷按钮条降低新手上手门槛；
   - 内置 **“自由沙盒模式”**（默认开屏预置一个含 `main` 与 `feature` 分叉的清晰仓库方便立刻上手）以及 **4 个循序渐进的经典实战闯关任务**（1. 创建分支并合并；2. 线性整理 Rebase 变基；3. Cherry-pick 精准修 Bug；4. Reset vs Revert 急救），实时对比目标拓扑结构自动判定过关并弹出鼓励徽章！

---

## 实施阶段（分阶段验证）

| 阶段 | 范围 | 验证 |
|------|------|------|
| **Phase 1** | `lib/git-engine.js` — DAG、HEAD、命令、undo | `npm run test:engine` |
| **Phase 2** | `lib/graph-layout.js` — 泳道布局、贝塞尔边 | `npm run test:layout` |
| **Phase 3** | `lib/challenges.js` + `lib/app-shell.js` + 打包为 `index.html` | `npm run test:challenges` → `npm run build` → `npm test` |

- [x] Phase 1 — Git 引擎
- [x] Phase 2 — 图形布局
- [x] Phase 3 — UI / 闯关 / 单文件 `index.html`

交付物：根目录 **`index.html`**（`npm run build` 从 `lib/` 与 `templates/` 生成，无外部依赖）。