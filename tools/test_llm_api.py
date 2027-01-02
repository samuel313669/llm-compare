#!/usr/bin/env python3
"""
独立运行的 LLM API 测试工具（纯 Python 3 标准库，零外部依赖）

支持接口类型:
  - openai     OpenAI 及兼容接口（DeepSeek / Qwen / Ollama / vLLM / OneAPI / 中转站等）
  - anthropic  Anthropic Messages 接口
  - gemini     Google Gemini 原生 generateContent 接口

常用示例:
  # 1. OpenAI 兼容接口（非流式）
  python tools/test_llm_api.py --base-url https://api.openai.com/v1 --api-key sk-xxx --model gpt-4o

  # 2. 流式输出测试（统计 TTFT 首字延迟与吞吐）
  python tools/test_llm_api.py --provider openai --base-url https://api.deepseek.com/v1 --api-key sk-xxx --model deepseek-chat --stream

  # 3. 本地 Ollama（无需 API Key）
  python tools/test_llm_api.py --base-url http://localhost:11434/v1 --model qwen2.5-coder:7b

  # 4. Anthropic Messages 接口
  python tools/test_llm_api.py --provider anthropic --api-key sk-ant-xxx --model claude-sonnet-4-20250514 --stream

  # 5. Google Gemini 原生接口
  python tools/test_llm_api.py --provider gemini --api-key AIza-xxx --model gemini-2.5-flash --stream

  # 6. 查询可用模型列表
  python tools/test_llm_api.py --provider openai --base-url https://api.openai.com/v1 --api-key sk-xxx --list-models

  # 7. 使用环境变量 + JSON 机器可读输出
  LLM_API_KEY=sk-xxx LLM_MODEL=gpt-4o python tools/test_llm_api.py --json
"""

import argparse
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

DEFAULT_PROMPT = "请用一句话自我介绍，并回答 1+1 等于几。"
DEFAULT_ANTHROPIC_VERSION = "2023-06-01"

DEFAULT_BASE_URLS = {
    "openai": "https://api.openai.com/v1",
    "anthropic": "https://api.anthropic.com",
    "gemini": "https://generativelanguage.googleapis.com/v1beta",
}

PROVIDER_BASE_URL_ENVS = {
    "openai": "OPENAI_BASE_URL",
    "anthropic": "ANTHROPIC_BASE_URL",
    "gemini": "GEMINI_BASE_URL",
}

PROVIDER_API_KEY_ENVS = {
    "openai": "OPENAI_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
    "gemini": "GEMINI_API_KEY",
}


def configure_stdio() -> None:
    """在 Windows 控制台等环境中安全切换 stdout/stderr 为 UTF-8。"""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def is_local_url(url: str) -> bool:
    """判断 URL 是否指向本机地址（允许空 API Key）。"""
    parsed = urllib.parse.urlparse(url)
    host = (parsed.hostname or "").lower()
    return host in ("localhost", "127.0.0.1", "::1")


def parse_headers(header_items: list[str] | None) -> dict[str, str]:
    """解析可重复的 Key: Value 自定义请求头。"""
    headers: dict[str, str] = {}
    for raw in header_items or []:
        if ":" not in raw:
            raise ValueError(f"无效的 --header 格式（需要 'Key: Value'）: {raw!r}")
        key, value = raw.split(":", 1)
        key = key.strip()
        value = value.strip()
        if not key:
            raise ValueError(f"无效的 --header 名称: {raw!r}")
        headers[key] = value
    return headers


def parse_extra_body(raw: str | None) -> dict:
    """解析 --extra-body JSON 对象字符串。"""
    if not raw:
        return {}
    obj = json.loads(raw)
    if not isinstance(obj, dict):
        raise ValueError("--extra-body 必须是 JSON 对象（例如 '{\"top_p\": 0.9}'）")
    return obj


def build_ssl_context(insecure: bool) -> ssl.SSLContext:
    """构建 TLS 上下文。"""
    if insecure:
        return ssl._create_unverified_context()
    return ssl.create_default_context()


