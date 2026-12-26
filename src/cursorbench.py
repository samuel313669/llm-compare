#!/usr/bin/env python3
"""
CursorBench 4.1 评测数据抓取与规范化模块（纯 Python 3 标准库，零外部依赖）。

从 https://cursor.com/cn/evals 动态解析 Next.js JS chunk 与 RSC payload，
提取模型家族、23 个模型、106 组推理档位配置、版本更新日志，并计算帕累托前沿。

用法:
  python3 -B src/cursorbench.py
  python3 -B src/cursorbench.py --url https://cursor.com/cn/evals --output results/cursorbench.json
"""

import argparse
import html as html_lib
import json
import os
import re
import threading
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from paths import CURSORBENCH_PATH

DEFAULT_URL = "https://cursor.com/cn/evals"
USER_AGENT = "Mozilla/5.0"
FILE_LOCK = threading.Lock()

DEFAULT_EFFORT_ORDER = ["max", "xhigh", "high", "medium", "low", "minimal", "none"]
DEFAULT_EFFORT_LABELS = {
    "max": "Max",
    "xhigh": "Extra High",
    "high": "High",
    "medium": "Medium",
    "low": "Low",
    "minimal": "Minimal",
    "none": "None",
}


def _http_get_text(url: str, timeout: int = 20) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def _extract_balanced(src: str, start_idx: int, open_ch: str, close_ch: str) -> tuple[str, int]:
    """从 start_idx（必须是 open_ch）提取配对括号切片，正确跳过字符串字面量。"""
    if start_idx < 0 or start_idx >= len(src) or src[start_idx] != open_ch:
        raise ValueError(f"Expected {open_ch!r} at index {start_idx}")
    depth = 0
    in_str: str | None = None
    escaped = False
    for i in range(start_idx, len(src)):
        ch = src[i]
        if in_str is not None:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == in_str:
                in_str = None
            continue
        if ch in ('"', "'", "`"):
            in_str = ch
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return src[start_idx : i + 1], i + 1
    raise ValueError(f"Unbalanced {open_ch}{close_ch} starting at {start_idx}")


def _js_literal_to_python(js_src: str):
    """安全解析精简 JS 对象/数组字面量（支持无引号键、!0/!1、前导小数点数字、e("...") 调用）。"""
    n = len(js_src)
    pos = 0

    def skip_ws():
        nonlocal pos
        while pos < n and js_src[pos] in " \t\r\n":
            pos += 1

    def parse_string() -> str:
        nonlocal pos
        quote = js_src[pos]
        pos += 1
        out = []
        while pos < n:
            ch = js_src[pos]
            pos += 1
            if ch == "\\":
                if pos >= n:
                    break
                esc = js_src[pos]
                pos += 1
                if esc == "n":
                    out.append("\n")
                elif esc == "r":
                    out.append("\r")
                elif esc == "t":
                    out.append("\t")
                elif esc == "u":
                    hex_str = js_src[pos : pos + 4]
                    out.append(chr(int(hex_str, 16)))
                    pos += 4
                else:
                    out.append(esc)
            elif ch == quote:
                return "".join(out)
            else:
                out.append(ch)
        raise ValueError("Unterminated string literal")

    def parse_ident() -> str:
        nonlocal pos
        start = pos
        while pos < n and (js_src[pos].isalnum() or js_src[pos] in "_$-"):
            pos += 1
        return js_src[start:pos]

    def parse_number():
        nonlocal pos
        start = pos
        if pos < n and js_src[pos] == "-":
            pos += 1
        has_dot = False
        while pos < n and (js_src[pos].isdigit() or js_src[pos] == "."):
            if js_src[pos] == ".":
                has_dot = True
            pos += 1
        if pos < n and js_src[pos] in ("e", "E"):
            has_dot = True
            pos += 1
            if pos < n and js_src[pos] in ("+", "-"):
                pos += 1
            while pos < n and js_src[pos].isdigit():
                pos += 1
        raw = js_src[start:pos]
        if raw.startswith("."):
            raw = "0" + raw
        elif raw.startswith("-."):
            raw = "-0" + raw[1:]
        return float(raw) if has_dot else int(raw)

    def parse_value():
        nonlocal pos
        skip_ws()
        if pos >= n:
            raise ValueError("Unexpected end of JS literal")
        ch = js_src[pos]
        if ch == "{":
            pos += 1
            obj = {}
            while True:
                skip_ws()
                if pos < n and js_src[pos] == "}":
                    pos += 1
                    return obj
                if js_src[pos] in ('"', "'"):
                    key = parse_string()
                else:
                    key = parse_ident()
                skip_ws()
                if pos >= n or js_src[pos] != ":":
                    raise ValueError(f"Expected ':' after key {key!r} at {pos}")
                pos += 1
                obj[key] = parse_value()
                skip_ws()
                if pos < n and js_src[pos] == ",":
                    pos += 1
                elif pos < n and js_src[pos] == "}":
                    pos += 1
                    return obj
                else:
                    raise ValueError(f"Expected ',' or '}}' at {pos}, got {js_src[pos:pos+10]!r}")
        if ch == "[":
            pos += 1
            arr = []
            while True:
                skip_ws()
                if pos < n and js_src[pos] == "]":
                    pos += 1
                    return arr
                arr.append(parse_value())
                skip_ws()
                if pos < n and js_src[pos] == ",":
                    pos += 1
                elif pos < n and js_src[pos] == "]":
                    pos += 1
                    return arr
                else:
                    raise ValueError(f"Expected ',' or ']' at {pos}, got {js_src[pos:pos+10]!r}")
        if ch in ('"', "'"):
            return parse_string()
        if ch == "!":
            if js_src[pos : pos + 2] == "!0":
                pos += 2
                return True
            if js_src[pos : pos + 2] == "!1":
                pos += 2
                return False
            raise ValueError(f"Unsupported unary expression at {pos}: {js_src[pos:pos+10]!r}")
        if ch.isdigit() or ch == "." or ch == "-":
            return parse_number()
        ident = parse_ident()
        if ident == "true":
            return True
        if ident == "false":
            return False
        if ident == "null" or ident == "void":
            return None
        # Handle helper call like e("--cb-series-fable") -> None (CSS var token)
        skip_ws()
        if pos < n and js_src[pos] == "(":
            _, end_idx = _extract_balanced(js_src, pos, "(", ")")
            pos = end_idx
            return None
        raise ValueError(f"Unexpected identifier {ident!r} at {pos}")

    val = parse_value()
    skip_ws()
    if pos != n:
        raise ValueError(f"Trailing characters at {pos}: {js_src[pos:pos+30]!r}")
    return val


