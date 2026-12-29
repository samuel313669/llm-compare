#!/usr/bin/env python3
"""
Artificial Analysis 智力与时间/成本/Token 效率数据抓取与规范化模块（纯 Python 3 标准库，零外部依赖）。

从 https://artificialanalysis.ai/?intelligence-efficiency=time-per-task 动态解析
Next.js RSC payload，提取 Intelligence Index v5.1.1（30 款旗舰模型、9 项子评测）、
单任务耗时、成本 5 项构成拆解、思考/回答输出 Tokens、6 大行业能力，并计算帕累托前沿。

用法:
  python3 -B src/artificialanalysis.py
  python3 -B src/artificialanalysis.py --output results/artificialanalysis.json
"""

import argparse
import json
import os
import re
import threading
import urllib.request
from datetime import datetime, timezone

from paths import ARTIFICIAL_ANALYSIS_PATH

DEFAULT_URL = "https://artificialanalysis.ai/?intelligence-efficiency=time-per-task"
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
FILE_LOCK = threading.Lock()

EVAL_KEYS = [
    "briefcaseElo",
    "automationbenchPartialScore",
    "terminalBench41",
    "frontiercode20",
    "omniscienceAccuracy",
    "omniscienceHallucinationRate",
    "gdpPdfAllPass",
    "hleDiamond",
    "frontierphysics",
    "terminalBenchScience",
    "deeprsiElo",
    "gdpval",
]

COST_KEYS = [
    "total",
    "input",
    "nonCacheInput",
    "cacheRead",
    "cacheWrite",
    "output",
    "reasoning",
    "answer",
]

TOKEN_KEYS = ["output", "reasoning", "answer"]

CAPABILITY_KEYS = [
    "financeAndAccounting",
    "strategyAndOps",
    "legal",
    "healthcareAndMedical",
    "engineering",
    "economics",
]

COUNTRY_LABELS = {
    "us": "United States",
    "cn": "China",
    "fr": "France",
    "kr": "South Korea",
    "ae": "UAE",
    "gb": "United Kingdom",
    "de": "Germany",
    "ca": "Canada",
    "jp": "Japan",
}


def _http_get_text(url: str, timeout: int = 25) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def _extract_rsc_stream(html: str) -> str:
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', html, re.S)
    decoded_parts = []
    for raw in chunks:
        try:
            decoded_parts.append(json.loads('"' + raw + '"'))
        except Exception:
            decoded_parts.append(raw)
    return "".join(decoded_parts)


def _find_initial_data_lists(obj, out: list):
    """递归收集 RSC JSON 对象中所有非空 list 类型的 initialData。"""
    if isinstance(obj, dict):
        if "initialData" in obj and isinstance(obj["initialData"], list) and obj["initialData"]:
            out.append(obj["initialData"])
        for v in obj.values():
            _find_initial_data_lists(v, out)
    elif isinstance(obj, list):
        for item in obj:
            _find_initial_data_lists(item, out)


def _round_or_none(val, ndigits: int = 4):
    if val is None or not isinstance(val, (int, float)):
        return None
    return round(float(val), ndigits)


def compute_pareto(models: list[dict], metric_key: str, maximize_x: bool = False) -> list[str]:
    """计算 intelligenceIndex 最大化、metric_key 最小化（或 maximize_x=True 时最大化）的帕累托前沿 id 列表。"""
    eligible = [
        m for m in models
        if m.get("intelligenceIndex") is not None
        and m.get(metric_key) is not None
        and m.get(metric_key) > 0
    ]
    if maximize_x:
        eligible.sort(key=lambda m: (-m[metric_key], -m["intelligenceIndex"]))
    else:
        eligible.sort(key=lambda m: (m[metric_key], -m["intelligenceIndex"]))

    max_y = float("-inf")
    frontier: list[str] = []
    for m in eligible:
        if m["intelligenceIndex"] > max_y:
            frontier.append(m["id"])
            max_y = m["intelligenceIndex"]
    if maximize_x:
        frontier.reverse()
    return frontier


