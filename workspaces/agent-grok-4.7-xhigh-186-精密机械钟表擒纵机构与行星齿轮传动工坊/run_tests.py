# -*- coding: utf-8 -*-
"""依次运行五阶段 Playwright 验收。"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TESTS = [
    "test_phase1_involute.py",
    "test_phase2_mesh.py",
    "test_phase3_planetary.py",
    "test_phase4_escapement.py",
    "test_phase5_delivery.py",
]


def main():
    for name in TESTS:
        path = ROOT / "tests" / name
        print(f"\n>>> {name}")
        r = subprocess.call([sys.executable, "-B", str(path)])
        if r != 0:
            sys.exit(r)
    print("\nAll phases passed.")


if __name__ == "__main__":
    main()
