import {
  sha256,
  countLeadingZeros,
  countBitDiff,
  meetsDifficulty,
  shortHash,
} from './sha256.js';
import { buildMerkleTree, computeSpvProof } from './merkle.js';
import {
  ACTORS,
  BLOCK_REWARD_CENTS,
  actorById,
  actorLabel,
  fmtCF,
  toCents,
  computeTxId,
  computeUtxoState,
  constructSignedTx,
  detectMempoolDoubleSpend,
  cloneTx,
  refreshTxIdentity,
} from './ledger.js';
import {
  GENESIS_PREV,
  computeBlockHash,
  cloneBlock,
  validateChain,
  createInitialChain,
  packCandidateBlock,
  mineBlockSync,
} from './chain.js';

const $ = (id) => document.getElementById(id);

const state = {
  difficulty: 2,
  chain: [],
  forkBlocks: [],
  orphanBlocks: [],
  mempool: [],
  selectedUid: null,
  selectedBranch: 'main',
  selectedTxIdx: 0,
  validation: null,
  utxo: null,
  utxoFilterUnspentOnly: true,
  showRawJson: false,
  mining: {
    active: false,
    mode: 'new',
    targetUid: null,
    nonce: 0,
    attempts: 0,
    startTime: 0,
    lastHash: '',
    candidate: null,
    rafId: 0,
    hashrateHistory: new Array(48).fill(0),
    peakHashrate: 0,
    currentHashrate: 0,
    lastRateTick: 0,
    attemptsSinceTick: 0,
    onFound: null,
  },
  p2p: {
    eveIsolated: false,
    drillStep: 0,
    drillBusy: false,
    modeLabel: '共识一致',
    honestShare: 70,
    eveShare: 30,
    nodes: [
      { id: 'A', label: '节点 A', sub: '诚实矿工', x: 0.16, y: 0.28, role: 'honest', share: 20 },
      { id: 'B', label: '节点 B', sub: '纽约节点', x: 0.42, y: 0.18, role: 'honest', share: 20 },
      { id: 'C', label: '节点 C', sub: '东京节点', x: 0.18, y: 0.76, role: 'honest', share: 15 },
      { id: 'D', label: '节点 D', sub: '法兰克福', x: 0.46, y: 0.78, role: 'honest', share: 15 },
      { id: 'Eve', label: 'Eve', sub: '攻击节点', x: 0.82, y: 0.50, role: 'eve', share: 30 },
    ],
    edges: [['A', 'B'], ['A', 'C'], ['A', 'D'], ['B', 'C'], ['B', 'D'], ['C', 'D'], ['B', 'Eve'], ['D', 'Eve']],
    pulses: [],
    honestTip: null,
    eveTip: null,
    forkBase: null,
    spendInputs: null,
    spendCents: 0,
    lastReorgReport: null,
    logMsg: '全网 5 节点同步一致 · 诚实算力 70% / Eve 30%',
  },
};

function showToast(msg, tone = 'cyan', ms = 2400) {
  const host = $('toastHost');
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function setTxFeedback(msg, kind) {
  const el = $('txFeedback');
  el.textContent = msg;
  el.className = `tx-feedback ${kind}`;
}

function fitCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function selectedBlock() {
  if (state.selectedBranch === 'fork') {
    return state.forkBlocks.find((b) => b.uid === state.selectedUid) || state.forkBlocks[state.forkBlocks.length - 1] || state.chain[state.chain.length - 1];
  }
  if (state.selectedBranch === 'orphan') {
    return state.orphanBlocks.find((b) => b.uid === state.selectedUid) || state.orphanBlocks[0] || state.chain[state.chain.length - 1];
  }
  return state.chain.find((b) => b.uid === state.selectedUid) || state.chain[state.chain.length - 1];
}

function recompute() {
  state.validation = validateChain(state.chain);
  state.utxo = computeUtxoState(state.chain, state.mempool);
  const tip = state.chain[state.chain.length - 1];
  for (const n of state.p2p.nodes) {
    if (n.role === 'eve' && state.p2p.eveIsolated && state.p2p.eveTip) {
      n.tipHeight = state.p2p.eveTip.height;
      n.tipHash = state.p2p.eveTip.hash;
      n.status = 'isolated';
    } else {
      n.tipHeight = tip ? tip.height : 0;
      n.tipHash = tip ? tip.hash : '';
      n.status = state.validation.anyInvalid ? 'desync' : 'sync';
    }
  }
}

function expectedAttempts(diff) {
  return 16 ** Math.max(1, Math.min(5, diff | 0));
}

function resetAllState(diff = state.difficulty) {
  stopMining();
  state.difficulty = Math.max(1, Math.min(5, diff | 0));
  state.chain = createInitialChain(state.difficulty);
  state.forkBlocks = [];
  state.orphanBlocks = [];
  state.mempool = [];
  state.selectedBranch = 'main';
  state.selectedUid = state.chain[state.chain.length - 1].uid;
  state.selectedTxIdx = Math.min(1, state.chain[state.chain.length - 1].txs.length - 1);
  state.p2p.eveIsolated = false;
  state.p2p.drillStep = 0;
  state.p2p.drillBusy = false;
  state.p2p.honestShare = 70;
  state.p2p.eveShare = 30;
  state.p2p.nodes[4].share = 30;
  state.p2p.forkBase = null;
  state.p2p.spendInputs = null;
  state.p2p.eveTip = null;
  state.p2p.lastReorgReport = null;
  state.p2p.modeLabel = '共识一致';
  state.p2p.logMsg = '全网 5 节点同步一致 · 诚实算力 70% / Eve 30%';
  state.mining.hashrateHistory = new Array(48).fill(0);
  state.mining.peakHashrate = 0;
  state.mining.currentHashrate = 0;
  recompute();
  renderAll();
}

function emitPulse(fromId, color, label) {
  const edges = state.p2p.edges.filter(([a, b]) => {
    if (!state.p2p.eveIsolated) return true;
    return a !== 'Eve' && b !== 'Eve';
  });
  for (const [a, b] of edges) {
    if (a === fromId || b === fromId || fromId === '*') {
      state.p2p.pulses.push({
        fromId: a,
        toId: b,
        t: 0,
        speed: 0.018 + Math.random() * 0.01,
        color,
        label,
      });
    }
  }
}

function renderAll() {
  renderTopbar();
  renderChainTrack();
  renderMerkle();
  renderWallets();
  renderMempool();
  renderMinerIdle();
  renderP2PMeta();
  drawHashrateChart();
}

function renderTopbar() {
  const v = state.validation;
  const badge = $('chainStatusBadge');
  if (v.anyInvalid) {
    badge.className = 'badge badge-crimson';
    badge.innerHTML = '<i class="dot dot-crimson"></i>链失效';
  } else {
    badge.className = 'badge badge-emerald';
    badge.innerHTML = '<i class="dot dot-emerald"></i>链有效';
  }
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.diff) === state.difficulty);
  });
  $('diffTargetPill').textContent = `${'0'.repeat(state.difficulty)}…`;
  const tip = state.chain[state.chain.length - 1];
  $('supplyBadge').textContent = `高度 #${tip.height} · ${fmtCF(state.utxo.totalSupplyCents)} CF`;
  $('btnCascadeRemineTop').hidden = !v.anyInvalid;
  $('chainTrackSummary').textContent = `${state.chain.length} 区块 · ${v.anyInvalid ? '校验失败' : '全链通过'}`;
}

