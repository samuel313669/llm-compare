"""Interpreter implementing (汉语新解 用户输入) with builtin lexicon and optional LLM backend."""

from __future__ import annotations

from dataclasses import dataclass
import json
import os
from typing import Callable, Literal
import urllib.error
import urllib.request

from .models import (
    CardConfig,
    CardData,
    FEW_SHOT_EXPLANATION,
    FEW_SHOT_WORD,
)
from .prompt import (
    PERSONA_STYLES,
    build_system_prompt,
    build_user_prompt,
    parse_card_response,
    start,
)
from .svg_card import render_svg_card

InterpretMode = Literal["auto", "builtin", "llm"]
ProviderName = Literal["openai", "anthropic"]
TransportFn = Callable[[str, dict[str, str], dict[str, object], float], dict[str, object]]


class MissingAPIKeyError(RuntimeError):
    """Raised in explicit ``mode='llm'`` when no API credentials are configured."""


# Curated offline lexicon anchored by the exact few-shot from docs/plan.md.
BUILTIN_LEXICON: dict[str, CardData] = {
    FEW_SHOT_WORD: CardData(
        word=FEW_SHOT_WORD,
        english="Euphemism",
        japanese="婉曲（えんきょく）",
        explanation=FEW_SHOT_EXPLANATION,
        critical_core="在刺向他人的剑刃上撒上止痛药",
        summary="止痛药盖不住剑锋",
        motif="sword_painkiller",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "内卷": CardData(
        word="内卷",
        english="Involution",
        japanese="内巻き（うちまき）",
        explanation="大家都在剧院里站了起来，谁都没看得更远，只是谁也不敢先坐下。",
        critical_core="在原地螺旋奔跑的剧场竞争",
        summary="越用力站起，视野越矮",
        motif="spiral_treadmill",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "躺平": CardData(
        word="躺平",
        english="Lying Flat",
        japanese="寝そべり族",
        explanation="既然牌桌的规则只允许输家鼓掌，那我干脆把椅子折成床。",
        critical_core="以水平静止抵抗倾斜的赛场",
        summary="卸下筹码，只留地平线",
        motif="horizontal_anchor",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "赋能": CardData(
        word="赋能",
        english="Empowerment",
        japanese="エンパワーメント",
        explanation="给你套上一副更沉的缰绳，并在皮鞭手柄上刻下“助你飞翔”。",
        critical_core="披着喇叭与齿轮外衣的加码驱动",
        summary="声量放大，责任下放",
        motif="funnel_gears",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "抓手": CardData(
        word="抓手",
        english="Leverage Point",
        japanese="取っ手（とって）",
        explanation="在空无一物的屋子里，先给焦虑装上一个听起来能拧动的把手。",
        critical_core="用放大镜虚构一个可抓握的着力点",
        summary="悬空的把手，真实的焦虑",
        motif="lens_handle",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "福报": CardData(
        word="福报",
        english="Blessed Overtime",
        japanese="果報（かほう）",
        explanation="把透支来的夜晚贴上功德簿封条，好让你笑着替明天的账单签名。",
        critical_core="给加班时钟系上金色蝴蝶结",
        summary="丝带绑住的，是你的时间",
        motif="gilded_clock",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "情绪价值": CardData(
        word="情绪价值",
        english="Emotional Value",
        japanese="感情的価値",
        explanation="明码标价的温柔，要求你在心里下雨时，顺手把笑容擦得锃亮。",
        critical_core="悬在脆弱心脏前的标准微笑面具",
        summary="笑脸挂起，真心静音",
        motif="mask_heart",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "断舍离": CardData(
        word="断舍离",
        english="Decluttering",
        japanese="断捨離（だんしゃり）",
        explanation="一边把旧物装箱标榜轻盈，一边为下次清空腾出更大的购物车。",
        critical_core="空纸箱与循环飘出的消费碎片",
        summary="倒空旧箱，迎接新欲",
        motif="empty_box",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "佛系": CardData(
        word="佛系",
        english="Zen Indifference",
        japanese="仏系（ほとけけい）",
        explanation="把无能为力的叹气调成静音，然后庄严地称之为大彻大悟。",
        critical_core="悬浮在静水涟漪上的缺口圆环",
        summary="退后半步，叫它放下",
        motif="floating_circle",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "精致穷": CardData(
        word="精致穷",
        english="Curated Broke",
        japanese="見栄っ張り貧乏",
        explanation="用透支的下个月，给今天的朋友圈租赁一层防刮的镀金漆。",
        critical_core="架在账单折线上的易碎水晶",
        summary="体面闪光，底座摇晃",
        motif="cracked_crystal",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
    "松弛感": CardData(
        word="松弛感",
        english="Effortless Ease",
        japanese="抜け感（ぬけかん）",
        explanation="当你终于不再拼命绷着时，旁人便开始夸你优雅地放弃了比赛。",
        critical_core="松开的死结散成自由呼吸的波浪",
        summary="解开紧绷，才有余韵",
        motif="loose_knot",
        source="builtin",
        style_notes=PERSONA_STYLES,
    ),
}


@dataclass(frozen=True)
class LLMConfig:
    """Optional external LLM endpoint settings loaded from environment variables."""

    provider: ProviderName
    api_key: str
    api_base: str
    model: str
    timeout: float = 30.0

    @classmethod
    def from_env(cls) -> LLMConfig | None:
        """Load LLM configuration from env vars, returning None if no API key is set."""
        raw_provider = os.getenv("HANYU_PROVIDER", "").strip().lower()
        hanyu_key = os.getenv("HANYU_API_KEY", "").strip()
        openai_key = os.getenv("OPENAI_API_KEY", "").strip()
        anthropic_key = os.getenv("ANTHROPIC_API_KEY", "").strip()

        if raw_provider == "anthropic" or (not raw_provider and not hanyu_key and not openai_key and anthropic_key):
            api_key = hanyu_key or anthropic_key
            if not api_key:
                return None
            return cls(
                provider="anthropic",
                api_key=api_key,
                api_base=os.getenv("HANYU_API_BASE", "https://api.anthropic.com/v1").rstrip("/"),
                model=os.getenv("HANYU_MODEL", "claude-sonnet-4-20250514").strip(),
                timeout=float(os.getenv("HANYU_TIMEOUT", "30")),
            )

        api_key = hanyu_key or openai_key
        if not api_key:
            return None
        return cls(
            provider="openai",
            api_key=api_key,
            api_base=os.getenv("HANYU_API_BASE", "https://api.openai.com/v1").rstrip("/"),
            model=os.getenv("HANYU_MODEL", "gpt-4o-mini").strip(),
            timeout=float(os.getenv("HANYU_TIMEOUT", "30")),
        )


def list_builtin_words() -> list[str]:
    """Return all curated offline lexicon entries in spec order."""
    return list(BUILTIN_LEXICON.keys())


def _default_http_transport(
    url: str,
    headers: dict[str, str],
    payload: dict[str, object],
    timeout: float,
) -> dict[str, object]:
    """POST JSON using Python stdlib urllib.request."""
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"LLM HTTP {exc.code}: {detail[:300]}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"LLM request failed: {exc.reason}") from exc
    return json.loads(raw)


def _invoke_llm(
    word: str,
    llm_config: LLMConfig,
    *,
    transport: TransportFn | None = None,
) -> CardData:
    """Call an OpenAI- or Anthropic-compatible chat endpoint with docs/plan.md System Prompt."""
    send = transport or _default_http_transport
    system_prompt = build_system_prompt()
    user_prompt = build_user_prompt(word)

    if llm_config.provider == "anthropic":
        url = f"{llm_config.api_base}/messages"
        headers = {
            "Content-Type": "application/json",
            "x-api-key": llm_config.api_key,
            "anthropic-version": "2023-06-01",
        }
        payload: dict[str, object] = {
            "model": llm_config.model,
            "max_tokens": 512,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        response = send(url, headers, payload, llm_config.timeout)
        content_blocks = response.get("content")
        if not isinstance(content_blocks, list) or not content_blocks:
            raise ValueError("Anthropic response missing content blocks")
        text = "".join(
            block.get("text", "")
            for block in content_blocks
            if isinstance(block, dict) and block.get("type") == "text"
        )
    else:
        url = f"{llm_config.api_base}/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {llm_config.api_key}",
        }
        payload = {
            "model": llm_config.model,
            "temperature": 0.7,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        response = send(url, headers, payload, llm_config.timeout)
        choices = response.get("choices")
        if not isinstance(choices, list) or not choices:
            raise ValueError("OpenAI-compatible response missing choices")
        message = choices[0].get("message", {})
        text = message.get("content", "") if isinstance(message, dict) else ""

    return parse_card_response(text, fallback_word=word, source="llm")


def _build_template_card(word: str) -> CardData:
    """Create an honest offline placeholder card for words outside the builtin lexicon."""
    return CardData(
        word=word,
        english="Untranslated Term",
        japanese="未収録の語",
        explanation=f"给“{word}”缝上一件体面的新外衣，让原本直白的算计听起来像一门哲学。",
        critical_core=f"围绕「{word}」展开的修辞包装与现实落差",
        summary="离线模板 · 可接 LLM 定制",
        motif="auto",
        source="builtin-template",
        style_notes=PERSONA_STYLES,
    )


def explain(
    word: str,
    *,
    mode: InterpretMode = "auto",
    llm_config: LLMConfig | None = None,
    transport: TransportFn | None = None,
) -> CardData:
    """Run (汉语新解 用户输入) and return a validated CardData object."""
    cleaned = word.strip()
    if not cleaned:
        raise ValueError("用户输入不能为空")
    if mode not in ("auto", "builtin", "llm"):
        raise ValueError(f"Unsupported mode {mode!r}. Expected 'auto', 'builtin', or 'llm'.")

    resolved_llm = llm_config if llm_config is not None else LLMConfig.from_env()

    if mode == "llm":
        if resolved_llm is None:
            raise MissingAPIKeyError(
                "mode='llm' 需要配置 API 密钥：请设置 HANYU_API_KEY（或 OPENAI_API_KEY / ANTHROPIC_API_KEY），"
                "可选 HANYU_PROVIDER、HANYU_API_BASE、HANYU_MODEL。"
            )
        return _invoke_llm(cleaned, resolved_llm, transport=transport)

    if mode == "auto" and resolved_llm is not None:
        return _invoke_llm(cleaned, resolved_llm, transport=transport)

    if cleaned in BUILTIN_LEXICON:
        return BUILTIN_LEXICON[cleaned]

    return _build_template_card(cleaned)


def generate_card(
    word: str,
    *,
    config: CardConfig | None = None,
    mode: InterpretMode = "auto",
    llm_config: LLMConfig | None = None,
    transport: TransportFn | None = None,
) -> tuple[str, CardData, str]:
    """Execute the full docs/plan.md run sequence: start() -> 汉语新解 -> SVG-Card."""
    greeting = start()
    card = explain(word, mode=mode, llm_config=llm_config, transport=transport)
    svg = render_svg_card(card, config=config)
    return greeting, card, svg
