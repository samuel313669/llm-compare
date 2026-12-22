#!/usr/bin/env python3
"""
AI 自动打分模块（支持多裁判评审团 Multi-Judge，纯 Python 3 标准库，零外部依赖）

支持两种裁判引擎（可多选、可混搭组成评审团自动求均分与分歧度）：
  1. 本机现有 CLI 裁判（免 API Key）：复用 presets/*.bat 自动发现的 agy / agent / doubao 等 CLI
  2. 云端 API 裁判：复用 config/models.json 中的 OpenAI / Anthropic 兼容模型

用法示例:
  # 查看可用裁判列表
  python src/auto_judge.py --list-judges

  # 使用多个本机 CLI 组成评审团给指定题目打分（开启 --skip-self 自动避嫌不评自己）
  python src/auto_judge.py --cli agy-gemini-4-neon,agent-grok-4.7-xhigh --prompts 01,05 --skip-self

  # 本机 CLI + 云端 API 混合组团打分
  python src/auto_judge.py --cli agy-gemini-4-neon --api DeepSeek-V3,Claude-Sonnet --prompts 01
"""

import argparse
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from datetime import datetime

import run_benchmark as rb

from paths import PRESETS_DIR, PROMPTS_DIR, RESULTS_DIR, SCORES_PATH

ALLOWED_TAGS = ["惊艳", "流畅运行", "审美高级", "物理精准", "轻微穿模", "逻辑Bug", "报错/白屏"]
MAX_CODE_CHARS = 44000
MAX_PROMPT_CHARS_FOR_JUDGE = 12000
IGNORE_BUNDLE_DIRS = {
    "scratch",
    "node_modules",
    ".git",
    "__pycache__",
    ".pytest_cache",
    ".playwright-mcp",
    ".venv",
    "venv",
}
BUNDLE_CODE_EXTS = (".js", ".mjs", ".ts", ".css", ".glsl", ".wgsl", ".vert", ".frag")
SKIP_BUNDLE_FILES = {"three.js", "three.module.js", "three.min.js"}

JUDGE_SYSTEM_PROMPT = (
    "你是一位极其严谨、客观公正的资深前端架构师、计算机图形学与物理仿真评测专家。"
    "你需要根据题目要求、评测标准、静态体检报告和待测模型的真实源码，对作品质量进行全面打分。"
    "你必须严格输出合法 JSON，不要输出任何 JSON 之外的解释或客套话。"
)


def analyze_artifact_static(code: str, ext: str, project_dir: str | None = None) -> dict:
    """对生成产物做快速的客观静态体检，为 AI 裁判提供事实依据。"""
    text = code or ""
    lower = text.lower()
    lines = text.count("\n") + (1 if text else 0)
    size_bytes = len(text.encode("utf-8"))

    closed_properly = (
        ("</html>" in lower) if ext == "html" else ("</svg>" in lower)
    )
    placeholder_hits = re.findall(
        r"(?i)\b(?:todo|fixme|placeholder|not implemented)\b|此处省略|略去实现|待实现",
        text,
    )

    tech_signals = []
    if "<canvas" in lower:
        tech_signals.append("Canvas2D/WebGL")
    if "<svg" in lower:
        tech_signals.append("SVG")
    if "three" in lower or "three.module" in lower:
        tech_signals.append("Three.js")
    if "glsl" in lower or "gl_fragcolor" in lower or "createshader" in lower:
        tech_signals.append("WebGL/GLSL")
    if "audiocontext" in lower or "webkitaudiocontext" in lower:
        tech_signals.append("WebAudio")
    if "requestanimationframe" in lower:
        tech_signals.append("RAF动画循环")
    if "localstorage" in lower:
        tech_signals.append("LocalStorage持久化")

    test_files = 0
    project_files = []
    if project_dir and os.path.isdir(project_dir):
        ignore_dirs = {"__pycache__", ".pytest_cache", ".git", "node_modules", ".playwright-mcp"}
        for cur, dirs, files in os.walk(project_dir):
            dirs[:] = [d for d in dirs if d not in ignore_dirs]
            for fn in sorted(files):
                rel = os.path.relpath(os.path.join(cur, fn), project_dir).replace("\\", "/")
                project_files.append(rel)
                if "test" in rel.lower() and fn.lower().endswith((".py", ".js", ".ts")):
                    test_files += 1

    return {
        "ext": ext,
        "bytes": size_bytes,
        "lines": lines,
        "closed_properly": closed_properly,
        "placeholder_count": len(placeholder_hits),
        "tech_signals": tech_signals,
        "test_files": test_files,
        "project_files_sample": project_files[:25],
    }