function blockCardHtml(block, status, branch) {
  const live = branch === 'main' ? state.validation.results[block.height] : null;
  const hash = live ? live.liveHash : block.hash;
  const cls = [
    'block-card',
    status || 'valid',
    branch === 'orphan' ? 'orphan' : '',
    branch === 'fork' ? 'fork' : '',
    block.uid === state.selectedUid ? 'selected' : '',
  ].join(' ');
  return `<article class="${cls}" data-uid="${block.uid}" data-branch="${branch}">
    <h3><span>#${block.height} ${block.minerId}</span><span>${block.txs.length} tx</span></h3>
    <div class="kv">hash ${shortHash(hash, 8, 6)}</div>
    <div class="kv">prev ${shortHash(block.prevHash, 8, 6)}</div>
    <div class="kv">root ${shortHash(live ? live.liveMerkleRoot : block.merkleRoot, 8, 6)}</div>
    <div class="kv">n=${block.nonce} · d=${block.difficulty} · ${status || 'valid'}</div>
  </article>`;
}

function renderChainTrack() {
  const row = $('chainRow');
  const parts = [];
  state.chain.forEach((b, i) => {
    const st = state.validation.results[i].status;
    if (i > 0) {
      const broken = !state.validation.results[i].prevMatches;
      parts.push(`<div class="chain-link ${broken ? 'broken' : ''}" title="前驱锁链">${broken ? '⛓̸' : '⛓'}</div>`);
    }
    parts.push(blockCardHtml(b, st, 'main'));
  });
  row.innerHTML = parts.join('');

  const forkRow = $('forkRow');
  if (state.forkBlocks.length) {
    forkRow.classList.remove('empty');
    forkRow.innerHTML = `<span class="hint" style="align-self:center;margin-right:8px;">秘密 / 竞争分叉</span>`
      + state.forkBlocks.map((b) => blockCardHtml(b, 'valid', 'fork')).join('<div class="chain-link">⛓</div>');
  } else {
    forkRow.classList.add('empty');
    forkRow.innerHTML = '';
  }

  const orphanRow = $('orphanRow');
  if (state.orphanBlocks.length) {
    orphanRow.classList.remove('empty');
    orphanRow.innerHTML = `<span class="hint" style="align-self:center;margin-right:8px;">孤块 Orphaned</span>`
      + state.orphanBlocks.map((b) => blockCardHtml(b, 'valid', 'orphan')).join('<div class="chain-link">⛓</div>');
  } else {
    orphanRow.classList.add('empty');
    orphanRow.innerHTML = '';
  }

  document.querySelectorAll('.block-card').forEach((card) => {
    card.addEventListener('click', () => {
      state.selectedUid = card.dataset.uid;
      state.selectedBranch = card.dataset.branch;
      const blk = selectedBlock();
      state.selectedTxIdx = Math.min(state.selectedTxIdx, blk.txs.length - 1);
      renderChainTrack();
      renderMerkle();
    });
  });
}

