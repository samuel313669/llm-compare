# 汉语新解 SVG 卡片生成器

基于 [docs/plan.md](docs/plan.md)（李继刚《汉语新解》v0.3 Lisp 风格 System Prompt 规范）的零依赖 Python 实现。

## 规范映射

| `docs/plan.md` 要素 | 实现模块 |
| --- | --- |
| `(defun 新汉语老师 ...)` & `*System Prompt*` | [prompt.py](hanyu_xinjie/prompt.py)（完整保留 `docs/plan.md` 原文与 `委婉` few-shot） |
| `(defun 汉语新解 ...)` | [interpreter.py](hanyu_xinjie/interpreter.py)（内置 11 个精编词条 + 可选 OpenAI/Anthropic 兼容 LLM 适配） |
| `配色风格`：蒙德里安背景 + 随机几何图 | [geometry.py](hanyu_xinjie/geometry.py)（外框非对称色块 + 角落克制几何装饰，保护中心负空间） |
| `线条图 (批判内核 解释)` | [line_art.py](hanyu_xinjie/line_art.py)（11 组定制极简母题 + 确定性抽象构图） |
| `自动缩放 (最小字号 16)` & 负空间排版 | [layout.py](hanyu_xinjie/layout.py)（CJK 宽度估算、避头尾换行、动态垂直余量与最小 16px 字号硬约束） |
| `(defun SVG-Card ...)` 400×600, 边距 20 | [svg_card.py](hanyu_xinjie/svg_card.py)（严格 XML 转义、SVG 1.1、居中标题「汉语新解」、分隔线、中英日、解释、线条图、极简总结） |
| `(defun start ...)` & 运行规则 | [cli.py](hanyu_xinjie/cli.py)、[web.py](hanyu_xinjie/web.py) |

## 快速开始

无需安装第三方运行时依赖（Python 3.11+）：

```powershell
# 生成单张卡片（启动时按规则先输出 "说吧, 他们又用哪个词来忽悠你了?"）
python -m hanyu_xinjie 委婉 --out output/委婉.svg

# 切换粉笔黑板主题与随机种子
python -m hanyu_xinjie 内卷 --theme chalkboard --seed 42 --out output/内卷-dark.svg

# 查看内置词库 / 导出全部卡片与 HTML 画廊
python -m hanyu_xinjie --list
python -m hanyu_xinjie --gallery output

# 输出 JSON（含 greeting、card 元数据与 svg）
python -m hanyu_xinjie 委婉 --json

# 启动本地交互预览工作室
python -m hanyu_xinjie --serve --port 8765
```

## 可选 LLM 接入

默认 `mode=auto`：未配置密钥时使用内置精编词库（未收录词会使用诚实标注为 `builtin-template` 的离线模板）；配置环境变量后自动调用外部模型：

- `HANYU_API_KEY`（或 `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`）
- `HANYU_PROVIDER`：`openai`（默认，兼容任意 OpenAI `/chat/completions` 接口）或 `anthropic`
- `HANYU_API_BASE`：自定义接口基址
- `HANYU_MODEL`：模型名称（如 `claude-sonnet-4-20250514`、`gpt-4o-mini`）

## 测试

```powershell
python -m pytest
```
