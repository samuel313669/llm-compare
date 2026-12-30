// ───────────────────────── 仪表盘、图表、谱系树与交互控件 ─────────────────────────
const GENE_DEFS = [
  { key: 'size', label: '体型 Size', cls: 'g-size', min: 0.62, max: 1.72 },
  { key: 'speed', label: '速度 Speed', cls: 'g-speed', min: 0.62, max: 1.85 },
  { key: 'sense', label: '视野 Sense', cls: 'g-sense', min: 0.62, max: 1.65 },
  { key: 'turn', label: '转向 Turn', cls: 'g-turn', min: 0.62, max: 1.65 },
  { key: 'repro', label: '繁殖 Repro', cls: 'g-repro', min: 0.78, max: 1.32 }
];
const TOOL_HINTS = {
  select: '点击任意游动生物：镜头跟随并展开个体解剖与大脑监视器；拖拽平移视角、滚轮缩放；点击空白处或按 Esc 返回全景。',
  food: '在画布上按住拖动，直接向草地播撒绿色植物能量球（每次可播撒一小簇，注意陆地才能生长）。',
  rock: '点击陆地放置一块不可穿越的岩石障碍，生物的探测射线与移动都会被它阻挡（上限 42 块）。',
  cold: '点击或拖动释放局部寒潮：范围内温度骤降、植物冻伤凋零，生物减速并额外耗能，小型个体首当其冲。'
};
const BRAIN_CH_COLORS = ['#a3e635', '#2dd4bf', '#fb7185', '#94a3b8', '#facc15'];

let uiAcc = 0, uiSlowAcc = 0, phyloAcc = 0, lastBannerText = '';
let cachedPhylo = null;
const PHYLO = { hits: [], W: 0, H: 0 };

function notify(text, kind) {
  const box = $('toasts');
  if (!box) return;
  while (box.children.length >= 4) box.removeChild(box.firstChild);
  const div = document.createElement('div');
  div.className = 'toast' + (kind ? ' ' + kind : '');
  div.textContent = text;
  box.appendChild(div);
  setTimeout(() => { div.classList.add('out'); }, 3300);
  setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 3720);
}
function notifyOnce(text, kind) {
  const box = $('toasts');
  if (!box) return;
  for (const ch of box.children) if (ch.dataset.msg === text && !ch.classList.contains('out')) return;
  while (box.children.length >= 4) box.removeChild(box.firstChild);
  const div = document.createElement('div');
  div.className = 'toast' + (kind ? ' ' + kind : '');
  div.dataset.msg = text;
  div.textContent = text;
  box.appendChild(div);
  setTimeout(() => { div.classList.add('out'); }, 3300);
  setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 3720);
}

// ───────── 选择与视角控制 ─────────
function selectCreature(c) {
  if (!c || !c.alive) return false;
  UI.selectedId = c.id;
  UI.followZoomMul = 1.85;
  V.freeMode = false;
  updateMonitorStructure();
  return true;
}
function clearSelection(silent) {
  const had = UI.selectedId != null;
  UI.selectedId = null;
  S.selectedDeath = null;
  // 返回全景
  if (S.world) {
    V.camTarget = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
    V.freeMode = true;
  }
  updateMonitorStructure();
  if (!silent && had) notify('已返回全景视角');
}

function updateMonitorStructure() {
  const sel = getSelected();
  $('mon-empty').style.display = sel ? 'none' : '';
  $('mon-body').style.display = sel ? '' : 'none';
  const pill = $('follow-pill');
  if (sel) {
    pill.style.display = 'flex';
  } else {
    pill.style.display = 'none';
  }
}

// ───────── 顶部状态栏 ─────────
function updateTopStats() {
  const cs = countSpecies();
  $('chip-herb').textContent = cs.herb;
  $('chip-carn').textContent = cs.carn;
  $('chip-plant').textContent = cs.plants;
  let maxGen = 0;
  for (const c of S.creatures) if (c.alive && c.gen > maxGen) maxGen = c.gen;
  $('chip-gen').textContent = maxGen;
  const si = seasonInfo(S.simTime, S.iceStrength);
  $('season-ring').style.setProperty('--ang', (si.sp * 90).toFixed(1) + 'deg');
  $('season-char').textContent = si.chars;
  $('season-name').textContent = si.name;
  $('season-temp').textContent = `${si.tempC}°C`;
  $('season-year').textContent = `第 ${si.year} 年`;
  $('season-progress').textContent = `${si.short} ${Math.round(si.frac * 100)}%`;
  $('season-box').title = `${si.desc} · 植物生长系数 ${(si.growth * 100).toFixed(0)}% · 温度 ${si.tempC}°C`;
}

// ───────── 右侧总览 ─────────
const rootCache = new Map();
function rootOfNode(node) {
  if (!node) return null;
  if (rootCache.has(node.id)) return node.rootRef;
  let cur = node;
  const path = [];
  while (cur.parentId != null) {
    if (cur.rootRef) break;
    path.push(cur);
    const p = S.lineage.byId.get(cur.parentId);
    if (!p) break;
    cur = p;
  }
  const root = cur.rootRef || cur;
  for (const n of path) n.rootRef = root;
  node.rootRef = root;
  rootCache.set(node.id, root);
  return root;
}

function computeDominantFamilies(limit) {
  const map = new Map();
  for (const c of S.creatures) {
    if (!c.alive) continue;
    const root = rootOfNode(c.lineageNode);
    if (!root) continue;
    let e = map.get(root.id);
    if (!e) {
      e = { rootId: root.id, familyId: root.familyId, species: c.species.key, hue: root.hue, count: 0, maxGen: 0, memberId: c.id, memberGen: -1 };
      map.set(root.id, e);
    }
    e.count++;
    if (c.gen > e.maxGen) e.maxGen = c.gen;
    if (c.gen > e.memberGen) { e.memberGen = c.gen; e.memberId = c.id; }
  }
  const list = Array.from(map.values()).sort((a, b) => b.count - a.count || b.maxGen - a.maxGen);
  return { totalRoots: list.length, list: list.slice(0, limit) };
}