def fetch_artificialanalysis(url: str = DEFAULT_URL, timeout: int = 25) -> dict:
    """从 Artificial Analysis 首页 RSC payload 提取并规范化数据。"""
    html = _http_get_text(url, timeout=timeout)
    rsc = _extract_rsc_stream(html)

    primary_models = None
    capabilities_by_id: dict[str, dict] = {}
    methodology_version = "v5.1.1"

    ver_match = re.search(r"Artificial Analysis Intelligence Index (v[0-9]+(?:\.[0-9]+)*)", rsc)
    if ver_match:
        methodology_version = ver_match.group(1)

    for line in rsc.splitlines():
        if "initialData" not in line:
            continue
        sep = line.find(":")
        if sep == -1:
            continue
        raw_json = line[sep + 1 :].strip()
        if not raw_json or raw_json[0] not in ("[", "{"):
            continue
        try:
            parsed = json.loads(raw_json)
        except Exception:
            continue

        found_lists: list[list] = []
        _find_initial_data_lists(parsed, found_lists)
        for lst in found_lists:
            sample = lst[0]
            if not isinstance(sample, dict):
                continue
            if (
                primary_models is None
                and "intelligenceIndex" in sample
                and "intelligenceIndexTimePerTask" in sample
                and "intelligenceIndexCostPerTask" in sample
            ):
                primary_models = lst
            elif "capabilities" in sample and isinstance(sample.get("capabilities"), dict):
                for item in lst:
                    mid = item.get("id")
                    caps = item.get("capabilities")
                    if mid and isinstance(caps, dict):
                        capabilities_by_id[mid] = {
                            k: _round_or_none(caps.get(k), 2) for k in CAPABILITY_KEYS
                        }

    if not primary_models:
        raise ValueError("Could not locate primary initialData with intelligenceIndexTimePerTask in RSC payload")

    normalized: list[dict] = []
    creators_map: dict[str, dict] = {}
    countries_set: set[str] = set()

    for m in primary_models:
        mid = m["id"]
        creator = m.get("creator") or {}
        c_slug = creator.get("slug") or "unknown"
        c_name = creator.get("name") or "Unknown"
        c_color = creator.get("color") or "#64748b"
        c_country = (creator.get("country") or "other").lower()
        if c_slug not in creators_map:
            creators_map[c_slug] = {
                "slug": c_slug,
                "name": c_name,
                "color": c_color,
                "country": c_country,
            }
        countries_set.add(c_country)

        effort = m.get("effort") or {}
        release = m.get("release") or {}

        intel = _round_or_none(m.get("intelligenceIndex"), 2)
        prog = _round_or_none(m.get("progressIndex"), 2)
        time_sec = _round_or_none(m.get("intelligenceIndexTimePerTask"), 2)
        time_min = round(time_sec / 60.0, 3) if time_sec is not None else None

        raw_cost = m.get("intelligenceIndexCostPerTask")
        cost_obj = None
        cost_total = None
        if isinstance(raw_cost, dict) and raw_cost.get("total") is not None:
            cost_obj = {k: _round_or_none(raw_cost.get(k), 5) for k in COST_KEYS}
            cost_total = round(float(raw_cost["total"]), 4)

        raw_tok = m.get("intelligenceIndexOutputTokensPerTask")
        tok_obj = None
        output_tokens = None
        if isinstance(raw_tok, dict) and raw_tok.get("output") is not None:
            tok_obj = {k: _round_or_none(raw_tok.get(k), 1) for k in TOKEN_KEYS}
            output_tokens = round(float(raw_tok["output"]), 1)

        eff_tps = (
            round(output_tokens / time_sec, 2)
            if output_tokens is not None and time_sec is not None and time_sec > 0
            else None
        )
        reasoning_share = (
            round(tok_obj["reasoning"] / output_tokens, 4)
            if tok_obj
            and tok_obj.get("reasoning") is not None
            and output_tokens is not None
            and output_tokens > 0
            else None
        )
        score_per_dollar = (
            round(intel / cost_total, 2)
            if intel is not None and cost_total is not None and cost_total > 0
            else None
        )
        score_per_minute = (
            round(intel / time_min, 2)
            if intel is not None and time_min is not None and time_min > 0
            else None
        )

        evals = {k: _round_or_none(m.get(k), 4) for k in EVAL_KEYS}
        caps = capabilities_by_id.get(mid) or {k: None for k in CAPABILITY_KEYS}

        normalized.append(
            {
                "id": mid,
                "slug": m.get("slug") or "",
                "name": m.get("name") or m.get("shortName") or "",
                "shortName": m.get("shortName") or m.get("name") or "",
                "suffix": m.get("suffix") or None,
                "releaseName": release.get("name") or "",
                "releaseDate": m.get("releaseDate") or None,
                "isReasoning": bool(m.get("isReasoning")),
                "effortSlug": effort.get("slug") or None,
                "effortLabel": effort.get("label") or None,
                "isOpenWeights": bool(m.get("isOpenWeights")),
                "openSourceCategorization": m.get("openSourceCategorization") or ("open" if m.get("isOpenWeights") else "proprietary"),
                "parameters": m.get("parameters"),
                "sizeClass": m.get("sizeClass") or None,
                "creatorName": c_name,
                "creatorSlug": c_slug,
                "creatorColor": c_color,
                "country": c_country,
                "modalities": {
                    "image": bool(m.get("inputModalityImage")),
                    "speech": bool(m.get("inputModalitySpeech")),
                    "video": bool(m.get("inputModalityVideo")),
                },
                "intelligenceIndex": intel,
                "progressIndex": prog,
                "timePerTaskSec": time_sec,
                "timePerTaskMin": time_min,
                "costPerTask": cost_obj,
                "costTotal": cost_total,
                "tokensPerTask": tok_obj,
                "outputTokens": output_tokens,
                "effectiveTokensPerSec": eff_tps,
                "reasoningTokenShare": reasoning_share,
                "scorePerDollar": score_per_dollar,
                "scorePerMinute": score_per_minute,
                "evaluations": evals,
                "capabilities": caps,
            }
        )

    normalized.sort(
        key=lambda x: (
            x["intelligenceIndex"] is None,
            -(x["intelligenceIndex"] if x["intelligenceIndex"] is not None else 0),
            x["costTotal"] if x["costTotal"] is not None else 1e9,
        )
    )
    rank = 1
    for m in normalized:
        if m["intelligenceIndex"] is not None:
            m["rank"] = rank
            rank += 1
        else:
            m["rank"] = None

    latest_date = max((m["releaseDate"] for m in normalized if m.get("releaseDate")), default="")
    countries = [
        {"code": code, "label": COUNTRY_LABELS.get(code, code.upper())}
        for code in sorted(countries_set)
    ]

    return {
        "meta": {
            "benchmark": f"Artificial Analysis Intelligence Index {methodology_version}",
            "version": methodology_version,
            "sourceUrl": url,
            "extractedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "latestReleaseDate": latest_date,
            "evaluationCount": 9,
        },
        "creators": sorted(creators_map.values(), key=lambda c: c["name"].lower()),
        "countries": countries,
        "models": normalized,
        "pareto": {
            "timePerTaskMin": compute_pareto(normalized, "timePerTaskMin", maximize_x=False),
            "costTotal": compute_pareto(normalized, "costTotal", maximize_x=False),
            "outputTokens": compute_pareto(normalized, "outputTokens", maximize_x=False),
            "effectiveTokensPerSec": compute_pareto(normalized, "effectiveTokensPerSec", maximize_x=True),
        },
    }