def safe_read_http_error(exc: urllib.error.HTTPError) -> str:
    """安全读取 HTTPError 响应体。"""
    try:
        return exc.read().decode("utf-8", errors="replace")
    except Exception:
        return ""


def normalize_openai_chat_url(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    return f"{base}/chat/completions"


def normalize_openai_models_url(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/chat/completions"):
        base = base[: -len("/chat/completions")].rstrip("/")
    if base.endswith("/models"):
        return base
    return f"{base}/models"


def normalize_anthropic_messages_url(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/messages"):
        return base
    if base.endswith("/v1"):
        return f"{base}/messages"
    return f"{base}/v1/messages"


def normalize_anthropic_models_url(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/v1/messages"):
        base = base[: -len("/v1/messages")].rstrip("/")
    elif base.endswith("/messages"):
        base = base[: -len("/messages")].rstrip("/")
    if base.endswith("/models"):
        return base
    if base.endswith("/v1"):
        return f"{base}/models"
    return f"{base}/v1/models"


def normalize_gemini_prefix(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/v1beta") or base.endswith("/v1"):
        return base
    return f"{base}/v1beta"


def normalize_gemini_chat_url(base_url: str, model: str, stream: bool) -> str:
    raw = base_url.rstrip("/")
    if raw.endswith(":generateContent") or raw.endswith(":streamGenerateContent"):
        if stream and raw.endswith(":streamGenerateContent") and "alt=sse" not in raw:
            return f"{raw}?alt=sse"
        return raw
    prefix = normalize_gemini_prefix(raw)
    encoded_model = urllib.parse.quote(model, safe="-_.")
    if stream:
        return f"{prefix}/models/{encoded_model}:streamGenerateContent?alt=sse"
    return f"{prefix}/models/{encoded_model}:generateContent"


def normalize_gemini_models_url(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/models"):
        return base
    if ":generateContent" in base or ":streamGenerateContent" in base:
        base = base.split("/models/", 1)[0].rstrip("/")
    prefix = normalize_gemini_prefix(base)
    return f"{prefix}/models"


def build_auth_headers(
    provider: str,
    api_key: str,
    anthropic_version: str,
    custom_headers: dict[str, str],
) -> dict[str, str]:
    headers: dict[str, str] = {"Content-Type": "application/json"}
    if provider == "anthropic":
        if api_key:
            headers["x-api-key"] = api_key
        headers["anthropic-version"] = anthropic_version
    elif provider == "gemini":
        if api_key:
            headers["x-goog-api-key"] = api_key
    else:
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
    headers.update(custom_headers)
    return headers


def build_chat_request(cfg: dict) -> tuple[str, dict[str, str], dict]:
    provider = cfg["provider"]
    base_url = cfg["base_url"]
    model = cfg["model"]
    prompt = cfg["prompt"]
    system_prompt = cfg["system"]
    max_tokens = cfg["max_tokens"]
    temperature = cfg["temperature"]
    stream = cfg["stream"]
    extra_body = cfg["extra_body"]

    headers = build_auth_headers(
        provider=provider,
        api_key=cfg["api_key"],
        anthropic_version=cfg["anthropic_version"],
        custom_headers=cfg["headers"],
    )

    if provider == "anthropic":
        url = normalize_anthropic_messages_url(base_url)
        payload: dict = {
            "model": model,
            "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": prompt}],
        }
        if system_prompt:
            payload["system"] = system_prompt
        if temperature is not None:
            payload["temperature"] = temperature
        if stream:
            payload["stream"] = True
        payload.update(extra_body)
        return url, headers, payload

    if provider == "gemini":
        url = normalize_gemini_chat_url(base_url, model, stream)
        gen_cfg: dict = {"maxOutputTokens": max_tokens}
        if temperature is not None:
            gen_cfg["temperature"] = temperature
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": gen_cfg,
        }
        if system_prompt:
            payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}
        if extra_body:
            if isinstance(extra_body.get("generationConfig"), dict):
                merged_gen = dict(gen_cfg)
                merged_gen.update(extra_body["generationConfig"])
                payload.update(extra_body)
                payload["generationConfig"] = merged_gen
            else:
                payload.update(extra_body)
        return url, headers, payload

    # OpenAI 及兼容接口
    url = normalize_openai_chat_url(base_url)
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})

    payload = {
        "model": model,
        "messages": messages,
    }
    if "max_tokens" not in extra_body and "max_completion_tokens" not in extra_body:
        payload["max_tokens"] = max_tokens
    if temperature is not None:
        payload["temperature"] = temperature
    if stream:
        payload["stream"] = True
        payload["stream_options"] = {"include_usage": True}
    payload.update(extra_body)
    return url, headers, payload


