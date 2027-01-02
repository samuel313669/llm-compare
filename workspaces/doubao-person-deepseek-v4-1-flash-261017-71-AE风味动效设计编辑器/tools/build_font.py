"""Build the bundled Chinese display font subset.

Source: Noto Serif SC (SIL Open Font License 1.1), variable font shipped with Windows.
Output: assets/fonts/ForgeSerif-Bold.ttf — static weight 700, limited to GB2312 + ASCII + punctuation.
Run: python tools/build_font.py
"""
import os
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"
OUT = os.path.join(ROOT, "assets", "fonts", "ForgeSerif-Bold.ttf")
CHARSET_OUT = os.path.join(ROOT, "assets", "fonts", "charset.txt")


def gb2312_chars():
    chars = []
    for code in range(0x21, 0x7F):
        chars.append(chr(code))
    for b1 in range(0xA1, 0xF8):
        for b2 in range(0xA1, 0xFF):
            try:
                ch = bytes([b1, b2]).decode("gb2312")
                if ch not in chars:
                    chars.append(ch)
            except UnicodeDecodeError:
                pass
    # extra punctuation / symbols commonly used in motion graphics
    for ch in "·—…“”‘’《》〈〉「」『』【】〔〕、。，；：？！（）％℃°×÷±≈≤≥→←↑↓★☆●○◆◇■□▲△▼▽♪♫":
        if ch not in chars:
            chars.append(ch)
    return "".join(sorted(set(chars)))


def main():
    chars = gb2312_chars()
    font = TTFont(SRC)
    font = instantiateVariableFont(font, {"wght": 700}, inplace=False)
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.recalc_bounds = True
    options.drop_tables += ["FFTM"]
    sub = subset.Subsetter(options=options)
    sub.populate(text=chars)
    sub.subset(font)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    font.save(OUT)
    with open(CHARSET_OUT, "w", encoding="utf-8") as f:
        f.write("".join(chars))
    print("glyphs chars:", len(chars), "bytes:", os.path.getsize(OUT), "cmap:", len(font.getBestCmap()))


if __name__ == "__main__":
    main()