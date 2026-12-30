const FLAG_DEFS = [
  { id: 'g', label: 'g 全局' },
  { id: 'i', label: 'i 忽略大小写' },
  { id: 'm', label: 'm 多行' },
  { id: 's', label: 's 点号通配换行' },
];

const state = {
  flags: { g: true, i: false, m: false, s: false },
  scale: 1,
  panX: 20,
  panY: 20,
  lastSvg: '',
};

const $ = (id) => document.getElementById(id);

function flagsString() {
  return FLAG_DEFS.filter((f) => state.flags[f.id])
    .map((f) => f.id)
    .join('');
}

function initFlags() {
  const bar = $('flagBar');
  FLAG_DEFS.forEach((f) => {
    const el = document.createElement('span');
    el.className = 'flag' + (state.flags[f.id] ? ' on' : '');
    el.textContent = f.id;
    el.title = f.label;
    el.dataset.flag = f.id;
    el.addEventListener('click', () => {
      state.flags[f.id] = !state.flags[f.id];
      el.classList.toggle('on', state.flags[f.id]);
      refresh();
    });
    bar.appendChild(el);
  });
}

function initPresets() {
  const box = $('presets');
  PRESETS.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = p.name;
    btn.addEventListener('click', () => loadPreset(p.id));
    box.appendChild(btn);
  });
}

function loadPreset(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  $('regexInput').value = p.pattern;
  state.flags = { g: false, i: false, m: false, s: false };
  for (const ch of p.flags) state.flags[ch] = true;
  document.querySelectorAll('.flag').forEach((el) => {
    el.classList.toggle('on', state.flags[el.dataset.flag]);
  });
  $('testText').value = p.sample;
  refresh();
}

function initTabs() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      const name = tab.dataset.tab;
      if (name === 'matches') $('panelMatches').classList.add('active');
      else $('panelReplace').classList.add('active');
    });
  });
}

function refresh() {
  const pattern = $('regexInput').value;
  const text = $('testText').value;
  const parseErr = $('parseErr');
  const wrap = $('regexWrap');
  wrap.classList.remove('error');
  parseErr.textContent = '';

  let astError = null;
  try {
    parseRegex(pattern);
  } catch (e) {
    astError = e;
    wrap.classList.add('error');
    parseErr.textContent =
      e instanceof ParseError ? `${e.message}` : `语法错误：${e.message}`;
  }

  const { re, error: compileErr } = tryCompile(pattern, flagsString());
  if (compileErr && !astError) {
    wrap.classList.add('error');
    parseErr.textContent = compileErr;
  }

  const matches = findAllMatches(re, text);
  renderHighlights(text, matches);
  renderMatchPanel(matches);
  renderReplace(re, text);

  if (!astError) {
    try {
      const { ast, source } = parseRegex(pattern);
      renderExplain(ast, source);
      const layout = layoutRailroad(ast);
      const svg = renderRailroadSVG(layout, { bg: '#0a0e13' });
      state.lastSvg = svg;
      $('railInner').innerHTML = svg;
      applyRailTransform();
      wireRailHover();
    } catch (e) {
      $('explainList').innerHTML = '';
      $('railInner').innerHTML = `<p style="padding:16px;color:#94a3b8">${e.message}</p>`;
    }
  } else {
    $('explainList').innerHTML = '';
    $('railInner').innerHTML = '';
  }
}

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderHighlights(text, matches) {
  const layer = $('highlightLayer');
  if (!matches.length) {
    layer.innerHTML = escapeHtml(text);
    return;
  }
  let html = '';
  let pos = 0;
  matches.forEach((m, i) => {
    if (m.index > pos) html += escapeHtml(text.slice(pos, m.index));
    const cls = `hl-match hl-${i % 4}`;
    const slice = escapeHtml(text.slice(m.index, m.end));
    html += `<span class="${cls}" data-mi="${i}">${slice}</span>`;
    pos = m.end;
  });
  if (pos < text.length) html += escapeHtml(text.slice(pos));
  layer.innerHTML = html;
  const tip = $('tooltip');
  layer.querySelectorAll('.hl-match').forEach((el) => {
    el.addEventListener('mouseenter', (ev) => {
      const mi = Number(el.dataset.mi);
      const m = matches[mi];
      const gs = m.groups
        .map((g) =>
          g.named ? `${g.index}: "${g.value}"` : `Group ${g.index}: "${g.value ?? ''}"`
        )
        .join('<br/>');
      tip.innerHTML = `<strong>Match ${mi}</strong><br/>[${m.index}, ${m.end})<br/>${gs || '无捕获组'}`;
      tip.style.display = 'block';
      moveTip(ev);
    });
    el.addEventListener('mousemove', moveTip);
    el.addEventListener('mouseleave', () => {
      tip.style.display = 'none';
    });
  });

  function moveTip(ev) {
    tip.style.left = ev.clientX + 12 + 'px';
    tip.style.top = ev.clientY + 12 + 'px';
  }
}

