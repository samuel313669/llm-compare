"""Build script: bundles modular vanilla JS in src/ into a standalone single-file index.html."""
from pathlib import Path
import argparse

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

STAGE_MODULES = {
    1: ["constants.js", "map.js", "textures.js", "raycaster.js", "stage1_main.js"],
    2: ["constants.js", "map.js", "textures.js", "raycaster.js", "player.js", "minimap.js", "stage2_main.js"],
    3: [
        "constants.js",
        "map.js",
        "textures.js",
        "raycaster.js",
        "player.js",
        "minimap.js",
        "sprites.js",
        "audio.js",
        "weapon.js",
        "entities.js",
        "hud.js",
        "game.js",
    ],
}

def build(stage: int = 3) -> None:
    template_path = SRC / "template.html"
    template = template_path.read_text(encoding="utf-8")
    modules = STAGE_MODULES[stage]
    chunks = []
    for name in modules:
        path = SRC / name
        if not path.exists():
            raise FileNotFoundError(f"Missing module: {path}")
        code = path.read_text(encoding="utf-8").strip()
        chunks.append(f"// ===== {name} =====\n{code}")

    bundle = "(function () {\n'use strict';\nconst G = {};\n\n" + "\n\n".join(chunks) + "\n\n})();"
    html = template.replace("/*__GAME_BUNDLE__*/", bundle)
    OUT.write_text(html, encoding="utf-8")
    print(f"Built stage {stage} -> {OUT} ({OUT.stat().st_size:,} bytes, {len(modules)} modules)")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", type=int, choices=[1, 2, 3], default=3)
    args = parser.parse_args()
    build(args.stage)
