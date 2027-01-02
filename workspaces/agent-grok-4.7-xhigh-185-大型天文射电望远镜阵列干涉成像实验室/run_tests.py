# -*- coding: utf-8 -*-
"""顺序执行全部阶段 Playwright 验收用例。"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TESTS = [
    "test_phase1_fft.py",
    "test_phase2_array_uv.py",
    "test_phase3_imaging.py",
    "test_phase4_clean.py",
    "test_phase5_delivery.py",
]


def main() -> int:
    for name in TESTS:
        print(f"\n>>> {name}")
        r = subprocess.run(
            [sys.executable, "-B", str(ROOT / "tests" / name)],
            cwd=str(ROOT),
        )
        if r.returncode != 0:
            return r.returncode
    print("\n=== 全部阶段通过 ===")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
