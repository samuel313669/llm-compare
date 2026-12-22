# 仓库目录与临时文件规则

本仓库采用分层目录结构：`src/`、`web/`、`prompts/`、`presets/`、`config/`、`tools/`、`workspaces/`、`results/`。所有在此仓库中工作的 AI 代理（Antigravity、Cursor、Claude Code、Codex、Doubao、Copilot 等）必须严格遵守以下规则：

## 1. 严禁向仓库根目录写入临时文件或产物
禁止在仓库根目录（`D:\source\test-md\`）创建或落盘以下任何内容：
- 截图与媒体文件：`*.png`、`*.jpg`、`*.jpeg`、`*.webp`、`*.gif` 等
- 浏览器 / MCP 临时目录与快照：`.playwright-mcp/`、控制台日志、YAML 快照
- 临时目录与调试文件：`.tmp/`、`.tmp-*/`、`*.log`、`*.tmp`、一次性调试/验证脚本
- Python 字节码缓存：`__pycache__/`、`*.pyc`
- 模型批跑工作区目录：禁止直接在根目录创建 `agent-*`、`agy-*`、`doubao-*`、`codex-*` 等输出目录（必须统一放到 `workspaces/` 下）

## 2. 单题模型工作区规则（`workspaces/<preset>-<题号>-<题目>/`）
- 执行单题开发、测试与验证时，所有代码、截图、Playwright 产出、日志与临时脚本**必须严格限制在当前项目目录内**（临时产物放在 `.tmp/`、`artifacts/` 或 `tests/screenshots/` 子目录中）。
- 严禁使用 `..` 或绝对路径将任何临时文件写回上级目录或仓库根目录。
- 验证完成后应及时清理无关临时产物。

## 3. 根目录开发与编排规则
- 在仓库根目录维护展示台、评测脚本或进行多代理编排时，所有一次性脚本、中间数据与验证截图必须写入系统临时目录（`%TEMP%` / Python `tempfile`）或 `workspaces/.tmp/`，任务结束后清理。
- 编排进度文件与报告统一放在 `workspaces/` 下，不得散落到仓库根目录。

## 4. 工具使用约束
- **Playwright / Playwright MCP**：截图、trace、日志等输出必须显式指定当前项目子目录（如 `.tmp/`、`artifacts/`）或系统临时目录，禁止默认落盘到仓库根目录。
- **Python 命令**：运行一次性脚本或检查时优先使用 `python -B` 或设置 `PYTHONDONTWRITEBYTECODE=1`，避免在根目录、`src/`、`tools/` 产生 `__pycache__/`。
- **工作区路径**：所有模型批跑项目目录必须位于 `workspaces/`，单文件结果必须位于 `results/`。