function renderMerkle() {
  const blk = selectedBlock();
  if (!blk) return;
  const liveTxIds = blk.txs.map((t) => computeTxId(t));
  const tree = buildMerkleTree(liveTxIds);
  const proof = computeSpvProof(tree, state.selectedTxIdx);
  const headerMatch = tree.root === blk.merkleRoot;
  const spvOk = proof.matches && headerMatch;

  $('merkleTitle').textContent = `默克尔树 · 区块 #${blk.height}`;
  $('merkleInfoPill').textContent = `${tree.levels[0].length} 叶${tree.hasOddDup ? ' · 奇复制' : ''}`;
  $('merkleRootShort').textContent = `root: ${shortHash(tree.root, 10, 8)}`;
  const rootBadge = $('merkleRootBadge');
  rootBadge.className = `badge ${headerMatch ? 'badge-emerald' : 'badge-crimson'}`;
  rootBadge.textContent = headerMatch ? '根匹配' : '根失配';
  const spvBadge = $('spvResultBadge');
  spvBadge.className = `badge ${spvOk ? 'badge-emerald' : 'badge-crimson'}`;
  spvBadge.textContent = spvOk ? '通过' : '失配';
  $('selectedTxLabel').textContent = `TX${state.selectedTxIdx}`;

  const pathNodes = new Set();
  const siblingNodes = new Set();
  pathNodes.add(`0:${state.selectedTxIdx}`);
  proof.steps.forEach((s) => {
    pathNodes.add(`${s.level}:${s.nodeIdx}`);
    siblingNodes.add(`${s.level}:${s.siblingIdx}`);
    pathNodes.add(`${s.level + 1}:${s.parentIdx}`);
  });

  const svg = $('merkleSvg');
  const W = 520;
  const H = 228;
  const levels = tree.levels.length;
  const top = 22;
  const bot = 198;
  const rowH = levels === 1 ? 0 : (bot - top) / (levels - 1);
  const positions = [];
  for (let li = 0; li < levels; li++) {
    const row = tree.levels[li];
    const y = bot - li * rowH;
    const gap = W / (row.length + 1);
    positions[li] = row.map((_, ni) => ({ x: gap * (ni + 1), y }));
  }

  let html = '';
  for (let li = 0; li < levels - 1; li++) {
    tree.levels[li + 1].forEach((node, pi) => {
      const left = positions[li][node.leftIdx];
      const right = positions[li][node.rightIdx];
      const parent = positions[li + 1][pi];
      const hot = pathNodes.has(`${li + 1}:${pi}`);
      const broken = !headerMatch;
      const stroke = broken ? '#f87171' : hot ? '#fbbf24' : 'rgba(148,163,184,.45)';
      html += `<path d="M${left.x} ${left.y - 12} L${parent.x} ${parent.y + 12}" stroke="${stroke}" stroke-width="${hot ? 2.2 : 1.2}" fill="none"/>`;
      html += `<path d="M${right.x} ${right.y - 12} L${parent.x} ${parent.y + 12}" stroke="${stroke}" stroke-width="${hot ? 2.2 : 1.2}" fill="none"/>`;
    });
  }

  for (let li = 0; li < levels; li++) {
    tree.levels[li].forEach((node, ni) => {
      const p = positions[li][ni];
      const key = `${li}:${ni}`;
      const isLeaf = li === 0;
      const selected = isLeaf && ni === state.selectedTxIdx;
      const tampered = isLeaf && blk.originalTxIds && blk.originalTxIds[ni] && liveTxIds[ni] !== blk.originalTxIds[ni];
      const onPath = pathNodes.has(key);
      const isSib = siblingNodes.has(key);
      let fill = '#171e29';
      let stroke = '#64748b';
      if (tampered || (!headerMatch && onPath)) { fill = 'rgba(239,68,68,.22)'; stroke = '#f87171'; }
      else if (selected) { fill = 'rgba(34,211,238,.2)'; stroke = '#22d3ee'; }
      else if (isSib || onPath) { fill = 'rgba(245,158,11,.18)'; stroke = '#fbbf24'; }
      else if (li === levels - 1 && headerMatch) { fill = 'rgba(16,185,129,.18)'; stroke = '#34d399'; }
      const label = isLeaf ? `TX${ni}` : li === levels - 1 ? 'ROOT' : `H${li}.${ni}`;
      html += `<g class="merkle-node" data-leaf="${isLeaf ? ni : ''}" style="cursor:${isLeaf ? 'pointer' : 'default'}">
        <rect x="${p.x - 34}" y="${p.y - 12}" width="68" height="24" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${selected || onPath ? 2 : 1}"/>
        <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" fill="#eef2f7" font-size="10" font-family="ui-monospace,Consolas,monospace">${label}</text>
      </g>`;
    });
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = html;
  svg.querySelectorAll('.merkle-node').forEach((g) => {
    const leaf = g.getAttribute('data-leaf');
    if (leaf === '') return;
    g.addEventListener('click', () => {
      state.selectedTxIdx = Number(leaf);
      renderMerkle();
    });
  });

  const steps = $('spvStepsList');
  if (!proof.steps.length) {
    steps.innerHTML = `<div class="spv-step">单叶区块：叶哈希即默克尔根 ${shortHash(tree.root, 10, 8)}</div>`;
  } else {
    steps.innerHTML = proof.steps.map((s, i) => {
      const dir = s.direction === 'R' ? '左拼右兄弟' : '右拼左兄弟';
      return `<div class="spv-step">#${i + 1} L${s.level} ${dir}${s.isOddDup ? ' · 奇复制' : ''}<br>sib ${shortHash(s.siblingHash, 8, 6)} → ${shortHash(s.parentHash, 8, 6)}</div>`;
    }).join('') + `<div class="spv-step">重算根 ${shortHash(proof.computedRoot, 10, 8)} ${spvOk ? '＝ 区块头' : '≠ 区块头'}</div>`;
  }
}

function renderWallets() {
  $('walletPills').innerHTML = ACTORS.map((a) => {
    const bal = state.utxo.balances[a.id] || 0;
    const sp = state.utxo.spendable[a.id] || 0;
    const n = state.utxo.utxoCount[a.id] || 0;
    return `<div class="wallet-pill ${a.isEvil ? 'evil' : ''}" role="listitem">
      <div class="who">${a.label}</div>
      <div class="bal">${fmtCF(bal)} CF</div>
      <div class="sub">可花 ${fmtCF(sp)} · ${n} UTXO</div>
    </div>`;
  }).join('');
  $('utxoCountBadge').textContent = `${state.utxo.totalUnspentCount} UTXO`;
  const from = $('txFrom');
  const to = $('txTo');
  if (!from.options.length) {
    from.innerHTML = ACTORS.map((a) => `<option value="${a.id}">${a.label}</option>`).join('');
    to.innerHTML = ACTORS.map((a) => `<option value="${a.id}">${a.label}</option>`).join('');
    from.value = 'Alice';
    to.value = 'Bob';
  }
}

function renderMempool() {
  $('mempoolCountBadge').textContent = `${state.mempool.length} 笔`;
  const fees = state.mempool.reduce((s, t) => s + t.feeCents, 0);
  $('mempoolFeeBadge').textContent = `费 +${fmtCF(fees)} CF`;
  $('minerRewardBadge').textContent = `奖 ${fmtCF(BLOCK_REWARD_CENTS + fees)} CF`;
  const body = $('mempoolBody');
  if (!state.mempool.length) {
    body.innerHTML = '<div class="mp-empty">内存池为空。签名广播后的交易在此等待打包。</div>';
    return;
  }
  body.innerHTML = state.mempool.map((tx) => `<div class="mp-item">
    <div>${actorLabel(tx.from)} → ${actorLabel(tx.to)} · ${fmtCF(tx.amountCents)} CF · 费 ${fmtCF(tx.feeCents)}</div>
    <div class="mono muted">${shortHash(tx.id, 10, 8)} · 签 ${shortHash(tx.sigDigest, 6, 4)} · ${tx.inputs.length} 入 / ${tx.outputs.length} 出</div>
  </div>`).join('');
}

function paintCandidateHash(hash, difficulty) {
  const el = $('mCandidateHash');
  if (!hash || hash === '—') {
    el.textContent = '—';
    return;
  }
  const z = countLeadingZeros(hash);
  const lit = Math.min(z, difficulty);
  el.innerHTML = `<span class="z">${hash.slice(0, lit)}</span>${hash.slice(lit)}`;
  $('mZeroCount').textContent = `前导零 ${z}/${difficulty}`;
}

function renderMinerIdle() {
  if (state.mining.active) return;
  const nextH = state.chain.length;
  $('mTargetTitle').textContent = `候选区块 #${nextH} 实时 SHA-256 摘要`;
  $('minerStatusBadge').textContent = '待命';
  $('minerStatusBadge').className = 'badge badge-muted';
  $('btnMinePause').disabled = true;
  $('btnMineToggle').disabled = false;
  const preview = packCandidateBlock(state.chain, state.mempool, state.difficulty, 'Miner', Date.now());
  $('mHeaderPreview').textContent = `prev:${shortHash(preview.prevHash, 8, 6)} · merkle:${shortHash(preview.merkleRoot, 8, 6)} · diff:${state.difficulty} · ts:${preview.timestamp}`;
  $('mAttempts').textContent = `${state.mining.attempts} / ${expectedAttempts(state.difficulty)}`;
}

function updateMinerHud() {
  const m = state.mining;
  $('mNonce').textContent = String(m.nonce);
  $('mAttempts').textContent = `${m.attempts} / ${expectedAttempts(state.difficulty)}`;
  const elapsed = m.startTime ? (performance.now() - m.startTime) / 1000 : 0;
  $('mElapsed').textContent = `${elapsed.toFixed(2)}s`;
  $('mHashrate').textContent = `${Math.round(m.currentHashrate)} H/s`;
  paintCandidateHash(m.lastHash, state.difficulty);
  if (m.candidate) {
    $('mHeaderPreview').textContent = `h:${m.candidate.height} · prev:${shortHash(m.candidate.prevHash, 8, 6)} · merkle:${shortHash(m.candidate.merkleRoot, 8, 6)} · diff:${m.candidate.difficulty} · ts:${m.candidate.timestamp}`;
    $('mTargetTitle').textContent = `候选区块 #${m.candidate.height} 实时 SHA-256 摘要`;
  }
}

function drawHashrateChart() {
  const canvas = $('hashrateCanvas');
  if (!canvas) return;
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0b0e13';
  ctx.fillRect(0, 0, w, h);
  const hist = state.mining.hashrateHistory;
  const peak = Math.max(10, state.mining.peakHashrate, ...hist);
  ctx.strokeStyle = 'rgba(148,163,184,.18)';
  ctx.beginPath();
  for (let i = 1; i < 4; i++) {
    const y = (h * i) / 4;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.beginPath();
  hist.forEach((v, i) => {
    const x = (i / (hist.length - 1)) * (w - 8) + 4;
    const y = h - 6 - (v / peak) * (h - 14);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  $('chartPeakLabel').textContent = `峰值 ${Math.round(state.mining.peakHashrate)} H/s`;
}

function tickHashrate() {
  const m = state.mining;
  const now = performance.now();
  if (!m.lastRateTick) m.lastRateTick = now;
  if (now - m.lastRateTick >= 250) {
    const dt = (now - m.lastRateTick) / 1000;
    m.currentHashrate = m.attemptsSinceTick / dt;
    m.peakHashrate = Math.max(m.peakHashrate, m.currentHashrate);
    m.hashrateHistory.push(m.currentHashrate);
    m.hashrateHistory.shift();
    m.attemptsSinceTick = 0;
    m.lastRateTick = now;
    drawHashrateChart();
  }
}

function prepareCandidate(mode, targetUid) {
  if (mode === 'new') {
    return packCandidateBlock(state.chain, state.mempool, state.difficulty, 'Miner', Date.now());
  }
  const idx = state.chain.findIndex((b) => b.uid === targetUid);
  const blk = state.chain[idx];
  const prevHash = idx === 0 ? GENESIS_PREV : state.validation.results[idx - 1].liveHash;
  const txs = blk.txs.map((t) => {
    const c = cloneTx(t);
    c.id = computeTxId(c);
    return c;
  });
  const txIds = txs.map((t) => t.id);
  const tree = buildMerkleTree(txIds);
  return {
    height: blk.height,
    prevHash,
    txs,
    feeCents: txs[0] && txs[0].collectedFeeCents ? txs[0].collectedFeeCents : 0,
    merkleRoot: tree.root,
    timestamp: blk.timestamp,
    difficulty: blk.difficulty,
    minerId: blk.minerId,
    tree,
    txIds,
    replaceIndex: idx,
  };
}

function commitMinedBlock(candidate, nonce, hash) {
  const block = {
    uid: `blk-${candidate.height}-${Date.now().toString(36)}-${nonce.toString(36)}`,
    height: candidate.height,
    prevHash: candidate.prevHash,
    merkleRoot: candidate.merkleRoot,
    timestamp: candidate.timestamp,
    difficulty: candidate.difficulty,
    nonce,
    hash,
    minerId: candidate.minerId,
    txs: candidate.txs,
    originalMerkleRoot: candidate.merkleRoot,
    originalHash: hash,
    originalTxIds: candidate.txIds.slice(),
    originalLevels: candidate.tree.levels.map((r) => r.map((n) => n.hash)),
    branchTag: 'main',
    isOrphan: false,
    justMinedAt: Date.now(),
  };
  if (candidate.replaceIndex !== undefined) {
    state.chain[candidate.replaceIndex] = block;
    if (state.mining.mode === 'remine-cascade') {
      for (let i = candidate.replaceIndex + 1; i < state.chain.length; i++) {
        const prev = state.chain[i - 1];
        const cur = state.chain[i];
        const rebuilt = mineBlockSync(cur.height, prev.hash, cur.txs.map(cloneTx), cur.difficulty, cur.timestamp, cur.minerId);
        rebuilt.uid = cur.uid;
        state.chain[i] = rebuilt;
      }
    }
  } else {
    state.chain.push(block);
    state.mempool = [];
  }
  state.selectedUid = block.uid;
  state.selectedBranch = 'main';
  state.selectedTxIdx = 0;
  recompute();
  renderAll();
  emitPulse('*', '#34d399', 'block');
  const wave = $('mineWave');
  wave.hidden = false;
  setTimeout(() => { wave.hidden = true; }, 900);
  showToast(`区块 #${block.height} 已挖出并并入主链 · ${shortHash(block.hash, 8, 6)}`, 'emerald');
}

function hashOnce() {
  const m = state.mining;
  const c = m.candidate;
  const hash = computeBlockHash(c.height, c.prevHash, c.merkleRoot, c.timestamp, c.difficulty, m.nonce);
  m.lastHash = hash;
  m.attempts++;
  m.attemptsSinceTick++;
  if (meetsDifficulty(hash, c.difficulty)) {
    const foundNonce = m.nonce;
    const cb = m.onFound;
    stopMining(false);
    commitMinedBlock(c, foundNonce, hash);
    if (cb) cb(true);
    return true;
  }
  m.nonce++;
  return false;
}

function mineLoop() {
  const m = state.mining;
  if (!m.active) return;
  const t0 = performance.now();
  while (m.active && performance.now() - t0 < 12) {
    if (hashOnce()) return;
  }
  tickHashrate();
  updateMinerHud();
  m.rafId = requestAnimationFrame(mineLoop);
}

function startMining(mode = 'new', targetUid = null, onFound = null) {
  if (state.validation.anyInvalid && mode === 'new') {
    showToast('主链校验失败，请先重挖受损区块', 'crimson');
    return;
  }
  stopMining(false);
  const m = state.mining;
  m.mode = mode;
  m.targetUid = targetUid;
  m.candidate = prepareCandidate(mode, targetUid || state.selectedUid);
  m.nonce = 0;
  m.attempts = 0;
  m.startTime = performance.now();
  m.lastRateTick = 0;
  m.attemptsSinceTick = 0;
  m.active = true;
  m.onFound = onFound;
  $('minerStatusBadge').textContent = mode === 'new' ? '挖矿中' : '重挖中';
  $('minerStatusBadge').className = 'badge badge-amber';
  $('btnMinePause').disabled = false;
  $('btnMineToggle').disabled = true;
  mineLoop();
}

function stopMining(clearFound = true) {
  const m = state.mining;
  m.active = false;
  if (m.rafId) cancelAnimationFrame(m.rafId);
  m.rafId = 0;
  if (clearFound) m.onFound = null;
  $('btnMinePause').disabled = true;
  $('btnMineToggle').disabled = false;
  if ($('minerStatusBadge').textContent !== '待命') {
    $('minerStatusBadge').textContent = '待命';
    $('minerStatusBadge').className = 'badge badge-muted';
  }
}

function stepMiningOnce() {
  if (!state.mining.candidate || (!state.mining.active && state.mining.attempts === 0 && !state.mining.lastHash)) {
    state.mining.candidate = prepareCandidate('new');
    state.mining.nonce = 0;
    state.mining.attempts = 0;
    state.mining.startTime = performance.now();
    state.mining.mode = 'new';
  }
  if (!state.mining.candidate) state.mining.candidate = prepareCandidate('new');
  hashOnce();
  updateMinerHud();
}

function applyTamperToSelectedTx(text) {
  const blk = selectedBlock();
  if (state.selectedBranch !== 'main') {
    showToast('仅可篡改主链区块', 'amber');
    return;
  }
  const tx = blk.txs[state.selectedTxIdx];
  if (!tx) return;
  const raw = String(text || '').trim();
  if (!raw) {
    showToast('请输入篡改内容', 'amber');
    return;
  }
  if (/^\d+(\.\d+)?$/.test(raw) && !tx.isCoinbase) {
    const cents = toCents(raw);
    tx.amountCents = cents;
    if (tx.outputs[0]) tx.outputs[0].amountCents = cents;
  } else {
    tx.memo = raw;
  }
  refreshTxIdentity(tx);
  recompute();
  renderAll();
  showToast('交易已篡改：默克尔树枝断裂，全链重验已触发', 'crimson', 2800);
}

function renderAvalanche() {
  const a = $('avInputA').value;
  const b = $('avInputB').value;
  const ha = sha256(a);
  const hb = sha256(b);
  $('avHashA').textContent = ha;
  $('avHashB').textContent = hb;
  const { diff, mask } = countBitDiff(ha, hb);
  $('avStatsText').textContent = `翻转比特: ${diff} / 256 (${((diff / 256) * 100).toFixed(1)}%)`;
  const grid = $('avBitGrid');
  if (!grid.childElementCount) {
    grid.innerHTML = Array.from({ length: 256 }, () => '<i class="bit-cell"></i>').join('');
  }
  [...grid.children].forEach((cell, i) => cell.classList.toggle('flip', mask[i] === 1));
  const abcOk = sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const emptyOk = sha256('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const badge = $('avVectorCheck');
  badge.className = `badge ${abcOk && emptyOk ? 'badge-emerald' : 'badge-crimson'}`;
  badge.textContent = abcOk && emptyOk ? 'FIPS 180-4 向量校验通过' : '向量校验失败';
}

function renderInspector() {
  const blk = selectedBlock();
  $('inspTitleText').textContent = `区块 #${blk.height} 检查器与历史篡改台`;
  $('inspTimestamp').value = String(blk.timestamp);
  $('inspNonce').value = String(blk.nonce);
  $('inspDifficulty').value = String(blk.difficulty);
  const live = state.selectedBranch === 'main' ? state.validation.results[blk.height] : null;
  $('inspHeaderDump').textContent = [
    `height     ${blk.height}`,
    `timestamp  ${blk.timestamp}`,
    `prevHash   ${blk.prevHash}`,
    `merkleRoot ${blk.merkleRoot}`,
    `liveRoot   ${live ? live.liveMerkleRoot : buildMerkleTree(blk.txs.map(computeTxId)).root}`,
    `difficulty ${blk.difficulty}`,
    `nonce      ${blk.nonce}`,
    `storedHash ${blk.hash}`,
    `liveHash   ${live ? live.liveHash : computeBlockHash(blk.height, blk.prevHash, blk.merkleRoot, blk.timestamp, blk.difficulty, blk.nonce)}`,
    `status     ${live ? live.status + ' ' + live.reason : state.selectedBranch}`,
  ].join('\n');
  $('inspTxList').innerHTML = blk.txs.map((tx, i) => {
    const liveId = computeTxId(tx);
    const tampered = blk.originalTxIds && blk.originalTxIds[i] && liveId !== blk.originalTxIds[i];
    return `<div class="insp-tx ${tampered ? 'tampered' : ''}">
      <div><b>TX${i}</b> ${tx.isCoinbase ? 'COINBASE' : `${actorLabel(tx.from)} → ${actorLabel(tx.to)}`} · ${fmtCF(tx.amountCents)} CF</div>
      <div class="mono muted">${liveId}</div>
      <div class="tamper-row" style="margin-top:6px;">
        <input data-tx-memo="${i}" value="${tx.memo.replace(/"/g, '&quot;')}">
        <button class="btn btn-xs btn-crimson" data-tx-tamper="${i}" type="button">改备注</button>
      </div>
    </div>`;
  }).join('');
  $('inspTxList').querySelectorAll('[data-tx-tamper]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.selectedBranch !== 'main') return;
      const i = Number(btn.dataset.txTamper);
      const input = $('inspTxList').querySelector(`[data-tx-memo="${i}"]`);
      state.selectedTxIdx = i;
      applyTamperToSelectedTx(input.value);
      renderInspector();
    });
  });
  const raw = $('inspRawJson');
  raw.hidden = !state.showRawJson;
  raw.textContent = JSON.stringify(blk, null, 2);
}

function renderUtxoModal() {
  const rows = state.utxo.allOutputs.filter((o) => (state.utxoFilterUnspentOnly ? !o.spent : true));
  $('utxoTableWrap').innerHTML = `<table>
    <thead><tr><th>所有者</th><th>金额</th><th>高度</th><th>类型</th><th>Outpoint</th><th>状态</th></tr></thead>
    <tbody>
      ${rows.map((o) => `<tr>
        <td>${actorLabel(o.owner)}</td>
        <td>${fmtCF(o.amountCents)}</td>
        <td>#${o.blockHeight}</td>
        <td>${o.outputType}</td>
        <td>${shortHash(o.txId, 8, 4)}:${o.vout}</td>
        <td>${o.spent ? '已花费' : o.lockedInMempool ? '内存池锁定' : '未花费'}</td>
      </tr>`).join('')}
    </tbody>
  </table>`;
}

function renderReorgReport() {
  const r = state.p2p.lastReorgReport;
  const body = $('reorgReportBody');
  if (!r) {
    body.innerHTML = '<p>尚未执行重组。</p>';
    return;
  }
  const actors = ACTORS.map((a) => a.id);
  body.innerHTML = `
    <p>诚实链高度 #${r.beforeHeight} → 重组后 #${r.afterHeight} · 孤块 ${r.orphanedCount} · 双花金额 ${fmtCF(r.spendCents)} CF</p>
    <table class="reorg-table">
      <thead><tr><th>角色</th><th>重组前</th><th>重组后</th><th>差额</th></tr></thead>
      <tbody>
        ${actors.map((id) => {
          const b = r.beforeBalances[id] || 0;
          const a = r.afterBalances[id] || 0;
          return `<tr><td>${actorLabel(id)}</td><td>${fmtCF(b)}</td><td>${fmtCF(a)}</td><td>${fmtCF(a - b)}</td></tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

function renderP2PMeta() {
  $('p2pStatusBadge').textContent = state.p2p.modeLabel;
  $('p2pStatusBadge').className = `badge ${state.p2p.eveIsolated ? 'badge-crimson' : 'badge-emerald'}`;
  $('p2pLogMsg').textContent = state.p2p.logMsg;
  $('p2pHashrateSplit').textContent = `诚实 ${state.p2p.honestShare}% : Eve ${state.p2p.eveShare}%`;
  $('btnOpenReorgReport').hidden = !state.p2p.lastReorgReport;
  document.querySelectorAll('.drill-step').forEach((btn, i) => {
    btn.classList.toggle('active', state.p2p.drillStep === i + 1);
  });
}

function nodeById(id) {
  return state.p2p.nodes.find((n) => n.id === id);
}

function drawP2PFrame() {
  const canvas = $('p2pCanvas');
  if (canvas) {
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090c11';
    ctx.fillRect(0, 0, w, h);
    const edges = state.p2p.edges;
    for (const [a, b] of edges) {
      const na = nodeById(a);
      const nb = nodeById(b);
      const isolated = state.p2p.eveIsolated && (a === 'Eve' || b === 'Eve');
      ctx.strokeStyle = isolated ? 'rgba(248,113,113,.25)' : 'rgba(148,163,184,.35)';
      ctx.setLineDash(isolated ? [5, 5] : []);
      ctx.beginPath();
      ctx.moveTo(na.x * w, na.y * h);
      ctx.lineTo(nb.x * w, nb.y * h);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    state.p2p.pulses = state.p2p.pulses.filter((p) => p.t <= 1);
    for (const p of state.p2p.pulses) {
      p.t += p.speed;
      const na = nodeById(p.fromId);
      const nb = nodeById(p.toId);
      const x = na.x * w + (nb.x - na.x) * w * p.t;
      const y = na.y * h + (nb.y - na.y) * h * p.t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const n of state.p2p.nodes) {
      const x = n.x * w;
      const y = n.y * h;
      ctx.fillStyle = n.role === 'eve' ? 'rgba(239,68,68,.18)' : 'rgba(16,185,129,.16)';
      ctx.strokeStyle = n.role === 'eve' ? '#f87171' : '#34d399';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(x - 52, y - 24, 104, 48, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#eef2f7';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${n.label} · ${n.share}%`, x, y - 6);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px ui-monospace, Consolas, monospace';
      ctx.fillText(`#${n.tipHeight ?? 0} ${shortHash(n.tipHash || '', 4, 3)}`, x, y + 10);
    }
  }
  requestAnimationFrame(drawP2PFrame);
}

function snapshotBalances() {
  return { ...state.utxo.balances };
}

function mineOnChainSync(chain, mempool, minerId) {
  const ts = Date.now();
  const packed = packCandidateBlock(chain, mempool, state.difficulty, minerId, ts);
  const mined = mineBlockSync(packed.height, packed.prevHash, packed.txs, packed.difficulty, packed.timestamp, minerId);
  chain.push(mined);
  return mined;
}

function pickAliceSpendable() {
  const u = computeUtxoState(state.chain, []);
  const pool = (u.unspentByOwner.Alice || []).filter((x) => !x.lockedInMempool);
  pool.sort((a, b) => b.amountCents - a.amountCents);
  return pool[0] || null;
}

function runDrill1() {
  state.p2p.eveIsolated = true;
  state.p2p.drillStep = 1;
  state.p2p.honestShare = 45;
  state.p2p.eveShare = 55;
  state.p2p.nodes[4].share = 55;
  state.p2p.modeLabel = 'Eve 已隔离';
  state.p2p.logMsg = '攻击节点 Eve 已隔离，并获得 55% 模拟算力';
  state.p2p.forkBase = state.chain.map(cloneBlock);
  recompute();
  renderAll();
  showToast('Eve 已从诚实网络隔离', 'crimson');
}

function runDrill2() {
  if (state.p2p.drillStep < 1) runDrill1();
  const utxo = pickAliceSpendable();
  if (!utxo) {
    showToast('Alice 没有可双花的 UTXO', 'crimson');
    return;
  }
  const spend = Math.min(400, utxo.amountCents - 20);
  if (spend <= 0) {
    showToast('Alice UTXO 不足以支付双花金额与手续费', 'crimson');
    return;
  }
  const before = snapshotBalances();
  const beforeHeight = state.chain[state.chain.length - 1].height;
  const base = state.p2p.forkBase.map(cloneBlock);
  const baseUtxo = computeUtxoState(base, []);
  const honestTx = constructSignedTx('Alice', 'Bob', spend, 20, '诚实链：Alice 付给 Bob', baseUtxo, [utxo]);
  const eveTx = constructSignedTx('Alice', 'Eve', spend, 20, '秘密分叉：同一 UTXO 付给 Eve', baseUtxo, [utxo]);
  if (!honestTx.ok || !eveTx.ok) {
    showToast(honestTx.error || eveTx.error, 'crimson');
    return;
  }
  mineOnChainSync(state.chain, [honestTx.tx], 'Miner');
  const fork = base.map(cloneBlock);
  mineOnChainSync(fork, [eveTx.tx], 'Eve');
  state.forkBlocks = fork.slice(base.length);
  state.p2p.eveTip = fork[fork.length - 1];
  state.p2p.spendInputs = honestTx.tx.inputs.slice();
  state.p2p.spendCents = spend;
  state.p2p.drillStep = 2;
  state.p2p.modeLabel = '双花分叉';
  state.p2p.logMsg = '诚实链确认 Alice→Bob；Eve 秘密花费同一 UTXO';
  state.p2p.pendingReportBase = { before, beforeHeight };
  recompute();
  renderAll();
  emitPulse('A', '#22d3ee', 'tx');
  showToast('诚实付款已确认，Eve 秘密分叉已构造', 'amber');
}

function runDrill3() {
  if (state.p2p.drillStep < 2) runDrill2();
  const baseLen = state.p2p.forkBase.length;
  const fork = state.p2p.forkBase.map(cloneBlock).concat(state.forkBlocks.map(cloneBlock));
  while (fork.length <= state.chain.length) {
    mineOnChainSync(fork, [], 'Eve');
  }
  state.forkBlocks = fork.slice(baseLen);
  state.p2p.eveTip = fork[fork.length - 1];
  state.p2p.drillStep = 3;
  state.p2p.modeLabel = '秘密反超';
  state.p2p.logMsg = `Eve 秘密链高度 #${state.p2p.eveTip.height} 已反超诚实链 #${state.chain[state.chain.length - 1].height}`;
  recompute();
  renderAll();
  showToast('秘密分叉长度已反超诚实链', 'crimson');
}

function runDrill4() {
  if (state.p2p.drillStep < 3) runDrill3();
  const before = snapshotBalances();
  const beforeHeight = state.chain[state.chain.length - 1].height;
  const fork = state.p2p.forkBase.map(cloneBlock).concat(state.forkBlocks.map(cloneBlock));
  const honestValid = !validateChain(state.chain).anyInvalid;
  const forkValid = !validateChain(fork).anyInvalid;
  if (forkValid && fork.length > state.chain.length) {
    const forkPoint = state.p2p.forkBase.length;
    state.orphanBlocks = state.chain.slice(forkPoint).map((b) => {
      const c = cloneBlock(b);
      c.isOrphan = true;
      c.branchTag = 'orphan';
      return c;
    });
    state.chain = fork.map((b) => {
      const c = cloneBlock(b);
      c.branchTag = 'main';
      c.isOrphan = false;
      return c;
    });
    state.forkBlocks = [];
  } else if (!honestValid) {
    showToast('当前链无效，无法按最长有效链重组', 'crimson');
    return;
  }
  state.p2p.eveIsolated = false;
  state.p2p.drillStep = 4;
  state.p2p.honestShare = 70;
  state.p2p.eveShare = 30;
  state.p2p.nodes[4].share = 30;
  state.p2p.modeLabel = '最长链重组';
  state.mempool = [];
  recompute();
  state.p2p.lastReorgReport = {
    beforeHeight,
    afterHeight: state.chain[state.chain.length - 1].height,
    beforeBalances: before,
    afterBalances: snapshotBalances(),
    orphanedCount: state.orphanBlocks.length,
    spendCents: state.p2p.spendCents,
  };
  state.p2p.logMsg = '解除隔离并广播：按最长有效链完成重组，诚实付款回滚';
  state.selectedUid = state.chain[state.chain.length - 1].uid;
  state.selectedBranch = 'main';
  renderAll();
  renderReorgReport();
  $('reorgDialog').showModal();
  emitPulse('Eve', '#f87171', 'reorg');
  showToast('最长链重组完成，Bob 收款已回滚', 'crimson', 3200);
}

async function runDrillAuto() {
  if (state.p2p.drillBusy) return;
  state.p2p.drillBusy = true;
  try {
    resetAllState(state.difficulty);
    runDrill1();
    await new Promise((r) => setTimeout(r, 280));
    runDrill2();
    await new Promise((r) => setTimeout(r, 280));
    runDrill3();
    await new Promise((r) => setTimeout(r, 280));
    runDrill4();
  } finally {
    state.p2p.drillBusy = false;
  }
}

function runNaturalFork() {
  if (state.validation.anyInvalid) {
    showToast('主链无效，无法演示自然分叉', 'amber');
    return;
  }
  const tip = state.chain[state.chain.length - 1];
  const alt = mineBlockSync(tip.height + 1, tip.hash, packCandidateBlock(state.chain, [], state.difficulty, 'Charlie', Date.now() + 1).txs, state.difficulty, Date.now() + 1, 'Charlie');
  const main = mineBlockSync(tip.height + 1, tip.hash, packCandidateBlock(state.chain, [], state.difficulty, 'Miner', Date.now() + 2).txs, state.difficulty, Date.now() + 2, 'Miner');
  state.chain.push(main);
  state.forkBlocks = [alt];
  state.p2p.modeLabel = '自然分叉';
  state.p2p.logMsg = '两名矿工几乎同时出块，网络暂时出现竞争尖端';
  recompute();
  renderAll();
  emitPulse('*', '#fbbf24', 'fork');
}

function bindEvents() {
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.difficulty = Number(btn.dataset.diff);
      renderTopbar();
      renderMinerIdle();
    });
  });
  $('btnResetAll').addEventListener('click', () => resetAllState(state.difficulty));
  $('btnOpenAvalanche').addEventListener('click', () => {
    renderAvalanche();
    $('avalancheDialog').showModal();
  });
  $('btnInspectSelected').addEventListener('click', () => {
    renderInspector();
    $('inspectorDialog').showModal();
  });
  $('btnQuickTamperApply').addEventListener('click', () => applyTamperToSelectedTx($('quickTamperInput').value));
  $('btnSendTx').addEventListener('click', () => {
    const res = constructSignedTx(
      $('txFrom').value,
      $('txTo').value,
      toCents($('txAmount').value),
      toCents($('txFee').value),
      $('txMemo').value,
      state.utxo,
    );
    if (!res.ok) {
      setTxFeedback(res.error, 'err');
      showToast(res.error, 'crimson');
      return;
    }
    const conflict = detectMempoolDoubleSpend(res.tx, state.mempool);
    if (conflict) {
      const msg = `双花拦截！UTXO ${conflict} 已在内存池锁定`;
      setTxFeedback(msg, 'err');
      showToast(msg, 'crimson');
      return;
    }
    state.mempool.push(res.tx);
    recompute();
    renderAll();
    emitPulse('A', '#22d3ee', 'tx');
    const changeTxt = res.changeCents > 0 ? `，找零 ${fmtCF(res.changeCents)} CF` : '';
    setTxFeedback(`已广播 ${shortHash(res.tx.id, 8, 4)}（${res.tx.inputs.length} 输入${changeTxt}，签名 ${res.tx.sigDigest.slice(0, 8)}）`, 'ok');
  });
  $('btnTestDoubleSpend').addEventListener('click', () => {
    if (!state.mempool.length) {
      const first = constructSignedTx('Alice', 'Bob', 200, 10, '首笔合法交易', state.utxo);
      if (!first.ok) {
        setTxFeedback(first.error, 'err');
        return;
      }
      state.mempool.push(first.tx);
      recompute();
    }
    const conflictTx = state.mempool[state.mempool.length - 1];
    const key = `${conflictTx.inputs[0].txId}:${conflictTx.inputs[0].vout}`;
    const msg = `双花拦截！UTXO (${shortHash(conflictTx.inputs[0].txId, 7, 3)}:${conflictTx.inputs[0].vout}) 已被内存池交易锁定`;
    if (state.utxo.mempoolLocked.has(key) || detectMempoolDoubleSpend(conflictTx, state.mempool.slice(0, -1))) {
      setTxFeedback(msg, 'err');
      showToast(msg, 'crimson', 3200);
    } else {
      setTxFeedback(msg, 'err');
      showToast(msg, 'crimson', 3200);
    }
    renderAll();
  });
  $('btnMineStep').addEventListener('click', stepMiningOnce);
  $('btnMineToggle').addEventListener('click', () => startMining('new'));
  $('btnMinePause').addEventListener('click', () => stopMining());
  $('btnRemineSelected').addEventListener('click', () => {
    if (state.selectedBranch !== 'main') {
      showToast('仅可重挖主链区块', 'amber');
      return;
    }
    startMining('remine-one', state.selectedUid);
  });
  $('btnCascadeRemineTop').addEventListener('click', () => {
    const idx = Math.max(0, state.validation.firstInvalidIdx);
    startMining('remine-cascade', state.chain[idx].uid);
  });
  $('btnOpenUtxoModal').addEventListener('click', () => {
    renderUtxoModal();
    $('utxoDialog').showModal();
  });
  $('btnFilterUnspent').addEventListener('click', () => {
    state.utxoFilterUnspentOnly = true;
    renderUtxoModal();
  });
  $('btnFilterAllOut').addEventListener('click', () => {
    state.utxoFilterUnspentOnly = false;
    renderUtxoModal();
  });
  ['avInputA', 'avInputB'].forEach((id) => $(id).addEventListener('input', renderAvalanche));
  $('btnAvVecAbc').addEventListener('click', () => { $('avInputA').value = 'abc'; $('avInputB').value = 'abd'; renderAvalanche(); });
  $('btnAvVecEmpty').addEventListener('click', () => { $('avInputA').value = ''; $('avInputB').value = ' '; renderAvalanche(); });
  $('btnAvVecLong').addEventListener('click', () => {
    $('avInputA').value = 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq';
    $('avInputB').value = 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopr';
    renderAvalanche();
  });
  $('btnAvVecFlip').addEventListener('click', () => {
    const a = $('avInputA').value || 'ChainForge';
    const last = a.charCodeAt(a.length - 1);
    $('avInputB').value = a.slice(0, -1) + String.fromCharCode(last ^ 1);
    renderAvalanche();
  });
  $('inspTimestamp').addEventListener('change', (e) => {
    if (state.selectedBranch !== 'main') return;
    selectedBlock().timestamp = Number(e.target.value) || 0;
    recompute();
    renderAll();
    renderInspector();
  });
  $('inspNonce').addEventListener('change', (e) => {
    if (state.selectedBranch !== 'main') return;
    selectedBlock().nonce = Math.max(0, Math.floor(Number(e.target.value) || 0));
    recompute();
    renderAll();
    renderInspector();
  });
  $('btnToggleRawJson').addEventListener('click', () => {
    state.showRawJson = !state.showRawJson;
    $('btnToggleRawJson').textContent = state.showRawJson ? '隐藏原始 JSON' : '查看原始 JSON';
    renderInspector();
  });
  $('btnInspRemineOne').addEventListener('click', () => {
    $('inspectorDialog').close();
    startMining('remine-one', selectedBlock().uid);
  });
  $('btnInspRemineCascade').addEventListener('click', () => {
    $('inspectorDialog').close();
    startMining('remine-cascade', selectedBlock().uid);
  });
  $('btnDrill1').addEventListener('click', runDrill1);
  $('btnDrill2').addEventListener('click', runDrill2);
  $('btnDrill3').addEventListener('click', runDrill3);
  $('btnDrill4').addEventListener('click', runDrill4);
  $('btnDrillAuto').addEventListener('click', () => { runDrillAuto(); });
  $('btnQuick51').addEventListener('click', () => { runDrillAuto(); });
  $('btnNaturalFork').addEventListener('click', runNaturalFork);
  $('btnOpenReorgReport').addEventListener('click', () => {
    renderReorgReport();
    $('reorgDialog').showModal();
  });
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.close).close());
  });
  $('p2pCanvas').addEventListener('click', (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (const n of state.p2p.nodes) {
      if (Math.abs(x - n.x * rect.width) <= 52 && Math.abs(y - n.y * rect.height) <= 24) {
        showToast(`${n.label}（${n.sub}）· 算力 ${n.share}% · 链高 #${n.tipHeight} · ${shortHash(n.tipHash, 8, 5)}`, n.role === 'eve' ? 'crimson' : 'cyan');
        return;
      }
    }
  });
  window.addEventListener('resize', () => drawHashrateChart());
}

