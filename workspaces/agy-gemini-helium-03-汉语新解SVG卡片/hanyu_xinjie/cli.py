"""CLI entrypoint strictly honoring docs/plan.md run rules.

运行规则:
1. 启动时必须运行 (start) 函数
2. 之后调用主函数 (汉语新解 用户输入)
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Callable, Sequence, TextIO

from .interpreter import (
    InterpretMode,
    MissingAPIKeyError,
    generate_card,
    list_builtin_words,
)
from .models import CardConfig, PALETTES, ThemeName
from .prompt import build_system_prompt, start
from .web import export_gallery, make_server


def _ensure_utf8_stream(stream: TextIO) -> None:
    reconfigure = getattr(stream, "reconfigure", None)
    if callable(reconfigure):
        try:
            reconfigure(encoding="utf-8", errors="replace")
        except (OSError, ValueError):
            pass


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="hanyu-xinjie",
        description="汉语新解 SVG 卡片生成器（严格遵循 docs/plan.md v0.3 规范）",
    )
    parser.add_argument("word", nargs="?", help="要解释的汉语词汇（省略则进入交互模式）")
    parser.add_argument("-o", "--out", type=Path, help="将生成的 SVG 写入指定文件路径")
    parser.add_argument(
        "--theme",
        choices=sorted(PALETTES.keys()),
        default="mondrian",
        help="配色风格（默认 mondrian）",
    )
    parser.add_argument(
        "--mode",
        choices=("auto", "builtin", "llm"),
        default="auto",
        help="解释模式：auto（默认）/ builtin / llm",
    )
    parser.add_argument("--seed", type=int, default=None, help="确定性随机几何种子")
    parser.add_argument("--json", action="store_true", help="输出结构化 JSON（含 greeting / card / svg）")
    parser.add_argument("--list", action="store_true", help="列出内置离线词库")
    parser.add_argument("--print-prompt", action="store_true", help="输出完整 System Prompt")
    parser.add_argument("--gallery", type=Path, metavar="DIR", help="导出全部内置卡片 SVG 与 HTML 画廊")
    parser.add_argument("--serve", action="store_true", help="启动本地 Web 预览工作室")
    parser.add_argument("--host", default="127.0.0.1", help="Web 服务监听地址（默认 127.0.0.1）")
    parser.add_argument("--port", type=int, default=8765, help="Web 服务端口（默认 8765）")
    return parser


def _run_repl(
    *,
    theme: ThemeName,
    mode: InterpretMode,
    seed: int | None,
    out_dir: Path | None,
    input_fn: Callable[[str], str],
    stdout: TextIO,
    stderr: TextIO,
) -> int:
    """Interactive REPL after (start) has already printed the greeting."""
    while True:
        try:
            raw = input_fn("> ")
        except (EOFError, KeyboardInterrupt):
            stdout.write("\n")
            return 0
        word = raw.strip()
        if not word:
            continue
        if word.lower() in ("q", "quit", "exit"):
            return 0
        try:
            cfg = CardConfig(theme=theme, seed=seed)
            _, card, svg = generate_card(word, config=cfg, mode=mode)
        except (MissingAPIKeyError, ValueError, RuntimeError) as exc:
            stderr.write(f"错误: {exc}\n")
            continue
        stdout.write(f"【{card.word}】 {card.english} / {card.japanese}\n")
        stdout.write(f"新解：{card.explanation}\n")
        stdout.write(f"总结：{card.summary}  (source={card.source}, motif={card.motif})\n")
        if out_dir is not None:
            out_dir.mkdir(parents=True, exist_ok=True)
            target = out_dir / f"{card.word}.svg"
            target.write_text(svg, encoding="utf-8")
            stdout.write(f"已保存：{target}\n")
        else:
            stdout.write(svg)
        stdout.write("\n")


def main(
    argv: Sequence[str] | None = None,
    *,
    stdout: TextIO | None = None,
    stderr: TextIO | None = None,
    input_fn: Callable[[str], str] = input,
) -> int:
    out = stdout if stdout is not None else sys.stdout
    err = stderr if stderr is not None else sys.stderr
    _ensure_utf8_stream(out)
    _ensure_utf8_stream(err)

    parser = build_parser()
    args = parser.parse_args(argv)

    # 运行规则 1: 启动时必须运行 (start) 函数
    greeting = start()

    if args.json:
        # Machine-readable mode still honors start() by emitting greeting first inside JSON.
        if args.print_prompt:
            out.write(
                json.dumps(
                    {"greeting": greeting, "system_prompt": build_system_prompt()},
                    ensure_ascii=False,
                    indent=2,
                )
                + "\n"
            )
            return 0
        if args.list:
            out.write(
                json.dumps(
                    {"greeting": greeting, "words": list_builtin_words()},
                    ensure_ascii=False,
                    indent=2,
                )
                + "\n"
            )
            return 0
        if not args.word:
            err.write("错误: --json 模式需要提供 word 参数\n")
            return 2
        try:
            cfg = CardConfig(theme=args.theme, seed=args.seed)
            greeting, card, svg = generate_card(args.word, config=cfg, mode=args.mode)
        except (MissingAPIKeyError, ValueError, RuntimeError) as exc:
            err.write(f"错误: {exc}\n")
            return 1
        if args.out is not None:
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_text(svg, encoding="utf-8")
        out.write(
            json.dumps(
                {
                    "greeting": greeting,
                    "card": card.to_dict(),
                    "svg": svg,
                    "output_path": str(args.out) if args.out is not None else None,
                },
                ensure_ascii=False,
                indent=2,
            )
            + "\n"
        )
        return 0

    # Standard text modes print (start) greeting verbatim first.
    out.write(f"{greeting}\n")

    if args.print_prompt:
        out.write(build_system_prompt())
        return 0

    if args.list:
        for word in list_builtin_words():
            out.write(f"- {word}\n")
        return 0

    if args.gallery is not None:
        paths = export_gallery(args.gallery, theme=args.theme, seed=args.seed)
        out.write(f"已导出 {len(paths) - 1} 张 SVG 卡片与画廊：{args.gallery / 'index.html'}\n")
        return 0

    if args.serve:
        server = make_server(args.host, args.port, default_theme=args.theme)
        url = f"http://{args.host}:{args.port}"
        out.write(f"本地预览工作室已启动：{url} （按 Ctrl+C 退出）\n")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            out.write("\n已停止服务。\n")
        finally:
            server.server_close()
        return 0

    if args.word is None:
        out_dir = args.out if (args.out is not None and args.out.suffix.lower() != ".svg") else None
        return _run_repl(
            theme=args.theme,
            mode=args.mode,
            seed=args.seed,
            out_dir=out_dir,
            input_fn=input_fn,
            stdout=out,
            stderr=err,
        )

    # 运行规则 2: 调用主函数 (汉语新解 用户输入)
    try:
        cfg = CardConfig(theme=args.theme, seed=args.seed)
        _, card, svg = generate_card(args.word, config=cfg, mode=args.mode)
    except (MissingAPIKeyError, ValueError, RuntimeError) as exc:
        err.write(f"错误: {exc}\n")
        return 1

    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(svg, encoding="utf-8")
        out.write(f"【{card.word}】 {card.english} / {card.japanese}\n")
        out.write(f"新解：{card.explanation}\n")
        out.write(f"总结：{card.summary}  (source={card.source}, motif={card.motif})\n")
        out.write(f"已保存：{args.out}\n")
    else:
        out.write(svg)
    return 0