function updateOverview() {
  if (getSelected()) return;
  const cs = countSpecies();
  $('ov-herb-count').textContent = cs.herb;
  $('ov-carn-count').textContent = cs.carn;
  $('ov-herb-bar').style.width = clamp(cs.herb / 96 * 100, cs.herb ? 3 : 0, 100) + '%';
  $('ov-carn-bar').style.width = clamp(cs.carn / 96 * 100, cs.carn ? 3 : 0, 100) + '%';
  let hGen = 0, hSize = 0, cGen = 0, cSize = 0;
  for (const c of S.creatures) {
    if (!c.alive) continue;
    if (c.species.key === 'herb') { hGen += c.gen; hSize += c.genes.size; }
    else { cGen += c.gen; cSize += c.genes.size; }
  }
  $('ov-herb-sub').textContent = `均代 ${(cs.herb ? hGen / cs.herb : 0).toFixed(1)} · 均体型 ${(cs.herb ? hSize / cs.herb : 0).toFixed(2)}`;
  $('ov-carn-sub').textContent = `均代 ${(cs.carn ? cGen / cs.carn : 0).toFixed(1)} · 均体型 ${(cs.carn ? cSize / cs.carn : 0).toFixed(2)}`;
  const dom = computeDominantFamilies(5);
  const box = $('ov-families');
  if (!dom.list.length) {
    box.innerHTML = '<div class="fam-empty">生态中暂无存活个体，可使用左侧「物种补投」或重置种子。</div>';
    return;
  }
  const maxC = dom.list[0].count;
  let html = '';
  for (const f of dom.list) {
    const rgb = hslToRgb(f.hue / 360, 0.72, 0.55);
    html += `<div class="fam-row" data-member="${f.memberId}" title="点击跟踪该家族现存最高世代个体 ${f.memberId}">
      <span class="fam-dot" style="background:rgb(${rgb[0]},${rgb[1]},${rgb[2]});box-shadow:0 0 6px rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.6)"></span>
      <span class="fam-id">${f.familyId}</span>
      <span class="fam-sp ${f.species}">${f.species === 'herb' ? '食草' : '食肉'}</span>
      <span class="fam-stats">存活 ${f.count} · G${f.maxGen}</span>
      <span class="fam-bar"><i style="width:${Math.max(8, f.count / maxC * 100)}%;background:rgb(${rgb[0]},${rgb[1]},${rgb[2]})"></i></span>
    </div>`;
  }
  box.innerHTML = html;
}

// ───────── 右侧个体监视器 ─────────
function initMonitorDom() {
  const box = $('gene-bars');
  box.innerHTML = GENE_DEFS.map((g) =>
    `<div class="gene-row ${g.cls}"><label>${g.label}</label><span class="gene-track"><i id="gene-${g.key}"></i></span><b id="gene-val-${g.key}">0.00</b></div>`
  ).join('');
}

function updateMonitor() {
  const c = getSelected();
  if (!c) return;
  const sp = c.species;
  const badge = $('sel-species');
  badge.textContent = sp.key === 'carn' ? '食肉者 · 赤红系' : '食草者 · 青绿系';
  badge.className = 'species-badge ' + sp.key;
  $('sel-name').textContent = c.id;
  $('sel-gen').textContent = `Gen ${c.gen}`;
  $('sel-family').textContent = c.familyId;
  $('sel-state').textContent = c.state;
  $('sel-energy').textContent = `${Math.round(c.energy)} / ${Math.round(c.capacity)}`;
  $('sel-energy-fill').style.width = clamp01(c.energy / c.capacity) * 100 + '%';
  $('sel-threshold-mark').style.left = clamp(c.threshold / c.capacity * 100, 2, 99) + '%';
  $('sel-energy-rate').textContent = `代谢 ${(-c.energyRate).toFixed(1)}/s`;
  $('sel-hp').textContent = `生命 ${Math.max(0, Math.ceil(c.hp))}/${Math.round(c.maxHp)}`;
  $('sel-speed').textContent = `速度 ${Math.round(c.speed)}`;
  $('sel-arch').textContent = `${c.brain.nInputs}→${c.brain.nHidden}→2`;
  $('sel-steer').textContent = (c.brain.output[0] >= 0 ? '+' : '') + c.brain.output[0].toFixed(2);
  $('sel-throttle').textContent = Math.round(c.brain.output[1] * 100) + '%';
  const tgt = c.senseTarget;
  $('sel-target').textContent = tgt ? (tgt.kind === 'plant' ? '植物能量球' : (sp.key === 'carn' ? `猎物 ${tgt.id}` : `食草者 ${tgt.id}`)) : '—';
  $('sel-age').textContent = `${Math.floor(c.age)}s`;
  $('sel-offspring').textContent = c.offspring;
  $('sel-kills').textContent = c.kills;
  $('sel-meals').textContent = c.meals;

  for (const g of GENE_DEFS) {
    const v = c.genes[g.key];
    $('gene-' + g.key).style.width = clamp01((v - g.min) / (g.max - g.min)) * 100 + '%';
    $('gene-val-' + g.key).textContent = v.toFixed(2);
  }
  const rgb = hslToRgb(c.genes.hue / 360, 0.72, 0.54);
  $('sel-hue-swatch').style.background = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  $('sel-hue-text').textContent = `H ${Math.round(c.genes.hue)}° · RGB ${rgb[0]},${rgb[1]},${rgb[2]}`;

  // 祖先父节点链条
  const chain = [];
  let cur = c.lineageNode;
  let guard = 0;
  while (cur && guard++ < 4000) {
    chain.push(cur);
    if (cur.parentId == null) break;
    const p = S.lineage.byId.get(cur.parentId);
    if (!p) break;
    cur = p;
  }
  chain.reverse();
  let html = '';
  if (chain.length > 9) {
    html += `<span class="lc-root">${chain[0].familyId}</span><span class="lc-arrow">→</span><span class="lc-more">… 共 ${chain.length} 代 …</span>`;
    const tail = chain.slice(-6);
    html += tail.map((n, i) => `<span class="${i === tail.length - 1 ? 'lc-last' : ''}">${n.familyId}</span>`).join('<span class="lc-arrow">→</span>');
  } else {
    html += chain.map((n, i) => {
      const cls = i === chain.length - 1 ? 'lc-last' : (i === 0 ? 'lc-root' : '');
      return `<span class="${cls}">${n.familyId}</span>`;
    }).join('<span class="lc-arrow">→</span>');
  }
  $('sel-lineage').innerHTML = html;
  $('sel-depth').textContent = `祖先深度 ${chain.length - 1} 层`;
  $('follow-text').textContent = `跟踪 ${c.id} · Gen ${c.gen} · ${sp.label} · ${c.familyId}`;
}