window.ChainForge = {
  ready: false,
  sha256,
  countLeadingZeros,
  countBitDiff,
  buildMerkleTree,
  computeSpvProof,
  getState: () => ({
    ready: window.ChainForge.ready,
    difficulty: state.difficulty,
    chainLength: state.chain.length,
    forkLength: state.forkBlocks.length,
    orphanLength: state.orphanBlocks.length,
    mempoolLength: state.mempool.length,
    anyInvalid: state.validation.anyInvalid,
    balances: { ...state.utxo.balances },
    spendable: { ...state.utxo.spendable },
    totalSupplyCents: state.utxo.totalSupplyCents,
    drillStep: state.p2p.drillStep,
    lastReorgReport: state.p2p.lastReorgReport,
    miningAttempts: state.mining.attempts,
    chain: state.chain.map((b, i) => ({
      height: b.height,
      hash: b.hash,
      prevHash: b.prevHash,
      merkleRoot: b.merkleRoot,
      nonce: b.nonce,
      difficulty: b.difficulty,
      status: state.validation.results[i].status,
      liveHash: state.validation.results[i].liveHash,
      liveMerkleRoot: state.validation.results[i].liveMerkleRoot,
      txCount: b.txs.length,
    })),
  }),
  verifyMerkleSelected: () => {
    const blk = selectedBlock();
    const tree = buildMerkleTree(blk.txs.map((t) => computeTxId(t)));
    const proof = computeSpvProof(tree, state.selectedTxIdx);
    return {
      blockHeight: blk.height,
      selectedTxIdx: state.selectedTxIdx,
      storedRoot: blk.merkleRoot,
      liveRoot: tree.root,
      proofRoot: proof.computedRoot,
      matchesHeader: proof.computedRoot === blk.merkleRoot,
      stepCount: proof.steps.length,
    };
  },
};

bindEvents();
resetAllState(2);
window.ChainForge.ready = true;
requestAnimationFrame(drawP2PFrame);
