/* =====================================================================
 * GeneLab Stage 3 — 简化 2D 电荷折叠构象 + 64 格标准 RNA 密码子速查盘
 *   · 多肽链依据疏水 / 极性 / 正电 / 负电靶向分布在 2D 平面折叠成球串蛋白
 *   · 点击折叠珠子 / 密码子格 / 上方氨基酸卡片 → 双向联动高亮同义密码子
 * ===================================================================== */
(function () {
  'use strict';
  const GL = window.GeneLab;
  const E = window.GeneEngine;
  if (!GL || !E) return;
  const $ = (id) => document.getElementById(id);
  const COLUMNS = ['U', 'C', 'A', 'G'];
  const W = 560, H = 350;

  let gridBuilt = false;
  let pendingCodon = '';
  let selectedCodon = '';
  let lastFoldKey = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function propStyle(pm) {
    return '--prop-color:' + pm.color + ';--prop-soft:' + pm.soft + ';--prop-border:' + pm.border;
  }

  /* =====================================================================
   * 64 格密码子速查盘（静态结构一次构建）
   * ===================================================================== */
  function buildCodonGrid() {
    const grid = $('codonGrid');
    if (!grid) return;
    let html = '';
    for (let c = 0; c < 4; c++) {
      const b1 = COLUMNS[c];
      html += '<div class="codon-col" data-b1="' + b1 + '">';
      html += '<div class="codon-col-head">第1位 <b>' + b1 + '</b></div>';
      for (let r = 0; r < 4; r++) {
        const b2 = COLUMNS[r];
        html += '<div class="codon-block">';
        html += '<div class="codon-block-head"><span>' + b1 + b2 + ' _</span><span>第3位 U C A G</span></div>';
        for (let k = 0; k < 4; k++) {
          const b3 = COLUMNS[k];
          const codon = b1 + b2 + b3;
          const info = E.CODON_MAP[codon];
          if (!info) continue;
          const pm = E.PROP_META[info.prop] || E.PROP_META.stop;
          const cls = ['codon-tile'];
          if (info.isStart) cls.push('is-start');
          if (info.isStop) cls.push('is-stop');
          const abbr = info.isStop ? 'Stop' : info.abbr;
          const title = codon + ' → ' + (info.isStop ? '终止' : info.cn + ' ' + info.en + '（' + info.abbr + ' / ' + info.aa + '）') + ' · ' + pm.label;
          html += '<button type="button" class="' + cls.join(' ') + '" data-codon="' + codon + '" data-aa="' + esc(info.aa) + '" data-prop="' + info.prop + '" style="' + propStyle(pm) + '" title="' + esc(title) + '">' +
            '<span class="c-dot"></span>' +
            '<span class="c-codon">' + codon + '</span>' +
            '<span class="c-abbr">' + abbr + '</span>' +
            '</button>';
        }
        html += '</div>';
      }
      html += '</div>';
    }
    grid.innerHTML = html;
    grid.classList.remove('has-selection');
    gridBuilt = true;
  }

  /* =====================================================================
   * 第三幕 · 2D 电荷折叠构象 SVG
   * ===================================================================== */
  function smoothSvgPath(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    let d = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ' C ' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ', ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ', ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
    }
    return d;
  }

  function renderFold(state) {
    const svg = $('foldSvg');
    const badge = $('foldBadge');
    const note = $('foldNote');
    if (!svg) return;
    const tr = state.analysis.translation;
    const residues = tr.residues;
    const diag = state.diagnosis || { type: 'none' };
    const props = { hydrophobic: 0, polar: 0, positive: 0, negative: 0 };
    residues.forEach((r) => { if (props[r.prop] != null) props[r.prop]++; });

    /* 徽标与说明 */
    let badgeText = '无翻译产物';
    let badgeTone = 'tone-danger';
    let noteText = '';
    if (!tr.hasStart || !residues.length) {
      badgeText = '未检测到起始 AUG';
      badgeTone = 'tone-danger';
      noteText = '未检测到起始密码子 AUG：核糖体无法组装起始复合体，当前没有可折叠的多肽链。仍可在右侧 64 格密码子盘中自由查询任意密码子的编码与同义家族。';
    } else {
      const n = residues.length;
      const ce = diag.codonEffect;
      const refN = state.referenceAnalysis && state.referenceAnalysis.translation ? state.referenceAnalysis.translation.residues.length : n;
      if (diag.type === 'none') { badgeText = n + ' aa · 折叠完成'; badgeTone = 'tone-ok'; }
      else if (diag.type === 'synonymous') { badgeText = n + ' aa · 构象不变'; badgeTone = 'tone-ok'; }
      else if (diag.type === 'missense') { badgeText = n + ' aa · 错义 ' + (ce ? ce.refAa + '→' + ce.mutAa : '1 处'); badgeTone = 'tone-warn'; }
      else if (diag.type === 'nonsense') { badgeText = '截断 · ' + n + ' aa'; badgeTone = 'tone-danger'; }
      else if (diag.type === 'frameshift') { badgeText = '移码错乱 · ' + n + ' aa'; badgeTone = 'tone-danger'; }
      else if (diag.type === 'start_lost') { badgeText = '起始丢失 · 异常蛋白'; badgeTone = 'tone-danger'; }
      else if (diag.type === 'inframe_indel') { badgeText = n + ' aa · 整码改变'; badgeTone = 'tone-warn'; }
      else if (diag.type === 'readthrough') { badgeText = n + ' aa · 通读延长'; badgeTone = 'tone-warn'; }
      else { badgeText = n + ' aa · 突变蛋白'; badgeTone = 'tone-warn'; }

      noteText = n + ' 个残基按电荷 / 疏水性折叠：疏水 ' + props.hydrophobic + ' · 极性 ' + props.polar + ' · 正电 ' + props.positive + ' · 负电 ' + props.negative + '。疏水侧链聚于核心，极性与带电残基暴露于表面（简化物理示意）。';
      if (diag.type === 'nonsense') {
        noteText += ' 提前终止（' + (ce ? ce.refCodon + '→' + ce.mutCodon : diag.tagline) + '）使蛋白由 ' + refN + ' aa 截断为 ' + n + ' aa，C 端缺失 ' + Math.max(0, refN - n) + ' 个残基！';
      } else if (diag.type === 'missense') {
        noteText += ' 错义突变：' + (ce ? '密码子 ' + ce.codonNumber + ' ' + ce.refCodon + '→' + ce.mutCodon + '（' + ce.refAbbr + ' ' + ce.refCn + ' → ' + ce.mutAbbr + ' ' + ce.mutCn + '）' : diag.tagline) + '，局部构象发生改变。';
      } else if (diag.type === 'frameshift') {
        noteText += ' 移码使下游密码子全部错组：当前序列 ' + tr.aaString + '。';
      } else if (diag.type === 'readthrough') {
        noteText += ' 原终止密码子被破坏，核糖体继续通读，多肽链延长至 ' + n + ' aa。';
      } else if (diag.type === 'inframe_indel') {
        noteText += ' 整码插入 / 缺失，阅读框保持，仅局部残基增减。';
      } else if (diag.type === 'synonymous') {
        noteText += ' 碱基改变未影响氨基酸序列，折叠构象与野生型完全一致。';
      } else if (diag.type === 'start_lost') {
        noteText += ' 起始密码子丢失，翻译起点改变，产物严重异常。';
      } else if (diag.type !== 'none') {
        noteText += ' 多处序列变化导致折叠构象偏离野生型。';
      }
    }
    if (badge) {
      badge.textContent = badgeText;
      badge.className = 'fold-badge' + (badgeTone ? ' ' + badgeTone : '');
    }
    if (note) note.textContent = noteText;

    /* SVG 主体 */
    if (!tr.hasStart || !residues.length) {
      svg.innerHTML =
        '<ellipse cx="280" cy="175" rx="150" ry="104" fill="none" stroke="rgba(125,211,252,0.1)" stroke-dasharray="4 7"/>' +
        '<text x="280" y="168" text-anchor="middle" class="fold-empty-text">未检测到起始密码子 AUG</text>' +
        '<text x="280" y="190" text-anchor="middle" class="fold-empty-text" style="font-size:11px">核糖体无法起始翻译，无多肽链可折叠</text>';
      lastFoldKey = state.template;
      return;
    }

    const fold = E.foldResidues(residues, { width: W, height: H });
    const pts = fold.points || [];
    if (!pts.length) { svg.innerHTML = ''; return; }
    const pathD = smoothSvgPath(pts);
    const refRes = state.referenceAnalysis && state.referenceAnalysis.translation ? state.referenceAnalysis.translation.residues : [];
    const mutatedIdx = {};
    if (refRes.length) {
      for (let i = 0; i < Math.min(residues.length, refRes.length); i++) {
        if (residues[i].aa !== refRes[i].aa || residues[i].codon !== refRes[i].codon) mutatedIdx[i] = true;
      }
    }

    let html = '';
    /* 电荷环带参考线：疏水核心 / 中间层 / 带电表面 */
    html += '<g class="fold-guides" aria-hidden="true">' +
      '<ellipse cx="280" cy="175" rx="168" ry="146" fill="none" stroke="rgba(125,211,252,0.08)" stroke-width="1" stroke-dasharray="2 7"/>' +
      '<ellipse cx="280" cy="175" rx="132" ry="112" fill="none" stroke="rgba(69,214,232,0.1)" stroke-width="1" stroke-dasharray="2 7"/>' +
      '<ellipse cx="280" cy="175" rx="94" ry="72" fill="rgba(245,185,66,0.04)" stroke="rgba(245,185,66,0.18)" stroke-width="1.2" stroke-dasharray="4 6"/>' +
      '<text x="280" y="336" text-anchor="middle" fill="rgba(143,168,194,0.55)" font-size="9" font-family="Consolas, monospace" letter-spacing="1">疏水核心（内圈） · 极性中间层 · 带电表面（外圈）</text>' +
      '</g>';
    /* 骨架（光晕 + 主线） */
    html += '<path d="' + pathD + '" fill="none" stroke="rgba(96,180,255,0.13)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>';
    html += '<path class="fold-backbone" d="' + pathD + '"/>';

    /* N端 / C端 标签 */
    const first = pts[0], second = pts[1] || { x: first.x + 24, y: first.y };
    const last = pts[pts.length - 1], prev = pts[pts.length - 2] || { x: last.x - 24, y: last.y };
    function endPos(p, other) {
      const dx = p.x - other.x, dy = p.y - other.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: clamp(p.x + dx / len * (p.r + 18), 24, W - 24), y: clamp(p.y + dy / len * (p.r + 18) + 3, 16, H - 10) };
    }
    const nPos = endPos(first, second);
    const cPos = endPos(last, prev);
    html += '<text class="fold-end-label" x="' + nPos.x.toFixed(1) + '" y="' + nPos.y.toFixed(1) + '" text-anchor="middle">N端</text>';
    html += '<text class="fold-end-label" x="' + cPos.x.toFixed(1) + '" y="' + cPos.y.toFixed(1) + '" text-anchor="middle">C端</text>';

    /* 突变位点提示（错义） */
    if (diag.type === 'missense' && diag.codonEffect) {
      const ci = diag.codonEffect.codonNumber - 1;
      const mutPt = pts[ci];
      if (mutPt) {
        html += '<circle cx="' + mutPt.x + '" cy="' + mutPt.y + '" r="' + (mutPt.r + 7) + '" fill="none" stroke="#ffb340" stroke-width="1.8" stroke-dasharray="4 3" opacity="0.9"/>';
      }
    }

    /* 残基珠子 */
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const isMut = !!mutatedIdx[i] && diag.type !== 'none';
      const title = '第 ' + pt.pos + ' 位 · ' + (pt.isStart ? '起始 ' : '') + pt.abbr + ' ' + pt.cn + '（' + pt.aa + '）· 密码子 ' + pt.codon + ' · ' + pt.propLabel + (isMut ? ' · 突变残基' : '');
      html += '<g class="fold-bead" data-aa="' + esc(pt.aa) + '" data-pos="' + pt.pos + '" data-codon="' + esc(pt.codon) + '" tabindex="0" role="button" aria-label="' + esc(title) + '">' +
        '<title>' + esc(title) + '</title>' +
        '<circle class="bead-halo" cx="' + pt.x + '" cy="' + pt.y + '" r="' + (pt.r + 7.5) + '" fill="' + pt.propColor + '" opacity="0.24"/>' +
        '<circle class="bead-core" cx="' + pt.x + '" cy="' + pt.y + '" r="' + pt.r + '" fill="' + pt.propColor + '" stroke="rgba(255,255,255,0.42)" stroke-width="1.6"/>' +
        '<text x="' + pt.x + '" y="' + (pt.y + 4).toFixed(1) + '" text-anchor="middle">' + esc(pt.aa) + '</text>' +
        '<text class="bead-pos" x="' + pt.x + '" y="' + (pt.y + pt.r + 9.5).toFixed(1) + '" text-anchor="middle">' + pt.pos + '</text>' +
        '</g>';
    }

    /* 无义突变：截断醒目标注 */
    if (diag.type === 'nonsense') {
      const lp = last;
      const lx = clamp(lp.x + (lp.x > W / 2 ? -8 : 8), 30, W - 30);
      const ly = clamp(lp.y - lp.r - 16, 22, H - 20);
      const anchor = lp.x > W / 2 ? 'end' : 'start';
      html += '<circle cx="' + lp.x + '" cy="' + lp.y + '" r="' + (lp.r + 8) + '" fill="none" stroke="#ff4d6d" stroke-width="2.2" stroke-dasharray="5 3"/>' +
        '<text x="' + lx + '" y="' + ly + '" text-anchor="' + anchor + '" fill="#ff9fb0" font-size="10.5" font-weight="700" font-family="Microsoft YaHei, sans-serif">✕ 提前终止 · 仅 ' + residues.length + ' aa（C 端缺失）</text>';
    }
    svg.innerHTML = html;

    /* 同步 active 状态（若已有选择） */
    syncFoldActive(state);
    lastFoldKey = state.template;
  }

  function syncFoldActive(state) {
    const svg = $('foldSvg');
    if (!svg) return;
    const aa = state.selectedAa;
    const pos = state.selectedResiduePos;
    svg.querySelectorAll('.fold-bead').forEach((g) => {
      const gAa = g.getAttribute('data-aa');
      const gPos = Number(g.getAttribute('data-pos'));
      const active = !!aa && (pos != null ? gPos === pos : gAa === aa);
      g.classList.toggle('is-active', active);
    });
  }

  /* =====================================================================
   * 选择联动：折叠珠子 ↔ 64 格密码子盘 ↔ 说明
   * ===================================================================== */
  function updateCodonGrid(state) {
    const grid = $('codonGrid');
    if (!grid) return;
    const aa = state.selectedAa;
    grid.classList.toggle('has-selection', !!aa);
    grid.querySelectorAll('.codon-tile').forEach((tile) => {
      const isSyn = !!aa && tile.dataset.aa === aa;
      const isCur = !!selectedCodon && tile.dataset.codon === selectedCodon;
      tile.classList.toggle('is-synonym', isSyn);
      tile.classList.toggle('is-current', isCur);
      tile.setAttribute('aria-pressed', isSyn ? 'true' : 'false');
    });
  }

  function updateCodonInfo(state) {
    const el = $('codonInfo');
    if (!el) return;
    const aa = state.selectedAa;
    if (!aa) {
      el.innerHTML = '<strong>点击任意密码子</strong>，或点击左侧折叠珠子 / 上方氨基酸卡片 → 高亮该氨基酸的全部同义密码子，并显示中英文名、三字母缩写、极性 / 电荷属性。';
      return;
    }
    if (aa === '*') {
      const stops = E.CODON_TABLE.filter((c) => c.isStop).map((c) => c.codon);
      el.innerHTML = '<strong>终止密码子 Stop</strong> · 不编码氨基酸' +
        ' · <span class="syn">' + stops.join(' ') + '</span>（共 ' + stops.length + ' 个）' +
        ' · 任一终止密码子进入核糖体 A 位即招募释放因子，触发肽链释放与核糖体解离。';
      return;
    }
    const def = E.AA_DEFS[aa];
    if (!def) { el.innerHTML = ''; return; }
    const pm = E.PROP_META[def.prop];
    const codons = E.CODON_TABLE.filter((c) => c.aa === aa).map((c) => c.codon);
    const tr = state.analysis.translation;
    const matching = tr.residues.filter((r) => r.aa === aa);
    const pos = state.selectedResiduePos != null ? state.selectedResiduePos : null;
    const chargeText = def.charge > 0 ? '+1 正电荷（碱性）' : def.charge < 0 ? '−1 负电荷（酸性）' : '0（不带电）';
    let where = '';
    if (matching.length) {
      where = pos && tr.residues[pos - 1] && tr.residues[pos - 1].aa === aa
        ? ' · 当前蛋白第 <strong>' + pos + '</strong> 位（密码子 ' + tr.residues[pos - 1].codon + '）'
        : ' · 当前蛋白出现 ' + matching.length + ' 次（第 ' + matching.map((r) => r.pos).join('、') + ' 位）';
    } else {
      where = ' · 当前蛋白中未出现该氨基酸';
    }
    el.innerHTML = '<strong>' + def.cn + ' ' + def.en + '</strong>（' + def.abbr + ' / ' + def.aa + '）' +
      where +
      ' · <span class="prop-tag" style="' + propStyle(pm) + '"><i class="prop-dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:' + pm.color + ';margin-right:4px;vertical-align:middle"></i>' + pm.label + '</span>' +
      ' · 电荷：' + chargeText +
      ' · 同义密码子 <strong>' + codons.length + '</strong> 个：<span class="syn">' + codons.join(' ') + '</span>' +
      (selectedCodon ? ' · 所选密码子 <strong>' + selectedCodon + '</strong>' : '');
  }

  function refreshSelection(state) {
    syncFoldActive(state);
    updateCodonGrid(state);
    updateCodonInfo(state);
  }

  function handleBeadSelect(g) {
    if (!g) return;
    GL.selectAa(g.getAttribute('data-aa'), Number(g.getAttribute('data-pos')), 'fold');
  }

  function bindEvents() {
    const svg = $('foldSvg');
    if (svg) {
      svg.addEventListener('click', (ev) => {
        const g = ev.target && ev.target.closest ? ev.target.closest('.fold-bead') : null;
        if (g) handleBeadSelect(g);
      });
      svg.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        const g = ev.target && ev.target.closest ? ev.target.closest('.fold-bead') : null;
        if (!g) return;
        ev.preventDefault();
        handleBeadSelect(g);
      });
    }
    const grid = $('codonGrid');
    if (grid) {
      grid.addEventListener('click', (ev) => {
        const tile = ev.target && ev.target.closest ? ev.target.closest('.codon-tile') : null;
        if (!tile) return;
        const codon = tile.dataset.codon;
        const info = E.CODON_MAP[codon];
        if (!info) return;
        pendingCodon = codon;
        GL.selectAa(info.aa, undefined, 'codon-grid');
      });
    }
  }

  /* =====================================================================
   * 模块生命周期
   * ===================================================================== */
  function onState(state) {
    if (!gridBuilt) buildCodonGrid();
    const aa = state.selectedAa;
    if (!aa) selectedCodon = '';
    else {
      const tr = state.analysis.translation;
      if (!tr.residues.some((r) => r.aa === aa) && aa !== '*') {
        // 氨基酸不在当前蛋白中时保留 codon-grid 所选密码子
        if (selectedCodon && E.CODON_MAP[selectedCodon] && E.CODON_MAP[selectedCodon].aa !== aa) selectedCodon = '';
      }
    }
    renderFold(state);
    refreshSelection(state);
    const badge = $('st3Badge');
    if (badge) {
      const n = state.analysis.translation.residues.length;
      badge.textContent = n > 0 ? ('折叠 · ' + n + ' aa · 64 密码子') : '折叠 · 64 密码子';
    }
  }

  function onAaSelect(state) {
    if (!gridBuilt) buildCodonGrid();
    if (pendingCodon) {
      selectedCodon = pendingCodon;
      pendingCodon = '';
    } else if (state.selectedAa) {
      const tr = state.analysis.translation;
      const pos = state.selectedResiduePos;
      if (pos != null && tr.residues[pos - 1]) selectedCodon = tr.residues[pos - 1].codon;
      else if (state.selectedAa === '*') selectedCodon = '';
      else selectedCodon = '';
    } else {
      selectedCodon = '';
    }
    refreshSelection(state);
  }

  function init() {
    if (!gridBuilt) buildCodonGrid();
    bindEvents();
  }

  GL.registerModule('stage3', {
    init: init,
    onState: onState,
    onAaSelect: onAaSelect,
    /* 测试辅助 */
    getSelectedCodon: () => selectedCodon,
    selectCodon: (codon) => {
      const info = E.CODON_MAP[codon];
      if (!info) return false;
      pendingCodon = codon;
      GL.selectAa(info.aa, undefined, 'codon-grid');
      return true;
    }
  });
})();