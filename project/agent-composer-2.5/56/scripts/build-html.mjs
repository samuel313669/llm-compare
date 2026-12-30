import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

const modules = ['src/parser.js', 'src/railroad.js', 'src/explain.js', 'src/match.js']
  .map((f) => read(f).replace(/^export /gm, '').replace(/^import .+$/gm, ''))
  .join('\n\n');

const app = read('src/app.ui.js');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>RegExRail — 正则测试与铁路图</title>
<style>
:root {
  --bg: #0b0f14;
  --panel: #121820;
  --border: #243044;
  --text: #e7edf5;
  --muted: #8b9cb3;
  --accent: #4a9eff;
  --err: #f87171;
  --hl0: rgba(74, 158, 255, 0.35);
  --hl1: rgba(167, 139, 250, 0.35);
  --hl2: rgba(52, 211, 153, 0.35);
  --hl3: rgba(251, 191, 36, 0.35);
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Segoe UI", system-ui, sans-serif;
  background: var(--bg);
  color: var(--text);
  min-height: 100vh;
}
header {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
}
h1 { font-size: 1.1rem; margin: 0 0 10px; font-weight: 600; }
.regex-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.delim { color: var(--muted); font-size: 1.25rem; user-select: none; }
.regex-input-wrap {
  flex: 1;
  min-width: 200px;
  position: relative;
  background: #0a0e13;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 12px;
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 14px;
}
.regex-input-wrap.error { border-color: var(--err); }
#regexInput {
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font: inherit;
}
.err-msg { color: var(--err); font-size: 12px; margin-top: 6px; }
.flags { display: flex; gap: 6px; }
.flag {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #1a2330;
  cursor: pointer;
  font-size: 13px;
  user-select: none;
}
.flag.on { background: #1e3a5f; border-color: var(--accent); color: #fff; }
.presets { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.preset-btn {
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #161e2a;
  color: var(--text);
  cursor: pointer;
}
.preset-btn:hover { border-color: var(--accent); }
main {
  display: grid;
  grid-template-columns: 1fr 320px;
  grid-template-rows: 1fr auto;
  gap: 0;
  height: calc(100vh - 140px);
  min-height: 400px;
}
@media (max-width: 900px) {
  main { grid-template-columns: 1fr; height: auto; }
}
.editor-pane {
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--border);
  min-height: 280px;
}
.editor-label { padding: 8px 12px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--border); }
.test-editor {
  flex: 1;
  position: relative;
  overflow: auto;
}
#testText {
  width: 100%;
  min-height: 200px;
  height: 100%;
  border: none;
  resize: none;
  padding: 12px;
  background: #0a0e13;
  color: transparent;
  caret-color: var(--text);
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 14px;
  line-height: 1.5;
  position: relative;
  z-index: 2;
}
#highlightLayer {
  position: absolute;
  inset: 0;
  padding: 12px;
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 14px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  pointer-events: none;
  color: var(--text);
  z-index: 1;
}
.hl-match {
  border-radius: 2px;
  pointer-events: auto;
  cursor: default;
}
.hl-match.hl-0 { background: var(--hl0); }
.hl-match.hl-1 { background: var(--hl1); }
.hl-match.hl-2 { background: var(--hl2); }
.hl-match.hl-3 { background: var(--hl3); }
.tooltip {
  position: fixed;
  z-index: 100;
  background: #1c2636;
  border: 1px solid var(--border);
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 12px;
  max-width: 320px;
  pointer-events: none;
  display: none;
  box-shadow: 0 8px 24px rgba(0,0,0,.4);
}
.side {
  display: flex;
  flex-direction: column;
  background: var(--panel);
  overflow: hidden;
}
.tabs { display: flex; border-bottom: 1px solid var(--border); }
.tab {
  flex: 1;
  padding: 10px;
  text-align: center;
  cursor: pointer;
  font-size: 13px;
  color: var(--muted);
}
.tab.active { color: var(--accent); border-bottom: 2px solid var(--accent); }
.tab-panel { flex: 1; overflow: auto; padding: 10px; display: none; font-size: 13px; }
.tab-panel.active { display: block; }
.match-item {
  margin-bottom: 10px;
  padding: 8px;
  background: #0f1520;
  border-radius: 6px;
  border: 1px solid var(--border);
}
.match-item .idx { color: var(--accent); font-weight: 600; }
.group-line { color: var(--muted); font-size: 12px; margin-left: 8px; }
#replaceInput {
  width: 100%;
  padding: 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #0a0e13;
  color: var(--text);
  font-family: inherit;
  margin-bottom: 8px;
}
#replaceOut {
  white-space: pre-wrap;
  padding: 8px;
  background: #0a0e13;
  border-radius: 6px;
  min-height: 80px;
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 13px;
}
.bottom {
  grid-column: 1 / -1;
  border-top: 1px solid var(--border);
  display: grid;
  grid-template-columns: 280px 1fr;
  min-height: 240px;
}
@media (max-width: 900px) {
  .bottom { grid-template-columns: 1fr; }
}
.explain-pane {
  border-right: 1px solid var(--border);
  overflow: auto;
  padding: 10px;
  font-size: 13px;
}
.explain-line {
  padding: 4px 6px;
  border-radius: 4px;
  cursor: default;
  margin-bottom: 2px;
}
.explain-line:hover, .explain-line.active { background: #1e2a3d; }
.rail-wrap {
  position: relative;
  overflow: hidden;
  background: #0a0e13;
}
.rail-toolbar {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 5;
  display: flex;
  gap: 6px;
}
.rail-toolbar button {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: #1a2330;
  color: var(--text);
  cursor: pointer;
  font-size: 12px;
}
#railViewport {
  width: 100%;
  height: 100%;
  cursor: grab;
  overflow: hidden;
}
#railViewport:active { cursor: grabbing; }
#railInner { transform-origin: 0 0; }
.rr-node.hl, .rr-group.hl rect { stroke: #fbbf24 !important; stroke-width: 2.5 !important; }
.regex-span-hl { background: rgba(251, 191, 36, 0.25); }
</style>
</head>
<body>
<header>
  <h1>RegExRail — 交互式正则测试与铁路图</h1>
  <div class="regex-bar">
    <span class="delim">/</span>
    <div class="regex-input-wrap" id="regexWrap">
      <input id="regexInput" spellcheck="false" autocomplete="off" />
    </div>
    <span class="delim">/</span>
    <div class="flags" id="flagBar"></div>
  </div>
  <div class="err-msg" id="parseErr"></div>
  <div class="presets" id="presets"></div>
</header>
<main>
  <section class="editor-pane">
    <div class="editor-label">测试文本</div>
    <div class="test-editor">
      <motion-div id="highlightLayer"></motion-div>
      <textarea id="testText" spellcheck="false"></textarea>
    </div>
  </section>
  <aside class="side">
    <div class="tabs">
      <div class="tab active" data-tab="matches">匹配明细</div>
      <div class="tab" data-tab="replace">Replace</div>
    </div>
    <div class="tab-panel active" id="panelMatches"></div>
    <div class="tab-panel" id="panelReplace">
      <label style="font-size:12px;color:var(--muted)">替换字符串（支持 $1、$2、$&lt;name&gt;）</label>
      <input id="replaceInput" value="$&amp;" />
      <div id="replaceOut"></div>
    </div>
  </aside>
  <section class="bottom">
    <div class="explain-pane">
      <div style="font-size:12px;color:var(--muted);margin-bottom:8px">中文语法拆解</div>
      <div id="explainList"></div>
    </div>
    <div class="rail-wrap">
      <div class="rail-toolbar">
        <button type="button" id="btnResetView">重置视图</button>
        <button type="button" id="btnExportSvg">导出 SVG</button>
      </div>
      <div id="railViewport"><div id="railInner"></div></div>
    </div>
  </section>
</main>
<div class="tooltip" id="tooltip"></div>
<script>
${modules}

${app}
</script>
</body>
</html>`;

fs.writeFileSync(path.join(root, 'index.html'), html.replace('<motion-div', '<div').replace('motion-div>', 'div>'));
console.log('Built index.html');