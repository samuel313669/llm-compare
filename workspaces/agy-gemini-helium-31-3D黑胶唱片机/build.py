"""Bundle modular src/ files into a standalone single-file index.html."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"


def strip_local_module_syntax(code: str, name: str) -> str:
    """Remove internal relative import/export statements when concatenating into one module."""
    # Remove relative imports (never crossing a semicolon)
    code = re.sub(
        r"^\s*import\s+[^;]*?\s+from\s+['\"]\.\/[^'\"]+['\"]\s*;?\s*$",
        "",
        code,
        flags=re.MULTILINE,
    )
    # Remove side-effect relative imports: import './foo.js';
    code = re.sub(
        r"^\s*import\s+['\"]\.\/[^'\"]+['\"]\s*;?\s*$",
        "",
        code,
        flags=re.MULTILINE,
    )
    # Convert `export function|const|let|class|async function` to plain declarations
    code = re.sub(
        r"^(\s*)export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)",
        r"\1",
        code,
        flags=re.MULTILINE,
    )
    # Remove `export { ... };`
    code = re.sub(r"^\s*export\s*\{[^}]*\}\s*;?\s*$", "", code, flags=re.MULTILINE)
    return f"// ===== {name} =====\n{code.strip()}\n"


def hoist_three_imports(chunks: list[str]) -> tuple[list[str], list[str]]:
    """Collect unique external imports (three, three/addons/...) to the top of the module."""
    external_imports: list[str] = []
    seen: set[str] = set()
    cleaned_chunks: list[str] = []
    import_re = re.compile(
        r"^\s*import\s+[^;]*?\s+from\s+['\"]([^'\"]+)['\"]\s*;?\s*$",
        flags=re.MULTILINE,
    )

    for chunk in chunks:
        def _collect(match: re.Match[str]) -> str:
            line = match.group(0).strip()
            spec = match.group(1)
            if spec.startswith("three"):
                if line not in seen:
                    seen.add(line)
                    external_imports.append(line)
                return ""
            return match.group(0)

        cleaned = import_re.sub(_collect, chunk)
        cleaned_chunks.append(cleaned)

    return external_imports, cleaned_chunks


def build() -> None:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8").strip()

    module_order = [
        "textures.js",
        "audio.js",
        "turntable.js",
        "scene.js",
        "app.js",
    ]
    raw_chunks = []
    for mod in module_order:
        path = SRC / mod
        if not path.exists():
            continue
        raw_chunks.append(strip_local_module_syntax(path.read_text(encoding="utf-8"), mod))

    ext_imports, cleaned_chunks = hoist_three_imports(raw_chunks)
    js_bundle = "\n".join(ext_imports) + ("\n\n" if ext_imports else "") + "\n".join(cleaned_chunks)

    html = template.replace("/*__INLINE_CSS__*/", css).replace("//__INLINE_JS__", js_bundle)
    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT} ({len(html):,} bytes, modules={[m for m in module_order if (SRC / m).exists()]})")


if __name__ == "__main__":
    build()
