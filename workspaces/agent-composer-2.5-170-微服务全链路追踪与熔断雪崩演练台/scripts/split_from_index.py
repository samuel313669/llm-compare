#!/usr/bin/env python3
import re
import pathlib

root = pathlib.Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text(encoding="utf-8")
m_style = re.search(r"<style>(.*?)</style>", html, re.S)
m_body = re.search(r"<body>(.*?)<script>", html, re.S)
m_script = re.search(r"<script>(.*?)</script>\s*</body>", html, re.S)
assert m_style and m_body and m_script
css = m_style.group(1).strip()
body = m_body.group(1).strip()
js = m_script.group(1).strip()
(root / "src" / "app.css").write_text(css + "\n", encoding="utf-8")
shell = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>TraceMesh APM · 微服务全链路追踪与熔断雪崩演练台</title>
<style>
/*__CSS__*/
</style>
</head>
<body>
""" + body + """
<script>
/*__CORE__*/
/*__APP__*/
</script>
</body>
</html>
"""
(root / "src" / "shell.html").write_text(shell, encoding="utf-8")
marker = "  const topoPane = document.getElementById('topologyPane');"
idx = js.find(marker)
assert idx > 0, "marker not found"
core = js[:idx].rstrip()
app = js[idx:]
core_wrapped = (
    "/* ===== TRACE_ENGINE_START ===== */\n"
    + core
    + """
  globalThis.__TRACE_ENGINE_EXPORT__ = {
    SERVICE_DEFS,
    EDGE_DEFS,
    services,
    edges,
    chaos,
    globalCfg,
    traceBuffer,
    history,
    stepSim,
    spawnRequest,
    cbAllowCall,
    cbRecordResult,
    runWarmup(steps = 42 * 20, dt = 50) {
      for (let i = 0; i < steps; i++) stepSim(dt);
    }
  };
/* ===== TRACE_ENGINE_END ===== */
"""
)
(root / "src" / "core.js").write_text(core_wrapped, encoding="utf-8")
(root / "src" / "app.js").write_text(app, encoding="utf-8")
print(f"core={len(core)} app={len(app)}")