function renderMatchPanel(matches) {
  const panel = $('panelMatches');
  if (!matches.length) {
    panel.innerHTML = '<p style="color:var(--muted)">无匹配</p>';
    return;
  }
  panel.innerHTML = matches
    .map(
      (m, i) => `
    <div class="match-item">
      <div><span class="idx">Match ${i}</span> [${m.index}, ${m.end})</div>
      <div style="margin-top:4px;font-family:monospace">${escapeHtml(m.text)}</div>
      ${m.groups
        .map(
          (g) =>
            `<div class="group-line">${g.named ? `&lt;${g.index}&gt;` : `Group ${g.index}`}: ${escapeHtml(String(g.value ?? ''))}</div>`
        )
        .join('')}
    </div>`
    )
    .join('');
}

function renderReplace(re, text) {
  const rep = $('replaceInput').value;
  const { result, error } = applyReplace(re, text, rep);
  $('replaceOut').textContent = error ? error : result;
}

function renderExplain(ast, source) {
  const lines = explainAst(ast, source);
  const list = $('explainList');
  list.innerHTML = lines
    .map(
      (l) =>
        `<div class="explain-line" data-start="${l.start}" data-end="${l.end}" style="padding-left:${l.indent * 10}px">${escapeHtml(l.text)}</div>`
    )
    .join('');
  list.querySelectorAll('.explain-line').forEach((el) => {
    el.addEventListener('mouseenter', () => highlightSpan(Number(el.dataset.start), Number(el.dataset.end)));
    el.addEventListener('mouseleave', () => clearSpanHl());
  });
}

function highlightSpan(start, end) {
  clearSpanHl();
  document.querySelectorAll(`.rr-node[data-start="${start}"], .rr-group[data-start="${start}"]`).forEach((n) =>
    n.classList.add('hl')
  );
  const input = $('regexInput');
  input.classList.add('regex-span-hl');
}

function clearSpanHl() {
  document.querySelectorAll('.rr-node.hl, .rr-group.hl').forEach((n) => n.classList.remove('hl'));
  $('regexInput').classList.remove('regex-span-hl');
}

function wireRailHover() {
  document.querySelectorAll('.rr-node, .rr-group').forEach((node) => {
    node.addEventListener('mouseenter', () => {
      const s = node.getAttribute('data-start');
      const e = node.getAttribute('data-end');
      if (s === '' || e === '') return;
      document
        .querySelectorAll(`.explain-line[data-start="${s}"][data-end="${e}"]`)
        .forEach((l) => l.classList.add('active'));
      node.classList.add('hl');
    });
    node.addEventListener('mouseleave', () => {
      document.querySelectorAll('.explain-line.active').forEach((l) => l.classList.remove('active'));
      node.classList.remove('hl');
    });
  });
}

function applyRailTransform() {
  $('railInner').style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.scale})`;
}

function initRailViewport() {
  const vp = $('railViewport');
  let dragging = false;
  let lx, ly;
  vp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    state.scale = Math.min(3, Math.max(0.2, state.scale * delta));
    applyRailTransform();
  }, { passive: false });
  vp.addEventListener('mousedown', (e) => {
    dragging = true;
    lx = e.clientX;
    ly = e.clientY;
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    state.panX += e.clientX - lx;
    state.panY += e.clientY - ly;
    lx = e.clientX;
    ly = e.clientY;
    applyRailTransform();
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
  });
  $('btnResetView').addEventListener('click', () => {
    state.scale = 1;
    state.panX = 20;
    state.panY = 20;
    applyRailTransform();
  });
  $('btnExportSvg').addEventListener('click', () => {
    if (!state.lastSvg) return;
    const blob = new Blob([state.lastSvg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'regex-railroad.svg';
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

function syncScroll() {
  const ta = $('testText');
  const layer = $('highlightLayer');
  ta.addEventListener('scroll', () => {
    layer.scrollTop = ta.scrollTop;
    layer.scrollLeft = ta.scrollLeft;
  });
}

$('regexInput').addEventListener('input', refresh);
$('testText').addEventListener('input', refresh);
$('replaceInput').addEventListener('input', refresh);

initFlags();
initPresets();
initTabs();
initRailViewport();
syncScroll();
loadPreset(DEFAULT_PRESET_ID);