def merge_usage(dst: dict, src: dict | None) -> dict:
    if not isinstance(src, dict):
        return dst
    updated_parts = False
    for k in ("prompt_tokens", "completion_tokens"):
        val = src.get(k)
        if val is not None:
            dst[k] = val
            updated_parts = True
    explicit_total = src.get("total_tokens")
    if explicit_total is not None:
        dst["total_tokens"] = explicit_total
    elif updated_parts or dst.get("total_tokens") is None:
        pt = dst.get("prompt_tokens")
        ct = dst.get("completion_tokens")
        if pt is not None or ct is not None:
            dst["total_tokens"] = (pt or 0) + (ct or 0)
    return dst


def extract_non_stream(provider: str, data: dict) -> dict:
    content_parts: list[str] = []
    reasoning_parts: list[str] = []
    finish_reason = ""
    echoed_model = data.get("model") or ""
    usage: dict = {}

    if provider == "anthropic":
        for block in data.get("content") or []:
            if not isinstance(block, dict):
                continue
            btype = block.get("type")
            if btype == "text" and block.get("text"):
                content_parts.append(block["text"])
            elif btype == "thinking" and block.get("thinking"):
                reasoning_parts.append(block["thinking"])
        finish_reason = data.get("stop_reason") or ""
        u = data.get("usage") or {}
        if u:
            usage = merge_usage(
                usage,
                {
                    "prompt_tokens": u.get("input_tokens"),
                    "completion_tokens": u.get("output_tokens"),
                    "total_tokens": (
                        (u.get("input_tokens") or 0) + (u.get("output_tokens") or 0)
                        if u.get("input_tokens") is not None or u.get("output_tokens") is not None
                        else None
                    ),
                },
            )
    elif provider == "gemini":
        candidates = data.get("candidates") or []
        if candidates and isinstance(candidates[0], dict):
            cand = candidates[0]
            finish_reason = cand.get("finishReason") or ""
            parts = (cand.get("content") or {}).get("parts") or []
            for part in parts:
                if not isinstance(part, dict):
                    continue
                text = part.get("text")
                if not text:
                    continue
                if part.get("thought"):
                    reasoning_parts.append(text)
                else:
                    content_parts.append(text)
        echoed_model = data.get("modelVersion") or echoed_model
        u = data.get("usageMetadata") or {}
        if u:
            usage = merge_usage(
                usage,
                {
                    "prompt_tokens": u.get("promptTokenCount"),
                    "completion_tokens": u.get("candidatesTokenCount"),
                    "total_tokens": u.get("totalTokenCount"),
                },
            )
    else:
        choices = data.get("choices") or []
        if choices and isinstance(choices[0], dict):
            choice0 = choices[0]
            finish_reason = choice0.get("finish_reason") or ""
            msg = choice0.get("message") or {}
            msg_content = msg.get("content")
            if isinstance(msg_content, str):
                content_parts.append(msg_content)
            elif isinstance(msg_content, list):
                for item in msg_content:
                    if isinstance(item, dict) and item.get("text"):
                        content_parts.append(item["text"])
            reasoning_val = msg.get("reasoning_content")
            if reasoning_val is None:
                reasoning_val = msg.get("reasoning")
            if isinstance(reasoning_val, str) and reasoning_val:
                reasoning_parts.append(reasoning_val)
        usage = merge_usage(usage, data.get("usage"))

    return {
        "model": echoed_model,
        "content": "".join(content_parts),
        "reasoning": "".join(reasoning_parts),
        "finish_reason": finish_reason,
        "usage": usage,
    }


