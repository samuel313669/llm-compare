"""Zero-dependency local web preview server and static HTML gallery exporter."""

from __future__ import annotations

from html import escape
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from .interpreter import (
    InterpretMode,
    MissingAPIKeyError,
    explain,
    generate_card,
    list_builtin_words,
)
from .models import (
    CARD_TITLE,
    CardConfig,
    PALETTES,
    START_GREETING,
    ThemeName,
)
from .prompt import build_system_prompt, start
from .svg_card import render_svg_card

_COMMON_CSS = """
:root {
  --bg: #f3efe6;
  --panel: #f7f4ee;
  --ink: #35383e;
  --muted: #696c72;
  --red: #c24632;
  --blue: #2e5d88;
  --yellow: #d8a642;
  --line: #cfc9bc;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: 'Huiwen-mincho', 'Source Han Serif SC', 'Noto Serif SC', 'Songti SC', Georgia, serif;
  background: var(--bg);
  color: var(--ink);
  line-height: 1.6;
}
.mondrian-bar {
  display: grid;
  grid-template-columns: 18fr 12fr 46fr 10fr 14fr;
  height: 10px;
  border-bottom: 2px solid var(--ink);
}
.mondrian-bar span:nth-child(1) { background: var(--red); border-right: 2px solid var(--ink); }
.mondrian-bar span:nth-child(2) { background: var(--bg); border-right: 2px solid var(--ink); }
.mondrian-bar span:nth-child(3) { background: var(--panel); border-right: 2px solid var(--ink); }
.mondrian-bar span:nth-child(4) { background: var(--yellow); border-right: 2px solid var(--ink); }
.mondrian-bar span:nth-child(5) { background: var(--blue); }
header {
  max-width: 1120px;
  margin: 0 auto;
  padding: 28px 24px 18px;
  border-bottom: 1px solid var(--line);
}
h1 {
  margin: 0 0 6px;
  font-family: 'LXGW WenKai', 'KaiTi', 'STKaiti', serif;
  font-size: 32px;
  letter-spacing: 6px;
  font-weight: 600;
}
.greeting {
  margin: 0;
  color: var(--muted);
  font-size: 16px;
}
main {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 28px;
}
.card-tile {
  background: var(--panel);
  border: 1px solid var(--line);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.card-tile img, .card-tile svg {
  width: 100%;
  height: auto;
  display: block;
  box-shadow: 0 10px 26px rgba(53, 56, 62, 0.08);
}
.card-meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 14px;
  color: var(--muted);
}
.card-meta strong { color: var(--ink); font-size: 16px; }
details {
  margin-top: 28px;
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
summary {
  cursor: pointer;
  color: var(--ink);
  font-weight: 600;
}
pre {
  white-space: pre-wrap;
  background: #ede8dc;
  border: 1px solid var(--line);
  padding: 16px;
  font-family: Consolas, 'Cascadia Mono', monospace;
  font-size: 13px;
  line-height: 1.5;
  overflow-x: auto;
}
.studio {
  display: grid;
  grid-template-columns: minmax(280px, 380px) minmax(300px, 440px);
  gap: 32px;
  align-items: start;
  justify-content: center;
}
.controls {
  background: var(--panel);
  border: 1px solid var(--line);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
label { display: flex; flex-direction: column; gap: 6px; font-size: 14px; color: var(--muted); }
input, select, button {
  font: inherit;
  padding: 9px 12px;
  border: 1px solid var(--ink);
  background: #fffdf8;
  color: var(--ink);
}
button {
  background: var(--ink);
  color: var(--panel);
  cursor: pointer;
  letter-spacing: 1px;
}
button.secondary {
  background: var(--panel);
  color: var(--ink);
}
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip {
  padding: 4px 10px;
  font-size: 13px;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--ink);
  cursor: pointer;
}
.preview-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
#svg-mount svg {
  max-width: 400px;
  width: 100%;
  height: auto;
  box-shadow: 0 12px 32px rgba(53, 56, 62, 0.14);
}
.status { font-size: 13px; color: var(--muted); min-height: 20px; }
.status.error { color: var(--red); }
.btn-row { display: flex; gap: 10px; flex-wrap: wrap; }
@media (max-width: 820px) {
  .studio { grid-template-columns: 1fr; }
}
""".strip()


def _safe_filename(word: str) -> str:
    """Turn a word into a filesystem-safe basename without losing Chinese characters."""
    invalid = '<>:"/\\|?*\x00'
    cleaned = "".join("_" if ch in invalid else ch for ch in word.strip())
    return cleaned or "card"


