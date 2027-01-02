import re
from pathlib import Path

ref = Path(
    r"D:/source/test-md/workspaces/agy-gemini-helium-173-区块链共识挖矿与默克尔树账本模拟器/index.html"
).read_text(encoding="utf-8")
root = Path(__file__).resolve().parents[1]
(root / "src").mkdir(exist_ok=True)
(root / "artifacts" / "logs").mkdir(parents=True, exist_ok=True)

m_style = re.search(r"<style>(.*?)</style>", ref, re.S)
m_body = re.search(r"<body>(.*?)</body>", ref, re.S)
m_script = re.search(r"<script>\s*\(\(\) => \{(.*)\}\)\(\);\s*</script>", ref, re.S)
assert m_style and m_body and m_script, "parse failed"
css = m_style.group(1).strip()
body_html = m_body.group(1).strip()
body_html = re.sub(r"<script>[\s\S]*</script>\s*$", "", body_html).strip()
js = m_script.group(1).strip()

marker = "/* =========================================================================\n   * 4. APPLICATION STATE"
idx = js.find(marker)
assert idx > 0, "split marker not found"
engine_js = js[:idx].strip()
app_js = js[idx:].strip()

init_m = re.search(
    r"(/\* Build fresh initial chain with real PoW mining.*?function createInitialChain\(difficulty = 2\) \{.*?\n  \}\n)",
    app_js,
    re.S,
)
assert init_m, "createInitialChain block not found"
init_block = init_m.group(1)
app_js = app_js[: init_m.start()] + app_js[init_m.end() :]

engine_inner = engine_js + "\n\n" + init_block
if engine_inner.lstrip().startswith("'use strict';"):
    engine_inner = engine_inner.lstrip()[len("'use strict';") :].lstrip()

engine_header = """/* ===== CHAINFORGE_ENGINE_START ===== */
(function () {
  'use strict';
"""
engine_footer = """

  const CHAINFORGE_EXPORT = {
    sha256,
    countLeadingZeros,
    countBitDiff,
    hexToBits,
    fmtCF,
    toCents,
    BLOCK_REWARD_CENTS,
    ACTORS,
    actorById,
    actorLabel,
    computeTxId,
    buildCoinbaseTx,
    buildMerkleTree,
    computeSpvProof,
    computeBlockHash,
    mineBlockSync,
    computeUtxoState,
    constructSignedTx,
    validateChain,
    createInitialChain,
    cloneTx,
    cloneBlock,
    shortHash,
    makeSignatureDigest,
  };
  if (typeof globalThis !== "undefined") {
    globalThis.__CHAINFORGE_ENGINE_EXPORT__ = CHAINFORGE_EXPORT;
  }
  if (typeof window !== "undefined") {
    window.ChainForgeEngine = CHAINFORGE_EXPORT;
  }
})();
/* ===== CHAINFORGE_ENGINE_END ===== */
"""

core = engine_header + engine_inner + engine_footer
app = "(function () {\n  'use strict';\n\n" + app_js + "\n})();\n"

(root / "src" / "app.css").write_text(css, encoding="utf-8")
(root / "src" / "core.js").write_text(core, encoding="utf-8")
(root / "src" / "app.js").write_text(app, encoding="utf-8")

shell = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>ChainForge PoW — 区块链共识挖矿与默克尔树账本模拟器</title>
<style>
/*__CSS__*/
</style>
</head>
<body>
""" + body_html + """
<script>
/*__CORE__*/
</script>
<script>
/*__APP__*/
</script>
</body>
</html>
"""
(root / "src" / "shell.html").write_text(shell, encoding="utf-8")
print("OK", len(core), len(app))