def extract_stream_event(provider: str, event: dict) -> tuple[str, str, str, dict, str]:
    """从单条 SSE JSON 事件提取 (text_delta, reasoning_delta, finish_reason, usage_patch, model)。"""
    text_delta = ""
    reasoning_delta = ""
    finish_reason = ""
    usage_patch: dict = {}
    echoed_model = event.get("model") or ""

    if provider == "anthropic":
        etype = event.get("type") or ""
        if etype == "message_start":
            msg = event.get("message") or {}
            echoed_model = msg.get("model") or echoed_model
            u = msg.get("usage") or {}
            if u.get("input_tokens") is not None:
                usage_patch["prompt_tokens"] = u.get("input_tokens")
        elif etype == "content_block_delta":
            delta = event.get("delta") or {}
            dtype = delta.get("type") or ""
            if dtype == "text_delta":
                text_delta = delta.get("text") or ""
            elif dtype == "thinking_delta":
                reasoning_delta = delta.get("thinking") or ""
        elif etype == "message_delta":
            delta = event.get("delta") or {}
            if delta.get("stop_reason"):
                finish_reason = delta["stop_reason"]
            u = event.get("usage") or {}
            if u.get("output_tokens") is not None:
                usage_patch["completion_tokens"] = u.get("output_tokens")
        elif etype == "error":
            err = event.get("error") or {}
            raise RuntimeError(f"流式响应错误: {json.dumps(err, ensure_ascii=False)}")
        return text_delta, reasoning_delta, finish_reason, usage_patch, echoed_model

    if provider == "gemini":
        echoed_model = event.get("modelVersion") or echoed_model
        candidates = event.get("candidates") or []
        if candidates and isinstance(candidates[0], dict):
            cand = candidates[0]
            if cand.get("finishReason"):
                finish_reason = cand["finishReason"]
            parts = (cand.get("content") or {}).get("parts") or []
            for part in parts:
                if not isinstance(part, dict):
                    continue
                t = part.get("text")
                if not t:
                    continue
                if part.get("thought"):
                    reasoning_delta += t
                else:
                    text_delta += t
        u = event.get("usageMetadata") or {}
        if u:
            usage_patch = {
                "prompt_tokens": u.get("promptTokenCount"),
                "completion_tokens": u.get("candidatesTokenCount"),
                "total_tokens": u.get("totalTokenCount"),
            }
        return text_delta, reasoning_delta, finish_reason, usage_patch, echoed_model

    # OpenAI 及兼容接口
    choices = event.get("choices") or []
    if choices and isinstance(choices[0], dict):
        choice0 = choices[0]
        if choice0.get("finish_reason"):
            finish_reason = choice0["finish_reason"]
        delta = choice0.get("delta") or {}
        if isinstance(delta.get("content"), str):
            text_delta = delta["content"]
        r_val = delta.get("reasoning_content")
        if r_val is None:
            r_val = delta.get("reasoning")
        if isinstance(r_val, str):
            reasoning_delta = r_val
    if isinstance(event.get("usage"), dict):
        usage_patch = event["usage"]
    return text_delta, reasoning_delta, finish_reason, usage_patch, echoed_model