def load_artifact_bundle_for_judge(artifact_path: str, project_dir: str | None = None) -> tuple[str, dict]:
    """读取主入口源码；若为多文件项目且主 HTML 引用了同级本地 JS/CSS，则一并附带给裁判。"""
    ext = "svg" if artifact_path.lower().endswith(".svg") else "html"
    code = open(artifact_path, encoding="utf-8", errors="replace").read()
    static_info = analyze_artifact_static(code, ext, project_dir)

    bundle_parts = [f"### 主文件: {os.path.basename(artifact_path)}\n```{ext}\n{_smart_truncate(code, 34000)}\n```"]

    # 多文件项目递归采集前端/着色器源码（跳过 scratch、vendor、测试与压缩包），避免误判空壳
    if ext == "html" and project_dir and os.path.isdir(project_dir):
        parent = os.path.dirname(os.path.abspath(artifact_path))
        main_abs = os.path.abspath(artifact_path)
        extra_budget = MAX_CODE_CHARS - len(bundle_parts[0])
        if extra_budget > 3000:
            candidates = []
            for cur, dirs, files in os.walk(parent):
                dirs[:] = sorted(
                    d for d in dirs if d not in IGNORE_BUNDLE_DIRS and not d.startswith(".")
                )
                rel_dir = os.path.relpath(cur, parent)
                depth = 0 if rel_dir == "." else rel_dir.count(os.sep) + 1
                for fn in sorted(files):
                    low = fn.lower()
                    if not low.endswith(BUNDLE_CODE_EXTS):
                        continue
                    if low.endswith((".min.js", ".min.css")) or low in SKIP_BUNDLE_FILES:
                        continue
                    if "test" in low:
                        continue
                    full_path = os.path.abspath(os.path.join(cur, fn))
                    if full_path == main_abs or not os.path.isfile(full_path):
                        continue
                    rel_path = os.path.relpath(full_path, parent).replace("\\", "/")
                    stem = os.path.splitext(low)[0]
                    entry_priority = 0 if stem in ("main", "app", "index", "style", "styles") else 1
                    try:
                        size = os.path.getsize(full_path)
                    except OSError:
                        continue
                    if size == 0:
                        continue
                    candidates.append((depth, entry_priority, -size, rel_path, full_path))

            candidates.sort()
            for _, _, _, rel_path, full_path in candidates:
                take = min(extra_budget - 300, 10000)
                if take < 500:
                    break
                extra_code = open(full_path, encoding="utf-8", errors="replace").read()
                if not extra_code.strip():
                    continue
                fext = os.path.splitext(rel_path)[1].lstrip(".").lower() or "js"
                lang = {"mjs": "js", "ts": "ts", "css": "css", "glsl": "glsl", "wgsl": "wgsl", "vert": "glsl", "frag": "glsl"}.get(fext, "js")
                snippet = f"### 伴随文件: {rel_path}\n```{lang}\n{_smart_truncate(extra_code, take)}\n```"
                bundle_parts.append(snippet)
                extra_budget -= len(snippet)

    return "\n\n".join(bundle_parts), static_info


