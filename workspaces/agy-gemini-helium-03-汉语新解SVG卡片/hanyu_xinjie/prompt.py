"""System Prompt loader and structured output parser for 汉语新解."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from .models import (
    CardData,
    FEW_SHOT_EXPLANATION,
    FEW_SHOT_WORD,
    START_GREETING,
)

DEFAULT_PLAN_PATH = Path(__file__).resolve().parent.parent / "docs" / "plan.md"

PERSONA_STYLES = ("Oscar Wilde", "鲁迅", "罗永浩")
PERSONA_TRAITS = {
    "role": "新汉语老师",
    "identity": "你是年轻人,批判现实,思考深刻,语言风趣",
    "styles": PERSONA_STYLES,
    "strength": "一针见血",
    "expression": "隐喻",
    "critique": "讽刺幽默",
}

_KNOWN_MOTIFS = (
    "sword_painkiller",
    "spiral_treadmill",
    "horizontal_anchor",
    "funnel_gears",
    "lens_handle",
    "gilded_clock",
    "mask_heart",
    "empty_box",
    "floating_circle",
    "cracked_crystal",
    "loose_knot",
    "auto",
)

_JSON_BLOCK_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL | re.IGNORECASE)
_SVG_BLOCK_RE = re.compile(r"(<svg\b.*?</svg>)", re.DOTALL | re.IGNORECASE)


def load_plan_spec(plan_path: Path | None = None) -> str:
    """Read the raw Lisp-style specification from docs/plan.md."""
    path = plan_path or DEFAULT_PLAN_PATH
    if not path.is_file():
        raise FileNotFoundError(f"Specification file not found: {path}")
    return path.read_text(encoding="utf-8")


def build_system_prompt(plan_path: Path | None = None) -> str:
    """Build the complete System Prompt preserving docs/plan.md verbatim."""
    raw_spec = load_plan_spec(plan_path)
    motif_list = ", ".join(_KNOWN_MOTIFS)
    return (
        f"{raw_spec.strip()}\n\n"
        ";; --- 结构化接口约定（供本地 SVG 卡片渲染器调用）---\n"
        ";; 请严格保持以上「新汉语老师」风格与一针见血的隐喻批判，"
        "并仅输出一个 JSON 对象，字段如下：\n"
        ";; {\n"
        ';;   "word": "用户输入的汉语词汇",\n'
        ';;   "english": "对应英文译词",\n'
        ';;   "japanese": "对应日语译词",\n'
        ';;   "explanation": "一句精炼、辛辣、含隐喻的新解（参考委婉示例）",\n'
        ';;   "critical_core": "批判内核（简短意象描述，用于驱动线条图）",\n'
        ';;   "summary": "极简总结（6-18字，点破线条图）",\n'
        f';;   "motif": "可选线条图母题之一: {motif_list}"\n'
        ";; }\n"
    )


def build_user_prompt(word: str) -> str:
    """Build the user message invoking (汉语新解 用户输入)."""
    cleaned = word.strip()
    if not cleaned:
        raise ValueError("Input word must not be empty")
    return (
        f"请调用 (汉语新解 \"{cleaned}\")。\n"
        f"参考 few-shot: {FEW_SHOT_WORD} -> \"{FEW_SHOT_EXPLANATION}\"\n"
        "严格返回 JSON 对象，不要附加多余解释。"
    )


def start() -> str:
    """Execute (start) per docs/plan.md: set persona 新汉语老师 and return greeting."""
    return START_GREETING


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Extract a JSON object from raw LLM text or fenced code block."""
    text = raw_text.strip()
    if not text:
        raise ValueError("Empty response text cannot be parsed as CardData")

    # 1. Try fenced ```json ... ```
    fenced_match = _JSON_BLOCK_RE.search(text)
    if fenced_match:
        return json.loads(fenced_match.group(1))

    # 2. Try raw JSON directly
    if text.startswith("{") and text.endswith("}"):
        return json.loads(text)

    # 3. Try locating the outermost JSON object substring
    first_brace = text.find("{")
    last_brace = text.rfind("}")
    if first_brace != -1 and last_brace > first_brace:
        return json.loads(text[first_brace : last_brace + 1])

    raise ValueError("No JSON object found in model response")


def extract_svg_block(raw_text: str) -> str | None:
    """Extract an inline <svg>...</svg> block if a response returned raw SVG."""
    match = _SVG_BLOCK_RE.search(raw_text)
    return match.group(1).strip() if match else None


def parse_card_response(raw_text: str, *, fallback_word: str | None = None, source: str = "llm") -> CardData:
    """Parse an LLM response (JSON or fenced JSON) into a validated CardData object."""
    try:
        payload = _extract_json_object(raw_text)
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(f"Failed to parse 汉语新解 response as JSON: {exc}") from exc

    if not isinstance(payload, dict):
        raise ValueError("Parsed response must be a JSON object")

    def _pick(*keys: str, default: str = "") -> str:
        for key in keys:
            value = payload.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
        return default

    word = _pick("word", "用户输入", "term", default=(fallback_word or "").strip())
    english = _pick("english", "英文", "en", default=word)
    japanese = _pick("japanese", "日语", "ja", default=word)
    explanation = _pick("explanation", "解释", "definition")
    critical_core = _pick("critical_core", "批判内核", "core", default=explanation)
    summary = _pick("summary", "极简总结", "caption", default=critical_core[:16])
    motif = _pick("motif", "线条图母题", default="auto").lower()
    if motif not in _KNOWN_MOTIFS:
        motif = "auto"

    return CardData(
        word=word,
        english=english,
        japanese=japanese,
        explanation=explanation,
        critical_core=critical_core,
        summary=summary,
        motif=motif,
        source=source,
        style_notes=PERSONA_STYLES,
    )