def open_post_with_retries(
    provider: str,
    url: str,
    headers: dict[str, str],
    payload: dict,
    timeout: float,
    ctx: ssl.SSLContext,
    stream: bool,
) -> tuple[urllib.request.addinfourl, dict]:
    """发送 POST 请求，针对 OpenAI 常见 400 参数差异做有限自动回退重试。"""
    current_payload = dict(payload)
    retried_max_tokens = False
    retried_stream_options = False

    while True:
        body_bytes = json.dumps(current_payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(url, data=body_bytes, headers=headers, method="POST")
        try:
            resp = urllib.request.urlopen(req, timeout=timeout, context=ctx)
            return resp, current_payload
        except urllib.error.HTTPError as exc:
            err_body = safe_read_http_error(exc)
            if provider == "openai" and exc.code == 400:
                lower_err = err_body.lower()
                if (
                    not retried_max_tokens
                    and "max_tokens" in current_payload
                    and "max_completion_tokens" in lower_err
                    and "max_tokens" in lower_err
                ):
                    current_payload["max_completion_tokens"] = current_payload.pop("max_tokens")
                    retried_max_tokens = True
                    continue
                if (
                    not retried_stream_options
                    and stream
                    and "stream_options" in current_payload
                    and "stream_options" in lower_err
                ):
                    current_payload.pop("stream_options", None)
                    retried_stream_options = True
                    continue
            raise RuntimeError(f"HTTP {exc.code}: {err_body[:1000] or exc.reason}") from exc


def run_list_models(cfg: dict, ctx: ssl.SSLContext) -> dict:
    provider = cfg["provider"]
    base_url = cfg["base_url"]
    headers = build_auth_headers(
        provider=provider,
        api_key=cfg["api_key"],
        anthropic_version=cfg["anthropic_version"],
        custom_headers=cfg["headers"],
    )
    if provider == "anthropic":
        url = normalize_anthropic_models_url(base_url)
    elif provider == "gemini":
        url = normalize_gemini_models_url(base_url)
    else:
        url = normalize_openai_models_url(base_url)

    req = urllib.request.Request(url, headers=headers, method="GET")
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=cfg["timeout"], context=ctx) as resp:
            status = resp.getcode() or 200
            raw_text = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        err_body = safe_read_http_error(exc)
        raise RuntimeError(f"HTTP {exc.code}: {err_body[:1000] or exc.reason}") from exc
    elapsed = round(time.perf_counter() - t0, 3)

    data = json.loads(raw_text)
    model_ids: list[str] = []
    if provider == "gemini":
        for item in data.get("models") or []:
            if isinstance(item, dict) and item.get("name"):
                name = str(item["name"])
                model_ids.append(name.removeprefix("models/"))
    else:
        for item in data.get("data") or []:
            if isinstance(item, dict) and item.get("id"):
                model_ids.append(str(item["id"]))

    return {
        "ok": True,
        "action": "list_models",
        "provider": provider,
        "url": url,
        "status": status,
        "elapsed_s": elapsed,
        "count": len(model_ids),
        "models": model_ids,
        "raw": raw_text if cfg["raw"] else None,
    }