// ───────── 神经网络拓扑实时可视化 ─────────
function fitCanvas(cvs) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = cvs.clientWidth, h = cvs.clientHeight;
  if (w < 2 || h < 2) return null;
  const tw = Math.round(w * dpr), th = Math.round(h * dpr);
  if (cvs.width !== tw || cvs.height !== th) { cvs.width = tw; cvs.height = th; }
  const ctx = cvs.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawBrain(c, rt) {
  const cvs = $('brain-canvas');
  const fit = fitCanvas(cvs);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const brain = c.brain;
  const nRays = brain.nRays, nI = brain.nInputs, nH = brain.nHidden;
  const inp = brain.input, hid = brain.hidden, out = brain.output;
  const xIn = 54, xHid = Math.round(w * 0.60), xOut = w - 44;
  const yTop = 24, yBot = h - 14;
  const yIn = (i) => yTop + (i / (nI - 1)) * (yBot - yTop);
  const yHid = (j) => yTop + (j / (nH - 1)) * (yBot - yTop);
  const ySteer = h * 0.34, yThr = h * 0.63;

  // 列标题
  ctx.font = '600 9.5px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(140,205,186,0.62)';
  ctx.fillText(`感官输入 ${nI}`, xIn + 4, 10);
  ctx.fillText(`隐藏层 ${nH}`, xHid, 10);
  ctx.fillText('运动输出', xOut - 4, 10);

  // 射线分组标签
  ctx.font = '600 8.5px "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  for (let r = 0; r < nRays; r++) {
    const ym = (yIn(4 * r) + yIn(4 * r + 3)) / 2;
    ctx.fillStyle = 'rgba(130,195,176,0.72)';
    ctx.fillText('R' + (r + 1), xIn - 9, ym + 0.5);
    ctx.strokeStyle = 'rgba(130,195,176,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(xIn - 7, yIn(4 * r) + 1); ctx.lineTo(xIn - 7, yIn(4 * r + 3) - 1); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(250,204,21,0.85)';
  ctx.fillText('能量', xIn - 9, yIn(nI - 1) + 0.5);

  // ── 权重连线：输入 → 隐藏层 ──
  const w1 = brain.w1, n1base = nI;
  for (let j = 0; j < nH; j++) {
    const yj = yHid(j), hj = hid[j], base = j * n1base;
    for (let i = 0; i < nI; i++) {
      const wt = w1[base + i];
      const aw = Math.abs(wt);
      if (aw < 0.035) continue;
      const ai = inp[i];
      const sig = Math.abs(ai * hj) * Math.min(1.5, aw);
      const pulse = 0.62 + 0.38 * Math.sin(rt * 5.2 + j * 1.31 + i * 0.57);
      const alpha = clamp(0.04 + aw * 0.075 + sig * 0.34 * pulse + Math.abs(wt * ai) * 0.12, 0.03, 0.86);
      ctx.strokeStyle = wt > 0 ? `rgba(72,222,132,${alpha.toFixed(3)})` : `rgba(250,104,108,${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.35 + Math.min(1.5, aw * 0.4) + sig * 0.95 * pulse;
      ctx.beginPath();
      ctx.moveTo(xIn + 3, yIn(i));
      ctx.quadraticCurveTo((xIn + xHid) / 2, (yIn(i) + yj) / 2 + (yj - yIn(i)) * 0.06, xHid - 5, yj);
      ctx.stroke();
    }
  }
  // ── 权重连线：隐藏层 → 输出 ──
  const w2 = brain.w2;
  for (let o = 0; o < 2; o++) {
    const yo = o === 0 ? ySteer : yThr;
    for (let j = 0; j < nH; j++) {
      const wt = w2[o * nH + j];
      const aw = Math.abs(wt);
      if (aw < 0.02) continue;
      const sig = Math.abs(hid[j] * wt);
      const pulse = 0.68 + 0.32 * Math.sin(rt * 6 + j * 0.9 + o * 1.7);
      const alpha = clamp(0.12 + aw * 0.10 + sig * 0.36 * pulse, 0.05, 0.92);
      ctx.strokeStyle = wt > 0 ? `rgba(72,222,132,${alpha.toFixed(3)})` : `rgba(250,104,108,${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.55 + Math.min(2.4, aw * 0.62 + sig * 1.5 * pulse);
      ctx.beginPath();
      ctx.moveTo(xHid + 6, yHid(j));
      ctx.quadraticCurveTo((xHid + xOut) / 2, (yHid(j) + yo) / 2, xOut - 9, yo);
      ctx.stroke();
    }
  }

  // ── 输入节点 ──
  for (let i = 0; i < nI; i++) {
    const y = yIn(i);
    let col;
    if (i === nI - 1) col = BRAIN_CH_COLORS[4];
    else col = BRAIN_CH_COLORS[i % 4];
    const a = clamp01(inp[i]);
    if (a > 0.03) {
      ctx.fillStyle = hexToRgba(col, 0.20 + a * 0.28);
      ctx.beginPath(); ctx.arc(xIn, y, 3.0 + a * 4.4, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 0.42 + 0.58 * Math.min(1, a * 3 + 0.25);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(xIn, y, 2.7, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ── 隐藏层节点 ──
  for (let j = 0; j < nH; j++) {
    const a = clamp(hid[j], -1, 1), aa = Math.abs(a);
    const r = 5.0 + aa * 1.4;
    const x = xHid, y = yHid(j);
    if (aa > 0.04) {
      ctx.shadowColor = a >= 0 ? 'rgba(80,240,170,0.9)' : 'rgba(255,110,110,0.9)';
      ctx.shadowBlur = 10 * aa + 2;
    }
    let rr, gg, bb;
    if (a >= 0) { rr = lerp(34, 126, aa); gg = lerp(66, 250, aa); bb = lerp(64, 196, aa); }
    else { rr = lerp(52, 250, aa); gg = lerp(44, 106, aa); bb = lerp(54, 112, aa); }
    ctx.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(235,255,248,0.38)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  }

  // ── 输出节点 ──
  const outs = [
    { y: ySteer, v: out[0], col: '#fbbf24', label: '转向', txt: (out[0] >= 0 ? '+' : '') + out[0].toFixed(2), ring: Math.abs(out[0]) * 0.5 },
    { y: yThr, v: out[1], col: '#34d399', label: '油门', txt: Math.round(out[1] * 100) + '%', ring: out[1] }
  ];
  for (const o of outs) {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(xOut, o.y, 9, 0, TAU); ctx.stroke();
    ctx.strokeStyle = o.col;
    ctx.shadowColor = o.col; ctx.shadowBlur = 8;
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(xOut, o.y, 9, -Math.PI / 2, -Math.PI / 2 + TAU * o.ring); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = hexToRgba(o.col, 0.9);
    ctx.beginPath(); ctx.arc(xOut, o.y, 4.2, 0, TAU); ctx.fill();
    ctx.font = '700 10px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = o.col;
    ctx.fillText(`${o.label} ${o.txt}`, xOut, o.y + 19);
  }
}

// ───────── Lotka–Volterra 种群波动折线图 ─────────
function niceCeil(v) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  let nf;
  if (f <= 1) nf = 1; else if (f <= 2) nf = 2; else if (f <= 5) nf = 5; else nf = 10;
  return nf * exp;
}

function drawLV(rt) {
  const cvs = $('lv-canvas');
  const fit = fitCanvas(cvs);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const L = 40, R = 46, T = 26, B = 20;
  const pw = w - L - R, ph = h - T - B;
  const sr = S.series;
  // 绘图区底色
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(ctx, L, T, pw, ph, 7); ctx.fill();

  if (sr.t.length < 2) {
    ctx.fillStyle = 'rgba(150,205,188,0.7)';
    ctx.font = '12px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('正在采集生态数据…', L + pw / 2, T + ph / 2);
    return;
  }
  const tLast = sr.t[sr.t.length - 1];
  const tEnd = Math.max(tLast, 30);
  const tStart = Math.max(0, tEnd - 240);

  let maxPlant = 40, maxAnimal = 12;
  let startIdx = 0;
  for (let i = 0; i < sr.t.length; i++) {
    if (sr.t[i] >= tStart) { if (startIdx === 0) startIdx = Math.max(0, i - 1); break; }
  }
  for (let i = startIdx; i < sr.t.length; i++) {
    if (sr.plant[i] > maxPlant) maxPlant = sr.plant[i];
    if (sr.herb[i] > maxAnimal) maxAnimal = sr.herb[i];
    if (sr.carn[i] > maxAnimal) maxAnimal = sr.carn[i];
  }
  const yMaxA = niceCeil(maxAnimal * 1.18);
  const yMaxP = niceCeil(maxPlant * 1.16);
  const xOf = (t) => L + ((t - tStart) / (tEnd - tStart)) * pw;
  const yA = (v) => T + ph - clamp01(v / yMaxA) * ph;
  const yP = (v) => T + ph - clamp01(v / yMaxP) * ph;

  // 网格与坐标
  ctx.font = '9.5px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'middle';
  for (let k = 0; k <= 4; k++) {
    const yy = T + ph * k / 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(L + pw, yy); ctx.stroke();
    ctx.fillStyle = 'rgba(150,210,192,0.62)';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(yMaxA * (1 - k / 4))), L - 6, yy);
    ctx.fillStyle = 'rgba(163,230,53,0.68)';
    ctx.textAlign = 'left';
    ctx.fillText(String(Math.round(yMaxP * (1 - k / 4))), L + pw + 6, yy);
  }
  for (let k = 0; k <= 4; k++) {
    const t = tStart + (tEnd - tStart) * k / 4;
    const xx = L + pw * k / 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.beginPath(); ctx.moveTo(xx, T); ctx.lineTo(xx, T + ph); ctx.stroke();
    ctx.fillStyle = 'rgba(140,190,175,0.55)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`${Math.round(t)}s`, xx, T + ph + 5);
  }
  // 轴标题
  ctx.textBaseline = 'middle';
  ctx.font = '600 9.5px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(150,210,192,0.65)';
  ctx.fillText('动物个体数', 4, 11);
  ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(163,230,53,0.72)';
  ctx.fillText('植物量', w - 4, 11);

  const pathSeries = (arr, yOf) => {
    ctx.beginPath();
    let started = false, px = 0, py = 0;
    for (let i = startIdx; i < sr.t.length; i++) {
      const x = xOf(sr.t[i]), y = yOf(arr[i]);
      if (!started) { ctx.moveTo(x, y); started = true; }
      else {
        const mx = (px + x) / 2, my = (py + y) / 2;
        ctx.quadraticCurveTo(px, py, mx, my);
      }
      px = x; py = y;
    }
    if (started) ctx.lineTo(px, py);
  };

  // 植物量（右轴，带面积渐变）
  pathSeries(sr.plant, yP);
  const paGrad = ctx.createLinearGradient(0, T, 0, T + ph);
  paGrad.addColorStop(0, 'rgba(163,230,53,0.26)');
  paGrad.addColorStop(1, 'rgba(163,230,53,0)');
  ctx.save();
  ctx.lineTo(xOf(sr.t[sr.t.length - 1]), T + ph);
  ctx.lineTo(xOf(sr.t[startIdx]), T + ph);
  ctx.closePath();
  ctx.fillStyle = paGrad;
  ctx.fill();
  ctx.restore();
  pathSeries(sr.plant, yP);
  ctx.strokeStyle = 'rgba(163,230,53,0.85)';
  ctx.lineWidth = 1.7; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke();

  // 食草者（左轴）
  pathSeries(sr.herb, yA);
  ctx.strokeStyle = 'rgba(45,212,191,0.22)';
  ctx.lineWidth = 6; ctx.stroke();
  pathSeries(sr.herb, yA);
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2.2; ctx.stroke();

  // 食肉者（左轴）
  pathSeries(sr.carn, yA);
  ctx.strokeStyle = 'rgba(251,113,133,0.22)';
  ctx.lineWidth = 6; ctx.stroke();
  pathSeries(sr.carn, yA);
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 2.2; ctx.stroke();

  // 末端圆点
  const last = sr.t.length - 1;
  if (sr.t[last] >= tStart) {
    const dots = [
      { x: xOf(sr.t[last]), y: yA(sr.herb[last]), c: '#2dd4bf' },
      { x: xOf(sr.t[last]), y: yA(sr.carn[last]), c: '#fb7185' },
      { x: xOf(sr.t[last]), y: yP(sr.plant[last]), c: '#a3e635' }
    ];
    for (const d of dots) {
      ctx.fillStyle = d.c;
      ctx.beginPath(); ctx.arc(d.x, d.y, 3.2 + 0.6 * Math.sin(rt * 4), 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(6,20,17,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }

  // 图例（左上）
  const items = [
    { c: '#2dd4bf', label: `食草者 ${sr.herb[last]}`, v: sr.herb[last] },
    { c: '#fb7185', label: `食肉者 ${sr.carn[last]}`, v: sr.carn[last] },
    { c: '#a3e635', label: `植物 ${sr.plant[last]}`, v: sr.plant[last] }
  ];
  let lx = L + 10;
  const ly = T + 12;
  ctx.font = '600 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  for (const it of items) {
    ctx.fillStyle = it.c;
    ctx.beginPath(); ctx.arc(lx + 4, ly, 3.6 + 0.5 * Math.sin(rt * 3 + lx), 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(225,246,238,0.9)';
    ctx.fillText(it.label, lx + 12, ly + 0.5);
    lx += ctx.measureText(it.label).width + 26;
  }
}

// ───────── 动态物种分化谱系树 ─────────
function computePhylogeny() {
  const nodes = S.lineage.nodes;
  const N = nodes.length;
  const idxById = new Map();
  for (let i = 0; i < N; i++) idxById.set(nodes[i].id, i);
  const desc = new Int32Array(N);
  for (let i = 0; i < N; i++) desc[i] = nodes[i].alive ? 1 : 0;
  for (let i = N - 1; i >= 0; i--) {
    const pid = nodes[i].parentId;
    if (pid != null) {
      const pi = idxById.get(pid);
      if (pi != null) desc[pi] += desc[i];
    }
  }
  const relChildren = new Map();
  const roots = [];
  let livingTotal = 0, maxGen = 0;
  for (let i = 0; i < N; i++) {
    if (desc[i] <= 0) continue;
    if (nodes[i].alive) { livingTotal++; if (nodes[i].gen > maxGen) maxGen = nodes[i].gen; }
    const pid = nodes[i].parentId;
    const pi = pid != null ? idxById.get(pid) : null;
    if (pi != null && desc[pi] > 0) {
      let arr = relChildren.get(pi);
      if (!arr) { arr = []; relChildren.set(pi, arr); }
      arr.push(i);
    } else roots.push(i);
  }
  for (const arr of relChildren.values()) arr.sort((a, b) => desc[b] - desc[a]);
  roots.sort((a, b) => desc[b] - desc[a]);

  const BUDGET = 150, MAX_DEPTH = 10, MAX_ROOTS = 6;
  let budget = BUDGET;
  const repOf = (i, item) => {
    if (item.rep != null) return item.rep;
    if (nodes[i].alive) { item.rep = nodes[i].id; return item.rep; }
    for (const ch of item.children) { const r = repOf(ch.i, ch); if (r != null) { item.rep = r; return r; } }
    return null;
  };
  function build(i, depth) {
    budget--;
    const item = { i, depth, desc: desc[i], children: [], hidden: 0, node: nodes[i], rep: null };
    const ch = relChildren.get(i);
    if (ch && ch.length && depth < MAX_DEPTH && budget > 0) {
      const maxC = depth === 0 ? 3 : 2;
      for (let k = 0; k < ch.length && k < maxC && budget > 0; k++) item.children.push(build(ch[k], depth + 1));
      item.hidden = Math.max(0, ch.length - item.children.length);
    } else if (ch && ch.length) {
      item.hidden = ch.length;
    }
    return item;
  }
  const tree = [];
  const takeRoots = Math.min(roots.length, MAX_ROOTS);
  for (let k = 0; k < takeRoots && budget > 0; k++) tree.push(build(roots[k], 0));
  // 后代代表（用于点击选择）
  for (const r of tree) repOf(r.i, r);
  // 节点数统计
  let shownNodes = 0, maxDepth = 0;
  const walk = (item) => { shownNodes++; if (item.depth > maxDepth) maxDepth = item.depth; for (const c of item.children) walk(c); };
  for (const r of tree) walk(r);
  return { tree, rootsCount: roots.length, livingTotal, maxGen, shownNodes, maxDepth, totalNodes: N, shownRoots: takeRoots };
}

function drawPhylo(rt) {
  const cvs = $('phylo-canvas');
  const fit = fitCanvas(cvs);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const data = cachedPhylo && cachedPhylo.valid ? cachedPhylo : (cachedPhylo = { ...computePhylogeny(), valid: true });
  const tree = data.tree;
  PHYLO.hits = [];
  PHYLO.W = w; PHYLO.H = h;

  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(ctx, 0.5, 0.5, w - 1, h - 1, 8); ctx.fill();

  if (!tree.length || data.livingTotal === 0) {
    ctx.fillStyle = 'rgba(150,205,188,0.7)';
    ctx.font = '12px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('生态中暂无存活个体 —— 使用「物种补投」或重置种子开启新的谱系', w / 2, h / 2);
    return;
  }

  const L = 16, R = 104, T = 26, B = 14;
  const maxDepth = Math.max(1, data.maxDepth);
  const usableH = h - T - B;
  const xOfDepth = (d) => L + (d / maxDepth) * (w - L - R);

  // 1) 先序：按现存后代权重分配纵向空间
  const terminals = [];
  let totalW = 0;
  const collect = (item) => {
    if (!item.children.length) { terminals.push(item); totalW += Math.max(1, item.desc); }
    else for (const ch of item.children) collect(ch);
  };
  for (const r of tree) collect(r);
  let cursor = T;
  for (const t of terminals) {
    const share = Math.max(1, t.desc) / totalW;
    const span = share * usableH;
    t.y = cursor + span / 2;
    t.x = xOfDepth(t.depth);
    cursor += span;
  }
  const layout = (item) => {
    for (const ch of item.children) layout(ch);
    if (item.children.length) {
      let sw = 0, sy = 0;
      for (const ch of item.children) { const k = Math.max(1, ch.desc); sw += k; sy += ch.y * k; }
      item.y = sy / sw;
      item.x = xOfDepth(item.depth);
    }
  };
  for (const r of tree) layout(r);

  // 选中个体祖先路径
  const sel = getSelected();
  const selAnc = new Set();
  if (sel) {
    let cur = sel.lineageNode, guard = 0;
    while (cur && guard++ < 4000) {
      selAnc.add(cur.id);
      if (cur.parentId == null) break;
      cur = S.lineage.byId.get(cur.parentId);
    }
  }

  // 2) 连线
  const drawLinks = (item) => {
    for (const ch of item.children) {
      const isCarn = ch.node.species === 'carn';
      const main = selAnc.has(ch.node.id) && selAnc.has(item.node.id);
      const baseCol = isCarn ? '251,113,133' : '45,212,191';
      const alpha = main ? 0.95 : clamp(0.3 + Math.log2(1 + ch.desc) * 0.12, 0.3, 0.8);
      const lw = 0.9 + Math.min(4.2, Math.log2(1 + ch.desc) * 0.92);
      const x0 = item.x, y0 = item.y, x1 = ch.x, y1 = ch.y;
      const cx = (x0 + x1) / 2;
      ctx.strokeStyle = main ? 'rgba(253,224,120,0.95)' : `rgba(${baseCol},${alpha.toFixed(2)})`;
      ctx.lineWidth = lw + (main ? 0.8 : 0);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(cx, y0, cx, y1, x1, y1);
      ctx.stroke();
      // 被折叠/截断的弱支提示
      if (ch.hidden > 0) {
        ctx.fillStyle = `rgba(${baseCol},0.35)`;
        ctx.beginPath(); ctx.arc(x1 + 6, y1 + 5, 1.8, 0, TAU); ctx.fill();
        ctx.font = '8px "Segoe UI", sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(150,198,184,0.55)';
        ctx.fillText('+' + ch.hidden, x1 + 9, y1 + 5.5);
      }
      drawLinks(ch);
    }
  };
  for (const r of tree) drawLinks(r);

  // 3) 节点
  const drawNodes = (item) => {
    const node = item.node;
    const isCarn = node.species === 'carn';
    const inSel = selAnc.has(node.id);
    const rgb = hslToRgb(node.hue / 360, 0.74, 0.58);
    if (!item.children.length) {
      // 末端家族簇：圆点大小 ∝ sqrt(现存后代)
      const rr = 2.4 + Math.min(8, Math.sqrt(item.desc) * 1.55);
      ctx.shadowColor = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.85)`;
      ctx.shadowBlur = inSel ? 14 : 7;
      ctx.fillStyle = inSel ? '#fde68a' : `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.beginPath(); ctx.arc(item.x, item.y, rr, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = inSel ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.36)';
      ctx.lineWidth = inSel ? 1.6 : 1;
      ctx.beginPath(); ctx.arc(item.x, item.y, rr, 0, TAU); ctx.stroke();
      if (item.desc >= 4) {
        ctx.font = '700 9.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(228,248,240,0.88)';
        ctx.fillText(`×${item.desc}`, item.x + rr + 4, item.y + 0.5);
      }
      PHYLO.hits.push({ x: item.x, y: item.y, r: Math.max(8, rr + 3), id: item.rep });
    } else {
      const rr = 2.1 + Math.min(3.2, Math.log2(1 + item.desc) * 0.55);
      ctx.fillStyle = inSel ? '#fde68a' : (isCarn ? 'rgba(253,164,175,0.92)' : 'rgba(110,231,183,0.92)');
      ctx.beginPath(); ctx.arc(item.x, item.y, rr, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(8,24,20,0.85)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    for (const ch of item.children) drawNodes(ch);
  };
  for (const r of tree) drawNodes(r);

  // 4) 根标签与说明
  for (const r of tree) {
    const node = r.node, isCarn = node.species === 'carn';
    const rgb = hslToRgb(node.hue / 360, 0.74, 0.6);
    ctx.font = '700 10px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const label = `${node.familyId} · ${r.desc}`;
    ctx.fillStyle = isCarn ? '#fecdd3' : '#99f6e4';
    ctx.fillText(label, r.x - 8 + (r.children.length ? 0 : 12), r.y - 11);
    ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    ctx.beginPath(); ctx.arc(r.x - 14, r.y - 11, 2.4, 0, TAU); ctx.fill();
  }
  // 图例
  ctx.font = '9.5px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'middle';
  let lx = w - R + 8;
  ctx.fillStyle = '#5eead4'; ctx.beginPath(); ctx.arc(lx, 11, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(160,215,198,0.75)'; ctx.textAlign = 'left';
  ctx.fillText('食草支系', lx + 7, 11.5);
  lx += 58;
  ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(lx, 11, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(160,215,198,0.75)';
  ctx.fillText('食肉支系', lx + 7, 11.5);
  lx += 58;
  ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(lx, 11, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(160,215,198,0.75)';
  ctx.fillText('当前观测谱系', lx + 7, 11.5);
  ctx.fillStyle = 'rgba(125,175,160,0.6)';
  ctx.textAlign = 'left';
  ctx.fillText('圆点＝家族簇（大小∝现存后代数）· 仅展示优势支系，弱支已折叠或自然淘汰', 12, h - 8);
}

function updateDockMeta() {
  const meta = $('dock-meta');
  if (UI.dockTab === 'lv') {
    meta.textContent = `窗口 ${Math.round(Math.max(S.series.t[S.series.t.length - 1] || 0, 0) > 240 ? 240 : Math.max(30, S.series.t[S.series.t.length - 1] || 0))}s · 采样间隔 0.5s · 左轴动物 / 右轴植物`;
  } else if (cachedPhylo && cachedPhylo.valid) {
    meta.textContent = `存活家族 ${cachedPhylo.rootsCount} · 显示优势根 ${cachedPhylo.shownRoots} · 存活个体 ${cachedPhylo.livingTotal} · 最深 Gen ${cachedPhylo.maxGen} · 总节点 ${cachedPhylo.totalNodes}`;
  }
}

// ───────── 事件横幅 / 运行状态 ─────────
function updateBanner() {
  const el = $('event-banner');
  const fr = S.events.foodRain, ia = S.events.iceAge;
  let text = '', cls = '';
  if (ia.dur > 0) {
    text = `❄ 冰河寒潮 · 剩余 ${Math.max(0, ia.dur - ia.t).toFixed(1)}s · 极寒筛选进行中`;
    cls = '';
  } else if (fr.dur > 0) {
    text = `✦ 天降食物雨 · 剩余 ${Math.max(0, fr.dur - fr.t).toFixed(1)}s · 植物能量球持续萌发`;
    cls = 'warm';
  }
  if (text !== lastBannerText) {
    lastBannerText = text;
    if (!text) el.style.display = 'none';
    else {
      el.style.display = '';
      el.className = cls;
      $('event-banner-text').textContent = text;
      el.firstElementChild.textContent = text;
    }
  }
}

function updatePlayUI() {
  $('ico-pause').style.display = UI.paused ? 'none' : '';
  $('ico-play').style.display = UI.paused ? '' : 'none';
  $('btn-pause').classList.toggle('paused', UI.paused);
  $('paused-badge').style.display = UI.paused ? 'flex' : 'none';
  document.querySelectorAll('#speed-seg button').forEach((b) => b.classList.toggle('active', Number(b.dataset.speed) === UI.speed));
}

function updateUI() {
  updateTopStats();
  updateMonitor();
  updateOverview();
  updateBanner();
  updateDockMeta();
  // 物种灭绝提示（防彻底灭绝）——带冷却，避免刷屏
  const cs = countSpecies();
  if (!S.extinctWarn) S.extinctWarn = { herb: -999, carn: -999 };
  if (cs.herb === 0 && S.simTime - S.extinctWarn.herb > 14) {
    S.extinctWarn.herb = S.simTime;
    notify('食草者已灭绝！可使用「物种补投」重新引入，维持生态循环', 'warn');
  }
  if (cs.carn === 0 && S.simTime - S.extinctWarn.carn > 14) {
    S.extinctWarn.carn = S.simTime;
    notify('食肉者已灭绝！可使用「物种补投」重新引入捕食压力', 'warn');
  }
}

// ───────── 控件绑定 ─────────
function bindSlider(id, valId, key) {
  const el = $(id), val = $(valId);
  const sync = () => {
    const v = Number(el.value);
    S.params[key] = v;
    val.textContent = v.toFixed(2) + '×';
    el.style.setProperty('--pct', ((v - el.min) / (el.max - el.min) * 100).toFixed(1) + '%');
  };
  el.addEventListener('input', sync);
  sync();
}

function setTool(tool) {
  UI.tool = tool;
  document.querySelectorAll('#tool-grid .tool-btn').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  $('tool-hint').textContent = TOOL_HINTS[tool] || '';
  const cvs = V.canvas;
  cvs.classList.remove('tool-select', 'tool-food', 'tool-rock', 'tool-cold');
  cvs.classList.add('tool-' + tool);
}

function setPaused(p) {
  UI.paused = !!p;
  updatePlayUI();
}
function setSpeed(n) {
  UI.speed = n === 10 ? 10 : (n === 3 ? 3 : 1);
  updatePlayUI();
}

function setDockTab(tab) {
  UI.dockTab = tab;
  document.querySelectorAll('.dock-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $('lv-canvas').style.display = tab === 'lv' ? '' : 'none';
  $('phylo-canvas').style.display = tab === 'phylo' ? '' : 'none';
  if (tab === 'phylo') {
    cachedPhylo = { ...computePhylogeny(), valid: true };
    phyloAcc = 1;
  }
  updateDockMeta();
}

function toggleDockCollapse(force) {
  UI.dockCollapsed = force != null ? force : !UI.dockCollapsed;
  $('dock').classList.toggle('collapsed', UI.dockCollapsed);
  document.body.classList.toggle('dock-collapsed', UI.dockCollapsed);
  $('dock-collapse').textContent = UI.dockCollapsed ? '展开' : '收起';
}

function toggleLeftCollapse(force) {
  UI.leftCollapsed = force != null ? force : !UI.leftCollapsed;
  document.body.classList.toggle('left-collapsed', UI.leftCollapsed);
  $('left-reopen').style.display = UI.leftCollapsed ? '' : 'none';
}

function initControls() {
  // 滑杆
  bindSlider('rng-mutation', 'val-mutation', 'mutation');
  bindSlider('rng-growth', 'val-growth', 'growth');
  bindSlider('rng-metabolism', 'val-metabolism', 'metabolism');

  // 工具
  document.querySelectorAll('#tool-grid .tool-btn').forEach((b) => {
    b.addEventListener('click', () => setTool(b.dataset.tool));
  });

  // 速度与暂停
  $('btn-pause').addEventListener('click', () => setPaused(!UI.paused));
  $('speed-seg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-speed]');
    if (b) { setSpeed(Number(b.dataset.speed)); notify(`演化速度切换为 ${UI.speed}×`, undefined); }
  });
  $('btn-panorama').addEventListener('click', () => {
    if (getSelected()) clearSelection(true);
    V.camTarget = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
    V.freeMode = true;
  });

  // 事件按钮
  $('btn-food-rain').addEventListener('click', () => triggerFoodRain(false));
  $('btn-ice-age').addEventListener('click', () => triggerIceAge(false));
  $('btn-add-herb').addEventListener('click', () => addSupplement('herb', 12));
  $('btn-add-carn').addEventListener('click', () => addSupplement('carn', 6));

  // 种子
  $('seed-input').value = S.seed;
  $('seed-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applySeedFromInput(); $('seed-input').blur(); } e.stopPropagation(); });
  $('btn-apply-seed').addEventListener('click', applySeedFromInput);
  $('btn-reset-seed').addEventListener('click', () => resetEcosystem(S.seed));
  $('btn-random-seed').addEventListener('click', () => {
    const s = randomSeedStr();
    $('seed-input').value = s;
    resetEcosystem(s);
  });
  $('btn-export-seed').addEventListener('click', () => {
    try {
      const data = exportSeedData();
      notify(`种子已导出：evosphere-seed-${data.seed}.json（含参数、季节与种群快照）`);
    } catch (err) {
      notify('导出失败：' + err.message, 'warn');
    }
  });

  // 右侧
  $('btn-unfollow').addEventListener('click', () => clearSelection(false));
  $('ov-families').addEventListener('click', (e) => {
    const row = e.target.closest('.fam-row');
    if (!row) return;
    const c = S.creatures.find((o) => o.id === row.dataset.member && o.alive);
    if (c) selectCreature(c);
  });

  // 面板折叠
  $('left-collapse').addEventListener('click', () => toggleLeftCollapse(true));
  $('left-reopen').addEventListener('click', () => toggleLeftCollapse(false));
  $('dock-collapse').addEventListener('click', () => toggleDockCollapse());
  document.querySelectorAll('.dock-tab').forEach((b) => b.addEventListener('click', () => {
    if (UI.dockCollapsed) toggleDockCollapse(false);
    setDockTab(b.dataset.tab);
  }));

  // 谱系树点击选择
  $('phylo-canvas').addEventListener('click', (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = null, bd = 1e9;
    for (const h of PHYLO.hits) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < h.r + 4 && d < bd) { bd = d; best = h; }
    }
    if (best && best.id) {
      const c = S.creatures.find((o) => o.id === best.id && o.alive);
      if (c) selectCreature(c);
    }
  });
}

function applySeedFromInput() {
  let s = $('seed-input').value.trim();
  if (!s) s = randomSeedStr();
  resetEcosystem(s);
  $('seed-input').blur();
}

function randomSeedStr() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return 'evo-' + s;
}

function exportSeedData() {
  const cs = countSpecies();
  const si = seasonInfo(S.simTime, S.iceStrength);
  const dom = computeDominantFamilies(8);
  const data = {
    app: 'EvoSphere',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    seed: S.seed,
    params: { mutationRate: S.params.mutation, plantGrowthRate: S.params.growth, metabolismRate: S.params.metabolism },
    speed: UI.speed,
    simTime: Number(S.simTime.toFixed(2)),
    season: { name: si.name, year: si.year, progress: Number(si.frac.toFixed(3)), temperatureC: si.tempC },
    population: { herbivores: cs.herb, carnivores: cs.carn, plants: cs.plants, totalCreatures: cs.total },
    stats: { ...S.stats },
    dominantFamilies: dom.list.map((f) => ({ familyId: f.familyId, species: f.species, livingDescendants: f.count, maxGen: f.maxGen })),
    lineageNodes: S.lineage.nodes.length,
    rocks: S.rocks.length
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `evosphere-seed-${S.seed}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return data;
}

// 每帧调用：绘制仪表盘上的动态画布
function drawDashboard(rt, dtReal) {
  const sel = getSelected();
  if (sel) drawBrain(sel, rt);
  if (UI.dockTab === 'lv') {
    drawLV(rt);
  } else {
    phyloAcc += dtReal;
    if (phyloAcc >= 0.28) {
      phyloAcc = 0;
      cachedPhylo = { ...computePhylogeny(), valid: true };
    }
    drawPhylo(rt);
  }
}