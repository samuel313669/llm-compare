"""Assemble self-contained index.html / zengo.html from src modules."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"


def read(name: str) -> str:
    return (SRC / name).read_text(encoding="utf-8")


def assemble() -> str:
    css = read("app.css") if (SRC / "app.css").exists() else (
        "html,body{margin:0;background:#17120e;color:#f2e8d9;font-family:'Microsoft YaHei',sans-serif}"
        ".boot{padding:24px}"
    )
    body = read("app.html") if (SRC / "app.html").exists() else (
        '<div class="boot">ZenGo AI 内核加载中…</div>\n'
        '  <canvas id="goBoard" width="600" height="600" hidden></canvas>'
    )
    parts = [
        "<!DOCTYPE html>",
        '<html lang="zh-CN">',
        "<head>",
        '<meta charset="UTF-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
        "<title>ZenGo AI · 围棋 AI 对弈、打劫规则与棋局形势热力分析台</title>",
        "<link rel=\"icon\" href=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%238d2f28'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-size='16' fill='%23f6e2b8'%3E%E5%BC%88%3C/text%3E%3C/svg%3E\">",
        "<style>",
        css,
        "</style>",
        "</head>",
        "<body>",
        body,
        "<script>",
        read("engine.js"),
        read("game.js"),
        read("ai.js"),
        read("heatmap.js"),
        read("sgf.js"),
        read("presets.js"),
        read("ui.js"),
        read("boot.js"),
    ]
    parts.extend([
        "</script>",
        "</body>",
        "</html>",
        "",
    ])
    return "\n".join(parts)


def main() -> None:
    html = assemble()
    (ROOT / "index.html").write_text(html, encoding="utf-8")
    (ROOT / "zengo.html").write_text(html, encoding="utf-8")
    print("assembled", ROOT / "index.html", "bytes", len(html.encode("utf-8")))


if __name__ == "__main__":
    main()