def run_chat_test(cfg: dict, ctx: ssl.SSLContext) -> dict:
    provider = cfg["provider"]
    stream = cfg["stream"]
    url, headers, payload = build_chat_request(cfg)

    t0 = time.perf_counter()
    resp, final_payload = open_post_with_retries(
        provider=provider,
        url=url,
        headers=headers,
        payload=payload,
        timeout=cfg["timeout"],
        ctx=ctx,
        stream=stream,
    )

    retried_notes: list[str] = []
    if "max_tokens" in payload and "max_completion_tokens" in final_payload:
        retried_notes.append("max_tokens -> max_completion_tokens")
    if "stream_options" in payload and "stream_options" not in final_payload:
        retried_notes.append("removed stream_options")

    with resp:
        status = resp.getcode() or 200
        if not stream:
            raw_text = resp.read().decode("utf-8", errors="replace")
            elapsed = round(time.perf_counter() - t0, 3)
            data = json.loads(raw_text)
            parsed = extract_non_stream(provider, data)
            usage = parsed["usage"]
            completion_tokens = usage.get("completion_tokens")
            total_chars = len(parsed["content"]) + len(parsed["reasoning"])
            result = {
                "ok": True,
                "action": "chat",
                "provider": provider,
                "url": url,
                "model": parsed["model"] or cfg["model"],
                "stream": False,
                "status": status,
                "elapsed_s": elapsed,
                "ttft_s": None,
                "finish_reason": parsed["finish_reason"],
                "usage": usage,
                "chars_per_sec": round(total_chars / elapsed, 2) if elapsed > 0 and total_chars > 0 else None,
                "tokens_per_sec": (
                    round(completion_tokens / elapsed, 2)
                    if elapsed > 0 and isinstance(completion_tokens, (int, float)) and completion_tokens > 0
                    else None
                ),
                "reasoning": parsed["reasoning"],
                "content": parsed["content"],
                "retries": retried_notes,
                "raw": raw_text if cfg["raw"] else None,
            }
            return result

        # SSE 流式读取
        content_parts: list[str] = []
        reasoning_parts: list[str] = []
        finish_reason = ""
        echoed_model = ""
        usage: dict = {}
        ttft_s: float | None = None
        show_live = not cfg["json"]
        in_reasoning = False
        printed_answer_header = False
        raw_sse_lines: list[str] = []
        parsed_events = 0

        try:
            while True:
                raw_line = resp.readline()
                if not raw_line:
                    break
                line = raw_line.decode("utf-8", errors="replace").rstrip("\r\n")
                if cfg["raw"]:
                    raw_sse_lines.append(line)
                if not line or line.startswith(":") or not line.startswith("data:"):
                    continue
                data_str = line[5:].strip()
                if not data_str or data_str == "[DONE]":
                    continue
                try:
                    event = json.loads(data_str)
                except json.JSONDecodeError as exc:
                    if cfg["raw"]:
                        snippet = "\n".join(raw_sse_lines[-20:])
                        raise RuntimeError(f"SSE JSON 解析失败: {exc}\n{snippet}") from exc
                    raise RuntimeError(f"SSE JSON 解析失败: {exc}; 原始行: {data_str[:300]}") from exc
                if not isinstance(event, dict):
                    continue
                parsed_events += 1
                text_delta, reasoning_delta, fr, usage_patch, em = extract_stream_event(provider, event)
                if em:
                    echoed_model = em
                if fr:
                    finish_reason = fr
                if usage_patch:
                    usage = merge_usage(usage, usage_patch)

                if reasoning_delta:
                    if ttft_s is None:
                        ttft_s = round(time.perf_counter() - t0, 3)
                    reasoning_parts.append(reasoning_delta)
                    if show_live:
                        if not in_reasoning:
                            print("[思考]", end=" ", flush=True)
                            in_reasoning = True
                        print(reasoning_delta, end="", flush=True)

                if text_delta:
                    if ttft_s is None:
                        ttft_s = round(time.perf_counter() - t0, 3)
                    content_parts.append(text_delta)
                    if show_live:
                        if in_reasoning and not printed_answer_header:
                            print("\n\n[回复]", end=" ", flush=True)
                            printed_answer_header = True
                        elif not printed_answer_header:
                            print("[回复]", end=" ", flush=True)
                            printed_answer_header = True
                        print(text_delta, end="", flush=True)
        except Exception:
            if show_live and (in_reasoning or printed_answer_header):
                print(flush=True)
            raise

        if show_live and (in_reasoning or printed_answer_header):
            print("\n", flush=True)

        elapsed = round(time.perf_counter() - t0, 3)
        content = "".join(content_parts)
        reasoning = "".join(reasoning_parts)
        completion_tokens = usage.get("completion_tokens")
        total_chars = len(content) + len(reasoning)

        return {
            "ok": True,
            "action": "chat",
            "provider": provider,
            "url": url,
            "model": echoed_model or cfg["model"],
            "stream": True,
            "status": status,
            "elapsed_s": elapsed,
            "ttft_s": ttft_s,
            "events": parsed_events,
            "finish_reason": finish_reason,
            "usage": usage,
            "chars_per_sec": round(total_chars / elapsed, 2) if elapsed > 0 and total_chars > 0 else None,
            "tokens_per_sec": (
                round(completion_tokens / elapsed, 2)
                if elapsed > 0 and isinstance(completion_tokens, (int, float)) and completion_tokens > 0
                else None
            ),
            "reasoning": reasoning,
            "content": content,
            "retries": retried_notes,
            "raw": "\n".join(raw_sse_lines) if cfg["raw"] else None,
        }


def format_usage(usage: dict | None) -> str:
    if not usage:
        return "N/A"
    pt = usage.get("prompt_tokens")
    ct = usage.get("completion_tokens")
    tt = usage.get("total_tokens")
    return f"prompt={pt if pt is not None else '-'}, completion={ct if ct is not None else '-'}, total={tt if tt is not None else '-'}"


