/* =====================================================================
 * GeneLab CRISPR-Cas9 模块
 *   · gRNA 输入 / 校验 / 双链 NGG PAM 扫描 / 候选靶点列表
 *   · 野生型同源供体模板预览（HDR Donor）
 *   · Cas9–gRNA 核糖核蛋白复合体 Canvas 动画：
 *       ① 扫描靶点 → ② PAM 锁定 → ③ 双链剪切(DSB) → ④ HDR 精准修复 → ⑤ 蛋白复原
 *   · 调用引擎 repairWithHdr 真实修复病变序列，并回写核心状态刷新全部视图
 * ===================================================================== */
(function () {
  'use strict';
  const GL = window.GeneLab;
  const E = window.GeneEngine;
  if (!GL || !E) return;
  const $ = (id) => document.getElementById(id);
  const W = 700, H = 380, CY = 214;
  const FONT_SANS = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
  const FONT_MONO = 'Consolas, "Cascadia Code", monospace';

  const T_SCAN = 1.2, T_LOCK = 2.0, T_CUT = 3.1, T_HDR = 4.8, T_DONE = 6.2;
  const PHASES = ['scan', 'lock', 'cut', 'hdr', 'done'];
  const PHASE_LABEL = {
    scan: '① 扫描靶点', lock: '② PAM 锁定', cut: '③ 双链剪切', hdr: '④ HDR 修复', done: '⑤ 蛋白复原'
  };

  let inited = false;
  let lastTemplate = '';
  let anim = null;
  let rafId = 0;
  let lastTs = 0;
  let paused = false;

  /* ---------- 基础工具 ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function baseColor(b) { return (E.BASE_STYLE[b] || { color: '#cbd5e1' }).color; }
  function propColor(prop) { return (E.PROP_META[prop] || E.PROP_META.stop).color; }
  function state() { return GL.state; }

  function prepCanvas(canvas, w, h) {
    if (!canvas) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || canvas.parentElement && canvas.parentElement.clientWidth || w;
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssW * (h / w) * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) { canvas.width = pxW; canvas.height = pxH; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(pxW / w, 0, 0, pxH / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return ctx;
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
  function drawPill(ctx, x, y, text, opts) {
    opts = opts || {};
    const size = opts.size || 10.5;
    ctx.save();
    ctx.font = (opts.weight || 600) + ' ' + size + 'px ' + (opts.mono ? FONT_MONO : FONT_SANS);
    const w = ctx.measureText(text).width + (opts.padX || 14);
    const h = opts.height || (size + 12);
    const px = opts.align === 'right' ? x - w : opts.align === 'center' ? x - w / 2 : x;
    roundRectPath(ctx, px, y - h / 2, w, h, h / 2);
    ctx.fillStyle = opts.bg || 'rgba(8,22,38,.88)';
    ctx.fill();
    if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.fillStyle = opts.color || '#cfe5fa';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px + (opts.padX || 14) / 2, y + 0.5);
    ctx.restore();
    return { x: px, y: y - h / 2, w: w, h: h };
  }
  function drawSparkle(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - size, y); ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size); ctx.lineTo(x, y + size);
    ctx.stroke();
    ctx.restore();
  }

  /* =====================================================================
   * 状态与 UI 渲染
   * ===================================================================== */
  function selectedHit(st) {
    st = st || state();
    const gr = st.guideResult;
    if (!gr || !gr.ok || !gr.hits || !gr.hits.length) return null;
    const idx = st.selectedHitIndex;
    if (idx == null || idx < 0 || idx >= gr.hits.length) return null;
    return gr.hits[idx];
  }
  function displayHit() {
    if (anim && anim.hit && (anim.active || anim.failed || anim.result)) return anim.hit;
    return selectedHit();
  }
  function getFocusPos(st) {
    const diffs = st.diffs || [];
    if (diffs.length) {
      const d = diffs[0];
      if (d.curIdx != null) return clamp(d.curIdx, 0, Math.max(0, st.template.length - 1));
      if (d.refIdx != null) return clamp(d.refIdx, 0, Math.max(0, st.template.length - 1));
    }
    if (st.event && st.event.pos != null) return clamp(st.event.pos, 0, Math.max(0, st.template.length - 1));
    return Math.floor((st.template.length - 1) / 2);
  }
  function hitCoversLesion(st, hit) {
    if (!hit) return false;
    const diffs = st.diffs || [];
    return diffs.some((d) => {
      const p = d.curIdx != null ? d.curIdx : d.refIdx;
      return p != null && hit.covers(p);
    });
  }
  function setStatus(html, cls) {
    const el = $('cas9Status');
    if (!el) return;
    el.innerHTML = html;
    el.className = 'cas9-status' + (cls ? ' ' + cls : '');
  }
  function setSectionStatus(s) {
    const el = $('crisprSection');
    if (el) el.dataset.status = s;
  }
  function updateGrnaMsg() {
    const msg = $('grnaMsg');
    const input = $('grnaInput');
    if (!msg || !input) return;
    const st = state();
    const raw = input.value;
    if (!raw || !raw.trim()) {
      input.classList.remove('invalid');
      msg.className = 'grna-msg';
      msg.textContent = '可手动输入 10–30 nt gRNA（标准 SpCas9 为 20 nt），或一键填入针对当前位点的示例 gRNA。';
      return;
    }
    const v = E.validateGuide(raw);
    if (!v.ok) {
      input.classList.add('invalid');
      msg.className = 'grna-msg err';
      msg.textContent = v.error;
      return;
    }
    input.classList.remove('invalid');
    const gc = Math.round(E.gcContent(v.guide) * 100);
    const lenNote = v.guide.length !== 20 ? '（非标准 20 nt）' : '';
    const res = st.guideResult;
    if (res && res.ok && res.guide === v.guide) {
      const repairedNoMatch = !res.hits.length && !!anim && !!anim.result;
      if (repairedNoMatch) {
        msg.className = 'grna-msg ok';
        msg.textContent = '✓ HDR 修复完成：原 gRNA 在修复后的野生型序列上不再匹配（避免二次切割）。';
      } else if (res.hits.length) {
        msg.className = 'grna-msg ' + (res.warning ? 'warn' : 'ok');
        msg.textContent = '✓ 扫描完成：' + res.hits.length + ' 个 NGG 靶点 · ' + res.guide.length + ' nt' + lenNote + ' · GC ' + gc + '%' + (res.warning ? ' · ' + res.warning : '');
      } else {
        msg.className = 'grna-msg warn';
        msg.textContent = '未找到匹配的 protospacer + NGG PAM；请核对 gRNA 或改选新序列。' + (res.warning ? ' ' + res.warning : '');
      }
    } else {
      msg.className = 'grna-msg' + (v.guide.length !== 20 ? ' warn' : '');
      msg.textContent = '✓ gRNA 合法 · ' + v.guide.length + ' nt' + lenNote + ' · GC ' + gc + '% · 点击「扫描 NGG 靶点」定位 PAM。';
    }
  }

  function renderHitList() {
    const el = $('hitList');
    if (!el) return;
    const st = state();
    if (anim && anim.result) {
      el.innerHTML = '<div class="hit-empty" style="border-color:rgba(46,230,160,.42);background:rgba(46,230,160,.07);color:#bdf7e3">✓ HDR 精准修复完成：病变碱基已恢复为野生型；原 gRNA 靶点已不再匹配（避免二次切割）。</div>';
      return;
    }
    const gr = st.guideResult;
    if (!gr || !gr.ok) {
      const errText = gr && gr.error ? esc(gr.error) : '';
      el.innerHTML = '<div class="hit-empty">尚未扫描：输入 gRNA 向导序列后点击「扫描 NGG 靶点」，或点击「一键填入示例 gRNA」自动匹配当前突变位点。' +
        (errText ? '<br><span style="color:#ff97aa">' + errText + '</span>' : '') + '</div>';
      return;
    }
    const hits = gr.hits || [];
    if (!hits.length) {
      el.innerHTML = '<div class="hit-empty">未找到与当前 gRNA 匹配的靶点（编码链 protospacer + NGG，或模板链 CCN + 反向互补 protospacer）。' +
        '若序列刚发生突变，请点击「一键填入示例 gRNA」重新设计向导。</div>';
      return;
    }
    const running = !!(anim && anim.active);
    let html = '';
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const act = i === st.selectedHitIndex;
      const covers = hitCoversLesion(st, h);
      html += '<button type="button" class="hit-item' + (act ? ' active' : '') + '" data-hit-index="' + i + '"' + (running ? ' disabled' : '') + ' aria-pressed="' + (act ? 'true' : 'false') + '">' +
        '<span class="hit-main">' +
          '<span class="hit-title"><span class="hit-idx">#' + (i + 1) + '</span>' + esc(h.strandLabel) + ' 靶点 · PAM ' + esc(h.pam) + '</span>' +
          '<span class="hit-sub">protospacer 第 ' + (h.protospacerStart + 1) + '–' + (h.protospacerEnd + 1) + ' 位（' + h.protospacerLen + ' nt） · <span class="pam">PAM ' + esc(h.pam) + '</span>（第 ' + (h.pamStart + 1) + '–' + (h.pamEnd + 1) + ' 位） · 切点 ' + esc(h.cutLabel) + '</span>' +
        '</span>' +
        (covers ? '<span class="hit-cover">覆盖病变</span>' : '') +
        '</button>';
    }
    el.innerHTML = html;
  }

  function renderHdrDonor() {
    const el = $('hdrDonor');
    if (!el) return;
    const st = state();
    const hit = displayHit();
    if (!hit) {
      el.innerHTML = '<div class="donor-head">HDR 同源供体模板<span>待选择靶点</span></div>' +
        '<div>选择上方 gRNA 靶点后，将在此展示野生型参考同源供体序列、同源窗口与待修复的病变碱基。</div>';
      return;
    }
    const ref = st.referenceTemplate;
    const diffs = st.diffs || [];
    const winStart = hit.protospacerStart;
    const winEnd = Math.min(hit.protospacerEnd, ref.length - 1);
    const refSet = new Set();
    diffs.forEach((d) => { if (d.refIdx != null) refSet.add(d.refIdx); });
    let seqHtml = '';
    for (let i = winStart; i <= winEnd; i++) {
      const ch = ref[i];
      if (refSet.has(i)) seqHtml += '<span class="donor-base" title="供体提供野生型 ' + ch + '">' + ch + '</span>';
      else seqHtml += ch;
    }
    const insideDiffs = diffs.filter((d) => {
      const p = d.curIdx != null ? d.curIdx : d.refIdx;
      return p != null && hit.covers(p);
    });
    let lesionHtml = '';
    const repaired = !!(anim && anim.result);
    if (repaired) {
      lesionHtml = '✓ HDR 修复已完成：窗口内病变碱基已按野生型供体模板恢复，当前序列与参考野生型一致。';
    } else if (!diffs.length) {
      lesionHtml = '当前序列与参考野生型一致，无病变位点需要修复；可先制造突变（如镰刀突变）再启动 HDR。';
    } else if (!insideDiffs.length) {
      lesionHtml = '<span style="color:#ffb3c0">⚠ 所选靶点窗口未覆盖任何病变位点，HDR 将无法精准修复；请改选标记「覆盖病变」的靶点。</span>';
    } else {
      lesionHtml = '待修复病变：' + insideDiffs.slice(0, 4).map((d) => {
        if (d.kind === 'sub') return '第 ' + (d.refIdx + 1) + ' 位 <span class="donor-lesion">' + d.curBase + '</span> → <span class="donor-base">' + d.refBase + '</span>';
        if (d.kind === 'ins') return '第 ' + (d.curIdx + 1) + ' 位多余插入 <span class="donor-lesion">+' + d.curBase + '</span>（供体将剔除）';
        return '第 ' + (d.refIdx + 1) + ' 位缺失 <span class="donor-lesion">Δ' + d.refBase + '</span>（供体将补回 <span class="donor-base">' + d.refBase + '</span>）';
      }).join('；') + '。';
    }
    el.innerHTML = '<div class="donor-head">HDR 同源供体模板（野生型参考）<span>同源窗口 第 ' + (winStart + 1) + '–' + (winEnd + 1) + ' 位 · ' + Math.max(0, winEnd - winStart + 1) + ' bp</span></div>' +
      '<span class="donor-seq">' + seqHtml + '</span>' +
      '<div style="margin-top:6px">' + lesionHtml + '</div>';
  }

  function updateChips(phase, failed, finished) {
    const wrap = $('cas9Phases');
    if (!wrap) return;
    const spans = wrap.querySelectorAll('span[data-phase]');
    const curIdx = phase ? PHASES.indexOf(phase) : -1;
    spans.forEach((sp) => {
      const p = sp.getAttribute('data-phase');
      const i = PHASES.indexOf(p);
      sp.classList.remove('active', 'done', 'cut');
      if (failed) {
        if (i <= 2) sp.classList.add('done');
      } else if (finished) {
        sp.classList.add('done');
      } else if (curIdx >= 0) {
        if (i < curIdx) sp.classList.add('done');
        else if (i === curIdx) {
          sp.classList.add('active');
          if (p === 'cut') sp.classList.add('cut');
        }
      }
    });
  }
  function resetChips() { updateChips(null, false, false); }

  function setRunningUI(running) {
    const ids = ['grnaInput', 'fillGrnaBtn', 'scanGrnaBtn', 'cas9Btn'];
    ids.forEach((id) => {
      const el = $(id);
      if (el) el.disabled = !!running;
    });
    const wrap = $('cas9Phases');
    if (wrap) wrap.setAttribute('aria-busy', running ? 'true' : 'false');
    const sec = $('crisprSection');
    if (sec) sec.classList.toggle('is-running', !!running);
    const hitList = $('hitList');
    if (hitList) hitList.querySelectorAll('.hit-item').forEach((b) => { b.disabled = !!running; });
  }

  function syncStatusForReady() {
    const st = state();
    if (anim && (anim.active || anim.result || anim.failed)) return;
    const gr = st.guideResult;
    if (!gr || !gr.ok) {
      if (gr && !gr.ok && gr.error && (st.guide || '').trim()) {
        setStatus('gRNA 校验失败：' + esc(gr.error), 'is-warn');
      } else {
        setStatus('输入 gRNA 向导序列并点击「扫描 NGG 靶点」；系统会在编码链与模板链上扫描匹配的 protospacer 与 <b>NGG PAM</b> 锚点。', '');
      }
      setSectionStatus('idle');
      return;
    }
    const hits = gr.hits || [];
    if (!hits.length) {
      setStatus('未找到与当前 gRNA 匹配的 NGG 靶点：请检查向导序列，或点击「一键填入示例 gRNA」按当前突变位点重新设计向导。', 'is-warn');
      setSectionStatus('idle');
      return;
    }
    const idx = st.selectedHitIndex;
    const hit = selectedHit(st);
    if (!hit) {
      setStatus('已扫描到 ' + hits.length + ' 个 NGG 靶点，请在上方列表点击选择一个靶点。', 'is-active');
      setSectionStatus('ready');
      return;
    }
    const diffs = st.diffs || [];
    const covers = hitCoversLesion(st, hit);
    const wild = diffs.length === 0;
    const head = '已选中靶点 #' + (idx + 1) + '（' + hit.strandLabel + ' · PAM ' + hit.pam + ' · 切点 ' + hit.cutLabel + '）';
    if (wild) {
      setStatus(head + '；当前序列为野生型，无病变位点需要 HDR 修复。可先制造突变（如镰刀突变）再启动修复；直接启动将演练扫描 / 剪切并在 HDR 阶段提示已是野生型。', 'is-active');
    } else if (covers) {
      setStatus(head + '，靶点窗口覆盖病变位点；点击「启动 Cas9 修复」播放扫描 → PAM 锁定 → 双链剪切 → HDR 野生型精准修复。', 'is-active');
    } else {
      setStatus(head + '，但窗口未覆盖病变位点，HDR 将无法精准修复；请改选标记「覆盖病变」的靶点。', 'is-warn');
    }
    setSectionStatus('ready');
  }

  
  /* ---------- gRNA 扫描与自动选择 ---------- */
  function scanGuide(raw, opts) {
    opts = opts || {};
    if (anim && anim.active) return false;
    const st = state();
    const input = $('grnaInput');
    const res = E.scanGrna(st.template, raw);
    const norm = res && res.guide != null ? res.guide : E.normalizeGuideInput(raw);
    st.guide = norm;
    if (input && !opts.noInputSync) input.value = norm;
    if (res && res.ok) {
      st.guide = res.guide;
      if (input) input.value = res.guide;
      st.guideResult = res;
    } else {
      st.guideResult = { ok: false, error: (res && res.error) || 'gRNA 无效', guide: norm, hits: [] };
    }
    // 取消旧的完成 / 失败 / 运行姿态
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    lastTs = 0;
    anim = null;
    setRunningUI(false);
    resetChips();
    if (!st.guideResult.ok) {
      st.selectedHitIndex = -1;
      updateGrnaMsg(); renderHitList(); renderHdrDonor(); syncStatusForReady();
      if (!opts.skipDecorate) GL.decorateTracks();
      drawCas9();
      return false;
    }
    const hits = st.guideResult.hits;
    if (!hits.length) {
      st.selectedHitIndex = -1;
    } else {
      const diffs = st.diffs || [];
      let idx = -1;
      if (diffs.length) {
        idx = hits.findIndex((h) => hitCoversLesion(st, h));
      }
      if (idx < 0 && opts.preferredSpan != null) {
        idx = hits.findIndex((h) => h.spanStart === opts.preferredSpan && (!opts.preferredStrand || h.strand === opts.preferredStrand));
      }
      if (idx < 0 && opts.preferredGuide) {
        idx = hits.findIndex((h) => h.guide === opts.preferredGuide);
      }
      if (idx < 0) idx = 0;
      st.selectedHitIndex = idx;
    }
    updateGrnaMsg();
    renderHitList();
    renderHdrDonor();
    syncStatusForReady();
    if (!opts.skipDecorate) GL.decorateTracks();
    drawCas9();
    return hits.length > 0;
  }

  function fillExampleGuide() {
    if (anim && anim.active) return;
    const st = state();
    const input = $('grnaInput');
    const focus = getFocusPos(st);
    const sug = E.suggestGrna(st.template, focus, 20);
    if (!sug) {
      if (input) input.value = st.guide || '';
      updateGrnaMsg();
      setStatus('当前序列长度不足，或没有可用的 NGG PAM 位点，无法自动生成 20 nt 示例 gRNA；请手动输入 10–30 nt 向导序列。', 'is-warn');
      setSectionStatus('idle');
      renderHitList();
      GL.decorateTracks();
      drawCas9();
      GL.toast('未找到可自动填入的 gRNA 示例', 'warn');
      return;
    }
    if (input) input.value = sug.guide;
    st.guide = sug.guide;
    scanGuide(sug.guide, { preferredSpan: sug.spanStart, preferredStrand: sug.strand, preferredGuide: sug.guide });
    const gr = st.guideResult;
    const hits = gr && gr.ok ? gr.hits : [];
    if (hits.length) {
      const h = selectedHit(st) || hits[0];
      GL.toast('已填入示例 gRNA（20 nt）并锁定 ' + h.strandLabel + ' 靶点 · PAM ' + h.pam, 'ok');
    } else {
      GL.toast('已填入示例 gRNA，但当前序列未找到匹配靶点', 'warn');
    }
  }

  /* =====================================================================
   * Cas9 Canvas 绘制
   * ===================================================================== */
  function drawBackdrop(ctx) {
    const bg = ctx.createRadialGradient(W / 2, CY - 8, 20, W / 2, CY - 8, 430);
    bg.addColorStop(0, 'rgba(48,38,104,0.46)');
    bg.addColorStop(0.55, 'rgba(14,24,56,0.2)');
    bg.addColorStop(1, 'rgba(3,9,18,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = 'rgba(125,211,252,0.04)';
    ctx.lineWidth = 1;
    for (let y = 44; y < H; y += 42) {
      ctx.beginPath(); ctx.moveTo(24, y); ctx.lineTo(W - 24, y); ctx.stroke();
    }
    ctx.restore();
  }
  function drawBaseOnStrand(ctx, x, y, base, size, alpha) {
    const st = E.BASE_STYLE[base];
    if (!st) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 ' + size.toFixed(1) + 'px ' + FONT_MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = st.color;
    ctx.fillText(base, x, y);
    ctx.restore();
  }
  function strokeLadderStrand(ctx, pts, color, broken, cutX, gapHalf) {
    if (!pts.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    if (pts.length === 1) {
      ctx.moveTo(pts[0].x - 4, pts[0].y);
      ctx.lineTo(pts[0].x + 4, pts[0].y);
    } else {
      let pen = false;
      for (let i = 0; i < pts.length - 1; i++) {
        const xm = (pts[i].x + pts[i + 1].x) / 2;
        const inGap = broken && gapHalf > 0 && Math.abs(xm - cutX) < gapHalf;
        if (!inGap) {
          if (!pen) { ctx.moveTo(pts[i].x, pts[i].y); pen = true; }
          ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        } else {
          pen = false;
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }
  function interpYAtX(pts, x) {
    if (!pts.length) return CY;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
    for (let i = 0; i < pts.length - 1; i++) {
      if (x >= pts[i].x && x <= pts[i + 1].x) {
        const span = pts[i + 1].x - pts[i].x || 1;
        const k = (x - pts[i].x) / span;
        return lerp(pts[i].y, pts[i + 1].y, k);
      }
    }
    return pts[pts.length - 1].y;
  }

  function drawCas9() {
    const canvas = $('cas9Canvas');
    if (!canvas) return;
    const ctx = prepCanvas(canvas, W, H);
    if (!ctx) return;
    drawBackdrop(ctx);
    const st = state();
    const n = st.template.length;
    if (!n) return;

    /* 决定当前画面模式 */
    let hit = null, mode = 'idle', t = 0;
    if (anim) {
      hit = anim.hit;
      if (anim.active) { mode = 'run'; t = anim.t; }
      else if (anim.result) { mode = 'done'; t = T_DONE; }
      else if (anim.failed) { mode = 'fail'; t = T_HDR; }
      else { anim = null; }
    }
    if (!anim) {
      const gr = st.guideResult;
      const hits = gr && gr.ok ? (gr.hits || []) : [];
      hit = (st.selectedHitIndex >= 0 && hits[st.selectedHitIndex]) ? hits[st.selectedHitIndex] : null;
      mode = hit ? 'ready' : 'idle';
    }
    const phase = mode === 'run'
      ? (t < T_SCAN ? 'scan' : t < T_LOCK ? 'lock' : t < T_CUT ? 'cut' : t < T_HDR ? 'hdr' : 'done')
      : mode;

    const scanT = clamp(t / T_SCAN, 0, 1);
    const lockT = clamp((t - T_SCAN) / (T_LOCK - T_SCAN), 0, 1);
    const cutT = clamp((t - T_LOCK) / (T_CUT - T_LOCK), 0, 1);
    const hdrT = clamp((t - T_CUT) / (T_HDR - T_CUT), 0, 1);
    const doneT = clamp((t - T_HDR) / (T_DONE - T_HDR), 0, 1);

    /* 几何映射 */
    const x0 = 42, x1 = 658;
    const dx = n > 1 ? (x1 - x0) / (n - 1) : 0;
    const X = (col) => n === 1 ? W / 2 : x0 + clamp(col, 0, n - 1) * dx;
    let px0 = W / 2, px1 = W / 2, targetCx = W / 2, cutX = W / 2, pamCx = W / 2;
    if (hit) {
      px0 = X(hit.protospacerStart);
      px1 = X(hit.protospacerEnd);
      targetCx = clamp((px0 + px1) / 2, 118, W - 118);
      cutX = clamp(X(hit.cutIndex) + dx * 0.5, 34, W - 34);
      pamCx = (X(hit.pamStart) + X(hit.pamEnd)) / 2;
    }

    /* 时间轴驱动的气泡 / 断裂 / 供体 / 复合体参数 */
    let bubbleOpen = 0, gapHalf = 0, broken = false, flash = 0;
    let donorAlpha = 0, donorY = -40, repairFlash = 0;
    let complexX = targetCx, complexAlpha = 1;
    const visualDone = mode === 'done' || (mode === 'run' && t >= T_HDR);
    if (mode === 'run') {
      if (t < T_HDR) {
        if (t >= T_SCAN) bubbleOpen = easeInOut(clamp(lockT / 0.55, 0, 1));
        if (t >= T_CUT) {
          /* 气泡在 HDR 末期随断口愈合一起收拢 */
          bubbleOpen = 1 - easeInOut(clamp((hdrT - 0.58) / 0.38, 0, 1));
        }
        if (t >= T_LOCK && cutT > 0.48) {
          broken = true;
          flash = Math.max(0, Math.sin(clamp((cutT - 0.42) / 0.26, 0, 1) * Math.PI));
          let g = 4 + 10 * easeOutCubic(clamp((cutT - 0.48) / 0.32, 0, 1));
          if (t >= T_CUT) {
            const close = easeInOut(clamp((hdrT - 0.55) / 0.32, 0, 1));
            g *= (1 - close);
            if (close >= 0.995) broken = false;
          }
          gapHalf = g;
        }
        if (t >= T_CUT) {
          donorAlpha = clamp(hdrT / 0.12, 0, 1) * (1 - clamp((hdrT - 0.82) / 0.18, 0, 1));
          donorY = lerp(-40, 76, easeOutCubic(clamp(hdrT / 0.45, 0, 1)));
          repairFlash = Math.sin(clamp((hdrT - 0.5) / 0.2, 0, 1) * Math.PI);
        }
      } else {
        bubbleOpen = 0; broken = false; gapHalf = 0; donorAlpha = 0;
      }
      complexX = t < T_SCAN ? lerp(92, targetCx, easeInOut(scanT)) : targetCx + Math.sin(t * 2.6) * 2.2;
      if (t < T_CUT) complexAlpha = 1;
      else if (t < T_HDR) complexAlpha = 1 - 0.45 * easeInOut(clamp((hdrT - 0.6) / 0.4, 0, 1));
      else complexAlpha = 0;
    } else if (mode === 'ready') {
      bubbleOpen = 0; complexX = targetCx; complexAlpha = 0.95;
    } else if (mode === 'idle') {
      complexX = 104 + Math.sin(performance.now() / 900) * 6; complexAlpha = 0.8;
    } else if (mode === 'fail') {
      bubbleOpen = 0.55; broken = true; gapHalf = 8; complexX = targetCx; complexAlpha = 0.75;
    } else if (mode === 'done') {
      bubbleOpen = 0; broken = false; gapHalf = 0; complexAlpha = 0;
    }

    const bubbleFactor = (i) => {
      if (!hit) return 0;
      const a = hit.spanStart, b = hit.spanEnd;
      if (i >= a && i <= b) return 1;
      if (i === a - 1 || i === b + 1) return 0.42;
      return 0;
    };
    const topPts = [], botPts = [];
    for (let i = 0; i < n; i++) {
      const wave = Math.sin(i * 0.55) * 3;
      const sep = (hit ? bubbleFactor(i) : 0) * bubbleOpen * 20;
      const x = X(i);
      topPts.push({ x: x, y: CY - 24 + wave - sep });
      botPts.push({ x: x, y: CY + 24 - wave + sep });
    }

    /* 靶点区域底光 */
    if (hit) {
      const gx0 = X(hit.protospacerStart) - dx * 0.5;
      const gw = Math.max(8, X(hit.protospacerEnd) - X(hit.protospacerStart) + dx);
      const pamX0 = X(hit.pamStart) - dx * 0.5;
      const pamW = Math.max(6, X(hit.pamEnd) - X(hit.pamStart) + dx);
      if (visualDone) {
        const g = ctx.createRadialGradient(targetCx, CY, 8, targetCx, CY, Math.max(110, gw * 0.8));
        g.addColorStop(0, 'rgba(46,230,160,0.26)');
        g.addColorStop(1, 'rgba(46,230,160,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(targetCx, CY, Math.max(110, gw * 0.8), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(56,189,248,0.06)';
        ctx.fillRect(gx0, CY - 62, gw, 124);
        ctx.fillStyle = 'rgba(255,179,64,' + (0.11 + 0.05 * Math.sin(t * 3 + 1)).toFixed(3) + ')';
        ctx.fillRect(pamX0, CY - 56, pamW, 112);
        // 扫描接近时 PAM 脉冲
        if (mode === 'run' && t < T_SCAN) {
          const near = clamp(1 - Math.abs(complexX - targetCx) / 150, 0, 1);
          ctx.strokeStyle = 'rgba(255,179,64,' + (0.25 + 0.45 * near * Math.abs(Math.sin(t * 7))).toFixed(3) + ')';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 4]);
          ctx.strokeRect(pamX0 - 2, CY - 58, pamW + 4, 116);
          ctx.setLineDash([]);
        }
      }
    }

    /* Cas9–gRNA 复合体（位于 DNA 后方，随后 DNA 叠在其上形成"夹持"通道） */
    if (complexAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = complexAlpha;
      /* 光晕 */
      const halo = ctx.createRadialGradient(complexX, CY, 14, complexX, CY, 128);
      halo.addColorStop(0, 'rgba(155,140,255,0.3)');
      halo.addColorStop(0.6, 'rgba(120,110,255,0.1)');
      halo.addColorStop(1, 'rgba(120,110,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(complexX, CY, 128, 0, Math.PI * 2); ctx.fill();

      /* 扫描拖尾 */
      if (mode === 'run' && t < T_SCAN) {
        for (let k = 1; k <= 7; k++) {
          const tx = complexX - k * 18;
          if (tx < 34) break;
          ctx.fillStyle = 'rgba(125,211,252,' + (0.26 - k * 0.032).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(tx, CY + Math.sin(t * 6 + k) * 8, 3.2 - k * 0.22, 0, Math.PI * 2); ctx.fill();
        }
      }
      /* 两侧钳臂 */
      ctx.strokeStyle = 'rgba(176,168,255,0.4)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(complexX - 56, CY - 74);
      ctx.quadraticCurveTo(complexX - 82, CY, complexX - 56, CY + 72);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(complexX + 56, CY - 74);
      ctx.quadraticCurveTo(complexX + 82, CY, complexX + 56, CY + 72);
      ctx.stroke();

      ctx.shadowColor = 'rgba(155,140,255,0.62)';
      ctx.shadowBlur = 22;
      const topGrad = ctx.createLinearGradient(complexX - 64, CY - 108, complexX + 64, CY - 44);
      topGrad.addColorStop(0, 'rgba(168,150,255,0.9)');
      topGrad.addColorStop(0.55, 'rgba(110,120,250,0.82)');
      topGrad.addColorStop(1, 'rgba(72,150,240,0.78)');
      ctx.fillStyle = topGrad;
      ctx.strokeStyle = 'rgba(214,222,255,0.66)';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, complexX - 60, CY - 106, 120, 60, 26); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(complexX - 34, CY - 101, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(complexX + 34, CY - 101, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      /* 底部核酸酶叶 */
      const cutPulse = (mode === 'run' && t >= T_LOCK && t < T_CUT) ? (0.35 + 0.65 * Math.max(0, Math.sin(cutT * Math.PI * 2))) : 0;
      const botGrad = ctx.createLinearGradient(complexX - 64, CY + 44, complexX + 64, CY + 104);
      botGrad.addColorStop(0, 'rgba(96,132,255,0.86)');
      botGrad.addColorStop(0.55, 'rgba(130,112,250,0.84)');
      botGrad.addColorStop(1, 'rgba(72,170,235,0.78)');
      ctx.fillStyle = botGrad;
      ctx.shadowColor = cutPulse > 0 ? 'rgba(255,77,109,0.8)' : 'rgba(120,130,255,0.55)';
      ctx.strokeStyle = cutPulse > 0 ? 'rgba(255,130,155,' + (0.55 + 0.45 * cutPulse).toFixed(2) + ')' : 'rgba(190,215,255,0.62)';
      ctx.lineWidth = cutPulse > 0 ? 2.4 : 1.6;
      roundRectPath(ctx, complexX - 60, CY + 46, 120, 54, 24); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(complexX - 34, CY + 94, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(complexX + 34, CY + 94, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      /* 内部纹理珠 */
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = 'rgba(236,242,255,0.34)';
        ctx.beginPath();
        ctx.arc(complexX - 38 + k * 19, CY - 85 + Math.sin(k * 1.7 + t * 2) * 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(complexX - 32 + k * 17, CY + 65 + Math.cos(k * 1.5 + t * 2) * 3, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.shadowColor = 'rgba(18,14,64,0.85)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = 'rgba(246,248,255,0.94)';
      ctx.font = '700 10px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('REC 识别叶', complexX, CY - 77);
      ctx.fillText('HNH / RuvC 核酸酶叶', complexX, CY + 73);
      ctx.restore();
    }

    /* DNA 碱基对横档 */
    for (let i = 0; i < n; i++) {
      const x = topPts[i].x;
      if (broken && Math.abs(x - cutX) < gapHalf) continue;
      const bf = hit ? bubbleFactor(i) : 0;
      if (bf * bubbleOpen > 0.3) continue;
      const yT = topPts[i].y, yB = botPts[i].y;
      const grad = ctx.createLinearGradient(x, yT, x, yB);
      grad.addColorStop(0, baseColor(st.analysis.coding[i]));
      grad.addColorStop(1, baseColor(st.template[i]));
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, yT); ctx.lineTo(x, yB); ctx.stroke();
      ctx.fillStyle = baseColor(st.analysis.coding[i]);
      ctx.beginPath(); ctx.arc(x, yT, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = baseColor(st.template[i]);
      ctx.beginPath(); ctx.arc(x, yB, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    /* DNA 双链骨架（剪切处断开） */
    strokeLadderStrand(ctx, topPts, 'rgba(96,190,255,0.95)', broken, cutX, gapHalf);
    strokeLadderStrand(ctx, botPts, 'rgba(255,196,100,0.95)', broken, cutX, gapHalf);

    /* 断开端红色发光 */
    if (broken) {
      const yT = interpYAtX(topPts, cutX);
      const yB = interpYAtX(botPts, cutX);
      [-1, 1].forEach((side) => {
        const ex = cutX + side * gapHalf;
        [yT, yB].forEach((ey) => {
          ctx.save();
          ctx.shadowColor = 'rgba(255,77,109,0.95)';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#ff6b84';
          ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        });
      });
      if (flash > 0.02) {
        ctx.save();
        const g = ctx.createRadialGradient(cutX, CY, 4, cutX, CY, 80);
        g.addColorStop(0, 'rgba(255,220,225,' + (0.75 * flash).toFixed(3) + ')');
        g.addColorStop(0.45, 'rgba(255,77,109,' + (0.42 * flash).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,77,109,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cutX, CY, 80, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    /* 链上碱基字母（仅高亮靶点窗口，避免整条双链过度拥挤） */
    const letterFs = clamp(7.6, 10.8, dx * 0.8);
    if (hit) {
      for (let i = hit.spanStart; i <= hit.spanEnd && i < n; i++) {
        if (i < 0) continue;
        if (broken && Math.abs(X(i) - cutX) < gapHalf) continue;
        drawBaseOnStrand(ctx, X(i), topPts[i].y, st.analysis.coding[i], letterFs, 1);
        drawBaseOnStrand(ctx, X(i), botPts[i].y, st.template[i], letterFs, 1);
      }
    }

    /* PAM 金黄色高亮盒 */
    if (hit && !visualDone) {
      const isCodingPam = hit.strand === 'coding';
      for (let i = hit.pamStart; i <= hit.pamEnd; i++) {
        if (i < 0 || i >= n) continue;
        const y = isCodingPam ? topPts[i].y : botPts[i].y;
        const x = X(i);
        const w = Math.max(10, Math.min(21, dx * 0.86));
        const h = 17;
        const pulse = 0.6 + 0.4 * Math.sin(t * 6 + i);
        ctx.save();
        ctx.shadowColor = 'rgba(255,179,64,0.9)';
        ctx.shadowBlur = mode === 'run' ? 8 + 6 * pulse : 6;
        roundRectPath(ctx, x - w / 2, y - h / 2, w, h, 4);
        ctx.fillStyle = 'rgba(52,33,4,0.94)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,179,64,0.95)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ffd27f';
        ctx.font = '800 ' + Math.min(11, Math.max(8, letterFs)).toFixed(1) + 'px ' + FONT_MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isCodingPam ? st.analysis.coding[i] : st.template[i], x, y + 0.5);
      }
      const pamYBase = isCodingPam
        ? Math.min(topPts[hit.pamStart].y, topPts[Math.min(n - 1, hit.pamEnd)].y)
        : Math.max(botPts[hit.pamStart].y, botPts[Math.min(n - 1, hit.pamEnd)].y);
      const pamLabelY = clamp(isCodingPam ? pamYBase - 23 : pamYBase + 23, 38, H - 20);
      drawPill(ctx, clamp(pamCx, 46, W - 56), pamLabelY, 'PAM ' + hit.pam, {
        align: 'center', size: 9.5, mono: true, bg: 'rgba(40,27,7,0.92)', border: 'rgba(255,179,64,0.7)', color: '#ffce7a', padX: 10, height: 18
      });
    }

    /* protospacer 标尺：底部细括号 + 左上角信息徽标，避免遮挡 Cas9 复合体 */
    if (hit) {
      const bx0 = X(hit.protospacerStart), bx1 = X(hit.protospacerEnd);
      if (!visualDone && bubbleOpen < 0.05) {
        let maxBot = -Infinity;
        for (let i = hit.protospacerStart; i <= Math.min(n - 1, hit.protospacerEnd); i++) maxBot = Math.max(maxBot, botPts[i].y);
        const by = clamp(maxBot + 15, 60, H - 45);
        ctx.save();
        ctx.strokeStyle = 'rgba(56,189,248,0.5)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(bx0, by + 5); ctx.lineTo(bx0, by); ctx.lineTo(bx1, by); ctx.lineTo(bx1, by + 5);
        ctx.stroke();
        ctx.restore();
      }
      drawPill(ctx, 22, 24, 'gRNA 靶向 · ' + hit.protospacerLen + ' nt · 第 ' + (hit.protospacerStart + 1) + '–' + (hit.protospacerEnd + 1) + ' 位', {
        align: 'left', size: 9.5, mono: false, bg: 'rgba(7,26,44,0.92)', border: 'rgba(56,189,248,0.48)', color: '#b9e2ff', padX: 12, height: 20
      });
    }

    /* gRNA 向导链（与互补链配对） */
    if (hit && !visualDone && (mode === 'ready' || mode === 'fail' || (mode === 'run' && t >= T_SCAN * 0.85))) {
      const pairTop = hit.strand === 'template'; // 模板链 PAM → gRNA 与编码链(上链)配对
      const pairPts = pairTop ? topPts : botPts;
      let guideY;
      if (mode === 'ready') guideY = CY - 2;
      else {
        let sum = 0, cnt = 0;
        for (let i = hit.protospacerStart; i <= Math.min(n - 1, hit.protospacerEnd); i++) { sum += pairPts[i].y; cnt++; }
        guideY = pairTop ? (sum / Math.max(1, cnt)) + 17 : (sum / Math.max(1, cnt)) - 17;
      }
      const gx0 = X(hit.protospacerStart), gx1 = X(hit.protospacerEnd);
      ctx.save();
      ctx.strokeStyle = 'rgba(96,225,255,0.92)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(56,189,248,0.85)';
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(gx0, guideY); ctx.lineTo(gx1, guideY); ctx.stroke();
      ctx.restore();
      /* 碱基配对短齿 + 向导碱基圆点 */
      for (let i = hit.protospacerStart; i <= Math.min(n - 1, hit.protospacerEnd); i++) {
        const x = X(i);
        if (broken && Math.abs(x - cutX) < gapHalf) continue;
        const py = pairPts[i].y;
        if (mode !== 'ready') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,196,100,0.48)';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(x, guideY); ctx.lineTo(x, py); ctx.stroke();
          ctx.restore();
        }
        const gb = E.RNA_COMP[st.template[i]] || 'A';
        ctx.fillStyle = baseColor(gb);
        ctx.beginPath(); ctx.arc(x, guideY, dx >= 8 ? 2.5 : 1.8, 0, Math.PI * 2); ctx.fill();
      }
      /* 发夹骨架（向导 5′ 端外侧） */
      const loopX = clamp(gx0 - 12, 24, W - 24);
      ctx.save();
      ctx.strokeStyle = 'rgba(96,225,255,0.8)';
      ctx.fillStyle = 'rgba(6,26,44,0.88)';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(56,189,248,0.6)';
      ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(loopX, guideY, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = 'rgba(150,228,255,0.9)';
      ctx.font = '600 8.5px ' + FONT_MONO;
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 4;
      if (gx0 < 70) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('gRNA', loopX + 11, guideY - 12);
      } else {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('gRNA', loopX, guideY - 10);
      }
      ctx.restore();
    }

    /* 剪切剪刀 */
    if ((mode === 'run' && t >= T_LOCK && t < T_CUT) || mode === 'fail') {
      const sc = mode === 'fail' ? 0.62 : cutT;
      const openAng = sc < 0.4 ? lerp(0.7, 0.66, sc / 0.4) : sc < 0.52 ? lerp(0.66, 0.08, (sc - 0.4) / 0.12) : lerp(0.08, 0.55, (sc - 0.52) / 0.48);
      const scAlpha = sc > 0.74 && mode === 'run' ? clamp(1 - (sc - 0.74) / 0.26, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = scAlpha;
      ctx.translate(cutX, CY - 2);
      ctx.rotate(-0.3);
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.rotate(s * openAng);
        ctx.strokeStyle = '#ffe0e6';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255,77,109,0.95)';
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(34, 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,130,155,0.95)';
        ctx.lineWidth = 2.4;
        ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.arc(-14, -7 * s, 6.5, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#ffe3e8';
      ctx.shadowColor = 'rgba(255,77,109,0.95)';
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    /* HDR 同源供体模板滑入 */
    if (mode === 'run' && t >= T_CUT && donorAlpha > 0.02) {
      const cx = targetCx;
      const boxW = 180, boxH = 48, by = donorY;
      ctx.save();
      ctx.globalAlpha = donorAlpha;
      ctx.shadowColor = 'rgba(46,230,160,0.72)';
      ctx.shadowBlur = 18;
      roundRectPath(ctx, cx - boxW / 2, by - boxH / 2, boxW, boxH, 12);
      ctx.fillStyle = 'rgba(6,36,32,0.95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(46,230,160,0.88)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#a8f5d8';
      ctx.font = '600 9.5px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HDR 同源供体模板（野生型）', cx, by - 13);
      const lesion = anim && anim.lesion;
      const refSeq = st.referenceTemplate;
      const refCenter = lesion && lesion.refIdx != null ? lesion.refIdx : (lesion && lesion.col != null ? lesion.col : (hit ? hit.cutIndex : 0));
      for (let k = 0; k < 5; k++) {
        const idx = refCenter + (k - 2);
        const ch = refSeq[idx] != null ? refSeq[idx] : '·';
        const tx = cx - 52 + k * 26, ty = by + 8;
        if (k === 2 && lesion) {
          ctx.save();
          ctx.shadowColor = 'rgba(46,230,160,0.95)';
          ctx.shadowBlur = 12;
          roundRectPath(ctx, tx - 11, ty - 10, 22, 20, 6);
          ctx.fillStyle = 'rgba(46,230,160,0.94)';
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#03251b';
          ctx.font = '800 12px ' + FONT_MONO;
          ctx.fillText(ch, tx, ty + 0.5);
        } else {
          roundRectPath(ctx, tx - 9, ty - 8, 18, 16, 4);
          ctx.fillStyle = 'rgba(46,230,160,0.12)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(46,230,160,0.3)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = 'rgba(190,245,225,0.88)';
          ctx.font = '700 10px ' + FONT_MONO;
          ctx.fillText(ch, tx, ty + 0.5);
        }
      }
      ctx.restore();
      const arrowY0 = by + 25, arrowY1 = CY - 62;
      if (arrowY1 > arrowY0 + 8) {
        ctx.save();
        ctx.globalAlpha = donorAlpha * 0.6;
        ctx.strokeStyle = '#6ef0c4';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(cx, arrowY0); ctx.lineTo(cx, arrowY1); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    /* HDR 修复闪光 + 病变位点状态 */
    if (mode === 'run' && t >= T_CUT && !visualDone) {
      const lesion = anim && anim.lesion;
      const repairedNow = hdrT >= 0.52;
      if (lesion) {
        const lx = clamp(hit ? X(lesion.col) : W / 2, 70, W - 70);
        if (repairFlash > 0.02) {
          ctx.save();
          ctx.globalAlpha = repairFlash;
          const g = ctx.createRadialGradient(lx, CY, 4, lx, CY, 60);
          g.addColorStop(0, 'rgba(46,230,160,0.6)');
          g.addColorStop(1, 'rgba(46,230,160,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lx, CY, 60, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          for (let k = 0; k < 6; k++) {
            const rad = 18 + 26 * (1 - repairFlash);
            drawSparkle(ctx, lx + Math.cos(k * 1.05) * rad, CY + Math.sin(k * 1.05) * rad * 0.7, 5, k % 2 ? '#8ff0cd' : '#ffe2a0', repairFlash * 0.9);
          }
        }
        const text = repairedNow
          ? ('✓ 已精准修复：' + (lesion.kind === 'sub' ? lesion.mutBase + ' → ' + lesion.healthyBase : '恢复野生型序列'))
          : ('病变位点：' + (lesion.kind === 'sub' ? lesion.mutBase + ' → 待修复（供体 ' + lesion.healthyBase + '）' : (lesion.kind === 'del' ? '碱基缺失 · 待补回' : '多余插入 · 待剔除')));
        drawPill(ctx, lx, 334, text, {
          align: 'center', size: 10.5,
          bg: repairedNow ? 'rgba(8,40,36,0.94)' : 'rgba(48,16,26,0.94)',
          border: repairedNow ? 'rgba(46,230,160,0.65)' : 'rgba(255,77,109,0.65)',
          color: repairedNow ? '#a8f5d8' : '#ffb3c0',
          padX: 14, height: 24
        });
      }
    }

    /* 完成 / 失败 顶层提示与修复后蛋白串 */
    if (visualDone) {
      const recovered = anim && anim.result && anim.result.restoredWildtype;
      drawPill(ctx, W / 2, 56, recovered ? '✓ HDR 精准修复完成 · 健康蛋白已复原' : '✓ HDR 修复完成 · 靶点窗口内病变已纠正', {
        align: 'center', size: 12, bg: 'rgba(8,44,36,0.94)', border: 'rgba(46,230,160,0.65)', color: '#a8f5d8', padX: 20, height: 28
      });
      const tr = st.analysis.translation;
      if (tr.hasStart && tr.residues.length) {
        const res = tr.residues;
        const show = Math.min(res.length, 28);
        const spacing = Math.min(16, 500 / Math.max(1, show));
        const totalW = (show - 1) * spacing;
        const startX = W / 2 - totalW / 2 + 22;
        ctx.save();
        ctx.fillStyle = 'rgba(168,245,216,0.8)';
        ctx.font = '600 10px ' + FONT_SANS;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('修复后蛋白', 28, 344);
        ctx.restore();
        for (let k = 0; k < show; k++) {
          const bx = startX + k * spacing;
          const by = 344;
          ctx.save();
          ctx.shadowColor = propColor(res[k].prop);
          ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fillStyle = propColor(res[k].prop); ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#04111c';
          ctx.font = '800 7.6px ' + FONT_MONO;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(res[k].aa, bx, by + 0.4);
        }
        if (res.length > show) {
          ctx.fillStyle = 'rgba(168,245,216,0.7)';
          ctx.font = '600 10px ' + FONT_MONO;
          ctx.textAlign = 'left';
          ctx.fillText('…+' + (res.length - show), Math.min(W - 46, startX + totalW + 12), 344);
        }
      }
    }
    if (mode === 'fail') {
      const isWild = anim && anim.failKind === 'wildtype';
      drawPill(ctx, W / 2, 56, isWild ? '当前序列已是野生型 · HDR 无需修复' : '所选靶点窗口未覆盖病变位点 · HDR 未执行', {
        align: 'center', size: 12,
        bg: isWild ? 'rgba(48,36,8,0.94)' : 'rgba(48,14,24,0.94)',
        border: isWild ? 'rgba(255,179,64,0.68)' : 'rgba(255,77,109,0.68)',
        color: isWild ? '#ffe0b0' : '#ffb3c0', padX: 18, height: 27
      });
      drawPill(ctx, W / 2, H - 24, isWild ? 'Cas9 已完成靶点锁定与双链剪切演练；请先制造突变，再设计覆盖病变的 gRNA 启动 HDR 修复' : 'DNA 已被 Cas9 剪出双链断裂；请改选标记「覆盖病变」的靶点，或重新填入示例 gRNA', {
        align: 'center', size: 10, bg: 'rgba(8,22,38,0.88)', border: 'rgba(125,211,252,0.22)', color: '#a9c6e0', padX: 14, height: 23
      });
    }
    if (mode === 'idle' || mode === 'ready') {
      const readyHint = st.template === st.referenceTemplate
        ? '已锁定 NGG 靶点 · 制造突变（如镰刀突变）后点击「启动 Cas9 修复」'
        : '已锁定 NGG 靶点 · 点击「启动 Cas9 修复」播放扫描 → PAM 锁定 → 剪切 → HDR 修复';
      drawPill(ctx, W / 2, H - 25, mode === 'idle'
        ? '输入 gRNA 并点击「扫描 NGG 靶点」→ 在双链 DNA 上定位 protospacer 与 NGG PAM'
        : readyHint, {
        align: 'center', size: 10.5,
        bg: mode === 'idle' ? 'rgba(8,22,38,0.88)' : 'rgba(8,28,46,0.92)',
        border: mode === 'idle' ? 'rgba(125,211,252,0.24)' : 'rgba(56,189,248,0.4)',
        color: mode === 'idle' ? '#a9c6e0' : '#bfe3ff', padX: 16, height: 25
      });
    }

    /* 5′ / 3′ 端标注 */
    ctx.save();
    ctx.font = '700 10px ' + FONT_MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(96,190,255,0.8)';
    ctx.fillText('5′', 22, topPts[0].y);
    ctx.fillText('3′', W - 14, topPts[n - 1].y);
    ctx.fillStyle = 'rgba(255,196,100,0.8)';
    ctx.fillText('3′', 22, botPts[0].y);
    ctx.fillText('5′', W - 14, botPts[n - 1].y);
    ctx.restore();

    /* 阶段胶囊 */
    let pillText = '等待 gRNA 扫描';
    let pillStyle = { bg: 'rgba(8,22,38,0.9)', border: 'rgba(125,211,252,0.28)', color: '#a9c6e0' };
    if (mode === 'ready') { pillText = '已锁定靶点 · 待启动'; pillStyle = { bg: 'rgba(8,30,48,0.92)', border: 'rgba(56,189,248,0.55)', color: '#bfe3ff' }; }
    else if (mode === 'run') {
      pillText = PHASE_LABEL[phase] || '进行中';
      if (phase === 'cut') pillStyle = { bg: 'rgba(48,14,24,0.94)', border: 'rgba(255,77,109,0.7)', color: '#ffc2cc' };
      else if (phase === 'done') pillStyle = { bg: 'rgba(8,44,36,0.94)', border: 'rgba(46,230,160,0.65)', color: '#a8f5d8' };
      else pillStyle = { bg: 'rgba(24,22,62,0.92)', border: 'rgba(155,140,255,0.6)', color: '#ddd7ff' };
    } else if (mode === 'done') { pillText = '⑤ 修复完成'; pillStyle = { bg: 'rgba(8,44,36,0.94)', border: 'rgba(46,230,160,0.65)', color: '#a8f5d8' }; }
    else if (mode === 'fail') { pillText = 'HDR 未执行'; pillStyle = { bg: 'rgba(48,14,24,0.94)', border: 'rgba(255,77,109,0.65)', color: '#ffb3c0' }; }
    drawPill(ctx, W - 22, 24, pillText, Object.assign({ align: 'right', size: 10, padX: 12, height: 21 }, pillStyle));
  }

  /* =====================================================================
   * 动画时间轴控制
   * ===================================================================== */
  function onPhaseEntered(phase, opts) {
    opts = opts || {};
    const st = state();
    updateChips(phase, false, false);
    if (anim && anim.result) {
      /* HDR 成功后的 done 阶段 */
      if (!opts.skipStatus) {
        const preview = anim.result;
        const msg = '✓ ' + preview.message + (preview.restoredWildtype ? ' 健康蛋白已恢复。' : '');
        setStatus(msg, 'is-success');
      }
      return;
    }
    setSectionStatus('running');
    if (phase === 'scan') {
      setStatus('① 扫描中：Cas9–gRNA 复合体沿 DNA 双链滑行，寻找与 gRNA 互补的 protospacer 以及 <b>NGG PAM</b> 锚点…', 'is-active');
    } else if (phase === 'lock') {
      const h = anim && anim.hit;
      setStatus('② PAM 锁定：识别 <b>' + (h ? h.pam : 'NGG') + '</b>（' + (h ? h.strandLabel : '') + '）→ 局部双链解旋，gRNA 与互补链配对形成 R-loop…', 'is-active');
    } else if (phase === 'cut') {
      setStatus('③ 双链剪切：HNH 与 RuvC 核酸酶结构域在 PAM 上游约 3 bp 处协同切开两条 DNA 链 → 双链断裂（DSB）！', 'is-active');
    } else if (phase === 'hdr') {
      setStatus('④ HDR 修复：野生型同源供体模板靠近断裂窗口，以同源重组方式将病变碱基精准改回野生型…', 'is-active');
    } else if (phase === 'done') {
      setStatus('⑤ 蛋白复原：DNA 双链重新连接，转录翻译恢复，健康蛋白重新表达。', 'is-success');
    }
  }

  function cancelAnim() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    lastTs = 0;
    paused = false;
    anim = null;
    setRunningUI(false);
    resetChips();
  }

  function handleHdrPoint() {
    if (!anim) return;
    anim.applied = true;
    const preview = anim.preview;
    if (!preview || !preview.ok) {
      const isWild = preview && preview.reason === 'already_wildtype';
      anim.failed = true;
      anim.failKind = isWild ? 'wildtype' : 'nocover';
      anim.failPreview = preview || null;
      anim.active = false;
      setRunningUI(false);
      updateChips(null, true, false);
      setSectionStatus(isWild ? 'blocked' : 'error');
      setStatus(isWild
        ? 'Cas9 已完成扫描、PAM 锁定与双链剪切演练；但当前序列已是野生型，没有需要 HDR 修复的病变碱基。请先制造突变（如镰刀突变），再设计覆盖病变的 gRNA 启动修复。'
        : esc((preview && preview.message) || 'HDR 无法精准修复：请选择覆盖病变位点的 gRNA 靶点。'), isWild ? 'is-warn' : 'is-error');
      renderHitList();
      renderHdrDonor();
      drawCas9();
      return;
    }
    anim.result = preview;
    anim.inApply = true;
    try {
      GL.applyExternalTemplate(preview.template, { reason: 'hdr', event: null, cas9Repaired: true, pushHistory: true, clearSelection: true });
    } finally {
      anim.inApply = false;
    }
    /* 在修复后的序列上重新扫描同一条 gRNA（通常不再匹配 → 避免二次切割） */
    const st = state();
    const gr = E.scanGrna(st.template, anim.hit.guide || st.guide || '');
    if (gr.ok) { st.guide = gr.guide; st.guideResult = gr; }
    else { st.guideResult = { ok: false, error: gr.error || '无效 gRNA', guide: anim.hit.guide || st.guide || '', hits: [] }; }
    st.selectedHitIndex = (gr.ok && gr.hits && gr.hits.length) ? 0 : -1;
    updateGrnaMsg();
    renderHitList();
    renderHdrDonor();
    onPhaseEntered('done', { skipStatus: true });
    const msg = '✓ ' + preview.message + (preview.restoredWildtype ? ' 健康蛋白已恢复。' : '');
    setStatus(msg, 'is-success');
    setSectionStatus('repaired');
    drawCas9();
    GL.toast('HDR 同源模板修复完成：已恢复野生型基因与健康蛋白！', 'ok');
  }

  function finishAnim() {
    if (!anim || !anim.active) return;
    anim.active = false;
    anim.t = T_DONE;
    setRunningUI(false);
    updateChips('done', false, true);
    drawCas9();
    if (!anim.failed && anim.result) {
      renderHitList();
      renderHdrDonor();
      updateGrnaMsg();
    }
  }

  function stepAnim() {
    if (!anim || !anim.active) return;
    if (anim.t >= T_HDR && !anim.applied && !anim.failed) {
      handleHdrPoint();
      if (!anim || !anim.active) return;
    }
    const phase = anim.t < T_SCAN ? 'scan' : anim.t < T_LOCK ? 'lock' : anim.t < T_CUT ? 'cut' : anim.t < T_HDR ? 'hdr' : 'done';
    if (phase !== anim.phase) {
      anim.phase = phase;
      onPhaseEntered(phase);
    }
    if (anim.t >= T_DONE) finishAnim();
  }

  function loop(ts) {
    if (!anim || !anim.active || paused) { rafId = 0; lastTs = 0; return; }
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.06) dt = 0.06;
    anim.t += dt;
    stepAnim();
    if (anim && anim.active) {
      drawCas9();
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = 0; lastTs = 0;
    }
  }

  function startCas9() {
    if (anim && anim.active) return false;
    const st = state();
    const hit = selectedHit(st);
    const gr = st.guideResult;
    if (!gr || !gr.ok || !hit) {
      const msg = !st.guide || !gr || !gr.ok
        ? '请先输入 gRNA 向导序列并点击「扫描 NGG 靶点」（或一键填入示例 gRNA），选择有效 NGG 靶点后再启动 Cas9 修复。'
        : '当前 gRNA 未找到匹配的 NGG 靶点，无法启动 Cas9 修复；请点击「一键填入示例 gRNA」重新设计向导。';
      setStatus(msg, 'is-warn');
      setSectionStatus('idle');
      GL.toast('请先扫描并选择有效的 NGG 靶点', 'warn');
      return false;
    }
    const preview = E.repairWithHdr(st.template, st.referenceTemplate, hit);
    const diffs = st.diffs || [];
    const inside = diffs.filter((d) => {
      const p = d.curIdx != null ? d.curIdx : d.refIdx;
      return p != null && hit.covers(p);
    });
    let lesion = null;
    if (preview && preview.ok && preview.repairedRefPositions && preview.repairedRefPositions.length && inside.length) {
      const d = inside[0];
      if (d.kind === 'sub') {
        lesion = { col: d.curIdx, refIdx: d.refIdx, mutBase: d.curBase, healthyBase: d.refBase, kind: 'sub' };
      } else if (d.kind === 'del') {
        lesion = { col: Math.min(st.template.length - 1, hit.cutIndex), refIdx: d.refIdx, mutBase: 'Δ', healthyBase: d.refBase, kind: 'del' };
      } else if (d.kind === 'ins') {
        lesion = { col: d.curIdx, refIdx: d.refIdx, mutBase: '+' + d.curBase, healthyBase: '', kind: 'ins' };
      }
    } else if (preview && preview.ok && preview.repairedRefPositions && preview.repairedRefPositions.length) {
      const rp = preview.repairedRefPositions[0];
      const refBase = st.referenceTemplate[rp] || '';
      const curBase = st.template[Math.min(st.template.length - 1, rp)] || '';
      lesion = { col: Math.min(st.template.length - 1, rp), refIdx: rp, mutBase: curBase, healthyBase: refBase, kind: 'sub' };
    }
    anim = {
      active: true, t: 0, phase: 'scan', hit: hit, guide: hit.guide || st.guide,
      preview: preview, lesion: lesion, applied: false, failed: false, failKind: '',
      result: null, inApply: false
    };
    lastTs = 0;
    paused = false;
    setRunningUI(true);
    setSectionStatus('running');
    renderHitList();
    onPhaseEntered('scan');
    drawCas9();
    rafId = requestAnimationFrame(loop);
    return true;
  }

  function resetCas9() {
    const st = state();
    cancelAnim();
    setSectionStatus('idle');
    if (st.guide && st.guide.trim()) {
      scanGuide(st.guide, { silent: true, skipDecorate: true });
    } else {
      st.guideResult = null;
      st.selectedHitIndex = -1;
      updateGrnaMsg();
      renderHitList();
      renderHdrDonor();
      syncStatusForReady();
    }
    if (st.cas9Repaired && st.template === st.referenceTemplate) {
      setStatus('演练已重置。当前序列已是 HDR 修复后的野生型；若需再次演练，请先制造新的突变（如镰刀突变），再点击「一键填入示例 gRNA」重新扫描并启动修复。', '');
      setSectionStatus('idle');
    } else {
      GL.toast('Cas9 演练已重置，可重新扫描或启动修复', 'ok');
    }
    GL.decorateTracks();
    drawCas9();
  }

  /* =====================================================================
   * 事件绑定与状态同步
   * ===================================================================== */
  function bindEvents() {
    const input = $('grnaInput');
    if (input) {
      input.addEventListener('input', () => {
        if (anim && anim.active) return;
        const st = state();
        st.guide = input.value;
        st.guideResult = null;
        st.selectedHitIndex = -1;
        cancelAnim();
        setSectionStatus('idle');
        updateGrnaMsg();
        renderHitList();
        renderHdrDonor();
        if (input.value.trim()) {
          setStatus('gRNA 已输入；点击「扫描 NGG 靶点」（或按 Enter）在编码链 / 模板链上寻找匹配的 protospacer 与 NGG PAM 锚点。', '');
        } else {
          setStatus('输入 gRNA 向导序列并点击「扫描 NGG 靶点」；系统会在编码链与模板链上扫描匹配的 protospacer 与 <b>NGG PAM</b> 锚点。', '');
        }
        GL.decorateTracks();
        drawCas9();
      });
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          if (!(anim && anim.active)) scanGuide(input.value);
        }
      });
    }
    const fillBtn = $('fillGrnaBtn');
    if (fillBtn) fillBtn.addEventListener('click', fillExampleGuide);
    const scanBtn = $('scanGrnaBtn');
    if (scanBtn) scanBtn.addEventListener('click', () => {
      if (anim && anim.active) return;
      const inp = $('grnaInput');
      scanGuide(inp ? inp.value : state().guide);
    });
    const hitList = $('hitList');
    if (hitList) {
      hitList.addEventListener('click', (ev) => {
        if (anim && anim.active) return;
        const btn = ev.target && ev.target.closest ? ev.target.closest('.hit-item') : null;
        if (!btn || btn.disabled) return;
        const st = state();
        const idx = Number(btn.dataset.hitIndex);
        const gr = st.guideResult;
        if (!gr || !gr.ok || !gr.hits || !gr.hits[idx]) return;
        st.selectedHitIndex = idx;
        cancelAnim();
        renderHitList();
        renderHdrDonor();
        syncStatusForReady();
        GL.decorateTracks();
        drawCas9();
      });
    }
    const cas9Btn = $('cas9Btn');
    if (cas9Btn) cas9Btn.addEventListener('click', startCas9);
    const resetBtn = $('resetCas9Btn');
    if (resetBtn) resetBtn.addEventListener('click', resetCas9);
  }

  function onState(st, opts) {
    try {
      if (anim && anim.inApply) {
        anim.inApply = false;
        lastTemplate = st.template;
        return;
      }
      const templateChanged = st.template !== lastTemplate;
      lastTemplate = st.template;
      if (anim) cancelAnim();
      const input = $('grnaInput');
      if (!st.guide) {
        if (input) { input.value = ''; input.classList.remove('invalid'); }
        st.guideResult = null;
        st.selectedHitIndex = -1;
        updateGrnaMsg();
        renderHitList();
        renderHdrDonor();
        syncStatusForReady();
        drawCas9();
        return;
      }
      const normGuide = E.normalizeGuideInput(st.guide);
      const needRescan = templateChanged || !st.guideResult || !st.guideResult.ok || st.guideResult.guide !== normGuide;
      if (input && input.value !== st.guide) input.value = st.guide;
      if (needRescan) {
        scanGuide(st.guide, { silent: true, skipDecorate: true });
        if (templateChanged) {
          // 若突变后旧 gRNA 不再匹配，给出明确提示
          const gr = st.guideResult;
          if (gr && gr.ok && !gr.hits.length) {
            setStatus('序列已变化：当前 gRNA 在新序列上未找到匹配的 NGG 靶点。请点击「一键填入示例 gRNA」按新的突变位点重新设计向导。', 'is-warn');
            setSectionStatus('idle');
          }
        }
      } else {
        updateGrnaMsg();
        renderHitList();
        renderHdrDonor();
        syncStatusForReady();
        drawCas9();
      }
    } catch (err) {
      console.error('[GeneLab] CRISPR onState 失败:', err);
    }
  }

  function decorateTracks(st) {
    try {
      let hit = null;
      if (anim) {
        if (anim.result) return; // 已修复完成：不再标记旧靶点
        if (anim.active || anim.failed) hit = anim.hit;
      }
      if (!hit) hit = selectedHit(st);
      if (!hit) return;
      const n = st.template.length;
      for (let col = hit.spanStart; col <= hit.spanEnd && col < n; col++) {
        const els = document.querySelectorAll('.base-cell[data-col="' + col + '"][data-strand="coding"], .base-cell[data-col="' + col + '"][data-strand="template"]');
        els.forEach((el) => {
          if (col >= hit.protospacerStart && col <= hit.protospacerEnd) el.classList.add('grna-protospacer');
          if (col >= hit.pamStart && col <= hit.pamEnd) el.classList.add('grna-pam');
          if (col === hit.cutIndex) el.classList.add('grna-cut-after');
        });
      }
    } catch (err) {
      console.error('[GeneLab] CRISPR decorateTracks 失败:', err);
    }
  }

  function init() {
    if (inited) return;
    inited = true;
    bindEvents();
    setRunningUI(false);
    resetChips();
    updateGrnaMsg();
    renderHitList();
    renderHdrDonor();
    syncStatusForReady();
    drawCas9();
    window.addEventListener('resize', () => { if (!anim || !anim.active) drawCas9(); });
  }

  GL.registerModule('crispr', {
    init: init,
    onState: onState,
    decorateTracks: decorateTracks,
    /* 测试 / 调试接口 */
    scanGuide: (raw) => scanGuide(raw),
    fillExampleGuide: fillExampleGuide,
    startCas9: startCas9,
    resetCas9: resetCas9,
    getAnim: () => anim ? {
      active: anim.active, t: anim.t, phase: anim.phase, failed: !!anim.failed,
      applied: !!anim.applied, hasResult: !!anim.result, restored: !!(anim.result && anim.result.restoredWildtype),
      failKind: anim.failKind || '', hitIndex: anim.hit ? anim.hit.index : -1
    } : null,
    getSelectedHit: () => selectedHit(),
    jumpTo: (t) => {
      if (!anim || !anim.active) return false;
      anim.t = clamp(Number(t) || 0, 0, T_DONE + 0.1);
      stepAnim();
      if (anim && anim.active) drawCas9();
      return true;
    },
    pause: () => {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      lastTs = 0;
      paused = true;
      return !!(anim && anim.active);
    },
    resume: () => {
      if (!anim || !anim.active) return false;
      if (paused) {
        paused = false;
        lastTs = 0;
        rafId = requestAnimationFrame(loop);
      }
      return true;
    }
  });
})();