def export_gallery(
    output_dir: str | Path,
    *,
    theme: ThemeName = "mondrian",
    seed: int | None = None,
) -> list[Path]:
    """Generate SVG files for all builtin lexicon entries plus an HTML gallery index."""
    target = Path(output_dir)
    target.mkdir(parents=True, exist_ok=True)
    greeting = start()
    written: list[Path] = []
    tiles: list[str] = []

    for word in list_builtin_words():
        card = explain(word, mode="builtin")
        cfg = CardConfig(theme=theme, seed=seed)
        svg = render_svg_card(card, cfg)
        svg_path = target / f"{_safe_filename(word)}.svg"
        svg_path.write_text(svg, encoding="utf-8")
        written.append(svg_path)
        tiles.append(
            f'      <article class="card-tile">\n'
            f'        <a href="{escape(svg_path.name)}" target="_blank" rel="noopener">'
            f'<img src="{escape(svg_path.name)}" alt="{escape(word)}" width="400" height="600" /></a>\n'
            f'        <div class="card-meta"><strong>{escape(word)}</strong>'
            f'<span>{escape(card.english)} · {escape(card.source)}</span></div>\n'
            f"      </article>"
        )

    prompt_escaped = escape(build_system_prompt())
    tiles_html = "\n".join(tiles)
    index_html = (
        "<!DOCTYPE html>\n"
        '<html lang="zh-CN">\n'
        "<head>\n"
        '  <meta charset="utf-8" />\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1" />\n'
        f"  <title>{escape(CARD_TITLE)} · SVG 卡片画廊</title>\n"
        f"  <style>{_COMMON_CSS}</style>\n"
        "</head>\n"
        "<body>\n"
        '  <div class="mondrian-bar"><span></span><span></span><span></span><span></span><span></span></div>\n'
        "  <header>\n"
        f"    <h1>{escape(CARD_TITLE)}</h1>\n"
        f'    <p class="greeting">{escape(greeting)}</p>\n'
        "  </header>\n"
        "  <main>\n"
        f'    <section class="grid">\n{tiles_html}\n    </section>\n'
        "    <details>\n"
        "      <summary>查看完整 System Prompt（docs/plan.md）</summary>\n"
        f"      <pre>{prompt_escaped}</pre>\n"
        "    </details>\n"
        "  </main>\n"
        "</body>\n"
        "</html>\n"
    )
    index_path = target / "index.html"
    index_path.write_text(index_html, encoding="utf-8")
    written.append(index_path)
    return written


def build_app_html(*, initial_theme: ThemeName = "mondrian") -> str:
    """Build the standalone interactive preview studio HTML page."""
    greeting = start()
    words = list_builtin_words()
    chip_buttons = "\n".join(
        f'          <button type="button" class="chip" data-word="{escape(w)}">{escape(w)}</button>'
        for w in words
    )
    prompt_escaped = escape(build_system_prompt())
    default_theme_opt_m = " selected" if initial_theme == "mondrian" else ""
    default_theme_opt_c = " selected" if initial_theme == "chalkboard" else ""

    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{escape(CARD_TITLE)} · 在线工作室</title>
  <style>{_COMMON_CSS}</style>
</head>
<body>
  <div class="mondrian-bar"><span></span><span></span><span></span><span></span><span></span></div>
  <header>
    <h1>{escape(CARD_TITLE)}</h1>
    <p class="greeting">{escape(greeting)}</p>
  </header>
  <main>
    <div class="studio">
      <section class="controls">
        <label>
          用户输入词汇
          <input id="word-input" type="text" value="委婉" placeholder="例如：委婉、内卷、躺平" />
        </label>
        <div class="chips">
{chip_buttons}
        </div>
        <label>
          配色主题
          <select id="theme-select">
            <option value="mondrian"{default_theme_opt_m}>蒙德里安纸面 (mondrian)</option>
            <option value="chalkboard"{default_theme_opt_c}>粉笔黑板 (chalkboard)</option>
          </select>
        </label>
        <label>
          解释模式
          <select id="mode-select">
            <option value="auto">自动 (auto：有密钥走 LLM，否则内置)</option>
            <option value="builtin">内置词库 / 离线模板 (builtin)</option>
            <option value="llm">强制 LLM (llm)</option>
          </select>
        </label>
        <label>
          随机种子（可选）
          <input id="seed-input" type="number" placeholder="留空则按词汇确定性生成" />
        </label>
        <div class="btn-row">
          <button id="generate-btn" type="button">生成卡片</button>
          <button id="download-btn" type="button" class="secondary">下载 SVG</button>
        </div>
        <div id="status" class="status"></div>
      </section>
      <section class="preview-box">
        <div id="svg-mount"></div>
      </section>
    </div>
    <details>
      <summary>查看完整 System Prompt（docs/plan.md）</summary>
      <pre>{prompt_escaped}</pre>
    </details>
  </main>
  <script>
    const wordInput = document.getElementById('word-input');
    const themeSelect = document.getElementById('theme-select');
    const modeSelect = document.getElementById('mode-select');
    const seedInput = document.getElementById('seed-input');
    const mount = document.getElementById('svg-mount');
    const statusEl = document.getElementById('status');
    let latestSvg = '';
    let latestWord = '委婉';

    async function generate() {{
      const word = wordInput.value.trim();
      if (!word) {{
        statusEl.textContent = '请输入一个汉语词汇。';
        statusEl.className = 'status error';
        return;
      }}
      statusEl.textContent = '正在生成…';
      statusEl.className = 'status';
      const payload = {{
        word,
        theme: themeSelect.value,
        mode: modeSelect.value,
      }};
      if (seedInput.value.trim() !== '') {{
        payload.seed = Number(seedInput.value.trim());
      }}
      try {{
        const resp = await fetch('/api/card', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify(payload),
        }});
        const data = await resp.json();
        if (!resp.ok) {{
          throw new Error(data.error || ('HTTP ' + resp.status));
        }}
        latestSvg = data.svg;
        latestWord = data.card.word;
        mount.innerHTML = data.svg;
        statusEl.textContent = `来源：${{data.card.source}} · 母题：${{data.card.motif}}`;
      }} catch (err) {{
        statusEl.textContent = err.message;
        statusEl.className = 'status error';
      }}
    }}

    document.getElementById('generate-btn').addEventListener('click', generate);
    document.getElementById('download-btn').addEventListener('click', () => {{
      if (!latestSvg) return;
      const blob = new Blob([latestSvg], {{ type: 'image/svg+xml;charset=utf-8' }});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${{latestWord}}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    }});
    document.querySelectorAll('.chip').forEach((btn) => {{
      btn.addEventListener('click', () => {{
        wordInput.value = btn.dataset.word;
        generate();
      }});
    }});
    wordInput.addEventListener('keydown', (e) => {{
      if (e.key === 'Enter') generate();
    }});
    generate();
  </script>