def print_human_result(res: dict) -> None:
    if res.get("action") == "list_models":
        print(f"接口类型 : {res['provider']}")
        print(f"请求地址 : {res['url']}")
        print(f"HTTP 状态: {res['status']}")
        print(f"耗时     : {res['elapsed_s']}s")
        print(f"模型数量 : {res['count']}")
        if res["models"]:
            print("模型列表 :")
            for mid in res["models"]:
                print(f"  - {mid}")
        if res.get("raw"):
            print("\n--- 原始响应 ---")
            print(res["raw"])
        return

    print(f"接口类型 : {res['provider']}")
    print(f"请求地址 : {res['url']}")
    print(f"模型名称 : {res['model']}")
    print(f"流式模式 : {'是' if res['stream'] else '否'}")
    print(f"HTTP 状态: {res['status']}")
    print(f"总耗时   : {res['elapsed_s']}s")
    if res.get("ttft_s") is not None:
        print(f"首字延迟 : {res['ttft_s']}s")
    if res.get("tokens_per_sec") is not None:
        print(f"输出速率 : {res['tokens_per_sec']} tokens/s")
    elif res.get("chars_per_sec") is not None:
        print(f"输出速率 : {res['chars_per_sec']} chars/s")
    if res.get("finish_reason"):
        print(f"结束原因 : {res['finish_reason']}")
    print(f"Token 用量: {format_usage(res.get('usage'))}")
    if res.get("retries"):
        print(f"参数回退 : {', '.join(res['retries'])}")

    if not res["stream"]:
        if res.get("reasoning"):
            print("\n[思考]")
            print(res["reasoning"])
        print("\n[回复]")
        print(res["content"])

    if res.get("raw"):
        print("\n--- 原始响应 ---")
        print(res["raw"])


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="独立运行的 LLM API 连通性与流式测试工具（零外部依赖）",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--provider",
        choices=("openai", "anthropic", "gemini"),
        default=None,
        help="接口协议类型（默认 openai，或读取环境变量 LLM_PROVIDER）",
    )
    parser.add_argument(
        "--base-url",
        default=None,
        help="API Base URL（或读取 LLM_BASE_URL / OPENAI_BASE_URL / ANTHROPIC_BASE_URL / GEMINI_BASE_URL）",
    )
    parser.add_argument(
        "--api-key",
        default=None,
        help="API Key（或读取 LLM_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY）",
    )
    parser.add_argument(
        "--model",
        default=None,
        help="模型 ID（或读取环境变量 LLM_MODEL）",
    )
    parser.add_argument(
        "--prompt",
        default=DEFAULT_PROMPT,
        help=f"测试提示词（默认: {DEFAULT_PROMPT}）",
    )
    parser.add_argument(
        "--system",
        default="",
        help="可选的 system prompt",
    )
    parser.add_argument(
        "--max-tokens",
        type=int,
        default=256,
        help="最大输出 token 数（默认: 256）",
    )
    parser.add_argument(
        "--temperature",
        type=float,
        default=None,
        help="采样温度（可选）",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=60.0,
        help="请求超时秒数（默认: 60）",
    )
    parser.add_argument(
        "--stream",
        action="store_true",
        help="启用 SSE 流式输出并测量首字延迟 (TTFT)",
    )
    parser.add_argument(
        "--list-models",
        action="store_true",
        help="仅查询可用模型列表（GET /models）",
    )
    parser.add_argument(
        "--header",
        action="append",
        default=[],
        metavar="KEY:VALUE",
        help="自定义 HTTP 请求头，可重复传入",
    )
    parser.add_argument(
        "--extra-body",
        default=None,
        help="合并到请求体的额外 JSON 对象字符串",
    )
    parser.add_argument(
        "--anthropic-version",
        default=DEFAULT_ANTHROPIC_VERSION,
        help=f"Anthropic-Version 请求头（默认: {DEFAULT_ANTHROPIC_VERSION}）",
    )
    parser.add_argument(
        "--insecure",
        action="store_true",
        help="禁用 TLS 证书校验（仅用于内网自签名证书调试）",
    )
    parser.add_argument(
        "--raw",
        action="store_true",
        help="附带输出原始 JSON / SSE 响应",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="输出单条结构化 JSON 结果到 stdout",
    )
    return parser


