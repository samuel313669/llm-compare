"""汉语新解命令行入口。

运行规则:
1. 启动时必须运行 start() 函数。
2. 之后调用主函数 explain(用户输入) 并渲染 SVG 卡片。
"""

import argparse
from pathlib import Path
from typing import Optional, Sequence

from .dictionary import explain, list_words
from .persona import start
from .svg_card import render_svg_card


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="汉语新解 SVG 卡片生成器")
    parser.add_argument("--word", help="要解释的汉语词汇")
    parser.add_argument("--out", help="输出 SVG 文件路径")
    parser.add_argument("--seed", type=int, default=None, help="随机几何装饰种子")
    parser.add_argument("--list", action="store_true", help="列出内置词库")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    # 运行规则 1: 启动时必须运行 (start)
    print(start())

    if args.list:
        print("内置词库: " + ", ".join(list_words()))
        return 0

    word = args.word
    if not word:
        word = input("> ").strip()

    # 运行规则 2: 调用主函数 (汉语新解 用户输入)
    entry = explain(word)
    svg = render_svg_card(entry, seed=args.seed)

    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(svg, encoding="utf-8")
        print(f"已生成 SVG 卡片: {out_path}")
    else:
        print(svg)

    return 0