</body>
</html>
"""


def _parse_seed(raw: Any) -> int | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, bool):
        raise ValueError("seed must be an integer")
    return int(raw)


def create_handler(*, default_theme: ThemeName = "mondrian") -> type[BaseHTTPRequestHandler]:
    """Create a ThreadingHTTPServer handler class for 汉语新解."""

    class HanyuHandler(BaseHTTPRequestHandler):
        def _send_json(self, payload: dict[str, Any], status: HTTPStatus = HTTPStatus.OK) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _send_text(
            self,
            text: str,
            content_type: str,
            status: HTTPStatus = HTTPStatus.OK,
        ) -> None:
            body = text.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:  # noqa: A002
            # Keep local server quiet unless subclassed.
            return

        def do_GET(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path in ("/", "/index.html"):
                self._send_text(
                    build_app_html(initial_theme=default_theme),
                    "text/html; charset=utf-8",
                )
                return
            if parsed.path == "/api/meta":
                self._send_json(
                    {
                        "title": CARD_TITLE,
                        "greeting": START_GREETING,
                        "builtin_words": list_builtin_words(),
                        "themes": sorted(PALETTES.keys()),
                        "system_prompt": build_system_prompt(),
                    }
                )
                return
            if parsed.path == "/api/card.svg":
                params = parse_qs(parsed.query)
                word = (params.get("word", ["委婉"])[0] or "").strip()
                theme = params.get("theme", [default_theme])[0]
                mode = params.get("mode", ["auto"])[0]
                seed_raw = params.get("seed", [None])[0]
                try:
                    cfg = CardConfig(theme=theme, seed=_parse_seed(seed_raw))  # type: ignore[arg-type]
                    _, _, svg = generate_card(word, config=cfg, mode=mode)  # type: ignore[arg-type]
                except MissingAPIKeyError as exc:
                    self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
                    return
                except ValueError as exc:
                    self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
                    return
                except RuntimeError as exc:
                    self._send_json({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)
                    return
                self._send_text(svg, "image/svg+xml; charset=utf-8")
                return

            self._send_json({"error": f"Not found: {parsed.path}"}, HTTPStatus.NOT_FOUND)

        def do_POST(self) -> None:  # noqa: N802
            parsed = urlparse(self.path)
            if parsed.path != "/api/card":
                self._send_json({"error": f"Not found: {parsed.path}"}, HTTPStatus.NOT_FOUND)
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
                data = json.loads(raw)
                if not isinstance(data, dict):
                    raise ValueError("Request body must be a JSON object")
                word = str(data.get("word", "")).strip()
                theme = str(data.get("theme", default_theme)).strip()
                mode = str(data.get("mode", "auto")).strip()
                seed = _parse_seed(data.get("seed"))
                cfg = CardConfig(theme=theme, seed=seed)  # type: ignore[arg-type]
                greeting, card, svg = generate_card(
                    word,
                    config=cfg,
                    mode=mode,  # type: ignore[arg-type]
                )
            except (json.JSONDecodeError, MissingAPIKeyError, ValueError) as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return
            except RuntimeError as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_GATEWAY)
                return

            self._send_json(
                {
                    "greeting": greeting,
                    "card": card.to_dict(),
                    "svg": svg,
                }
            )

    return HanyuHandler


def make_server(
    host: str = "127.0.0.1",
    port: int = 8765,
    *,
    default_theme: ThemeName = "mondrian",
) -> ThreadingHTTPServer:
    """Instantiate a local ThreadingHTTPServer ready to serve the preview studio."""
    return ThreadingHTTPServer((host, port), create_handler(default_theme=default_theme))