def _extract_palette(mod_src: str) -> dict:
    m = re.search(r"\blet\s+n\s*=\s*\{", mod_src)
    if not m:
        return {}
    obj_src, _ = _extract_balanced(mod_src, m.end() - 1, "{", "}")
    return _js_literal_to_python(obj_src)


def _extract_gpt_config(mod_src: str) -> dict:
    m = re.search(r"\blet\s+f\s*=\s*\{", mod_src)
    if not m:
        return {}
    obj_src, _ = _extract_balanced(mod_src, m.end() - 1, "{", "}")
    return _js_literal_to_python(obj_src)


def _extract_effort_labels(mod_src: str) -> dict:
    m = re.search(r"\blet\s+c\s*=\s*\{\s*max\s*:", mod_src)
    if not m:
        return dict(DEFAULT_EFFORT_LABELS)
    brace_idx = mod_src.find("{", m.start())
    obj_src, _ = _extract_balanced(mod_src, brace_idx, "{", "}")
    parsed = _js_literal_to_python(obj_src)
    return parsed if isinstance(parsed, dict) else dict(DEFAULT_EFFORT_LABELS)


def _extract_families_raw(mod_src: str, gpt_cfg: dict) -> list:
    """解析 u=[...] 数组，同时兼容 [...[gptChildren].filter(...).map(...)] 展开语法。"""
    m = re.search(r"\bu\s*=\s*\[", mod_src)
    if not m:
        raise ValueError("Could not locate family array u=[...] in dataset module")
    arr_src, _ = _extract_balanced(mod_src, m.end() - 1, "[", "]")

    # Replace inline spread-filter-map block for GPT-6* children with the plain inner array
    spread_match = re.search(r"\.\.\.\[\s*\{", arr_src)
    if spread_match:
        inner_start = arr_src.find("[", spread_match.start())
        inner_src, inner_end = _extract_balanced(arr_src, inner_start, "[", "]")
        tail_match = re.match(r"\.filter\([^)]*\)\.map\([^)]*\)\s*\)\s*", arr_src[inner_end:])
        # Robustly locate the end of .filter(...).map(...) chaining
        chain_pos = inner_end
        while chain_pos < len(arr_src) and arr_src[chain_pos : chain_pos + 1] == ".":
            paren_idx = arr_src.find("(", chain_pos)
            if paren_idx == -1:
                break
            _, chain_pos = _extract_balanced(arr_src, paren_idx, "(", ")")
        gpt_items = _js_literal_to_python(inner_src)
        filtered_gpt = []
        for item in gpt_items:
            cfg = gpt_cfg.get(item.get("key"), {})
            if cfg.get("enabled", True):
                item_copy = dict(item)
                item_copy["defaultVisible"] = cfg.get("defaultVisible", True)
                filtered_gpt.append(item_copy)
        replacement = json.dumps(filtered_gpt, ensure_ascii=False)[1:-1]
        arr_src = arr_src[: spread_match.start()] + replacement + arr_src[chain_pos:]

    return _js_literal_to_python(arr_src)