def load_artificialanalysis(path: str = ARTIFICIAL_ANALYSIS_PATH) -> dict | None:
    if not os.path.isfile(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_artificialanalysis(data: dict, path: str = ARTIFICIAL_ANALYSIS_PATH) -> dict:
    parent = os.path.dirname(os.path.abspath(path))
    os.makedirs(parent, exist_ok=True)
    tmp_path = path + ".tmp"
    with FILE_LOCK:
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")
        os.replace(tmp_path, path)
    return data


def fetch_and_save_artificialanalysis(
    url: str = DEFAULT_URL, path: str = ARTIFICIAL_ANALYSIS_PATH, timeout: int = 25
) -> dict:
    data = fetch_artificialanalysis(url=url, timeout=timeout)
    if not data.get("models"):
        raise ValueError("Fetched Artificial Analysis dataset is empty")
    return save_artificialanalysis(data, path=path)


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch and normalize Artificial Analysis intelligence efficiency data")
    parser.add_argument("--url", default=DEFAULT_URL, help=f"Source URL (default: {DEFAULT_URL})")
    parser.add_argument("--output", default=ARTIFICIAL_ANALYSIS_PATH, help=f"Output JSON path (default: {ARTIFICIAL_ANALYSIS_PATH})")
    parser.add_argument("--quiet", action="store_true", help="Suppress summary output")
    args = parser.parse_args()

    data = fetch_and_save_artificialanalysis(url=args.url, path=args.output)
    if not args.quiet:
        ms = data["models"]
        scored = sum(1 for m in ms if m["intelligenceIndex"] is not None)
        with_tc = sum(1 for m in ms if m["timePerTaskMin"] is not None and m["costTotal"] is not None)
        with_caps = sum(1 for m in ms if any(v is not None for v in m["capabilities"].values()))
        print(f"Benchmark: {data['meta']['benchmark']} (latest release: {data['meta']['latestReleaseDate']})")
        print(f"Creators:  {len(data['creators'])}, Countries: {len(data['countries'])}")
        print(f"Models:    total={len(ms)}, scored={scored}, with_time_cost={with_tc}, with_caps={with_caps}")
        print(
            "Pareto:    "
            f"time={len(data['pareto']['timePerTaskMin'])}, "
            f"cost={len(data['pareto']['costTotal'])}, "
            f"tokens={len(data['pareto']['outputTokens'])}, "
            f"speed={len(data['pareto']['effectiveTokensPerSec'])}"
        )
        print(f"Saved to:  {args.output}")


if __name__ == "__main__":
    main()