def resolve_config(args: argparse.Namespace) -> dict:
    provider = (args.provider or os.environ.get("LLM_PROVIDER") or "openai").strip().lower()
    if provider not in ("openai", "anthropic", "gemini"):
        raise ValueError(f"不支持的 provider: {provider!r}（可选: openai, anthropic, gemini）")

    base_url = (
        args.base_url
        or os.environ.get("LLM_BASE_URL")
        or os.environ.get(PROVIDER_BASE_URL_ENVS[provider])
        or DEFAULT_BASE_URLS[provider]
    ).strip()

    api_key = args.api_key
    if api_key is None:
        api_key = (
            os.environ.get("LLM_API_KEY")
            or os.environ.get(PROVIDER_API_KEY_ENVS[provider])
            or ""
        )
    api_key = api_key.strip()

    model = (args.model or os.environ.get("LLM_MODEL") or "").strip()

    if not api_key and not is_local_url(base_url):
        env_hint = PROVIDER_API_KEY_ENVS[provider]
        raise ValueError(f"缺少 API Key：请传入 --api-key 或设置环境变量 LLM_API_KEY / {env_hint}")

    if not args.list_models and not model:
        raise ValueError("缺少模型名称：请传入 --model 或设置环境变量 LLM_MODEL（或使用 --list-models）")

    if args.max_tokens <= 0:
        raise ValueError("--max-tokens 必须大于 0")
    if args.timeout <= 0:
        raise ValueError("--timeout 必须大于 0")

    return {
        "provider": provider,
        "base_url": base_url,
        "api_key": api_key,
        "model": model,
        "prompt": args.prompt,
        "system": args.system,
        "max_tokens": args.max_tokens,
        "temperature": args.temperature,
        "timeout": args.timeout,
        "stream": bool(args.stream),
        "list_models": bool(args.list_models),
        "headers": parse_headers(args.header),
        "extra_body": parse_extra_body(args.extra_body),
        "anthropic_version": args.anthropic_version,
        "insecure": bool(args.insecure),
        "raw": bool(args.raw),
        "json": bool(args.json),
    }


def main(argv: list[str] | None = None) -> int:
    configure_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    try:
        cfg = resolve_config(args)
    except Exception as exc:
        if args.json:
            print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        else:
            print(f"参数错误: {exc}", file=sys.stderr)
        return 2

    ctx = build_ssl_context(cfg["insecure"])

    try:
        if cfg["list_models"]:
            result = run_list_models(cfg, ctx)
        else:
            result = run_chat_test(cfg, ctx)
    except urllib.error.URLError as exc:
        err_msg = f"网络/连接错误: {exc.reason}"
        return _emit_error(cfg, err_msg)
    except TimeoutError:
        err_msg = f"请求超时（>{cfg['timeout']}s）"
        return _emit_error(cfg, err_msg)
    except json.JSONDecodeError as exc:
        err_msg = f"响应 JSON 解析失败: {exc}"
        return _emit_error(cfg, err_msg)
    except Exception as exc:
        return _emit_error(cfg, str(exc))

    if cfg["json"]:
        out = {k: v for k, v in result.items() if v is not None or k in ("ttft_s",)}
        print(json.dumps(out, ensure_ascii=False))
    else:
        print_human_result(result)
    return 0


def _emit_error(cfg: dict, err_msg: str) -> int:
    if cfg["json"]:
        print(
            json.dumps(
                {
                    "ok": False,
                    "provider": cfg["provider"],
                    "base_url": cfg["base_url"],
                    "model": cfg["model"],
                    "stream": cfg["stream"],
                    "error": err_msg,
                },
                ensure_ascii=False,
            )
        )
    else:
        print(f"测试失败: {err_msg}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