def _extract_rsc_stream(html: str) -> str:
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', html, re.S)
    decoded_parts = []
    for raw in chunks:
        try:
            decoded_parts.append(json.loads('"' + raw + '"'))
        except Exception:
            decoded_parts.append(raw)
    return "".join(decoded_parts)


def _extract_changelog(html: str) -> list[dict]:
    """从 Next.js RSC 流中动态解析 CursorBench Changelog 节点。"""
    rsc = _extract_rsc_stream(html)
    # Build ref lookup table for simple entries like "42":[...], "43":[...]
    ref_map: dict[str, object] = {}
    for line in rsc.splitlines():
        m = re.match(r"^([0-9a-zA-Z]+):(\[.*\])$", line.strip())
        if m:
            try:
                ref_map[m.group(1)] = json.loads(m.group(2))
            except Exception:
                pass

    def resolve(node):
        if isinstance(node, str) and node.startswith("$L"):
            ref_id = node[2:]
            if ref_id in ref_map:
                return resolve(ref_map[ref_id])
        if isinstance(node, list):
            return [resolve(x) for x in node]
        if isinstance(node, dict):
            return {k: resolve(v) for k, v in node.items()}
        return node

    def collect_text(node) -> str:
        if isinstance(node, str):
            return node
        if isinstance(node, list):
            if len(node) >= 4 and node[0] == "$":
                return collect_text(node[3])
            return "".join(collect_text(x) for x in node)
        if isinstance(node, dict):
            return collect_text(node.get("children", ""))
        return ""

    def parse_ul_items(ul_node) -> tuple[str | None, list[str]]:
        """解析 <ul> 里的标题与条目列表。"""
        title = None
        items: list[str] = []
        if not (isinstance(ul_node, list) and len(ul_node) >= 4 and isinstance(ul_node[3], dict)):
            return title, items
        children = ul_node[3].get("children", [])
        if not isinstance(children, list):
            children = [children]
        for li in children:
            if not (isinstance(li, list) and len(li) >= 4 and li[1] == "li"):
                continue
            li_children = li[3].get("children", "")
            if isinstance(li_children, list):
                # Nested heading + <ul> pattern (e.g. "CursorBench 4.1", ["$", "ul", ...])
                for part in li_children:
                    if isinstance(part, str) and part.strip():
                        title = part.strip()
                    elif isinstance(part, list) and len(part) >= 2 and part[1] == "ul":
                        _, sub_items = parse_ul_items(part)
                        items.extend(sub_items)
            elif isinstance(li_children, str) and li_children.strip():
                items.append(li_children.strip())
        return title, items

    # Locate the changelog array node directly via its aria-labelledby anchor
    entries: list[dict] = []
    marker = '"aria-labelledby":"cursorbench-changelog"'
    marker_idx = rsc.find(marker)
    if marker_idx != -1:
        # Walk backwards to opening '[' of the section tuple
        obj_start = rsc.rfind("{", 0, marker_idx)
        sec_obj_src, _ = _extract_balanced(rsc, obj_start, "{", "}")
        try:
            sec_props = resolve(json.loads(sec_obj_src))
            children = sec_props.get("children", [])
            # Second child is the div wrapping the array of section entries
            for child in children:
                if isinstance(child, list) and len(child) >= 4 and child[1] == "div":
                    sections = child[3].get("children", [])
                    for sec in sections:
                        if not (isinstance(sec, list) and len(sec) >= 4 and sec[1] == "section"):
                            continue
                        date = sec[2] if isinstance(sec[2], str) else ""
                        sec_children = sec[3].get("children", [])
                        display_date = date
                        category = "Tasks"
                        title = None
                        items: list[str] = []
                        if sec_children and isinstance(sec_children[0], list):
                            display_date = collect_text(sec_children[0]).strip() or date
                        blocks = sec_children[1] if len(sec_children) > 1 else []
                        if isinstance(blocks, list):
                            for blk in blocks:
                                if not (isinstance(blk, list) and len(blk) >= 4 and blk[1] == "div"):
                                    continue
                                if isinstance(blk[2], str) and blk[2].strip():
                                    category = blk[2].strip()
                                blk_children = blk[3].get("children", [])
                                for sub in blk_children:
                                    if isinstance(sub, list) and len(sub) >= 2 and sub[1] == "ul":
                                        t, it = parse_ul_items(sub)
                                        if t:
                                            title = t
                                        items.extend(it)
                        if date and items:
                            entries.append(
                                {
                                    "date": date,
                                    "displayDate": display_date,
                                    "category": category,
                                    "title": title,
                                    "items": items,
                                }
                            )
        except Exception:
            entries = []

    if entries:
        return entries

    # Fallback: parse visible <section aria-labelledby="cursorbench-changelog-..."> HTML if present
    for m in re.finditer(
        r'id="cursorbench-changelog-(\d{4}-\d{2}-\d{2})"[^>]*>.*?<time[^>]*>([^<]+)</time>',
        html,
        re.S,
    ):
        entries.append(
            {
                "date": m.group(1),
                "displayDate": html_lib.unescape(m.group(2)).strip(),
                "category": "Tasks",
                "title": None,
                "items": [],
            }
        )
    return entries


