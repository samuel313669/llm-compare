# CLAUDE.md

请严格遵守仓库根目录 [AGENTS.md](./AGENTS.md) 中的全部目录与临时文件规则。

核心红线：
- **严禁向仓库根目录写入任何临时文件、截图（`*.png`/`*.jpg`/`*.webp`）、`.playwright-mcp/`、`.tmp/`、`.tmp-*/`、`*.log`、调试脚本或模型输出目录（如 `agent-*`）**。
- 在 `workspaces/<preset>-<题号>-<题目>/` 内开发或验证时，所有临时产物只能放在当前项目目录内的 `.tmp/`、`artifacts/` 或 `tests/screenshots/`，禁止写回上级目录或仓库根目录。
- 在根目录开发展示台/评测脚本或编排时，临时产物必须写入 `%TEMP%`（或 `tempfile`）或 `workspaces/.tmp/`，并在任务结束后清理。
- 调用 Playwright / Playwright MCP 时显式指定输出路径；运行 Python 检查/脚本时优先使用 `python -B` 或 `PYTHONDONTWRITEBYTECODE=1`，避免产生 `__pycache__/`。
