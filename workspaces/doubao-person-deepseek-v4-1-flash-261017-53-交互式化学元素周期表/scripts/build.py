# -*- coding: utf-8 -*-
"""将校核后的元素数据注入单文件 HTML 模板。"""
from __future__ import annotations

import csv
import json
import math
import re
import sys
from pathlib import Path

from element_content import (
    ANCIENT_ORIGINS,
    ANCIENT_SYMBOLS,
    CATEGORY_KEYS,
    CATEGORY_ZH,
    CN_NAMES,
    CONFIG_OVERRIDE,
    DISCOVERY_FIX,
    RADIOACTIVE_MASS_NUMBER,
    SYNTHETIC,
    USES,
)

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "scripts" / "data"
TEMPLATE = ROOT / "scripts" / "template.html"
OUTPUT = ROOT / "交互式化学元素周期表.html"

NOBLE_CORES = {
    "He": "1s2",
    "Ne": "1s2 2s2 2p6",
    "Ar": "1s2 2s2 2p6 3s2 3p6",
    "Kr": "1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6",
    "Xe": "1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6 4d10 5s2 5p6",
    "Rn": "1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6 4d10 5s2 5p6 4f14 5d10 6s2 6p6",
}
ORBITAL_ORDER = {"s": 0, "p": 1, "d": 2, "f": 3}
EN_FILL = {"Pm": 1.13, "Eu": 1.2, "Tb": 1.1, "Yb": 1.1, "Rn": 2.2}


def parse_orbitals(config: str) -> list[tuple[str, int]]:
    config = re.sub(r"\(.*?\)", "", config).strip()
    match = re.match(r"\[([A-Za-z]+)\]\s*(.*)", config)
    if match:
        core = NOBLE_CORES[match.group(1)]
        rest = match.group(2)
        source = f"{core} {rest}"
    else:
        source = config
        rest = ""
    orbitals: dict[str, int] = {}
    for token in source.split():
        m = re.fullmatch(r"([1-7])([spdf])(\d+)", token)
        if not m:
            raise ValueError(f"无法解析电子排布片段 {token!r} in {config!r}")
        orbitals[m.group(1) + m.group(2)] = int(m.group(3))
    ordered = sorted(orbitals.items(), key=lambda kv: (int(kv[0][0]), ORBITAL_ORDER[kv[0][1]]))
    return ordered


def format_mass(value: float) -> str:
    if abs(value - round(value)) < 1e-9:
        return str(int(round(value)))
    if value < 10:
        rounded = round(value, 4)
    else:
        rounded = round(value, 3)
    return f"{rounded:.6f}".rstrip("0").rstrip(".")


def to_float(value: str) -> float | None:
    value = (value or "").strip()
    return float(value) if value else None