def compute_pareto(runs: list[dict], metric_key: str) -> list[str]:
    """计算得分最大化、metric_key 最小化的帕累托前沿配置 ID 列表。"""
    sorted_runs = sorted(runs, key=lambda r: (r[metric_key], -r["score"]))
    max_score = float("-inf")
    frontier: list[str] = []
    for r in sorted_runs:
        if r["score"] > max_score:
            frontier.append(r["id"])
            max_score = r["score"]
    return frontier


def fetch_cursorbench(url: str = DEFAULT_URL, timeout: int = 20) -> dict:
    """从 Cursor 官网抓取并规范化 CursorBench 数据。"""
    html = _http_get_text(url, timeout=timeout)
    chunk_paths = list(
        dict.fromkeys(
            re.findall(r"/marketing-static/_next/static/immutable/chunks/[a-zA-Z0-9_-]+\.js", html)
        )
    )
    if not chunk_paths:
        raise ValueError(f"No Next.js JS chunks discovered on {url}")

    parsed_url = urllib.parse.urlparse(url)
    origin = f"{parsed_url.scheme}://{parsed_url.netloc}"

    chunk_url = None
    chunk_text = None
    for cp in chunk_paths:
        candidate_url = origin + cp
        text = _http_get_text(candidate_url, timeout=timeout)
        if "gpt-6.3-astra" in text and "fable52" in text and "amazon-ergo" in text:
            chunk_url = candidate_url
            chunk_text = text
            break

    if not chunk_text or not chunk_url:
        raise ValueError("Could not locate CursorBench dataset JS chunk")

    mod_start = chunk_text.find("25883,208086,t=>{")
    if mod_start == -1:
        raise ValueError("Could not locate dataset module 25883,208086 in JS chunk")
    brace_start = chunk_text.find("{", mod_start)
    mod_src, _ = _extract_balanced(chunk_text, brace_start, "{", "}")

    palette = _extract_palette(mod_src)
    gpt_cfg = _extract_gpt_config(mod_src)
    effort_labels = _extract_effort_labels(mod_src)
    raw_families = _extract_families_raw(mod_src, gpt_cfg)

    families: list[dict] = []
    models: list[dict] = []
    runs: list[dict] = []

    for fam in raw_families:
        fam_key = fam["key"]
        fam_name = fam["name"]
        families.append({"key": fam_key, "name": fam_name})
        for m in fam.get("children", []):
            model_key = m["key"]
            role = m.get("role", "primary")
            color_family = m.get("colorFamily") or fam_key
            pal_entry = palette.get(color_family) or palette.get(fam_key) or {}
            role_color = pal_entry.get(role) or pal_entry.get("primary")
            color_rgb = (
                [int(v) for v in role_color]
                if isinstance(role_color, list) and len(role_color) == 3
                else None
            )
            tag = m.get("tag") or None
            default_visible = m.get("defaultVisible") is not False
            model_entry = {
                "key": model_key,
                "familyKey": fam_key,
                "familyName": fam_name,
                "version": m.get("version", ""),
                "label": m["label"],
                "role": role,
                "tag": tag,
                "defaultVisible": default_visible,
                "colorFamily": color_family,
                "colorRgb": color_rgb,
            }
            models.append(model_entry)

            for r in m.get("runs", []):
                effort = r.get("effort") or None
                run_id = f"{model_key}-{effort}" if effort else model_key
                runs.append(
                    {
                        "id": run_id,
                        "model": model_key,
                        "label": m["label"],
                        "familyKey": fam_key,
                        "familyName": fam_name,
                        "role": role,
                        "tag": tag,
                        "defaultVisible": default_visible,
                        "effort": effort,
                        "effortLabel": effort_labels.get(effort, effort) if effort else "Standard",
                        "isDefaultEffort": bool(r.get("isDefaultEffort")),
                        "score": r["score"],
                        "avgCost": r["avgCost"],
                        "outputTokens": int(r["outputTokens"]),
                        "avgSteps": r["avgSteps"],
                    }
                )

    runs.sort(key=lambda r: (-r["score"], r["avgCost"]))

    # Extract benchmark title from HTML
    bench_match = re.search(r'"children":"(CursorBench\s+[0-9.]+)"', _extract_rsc_stream(html))
    benchmark_name = bench_match.group(1) if bench_match else "CursorBench"

    changelog = _extract_changelog(html)
    latest_update = changelog[0]["displayDate"] if changelog else ""

    return {
        "meta": {
            "benchmark": benchmark_name,
            "sourceUrl": url,
            "chunkUrl": chunk_url,
            "extractedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "latestUpdate": latest_update,
            "effortOrder": list(DEFAULT_EFFORT_ORDER),
            "effortLabels": effort_labels,
        },
        "families": families,
        "models": models,
        "runs": runs,
        "changelog": changelog,
        "pareto": {
            "avgCost": compute_pareto(runs, "avgCost"),
            "outputTokens": compute_pareto(runs, "outputTokens"),
            "avgSteps": compute_pareto(runs, "avgSteps"),
        },
    }


