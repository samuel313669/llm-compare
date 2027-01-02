# Orchestrate 汇报 · `agent-composer-2.5` × `prompts/`（70 题）

**会话时间**：2026-12-21  
**编排目标**：按 `prompts/*.md` 独立提示词，以 Composer 2.5 子代理方式实现，产出落于 `workspaces/agent-composer-2.5-<题号>-<题目>/`。

## 总进度

| 指标 | 数值 |
|------|------|
| 题库总量 | 70 |
| 已完成（含可预览 HTML/SVG） | **70 / 70** |
| 残缺（目录在但无入口） | **0** |
| 缺失目录 | **0** |
| 累计 CLI 耗时（`cli_meta.json` 汇总） | 约 **10.0 小时** |
| 平均每题耗时 | 约 **8.6 分钟** |

预设来源：`presets/02-cursor-composer.bat` → `agent --yolo --model composer-2.5`。

## 工作区约定（与 `src/run_benchmark.py` 一致）

```text
workspaces/agent-composer-2.5-<题号>-<题目>/
├── docs/plan.md          # 从 prompts/ 复制的完整提示词
├── cli_run.log           # agent 运行日志
├── cli_meta.json         # 耗时、入口文件、returncode
├── *.html / index.html   # 可预览产物（展示台扫描入口）
└── tests/                # 部分题目含分阶段验证脚本
```

## 推荐套餐覆盖（READMEtxt）

- **5 分钟经典摸底**：01、05、10、12、18 — 均已产出
- **6 赛道精选**：47、51、57、62、64、69 — 均已产出
- **3D 录屏套餐**：14、16、22、33、34、70 — 均已产出

## 本 Orchestrate 会话动作

1. 扫描 `prompts/`（70 个 `.md`）与 `workspaces/`（708 个子目录，含其他模型）。
2. 对 `agent-composer-2.5` 调用与展示台相同的完成度逻辑：`get_cli_job_status` → **全部 `done`**。
3. 落盘机器可读清单：`orchestrate-composer-2.5-progress.json`（每题入口路径与耗时）。

**结论**：Composer 2.5 子代理批跑已全部完成，本会话无需再派发 70 路并行 worker；若需 **重跑单题** 或 **补跑其他预设**（如 `agent-grok-4.6-*` 当前大量残缺），请指定题号或预设名。

## 查看方式

```powershell
python src/server.py
# 浏览器打开展示台，筛选 preset agent-composer-2.5

python src/run_benchmark.py --cli --list
# 确认  agent-composer-2.5 | 已完成 70/70

# 强制重跑某一题（示例题 01）
python src/run_benchmark.py --cli --models agent-composer-2.5 --prompts 01 --overwrite
```

## CONTROL PLANE

```
Sessions:
- 主会话：编排巡检（无 tmux / 无 worktree 子进程）

Workers:
- agent-composer-2.5：70/70 done（历史 CLI agent 已完成，非本次新启动）

Diffs:
- 新增 workspaces/orchestrate-composer-2.5-progress.json
- 新增 workspaces/orchestrate-composer-2.5-汇报.md

Approvals:
- 无待审批；重跑需显式 --overwrite

Telemetry:
- 题库 70；Composer 预设残缺 0
```