def build_elements() -> list[dict]:
    pubchem = list(csv.DictReader((DATA_DIR / "pubchem_elements.csv").open(encoding="utf-8-sig")))
    bowser = json.loads((DATA_DIR / "PeriodicTableJSON.json").read_text(encoding="utf-8"))["elements"][:118]
    assert len(pubchem) == 118 and len(bowser) == 118, "数据源必须恰好包含 118 种元素"
    assert [int(r["AtomicNumber"]) for r in pubchem] == list(range(1, 119))
    assert [int(e["number"]) for e in bowser] == list(range(1, 119))

    missing = set(CN_NAMES) ^ {r["Symbol"] for r in pubchem}
    assert not missing, f"中文名表与元素集合不一致: {missing}"
    assert set(USES) == set(CN_NAMES), f"应用简介缺失或多余: {set(CN_NAMES) ^ set(USES)}"
    assert set(DISCOVERY_FIX) | ANCIENT_SYMBOLS == set(CN_NAMES), "发现背景覆盖不完整"

    elements = []
    for p, b in zip(pubchem, bowser):
        z = int(p["AtomicNumber"])
        sym = p["Symbol"]
        assert sym == b["symbol"], f"数据源顺序不一致: {sym}"

        group_block = p["GroupBlock"]
        assert group_block in CATEGORY_ZH and group_block in CATEGORY_KEYS, group_block
        cat_key = CATEGORY_KEYS[group_block]

        # 相对原子质量：无稳定同位素者按 IUPAC 方括号质量数，其余用高精度常用值。
        if sym in RADIOACTIVE_MASS_NUMBER:
            mass = RADIOACTIVE_MASS_NUMBER[sym]
            mass_text = f"[{mass}]"
            mass_is_mass_number = True
        else:
            mass = float(b["atomic_mass"])
            mass_text = format_mass(mass)
            mass_is_mass_number = False

        raw_short = CONFIG_OVERRIDE.get(sym, p["ElectronConfiguration"])
        short_orbitals = parse_orbitals(raw_short)
        short_text = " ".join(f"{orb}{count}" for orb, count in short_orbitals)
        core_match = re.match(r"\[([A-Za-z]+)\]", raw_short)
        if core_match:
            core_orbitals = {orb for orb, _ in parse_orbitals(f"[{core_match.group(1)}]")}
            config_short = f"[{core_match.group(1)}] " + " ".join(
                f"{orb}{count}" for orb, count in short_orbitals if orb not in core_orbitals
            )
        else:
            config_short = short_text
        full_orbitals = parse_orbitals(raw_short)
        config_full = " ".join(f"{orb}{count}" for orb, count in full_orbitals)
        assert sum(count for _, count in full_orbitals) == z, f"{sym} 电子总数不等于原子序数"

        shells = [0] * 9
        for orb, count in full_orbitals:
            shells[int(orb[0])] += count
        shells = [s for s in shells[1:] if s > 0]
        assert sum(shells) == z, f"{sym} 能层电子总数错误"

        mp = to_float(p["MeltingPoint"])
        bp = to_float(p["BoilingPoint"])
        if mp is not None:
            assert mp >= 0, f"{sym} 熔点异常"
        if bp is not None:
            assert bp > 0, f"{sym} 沸点异常"
        # 砷在常压下升华（沸点 887 K 低于三相点熔点 1090 K），是唯一合理例外。
        if mp is not None and bp is not None:
            assert bp >= mp or sym == "As", f"{sym} 沸点不应低于熔点"

        eneg = to_float(p["Electronegativity"])
        if eneg is None and sym in EN_FILL:
            eneg = EN_FILL[sym]
        radius = to_float(p["AtomicRadius"])

        period = int(b["period"])
        group = int(b["group"])
        is_lanthanide = 57 <= z <= 71
        is_actinide = 89 <= z <= 103
        if is_lanthanide:
            col = 4 + (z - 57)
            row = 10
        elif is_actinide:
            col = 4 + (z - 89)
            row = 11
        else:
            col = group + 1
            row = period + 1
        assert 2 <= col <= 19 and 2 <= row <= 11, (sym, col, row)
        assert 1 <= col <= 19 and 2 <= row <= 11

        if sym in ANCIENT_SYMBOLS:
            year = "古代"
            discoverer = "古代文明"
            origin = ANCIENT_ORIGINS[sym]
        else:
            year, discoverer = DISCOVERY_FIX[sym]
            verb = "首次合成或确认了该元素" if sym in SYNTHETIC else "首次发现或分离出该元素"
            origin = f"{year} 年，{discoverer}{verb}。"

        elements.append({
            "n": z,
            "sym": sym,
            "cn": CN_NAMES[sym],
            "en": p["Name"],
            "mass": mass,
            "massText": mass_text,
            "massIsMassNumber": mass_is_mass_number,
            "cat": cat_key,
            "catZh": CATEGORY_ZH[group_block],
            "catEn": group_block,
            "period": period,
            "group": group,
            "block": str(b["block"]),
            "row": row,
            "col": col,
            "fblock": is_lanthanide or is_actinide,
            "series": "镧系" if is_lanthanide else ("锕系" if is_actinide else None),
            "config": config_full,
            "configShort": config_short,
            "shells": shells,
            "eneg": eneg,
            "radius": radius,
            "mp": mp,
            "bp": bp,
            "state": p["StandardState"],
            "year": year,
            "discoverer": discoverer,
            "origin": origin,
            "use": USES[sym],
        })

    assert len(elements) == 118
    assert len({(e["row"], e["col"]) for e in elements}) == 118, "周期表网格存在重叠"
    assert len({e["sym"] for e in elements}) == 118
    # 室温附近唯一两种液态单质：Br 与 Hg。
    liquids = [e["sym"] for e in elements if e["mp"] is not None and e["bp"] is not None and e["mp"] <= 298 <= e["bp"]]
    assert liquids == ["Br", "Hg"], liquids
    return elements


def main() -> None:
    elements = build_elements()
    if not TEMPLATE.exists():
        print(f"模板不存在: {TEMPLATE}", file=sys.stderr)
        sys.exit(1)
    html = TEMPLATE.read_text(encoding="utf-8")
    payload = json.dumps(elements, ensure_ascii=False, separators=(",", ":"))
    assert "/*__ELEMENTS_JSON__*/" in html, "模板缺少数据占位符"
    html = html.replace("/*__ELEMENTS_JSON__*/", payload, 1)
    OUTPUT.write_text(html, encoding="utf-8")
    meta = {
        "elements": len(elements),
        "withMp": sum(e["mp"] is not None for e in elements),
        "withBp": sum(e["bp"] is not None for e in elements),
        "withEneg": sum(e["eneg"] is not None for e in elements),
        "withRadius": sum(e["radius"] is not None for e in elements),
    }
    print(f"Built {OUTPUT.name}: {OUTPUT.stat().st_size} bytes; {meta}")


if __name__ == "__main__":
    main()