def load_cursorbench(path: str = CURSORBENCH_PATH) -> dict | None:
    if not os.path.isfile(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_cursorbench(data: dict, path: str = CURSORBENCH_PATH) -> dict:
    parent = os.path.dirname(os.path.abspath(path))
    os.makedirs(parent, exist_ok=True)
    tmp_path = path + ".tmp"
    with FILE_LOCK:
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        os.replace(tmp_path, path)
    return data


def fetch_and_save_cursorbench(
    url: str = DEFAULT_URL, path: str = CURSORBENCH_PATH, timeout: int = 20
) -> dict:
    data = fetch_cursorbench(url=url, timeout=timeout)
    if not data.get("models") or not data.get("runs"):
        raise ValueError("Fetched CursorBench dataset is empty")
    return save_cursorbench(data, path=path)


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch and normalize CursorBench data from cursor.com")
    parser.add_argument("--url", default=DEFAULT_URL, help=f"Source URL (default: {DEFAULT_URL})")
    parser.add_argument("--output", default=CURSORBENCH_PATH, help=f"Output JSON path (default: {CURSORBENCH_PATH})")
    parser.add_argument("--quiet", action="store_true", help="Suppress summary output")
    args = parser.parse_args()

    data = fetch_and_save_cursorbench(url=args.url, path=args.output)
    if not args.quiet:
        print(f"Benchmark: {data['meta']['benchmark']} (updated: {data['meta']['latestUpdate']})")
        print(f"Families:  {len(data['families'])}")
        print(f"Models:    {len(data['models'])}")
        print(f"Runs:      {len(data['runs'])}")
        print(f"Changelog: {len(data['changelog'])}")
        print(
            "Pareto:    "
            f"cost={len(data['pareto']['avgCost'])}, "
            f"tokens={len(data['pareto']['outputTokens'])}, "
            f"steps={len(data['pareto']['avgSteps'])}"
        )
        print(f"Saved to:  {args.output}")


if __name__ == "__main__":
    main()
