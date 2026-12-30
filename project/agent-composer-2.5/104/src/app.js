(() => {
  'use strict';
function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else node.setAttribute(k, v);
    }
    for (const c of children) {
      if (typeof c === 'string') node.appendChild(document.createTextNode(c));
      else if (c) node.appendChild(c);
    }
    return node;
  }

  function svgEl(tag, attrs = {}, text = null) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (text !== null) node.textContent = text;
    return node;
  }

/* =====================================================================
     DIALOG HELPER
     ===================================================================== */
  const infoDialog = document.getElementById('info-dialog');
  const dlgTitle = document.getElementById('dlg-title');
  const dlgBody = document.getElementById('dlg-body');
  document.getElementById('dlg-close').addEventListener('click', () => infoDialog.close());
  infoDialog.addEventListener('click', (e) => {
    if (e.target === infoDialog) infoDialog.close();
  });

  function openDialog(title, nodes) {
    dlgTitle.textContent = title;
    dlgBody.replaceChildren(...nodes);
    if (typeof infoDialog.showModal === 'function') infoDialog.showModal();
  }

  /* =====================================================================
     ACCESSIBLE TAB CONTROLLER (hidden="until-found" + arrow keys)
     ===================================================================== */
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

  function selectTab(targetTab, moveFocus = false) {
    tabs.forEach((tab, idx) => {
      const active = tab === targetTab;
      tab.setAttribute('aria-selected', String(active));
      tab.setAttribute('tabindex', active ? '0' : '-1');
      if (active) {
        panels[idx].removeAttribute('hidden');
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } else {
        panels[idx].setAttribute('hidden', 'until-found');
      }
    });
    if (moveFocus) targetTab.focus();
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        selectTab(tabs[nextIdx], true);
      }
    });
  });

  panels.forEach((panel, idx) => {
    panel.addEventListener('beforematch', () => selectTab(tabs[idx]));
  });

  /* =====================================================================
     MODULE 1: DIFFIE-HELLMAN KEY EXCHANGE LAB
     ===================================================================== */
  const DH_PRESETS = [
    { name: 'p = 23, g = 5', p: 23n, g: 5n, defA: 6n, defB: 15n, sliderMax: 21, diffLabel: '极易（≤21 步遍历）', diffPct: 8, diffColor: '#10b981', crackable: true },
    { name: 'p = 97, g = 5', p: 97n, g: 5n, defA: 36n, defB: 58n, sliderMax: 95, diffLabel: '极易（≤95 步遍历）', diffPct: 16, diffColor: '#10b981', crackable: true },
    { name: 'p = 1009, g = 11', p: 1009n, g: 11n, defA: 317n, defB: 742n, sliderMax: 1007, diffLabel: '容易（≤1,007 步）', diffPct: 28, diffColor: '#84cc16', crackable: true },
    { name: 'p = 65537, g = 3', p: 65537n, g: 3n, defA: 24193n, defB: 48911n, sliderMax: 65535, diffLabel: '较易（CPU <5ms）', diffPct: 44, diffColor: '#f59e0b', crackable: true },
    { name: 'p = 104729, g = 12', p: 104729n, g: 12n, defA: 41827n, defB: 83919n, sliderMax: 104727, diffLabel: '弱（约 10^5 步）', diffPct: 58, diffColor: '#f97316', crackable: true },
    { name: 'p = 2^61−1, g = 37', p: 2305843009213693951n, g: 37n, defA: 98765432101234567n, defB: 1234567890987654321n, sliderMax: 999999, diffLabel: '天文级（~2^60 步）', diffPct: 98, diffColor: '#ef4444', crackable: false }
  ];

  const dhState = {
    presetIdx: 0,
    a: 6n,
    b: 15n,
    phase: 4, // 1..4
    animTimer: null,
    packetProgress: 1
  };

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function rgbHex([r, g, b]) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  }

  function mixRgb(colors) {
    const n = colors.length;
    let r = 0, g = 0, b = 0;
    for (const c of colors) {
      r += c[0]; g += c[1]; b += c[2];
    }
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  }

  function getDhColors(p, g, a, b) {
    const baseHue = 46 + Number(g % 7n) * 2;
    const aliceHue = 342 + Number(a % 26n);
    const bobHue = 194 + Number(b % 28n);
    const cG = hslToRgb(baseHue, 92, 57);
    const cA = hslToRgb(aliceHue, 86, 56);
    const cB = hslToRgb(bobHue, 84, 54);
    const mixA = mixRgb([cG, cA]);
    const mixB = mixRgb([cG, cB]);
    // Commutative 3-paint blend: (g + a) + b === (g + b) + a
    const shared = mixRgb([cG, cA, cB]);
    return {
      g: rgbHex(cG),
      a: rgbHex(cA),
      b: rgbHex(cB),
      A: rgbHex(mixA),
      B: rgbHex(mixB),
      K: rgbHex(shared)
    };
  }

  function drawFlaskSvg(svg, cfg) {
    svg.replaceChildren();
    const defs = svgEl('defs');
    const gradTop = svgEl('linearGradient', { id: cfg.idPrefix + '-glass', x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
    gradTop.appendChild(svgEl('stop', { offset: '0%', 'stop-color': 'rgba(255,255,255,0.22)' }));
    gradTop.appendChild(svgEl('stop', { offset: '30%', 'stop-color': 'rgba(255,255,255,0.04)' }));
    gradTop.appendChild(svgEl('stop', { offset: '100%', 'stop-color': 'rgba(255,255,255,0.12)' }));
    defs.appendChild(gradTop);
    svg.appendChild(defs);

    // Helper for small beaker
    function addBeaker(cx, yTop, w, h, color, label, sub, dim = false) {
      const g = svgEl('g', { opacity: dim ? 0.35 : 1 });
      const x = cx - w / 2;
      const liqY = yTop + h * 0.38;
      // Liquid
      g.appendChild(svgEl('rect', {
        x: x + 3, y: liqY, width: w - 6, height: yTop + h - liqY - 2, rx: 4,
        fill: color
      }));
      // Meniscus
      g.appendChild(svgEl('ellipse', {
        cx, cy: liqY, rx: (w - 6) / 2, ry: 4,
        fill: 'rgba(255,255,255,0.28)'
      }));
      // Glass outline
      g.appendChild(svgEl('path', {
        d: `M${x - 2} ${yTop} L${x + 2} ${yTop + 4} L${x + 2} ${yTop + h - 4} Q${x + 2} ${yTop + h} ${x + 8} ${yTop + h} L${x + w - 8} ${yTop + h} Q${x + w - 2} ${yTop + h} ${x + w - 2} ${yTop + h - 4} L${x + w - 2} ${yTop + 4} L${x + w + 2} ${yTop}`,
        fill: `url(#${cfg.idPrefix}-glass)`,
        stroke: 'rgba(203,213,225,0.65)',
        'stroke-width': 1.6
      }));
      // Label
      g.appendChild(svgEl('text', {
        x: cx, y: yTop - 7, 'text-anchor': 'middle', fill: '#e2e8f0',
        'font-size': 11, 'font-weight': 700
      }, label));
      g.appendChild(svgEl('text', {
        x: cx, y: yTop + h + 13, 'text-anchor': 'middle', fill: '#94a3b8',
        'font-size': 10, 'font-family': 'ui-monospace, monospace'
      }, sub));
      svg.appendChild(g);
    }

    // Helper for Erlenmeyer mixed flask
    function addErlenmeyer(cx, yTop, color, label, sub, dim = false, glow = false) {
      const g = svgEl('g', { opacity: dim ? 0.3 : 1 });
      if (glow) {
        g.appendChild(svgEl('circle', { cx, cy: yTop + 56, r: 39, fill: color, opacity: 0.22 }));
      }
      const neckL = cx - 10, neckR = cx + 10;
      const bodyL = cx - 32, bodyR = cx + 32;
      const botY = yTop + 82;
      const liqY = yTop + 42;
      const liqL = cx - 18, liqR = cx + 18;
      // Liquid polygon
      g.appendChild(svgEl('path', {
        d: `M${liqL} ${liqY} L${bodyL + 3} ${botY - 6} Q${bodyL + 4} ${botY - 1} ${bodyL + 11} ${botY - 1} L${bodyR - 11} ${botY - 1} Q${bodyR - 4} ${botY - 1} ${bodyR - 3} ${botY - 6} L${liqR} ${liqY} Z`,
        fill: color
      }));
      g.appendChild(svgEl('ellipse', {
        cx, cy: liqY, rx: 18, ry: 3.5, fill: 'rgba(255,255,255,0.28)'
      }));
      // Bubbles
      g.appendChild(svgEl('circle', { cx: cx - 7, cy: yTop + 62, r: 2.3, fill: 'rgba(255,255,255,0.45)' }));
      g.appendChild(svgEl('circle', { cx: cx + 9, cy: yTop + 54, r: 1.7, fill: 'rgba(255,255,255,0.4)' }));
      g.appendChild(svgEl('circle', { cx: cx + 2, cy: yTop + 70, r: 2, fill: 'rgba(255,255,255,0.3)' }));
      // Glass outline
      g.appendChild(svgEl('path', {
        d: `M${neckL - 3} ${yTop} L${neckL} ${yTop + 4} L${neckL} ${yTop + 26} L${bodyL} ${botY - 6} Q${bodyL} ${botY} ${bodyL + 10} ${botY} L${bodyR - 10} ${botY} Q${bodyR} ${botY} ${bodyR} ${botY - 6} L${neckR} ${yTop + 26} L${neckR} ${yTop + 4} L${neckR + 3} ${yTop}`,
        fill: `url(#${cfg.idPrefix}-glass)`,
        stroke: glow ? '#6ee7b7' : 'rgba(203,213,225,0.75)',
        'stroke-width': glow ? 2 : 1.7
      }));
      g.appendChild(svgEl('text', {
        x: cx, y: yTop - 7, 'text-anchor': 'middle', fill: glow ? '#6ee7b7' : '#e2e8f0',
        'font-size': 11, 'font-weight': 700
      }, label));
      g.appendChild(svgEl('text', {
        x: cx, y: botY + 14, 'text-anchor': 'middle', fill: glow ? '#a7f3d0' : '#94a3b8',
        'font-size': 10, 'font-family': 'ui-monospace, monospace'
      }, sub));
      svg.appendChild(g);
    }

    // Row 1: Public g + Secret -> Own Public Mix
    addBeaker(44, 24, 42, 46, cfg.cG, '公开色 g', `g=${cfg.g}`);
    svg.appendChild(svgEl('text', { x: 83, y: 52, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 18, 'font-weight': 700 }, '+'));
    addBeaker(122, 24, 42, 46, cfg.cPriv, `私钥色 ${cfg.privName}`, `${cfg.privName}=${cfg.privShort}`);
    svg.appendChild(svgEl('path', {
      d: 'M156 47 L190 47', stroke: cfg.accent, 'stroke-width': 2.2,
      'marker-end': 'none', opacity: dhState.phase >= 2 ? 1 : 0.3
    }));
    svg.appendChild(svgEl('polygon', {
      points: '190,42 199,47 190,52', fill: cfg.accent, opacity: dhState.phase >= 2 ? 1 : 0.3
    }));
    addErlenmeyer(262, 14, cfg.cPub, `公开混色 ${cfg.pubName}`, `${cfg.pubName}=${cfg.pubShort}`, dhState.phase < 2, false);

    // Row 2: Received Peer Public Mix + Own Secret -> Final Shared Secret K
    svg.appendChild(svgEl('line', {
      x1: 16, y1: 118, x2: 324, y2: 118, stroke: 'rgba(148,163,184,0.2)', 'stroke-dasharray': '4 4'
    }));

    addBeaker(44, 150, 42, 46, cfg.cPeerPub, `收到 ${cfg.peerName}`, `${cfg.peerName}=${cfg.peerShort}`, dhState.phase < 3);
    svg.appendChild(svgEl('text', { x: 83, y: 178, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 18, 'font-weight': 700, opacity: dhState.phase >= 3 ? 1 : 0.35 }, '+'));
    addBeaker(122, 150, 42, 46, cfg.cPriv, `私钥色 ${cfg.privName}`, `${cfg.privName}=${cfg.privShort}`, dhState.phase < 3);
    svg.appendChild(svgEl('path', {
      d: 'M156 173 L190 173', stroke: '#10b981', 'stroke-width': 2.2, opacity: dhState.phase >= 4 ? 1 : 0.3
    }));
    svg.appendChild(svgEl('polygon', {
      points: '190,168 199,173 190,178', fill: '#10b981', opacity: dhState.phase >= 4 ? 1 : 0.3
    }));
    addErlenmeyer(262, 136, cfg.cShared, `共享密钥 ${cfg.kName}`, `K=${cfg.kShort}`, dhState.phase < 4, dhState.phase >= 4);
  }

  function drawDhChannelSvg(svg, colors, A, B, progress) {
    svg.replaceChildren();
    // Endpoints
    svg.appendChild(svgEl('text', { x: 20, y: 18, fill: '#38bdf8', 'font-size': 11, 'font-weight': 700 }, 'Alice'));
    svg.appendChild(svgEl('text', { x: 276, y: 18, 'text-anchor': 'end', fill: '#818cf8', 'font-size': 11, 'font-weight': 700 }, 'Bob'));
    svg.appendChild(svgEl('line', { x1: 20, y1: 24, x2: 20, y2: 120, stroke: 'rgba(56,189,248,0.4)', 'stroke-width': 2 }));
    svg.appendChild(svgEl('line', { x1: 276, y1: 24, x2: 276, y2: 120, stroke: 'rgba(129,140,248,0.4)', 'stroke-width': 2 }));

    // Track 1: A (Alice -> Bob)
    svg.appendChild(svgEl('line', { x1: 20, y1: 48, x2: 272, y2: 48, stroke: 'rgba(253,186,116,0.4)', 'stroke-width': 2, 'stroke-dasharray': '5 4' }));
    svg.appendChild(svgEl('polygon', { points: '268,43 276,48 268,53', fill: '#fdba74' }));

    // Track 2: B (Bob -> Alice)
    svg.appendChild(svgEl('line', { x1: 276, y1: 94, x2: 24, y2: 94, stroke: 'rgba(94,234,212,0.4)', 'stroke-width': 2, 'stroke-dasharray': '5 4' }));
    svg.appendChild(svgEl('polygon', { points: '28,89 20,94 28,99', fill: '#5eead4' }));

    // Eve intercept lines
    svg.appendChild(svgEl('path', {
      d: 'M148 48 L148 122 M148 94 L148 122', stroke: 'rgba(245,158,11,0.45)', 'stroke-width': 1.5, 'stroke-dasharray': '3 3'
    }));
    svg.appendChild(svgEl('circle', { cx: 148, cy: 48, r: 3.5, fill: '#f59e0b' }));
    svg.appendChild(svgEl('circle', { cx: 148, cy: 94, r: 3.5, fill: '#f59e0b' }));

    if (dhState.phase >= 3) {
      const p = Math.max(0, Math.min(1, progress));
      const aLbl = `A=${formatBigIntSvg(A, 8)}`;
      const bLbl = `B=${formatBigIntSvg(B, 8)}`;
      const pillW = Math.max(88, Math.max(aLbl.length, bLbl.length) * 7.8 + 30);
      const minX = 24 + pillW / 2;
      const maxX = 272 - pillW / 2;

      // Packet A
      const ax = minX + (maxX - minX) * p;
      const gA = svgEl('g');
      gA.appendChild(svgEl('rect', { x: ax - pillW / 2, y: 36, width: pillW, height: 24, rx: 12, fill: '#141f36', stroke: colors.A, 'stroke-width': 1.8 }));
      gA.appendChild(svgEl('circle', { cx: ax - pillW / 2 + 13, cy: 48, r: 5.5, fill: colors.A }));
      gA.appendChild(svgEl('text', { x: ax + 7, y: 52, 'text-anchor': 'middle', fill: '#fef3c7', 'font-size': 10.5, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, aLbl));
      svg.appendChild(gA);

      // Packet B
      const bx = maxX - (maxX - minX) * p;
      const gB = svgEl('g');
      gB.appendChild(svgEl('rect', { x: bx - pillW / 2, y: 82, width: pillW, height: 24, rx: 12, fill: '#141f36', stroke: colors.B, 'stroke-width': 1.8 }));
      gB.appendChild(svgEl('circle', { cx: bx - pillW / 2 + 13, cy: 94, r: 5.5, fill: colors.B }));
      gB.appendChild(svgEl('text', { x: bx + 7, y: 98, 'text-anchor': 'middle', fill: '#ccfbf1', 'font-size': 10.5, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, bLbl));
      svg.appendChild(gB);
    } else {
      svg.appendChild(svgEl('text', { x: 148, y: 74, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 11 }, '等待双方计算并发送公钥…'));
    }

    svg.appendChild(svgEl('text', { x: 148, y: 129, 'text-anchor': 'middle', fill: '#f59e0b', 'font-size': 9.5, 'font-weight': 700 }, '▼ Eve 实时窃听副本'));
  }

  function renderDh() {
    const preset = DH_PRESETS[dhState.presetIdx];
    const p = preset.p, g = preset.g;
    const maxPriv = p - 2n;
    if (dhState.a < 1n) dhState.a = 1n;
    if (dhState.a > maxPriv) dhState.a = maxPriv;
    if (dhState.b < 1n) dhState.b = 1n;
    if (dhState.b > maxPriv) dhState.b = maxPriv;

    const A = modPow(g, dhState.a, p);
    const B = modPow(g, dhState.b, p);
    const KA = modPow(B, dhState.a, p);
    const KB = modPow(A, dhState.b, p);
    const colors = getDhColors(p, g, dhState.a, dhState.b);

    // Sync sliders / inputs
    const aRange = document.getElementById('dh-a-range');
    const bRange = document.getElementById('dh-b-range');
    aRange.max = preset.sliderMax;
    bRange.max = preset.sliderMax;
    aRange.value = dhState.a <= BigInt(preset.sliderMax) ? dhState.a.toString() : String(preset.sliderMax);
    bRange.value = dhState.b <= BigInt(preset.sliderMax) ? dhState.b.toString() : String(preset.sliderMax);
    document.getElementById('dh-a-input').value = dhState.a.toString();
    document.getElementById('dh-b-input').value = dhState.b.toString();

    // Update math cards
    document.getElementById('dh-swatch-A').style.background = colors.A;
    document.getElementById('dh-swatch-B').style.background = colors.B;
    document.getElementById('dh-swatch-KA').style.background = colors.K;
    document.getElementById('dh-swatch-KB').style.background = colors.K;
    document.getElementById('dh-bar-swatch-a').style.background = colors.K;
    document.getElementById('dh-bar-swatch-b').style.background = colors.K;

    document.getElementById('dh-val-A').textContent = formatBigIntShort(A, 22);
    document.getElementById('dh-expr-A').textContent = `${g}^${formatBigIntShort(dhState.a, 8)} mod ${formatBigIntShort(p, 8)}`;
    document.getElementById('dh-val-B').textContent = formatBigIntShort(B, 22);
    document.getElementById('dh-expr-B').textContent = `${g}^${formatBigIntShort(dhState.b, 8)} mod ${formatBigIntShort(p, 8)}`;
    document.getElementById('dh-val-KA').textContent = formatBigIntShort(KA, 22);
    document.getElementById('dh-expr-KA').textContent = `${formatBigIntShort(B, 8)}^${formatBigIntShort(dhState.a, 8)} mod ${formatBigIntShort(p, 8)}`;
    document.getElementById('dh-val-KB').textContent = formatBigIntShort(KB, 22);
    document.getElementById('dh-expr-KB').textContent = `${formatBigIntShort(A, 8)}^${formatBigIntShort(dhState.b, 8)} mod ${formatBigIntShort(p, 8)}`;

    document.getElementById('dh-bar-ka').textContent = KA.toString();
    document.getElementById('dh-bar-kb').textContent = KB.toString();
    const matchPill = document.getElementById('dh-match-pill');
    if (KA === KB) {
      matchPill.textContent = '✓ K_A === K_B 完全一致';
    } else {
      matchPill.textContent = '✗ 不一致';
    }
    const derived = sha256Hex(`DH|p=${p}|g=${g}|K=${KA}`).slice(0, 16);
    document.getElementById('dh-derived-key').textContent = derived;

    // Eve panel
    document.getElementById('eve-p').textContent = formatBigIntShort(p, 20);
    document.getElementById('eve-g').textContent = g.toString();
    document.getElementById('eve-A').textContent = formatBigIntShort(A, 20);
    document.getElementById('eve-B').textContent = formatBigIntShort(B, 20);
    document.getElementById('eve-diff-lbl').textContent = preset.diffLabel;
    const fill = document.getElementById('eve-crack-fill');
    fill.style.inlineSize = preset.diffPct + '%';
    fill.style.background = preset.diffColor;

    // Step pills
    document.querySelectorAll('[data-dh-step]').forEach(pill => {
      const s = Number(pill.getAttribute('data-dh-step'));
      pill.classList.toggle('active', s === dhState.phase);
      pill.classList.toggle('done', s < dhState.phase);
    });
    const statusMap = {
      1: '准备公开参数 p, g',
      2: '正在混合公钥 A / B',
      3: '正在公开信道传输…',
      4: '已交换 A 与 B'
    };
    document.getElementById('dh-channel-status').textContent = statusMap[dhState.phase];

    // Draw SVGs
    drawFlaskSvg(document.getElementById('dh-svg-alice'), {
      idPrefix: 'alice', accent: '#38bdf8', g: g.toString(),
      privName: 'a', privShort: formatBigIntSvg(dhState.a, 6),
      pubName: 'A', pubShort: formatBigIntSvg(A, 6),
      peerName: 'B', peerShort: formatBigIntSvg(B, 6),
      kName: 'K_A', kShort: formatBigIntSvg(KA, 7),
      cG: colors.g, cPriv: colors.a, cPub: colors.A, cPeerPub: colors.B, cShared: colors.K
    });
    drawFlaskSvg(document.getElementById('dh-svg-bob'), {
      idPrefix: 'bob', accent: '#818cf8', g: g.toString(),
      privName: 'b', privShort: formatBigIntSvg(dhState.b, 6),
      pubName: 'B', pubShort: formatBigIntSvg(B, 6),
      peerName: 'A', peerShort: formatBigIntSvg(A, 6),
      kName: 'K_B', kShort: formatBigIntSvg(KB, 7),
      cG: colors.g, cPriv: colors.b, cPub: colors.B, cPeerPub: colors.A, cShared: colors.K
    });
    drawDhChannelSvg(document.getElementById('dh-svg-channel'), colors, A, B, dhState.packetProgress);
  }

  function resetEveCrackBox() {
    document.getElementById('eve-secret').textContent = '🔒 未知';
    document.getElementById('eve-crack-out').textContent = 'Eve 仅能看到 p, g, A, B。点击按钮可实测遍历求解 g^a ≡ A (mod p) 所需步数，对比大素数安全性。';
  }

  function playDhAnimation() {
    if (dhState.animTimer) clearInterval(dhState.animTimer);
    dhState.phase = 1;
    dhState.packetProgress = 0;
    renderDh();
    setTimeout(() => { dhState.phase = 2; renderDh(); }, 450);
    setTimeout(() => {
      dhState.phase = 3;
      const start = performance.now();
      const duration = 950;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        dhState.packetProgress = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        renderDh();
        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          dhState.phase = 4;
          renderDh();
        }
      };
      requestAnimationFrame(tick);
    }, 950);
  }

  document.getElementById('dh-preset').addEventListener('change', (e) => {
    dhState.presetIdx = Number(e.target.value);
    const preset = DH_PRESETS[dhState.presetIdx];
    dhState.a = preset.defA;
    dhState.b = preset.defB;
    dhState.phase = 4;
    dhState.packetProgress = 1;
    resetEveCrackBox();
    renderDh();
  });

  document.getElementById('dh-a-range').addEventListener('input', (e) => {
    dhState.a = BigInt(e.target.value);
    dhState.phase = 4; dhState.packetProgress = 1;
    resetEveCrackBox();
    renderDh();
  });
  document.getElementById('dh-b-range').addEventListener('input', (e) => {
    dhState.b = BigInt(e.target.value);
    dhState.phase = 4; dhState.packetProgress = 1;
    resetEveCrackBox();
    renderDh();
  });

  function parseBigInput(raw, fallback, maxVal) {
    const clean = raw.replace(/[^0-9]/g, '');
    if (!clean) return fallback;
    try {
      let v = BigInt(clean);
      if (v < 1n) v = 1n;
      if (v > maxVal) v = maxVal;
      return v;
    } catch {
      return fallback;
    }
  }

  document.getElementById('dh-a-input').addEventListener('change', (e) => {
    dhState.a = parseBigInput(e.target.value, dhState.a, DH_PRESETS[dhState.presetIdx].p - 2n);
    dhState.phase = 4; dhState.packetProgress = 1;
    resetEveCrackBox();
    renderDh();
  });
  document.getElementById('dh-b-input').addEventListener('change', (e) => {
    dhState.b = parseBigInput(e.target.value, dhState.b, DH_PRESETS[dhState.presetIdx].p - 2n);
    dhState.phase = 4; dhState.packetProgress = 1;
    resetEveCrackBox();
    renderDh();
  });

  document.getElementById('dh-random').addEventListener('click', () => {
    const preset = DH_PRESETS[dhState.presetIdx];
    const randBig = (max) => {
      if (max <= 1000000n) return BigInt(1 + Math.floor(Math.random() * Number(max - 1n)));
      const buf = new Uint32Array(2);
      crypto.getRandomValues(buf);
      const val = ((BigInt(buf[0]) << 30n) | BigInt(buf[1])) % (max - 2n) + 2n;
      return val;
    };
    dhState.a = randBig(preset.p - 2n);
    dhState.b = randBig(preset.p - 2n);
    dhState.phase = 4; dhState.packetProgress = 1;
    resetEveCrackBox();
    renderDh();
  });

  document.getElementById('dh-play').addEventListener('click', playDhAnimation);

  document.getElementById('dh-crack-btn').addEventListener('click', () => {
    const preset = DH_PRESETS[dhState.presetIdx];
    const out = document.getElementById('eve-crack-out');
    const sec = document.getElementById('eve-secret');
    const p = preset.p, g = preset.g;
    const A = modPow(g, dhState.a, p);
    const B = modPow(g, dhState.b, p);
    if (!preset.crackable) {
      sec.textContent = '🛡️ 算力不可行';
      out.textContent = `对于 p = 2^61−1，离散对数空间高达 ~2.3×10^18。单核暴力遍历需数十年，真实 TLS 1.3 使用 256 位椭圆曲线 X25519（约 2^128 安全强度），宇宙寿命内也无法穷举！`;
      return;
    }
    const t0 = performance.now();
    let cur = 1n;
    let foundA = null;
    for (let x = 1n; x < p; x++) {
      cur = (cur * g) % p;
      if (cur === A) { foundA = x; break; }
    }
    const dt = (performance.now() - t0).toFixed(2);
    if (foundA !== null) {
      const crackedK = modPow(B, foundA, p);
      sec.textContent = `⚠ 破解成功: a=${foundA}, K=${crackedK}`;
      out.textContent = `小素数不安全！Eve 遍历 ${foundA} 次（耗时 ${dt} ms）就反推出了私钥 a=${foundA}，并算出共享密钥 K = ${B}^${foundA} mod ${p} = ${crackedK}。请切换到 2^61−1 对比！`;
    }
  });

  document.getElementById('dh-trace-btn').addEventListener('click', () => {
    const preset = DH_PRESETS[dhState.presetIdx];
    const trace = [];
    const A = modPow(preset.g, dhState.a, preset.p, trace);
    const lines = [
      `计算 A = g^a mod p = ${preset.g}^${dhState.a} mod ${preset.p} = ${A}`,
      `指数二进制长度: ${dhState.a.toString(2).length} bits（平方-乘仅需 ${dhState.a.toString(2).length} 次循环！）`,
      `---`,
      ...trace.map(t => `Step ${String(t.step).padStart(2, ' ')} | bit=${t.bit} | base=${formatBigIntShort(t.base, 14)} | res: ${formatBigIntShort(t.before, 14)} → ${formatBigIntShort(t.after, 14)}`)
    ];
    openDialog('BigInt 平方-乘（Square-and-Multiply）模幂轨迹', [
      el('p', { style: { margin: '0', fontSize: '12px', color: 'var(--text-2)' }, text: '即使指数高达 61 位甚至 2048 位，快速模幂算法也只需 O(log₂ a) 次乘法与取模，而逆向求解离散对数却极其困难（单向陷门函数）。' }),
      el('pre', { class: 'dlg-pre', text: lines.join('\n') })
    ]);
  });

  /* =====================================================================
     MODULE 2: PURE JS SHA-256 & AVALANCHE EFFECT
     ===================================================================== */
  const SHA_VECTORS = [
    { label: '空字符串 ""', input: '', expected: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
    { label: '"abc"', input: 'abc', expected: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' },
    { label: 'The quick brown fox...', input: 'The quick brown fox jumps over the lazy dog', expected: 'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592' }
  ];

  const SHA_PRESETS = {
    hello: ['Hello, Crypto!', 'Hello, Crypto.'],
    amount: ['Alice -> Bob: 100', 'Alice -> Bob: 101'],
    empty: ['', ' '],
    abc: ['abc', 'abd'],
    zh: ['现代密码学交互实验室', '现代密码学交互实验窒']
  };

  const shaState = {
    mode: 'diff',
    lastFlippedMask: new Uint8Array(256)
  };

  function runShaSelfTest() {
    let pass = 0;
    const results = SHA_VECTORS.map(v => {
      const got = sha256Hex(v.input);
      const ok = got === v.expected;
      if (ok) pass++;
      return { ...v, got, ok };
    });
    const btn = document.getElementById('sha-selftest-btn');
    btn.textContent = pass === SHA_VECTORS.length ? `✓ FIPS 180-4 自检 ${pass}/${SHA_VECTORS.length}` : `✗ 自检异常 ${pass}/${SHA_VECTORS.length}`;
    return results;
  }

  function hexToBits(bytes) {
    const bits = new Uint8Array(256);
    for (let i = 0; i < 32; i++) {
      for (let b = 0; b < 8; b++) {
        bits[i * 8 + b] = (bytes[i] >> (7 - b)) & 1;
      }
    }
    return bits;
  }

  function computeInputBitDiff(strA, strB) {
    const a = UTF8.encode(strA);
    const b = UTF8.encode(strB);
    const maxLen = Math.max(a.length, b.length);
    let diffBits = 0;
    let firstIdx = -1;
    for (let i = 0; i < maxLen; i++) {
      const ba = i < a.length ? a[i] : 0;
      const bb = i < b.length ? b[i] : 0;
      let x = ba ^ bb;
      if (i >= a.length || i >= b.length) x = 0xff ^ 0; // count length diff byte
      if ((i >= a.length || i >= b.length) && firstIdx < 0) firstIdx = i;
      if (ba !== bb && firstIdx < 0) firstIdx = i;
      let v = ba ^ bb;
      while (v) { diffBits += v & 1; v >>= 1; }
    }
    if (a.length !== b.length) {
      return { diffBits: Math.max(diffBits, Math.abs(a.length - b.length)), lenA: a.length, lenB: b.length, firstIdx, a, b, isLenDiff: true };
    }
    return { diffBits, lenA: a.length, lenB: b.length, firstIdx, a, b, isLenDiff: false };
  }

  function renderDigestWords(container, hex, refHex = null) {
    container.replaceChildren();
    for (let w = 0; w < 8; w++) {
      const wordEl = el('div', { class: 'digest-word', title: `H${w}` });
      for (let i = 0; i < 8; i++) {
        const idx = w * 8 + i;
        const ch = hex[idx];
        const changed = refHex && ch !== refHex[idx];
        wordEl.appendChild(el('span', { class: changed ? 'nib-diff' : 'nib-same', text: ch }));
      }
      container.appendChild(wordEl);
    }
  }

  function buildBitGrid(bitsA, bitsB, viewType, pulseNew = false) {
    const grid = el('div', { class: 'bit-grid', role: 'grid', 'aria-label': `256 位 SHA-256 比特矩阵 (${viewType})` });
    const hoverLbl = document.getElementById('sha-hover-info');
    for (let i = 0; i < 256; i++) {
      const ba = bitsA[i], bb = bitsB[i];
      const flipped = ba !== bb;
      let cls = 'bit-cell ';
      let text = '';
      if (viewType === 'diff') {
        if (flipped) {
          cls += ba === 0 ? 'flip-01' : 'flip-10';
          text = ba === 0 ? '1' : '0';
          if (pulseNew && shaState.lastFlippedMask[i] === 0) cls += ' pulse';
        } else {
          cls += ba === 1 ? 'same-1' : 'same-0';
          text = String(ba);
        }
      } else if (viewType === 'a') {
        cls += ba === 1 ? 'same-1' : 'same-0';
        text = String(ba);
      } else {
        if (flipped) {
          cls += ba === 0 ? 'flip-01' : 'flip-10';
        } else {
          cls += bb === 1 ? 'same-1' : 'same-0';
        }
        text = String(bb);
      }
      const cell = el('div', {
        class: cls,
        text,
        role: 'gridcell',
        title: `Bit #${i} (H${Math.floor(i / 32)}, Byte ${Math.floor(i / 8)}): A=${ba}, B=${bb}${flipped ? ' [已翻转]' : ''}`
      });
      cell.addEventListener('mouseenter', () => {
        hoverLbl.textContent = `Bit #${i} · H${Math.floor(i / 32)} · Byte ${Math.floor(i / 8)} · A=${ba} → B=${bb}${flipped ? ' [翻转!]' : ''}`;
      });
      grid.appendChild(cell);
    }
    return grid;
  }

  function renderSha(pulse = false) {
    const strA = document.getElementById('sha-input-a').value;
    const strB = document.getElementById('sha-input-b').value;
    const bytesA = UTF8.encode(strA);
    const bytesB = UTF8.encode(strB);
    const dA = sha256Bytes(bytesA);
    const dB = sha256Bytes(bytesB);
    const hexA = bytesToHex(dA);
    const hexB = bytesToHex(dB);
    const bitsA = hexToBits(dA);
    const bitsB = hexToBits(dB);

    const blocksA = Math.ceil((bytesA.length + 9) / 64);
    const blocksB = Math.ceil((bytesB.length + 9) / 64);
    document.getElementById('sha-meta-a').textContent = `${bytesA.length} B · ${blocksA} × 512b 分组`;
    document.getElementById('sha-meta-b').textContent = `${bytesB.length} B · ${blocksB} × 512b 分组`;

    renderDigestWords(document.getElementById('sha-digest-a'), hexA, null);
    renderDigestWords(document.getElementById('sha-digest-b'), hexB, hexA);

    // Input diff summary
    const idiff = computeInputBitDiff(strA, strB);
    const diffText = document.getElementById('sha-input-diff-text');
    const diffBadge = document.getElementById('sha-input-diff-bits');
    if (strA === strB) {
      diffText.textContent = '两段输入完全相同 — 哈希输出 0 比特差异（确定性）';
      diffBadge.textContent = '输入差 0 bit';
      diffBadge.className = 'badge badge-emerald';
    } else if (idiff.isLenDiff) {
      diffText.textContent = `字节长度不同：A=${idiff.lenA} B vs B=${idiff.lenB} B（首个差异字节 #${idiff.firstIdx}）`;
      diffBadge.textContent = `输入差 ${idiff.diffBits} bit+长度`;
      diffBadge.className = 'badge badge-amber';
    } else {
      const ba = idiff.a[idiff.firstIdx], bb = idiff.b[idiff.firstIdx];
      diffText.textContent = `字节 #${idiff.firstIdx}: 0x${ba.toString(16).padStart(2, '0')} (${ba.toString(2).padStart(8, '0')}) → 0x${bb.toString(16).padStart(2, '0')} (${bb.toString(2).padStart(8, '0')})`;
      diffBadge.textContent = `输入差 ${idiff.diffBits} bit`;
      diffBadge.className = 'badge badge-amber';
    }

    // Avalanche metrics
    let flipped = 0;
    const perWord = new Array(8).fill(0);
    const newMask = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      if (bitsA[i] !== bitsB[i]) {
        flipped++;
        perWord[Math.floor(i / 32)]++;
        newMask[i] = 1;
      }
    }
    let hexDiff = 0;
    for (let i = 0; i < 64; i++) if (hexA[i] !== hexB[i]) hexDiff++;
    let byteDiff = 0;
    for (let i = 0; i < 32; i++) if (dA[i] !== dB[i]) byteDiff++;

    const pct = (flipped / 256) * 100;
    document.getElementById('sha-flip-count').textContent = `${flipped} / 256`;
    document.getElementById('sha-flip-pct').textContent = `${pct.toFixed(1)}%`;
    document.getElementById('sha-gauge-marker').style.insetInlineStart = `${pct}%`;
    document.getElementById('sha-stat-hex').textContent = `${hexDiff} / 64`;
    document.getElementById('sha-stat-byte').textContent = `${byteDiff} / 32`;
    document.getElementById('sha-stat-amp').textContent = idiff.diffBits > 0 ? `${(flipped / idiff.diffBits).toFixed(1)}×` : '—';

    const evalBadge = document.getElementById('sha-eval-badge');
    if (flipped === 0) {
      evalBadge.textContent = '完全相同（确定性验证）';
      evalBadge.className = 'badge badge-cyan';
    } else if (pct >= 42 && pct <= 58) {
      evalBadge.textContent = '理想雪崩区间 ~50%';
      evalBadge.className = 'badge badge-emerald';
    } else {
      evalBadge.textContent = '显著雪崩扩散';
      evalBadge.className = 'badge badge-amber';
    }

    // Word distribution bars
    const wb = document.getElementById('sha-word-bars');
    wb.replaceChildren();
    perWord.forEach((cnt, idx) => {
      const col = el('div', { class: 'word-bar-col', title: `H${idx}: 翻转 ${cnt} / 32 bits` }, [
        el('span', { class: 'word-bar-lbl', text: String(cnt) }),
        el('div', { class: 'word-bar-track' }, [
          el('div', { class: 'word-bar-fill', style: { blockSize: `${(cnt / 32) * 100}%` } })
        ]),
        el('span', { class: 'word-bar-lbl', text: `H${idx}` })
      ]);
      wb.appendChild(col);
    });

    // Bit matrix
    const stage = document.getElementById('sha-matrix-stage');
    stage.replaceChildren();
    if (shaState.mode === 'side') {
      stage.appendChild(el('div', { class: 'matrix-wrap side-by-side' }, [
        el('div', { class: 'matrix-caption', text: '输入 A（基准 256-bit）' }),
        buildBitGrid(bitsA, bitsB, 'a', false)
      ]));
      stage.appendChild(el('div', { class: 'matrix-wrap side-by-side' }, [
        el('div', { class: 'matrix-caption', text: '输入 B（红亮 = 翻转位）' }),
        buildBitGrid(bitsA, bitsB, 'b', pulse)
      ]));
    } else {
      const capMap = { diff: '差分对照矩阵（炽热红光 = 翻转比特）', a: '输入 A 完整 256-bit', b: '输入 B 完整 256-bit' };
      stage.appendChild(el('div', { class: 'matrix-wrap' }, [
        el('div', { class: 'matrix-caption', text: capMap[shaState.mode] }),
        buildBitGrid(bitsA, bitsB, shaState.mode, pulse)
      ]));
    }
    shaState.lastFlippedMask = newMask;
  }

  document.getElementById('sha-input-a').addEventListener('input', () => renderSha(true));
  document.getElementById('sha-input-b').addEventListener('input', () => renderSha(true));
  document.querySelectorAll('[data-sha-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [a, b] = SHA_PRESETS[btn.getAttribute('data-sha-preset')];
      document.getElementById('sha-input-a').value = a;
      document.getElementById('sha-input-b').value = b;
      renderSha(true);
    });
  });
  document.querySelectorAll('[data-sha-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      shaState.mode = btn.getAttribute('data-sha-mode');
      document.querySelectorAll('[data-sha-mode]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderSha(false);
    });
  });
  document.getElementById('sha-copy-btn').addEventListener('click', () => {
    document.getElementById('sha-input-b').value = document.getElementById('sha-input-a').value;
    renderSha(false);
  });
  document.getElementById('sha-flip-btn').addEventListener('click', () => {
    const inp = document.getElementById('sha-input-b');
    const cur = inp.value || 'Hello, Crypto!';
    const bytes = UTF8.encode(cur);
    const pos = bytes.length - 1;
    // Flip lowest printable-safe bit (bit 0)
    bytes[pos] ^= 0x01;
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    inp.value = decoded;
    renderSha(true);
  });
  document.getElementById('sha-selftest-btn').addEventListener('click', () => {
    const results = runShaSelfTest();
    openDialog('FIPS 180-4 SHA-256 官方测试向量自检', results.map(r =>
      el('div', { class: 'proof-step ' + (r.ok ? 'ok' : 'bad') }, [
        el('div', { class: 'p-head' }, [
          el('span', { text: `${r.ok ? '✓' : '✗'} ${r.label}` }),
          el('span', { class: 'badge ' + (r.ok ? 'badge-emerald' : 'badge-red'), text: r.ok ? '完全匹配' : '不匹配' })
        ]),
        el('div', { class: 'p-hash', text: `预期: ${r.expected}\n实算: ${r.got}` })
      ])
    ));
  });
  document.getElementById('sha-trace-btn').addEventListener('click', () => {
    const txt = document.getElementById('sha-input-a').value;
    const trace = {};
    const hex = bytesToHex(sha256Bytes(UTF8.encode(txt), trace));
    openDialog('SHA-256 内部计算快照（输入 A 首分组）', [
      el('p', { style: { margin: '0', fontSize: '12px', color: 'var(--text-2)' }, text: `共 ${trace.blocks} 个 512-bit 消息分组，填充后总长度 ${trace.paddedLen} 字节。以下为纯手写 FIPS 180-4 引擎真实输出的填充首块与消息扩展 W[0..19]：` }),
      el('pre', { class: 'dlg-pre', text: `填充首分组 (64B hex):\n${trace.paddedHex}\n\n消息扩展前 20 字 W[0..19]:\n${trace.wHead.join('  ')}\n\n最终 8×32-bit 哈希状态 H0..H7:\n${trace.finalH.map((h, i) => `H${i}=${h}`).join('  ')}\n\n完整摘要:\n${hex}` })
    ]);
  });

  /* =====================================================================
     MODULE 3: MERKLE TREE TAMPER DETECTOR & PROOF VISUALIZER
     ===================================================================== */
  const ORIG_TXS = [
    { from: 'Alice', to: 'Bob', amount: 120 },
    { from: 'Bob', to: 'Carol', amount: 45 },
    { from: 'Carol', to: 'Dave', amount: 30 },
    { from: 'Dave', to: 'Eve', amount: 18 },
    { from: 'Eve', to: 'Frank', amount: 65 },
    { from: 'Frank', to: 'Grace', amount: 90 },
    { from: 'Grace', to: 'Heidi', amount: 25 },
    { from: 'Heidi', to: 'Alice', amount: 50 }
  ];

  const merkleState = {
    txs: ORIG_TXS.map(t => ({ ...t })),
    selectedLeaf: 2,
    showProof: true,
    origTree: null
  };

  function txPayload(t) {
    return `${t.from}|${t.to}|¥${t.amount}`;
  }

  function buildMerkleTree(txList) {
    const levels = [];
    const l0 = txList.map((t, idx) => {
      const p = txPayload(t);
      return { id: `T${idx}`, hash: sha256Hex('tx:' + p), payload: p, level: 0, idx };
    });
    levels.push(l0);
    for (let lvl = 1; lvl <= 3; lvl++) {
      const prev = levels[lvl - 1];
      const cur = [];
      for (let i = 0; i < prev.length; i += 2) {
        const left = prev[i], right = prev[i + 1];
        cur.push({
          id: lvl === 3 ? 'ROOT' : `L${lvl}-${i / 2}`,
          hash: sha256Hex(left.hash + right.hash),
          left: left.hash,
          right: right.hash,
          level: lvl,
          idx: i / 2
        });
      }
      levels.push(cur);
    }
    return levels;
  }

  merkleState.origTree = buildMerkleTree(ORIG_TXS);

  function getProofNodes(leafIdx) {
    const map = new Map(); // "lvl:idx" -> 'target' | 'sibling' | 'path'
    const steps = [];
    let curIdx = leafIdx;
    map.set(`0:${curIdx}`, 'target');
    for (let lvl = 0; lvl < 3; lvl++) {
      const isRight = curIdx % 2 === 1;
      const sibIdx = isRight ? curIdx - 1 : curIdx + 1;
      const parentIdx = Math.floor(curIdx / 2);
      map.set(`${lvl}:${sibIdx}`, 'sibling');
      if (lvl < 2) map.set(`${lvl + 1}:${parentIdx}`, 'path');
      else map.set(`3:0`, 'path');
      steps.push({ lvl, curIdx, sibIdx, parentIdx, side: isRight ? 'L' : 'R' });
      curIdx = parentIdx;
    }
    return { map, steps };
  }

  function renderMerkle() {
    const tree = buildMerkleTree(merkleState.txs);
    const orig = merkleState.origTree;
    const tamperedLeaves = [];
    const tamperedSet = new Set();
    for (let lvl = 0; lvl <= 3; lvl++) {
      for (let i = 0; i < tree[lvl].length; i++) {
        if (tree[lvl][i].hash !== orig[lvl][i].hash) {
          tamperedSet.add(`${lvl}:${i}`);
          if (lvl === 0) tamperedLeaves.push(i);
        }
      }
    }
    const isTampered = tamperedLeaves.length > 0;
    const proof = getProofNodes(merkleState.selectedLeaf);

    // Status badges
    const statusBadge = document.getElementById('merkle-status-badge');
    if (isTampered) {
      statusBadge.textContent = `⚠ 根哈希不匹配 — 已锁定篡改交易 ${tamperedLeaves.map(i => 'T' + i).join(', ')}`;
      statusBadge.className = 'badge badge-red';
    } else {
      statusBadge.textContent = '✓ Merkle Root 完整可信（全部 8 笔一致）';
      statusBadge.className = 'badge badge-emerald';
    }
    document.getElementById('merkle-orig-root-short').textContent = shortHex(orig[3][0].hash, 10, 6);

    // Render SVG tree
    const svg = document.getElementById('merkle-svg');
    svg.replaceChildren();
    const defs = svgEl('defs');
    const glow = svgEl('filter', { id: 'redGlow', x: '-40%', y: '-40%', width: '180%', height: '180%' });
    glow.appendChild(svgEl('feGaussianBlur', { stdDeviation: '3.5', result: 'blur' }));
    const merge = svgEl('feMerge');
    merge.appendChild(svgEl('feMergeNode', { in: 'blur' }));
    merge.appendChild(svgEl('feMergeNode', { in: 'SourceGraphic' }));
    glow.appendChild(merge);
    defs.appendChild(glow);
    svg.appendChild(defs);

    const pos = {}; // "lvl:idx" -> {x, y, w, h}
    const levelY = { 3: 54, 2: 158, 1: 266, 0: 368 };
    const levelSize = { 3: [230, 52], 2: [176, 46], 1: [144, 44], 0: [94, 42] };
    for (let lvl = 0; lvl <= 3; lvl++) {
      const count = tree[lvl].length;
      const margin = count === 8 ? 55 : 0;
      const span = 880 - margin * 2;
      for (let i = 0; i < count; i++) {
        const cx = count === 1 ? 440 : margin + (span / (count - 1)) * i;
        if (lvl === 2) pos[`${lvl}:${i}`] = { x: i === 0 ? 228 : 652, y: levelY[lvl], w: levelSize[lvl][0], h: levelSize[lvl][1] };
        else if (lvl === 1) pos[`${lvl}:${i}`] = { x: [120, 336, 544, 760][i], y: levelY[lvl], w: levelSize[lvl][0], h: levelSize[lvl][1] };
        else pos[`${lvl}:${i}`] = { x: cx, y: levelY[lvl], w: levelSize[lvl][0], h: levelSize[lvl][1] };
      }
    }

    // Draw edges first
    for (let lvl = 0; lvl < 3; lvl++) {
      for (let i = 0; i < tree[lvl].length; i++) {
        const parentIdx = Math.floor(i / 2);
        const child = pos[`${lvl}:${i}`];
        const parent = pos[`${lvl + 1}:${parentIdx}`];
        const x1 = child.x, y1 = child.y - child.h / 2;
        const x2 = parent.x, y2 = parent.y + parent.h / 2;
        const midY = (y1 + y2) / 2;
        const isEdgeTampered = tamperedSet.has(`${lvl}:${i}`) && tamperedSet.has(`${lvl + 1}:${parentIdx}`);
        const proofRole = merkleState.showProof ? proof.map.get(`${lvl}:${i}`) : null;
        const isProofEdge = !!proofRole;

        if (isEdgeTampered) {
          // Base glowing red curve + jagged lightning bolt overlay!
          const curve = `M${x1} ${y1} C${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
          svg.appendChild(svgEl('path', { d: curve, fill: 'none', stroke: 'rgba(255,69,58,0.38)', 'stroke-width': 6, filter: 'url(#redGlow)' }));
          const dx = x2 - x1;
          const bolt = `M${x1} ${y1} L${x1 + dx * 0.22 - 7} ${y1 - (y1 - y2) * 0.34} L${x1 + dx * 0.48 + 7} ${midY + 4} L${x1 + dx * 0.72 - 6} ${y2 + (y1 - y2) * 0.28} L${x2} ${y2}`;
          svg.appendChild(svgEl('path', { d: bolt, fill: 'none', stroke: '#ff453a', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
          svg.appendChild(svgEl('path', { d: bolt, fill: 'none', stroke: '#fde047', 'stroke-width': 1.4, class: 'bolt-anim' }));
        } else if (isProofEdge) {
          const curve = `M${x1} ${y1} C${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
          svg.appendChild(svgEl('path', {
            d: curve, fill: 'none',
            stroke: proofRole === 'sibling' ? '#f59e0b' : '#38bdf8',
            'stroke-width': 2.4,
            'stroke-dasharray': proofRole === 'sibling' ? '5 4' : 'none',
            opacity: 0.9
          }));
        } else {
          const curve = `M${x1} ${y1} C${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
          svg.appendChild(svgEl('path', { d: curve, fill: 'none', stroke: '#2a3c5f', 'stroke-width': 1.6 }));
        }
      }
    }

    // Draw nodes
    for (let lvl = 3; lvl >= 0; lvl--) {
      for (let i = 0; i < tree[lvl].length; i++) {
        const node = tree[lvl][i];
        const p = pos[`${lvl}:${i}`];
        const key = `${lvl}:${i}`;
        const bad = tamperedSet.has(key);
        const proofRole = merkleState.showProof ? proof.map.get(key) : null;
        const selected = lvl === 0 && i === merkleState.selectedLeaf;

        let fill = '#112233', stroke = '#10b981', strokeDash = 'none', sw = 1.6, labelColor = '#6ee7b7';
        if (bad) {
          fill = '#311219'; stroke = '#ff453a'; sw = 2.4; labelColor = '#fca5a5';
        } else if (proofRole === 'sibling') {
          fill = '#2a1f0d'; stroke = '#f59e0b'; strokeDash = '5 3'; sw = 2.1; labelColor = '#fcd34d';
        } else if (selected || proofRole === 'target') {
          fill = '#0e2842'; stroke = '#38bdf8'; sw = 2.3; labelColor = '#7dd3fc';
        } else if (proofRole === 'path') {
          fill = '#10293d'; stroke = '#38bdf8'; sw = 2; labelColor = '#7dd3fc';
        }

        const g = svgEl('g', {
          class: 'merkle-node',
          role: lvl === 0 ? 'button' : 'img',
          tabindex: lvl === 0 ? '0' : '-1',
          'aria-label': lvl === 0 ? `交易 T${i}: ${merkleState.txs[i].from} 转给 ${merkleState.txs[i].to} ${merkleState.txs[i].amount}元` : `${node.id} 哈希 ${shortHex(node.hash, 8, 4)}`
        });
        g.appendChild(svgEl('rect', {
          class: 'node-bg',
          x: p.x - p.w / 2, y: p.y - p.h / 2, width: p.w, height: p.h, rx: 8,
          fill, stroke, 'stroke-width': sw, 'stroke-dasharray': strokeDash,
          filter: bad ? 'url(#redGlow)' : 'none'
        }));

        const titleTxt = lvl === 3 ? (bad ? '⚠ MERKLE ROOT (已失配)' : '✓ MERKLE ROOT (可信根)') :
          lvl === 0 ? `H${i}${proofRole === 'sibling' ? ' · Proof' : bad ? ' · 篡改' : ''}` :
          `${node.id}${proofRole === 'sibling' ? ' · Proof' : ''}`;
        g.appendChild(svgEl('text', {
          x: p.x, y: p.y - 5, 'text-anchor': 'middle', fill: labelColor,
          'font-size': lvl === 3 ? 11.5 : 10, 'font-weight': 700
        }, titleTxt));
        g.appendChild(svgEl('text', {
          x: p.x, y: p.y + 11, 'text-anchor': 'middle', fill: '#e2e8f0',
          'font-size': lvl === 3 ? 11.5 : 10, 'font-family': 'ui-monospace, monospace'
        }, lvl === 3 ? shortHex(node.hash, 12, 8) : lvl === 0 ? shortHex(node.hash, 6, 4) : shortHex(node.hash, 8, 4)));

        if (lvl === 0) {
          // Connector down to Tx card
          svg.appendChild(svgEl('line', {
            x1: p.x, y1: p.y + p.h / 2, x2: p.x, y2: 416,
            stroke: bad ? '#ff453a' : selected ? '#38bdf8' : '#334155', 'stroke-width': 1.5
          }));
          // Tx card underneath
          const tx = merkleState.txs[i];
          const cw = 96, ch = 66, cy = 416;
          g.appendChild(svgEl('rect', {
            x: p.x - cw / 2, y: cy, width: cw, height: ch, rx: 7,
            fill: bad ? '#2c1118' : selected ? '#132744' : '#0f1729',
            stroke: bad ? '#ff453a' : selected ? '#38bdf8' : '#2a3c5f',
            'stroke-width': bad || selected ? 2.1 : 1.2
          }));
          g.appendChild(svgEl('text', { x: p.x, y: cy + 16, 'text-anchor': 'middle', fill: bad ? '#fca5a5' : selected ? '#7dd3fc' : '#94a3b8', 'font-size': 10, 'font-weight': 700 }, `T${i} ${bad ? '已改' : '✎'}`));
          g.appendChild(svgEl('text', { x: p.x, y: cy + 33, 'text-anchor': 'middle', fill: '#f1f5f9', 'font-size': 10.2, 'font-weight': 600 }, `${tx.from}→${tx.to}`.slice(0, 11)));
          g.appendChild(svgEl('text', { x: p.x, y: cy + 52, 'text-anchor': 'middle', fill: bad ? '#ff8a7a' : '#6ee7b7', 'font-size': 12.5, 'font-weight': 800, 'font-family': 'ui-monospace, monospace' }, `¥${tx.amount}`));

          const pick = () => {
            merkleState.selectedLeaf = i;
            renderMerkle();
          };
          g.addEventListener('click', pick);
          g.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
          });
        }
        svg.appendChild(g);
      }
    }

    // Update right editor panel
    const sIdx = merkleState.selectedLeaf;
    const sTx = merkleState.txs[sIdx];
    const sLeafBad = tamperedSet.has(`0:${sIdx}`);
    document.getElementById('merkle-editor-title').textContent = `编辑 / 篡改交易 T${sIdx}`;
    const txBadge = document.getElementById('merkle-tx-state');
    txBadge.textContent = sLeafBad ? '⚠ 已被篡改' : '原始未篡改';
    txBadge.className = 'badge ' + (sLeafBad ? 'badge-red' : 'badge-emerald');
    const fromEl = document.getElementById('tx-from');
    const toEl = document.getElementById('tx-to');
    const amtEl = document.getElementById('tx-amount');
    if (document.activeElement !== fromEl) fromEl.value = sTx.from;
    if (document.activeElement !== toEl) toEl.value = sTx.to;
    if (document.activeElement !== amtEl) amtEl.value = String(sTx.amount);
    document.getElementById('tx-payload').textContent = txPayload(sTx);
    document.getElementById('tx-hash-cur').textContent = shortHex(tree[0][sIdx].hash, 12, 8);
    const origRow = document.getElementById('tx-hash-orig-row');
    if (sLeafBad) {
      origRow.style.display = 'flex';
      document.getElementById('tx-hash-orig').textContent = shortHex(orig[0][sIdx].hash, 12, 8);
    } else {
      origRow.style.display = 'none';
    }

    // Build Inclusion Proof verification steps
    const stepsWrap = document.getElementById('merkle-proof-steps');
    stepsWrap.replaceChildren();
    let rollingHash = tree[0][sIdx].hash;
    stepsWrap.appendChild(el('div', { class: 'proof-step ' + (sLeafBad ? 'bad' : '') }, [
      el('div', { class: 'p-head' }, [
        el('span', { text: `① 计算目标叶哈希 H${sIdx} = SHA-256("tx:" + payload)` }),
        el('span', { class: 'badge badge-cyan', text: '目标' })
      ]),
      el('div', { class: 'p-hash', text: rollingHash })
    ]));
    proof.steps.forEach((st, idx) => {
      const sibHash = tree[st.lvl][st.sibIdx].hash;
      const sibLabel = tree[st.lvl][st.sibIdx].id;
      const sibTampered = tamperedSet.has(`${st.lvl}:${st.sibIdx}`);
      const nextHash = st.side === 'L' ? sha256Hex(sibHash + rollingHash) : sha256Hex(rollingHash + sibHash);
      stepsWrap.appendChild(el('div', { class: 'proof-step ' + (sibTampered ? 'bad' : 'sib') }, [
        el('div', { class: 'p-head' }, [
          el('span', { text: `${['②', '③', '④'][idx]} 拼接兄弟 ${sibLabel} [${st.side === 'L' ? '左置' : '右置'}]` }),
          el('span', { class: 'badge badge-amber', text: `Proof #${idx + 1}` })
        ]),
        el('div', { class: 'p-hash', text: `兄弟: ${shortHex(sibHash, 14, 10)}\n输出: ${shortHex(nextHash, 14, 10)}` })
      ]));
      rollingHash = nextHash;
    });
    const proofOk = rollingHash === orig[3][0].hash;
    const proofBadge = document.getElementById('merkle-proof-result');
    proofBadge.textContent = proofOk ? '✓ 验证通过' : '✗ 根失配';
    proofBadge.className = 'badge ' + (proofOk ? 'badge-emerald' : 'badge-red');
    stepsWrap.appendChild(el('div', { class: 'proof-step ' + (proofOk ? 'ok' : 'bad') }, [
      el('div', { class: 'p-head' }, [
        el('span', { text: proofOk ? '✓ 算得 Root 与可信原始 Root 完全一致' : '✗ 算得 Root 与可信原始 Root 不一致！' })
      ]),
      el('div', { class: 'p-hash', text: `实算: ${rollingHash}\n可信: ${orig[3][0].hash}` })
    ]));
  }

  function updateSelectedTx(patch) {
    merkleState.txs[merkleState.selectedLeaf] = { ...merkleState.txs[merkleState.selectedLeaf], ...patch };
    renderMerkle();
  }

  document.getElementById('tx-from').addEventListener('input', (e) => updateSelectedTx({ from: e.target.value || '?' }));
  document.getElementById('tx-to').addEventListener('input', (e) => updateSelectedTx({ to: e.target.value || '?' }));
  document.getElementById('tx-amount').addEventListener('input', (e) => updateSelectedTx({ amount: Number(e.target.value) || 0 }));
  document.getElementById('tx-bump-btn').addEventListener('click', () => {
    const cur = merkleState.txs[merkleState.selectedLeaf].amount;
    updateSelectedTx({ amount: cur + 1 });
  });
  document.getElementById('tx-restore-one').addEventListener('click', () => {
    merkleState.txs[merkleState.selectedLeaf] = { ...ORIG_TXS[merkleState.selectedLeaf] };
    renderMerkle();
  });
  document.getElementById('merkle-reset-btn').addEventListener('click', () => {
    merkleState.txs = ORIG_TXS.map(t => ({ ...t }));
    renderMerkle();
  });
  document.getElementById('merkle-tamper-btn').addEventListener('click', () => {
    const pick = (merkleState.selectedLeaf + 1 + Math.floor(Math.random() * 7)) % 8;
    merkleState.selectedLeaf = pick;
    const origAmt = ORIG_TXS[pick].amount;
    merkleState.txs[pick] = { ...merkleState.txs[pick], amount: origAmt + 9999 };
    renderMerkle();
  });
  document.getElementById('merkle-proof-toggle').addEventListener('click', (e) => {
    merkleState.showProof = !merkleState.showProof;
    e.currentTarget.classList.toggle('active', merkleState.showProof);
    e.currentTarget.setAttribute('aria-pressed', String(merkleState.showProof));
    renderMerkle();
  });

  /* =====================================================================
     MODULE 4: TLS 1.3 1-RTT HANDSHAKE & MITM SIMULATOR
     ===================================================================== */
  const TLS_P = 2305843009213693951n;
  const TLS_G = 37n;

  const tlsState = {
    mitm: false,
    step: 8,       // 1..8 visible messages
    selected: 8,   // selected message id (1..8)
    playing: false,
    timer: null,
    clientPriv: 51829304177123n,
    serverPriv: 89123405678911n,
    malloryPriv: 33445566778899n,
    sessionData: null
  };

  function recomputeTlsCrypto() {
    const cPub = modPow(TLS_G, tlsState.clientPriv, TLS_P);
    const sPub = modPow(TLS_G, tlsState.serverPriv, TLS_P);
    const mPub = modPow(TLS_G, tlsState.malloryPriv, TLS_P);
    const peerPubSeenByClient = tlsState.mitm ? mPub : sPub;
    const sharedSecret = modPow(peerPubSeenByClient, tlsState.clientPriv, TLS_P);
    const serverRealShared = modPow(tlsState.mitm ? mPub : cPub, tlsState.serverPriv, TLS_P);

    const chStr = `ClientHello|0x0304|SNI=cryptolab.example|key_share=${cPub}|suites=TLS_AES_256_GCM_SHA384`;
    const shStr = `ServerHello|0x0304|key_share=${peerPubSeenByClient}|suite=TLS_AES_256_GCM_SHA384`;
    const th1 = sha256Bytes(UTF8.encode(chStr + '|' + shStr));
    const earlySecret = hkdfExtract(new Uint8Array(32), new Uint8Array(32));
    const derived = hkdfExpandLabel(earlySecret, 'derived', sha256Bytes(new Uint8Array(0)), 32);
    const ikmBytes = UTF8.encode(sharedSecret.toString(16).padStart(16, '0'));
    const hsSecret = hkdfExtract(derived, ikmBytes);
    const cHsTraffic = hkdfExpandLabel(hsSecret, 'c hs traffic', th1, 32);
    const sHsTraffic = hkdfExpandLabel(hsSecret, 's hs traffic', th1, 32);

    const eeStr = 'EncryptedExtensions|ALPN=h2|server_name=ok';
    const certIssuer = tlsState.mitm ? 'CN=Rogue Untrusted CA (自签伪造)' : 'CN=CryptoLab Intermediate CA R3';
    const certStr = `Certificate|CN=cryptolab.example|Issuer=${certIssuer}|SAN=cryptolab.example`;
    const thCert = sha256Bytes(concatBytes(th1, UTF8.encode(eeStr + '|' + certStr)));
    const realSig = bytesToHex(hmacSha256(UTF8.encode('ServerRealPrivateKey'), thCert));
    const forgedSig = bytesToHex(hmacSha256(UTF8.encode('MalloryFakePrivateKey'), thCert));
    const sFinishedKey = hkdfExpandLabel(sHsTraffic, 'finished', new Uint8Array(0), 32);
    const sFinishedMac = bytesToHex(hmacSha256(sFinishedKey, thCert));

    const cFinishedKey = hkdfExpandLabel(cHsTraffic, 'finished', new Uint8Array(0), 32);
    const cFinishedMac = bytesToHex(hmacSha256(cFinishedKey, sha256Bytes(concatBytes(thCert, UTF8.encode(sFinishedMac)))));

    const derived2 = hkdfExpandLabel(hsSecret, 'derived', sha256Bytes(new Uint8Array(0)), 32);
    const masterSecret = hkdfExtract(derived2, new Uint8Array(32));
    const appKey = hkdfExpandLabel(masterSecret, 'key', thCert, 32);
    const appIv = hkdfExpandLabel(masterSecret, 'iv', thCert, 12);

    // Real deterministic keystream preview (derived from HKDF appKey + appIv) for demo payload
    const plain = UTF8.encode('GET /api/vault HTTP/2');
    const ks = hkdfExpandLabel(appKey, 'demo-aes-stream', appIv, plain.length);
    const cipherBytes = plain.map((b, i) => b ^ ks[i]);
    const authTag = bytesToHex(hmacSha256(appKey, cipherBytes)).slice(0, 32);

    tlsState.sessionData = {
      cPub, sPub, mPub, peerPubSeenByClient, sharedSecret, serverRealShared,
      th1Hex: bytesToHex(th1),
      thCertHex: bytesToHex(thCert),
      hsSecretHex: bytesToHex(hsSecret),
      cHsHex: bytesToHex(cHsTraffic),
      sHsHex: bytesToHex(sHsTraffic),
      appKeyHex: bytesToHex(appKey),
      appIvHex: bytesToHex(appIv),
      sigHex: tlsState.mitm ? forgedSig : realSig,
      sFinishedMac, cFinishedMac,
      cipherHex: bytesToHex(cipherBytes),
      authTag
    };
  }

  function getTlsMessages() {
    const d = tlsState.sessionData;
    const m = tlsState.mitm;
    return [
      {
        id: 1, name: 'ClientHello', sub: '+ key_share · SNI', dir: 'c2s', enc: 'plain', y: 92,
        encLabel: '明文 Plaintext', badgeCls: 'badge-amber',
        explain: '客户端在首包即携带临时公钥 key_share 与支持的加密套件列表，使 TLS 1.3 能够仅用 1-RTT 完成密钥协商。',
        fields: [
          ['TLS 版本', 'TLS 1.3 (legacy 0x0303, ext 0x0304)'],
          ['SNI 主机名', 'cryptolab.example'],
          ['Cipher Suites', 'TLS_AES_256_GCM_SHA384 · ChaCha20-Poly1305'],
          ['Key Share 组', 'DH-2^61 (演示) / X25519 (生产)'],
          ['客户端公钥', '0x' + d.cPub.toString(16)]
        ]
      },
      {
        id: 2, name: 'ServerHello', sub: '+ key_share · 选定套件', dir: 's2c', enc: 'plain', y: 142,
        encLabel: '明文 Plaintext', badgeCls: 'badge-amber',
        explain: m ? '⚠ Mallory 拦截并替换了 ServerHello 中的 key_share 为攻击者自己的公钥！客户端与攻击者即将派生出不同的会话密钥。' : '服务端选定 TLS_AES_256_GCM_SHA384 并返回临时公钥。此消息之后所有握手帧立即进入加密保护！',
        fields: [
          ['选定套件', 'TLS_AES_256_GCM_SHA384'],
          ['返回公钥', (m ? '⚠ Mallory: ' : 'Server: ') + '0x' + d.peerPubSeenByClient.toString(16)],
          ['共享密钥 Z', '0x' + d.sharedSecret.toString(16)],
          ['Transcript Hash', shortHex(d.th1Hex, 14, 8)]
        ]
      },
      {
        id: 3, name: '{EncryptedExtensions}', sub: 'ALPN: h2 · 扩展加密', dir: 's2c', enc: 'hs', y: 214,
        encLabel: 'Handshake 密钥加密', badgeCls: 'badge-indigo',
        explain: '自本条消息起全部使用派生出的 Server Handshake Traffic Key 加密，第三方窃听者无法得知协商的 ALPN（h2）等扩展细节。',
        fields: [
          ['ALPN 协议', 'h2 (HTTP/2)'],
          ['server_name 确认', 'cryptolab.example (匹配)'],
          ['加密密钥 s_hs', shortHex(d.sHsHex, 14, 8)]
        ]
      },
      {
        id: 4, name: m ? '{Certificate} [伪造!]' : '{Certificate}', sub: m ? 'Rogue 自签 X.509 证书' : 'X.509 证书链', dir: 's2c', enc: m ? 'alert' : 'hs', y: 266,
        encLabel: m ? '⚠ 未受信任证书' : 'Handshake 密钥加密', badgeCls: m ? 'badge-red' : 'badge-indigo',
        explain: m ? 'Mallory 没有真实服务器的私钥，只能伪造一张声称属于 cryptolab.example 的自签证书，其签发者不在浏览器根信任库中！' : '服务端在加密隧道中发送 X.509 证书链（叶证书 ← 中间 CA ← 根 CA）。相比 TLS 1.2，证书本身也被加密以保护用户隐私。',
        fields: [
          ['Subject (CN)', 'cryptolab.example'],
          ['Issuer 签发者', m ? '✗ Rogue Untrusted CA (不在信任库)' : '✓ CryptoLab Intermediate CA R3'],
          ['SAN 校验', 'DNS:cryptolab.example (匹配)'],
          ['有效期', '2026-01-01 ~ 2027-01-01 (有效)'],
          ['证书链状态', m ? '✗ FAILED: UNABLE_TO_VERIFY_LEAF' : '✓ VALID: 溯源至系统 Root CA']
        ]
      },
      {
        id: 5, name: m ? '⛔ bad_certificate' : '{CertificateVerify}', sub: m ? '签名验证失败 · 终止!' : '私钥签署 Transcript', dir: m ? 'c2m' : 's2c', enc: m ? 'alert' : 'hs', y: 318,
        encLabel: m ? 'Fatal Alert #42' : 'Handshake 密钥加密', badgeCls: m ? 'badge-red' : 'badge-indigo',
        explain: m ? '客户端同时发现证书链不受信任且 CertificateVerify 签名与合法 CA 链不符，立即发出致命警报 bad_certificate (42) 并强制断开 TCP 连接！' : '服务端用证书私钥对当前完整握手转录哈希 Transcript Hash 签名，证明自己确实拥有该证书私钥，彻底杜绝密钥替换型中间人攻击。',
        fields: [
          ['签名算法', 'ecdsa_secp256r1_sha256'],
          ['Transcript Hash', shortHex(d.thCertHex, 14, 8)],
          ['Signature 摘要', shortHex(d.sigHex, 14, 8)],
          ['验证结论', m ? '✗ FATAL Alert #42 (bad_certificate)' : '✓ 验签通过 · 确认对端真实身份']
        ]
      },
      {
        id: 6, name: '{Finished}', sub: 'Server HMAC 确认', dir: 's2c', enc: 'hs', y: 372,
        encLabel: 'Handshake 密钥加密', badgeCls: 'badge-indigo',
        explain: '服务端使用 finished_key 对全部握手消息哈希计算 HMAC-SHA256，确保握手过程未被篡改或降级。',
        fields: [
          ['算法', 'HMAC-SHA256 (RFC 8446 §4.4.4)'],
          ['verify_data', shortHex(d.sFinishedMac, 16, 10)],
          ['完整性状态', m ? '未到达（握手已中止）' : '✓ 客户端比对完全一致']
        ]
      },
      {
        id: 7, name: '{Finished}', sub: 'Client HMAC 确认', dir: 'c2s', enc: 'hs', y: 418,
        encLabel: 'Handshake 密钥加密', badgeCls: 'badge-indigo',
        explain: '客户端验证通过后发回 Finished，至此 1-RTT 握手圆满结束，双方切换为高强度 Application Traffic Key！',
        fields: [
          ['verify_data', shortHex(d.cFinishedMac, 16, 10)],
          ['前向保密 PFS', '✓ 临时 DH 私钥握手后即刻销毁'],
          ['状态', m ? '已阻断（未发送）' : '✓ 握手完成，切换应用加密密钥']
        ]
      },
      {
        id: 8, name: 'AES-256-GCM 加密数据隧道', sub: 'GET /api/vault ⇄ 200 OK', dir: 'both', enc: 'app', y: 472,
        encLabel: 'Application 加密隧道', badgeCls: 'badge-emerald',
        explain: '应用层 HTTP/2 报文在 AES-256-GCM AEAD 隧道中加密传输（下方密文预览使用本次握手真实 HKDF 派生密钥生成，并附带认证标签防止密文篡改）。',
        fields: [
          ['明文样例', 'GET /api/vault HTTP/2'],
          ['HKDF 会话密钥', shortHex(d.appKeyHex, 14, 8)],
          ['Nonce / IV (96b)', d.appIvHex],
          ['密文帧预览', shortHex(d.cipherHex, 16, 8) + '…'],
          ['认证标签 (HMAC)', shortHex(d.authTag, 14, 8)]
        ]
      }
    ];
  }

  function renderTls() {
    recomputeTlsCrypto();
    const msgs = getTlsMessages();
    const m = tlsState.mitm;
    const maxStep = m ? 5 : 8;
    if (tlsState.step > maxStep) tlsState.step = maxStep;

    const svg = document.getElementById('tls-svg');
    svg.replaceChildren();
    const defs = svgEl('defs');
    const glowG = svgEl('filter', { id: 'greenGlow', x: '-20%', y: '-20%', width: '140%', height: '140%' });
    glowG.appendChild(svgEl('feGaussianBlur', { stdDeviation: '3', result: 'b' }));
    const mG = svgEl('feMerge');
    mG.appendChild(svgEl('feMergeNode', { in: 'b' }));
    mG.appendChild(svgEl('feMergeNode', { in: 'SourceGraphic' }));
    glowG.appendChild(mG);
    defs.appendChild(glowG);
    svg.appendChild(defs);

    const xC = 115, xM = 380, xS = 645;

    // Lifelines
    svg.appendChild(svgEl('line', { x1: xC, y1: 54, x2: xC, y2: 500, stroke: 'rgba(56,189,248,0.45)', 'stroke-width': 2.5 }));
    svg.appendChild(svgEl('line', { x1: xS, y1: 54, x2: xS, y2: 500, stroke: 'rgba(129,140,248,0.45)', 'stroke-width': 2.5 }));
    if (m) {
      svg.appendChild(svgEl('line', { x1: xM, y1: 54, x2: xM, y2: 345, stroke: 'rgba(239,68,68,0.55)', 'stroke-width': 2, 'stroke-dasharray': '5 4' }));
    } else {
      svg.appendChild(svgEl('line', { x1: xM, y1: 54, x2: xM, y2: 500, stroke: 'rgba(100,116,139,0.22)', 'stroke-width': 1.2, 'stroke-dasharray': '4 6' }));
    }

    // Header boxes
    function addActor(cx, w, title, sub, stroke, fill) {
      svg.appendChild(svgEl('rect', { x: cx - w / 2, y: 12, width: w, height: 42, rx: 9, fill, stroke, 'stroke-width': 1.8 }));
      svg.appendChild(svgEl('text', { x: cx, y: 30, 'text-anchor': 'middle', fill: '#f8fafc', 'font-size': 12.5, 'font-weight': 700 }, title));
      svg.appendChild(svgEl('text', { x: cx, y: 45, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 10, 'font-family': 'ui-monospace, monospace' }, sub));
    }
    addActor(xC, 152, '客户端 Client', 'Browser · Verifier', '#38bdf8', '#0d2238');
    if (m) {
      addActor(xM, 168, '⚠ Mallory (MITM)', '中间人 · 伪造自签证书', '#ff453a', '#351018');
    } else {
      addActor(xM, 140, '公开网络信道', 'Untrusted Wire', '#475569', '#111827');
    }
    addActor(xS, 152, '服务端 Server', 'cryptolab.example', '#818cf8', '#1b1d3d');

    // Handshake key derivation divider banner (after step 2)
    if (tlsState.step >= 2) {
      svg.appendChild(svgEl('rect', { x: 46, y: 164, width: 668, height: 24, rx: 6, fill: m ? 'rgba(239,68,68,0.14)' : 'rgba(129,140,248,0.14)', stroke: m ? 'rgba(239,68,68,0.5)' : 'rgba(129,140,248,0.4)', 'stroke-width': 1 }));
      svg.appendChild(svgEl('text', { x: xM, y: 180, 'text-anchor': 'middle', fill: m ? '#fca5a5' : '#c7d2fe', 'font-size': 10.5, 'font-weight': 700 },
        m ? '⚡ 警告：客户端与攻击者 Mallory 协商出假 Handshake Secret（真实服务器密钥不同）' : '⚡ ECDHE 完成：双方派生 Handshake Traffic Secret（以下握手消息全部加密传输）'
      ));
    }

    // Draw messages
    msgs.forEach((msg) => {
      const visible = msg.id <= tlsState.step;
      const blockedByMitm = m && msg.id >= 6;
      const isSelected = msg.id === tlsState.selected;
      const g = svgEl('g', { class: 'tls-msg-hit', opacity: blockedByMitm ? 0.25 : visible ? 1 : 0.22 });

      if (msg.id === 8) {
        // Tunnel band
        const tunnelColor = m ? '#ef4444' : '#10b981';
        g.appendChild(svgEl('rect', {
          x: xC + 6, y: msg.y - 22, width: xS - xC - 12, height: 38, rx: 19,
          fill: m ? 'rgba(127,29,29,0.22)' : 'rgba(16,185,129,0.18)',
          stroke: isSelected ? '#fff' : tunnelColor, 'stroke-width': isSelected ? 2.5 : 2,
          filter: !m && visible ? 'url(#greenGlow)' : 'none'
        }));
        if (!m && visible) {
          g.appendChild(svgEl('line', {
            x1: xC + 26, y1: msg.y - 3, x2: xS - 26, y2: msg.y - 3,
            stroke: '#34d399', 'stroke-width': 2.5, class: 'tunnel-dash', opacity: 0.7
          }));
        }
        g.appendChild(svgEl('text', { x: xM, y: msg.y - 6, 'text-anchor': 'middle', fill: m ? '#fca5a5' : '#a7f3d0', 'font-size': 12, 'font-weight': 800 },
          m ? '⛔ 隧道未建立 · 零应用数据发送（已保护用户）' : '🔒 AES-256-GCM 绿色加密数据隧道'
        ));
        g.appendChild(svgEl('text', { x: xM, y: msg.y + 9, 'text-anchor': 'middle', fill: m ? '#f87171' : '#6ee7b7', 'font-size': 9.8, 'font-family': 'ui-monospace, monospace' },
          m ? 'Connection Closed by Client' : 'GET /api/vault ⇄ 200 OK · AEAD 机密性与完整性保护'
        ));
      } else {
        const strokeCol = msg.enc === 'alert' ? '#ff453a' : msg.enc === 'hs' ? '#818cf8' : '#f59e0b';
        let ax1 = msg.dir === 'c2s' || msg.dir === 'c2m' ? xC + 4 : xS - 4;
        let ax2 = msg.dir === 'c2s' ? xS - 4 : msg.dir === 'c2m' ? xM - 4 : xC + 4;
        if (m && msg.id === 4) ax1 = xM;
        g.appendChild(svgEl('line', {
          x1: ax1, y1: msg.y, x2: ax2, y2: msg.y,
          stroke: strokeCol, 'stroke-width': isSelected ? 3 : 2.1,
          'stroke-dasharray': blockedByMitm ? '4 4' : msg.enc === 'alert' ? '6 3' : 'none'
        }));
        const headDir = ax2 > ax1 ? -1 : 1;
        g.appendChild(svgEl('polygon', {
          points: `${ax2},${msg.y} ${ax2 + headDir * 9},${msg.y - 5} ${ax2 + headDir * 9},${msg.y + 5}`,
          fill: strokeCol
        }));

        // Center pill label
        const px = msg.dir === 'c2m' ? (xC + xM) / 2 : (m && msg.id === 4 ? (xC + xM) / 2 : xM);
        const pw = msg.name.length > 18 ? 236 : 196;
        g.appendChild(svgEl('rect', {
          class: 'msg-pill ' + (m && msg.id === 5 && visible ? 'alarm-pulse' : ''),
          x: px - pw / 2, y: msg.y - 16, width: pw, height: 30, rx: 7,
          fill: msg.enc === 'alert' ? '#3a1118' : '#0f1729',
          stroke: isSelected ? '#ffffff' : strokeCol, 'stroke-width': isSelected ? 2.4 : 1.5
        }));
        g.appendChild(svgEl('text', {
          x: px, y: msg.y - 3, 'text-anchor': 'middle',
          fill: msg.enc === 'alert' ? '#fecaca' : '#f1f5f9',
          'font-size': 11, 'font-weight': 700, 'font-family': 'ui-monospace, monospace'
        }, `${msg.id}. ${msg.name}`));
        g.appendChild(svgEl('text', {
          x: px, y: msg.y + 10, 'text-anchor': 'middle',
          fill: msg.enc === 'alert' ? '#f87171' : '#94a3b8', 'font-size': 9.4
        }, msg.sub));

        if (m && msg.id === 5 && visible) {
          g.appendChild(svgEl('text', { x: xC - 8, y: msg.y + 4, 'text-anchor': 'end', fill: '#ff453a', 'font-size': 16 }, '🚨'));
          g.appendChild(svgEl('rect', { x: 46, y: 342, width: 668, height: 22, rx: 5, fill: 'rgba(220,38,38,0.22)', stroke: '#ef4444', 'stroke-width': 1.2 }));
          g.appendChild(svgEl('text', { x: xM, y: 356, 'text-anchor': 'middle', fill: '#fecaca', 'font-size': 10.5, 'font-weight': 800 },
            '✖ 握手在客户端验证阶段被强制中止！后续 Finished 与加密隧道全部阻断。'
          ));
        }
      }

      g.addEventListener('click', () => {
        tlsState.selected = msg.id;
        renderTls();
      });
      svg.appendChild(g);
    });

    // Inspector updates
    document.getElementById('tls-progress-lbl').textContent = `步骤 ${tlsState.step} / ${maxStep}`;
    const tunnelBadge = document.getElementById('tls-tunnel-badge');
    const alarmBox = document.getElementById('tls-alarm-box');
    if (m && tlsState.step >= 5) {
      tunnelBadge.textContent = '🚨 bad_certificate 警报中止';
      tunnelBadge.className = 'badge badge-red';
      alarmBox.style.display = 'block';
    } else if (m) {
      tunnelBadge.textContent = '⚠ MITM 攻击进行中…';
      tunnelBadge.className = 'badge badge-amber';
      alarmBox.style.display = 'none';
    } else if (tlsState.step >= 8) {
      tunnelBadge.textContent = '🔒 AES-256-GCM 隧道已建立';
      tunnelBadge.className = 'badge badge-emerald';
      alarmBox.style.display = 'none';
    } else {
      tunnelBadge.textContent = `⏳ 握手协商中 (${tlsState.step}/8)`;
      tunnelBadge.className = 'badge badge-cyan';
      alarmBox.style.display = 'none';
    }

    const sel = msgs.find(x => x.id === tlsState.selected) || msgs[0];
    document.getElementById('tls-msg-title').textContent = `步骤 ${sel.id} · ${sel.name}`;
    const encBadge = document.getElementById('tls-msg-enc-badge');
    encBadge.textContent = sel.encLabel;
    encBadge.className = 'badge ' + sel.badgeCls;
    document.getElementById('tls-msg-explain').textContent = sel.explain;

    const fBox = document.getElementById('tls-msg-fields');
    fBox.replaceChildren(...sel.fields.map(([k, v]) => el('div', { class: 'kv-row' }, [
      el('span', { class: 'k', text: k }),
      el('span', { class: 'v', text: v, title: v })
    ])));

    // Cert chain
    const certBadge = document.getElementById('tls-cert-badge');
    certBadge.textContent = m ? '✗ 签名/信任链失败' : '✓ 校验通过';
    certBadge.className = 'badge ' + (m ? 'badge-red' : 'badge-emerald');
    const cChain = document.getElementById('tls-cert-chain');
    const chainData = m ? [
      ['Root CA (伪造)', 'Rogue Untrusted Root CA', '✗ 未受信任', 'invalid'],
      ['Leaf 证书', 'CN=cryptolab.example (Mallory 伪造)', '✗ 签名无效', 'invalid']
    ] : [
      ['Root CA', 'Global Trust Anchor Root CA', '✓ 系统预置', 'valid'],
      ['Intermediate CA', 'CryptoLab Intermediate CA R3', '✓ 签名有效', 'valid'],
      ['Leaf 证书', 'CN=cryptolab.example · SAN 匹配', '✓ 私钥已证实', 'valid']
    ];
    cChain.replaceChildren(...chainData.map(([role, cn, st, cls]) => el('div', { class: 'cert-node ' + cls }, [
      el('div', {}, [
        el('div', { style: { fontWeight: 700 }, text: role }),
        el('div', { class: 'mono', style: { fontSize: '10px', color: 'var(--text-2)' }, text: cn })
      ]),
      el('span', { class: 'badge ' + (cls === 'valid' ? 'badge-emerald' : 'badge-red'), text: st })
    ])));

    // Real HKDF key box
    const d = tlsState.sessionData;
    document.getElementById('tls-keys-box').replaceChildren(
      el('div', { class: 'kv-row' }, [el('span', { class: 'k', text: 'handshake_secret' }), el('span', { class: 'v', text: shortHex(d.hsSecretHex, 14, 8) })]),
      el('div', { class: 'kv-row' }, [el('span', { class: 'k', text: 'c_hs_traffic' }), el('span', { class: 'v', text: shortHex(d.cHsHex, 14, 8) })]),
      el('div', { class: 'kv-row' }, [el('span', { class: 'k', text: 's_hs_traffic' }), el('span', { class: 'v', text: shortHex(d.sHsHex, 14, 8) })]),
      el('div', { class: 'kv-row' + (m ? ' locked' : '') }, [
        el('span', { class: 'k', text: 'client_app_key' }),
        el('span', { class: 'v', text: m ? '⛔ 已销毁（未启用）' : shortHex(d.appKeyHex, 14, 8) })
      ])
    );

    // Toggle button style
    const mitmBtn = document.getElementById('tls-mitm-btn');
    mitmBtn.classList.toggle('active', m);
    mitmBtn.setAttribute('aria-pressed', String(m));
    mitmBtn.textContent = m ? '✓ 退出 MITM · 恢复正常安全握手' : '⚠ 模拟伪造证书中间人（MITM）攻击';

    document.getElementById('tls-prev').disabled = tlsState.step <= 1;
    document.getElementById('tls-next').disabled = tlsState.step >= maxStep;
  }

  function stopTlsPlay() {
    tlsState.playing = false;
    if (tlsState.timer) clearInterval(tlsState.timer);
    tlsState.timer = null;
    document.getElementById('tls-play').textContent = '▶ 自动播放';
  }

  function startTlsPlay() {
    stopTlsPlay();
    const maxStep = tlsState.mitm ? 5 : 8;
    tlsState.playing = true;
    tlsState.step = 1;
    tlsState.selected = 1;
    document.getElementById('tls-play').textContent = '⏸ 暂停';
    renderTls();
    tlsState.timer = setInterval(() => {
      if (tlsState.step >= maxStep) {
        stopTlsPlay();
        return;
      }
      tlsState.step++;
      tlsState.selected = tlsState.step;
      renderTls();
    }, 850);
  }

  document.getElementById('tls-play').addEventListener('click', () => {
    if (tlsState.playing) stopTlsPlay();
    else startTlsPlay();
  });
  document.getElementById('tls-reset').addEventListener('click', startTlsPlay);
  document.getElementById('tls-prev').addEventListener('click', () => {
    stopTlsPlay();
    if (tlsState.step > 1) { tlsState.step--; tlsState.selected = tlsState.step; renderTls(); }
  });
  document.getElementById('tls-next').addEventListener('click', () => {
    stopTlsPlay();
    const maxStep = tlsState.mitm ? 5 : 8;
    if (tlsState.step < maxStep) { tlsState.step++; tlsState.selected = tlsState.step; renderTls(); }
  });
  document.getElementById('tls-mitm-btn').addEventListener('click', () => {
    stopTlsPlay();
    tlsState.mitm = !tlsState.mitm;
    tlsState.step = tlsState.mitm ? 5 : 8;
    tlsState.selected = tlsState.mitm ? 5 : 8;
    renderTls();
  });
  document.getElementById('tls-regen-keys').addEventListener('click', () => {
    const buf = new Uint32Array(3);
    crypto.getRandomValues(buf);
    tlsState.clientPriv = BigInt(buf[0]) * 10007n + 19n;
    tlsState.serverPriv = BigInt(buf[1]) * 10009n + 23n;
    tlsState.malloryPriv = BigInt(buf[2]) * 10037n + 29n;
    renderTls();
  });

  /* =====================================================================
     INITIALIZE ALL 4 MODULES
     ===================================================================== */
  runShaSelfTest();
  renderDh();
  renderSha(false);
  renderMerkle();
  renderTls();

  window.CryptoLab = {
    state: () => ({
      tab: document.querySelector('[role=tab][aria-selected=true]')?.id || 'tab-dh',
      merkle: merkleState,
      tls: { step: tlsState.step, mitm: tlsState.mitm },
    }),
    sha256Hex,
    modPow: (b, e, m) => modPow(BigInt(b), BigInt(e), BigInt(m)).toString(),
  };
})();