def _smart_truncate(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    head = int(limit * 0.52)
    tail = limit - head - 120
    omitted = len(text) - head - tail
    return text[:head] + f"\n\n/* ... [中间省略约 {omitted} 字符以控制上下文长度] ... */\n\n" + text[-tail:]


def build_judge_prompt(prompt_info: dict, model_name: str, code_bundle: str, static_info: dict) -> str:
    """构造带题目原文、专属评测看点与翻车点清单的结构化裁判提示词。"""
    good_list = "\n".join(f"- {x}" for x in (prompt_info.get("good_points") or [])) or "- 功能完整、交互流畅、审美精致"
    fail_list = "\n".join(f"- {x}" for x in (prompt_info.get("fail_points") or [])) or "- 语法报错、穿模、空壳占位符、逻辑死循环"

    static_summary = (
        f"- 产物类型：{static_info['ext'].upper()}，大小 {static_info['bytes']} 字节，共 {static_info['lines']} 行\n"
        f"- 标签闭合完整：{'是' if static_info['closed_properly'] else '否（疑似截断！）'}\n"
        f"- 占位符/TODO 检测数：{static_info['placeholder_count']}\n"
        f"- 检测到的技术特征：{', '.join(static_info['tech_signals']) or '纯 HTML/CSS'}\n"
        f"- 附带自动化测试文件数：{static_info['test_files']}"
    )

    return f"""请对以下大模型生成的前端/图形作品进行严格、客观的打分与专业评审。

## 1. 题目信息
- 题号与名称：#{prompt_info['id']} {prompt_info.get('full_title') or prompt_info.get('short_title')}
- 分类：{prompt_info.get('category') or '未分类'}
- 核心考察维度：{prompt_info.get('core') or '综合工程与视觉实现'}
- 待评测模型：{model_name}

### 原始完整提示词
{_smart_truncate(prompt_info['prompt'], MAX_PROMPT_CHARS_FOR_JUDGE)}

## 2. 本题专属评测标准
### 高分表现看点
{good_list}

### 常见翻车点（请重点核查源码中是否存在这些问题！）
{fail_list}

## 3. 客观静态体检摘要
{static_summary}

## 4. 待测模型实际生成源码
{code_bundle}

## 5. 输出格式要求（务必严格遵守！）
请综合审查源码的真实实现逻辑、数学/物理公式、边界条件、UI 审美细节和可运行性（拒绝给“表面长但逻辑空壳”的作品打高分，也请公正肯定真正扎实精细的细节），**只输出一个合法 JSON 对象**，不要包含任何额外的 Markdown 说明文字：

```json
{{
  "rating": 4,
  "dimensions": {{
    "completeness": 5,
    "functionality": 4,
    "aesthetics": 4,
    "code_quality": 4
  }},
  "tags": ["流畅运行", "审美高级"],
  "comment": "60~120字精炼客观总评：点出最突出的真实亮点与最明确的具体问题/改进点。",
  "highlights": ["具体亮点1", "具体亮点2"],
  "issues": ["具体问题或潜在Bug（如无明显问题可为空数组）"]
}}
```

评分标尺：
- 5 分：惊艳级，完整满足全部高阶要求，核心物理/算法/视觉细节到位，无明显 Bug
- 4 分：优秀，主体完整可玩且美观，仅有少量细节或边缘体验瑕疵
- 3 分：合格，基础功能可用，但存在较明显短板、粗糙审美或部分需求缩水
- 2 分：勉强成型，存在明显核心逻辑 Bug、严重穿模/算法错误或大量敷衍实现
- 1 分：无法运行、空壳占位、严重截断或完全偏题

`tags` 请从以下候选池中挑选最贴切的 1~3 个：{json.dumps(ALLOWED_TAGS, ensure_ascii=False)}
"""


def extract_judge_json(raw_text: str) -> dict:
    """从裁判输出中鲁棒提取最后一个包含 rating 的合法 JSON 对象（兼容 ANSI 码与 CLI 过程日志）。"""
    clean = re.sub(r"\x1b\[[0-9;]*[a-zA-Z]", "", raw_text or "").strip()
    if not clean:
        raise ValueError("裁判模型返回内容为空")

    candidates = []

    # 1. 优先检查 fenced json 代码块
    for block in re.findall(r"```(?:json)?\s*\n([\s\S]*?)```", clean, re.I):
        obj = _try_parse_judge_obj(block.strip())
        if obj is not None:
            candidates.append(obj)

    # 2. 扫描所有平衡大括号子串（从后往前优先取最终答案）
    if not candidates:
        starts = [i for i, ch in enumerate(clean) if ch == "{"]
        for st in reversed(starts):
            depth = 0
            in_str = False
            esc = False
            for idx in range(st, len(clean)):
                ch = clean[idx]
                if in_str:
                    if esc:
                        esc = False
                    elif ch == "\\":
                        esc = True
                    elif ch == '"':
                        in_str = False
                else:
                    if ch == '"':
                        in_str = True
                    elif ch == "{":
                        depth += 1
                    elif ch == "}":
                        depth -= 1
                        if depth == 0:
                            obj = _try_parse_judge_obj(clean[st : idx + 1])
                            if obj is not None:
                                candidates.append(obj)
                            break
            if candidates:
                break

    if not candidates:
        raise ValueError(f"无法从裁判回复中解析出合法评分 JSON。回复末尾片段: {clean[-300:]}")

    return normalize_judge_result(candidates[-1])


def _try_parse_judge_obj(s: str) -> dict | None:
    try:
        obj = json.loads(s)
        if isinstance(obj, dict) and ("rating" in obj or "dimensions" in obj):
            return obj
    except Exception:
        pass
    return None


def normalize_judge_result(obj: dict) -> dict:
    def clamp_score(v, default=3):
        try:
            n = round(float(v))
            return max(1, min(5, int(n)))
        except Exception:
            return default

    dims_raw = obj.get("dimensions") or {}
    dims = {
        "completeness": clamp_score(dims_raw.get("completeness"), 3),
        "functionality": clamp_score(dims_raw.get("functionality"), 3),
        "aesthetics": clamp_score(dims_raw.get("aesthetics"), 3),
        "code_quality": clamp_score(dims_raw.get("code_quality"), 3),
    }
    if obj.get("rating") is not None:
        rating = clamp_score(obj.get("rating"), 3)
    else:
        rating = clamp_score(sum(dims.values()) / 4.0, 3)

    raw_tags = obj.get("tags") or []
    tags = [str(t).strip() for t in raw_tags if str(t).strip() in ALLOWED_TAGS][:4]
    if not tags:
        tags = ["惊艳"] if rating == 5 else (["流畅运行"] if rating >= 4 else (["逻辑Bug"] if rating <= 2 else []))

    highlights = [str(x).strip()[:160] for x in (obj.get("highlights") or []) if str(x).strip()][:5]
    issues = [str(x).strip()[:160] for x in (obj.get("issues") or []) if str(x).strip()][:5]
    comment = str(obj.get("comment") or "").strip()[:600]
    if not comment:
        comment = "；".join(highlights[:2] + issues[:1]) or f"AI 综合评定 {rating} 分。"

    return {
        "rating": rating,
        "dimensions": dims,
        "tags": tags,
        "comment": comment,
        "highlights": highlights,
        "issues": issues,
    }


def judge_with_api(model_cfg: dict, judge_prompt: str) -> tuple[dict, float]:
    t0 = time.perf_counter()
    # 裁判调用使用较低温度以保证稳定客观
    cfg_copy = dict(model_cfg)
    if "temperature" in cfg_copy or (cfg_copy.get("model") or "").find("reasoner") == -1:
        cfg_copy["temperature"] = 0.2
    cfg_copy["max_tokens"] = min(int(cfg_copy.get("max_tokens") or 4096), 4096)
    res = rb.call_llm_api(cfg_copy, JUDGE_SYSTEM_PROMPT, judge_prompt)
    parsed = extract_judge_json(res["content"])
    return parsed, round(time.perf_counter() - t0, 2)


def judge_with_cli(
    preset: dict,
    judge_prompt: str,
    on_output=None,
    register_proc=None,
    timeout: int = 300,
) -> tuple[dict, float]:
    """在隔离临时目录内通过本机现有 CLI 执行只读 AI 评审，避免命令行超长与污染原项目。"""
    t0 = time.perf_counter()
    cli_bin = preset["cliname"]
    resolved = shutil.which(cli_bin)
    exe = resolved or cli_bin

    short_instruction = (
        "请阅读当前目录下的 judge_input.md，按其中要求对作品源码做客观打分。"
        "严禁创建、修改或删除任何文件，严禁执行任何命令，只需直接输出严格的 JSON 评审对象。"
    )

    cmd = [exe, *(preset.get("args") or [])]
    pflag = preset.get("prompt_flag", "-p")
    if pflag:
        cmd.append(pflag)
    cmd.append(short_instruction)

    spawn_cmd = rb.build_windows_spawn_cmd(exe, cmd)

    env = os.environ.copy()
    env.setdefault("PYTHONIOENCODING", "utf-8")
    env.setdefault("FORCE_COLOR", "0")

    with tempfile.TemporaryDirectory(prefix="llm_judge_", ignore_cleanup_errors=True) as tmpdir:
        env["TMP"] = tmpdir
        env["TEMP"] = tmpdir
        env["TMPDIR"] = tmpdir
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        with open(os.path.join(tmpdir, "judge_input.md"), "w", encoding="utf-8", newline="\n") as fp:
            fp.write(JUDGE_SYSTEM_PROMPT + "\n\n" + judge_prompt)

        chunks: list[str] = []

        def _handle_line(line: str):
            chunks.append(line)
            s = re.sub(r"\x1b\[[0-9;]*[a-zA-Z]", "", line).strip()
            if s and on_output:
                on_output(s[:220])

        try:
            run_res = rb.run_managed_subprocess(
                spawn_cmd,
                cwd=tmpdir,
                env=env,
                timeout=timeout,
                on_line=_handle_line,
                register_proc=register_proc,
            )
        except FileNotFoundError as exc:
            raise RuntimeError(f"找不到 CLI 命令 `{cli_bin}`，请确认其已加入系统 PATH。") from exc

        elapsed = round(time.perf_counter() - t0, 2)
        if run_res["cancelled"]:
            raise RuntimeError("CLI 裁判已被手动终止")
        if run_res["timed_out"]:
            raise RuntimeError(f"CLI 裁判超时（>{timeout}s）")
        raw_out = "".join(chunks)
        parsed = extract_judge_json(raw_out)
        return parsed, elapsed


def evaluate_artifact(
    prompt_info: dict,
    model_name: str,
    artifact_path: str,
    project_dir: str | None,
    judge_mode: str,
    judge_cfg: dict,
    on_output=None,
    register_proc=None,
) -> dict:
    """对单个模型作品执行 AI 自动打分，返回完整结构化 ai_score 字典。"""
    code_bundle, static_info = load_artifact_bundle_for_judge(artifact_path, project_dir)
    judge_prompt = build_judge_prompt(prompt_info, model_name, code_bundle, static_info)

    if judge_mode == "cli":
        result, judge_elapsed = judge_with_cli(
            judge_cfg, judge_prompt, on_output=on_output, register_proc=register_proc
        )
    else:
        result, judge_elapsed = judge_with_api(judge_cfg, judge_prompt)

    return {
        **result,
        "judge_model": judge_cfg["name"],
        "judge_mode": judge_mode,
        "judge_elapsed": judge_elapsed,
        "static_summary": {
            "bytes": static_info["bytes"],
            "lines": static_info["lines"],
            "closed_properly": static_info["closed_properly"],
            "placeholder_count": static_info["placeholder_count"],
            "test_files": static_info["test_files"],
        },
        "judged_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


def aggregate_ai_scores(ai_scores_map: dict) -> dict | None:
    """将多个裁判模型的评分字典聚合为统一的评审团摘要（均分、四维均分、共识标签、分歧度）。"""
    items = [v for v in (ai_scores_map or {}).values() if isinstance(v, dict) and v.get("rating")]
    if not items:
        return None

    if len(items) == 1:
        one = dict(items[0])
        one["judge_count"] = 1
        one["judges"] = [one.get("judge_model") or "AI"]
        one["spread"] = 0
        one["rating_rounded"] = int(round(float(one["rating"])))
        return one

    ratings = [float(x["rating"]) for x in items]
    avg_rating = round(sum(ratings) / len(ratings), 2)
    spread = round(max(ratings) - min(ratings), 2)

    dim_keys = ("completeness", "functionality", "aesthetics", "code_quality")
    dims_avg = {}
    for dk in dim_keys:
        vals = [float((x.get("dimensions") or {}).get(dk)) for x in items if (x.get("dimensions") or {}).get(dk) is not None]
        if vals:
            dims_avg[dk] = round(sum(vals) / len(vals), 2)

    # 按频次聚合共识标签
    tag_freq: dict[str, int] = {}
    for x in items:
        for t in x.get("tags") or []:
            tag_freq[t] = tag_freq.get(t, 0) + 1
    top_tags = [k for k, _ in sorted(tag_freq.items(), key=lambda kv: (-kv[1], kv[0]))[:4]]

    highlights = []
    issues = []
    seen_h = set()
    seen_i = set()
    for x in items:
        jm = x.get("judge_model") or "AI"
        for h in (x.get("highlights") or [])[:2]:
            if h not in seen_h:
                seen_h.add(h)
                highlights.append(f"[{jm}] {h}")
        for iss in (x.get("issues") or [])[:2]:
            if iss not in seen_i:
                seen_i.add(iss)
                issues.append(f"[{jm}] {iss}")

    judges = [x.get("judge_model") or "AI" for x in items]
    combined_comment = " | ".join(
        f"[{x.get('judge_model') or 'AI'} ★{x.get('rating')}] {x.get('comment') or ''}"
        for x in items
    )
    latest_time = max((x.get("judged_at") or "" for x in items), default="")

    return {
        "rating": avg_rating,
        "rating_rounded": int(round(avg_rating)),
        "judge_count": len(items),
        "judges": judges,
        "spread": spread,
        "dimensions": dims_avg,
        "tags": top_tags,
        "comment": combined_comment[:900],
        "highlights": highlights[:6],
        "issues": issues[:6],
        "judge_model": f"{len(items)}位裁判均分",
        "judge_mode": "multi",
        "judged_at": latest_time,
    }


def main():
    import server as srv

    parser = argparse.ArgumentParser(description="大模型作品 AI 自动打分工具（支持多裁判评审团、本机 CLI 与云端 API 混搭）")
    parser.add_argument("--list-judges", action="store_true", help="列出全部可用的本机 CLI 与云端 API 裁判")
    parser.add_argument("--cli", default="", help="指定 1 个或多个本机 CLI 裁判，逗号分隔（如 agy-gemini-4-neon,agent-grok-4.7-xhigh）")
    parser.add_argument("--api", default="", help="指定 1 个或多个云端 API 裁判，逗号分隔（如 DeepSeek-V3,Claude-Sonnet）")
    parser.add_argument("--prompts", default="all", help="要评测的题号，如 01,05 或 01-10 或 all")
    parser.add_argument("--models", default="", help="只评测指定待测模型，逗号分隔（默认全部已有结果的模型）")
    parser.add_argument("--skip-self", action="store_true", help="避嫌模式：跳过裁判给自己生成的作品打分")
    parser.add_argument("--overwrite", action="store_true", help="覆盖已有同裁判的 AI 打分（默认自动跳过已评项）")
    parser.add_argument("--concurrency", "--per-judge-concurrency", dest="concurrency", type=int, default=0, help="单个裁判内部并发数（CLI 默认 1，API 默认 2；不同裁判默认并发）")
    parser.add_argument("--sequential-judges", action="store_true", help="关闭不同裁判并发，改为逐个裁判串行评审")
    args = parser.parse_args()

    cli_presets = rb.discover_cli_presets(PRESETS_DIR)
    api_cfg = rb.load_models_config()
    api_models = [m for m in api_cfg.get("models") or [] if (m.get("provider") or "openai").lower() != "cli"]

    if args.list_judges:
        print("【本机 CLI 裁判（免 API Key）】")
        for pr in cli_presets:
            print(f"  - {pr['name']:42s} | {'PATH就绪' if pr['available'] else '未在PATH'} | {pr['source']}")
        print("\n【云端 API 裁判（来自 config/models.json）】")
        if not api_models:
            print("  (尚未配置 config/models.json)")
        for m in api_models:
            has_k = bool(rb.resolve_api_key(m))
            print(f"  - {m.get('name',''):30s} | {m.get('model','')} | {'Key就绪' if has_k else '未设Key'}")
        return

    judges: list[tuple[str, dict]] = []
    if args.cli.strip():
        for name in [x.strip() for x in args.cli.split(",") if x.strip()]:
            matches = [pr for pr in cli_presets if pr["name"].lower() == name.lower()]
            if not matches:
                print(f"[错误] 未找到本机 CLI 裁判: {name}")
                sys.exit(1)
            judges.append(("cli", matches[0]))
    if args.api.strip():
        for name in [x.strip() for x in args.api.split(",") if x.strip()]:
            matches = [m for m in api_models if (m.get("name") or "").lower() == name.lower()]
            if not matches:
                print(f"[错误] 未在 config/models.json 中找到云端 API 裁判: {name}")
                sys.exit(1)
            judges.append(("api", matches[0]))

    if not judges:
        print("[错误] 请通过 --cli 和/或 --api 指定至少 1 个裁判模型（支持逗号分隔多个）。可用 --list-judges 查看列表。")
        sys.exit(1)

    prompts = rb.load_prompt_files(PROMPTS_DIR)
    _, readme_meta = srv.parse_readme_metadata()
    for p in prompts:
        p.update(readme_meta.get(p["id"]) or {})
    prompt_map = {p["id"]: p for p in prompts}

    _, results_by_prompt = srv.scan_results(prompts)
    scores = srv.load_scores()

    target_pids = set(rb.parse_prompt_filter(args.prompts, [p["id"] for p in prompts]))
    wanted_models = {m.strip().lower() for m in args.models.split(",") if m.strip()} if args.models.strip() else None

    grouped_jobs: dict[str, list] = {}
    total_jobs = 0
    skipped = 0
    for pid in sorted(target_pids, key=int):
        res_map = results_by_prompt.get(pid) or {}
        for m_name, item in res_map.items():
            if wanted_models and m_name.lower() not in wanted_models:
                continue
            rec = (scores.get(pid) or {}).get(m_name) or {}
            existing_map = srv.get_ai_scores_map(rec)
            for j_mode, j_cfg in judges:
                if args.skip_self and j_cfg["name"].lower() == m_name.lower():
                    skipped += 1
                    continue
                if j_cfg["name"] in existing_map and not args.overwrite:
                    skipped += 1
                    continue
                grouped_jobs.setdefault(j_cfg["name"], []).append((pid, m_name, item, j_mode, j_cfg))
                total_jobs += 1

    has_cli = any(jm == "cli" for jm, _ in judges)
    per_conc = args.concurrency if args.concurrency > 0 else (1 if has_cli else 2)
    par_judges = not args.sequential_judges
    judge_names = ", ".join(f"{jc['name']}({jm})" for jm, jc in judges)
    print(
        f"[AI 多裁判打分] 评审团({len(judges)}位, {'并行' if par_judges else '串行'}, 单裁判并发 {per_conc}): "
        f"{judge_names} | 待评 {total_jobs} 项 | 跳过 {skipped} 项"
    )
    if not total_jobs:
        print("没有需要打分的项（重评请加 --overwrite）。")
        return

    counters = {"done": 0, "ok": 0, "fail": 0}
    print_lock = threading.Lock()
    t0 = time.perf_counter()

    def _work(_lane, job):
        pid, m_name, item, j_mode, j_cfg = job
        art_path, proj_dir = srv.resolve_result_disk_path(item)
        ai_res = evaluate_artifact(prompt_map[pid], m_name, art_path, proj_dir, j_mode, j_cfg)
        updated_rec = srv.save_ai_score(pid, m_name, ai_res)
        return ai_res, updated_rec

    def _on_done(_lane, job, res, exc):
        pid, m_name, _, _, j_cfg = job
        with print_lock:
            counters["done"] += 1
            if exc is None:
                ai_res, updated_rec = res
                counters["ok"] += 1
                agg = updated_rec.get("ai_score") or ai_res
                agg_info = f" [团均 {agg['rating']}/{agg.get('judge_count',1)}评]" if agg.get("judge_count", 1) > 1 else ""
                print(
                    f"[{counters['done']}/{total_jobs}] ★{ai_res['rating']} (裁判:{j_cfg['name']}){agg_info} | #{pid} {m_name} "
                    f"({ai_res['judge_elapsed']}s) -> {ai_res['comment'][:60]}",
                    flush=True,
                )
            else:
                counters["fail"] += 1
                print(f"[{counters['done']}/{total_jobs}] FAIL | 裁判:{j_cfg['name']} | #{pid} {m_name} -> {exc}", flush=True)

    rb.execute_by_model_lanes(
        grouped_jobs,
        _work,
        on_done=_on_done,
        parallel_models=par_judges,
        per_model_concurrency=per_conc,
    )

    print(f"\nAI 多裁判打分完成！成功 {counters['ok']}，失败 {counters['fail']}，总耗时 {round(time.perf_counter() - t0, 1)}s。")


if __name__ == "__main__":
    main()
