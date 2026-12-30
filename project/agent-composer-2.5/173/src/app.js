(function () {
  'use strict';

  const {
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
  } = window.ChainForgeEngine;

/* =========================================================================
   * 4. APPLICATION STATE
   * ========================================================================= */
  const state = {
    difficulty: 2,
    chain: [],
    forkBlocks: [],      // Secret Eve fork or competing natural fork blocks (not yet main)
    orphanBlocks: [],    // Orphaned blocks after reorg
    mempool: [],
    selectedBlockUid: null,
    selectedBranch: 'main', // 'main' | 'fork' | 'orphan'
    selectedTxIdx: 1,
    selectedNodeId: null,
    validation: null,
    utxo: null,
    txIdRemap: new Map(),
    lastSubmittedTxInputs: null, // For quick double-spend interception demo

    // Mining state
    mining: {
      active: false,
      mode: 'new', // 'new' | 'remine-one' | 'remine-cascade'
      targetUid: null,
      targetHeight: 0,
      nonce: 0,
      attempts: 0,
      startTime: 0,
      lastHash: '',
      workingTxs: [],
      workingPrevHash: '',
      workingMerkleRoot: '',
      workingTimestamp: 0,
      workingDifficulty: 2,
      workingFeeCents: 0,
      rafId: null,
      hashrateHistory: new Array(40).fill(0),
      peakHashrate: 0,
      currentHashrate: 0,
      lastRateTick: 0,
      attemptsSinceTick: 0
    },

    // P2P Network & 51% Attack Drill
    p2p: {
      eveIsolated: false,
      drillStep: 0, // 0..4
      drillBusy: false,
      modeLabel: '共识一致',
      modeTone: 'emerald',
      logMsg: '全网 5 节点同步一致 · 诚实算力 70% / Eve 30%',
      honestShare: 70,
      eveShare: 30,
      nodes: [
        { id: 'A', label: '节点 A', sub: '诚实矿工', x: 0.17, y: 0.25, role: 'honest', share: 20, status: 'sync', tipHeight: 3, tipHash: '' },
        { id: 'B', label: '节点 B', sub: '纽约节点', x: 0.45, y: 0.18, role: 'honest', share: 20, status: 'sync', tipHeight: 3, tipHash: '' },
        { id: 'C', label: '节点 C', sub: '东京节点', x: 0.18, y: 0.74, role: 'honest', share: 15, status: 'sync', tipHeight: 3, tipHash: '' },
        { id: 'D', label: '节点 D', sub: '法兰克福', x: 0.47, y: 0.78, role: 'honest', share: 15, status: 'sync', tipHeight: 3, tipHash: '' },
        { id: 'Eve', label: 'Eve', sub: '攻击节点', x: 0.83, y: 0.50, role: 'eve', share: 30, status: 'sync', tipHeight: 3, tipHash: '' }
      ],
      edges: [
        ['A', 'B'], ['A', 'C'], ['A', 'D'], ['B', 'C'], ['B', 'D'], ['C', 'D'],
        ['B', 'Eve'], ['D', 'Eve']
      ],
      pulses: [], // { fromId, toId, t, speed, color, label }
      rings: [],  // { nodeId, t, color }
      honestTipOverride: null,
      eveTipOverride: null,
      forkSnapshot: null, // Active 51% attack state between steps
      lastReorgReport: null
    },

    // UI flags
    utxoFilterUnspentOnly: true,
    showRawJson: false
  };

  
  function resetAllState(newDiff = state.difficulty) {
    stopMining(true);
    state.difficulty = newDiff;
    state.chain = createInitialChain(newDiff);
    state.forkBlocks = [];
    state.orphanBlocks = [];
    state.mempool = [];
    state.selectedBranch = 'main';
    state.selectedBlockUid = state.chain[state.chain.length - 1].uid;
    state.selectedTxIdx = 1; // Select Alice->Bob tx on #3 to highlight rich SPV path!
    state.txIdRemap = new Map();
    state.lastSubmittedTxInputs = null;

    state.p2p.eveIsolated = false;
    state.p2p.drillStep = 0;
    state.p2p.drillBusy = false;
    state.p2p.modeLabel = '共识一致';
    state.p2p.modeTone = 'emerald';
    state.p2p.honestShare = 70;
    state.p2p.eveShare = 30;
    state.p2p.honestTipOverride = null;
    state.p2p.eveTipOverride = null;
    state.p2p.forkSnapshot = null;
    state.p2p.lastReorgReport = null;
    state.p2p.pulses = [];
    state.p2p.rings = [];
    state.p2p.logMsg = `全网 5 节点同步一致 · 创世块至 #${state.chain.length - 1} 均已完成真实 PoW 挖矿`;

    state.mining.hashrateHistory = new Array(40).fill(0);
    state.mining.peakHashrate = 0;
    state.mining.currentHashrate = 0;
    state.mining.nonce = 0;
    state.mining.attempts = 0;
    state.mining.lastHash = '';
    state.mining.mode = 'new';

    recomputeStateAndRender(true);
    updateMinerPreview();
    setTxFeedback('余额均实时遍历未花费交易输出 (UTXO) 汇总生成', 'ok');
    emitGossipWave('A', 'emerald', 'sync');
  }

  function recomputeStateAndRender(syncInspector = false) {
    state.validation = validateChain(state.chain);
    state.utxo = computeUtxoState(state.chain, state.mempool);
    syncP2PNodeTips();

    renderTopBar();
    renderChainTrack();
    renderMerkleAndSpv();
    renderWalletAndMempool();
    renderDrillBar();
    updateMinerPreview();

    if (syncInspector && document.getElementById('inspectorDialog').open) {
      renderInspectorModal();
    }
    if (document.getElementById('utxoDialog').open) {
      renderUtxoModal();
    }
  }

  function getSelectedBlockContext() {
    let list = state.chain;
    if (state.selectedBranch === 'fork') list = state.forkBlocks;
    else if (state.selectedBranch === 'orphan') list = state.orphanBlocks;
    let blk = list.find(b => b.uid === state.selectedBlockUid);
    if (!blk) {
      state.selectedBranch = 'main';
      blk = state.chain[state.chain.length - 1];
      state.selectedBlockUid = blk.uid;
    }
    const valIdx = state.selectedBranch === 'main' ? state.chain.indexOf(blk) : -1;
    const valInfo = valIdx >= 0 ? state.validation.results[valIdx] : null;
    return { blk, valInfo, valIdx, branch: state.selectedBranch };
  }

  /* =========================================================================
   * 5. TOAST & DIALOG HELPERS
   * ========================================================================= */
  let toastTimer = null;
  function showToast(msg, tone = 'emerald', ms = 2600) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast show ${tone}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, ms);
  }

  function initDialogs() {
    document.querySelectorAll('[data-close-dialog]').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = document.getElementById(btn.dataset.closeDialog);
        if (d) d.close();
      });
    });

    // Fallback for browsers without native <dialog closedby="any">
    document.querySelectorAll('dialog').forEach(dialog => {
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        dialog.addEventListener('click', (event) => {
          if (event.target !== dialog) return;
          const rect = dialog.getBoundingClientRect();
          const inside = (
            rect.top <= event.clientY &&
            event.clientY <= rect.top + rect.height &&
            rect.left <= event.clientX &&
            event.clientX <= rect.left + rect.width
          );
          if (!inside) dialog.close();
        });
      }
    });
  }

  /* =========================================================================
   * 6. RENDERING: TOP BAR & BLOCKCHAIN TRACK
   * ========================================================================= */
  function highlightLeadingZeros(hex, difficulty, invalidPow = false) {
    if (!hex) return '—';
    const lead = countLeadingZeros(hex);
    if (lead === 0 && invalidPow) {
      return `<span class="hash-mismatch">${escapeHtml(hex)}</span>`;
    }
    const zeroPart = hex.slice(0, lead);
    const rest = hex.slice(lead);
    const hitClass = lead >= difficulty ? 'zero-hit' : 'hash-mismatch';
    return `<span class="${hitClass}">${escapeHtml(zeroPart)}</span>${escapeHtml(rest)}`;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderTopBar() {
    document.querySelectorAll('.diff-btn').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.diff) === state.difficulty);
    });
    document.getElementById('diffTargetPill').textContent = `${'0'.repeat(state.difficulty)}…`;

    const tipH = state.chain.length - 1;
    const supply = fmtCF(state.utxo.totalSupplyCents);
    document.getElementById('supplyBadge').textContent = `高度 #${tipH} · ${supply} CF`;

    const statusBadge = document.getElementById('chainStatusBadge');
    const remineTop = document.getElementById('btnCascadeRemineTop');
    if (state.validation.anyInvalid) {
      statusBadge.className = 'badge badge-crimson';
      statusBadge.innerHTML = `<span class="dot dot-crimson"></span>链已篡改 (#${state.validation.firstInvalidIdx}+)`;
      remineTop.hidden = false;
    } else if (state.p2p.drillStep === 4) {
      statusBadge.className = 'badge badge-amber';
      statusBadge.innerHTML = `<span class="dot dot-amber"></span>已发生重组 (Reorg)`;
      remineTop.hidden = true;
    } else if (state.forkBlocks.length > 0) {
      statusBadge.className = 'badge badge-amber';
      statusBadge.innerHTML = `<span class="dot dot-amber"></span>存在分叉竞速`;
      remineTop.hidden = true;
    } else {
      statusBadge.className = 'badge badge-emerald';
      statusBadge.innerHTML = `<span class="dot dot-emerald"></span>链有效`;
      remineTop.hidden = true;
    }
  }

  function renderChainTrack() {
    const row = document.getElementById('chainRow');
    const summary = document.getElementById('chainTrackSummary');
    const invalidCount = state.validation.results.filter(r => r.status !== 'valid').length;
    summary.textContent = invalidCount > 0
      ? `${state.chain.length} 区块 · ${invalidCount} 块失效`
      : `${state.chain.length} 区块 · 全链通过`;
    summary.className = invalidCount > 0 ? 'badge badge-crimson mono' : 'badge badge-emerald mono';

    let html = '';
    const now = performance.now();

    for (let i = 0; i < state.chain.length; i++) {
      const b = state.chain[i];
      const v = state.validation.results[i];
      const isSelected = (state.selectedBranch === 'main' && state.selectedBlockUid === b.uid);
      const isWave = b.justMinedAt && (now - b.justMinedAt < 1000);

      if (i > 0) {
        const broken = !v.prevMatches || state.validation.results[i - 1].status !== 'valid';
        html += `
          <div class="block-connector" title="${broken ? '前驱哈希链接断裂！' : '前驱哈希校验通过'}">
            <svg viewBox="0 0 30 46" aria-hidden="true">
              <line x1="0" y1="23" x2="26" y2="23" class="${broken ? 'link-broken' : 'link-valid'}"/>
              <polygon points="22,18 29,23 22,28" fill="${broken ? '#f87171' : '#34d399'}"/>
              ${broken
                ? '<circle cx="13" cy="23" r="6" fill="#2a1118" stroke="#f87171" stroke-width="1.4"/><text x="13" y="26.5" text-anchor="middle" fill="#fecaca" font-size="9" font-weight="800">×</text>'
                : ''}
            </svg>
          </div>
        `;
      }

      const cls = ['block-card'];
      if (isSelected) cls.push('selected');
      if (v.status === 'tampered') cls.push('state-tampered');
      else if (v.status === 'broken') cls.push('state-broken');
      if (isWave) cls.push('shockwave');

      const statusText = v.status === 'valid'
        ? '有效'
        : (v.status === 'tampered' ? '已篡改' : '链接断裂');
      const statusCls = v.status === 'valid' ? 'badge-emerald' : 'badge-crimson';

      const displayHash = v.liveHash;
      const hashHtml = highlightLeadingZeros(shortHash(displayHash, 10, 6), b.difficulty, !v.powValid);
      const prevTxt = i === 0 ? '00000000…0000 (创世)' : shortHash(b.prevHash, 8, 6);
      const prevCls = v.prevMatches ? '' : 'hash-mismatch';
      const merkleTxt = shortHash(v.liveMerkleRoot, 8, 6);
      const merkleCls = v.merkleMatchesHeader ? '' : 'hash-mismatch';
      const totalFees = b.txs[0]?.collectedFeeCents || 0;
      const minerShort = b.minerId === 'Eve' ? 'Eve' : (b.minerId === 'Miner' ? '矿工' : b.minerId);

      html += `
        <div class="${cls.join(' ')}" data-block-uid="${b.uid}" data-branch="main" role="button" tabindex="0" aria-label="区块 #${b.height}，状态 ${statusText}">
          <div class="block-top">
            <span class="block-height mono">#${b.height} <span style="font-weight:600;font-size:10px;color:var(--text-secondary);">${i === 0 ? '创世块' : (b.minerId === 'Miner' ? '创世矿工' : `矿工:${escapeHtml(minerShort)}`)}</span></span>
            <span class="badge ${statusCls}" style="font-size:9.5px;padding:0 5px;">${statusText}</span>
          </div>
          <div class="block-kv">
            <span class="k">Hash</span>
            <span class="v mono" title="${escapeHtml(displayHash)}">${hashHtml}</span>
          </div>
          <div class="block-kv">
            <span class="k">Prev</span>
            <span class="v mono ${prevCls}" title="${escapeHtml(b.prevHash)}">${escapeHtml(prevTxt)}</span>
          </div>
          <div class="block-kv">
            <span class="k">Root</span>
            <span class="v mono ${merkleCls}" title="实时默克尔根: ${escapeHtml(v.liveMerkleRoot)}">${escapeHtml(merkleTxt)}</span>
          </div>
          <div class="block-foot mono">
            <span>N:${b.nonce} · ${b.txs.length}笔</span>
            <span style="color:var(--emerald-bright);">+${fmtCF(BLOCK_REWARD_CENTS + totalFees)} CF</span>
          </div>
        </div>
      `;
    }
    row.innerHTML = html;

    // Fork lane (secret Eve chain / competing fork)
    const forkRow = document.getElementById('forkRow');
    if (state.forkBlocks.length > 0) {
      forkRow.classList.remove('empty');
      forkRow.innerHTML = `<span class="chain-side-label">秘密分叉链 (${state.forkBlocks.length}块)</span>` +
        state.forkBlocks.map(fb => {
          const sel = (state.selectedBranch === 'fork' && state.selectedBlockUid === fb.uid) ? 'selected' : '';
          return `<button type="button" class="mini-fork-block ${sel}" data-block-uid="${fb.uid}" data-branch="fork">
            #${fb.height}' · ${escapeHtml(shortHash(fb.hash, 6, 4))} · ${escapeHtml(fb.minerId)} · ${fb.txs.length}笔
          </button>`;
        }).join('<span style="color:var(--amber-bright);font-size:10px;">→</span>');
    } else {
      forkRow.classList.add('empty');
      forkRow.innerHTML = '';
    }

    // Orphan lane
    const orphanRow = document.getElementById('orphanRow');
    if (state.orphanBlocks.length > 0) {
      orphanRow.classList.remove('empty');
      orphanRow.innerHTML = `<span class="chain-side-label orphan">孤块 Orphaned (${state.orphanBlocks.length}块)</span>` +
        state.orphanBlocks.map(ob => {
          const sel = (state.selectedBranch === 'orphan' && state.selectedBlockUid === ob.uid) ? 'selected' : '';
          return `<button type="button" class="mini-fork-block orphan ${sel}" data-block-uid="${ob.uid}" data-branch="orphan">
            #${ob.height} (孤) · ${escapeHtml(shortHash(ob.hash, 6, 4))} · 已回滚
          </button>`;
        }).join('<span style="color:var(--crimson-bright);font-size:10px;">⇢</span>');
    } else {
      orphanRow.classList.add('empty');
      orphanRow.innerHTML = '';
    }

    // Bind card selection clicks
    document.querySelectorAll('[data-block-uid]').forEach(el => {
      el.addEventListener('click', () => {
        state.selectedBlockUid = el.dataset.blockUid;
        state.selectedBranch = el.dataset.branch || 'main';
        const { blk } = getSelectedBlockContext();
        state.selectedTxIdx = Math.min(state.selectedTxIdx, Math.max(0, blk.txs.length - 1));
        renderChainTrack();
        renderMerkleAndSpv();
        updateMinerPreview();
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el.click();
        }
      });
    });
  }

  /* =========================================================================
   * 7. RENDERING: INTERACTIVE MERKLE TREE SVG & SPV PROOF
   * ========================================================================= */
  function renderMerkleAndSpv() {
    const { blk, valInfo, branch } = getSelectedBlockContext();
    const liveTxIds = blk.txs.map(t => computeTxId(t));
    const tree = buildMerkleTree(liveTxIds);
    const rootMatches = tree.root === blk.merkleRoot;

    if (state.selectedTxIdx >= blk.txs.length) state.selectedTxIdx = 0;
    const proof = computeSpvProof(tree, state.selectedTxIdx);
    const branchLabel = branch === 'fork' ? ' [秘密分叉]' : (branch === 'orphan' ? ' [孤块]' : '');

    document.getElementById('merkleTitle').textContent = `默克尔树 · 区块 #${blk.height}${branchLabel}`;
    const rootBadge = document.getElementById('merkleRootBadge');
    if (rootMatches) {
      rootBadge.className = 'badge badge-emerald';
      rootBadge.textContent = '根匹配';
    } else {
      rootBadge.className = 'badge badge-crimson';
      rootBadge.textContent = '根失配 · 已断裂';
    }
    document.getElementById('merkleInfoPill').textContent =
      `${blk.txs.length} 叶${tree.hasOddDup ? ' · 奇复制' : ' · 平衡树'}`;
    document.getElementById('merkleRootShort').textContent = `root: ${shortHash(tree.root, 8, 6)}`;

    // Track tampered nodes compared to original mined tree snapshot
    const tamperedNodeSet = new Set();
    if (blk.originalLevels && blk.originalLevels.length === tree.levels.length) {
      for (let lvl = 0; lvl < tree.levels.length; lvl++) {
        for (let i = 0; i < tree.levels[lvl].length; i++) {
          if (blk.originalLevels[lvl][i] !== tree.levels[lvl][i].hash) {
            tamperedNodeSet.add(`${lvl}-${i}`);
          }
        }
      }
    } else if (!rootMatches) {
      tamperedNodeSet.add(`${tree.levels.length - 1}-0`);
    }

    // Build SPV highlight sets
    const spvPathNodes = new Set([`0-${proof.leafIdx}`]);
    const spvSiblingNodes = new Set();
    const spvEdges = new Set();
    for (const st of proof.steps) {
      spvPathNodes.add(`${st.level + 1}-${st.parentIdx}`);
      spvSiblingNodes.add(`${st.level}-${st.siblingIdx}`);
      spvEdges.add(`${st.level}-${st.nodeIdx}->${st.level + 1}-${st.parentIdx}`);
      spvEdges.add(`${st.level}-${st.siblingIdx}->${st.level + 1}-${st.parentIdx}`);
    }

    // Compute SVG coordinates
    const numLevels = tree.levels.length;
    const svgW = 492;
    const svgH = 212;
    const topPad = 24;
    const botPad = 30;
    const levelGap = numLevels > 1 ? (svgH - topPad - botPad) / (numLevels - 1) : 0;

    const coords = [];
    for (let lvl = 0; lvl < numLevels; lvl++) {
      const row = tree.levels[lvl];
      const y = (numLevels - 1 - lvl) * levelGap + topPad;
      const count = row.length;
      const marginX = 60;
      const span = Math.max(1, svgW - marginX * 2);
      const posRow = row.map((_, i) => {
        const x = count === 1 ? svgW / 2 : marginX + (span * i) / (count - 1);
        return { x, y };
      });
      coords.push(posRow);
    }

    const boxW = tree.levels[0].length >= 5 ? 74 : 96;
    const boxH = numLevels >= 4 ? 26 : 31;

    let svgContent = `<defs>
      <filter id="glowAmber" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="2.4" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <filter id="glowRed" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="2.6" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>`;

    // Draw edges first
    for (let lvl = 1; lvl < numLevels; lvl++) {
      const row = tree.levels[lvl];
      for (let i = 0; i < row.length; i++) {
        const node = row[i];
        const pPos = coords[lvl][i];
        const children = [node.leftIdx, node.rightIdx];
        const drawnSet = new Set();

        for (let ci = 0; ci < 2; ci++) {
          const cIdx = children[ci];
          const cPos = coords[lvl - 1][cIdx];
          const edgeKey = `${lvl - 1}-${cIdx}->${lvl}-${i}`;
          const isDupSelf = (ci === 1 && node.isOddPair);
          const isBroken = tamperedNodeSet.has(`${lvl - 1}-${cIdx}`) || tamperedNodeSet.has(`${lvl}-${i}`);
          const isSpv = spvEdges.has(edgeKey);

          let stroke = 'rgba(148, 163, 184, 0.34)';
          let sw = 1.4;
          let extra = '';
          if (isBroken) {
            stroke = '#f87171';
            sw = 2.4;
            extra = ' filter="url(#glowRed)"';
          } else if (isSpv) {
            stroke = '#fbbf24';
            sw = 2.3;
            extra = ' class="edge-spv" filter="url(#glowAmber)"';
          }

          if (isDupSelf) {
            // Draw graceful dashed arc tucked cleanly inside SVG viewBox
            const cx = cPos.x + 28;
            const cy = (cPos.y + pPos.y) / 2 + 4;
            svgContent += `<path d="M ${cPos.x + 12} ${cPos.y - boxH / 2} Q ${cx} ${cy} ${pPos.x + 14} ${pPos.y + boxH / 2}" fill="none" stroke="${isBroken ? '#f87171' : '#fbbf24'}" stroke-width="1.6" stroke-dasharray="4 3"${extra}/>`;
            svgContent += `<rect x="${(cPos.x + pPos.x) / 2 + 6}" y="${cy - 8}" width="44" height="14" rx="3" fill="#231908" stroke="${isBroken ? '#f87171' : '#fbbf24'}" stroke-width="0.9"/>`;
            svgContent += `<text x="${(cPos.x + pPos.x) / 2 + 28}" y="${cy + 2}" fill="${isBroken ? '#fca5a5' : '#fde68a'}" font-size="8" font-weight="700" text-anchor="middle">奇复制 R</text>`;
          } else if (!drawnSet.has(cIdx)) {
            drawnSet.add(cIdx);
            const dash = isBroken ? ' stroke-dasharray="5 3"' : '';
            svgContent += `<line x1="${cPos.x}" y1="${cPos.y - boxH / 2}" x2="${pPos.x}" y2="${pPos.y + boxH / 2}" stroke="${stroke}" stroke-width="${sw}"${dash}${extra}/>`;

            // L/R badge on active SPV path
            if (isSpv && spvSiblingNodes.has(`${lvl - 1}-${cIdx}`)) {
              const mx = (cPos.x + pPos.x) / 2;
              const my = (cPos.y + pPos.y) / 2;
              const sideTxt = ci === 0 ? 'L拼' : 'R拼';
              svgContent += `<rect x="${mx - 12}" y="${my - 7}" width="24" height="13" rx="3" fill="#271c0a" stroke="#fbbf24" stroke-width="1"/>`;
              svgContent += `<text x="${mx}" y="${my + 2.5}" fill="#fde68a" font-size="8" font-weight="800" text-anchor="middle">${sideTxt}</text>`;
            }
          }
        }
      }
    }

    // Draw nodes
    for (let lvl = 0; lvl < numLevels; lvl++) {
      const row = tree.levels[lvl];
      const isRootLevel = (lvl === numLevels - 1);
      for (let i = 0; i < row.length; i++) {
        const node = row[i];
        const pos = coords[lvl][i];
        const key = `${lvl}-${i}`;
        const isTampered = tamperedNodeSet.has(key);
        const isSelectedLeaf = (lvl === 0 && i === proof.leafIdx);
        const isSibling = spvSiblingNodes.has(key);
        const isOnPath = spvPathNodes.has(key);

        let fill = '#151c28';
        let stroke = 'rgba(148, 163, 184, 0.42)';
        let titleColor = '#cbd5e1';
        let hashColor = '#eef2f7';
        let sw = 1.3;

        if (isTampered) {
          fill = '#2d121a';
          stroke = '#f87171';
          titleColor = '#fca5a5';
          hashColor = '#fecaca';
          sw = 2.1;
        } else if (isSelectedLeaf) {
          fill = '#0c2731';
          stroke = '#22d3ee';
          titleColor = '#67e8f9';
          hashColor = '#ecfeff';
          sw = 2.1;
        } else if (isRootLevel) {
          fill = rootMatches ? '#0d261e' : '#2d121a';
          stroke = rootMatches ? '#34d399' : '#f87171';
          titleColor = rootMatches ? '#6ee7b7' : '#fca5a5';
          sw = 2;
        } else if (isSibling) {
          fill = '#2b1e0a';
          stroke = '#fbbf24';
          titleColor = '#fde68a';
          hashColor = '#fef3c7';
          sw = 2;
        } else if (isOnPath) {
          fill = '#241c10';
          stroke = '#fbbf24';
          titleColor = '#fde68a';
          sw = 1.8;
        }

        let topLabel = '';
        if (isRootLevel) {
          topLabel = rootMatches ? 'Merkle Root ✓' : 'Root 失配 ✕';
        } else if (lvl === 0) {
          const tx = blk.txs[i];
          if (tx.isCoinbase) topLabel = `TX${i} 铸币`;
          else {
            const fs = tx.from === 'Charlie' ? 'Char' : (tx.from === 'Miner' ? '矿工' : tx.from);
            const ts = tx.to === 'Charlie' ? 'Char' : (tx.to === 'Miner' ? '矿工' : tx.to);
            topLabel = `TX${i} ${fs}→${ts}`;
          }
        } else {
          topLabel = `H(${lvl},${i})`;
        }

        const clickAttrs = lvl === 0 ? `data-merkle-leaf="${i}"` : '';
        const x0 = pos.x - boxW / 2;
        const y0 = pos.y - boxH / 2;

        svgContent += `
          <g class="merkle-node" ${clickAttrs} role="${lvl === 0 ? 'button' : 'presentation'}" tabindex="${lvl === 0 ? '0' : '-1'}">
            <rect x="${x0}" y="${y0}" width="${boxW}" height="${boxH}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
            <text x="${pos.x}" y="${y0 + 10.5}" fill="${titleColor}" font-size="8.6" font-weight="700" text-anchor="middle">${escapeHtml(topLabel)}</text>
            <text x="${pos.x}" y="${y0 + (boxH >= 30 ? 22.5 : 20)}" fill="${hashColor}" font-size="8.5" font-family="ui-monospace, Menlo, monospace" text-anchor="middle">${escapeHtml(shortHash(node.hash, 5, 3))}</text>
            <title>${escapeHtml(topLabel)} · ${escapeHtml(node.hash)}${lvl === 0 ? '（点击验证 SPV 审计路径）' : ''}</title>
          </g>
        `;
      }
    }

    const svgEl = document.getElementById('merkleSvg');
    svgEl.innerHTML = svgContent;

    svgEl.querySelectorAll('[data-merkle-leaf]').forEach(g => {
      g.addEventListener('click', () => {
        state.selectedTxIdx = Number(g.dataset.merkleLeaf);
        renderMerkleAndSpv();
      });
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          g.click();
        }
      });
    });

    // Side SPV recomputation panel
    const spvBadge = document.getElementById('spvResultBadge');
    const spvMatchesHeader = (proof.computedRoot === blk.merkleRoot);
    if (spvMatchesHeader && rootMatches) {
      spvBadge.className = 'badge badge-emerald';
      spvBadge.textContent = 'SPV 通过';
    } else {
      spvBadge.className = 'badge badge-crimson';
      spvBadge.textContent = 'SPV 失配';
    }

    const stepsEl = document.getElementById('spvStepsList');
    let stepsHtml = `
      <div class="spv-step" style="border-left-color:var(--cyan);">
        <div class="spv-step-top">
          <span>叶 TX${proof.leafIdx} (${blk.txs[proof.leafIdx].isCoinbase ? '铸币' : `${blk.txs[proof.leafIdx].from}→${blk.txs[proof.leafIdx].to}`})</span>
          <span class="mono" style="color:var(--cyan);font-size:8.5px;">起点</span>
        </div>
        <div class="spv-step-hash">${escapeHtml(shortHash(proof.leafHash, 10, 6))}</div>
      </div>
    `;

    proof.steps.forEach((st, idx) => {
      const sideLabel = st.isOddDup ? '奇复制右拼' : (st.direction === 'R' ? '右拼兄弟' : '左拼兄弟');
      stepsHtml += `
        <div class="spv-step">
          <div class="spv-step-top">
            <span>步骤 ${idx + 1}: ${sideLabel}</span>
            <span class="mono" style="color:var(--amber-bright);font-size:8.5px;">${st.direction === 'R' ? 'C∥S' : 'S∥C'}</span>
          </div>
          <div class="spv-step-hash">S: ${escapeHtml(shortHash(st.siblingHash, 7, 4))} → ${escapeHtml(shortHash(st.parentHash, 7, 4))}</div>
        </div>
      `;
    });

    stepsHtml += `
      <div class="spv-step ${spvMatchesHeader ? 'root-ok' : 'root-fail'}">
        <div class="spv-step-top">
          <span>${spvMatchesHeader ? '✓ 等于区块头默克尔根' : '✕ 与区块头默克尔根失配'}</span>
        </div>
        <div class="spv-step-hash">算: ${escapeHtml(shortHash(proof.computedRoot, 8, 5))}</div>
        <div class="spv-step-hash">头: ${escapeHtml(shortHash(blk.merkleRoot, 8, 5))}</div>
      </div>
    `;
    stepsEl.innerHTML = stepsHtml;

    // Inline quick tamper input
    const selTx = blk.txs[state.selectedTxIdx];
    document.getElementById('selectedTxLabel').textContent = `TX${state.selectedTxIdx} · ${selTx.isCoinbase ? 'Coinbase' : `${fmtCF(selTx.amountCents)} CF`}`;
    const qInput = document.getElementById('quickTamperInput');
    if (document.activeElement !== qInput) {
      qInput.value = selTx.memo;
    }
    // Suppress unused variable warning cleanly
    void valInfo;
  }

  /* =========================================================================
   * 8. RENDERING: WALLET, MEMPOOL, MINER PREVIEW
   * ========================================================================= */
  function renderWalletAndMempool() {
    const u = state.utxo;
    document.getElementById('utxoCountBadge').textContent = `${u.totalUnspentCount} UTXO`;

    const fromSel = document.getElementById('txFrom');
    const toSel = document.getElementById('txTo');
    const prevFrom = fromSel.value || 'Alice';
    const prevTo = toSel.value || 'Bob';

    if (!fromSel.options.length) {
      ACTORS.forEach(a => {
        const o1 = document.createElement('option');
        o1.value = a.id;
        o1.textContent = a.label;
        fromSel.appendChild(o1);

        const o2 = document.createElement('option');
        o2.value = a.id;
        o2.textContent = a.label;
        toSel.appendChild(o2);
      });
    }
    fromSel.value = prevFrom;
    toSel.value = prevTo;

    const pills = document.getElementById('walletPills');
    pills.innerHTML = ACTORS.map(a => {
      const bal = u.balances[a.id];
      const sp = u.spendable[a.id];
      const cnt = u.utxoCount[a.id];
      const active = (fromSel.value === a.id) ? 'active-sender' : '';
      const lockedNote = sp !== bal ? ` (锁${fmtCF(bal - sp)})` : '';
      return `
        <button type="button" class="wallet-pill ${a.isEvil ? 'eve' : ''} ${active}" data-pick-sender="${a.id}" title="可用 ${fmtCF(sp)} CF${lockedNote} · 点击设为付款方">
          <span class="wp-name">${escapeHtml(a.short)}</span>
          <span class="wp-bal">${fmtCF(bal)}</span>
          <span class="wp-cnt">${cnt} UTXO</span>
        </button>
      `;
    }).join('');

    pills.querySelectorAll('[data-pick-sender]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pickSender;
        fromSel.value = id;
        if (toSel.value === id) {
          toSel.value = id === 'Bob' ? 'Charlie' : 'Bob';
        }
        renderWalletAndMempool();
      });
    });

    // Mempool
    const memBody = document.getElementById('mempoolBody');
    const totalFee = state.mempool.reduce((s, tx) => s + tx.feeCents, 0);
    document.getElementById('mempoolCountBadge').textContent = `${state.mempool.length} 笔`;
    document.getElementById('mempoolFeeBadge').textContent = `费 +${fmtCF(totalFee)} CF`;

    if (state.mempool.length === 0) {
      memBody.innerHTML = `
        <div class="mempool-empty">
          <span>暂无待打包交易</span>
          <span style="font-size:9.5px;">左侧可签名广播新交易，或直接开始挖矿领取 Coinbase 奖励</span>
        </div>
      `;
    } else {
      memBody.innerHTML = state.mempool.map((tx, idx) => `
        <div class="mempool-item">
          <div class="mempool-item-top">
            <span>${escapeHtml(actorById(tx.from).short)} → ${escapeHtml(actorById(tx.to).short)} <span class="mono" style="color:var(--emerald-bright);">${fmtCF(tx.amountCents)} CF</span></span>
            <button type="button" class="btn-xs" data-rm-mempool="${idx}" style="padding:0 4px;font-size:9.5px;" aria-label="移除该交易">×</button>
          </div>
          <div class="mempool-item-meta">
            <span>费 ${fmtCF(tx.feeCents)} · 输入${tx.inputs.length}</span>
            <span class="badge badge-emerald" style="font-size:8.5px;padding:0 4px;" title="本地模拟签名摘要: ${escapeHtml(tx.sigDigest)}">已签 ${escapeHtml(tx.sigDigest.slice(0, 6))}</span>
          </div>
          <div class="mempool-item-meta" style="color:var(--text-muted);">
            <span>${escapeHtml(shortHash(tx.id, 8, 5))}</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:90px;">${escapeHtml(tx.memo)}</span>
          </div>
        </div>
      `).join('');

      memBody.querySelectorAll('[data-rm-mempool]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.rmMempool);
          state.mempool.splice(i, 1);
          recomputeStateAndRender();
          showToast('已从内存池移除待打包交易并释放 UTXO 锁定', 'amber');
        });
      });
    }
  }

  function setTxFeedback(msg, tone = 'ok') {
    const el = document.getElementById('txFeedback');
    el.textContent = msg;
    el.className = `tx-feedback ${tone}`;
  }

  /* =========================================================================
   * 9. REAL ASYNC-SLICED PROOF-OF-WORK MINING ENGINE & HASHRATE CHART
   * ========================================================================= */
  function prepareMiningJob(mode = 'new', targetUid = null) {
    const m = state.mining;
    m.mode = mode;
    m.targetUid = targetUid;
    m.nonce = 0;
    m.attempts = 0;
    m.attemptsSinceTick = 0;
    m.startTime = performance.now();
    m.lastRateTick = m.startTime;

    if (mode === 'new') {
      const tip = state.chain[state.chain.length - 1];
      const feeCents = state.mempool.reduce((s, tx) => s + tx.feeCents, 0);
      const height = tip.height + 1;
      const now = Date.now();
      const cb = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, feeCents, height, now);
      m.targetHeight = height;
      m.workingPrevHash = state.validation.results[state.chain.length - 1].liveHash;
      m.workingTxs = [cb, ...state.mempool.map(cloneTx)];
      m.workingTimestamp = now;
      m.workingDifficulty = state.difficulty;
      m.workingFeeCents = feeCents;
    } else {
      const idx = state.chain.findIndex(b => b.uid === targetUid);
      const safeIdx = idx >= 0 ? idx : state.chain.length - 1;
      const blk = state.chain[safeIdx];
      m.targetUid = blk.uid;
      m.targetHeight = blk.height;
      m.workingPrevHash = safeIdx === 0 ? '0'.repeat(64) : state.validation.results[safeIdx - 1].liveHash;
      m.workingTxs = blk.txs.map(cloneTx);
      if (mode === 'remine-cascade' && state.txIdRemap && state.txIdRemap.size > 0) {
        const resolveId = (id) => {
          let cur = id;
          const seen = new Set();
          while (state.txIdRemap.has(cur) && !seen.has(cur)) {
            seen.add(cur);
            cur = state.txIdRemap.get(cur);
          }
          return cur;
        };
        for (const tx of m.workingTxs) {
          for (const inp of tx.inputs || []) {
            inp.txId = resolveId(inp.txId);
          }
          tx.id = computeTxId(tx);
        }
      }
      m.workingTimestamp = blk.timestamp;
      m.workingDifficulty = state.difficulty;
      m.workingFeeCents = blk.txs[0]?.collectedFeeCents || 0;
    }

    const txIds = m.workingTxs.map(t => computeTxId(t));
    m.workingMerkleRoot = buildMerkleTree(txIds).root;
    m.lastHash = computeBlockHash(m.targetHeight, m.workingPrevHash, m.workingMerkleRoot, m.workingTimestamp, m.workingDifficulty, m.nonce);
  }

  function updateMinerPreview() {
    const m = state.mining;
    const isRunning = m.active;
    const tip = state.chain[state.chain.length - 1];
    if (!tip) return;
    const feeCents = isRunning ? m.workingFeeCents : state.mempool.reduce((s, tx) => s + tx.feeCents, 0);
    const height = isRunning ? m.targetHeight : (tip.height + 1);
    const diff = isRunning ? m.workingDifficulty : state.difficulty;
    const est = Math.pow(16, diff);

    document.getElementById('minerRewardBadge').textContent = `奖 ${fmtCF(BLOCK_REWARD_CENTS + feeCents)} CF`;
    document.getElementById('mTargetTitle').textContent =
      isRunning && m.mode !== 'new'
        ? `重挖区块 #${height} 实时 SHA-256 摘要`
        : `候选区块 #${height} 实时 SHA-256 摘要`;
    document.getElementById('mNonce').textContent = m.nonce.toLocaleString();
    document.getElementById('mAttempts').textContent = `${m.attempts.toLocaleString()} / ${est.toLocaleString()}`;

    const elapsedSec = isRunning ? ((performance.now() - m.startTime) / 1000) : (m.attempts > 0 ? m.lastElapsed || 0 : 0);
    document.getElementById('mElapsed').textContent = `${elapsedSec.toFixed(2)}s`;
    document.getElementById('mHashrate').textContent = `${Math.round(m.currentHashrate).toLocaleString()} H/s`;

    let previewHash = m.lastHash;
    let prevH = m.workingPrevHash;
    let rootH = m.workingMerkleRoot;
    if (!previewHash || !rootH) {
      prevH = state.validation?.results?.[state.chain.length - 1]?.liveHash || tip.hash;
      const cb = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, feeCents, height, tip.timestamp + 60000);
      const txIds = [cb, ...state.mempool].map(t => computeTxId(t));
      rootH = buildMerkleTree(txIds).root;
      if (!previewHash) {
        previewHash = computeBlockHash(height, prevH, rootH, tip.timestamp + 60000, diff, m.nonce);
      }
    }

    const zeros = countLeadingZeros(previewHash);
    const zEl = document.getElementById('mZeroCount');
    zEl.textContent = `前导零 ${zeros}/${diff}`;
    zEl.style.color = zeros >= diff ? 'var(--emerald-bright)' : 'var(--amber-bright)';
    document.getElementById('mCandidateHash').innerHTML = highlightLeadingZeros(previewHash, diff, zeros < diff);
    document.getElementById('mHeaderPreview').textContent =
      `prev:${shortHash(prevH, 4, 3)} · root:${shortHash(rootH, 4, 3)} · 目标:${'0'.repeat(diff)}…`;

    const badge = document.getElementById('minerStatusBadge');
    if (isRunning) {
      badge.className = 'badge badge-amber';
      badge.textContent = m.mode === 'remine-cascade' ? '连锁重挖中' : (m.mode === 'remine-one' ? '重挖中' : '挖矿中');
    } else if (m.attempts > 0 && zeros >= diff) {
      badge.className = 'badge badge-emerald';
      badge.textContent = '已出块';
    } else {
      badge.className = 'badge badge-muted';
      badge.textContent = '待命';
    }

    document.getElementById('btnMineToggle').textContent = isRunning ? '挖矿中…' : '开始挖矿';
    document.getElementById('btnMineToggle').disabled = isRunning;
    document.getElementById('btnMinePause').disabled = !isRunning;
    drawHashrateChart();
  }

  function startMining(mode = 'new', targetUid = null) {
    if (state.mining.active) return;
    if (mode === 'new' && state.validation.anyInvalid) {
      showToast('主链当前存在篡改或断裂，请先重挖受损链或重置', 'crimson');
      return;
    }
    prepareMiningJob(mode, targetUid);
    state.mining.active = true;
    showToast(mode === 'new' ? `开始真实 PoW 挖矿：区块 #${state.mining.targetHeight}（难度 ${state.difficulty}）` : `开始重挖区块 #${state.mining.targetHeight}`, 'amber', 1800);
    runMiningSlice();
  }

  function stopMining(resetHistory = false) {
    const m = state.mining;
    if (m.rafId) {
      cancelAnimationFrame(m.rafId);
      m.rafId = null;
    }
    if (m.active) {
      m.lastElapsed = (performance.now() - m.startTime) / 1000;
    }
    m.active = false;
    if (resetHistory) {
      m.currentHashrate = 0;
    }
    updateMinerPreview();
  }

  function stepMiningOnce() {
    if (state.mining.active) return;
    const m = state.mining;
    if (!m.workingMerkleRoot || m.workingDifficulty !== state.difficulty || m.mode !== 'new') {
      prepareMiningJob('new');
    }
    const target = '0'.repeat(m.workingDifficulty);
    m.nonce++;
    m.attempts++;
    m.lastHash = computeBlockHash(m.targetHeight, m.workingPrevHash, m.workingMerkleRoot, m.workingTimestamp, m.workingDifficulty, m.nonce);
    m.lastElapsed = (performance.now() - m.startTime) / 1000;

    if (m.lastHash.startsWith(target)) {
      finalizeMinedBlock();
    } else {
      updateMinerPreview();
    }
  }

  function runMiningSlice() {
    const m = state.mining;
    if (!m.active) return;

    const target = '0'.repeat(m.workingDifficulty);
    // Adaptive batch size so UI stays 60fps while difficulty 4/5 completes briskly
    const batch = m.workingDifficulty <= 2 ? 18 : (m.workingDifficulty === 3 ? 160 : (m.workingDifficulty === 4 ? 950 : 2400));
    const sliceStart = performance.now();
    let found = false;

    for (let i = 0; i < batch; i++) {
      const h = computeBlockHash(m.targetHeight, m.workingPrevHash, m.workingMerkleRoot, m.workingTimestamp, m.workingDifficulty, m.nonce);
      m.attempts++;
      m.attemptsSinceTick++;
      m.lastHash = h;
      if (h.startsWith(target)) {
        found = true;
        break;
      }
      m.nonce++;
      // Cap slice duration to ~14ms so animations stay buttery smooth
      if ((i & 31) === 31 && performance.now() - sliceStart > 14) break;
    }

    const now = performance.now();
    const dt = now - m.lastRateTick;
    if (dt >= 90 || found) {
      const hps = dt > 0 ? (m.attemptsSinceTick / (dt / 1000)) : 0;
      m.currentHashrate = hps;
      if (hps > m.peakHashrate) m.peakHashrate = hps;
      m.hashrateHistory.push(hps);
      if (m.hashrateHistory.length > 40) m.hashrateHistory.shift();
      m.lastRateTick = now;
      m.attemptsSinceTick = 0;
    }

    if (found) {
      m.lastElapsed = (now - m.startTime) / 1000;
      finalizeMinedBlock();
      return;
    }

    updateMinerPreview();
    m.rafId = requestAnimationFrame(runMiningSlice);
  }

  function finalizeMinedBlock() {
    const m = state.mining;
    m.active = false;
    if (m.rafId) {
      cancelAnimationFrame(m.rafId);
      m.rafId = null;
    }

    if (m.mode === 'new') {
      const txs = m.workingTxs.map(tx => {
        const c = cloneTx(tx);
        c.id = computeTxId(c);
        return c;
      });
      const txIds = txs.map(t => t.id);
      const tree = buildMerkleTree(txIds);
      const newBlk = {
        uid: `blk-${m.targetHeight}-${Date.now().toString(36)}`,
        height: m.targetHeight,
        prevHash: m.workingPrevHash,
        merkleRoot: tree.root,
        timestamp: m.workingTimestamp,
        difficulty: m.workingDifficulty,
        nonce: m.nonce,
        hash: m.lastHash,
        minerId: 'Miner',
        txs,
        originalMerkleRoot: tree.root,
        originalHash: m.lastHash,
        originalTxIds: txIds.slice(),
        originalLevels: tree.levels.map(r => r.map(n => n.hash)),
        branchTag: 'main',
        isOrphan: false,
        justMinedAt: performance.now()
      };
      state.chain.push(newBlk);
      state.mempool = [];
      state.selectedBranch = 'main';
      state.selectedBlockUid = newBlk.uid;
      state.selectedTxIdx = Math.min(txs.length - 1, txs.length > 1 ? 1 : 0);

      recomputeStateAndRender(true);
      emitGossipWave('A', 'emerald', 'block');
      showToast(`出块成功！区块 #${newBlk.height} (Nonce ${newBlk.nonce}, 耗时 ${(m.lastElapsed || 0).toFixed(2)}s)`, 'emerald', 3200);
      setTxFeedback(`已打包区块 #${newBlk.height}，Coinbase + 手续费已入账创世矿工`, 'ok');
      const scroller = document.getElementById('chainScroll');
      scroller.scrollLeft = scroller.scrollWidth;
    } else {
      const idx = state.chain.findIndex(b => b.uid === m.targetUid);
      if (idx >= 0) {
        const blk = state.chain[idx];
        const prevOriginalIds = (blk.originalTxIds || []).slice();
        blk.prevHash = m.workingPrevHash;
        blk.txs = m.workingTxs.map(t => {
          const c = cloneTx(t);
          c.id = computeTxId(c);
          return c;
        });
        const txIds = blk.txs.map(t => t.id);
        for (let ti = 0; ti < txIds.length; ti++) {
          if (prevOriginalIds[ti] && prevOriginalIds[ti] !== txIds[ti]) {
            state.txIdRemap.set(prevOriginalIds[ti], txIds[ti]);
          }
        }
        const tree = buildMerkleTree(txIds);
        blk.merkleRoot = tree.root;
        blk.difficulty = m.workingDifficulty;
        blk.nonce = m.nonce;
        blk.hash = m.lastHash;
        blk.originalMerkleRoot = tree.root;
        blk.originalHash = m.lastHash;
        blk.originalTxIds = txIds.slice();
        blk.originalLevels = tree.levels.map(r => r.map(n => n.hash));
        blk.justMinedAt = performance.now();

        recomputeStateAndRender(true);
        emitGossipWave('A', 'amber', 'remine');

        if (m.mode === 'remine-cascade' && idx + 1 < state.chain.length) {
          showToast(`区块 #${blk.height} 重挖完成，继续连锁重挖 #${state.chain[idx + 1].height}…`, 'amber', 1500);
          setTimeout(() => startMining('remine-cascade', state.chain[idx + 1].uid), 120);
          return;
        }
        showToast(m.mode === 'remine-cascade' ? `全链已逐块重挖完毕，绿灯恢复！` : `区块 #${blk.height} 重挖完成（注意后续块前驱链接仍需重挖）`, m.mode === 'remine-cascade' ? 'emerald' : 'amber', 3200);
      }
    }

    // Clear candidate preview so next mine cleanly prepares
    m.workingMerkleRoot = '';
    updateMinerPreview();
  }

  function drawHashrateChart() {
    const canvas = document.getElementById('hashrateCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw = rect.width;
    const ch = rect.height;
    ctx.clearRect(0, 0, cw, ch);

    // Subtle horizontal grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = Math.round((ch * i) / 4) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }

    const hist = state.mining.hashrateHistory;
    const maxVal = Math.max(100, state.mining.peakHashrate * 1.15);
    document.getElementById('chartPeakLabel').textContent = `峰值 ${Math.round(state.mining.peakHashrate).toLocaleString()} H/s`;

    const stepX = cw / Math.max(1, hist.length - 1);
    const padY = 6;
    const plotH = ch - padY * 2;

    ctx.beginPath();
    for (let i = 0; i < hist.length; i++) {
      const x = i * stepX;
      const y = ch - padY - (Math.min(hist[i], maxVal) / maxVal) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(cw, ch);
    ctx.lineTo(0, ch);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, 'rgba(251, 191, 36, 0.35)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0.01)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Active dot on rightmost sample
    const lastVal = hist[hist.length - 1] || 0;
    const ly = ch - padY - (Math.min(lastVal, maxVal) / maxVal) * plotH;
    ctx.beginPath();
    ctx.arc(cw - 2, ly, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = state.mining.active ? '#34d399' : '#fbbf24';
    ctx.fill();
  }

  /* =========================================================================
   * 10. MULTI-NODE P2P TOPOLOGY, GOSSIP PULSES, NATURAL FORK & 51% REORG
   * ========================================================================= */
  function syncP2PNodeTips() {
    const p = state.p2p;
    const mainTip = state.chain[state.chain.length - 1];
    const forkTip = state.forkBlocks[state.forkBlocks.length - 1];
    const mainHash = state.validation?.results?.[state.chain.length - 1]?.liveHash || mainTip.hash;

    for (const node of p.nodes) {
      if (node.role === 'eve') {
        node.share = p.eveShare;
        if (p.eveTipOverride) {
          node.tipHeight = p.eveTipOverride.height;
          node.tipHash = p.eveTipOverride.hash;
          node.status = p.eveIsolated ? 'isolated' : 'fork';
        } else if (forkTip && p.eveIsolated) {
          node.tipHeight = forkTip.height;
          node.tipHash = forkTip.hash;
          node.status = 'isolated';
        } else {
          node.tipHeight = mainTip.height;
          node.tipHash = mainHash;
          node.status = p.eveIsolated ? 'isolated' : (state.validation.anyInvalid ? 'invalid' : 'sync');
        }
      } else {
        const honestWeights = { A: 0.29, B: 0.28, C: 0.22, D: 0.21 };
        node.share = Math.round(p.honestShare * honestWeights[node.id]);
        if (p.honestTipOverride && p.honestTipOverride[node.id]) {
          node.tipHeight = p.honestTipOverride[node.id].height;
          node.tipHash = p.honestTipOverride[node.id].hash;
          node.status = 'fork';
        } else {
          node.tipHeight = mainTip.height;
          node.tipHash = mainHash;
          node.status = state.validation.anyInvalid ? 'invalid' : 'sync';
        }
      }
    }

    const badge = document.getElementById('p2pStatusBadge');
    let label = p.modeLabel;
    let tone = p.modeTone;
    let log = p.logMsg;
    if (state.validation.anyInvalid && p.drillStep === 0 && !p.honestTipOverride) {
      label = '链异常';
      tone = 'crimson';
      log = `检测到历史区块 #${state.validation.firstInvalidIdx}+ 被篡改或链接断裂，全网 5 节点拒绝无效链`;
    }
    const toneClass = tone === 'crimson' ? 'badge-crimson' : (tone === 'amber' ? 'badge-amber' : 'badge-emerald');
    badge.className = `badge ${toneClass}`;
    badge.textContent = label;
    document.getElementById('p2pLogMsg').textContent = log;
    document.getElementById('p2pHashrateSplit').textContent = `诚实 ${p.honestShare}% : Eve ${p.eveShare}%`;
    document.getElementById('btnOpenReorgReport').hidden = !p.lastReorgReport;
  }

  function emitGossipWave(originId, tone = 'emerald', label = 'block') {
    const p = state.p2p;
    const color = tone === 'crimson' ? '#f87171' : (tone === 'amber' ? '#fbbf24' : (tone === 'cyan' ? '#22d3ee' : '#34d399'));
    p.rings.push({ nodeId: originId, t: 0, color });

    const visited = new Set([originId]);
    const queue = [{ id: originId, delay: 0 }];
    while (queue.length) {
      const cur = queue.shift();
      for (const [u, v] of p.edges) {
        const next = u === cur.id ? v : (v === cur.id ? u : null);
        if (!next) continue;
        // Respect partition firewall between honest nodes and Eve
        if (p.eveIsolated && ((cur.id === 'Eve') !== (next === 'Eve'))) continue;
        if (!visited.has(next)) {
          visited.add(next);
          p.pulses.push({
            fromId: cur.id,
            toId: next,
            t: -cur.delay,
            speed: 0.026,
            color,
            label
          });
          queue.push({ id: next, delay: cur.delay + 0.35 });
        }
      }
    }
  }

  function drawP2PFrame() {
    const canvas = document.getElementById('p2pCanvas');
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 12 && rect.height > 12) {
        const dpr = window.devicePixelRatio || 1;
        const w = Math.round(rect.width * dpr);
        const h = Math.round(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const cw = rect.width;
        const ch = rect.height;
        ctx.clearRect(0, 0, cw, ch);

        const p = state.p2p;
        const pos = {};
        for (const n of p.nodes) {
          pos[n.id] = { x: n.x * cw, y: n.y * ch };
        }

        // Partition firewall curtain when Eve is isolated
        if (p.eveIsolated) {
          const wallX = cw * 0.655;
          ctx.save();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.06)';
          ctx.fillRect(wallX, 0, cw - wallX, ch);
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(wallX, 6);
          ctx.lineTo(wallX, ch - 6);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fca5a5';
          ctx.font = 'bold 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('隔离防火墙', wallX, 16);
          ctx.fillStyle = 'rgba(252,165,165,0.85)';
          ctx.fillText('秘密分叉区域 (55% 算力)', (wallX + cw) / 2, 16);
          ctx.restore();
        }

        // Draw edges
        for (const [u, v] of p.edges) {
          const a = pos[u];
          const b = pos[v];
          const blocked = p.eveIsolated && (u === 'Eve' || v === 'Eve');
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          if (blocked) {
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.25)';
            ctx.setLineDash([4, 5]);
            ctx.lineWidth = 1.4;
          } else {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
            ctx.setLineDash([]);
            ctx.lineWidth = 1.5;
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Update & draw pulses
        const alivePulses = [];
        for (const pl of p.pulses) {
          pl.t += pl.speed;
          if (pl.t < 0) {
            alivePulses.push(pl);
            continue;
          }
          if (pl.t >= 1) {
            p.rings.push({ nodeId: pl.toId, t: 0, color: pl.color });
            continue;
          }
          alivePulses.push(pl);
          const a = pos[pl.fromId];
          const b = pos[pl.toId];
          const x = a.x + (b.x - a.x) * pl.t;
          const y = a.y + (b.y - a.y) * pl.t;

          ctx.save();
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.fillStyle = pl.color + '33';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fillStyle = pl.color;
          ctx.shadowBlur = 10;
          ctx.shadowColor = pl.color;
          ctx.fill();
          ctx.restore();
        }
        p.pulses = alivePulses;

        // Update & draw ripple rings
        const aliveRings = [];
        for (const rg of p.rings) {
          rg.t += 0.032;
          if (rg.t >= 1) continue;
          aliveRings.push(rg);
          const np = pos[rg.nodeId];
          ctx.save();
          ctx.beginPath();
          ctx.arc(np.x, np.y, 18 + rg.t * 28, 0, Math.PI * 2);
          ctx.strokeStyle = rg.color;
          ctx.globalAlpha = 1 - rg.t;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
        p.rings = aliveRings;

        // Draw nodes
        for (const n of p.nodes) {
          const np = pos[n.id];
          const isEvil = n.role === 'eve';
          const isSel = state.selectedNodeId === n.id;

          let stroke = '#34d399';
          let fill = '#0f231e';
          let statusTxt = '同步';
          let statusColor = '#6ee7b7';

          if (n.status === 'isolated') {
            stroke = '#f87171';
            fill = '#2c1218';
            statusTxt = '隔离分叉';
            statusColor = '#fca5a5';
          } else if (n.status === 'fork') {
            stroke = '#fbbf24';
            fill = '#2b1f0d';
            statusTxt = '分叉中';
            statusColor = '#fde68a';
          } else if (n.status === 'invalid') {
            stroke = '#f87171';
            fill = '#2c1218';
            statusTxt = '异常';
            statusColor = '#fca5a5';
          } else if (isEvil) {
            stroke = '#fb7185';
            fill = '#26141b';
            statusTxt = '在线';
            statusColor = '#fda4af';
          }

          ctx.save();
          if (isSel) {
            ctx.beginPath();
            ctx.arc(np.x, np.y, 24, 0, Math.PI * 2);
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Node pill badge container
          const nw = 92;
          const nh = 44;
          const rx = np.x - nw / 2;
          const ry = np.y - nh / 2;

          ctx.fillStyle = fill;
          ctx.strokeStyle = stroke;
          ctx.lineWidth = isSel ? 2.2 : 1.7;
          ctx.shadowBlur = 12;
          ctx.shadowColor = stroke + '55';
          roundRect(ctx, rx, ry, nw, nh, 8);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          ctx.textAlign = 'center';
          ctx.fillStyle = '#eef2f7';
          ctx.font = 'bold 10.5px system-ui, sans-serif';
          ctx.fillText(`${n.label} · ${n.share}%`, np.x, ry + 14);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '10px ui-monospace, Menlo, monospace';
          ctx.fillText(`#${n.tipHeight} ${shortHash(n.tipHash, 5, 2)}`, np.x, ry + 27);

          ctx.fillStyle = statusColor;
          ctx.font = 'bold 9px system-ui, sans-serif';
          ctx.fillText(`${n.sub} · ${statusTxt}`, np.x, ry + 39);
          ctx.restore();
        }
      }
    }
    requestAnimationFrame(drawP2PFrame);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* 51% Attack Step-by-Step + One-Click */
  function renderDrillBar() {
    const s = state.p2p.drillStep;
    const ids = ['btnDrill1', 'btnDrill2', 'btnDrill3', 'btnDrill4'];
    ids.forEach((id, i) => {
      const btn = document.getElementById(id);
      const stepNum = i + 1;
      btn.className = 'drill-step';
      if (s >= stepNum) {
        btn.classList.add(stepNum === 4 ? 'danger' : 'done');
      } else if (s + 1 === stepNum) {
        btn.classList.add('active');
      }
      btn.disabled = state.p2p.drillBusy || (stepNum > s + 1) || (stepNum <= s && stepNum < 4) || (s === 4 && stepNum <= 4);
    });
    document.getElementById('btnDrillAuto').disabled = state.p2p.drillBusy;
  }

  function ensureValidBeforeDrill() {
    if (state.mining.active) stopMining();
    if (state.validation.anyInvalid) {
      showToast('检测到历史区块已被篡改，正在重置至干净主链以演练 51% 攻击', 'amber', 2200);
      resetAllState(state.difficulty);
    }
  }

  function pickDoubleSpendUtxo() {
    const u = computeUtxoState(state.chain, []);
    const aliceList = (u.unspentByOwner.Alice || []).sort((a, b) => b.amountCents - a.amountCents);
    if (aliceList.length > 0 && aliceList[0].amountCents >= 500) {
      return { owner: 'Alice', utxo: aliceList[0], sendCents: Math.min(1200, aliceList[0].amountCents - 100) };
    }
    const minerList = (u.unspentByOwner.Miner || []).sort((a, b) => b.amountCents - a.amountCents);
    return { owner: 'Miner', utxo: minerList[0], sendCents: Math.min(1200, minerList[0].amountCents - 100) };
  }

  function drillStep1IsolateEve() {
    ensureValidBeforeDrill();
    const p = state.p2p;
    const beforeBal = { ...computeUtxoState(state.chain, []).balances };
    p.eveIsolated = true;
    p.honestShare = 45;
    p.eveShare = 55;
    p.drillStep = 1;
    p.modeLabel = '分区隔离';
    p.modeTone = 'crimson';
    p.logMsg = '步骤①完成：攻击节点 Eve 已被隔离并获得 55% 模拟算力（秘密分叉中）';
    p.forkSnapshot = {
      baseHeight: state.chain.length - 1,
      baseHash: state.chain[state.chain.length - 1].hash,
      beforeBalances: beforeBal,
      beforeTipHeight: state.chain.length - 1,
      beforeTipHash: state.chain[state.chain.length - 1].hash,
      honestAdded: [],
      evilChain: [],
      targetUtxo: null,
      sender: 'Alice',
      spendCents: 0
    };
    recomputeStateAndRender();
    showToast('① 已隔离 Eve 并赋予 55% 算力，点击「② 双花分叉」构造冲突交易', 'amber', 2800);
  }

  function drillStep2DoubleSpendFork() {
    if (state.p2p.drillStep < 1) drillStep1IsolateEve();
    const p = state.p2p;
    const snap = p.forkSnapshot;
    const pick = pickDoubleSpendUtxo();
    const uBase = computeUtxoState(state.chain, []);
    const baseTip = state.chain[state.chain.length - 1];
    const now = Date.now();
    const forkDiff = Math.min(state.difficulty, 3); // keep demo brisk on diff 4/5

    // Honest tx: Alice -> Bob
    const honestRes = constructSignedTx(pick.owner, 'Bob', pick.sendCents, 20, `诚实付款给 Bob (双花对照)`, uBase, [pick.utxo]);
    const cbHonest = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 20, baseTip.height + 1, now);
    const honestBlk = mineBlockSync(baseTip.height + 1, baseTip.hash, [cbHonest, honestRes.tx], forkDiff, now, 'Miner');
    honestBlk.difficulty = state.difficulty;
    // Actually mine at exact active difficulty up to 3, or note difficulty clearly if >= 4:
    const finalHonest = (state.difficulty <= 3)
      ? mineBlockSync(baseTip.height + 1, baseTip.hash, [cbHonest, honestRes.tx], state.difficulty, now, 'Miner')
      : honestBlk;

    // Secret conflicting tx: Alice -> Eve spending THE EXACT SAME UTXO!
    const evilRes = constructSignedTx(pick.owner, 'Eve', pick.sendCents, 20, `秘密双花转给 Eve (同UTXO)`, uBase, [pick.utxo]);
    const cbEvil = buildCoinbaseTx('Eve', BLOCK_REWARD_CENTS, 20, baseTip.height + 1, now + 500);
    const finalEvil = mineBlockSync(baseTip.height + 1, baseTip.hash, [cbEvil, evilRes.tx], finalHonest.difficulty, now + 500, 'Eve');
    finalEvil.branchTag = 'fork';

    state.chain.push(finalHonest);
    state.mempool = [];
    state.forkBlocks = [finalEvil];
    snap.targetUtxo = pick.utxo.key;
    snap.sender = pick.owner;
    snap.spendCents = pick.sendCents;
    snap.honestTx = honestRes.tx;
    snap.evilTx = evilRes.tx;
    snap.honestAdded = [finalHonest];
    snap.evilChain = [finalEvil];

    p.drillStep = 2;
    p.modeLabel = '双花分叉中';
    p.modeTone = 'amber';
    p.logMsg = `步骤②：诚实链确认 ${pick.owner}→Bob ${fmtCF(pick.sendCents)} CF；Eve 秘密链用同一笔 UTXO 付给自己！`;
    state.selectedBlockUid = finalHonest.uid;
    state.selectedBranch = 'main';
    state.selectedTxIdx = 1;

    recomputeStateAndRender();
    emitGossipWave('A', 'emerald', 'block');
    showToast(`② 已在 #${finalHonest.height} 产生分叉：同一 UTXO 同时付给 Bob（诚实）与 Eve（秘密）`, 'amber', 3200);
  }

  function drillStep3SecretOvertake() {
    if (state.p2p.drillStep < 2) drillStep2DoubleSpendFork();
    const p = state.p2p;
    const snap = p.forkSnapshot;
    const diff = state.chain[state.chain.length - 1].difficulty;
    const now = Date.now() + 30000;

    // Honest chain (45%) mines 1 block -> #base+2
    const hTip = state.chain[state.chain.length - 1];
    const hCb2 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 0, hTip.height + 1, now);
    const honestBlk2 = mineBlockSync(hTip.height + 1, hTip.hash, [hCb2], diff, now, 'Miner');
    state.chain.push(honestBlk2);
    snap.honestAdded.push(honestBlk2);

    // Eve secret fork (55%) mines 2 blocks -> #base+2', #base+3' (OVERTAKES honest chain!)
    const eTip1 = state.forkBlocks[state.forkBlocks.length - 1];
    const eCb2 = buildCoinbaseTx('Eve', BLOCK_REWARD_CENTS, 0, eTip1.height + 1, now + 1000);
    const evilBlk2 = mineBlockSync(eTip1.height + 1, eTip1.hash, [eCb2], diff, now + 1000, 'Eve');
    evilBlk2.branchTag = 'fork';

    const eCb3 = buildCoinbaseTx('Eve', BLOCK_REWARD_CENTS, 0, evilBlk2.height + 1, now + 2000);
    const evilBlk3 = mineBlockSync(evilBlk2.height + 1, evilBlk2.hash, [eCb3], diff, now + 2000, 'Eve');
    evilBlk3.branchTag = 'fork';

    state.forkBlocks.push(evilBlk2, evilBlk3);
    snap.evilChain.push(evilBlk2, evilBlk3);

    p.drillStep = 3;
    p.modeLabel = '秘密链反超';
    p.modeTone = 'crimson';
    p.logMsg = `步骤③：Eve 秘密分叉达 #${evilBlk3.height}，反超诚实链 #${honestBlk2.height}！随时可解除隔离触发 Reorg`;
    state.selectedBlockUid = honestBlk2.uid;
    state.selectedBranch = 'main';

    recomputeStateAndRender();
    emitGossipWave('B', 'emerald', 'block');
    showToast(`③ Eve 秘密链长度 #${evilBlk3.height} > 诚实链 #${honestBlk2.height}！点击「④ 解除重组」广播`, 'crimson', 3200);
  }

  function drillStep4ReleaseAndReorg() {
    if (state.p2p.drillStep < 3) drillStep3SecretOvertake();
    const p = state.p2p;
    const snap = p.forkSnapshot;
    const beforeTipHeight = state.chain.length - 1;
    const beforeTipHash = state.chain[state.chain.length - 1].hash;
    const beforeBalances = { ...computeUtxoState(state.chain, []).balances };

    // Remove partition & perform Longest-Valid-Chain Reorganization!
    p.eveIsolated = false;
    const baseIdx = state.chain.findIndex(b => b.height === snap.baseHeight);
    const candidateChain = [...state.chain.slice(0, baseIdx + 1), ...state.forkBlocks.map(b => ({ ...b, branchTag: 'main', isOrphan: false }))];
    const check = validateChain(candidateChain);

    if (check.anyInvalid || candidateChain.length <= state.chain.length) {
      showToast('分叉链未通过最长有效链验证，重组取消', 'crimson');
      return;
    }

    const orphaned = state.chain.slice(baseIdx + 1).map(b => ({ ...b, isOrphan: true, branchTag: 'orphan' }));
    state.chain = candidateChain;
    state.orphanBlocks = orphaned;
    state.forkBlocks = [];
    state.selectedBlockUid = state.chain[state.chain.length - 1].uid;
    state.selectedBranch = 'main';
    state.selectedTxIdx = 0;

    const afterBalances = { ...computeUtxoState(state.chain, []).balances };
    const afterTipHeight = state.chain.length - 1;
    const afterTipHash = state.chain[state.chain.length - 1].hash;

    p.drillStep = 4;
    p.honestShare = 70;
    p.eveShare = 30;
    p.modeLabel = '已重组 Reorg';
    p.modeTone = 'crimson';
    p.logMsg = `重组完成！全网切换至 Eve 最长链 #${afterTipHeight}，孤立 ${orphaned.length} 块，回滚 Bob 收款并确认 Eve 双花`;

    p.lastReorgReport = {
      sender: snap.sender,
      spendCents: snap.spendCents,
      targetUtxo: snap.targetUtxo,
      beforeTipHeight,
      beforeTipHash,
      afterTipHeight,
      afterTipHash,
      orphanedCount: orphaned.length,
      orphanedHeights: orphaned.map(b => b.height),
      beforeBalances,
      afterBalances
    };

    recomputeStateAndRender();
    emitGossipWave('Eve', 'crimson', 'reorg');
    renderReorgReportModal();
    document.getElementById('reorgDialog').showModal();
    showToast(`④ 最长链重组生效！#${orphaned[0].height}~#${orphaned[orphaned.length - 1].height} 已成为孤块`, 'crimson', 3800);
  }

  function runOneClick51Attack() {
    if (state.p2p.drillBusy) return;
    if (state.p2p.drillStep === 4) {
      resetAllState(state.difficulty);
    }
    state.p2p.drillBusy = true;
    renderDrillBar();

    const seq = [];
    if (state.p2p.drillStep < 1) seq.push(() => drillStep1IsolateEve());
    if (state.p2p.drillStep < 2) seq.push(() => drillStep2DoubleSpendFork());
    if (state.p2p.drillStep < 3) seq.push(() => drillStep3SecretOvertake());
    if (state.p2p.drillStep < 4) seq.push(() => drillStep4ReleaseAndReorg());

    let idx = 0;
    const next = () => {
      if (idx >= seq.length) {
        state.p2p.drillBusy = false;
        renderDrillBar();
        return;
      }
      seq[idx++]();
      if (idx < seq.length) {
        setTimeout(next, 620);
      } else {
        state.p2p.drillBusy = false;
        renderDrillBar();
      }
    };
    next();
  }

  function triggerNaturalFork() {
    ensureValidBeforeDrill();
    const p = state.p2p;
    const baseTip = state.chain[state.chain.length - 1];
    const diff = state.difficulty <= 3 ? state.difficulty : 2;
    const now = Date.now();

    // Two honest miners A and B discover valid competing blocks at height H+1
    const cbA = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 0, baseTip.height + 1, now);
    const blkA = mineBlockSync(baseTip.height + 1, baseTip.hash, [cbA], diff, now, 'Miner');
    const cbB = buildCoinbaseTx('Charlie', BLOCK_REWARD_CENTS, 0, baseTip.height + 1, now + 180);
    const blkB = mineBlockSync(baseTip.height + 1, baseTip.hash, [cbB], diff, now + 180, 'Charlie');
    blkB.branchTag = 'fork';

    state.chain.push(blkA);
    state.forkBlocks = [blkB];
    p.honestTipOverride = {
      A: { height: blkA.height, hash: blkA.hash },
      D: { height: blkA.height, hash: blkA.hash },
      B: { height: blkB.height, hash: blkB.hash },
      C: { height: blkB.height, hash: blkB.hash }
    };
    p.modeLabel = '自然分叉中';
    p.modeTone = 'amber';
    p.logMsg = `节点 A/D 与节点 B/C 同时挖出高度 #${blkA.height} 的合法候选块，正在等待下一块打破僵局…`;
    recomputeStateAndRender();
    emitGossipWave('A', 'emerald', 'block');
    emitGossipWave('B', 'amber', 'fork');
    showToast(`出现自然分叉！# ${blkA.height} 出现两条同高合法分支`, 'amber', 2200);

    // Resolve naturally after 1.1s when Branch B extends to H+2
    setTimeout(() => {
      const cbB2 = buildCoinbaseTx('Charlie', BLOCK_REWARD_CENTS, 0, blkB.height + 1, now + 1400);
      const blkB2 = mineBlockSync(blkB.height + 1, blkB.hash, [cbB2], diff, now + 1400, 'Charlie');
      blkB.branchTag = 'main';
      blkB2.branchTag = 'main';

      const baseIdx = state.chain.findIndex(b => b.uid === baseTip.uid);
      const orphaned = state.chain.slice(baseIdx + 1).map(b => ({ ...b, isOrphan: true, branchTag: 'orphan' }));
      state.chain = [...state.chain.slice(0, baseIdx + 1), blkB, blkB2];
      state.forkBlocks = [];
      state.orphanBlocks = [...state.orphanBlocks, ...orphaned];
      state.selectedBlockUid = blkB2.uid;
      state.selectedBranch = 'main';
      p.honestTipOverride = null;
      p.modeLabel = '分叉已收敛';
      p.modeTone = 'emerald';
      p.logMsg = `节点 C 在分支 B 上挖出 #${blkB2.height}，最长链规则生效，原分支 A (#${blkA.height}) 已成为孤块`;
      recomputeStateAndRender();
      emitGossipWave('C', 'emerald', 'block');
      showToast(`自然分叉已收敛至最长链 #${blkB2.height}，旧块 #${blkA.height}(A) 成为孤块`, 'emerald', 3200);
    }, 1100);
  }

  /* =========================================================================
   * 11. MODALS: AVALANCHE LAB, BLOCK INSPECTOR, REORG REPORT, UTXO TABLE
   * ========================================================================= */
  function renderAvalancheModal() {
    const aStr = document.getElementById('avInputA').value;
    const bStr = document.getElementById('avInputB').value;
    const hA = sha256(aStr);
    const hB = sha256(bStr);

    let htmlA = '';
    let htmlB = '';
    for (let i = 0; i < 64; i++) {
      const diff = hA[i] !== hB[i];
      htmlA += diff ? `<span class="av-diff-char">${hA[i]}</span>` : hA[i];
      htmlB += diff ? `<span class="av-diff-char">${hB[i]}</span>` : hB[i];
    }
    document.getElementById('avHashA').innerHTML = htmlA;
    document.getElementById('avHashB').innerHTML = htmlB;

    const { diff, mask } = countBitDiff(hA, hB);
    const pct = ((diff / 256) * 100).toFixed(1);
    document.getElementById('avStatsText').textContent = `翻转比特: ${diff} / 256 (${pct}%) · 理想雪崩期望 ≈ 50.0%`;

    const vecOk = sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' &&
                  sha256('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
    const vc = document.getElementById('avVectorCheck');
    vc.className = vecOk ? 'badge badge-emerald' : 'badge badge-crimson';
    vc.textContent = vecOk ? 'FIPS 180-4 标准向量校验通过' : '向量校验失败';

    const grid = document.getElementById('avBitGrid');
    let gHtml = '';
    for (let i = 0; i < 256; i++) {
      gHtml += `<div class="bit-cell ${mask[i] ? 'flipped' : ''}" title="Bit ${i}: ${mask[i] ? '已翻转' : '相同'}"></div>`;
    }
    grid.innerHTML = gHtml;
  }

  function renderInspectorModal() {
    const { blk, valInfo, branch } = getSelectedBlockContext();
    const isMain = branch === 'main';
    const liveTxIds = blk.txs.map(t => computeTxId(t));
    const liveRoot = buildMerkleTree(liveTxIds).root;
    const liveHash = valInfo ? valInfo.liveHash : computeBlockHash(blk.height, blk.prevHash, liveRoot, blk.timestamp, blk.difficulty, blk.nonce);
    const merkleOk = (liveRoot === blk.merkleRoot);
    const hashOk = (liveHash === blk.hash) && liveHash.startsWith('0'.repeat(blk.difficulty));

    document.getElementById('inspTitleText').textContent = `区块 #${blk.height} 检查器与历史篡改台`;
    const badge = document.getElementById('inspStateBadge');
    if (isMain && valInfo.status === 'valid') {
      badge.className = 'badge badge-emerald';
      badge.textContent = '有效';
    } else if (branch === 'fork') {
      badge.className = 'badge badge-amber';
      badge.textContent = '秘密分叉';
    } else if (branch === 'orphan') {
      badge.className = 'badge badge-crimson';
      badge.textContent = '孤块';
    } else {
      badge.className = 'badge badge-crimson';
      badge.textContent = valInfo.status === 'broken' ? '前驱链接断裂' : '已篡改';
    }

    document.getElementById('inspHeight').value = `#${blk.height} (${branch === 'main' ? '主链' : (branch === 'fork' ? '秘密分叉' : '孤块')}) · 矿工 ${blk.minerId}`;
    document.getElementById('inspTimestamp').value = blk.timestamp;
    document.getElementById('inspNonce').value = blk.nonce;
    document.getElementById('inspPrevHash').value = blk.prevHash;

    document.getElementById('inspHashCompare').innerHTML =
      `<div style="color:var(--text-secondary);">存: ${escapeHtml(blk.hash)}</div>` +
      `<div style="color:${hashOk ? 'var(--emerald-bright)' : 'var(--crimson-bright)'};">算: ${escapeHtml(liveHash)}</div>`;

    document.getElementById('inspMerkleCompare').innerHTML =
      `<div style="color:var(--text-secondary);">存: ${escapeHtml(blk.merkleRoot)}</div>` +
      `<div style="color:${merkleOk ? 'var(--emerald-bright)' : 'var(--crimson-bright)'};">算: ${escapeHtml(liveRoot)}</div>`;

    const { diff } = countBitDiff(blk.hash, liveHash);
    document.getElementById('inspDiffSummary').textContent =
      `目标前导零: ${'0'.repeat(blk.difficulty)} · 当前哈希比特差异: ${diff}/256 bit`;

    const remineOne = document.getElementById('btnInspRemineOne');
    const remineCas = document.getElementById('btnInspRemineCascade');
    remineOne.disabled = !isMain;
    remineCas.disabled = !isMain;

    const txListEl = document.getElementById('inspTxList');
    txListEl.innerHTML = blk.txs.map((tx, ti) => {
      const txId = liveTxIds[ti];
      const origId = blk.originalTxIds?.[ti] || txId;
      const isT = txId !== origId;
      return `
        <div class="tx-edit-card ${isT ? 'tampered' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <strong style="font-size:11px;">TX${ti} ${tx.isCoinbase ? 'Coinbase 铸币奖励' : `${escapeHtml(actorById(tx.from).short)} → ${escapeHtml(actorById(tx.to).short)}`}</strong>
            <span class="mono" style="font-size:9.5px;color:${isT ? 'var(--crimson-bright)' : 'var(--text-muted)'};">${isT ? '已篡改 · ' : ''}txId: ${escapeHtml(shortHash(txId, 10, 6))}</span>
          </div>
          <div class="tx-edit-row">
            <span style="font-size:10px;color:var(--text-secondary);">金额 (CF)</span>
            <input type="number" step="0.1" min="0" class="mono" data-insp-tx-amt="${ti}" value="${(tx.amountCents / 100).toFixed(2)}" ${isMain ? '' : 'disabled'}>
            <span style="font-size:10px;color:var(--text-secondary);text-align:right;">备注 / 负载</span>
            <input type="text" data-insp-tx-memo="${ti}" value="${escapeHtml(tx.memo)}" ${isMain ? '' : 'disabled'}>
          </div>
          <div class="mono" style="font-size:9px;color:var(--text-muted);">
            输出: ${tx.outputs.map(o => `${o.owner} ${fmtCF(o.amountCents)} CF`).join(' · ')} | 签名摘要: ${escapeHtml(shortHash(tx.sigDigest || '', 10, 6))}
          </div>
        </div>
      `;
    }).join('');

    if (isMain) {
      txListEl.querySelectorAll('[data-insp-tx-amt]').forEach(inp => {
        inp.addEventListener('input', () => {
          const ti = Number(inp.dataset.inspTxAmt);
          const cents = Math.max(0, toCents(inp.value));
          blk.txs[ti].amountCents = cents;
          if (blk.txs[ti].outputs && blk.txs[ti].outputs[0]) {
            blk.txs[ti].outputs[0].amountCents = cents;
          }
          blk.txs[ti].id = computeTxId(blk.txs[ti]);
          recomputeStateAndRender(true);
        });
      });
      txListEl.querySelectorAll('[data-insp-tx-memo]').forEach(inp => {
        inp.addEventListener('input', () => {
          const ti = Number(inp.dataset.inspTxMemo);
          blk.txs[ti].memo = inp.value;
          blk.txs[ti].id = computeTxId(blk.txs[ti]);
          recomputeStateAndRender(true);
        });
      });
    }

    const rawWrap = document.getElementById('inspRawJsonWrap');
    rawWrap.hidden = !state.showRawJson;
    if (state.showRawJson) {
      document.getElementById('inspRawJson').textContent = JSON.stringify({
        height: blk.height,
        prevHash: blk.prevHash,
        merkleRoot: blk.merkleRoot,
        timestamp: blk.timestamp,
        difficulty: blk.difficulty,
        nonce: blk.nonce,
        hash: blk.hash,
        minerId: blk.minerId,
        txCount: blk.txs.length,
        txs: blk.txs
      }, null, 2);
    }
  }

  function renderReorgReportModal() {
    const r = state.p2p.lastReorgReport;
    const container = document.getElementById('reorgReportContent');
    if (!r) {
      container.innerHTML = '<p>尚未触发重组。</p>';
      return;
    }

    const rows = ACTORS.map(a => {
      const b = r.beforeBalances[a.id] || 0;
      const af = r.afterBalances[a.id] || 0;
      const d = af - b;
      const dCls = d > 0 ? 'var(--emerald-bright)' : (d < 0 ? 'var(--crimson-bright)' : 'var(--text-secondary)');
      const dStr = d === 0 ? '0.00 CF' : `${d > 0 ? '+' : ''}${fmtCF(d)} CF`;
      return `
        <tr>
          <td><strong>${escapeHtml(a.label)}</strong></td>
          <td class="mono">${fmtCF(b)} CF</td>
          <td class="mono">${fmtCF(af)} CF</td>
          <td class="mono" style="color:${dCls};font-weight:700;">${dStr}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <div class="insp-grid">
        <div class="insp-card">
          <strong style="color:var(--text-secondary);">重组前（原诚实主链）</strong>
          <div class="mono">链顶高度: <strong>#${r.beforeTipHeight}</strong></div>
          <div class="mono" style="font-size:10px;word-break:break-all;color:var(--text-secondary);">Tip: ${escapeHtml(r.beforeTipHash)}</div>
          <div>状态: <span class="badge badge-emerald">${escapeHtml(r.sender)} → Bob ${fmtCF(r.spendCents)} CF 已确认</span></div>
        </div>
        <div class="insp-card" style="border-color:rgba(248,113,113,0.5);">
          <strong style="color:var(--crimson-bright);">重组后（Eve 最长有效链胜出）</strong>
          <div class="mono">链顶高度: <strong style="color:var(--crimson-bright);">#${r.afterTipHeight}</strong></div>
          <div class="mono" style="font-size:10px;word-break:break-all;color:var(--crimson-bright);">Tip: ${escapeHtml(r.afterTipHash)}</div>
          <div>状态: <span class="badge badge-crimson">Bob 付款被回滚 · Eve 双花已确认</span></div>
        </div>
      </div>

      <div style="background:#0d121b;border:1px solid var(--border-subtle);border-radius:8px;padding:8px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:11px;">
          <span>被双花 UTXO 输出点: <code class="mono" style="color:var(--amber-bright);">${escapeHtml(shortHash(r.targetUtxo.split(':')[0], 10, 6))}:${escapeHtml(r.targetUtxo.split(':')[1])}</code></span>
          <span>已标记孤块 (Orphaned): <strong class="mono" style="color:var(--crimson-bright);">${r.orphanedHeights.map(h => '#' + h).join(', ')}（共 ${r.orphanedCount} 块）</strong></span>
        </div>
      </div>

      <div style="border:1px solid var(--border-subtle);border-radius:8px;overflow:hidden;">
        <table class="data-table">
          <thead>
            <tr>
              <th>角色账户</th>
              <th>重组前余额</th>
              <th>重组后余额</th>
              <th>净变化 (UTXO 重算)</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>

      <div style="font-size:11px;color:var(--text-secondary);background:rgba(245,158,11,0.08);border-left:3px solid var(--amber-bright);padding:6px 9px;border-radius:4px;">
        共识启示：因为 Eve 拥有超半数算力（55%），得以在隔离期间秘密挖出更长的合法工作量证明链。一旦广播，诚实节点严格依据「最长有效链原则」抛弃原块，导致低确认数交易被彻底逆转。
      </div>
    `;
  }

  function renderUtxoModal() {
    const u = state.utxo;
    const rows = state.utxoFilterUnspentOnly ? u.allOutputs.filter(o => !o.spent) : u.allOutputs;
    document.getElementById('utxoModalTotal').textContent = `${fmtCF(u.totalSupplyCents)} CF`;
    const expected = state.chain.length * BLOCK_REWARD_CENTS;
    const match = (u.totalSupplyCents === expected);
    const note = document.getElementById('utxoConservationNote');
    note.textContent = match
      ? `守恒校验通过：未花费总额 ${fmtCF(u.totalSupplyCents)} CF === ${state.chain.length} 块 × 50.00 CF`
      : `注意：因区块内交易被人为篡改，总额 ${fmtCF(u.totalSupplyCents)} CF ≠ 理论发行 ${fmtCF(expected)} CF`;
    note.style.color = match ? 'var(--emerald-bright)' : 'var(--crimson-bright)';

    document.getElementById('utxoTableBody').innerHTML = rows.map(o => {
      let stBadge = '<span class="badge badge-emerald">可用</span>';
      if (o.spent) stBadge = '<span class="badge badge-muted">已花费</span>';
      else if (o.lockedInMempool) stBadge = '<span class="badge badge-amber">内存池锁定</span>';
      return `
        <tr style="${o.spent ? 'opacity:0.55;' : ''}">
          <td class="mono">${escapeHtml(shortHash(o.txId, 8, 4))}:${o.vout}</td>
          <td>${escapeHtml(actorLabel(o.owner))}</td>
          <td class="mono" style="color:var(--emerald-bright);">${fmtCF(o.amountCents)}</td>
          <td class="mono">#${o.blockHeight}</td>
          <td>${escapeHtml(o.outputType)}</td>
          <td>${stBadge}</td>
        </tr>
      `;
    }).join('');
  }

  /* =========================================================================
   * 12. EVENT WIRING
   * ========================================================================= */
  function bindEvents() {
    // Difficulty switcher
    document.querySelectorAll('.diff-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = Number(btn.dataset.diff);
        if (d === state.difficulty) return;
        stopMining();
        state.difficulty = d;
        state.mining.workingMerkleRoot = '';
        renderTopBar();
        updateMinerPreview();
        showToast(`新出块及重挖难度已调整为 ${d} 位前导零 (${'0'.repeat(d)}…)`, 'amber', 2000);
      });
    });

    // Top bar actions
    document.getElementById('btnOpenAvalanche').addEventListener('click', () => {
      renderAvalancheModal();
      document.getElementById('avalancheDialog').showModal();
    });
    document.getElementById('btnCascadeRemineTop').addEventListener('click', () => {
      if (state.validation.firstInvalidIdx >= 0) {
        startMining('remine-cascade', state.chain[state.validation.firstInvalidIdx].uid);
      }
    });
    document.getElementById('btnQuick51').addEventListener('click', runOneClick51Attack);
    document.getElementById('btnResetAll').addEventListener('click', () => {
      resetAllState(state.difficulty);
      showToast('已重置并重新真实挖出创世块与活跃主链', 'emerald');
    });

    // Chain panel
    document.getElementById('btnInspectSelected').addEventListener('click', () => {
      renderInspectorModal();
      document.getElementById('inspectorDialog').showModal();
    });

    // Inline quick tamper on Merkle card
    document.getElementById('btnQuickTamperApply').addEventListener('click', () => {
      const { blk, branch } = getSelectedBlockContext();
      if (branch !== 'main') {
        showToast('请先选择主链区块再进行篡改实验', 'amber');
        return;
      }
      const val = document.getElementById('quickTamperInput').value;
      const tx = blk.txs[state.selectedTxIdx];
      tx.memo = val === tx.memo ? `${val}!` : val;
      tx.id = computeTxId(tx);
      recomputeStateAndRender(true);
      showToast(`已篡改区块 #${blk.height} TX${state.selectedTxIdx}！树枝断裂并引发后续前驱雪崩`, 'crimson', 3000);
    });
    document.getElementById('quickTamperInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('btnQuickTamperApply').click();
      }
    });

    // P2P Drill controls
    document.getElementById('btnDrill1').addEventListener('click', drillStep1IsolateEve);
    document.getElementById('btnDrill2').addEventListener('click', drillStep2DoubleSpendFork);
    document.getElementById('btnDrill3').addEventListener('click', drillStep3SecretOvertake);
    document.getElementById('btnDrill4').addEventListener('click', drillStep4ReleaseAndReorg);
    document.getElementById('btnDrillAuto').addEventListener('click', runOneClick51Attack);
    document.getElementById('btnNaturalFork').addEventListener('click', triggerNaturalFork);
    document.getElementById('btnOpenReorgReport').addEventListener('click', () => {
      renderReorgReportModal();
      document.getElementById('reorgDialog').showModal();
    });

    // P2P canvas node click
    document.getElementById('p2pCanvas').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      for (const n of state.p2p.nodes) {
        const nx = n.x * rect.width;
        const ny = n.y * rect.height;
        if (Math.abs(x - nx) <= 46 && Math.abs(y - ny) <= 22) {
          state.selectedNodeId = n.id;
          showToast(`${n.label}（${n.sub}）· 算力 ${n.share}% · 链高 #${n.tipHeight} · Tip ${shortHash(n.tipHash, 8, 5)}`, n.role === 'eve' ? 'crimson' : 'cyan', 2600);
          return;
        }
      }
    });

    // Wallet & TX Builder
    document.getElementById('txFrom').addEventListener('change', renderWalletAndMempool);
    document.getElementById('btnOpenUtxoModal').addEventListener('click', () => {
      renderUtxoModal();
      document.getElementById('utxoDialog').showModal();
    });

    document.getElementById('btnSendTx').addEventListener('click', () => {
      const fromId = document.getElementById('txFrom').value;
      const toId = document.getElementById('txTo').value;
      const amountCents = toCents(document.getElementById('txAmount').value);
      const feeCents = toCents(document.getElementById('txFee').value);
      const memo = document.getElementById('txMemo').value;

      const res = constructSignedTx(fromId, toId, amountCents, feeCents, memo, state.utxo);
      if (!res.ok) {
        setTxFeedback(res.error, 'err');
        showToast(res.error, 'crimson', 3000);
        return;
      }

      state.mempool.push(res.tx);
      state.lastSubmittedTxInputs = res.tx.inputs.slice();
      state.mining.workingMerkleRoot = '';
      recomputeStateAndRender();
      emitGossipWave('A', 'cyan', 'tx');
      const changeTxt = res.changeCents > 0 ? `，找零 ${fmtCF(res.changeCents)} CF` : '';
      setTxFeedback(`✓ 已广播 ${shortHash(res.tx.id, 8, 4)}（${res.tx.inputs.length} 输入${changeTxt}，签名 ${res.tx.sigDigest.slice(0, 6)}）`, 'ok');
      showToast(`交易已签名并广播至内存池（待矿工打包）`, 'cyan', 2000);
    });

    document.getElementById('btnTestDoubleSpend').addEventListener('click', () => {
      if (state.mempool.length === 0) {
        // First submit a real tx then immediately try double spending its exact UTXO
        const res1 = constructSignedTx('Alice', 'Bob', 200, 10, '首笔合法交易', state.utxo);
        if (!res1.ok) {
          setTxFeedback(`测双花拦截：${res1.error}`, 'err');
          showToast(res1.error, 'crimson');
          return;
        }
        state.mempool.push(res1.tx);
        state.lastSubmittedTxInputs = res1.tx.inputs.slice();
        recomputeStateAndRender();
      }
      const lockedSet = state.utxo.mempoolLocked;
      const conflictTx = state.mempool[state.mempool.length - 1];
      const conflictKey = `${conflictTx.inputs[0].txId}:${conflictTx.inputs[0].vout}`;
      if (lockedSet.has(conflictKey)) {
        const msg = `双花拦截！UTXO (${shortHash(conflictTx.inputs[0].txId, 7, 3)}:${conflictTx.inputs[0].vout}) 已被内存池交易 ${shortHash(conflictTx.id, 6, 3)} 锁定花费`;
        setTxFeedback(msg, 'err');
        showToast(msg, 'crimson', 3400);
      }
    });

    // Mining controls
    document.getElementById('btnMineStep').addEventListener('click', stepMiningOnce);
    document.getElementById('btnMineToggle').addEventListener('click', () => startMining('new'));
    document.getElementById('btnMinePause').addEventListener('click', () => stopMining());
    document.getElementById('btnRemineSelected').addEventListener('click', () => {
      const { blk, branch } = getSelectedBlockContext();
      if (branch !== 'main') {
        showToast('仅可重挖主链上的区块', 'amber');
        return;
      }
      startMining('remine-one', blk.uid);
    });

    // Avalanche Modal controls
    ['avInputA', 'avInputB'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderAvalancheModal);
    });
    document.getElementById('btnAvVecAbc').addEventListener('click', () => {
      document.getElementById('avInputA').value = 'abc';
      document.getElementById('avInputB').value = 'abd';
      renderAvalancheModal();
    });
    document.getElementById('btnAvVecEmpty').addEventListener('click', () => {
      document.getElementById('avInputA').value = '';
      document.getElementById('avInputB').value = ' ';
      renderAvalancheModal();
    });
    document.getElementById('btnAvVecLong').addEventListener('click', () => {
      document.getElementById('avInputA').value = 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq';
      document.getElementById('avInputB').value = 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopr';
      renderAvalancheModal();
    });
    document.getElementById('btnAvVecFlip').addEventListener('click', () => {
      const a = document.getElementById('avInputA').value || 'ChainForge';
      const last = a.charCodeAt(a.length - 1);
      const flipped = a.slice(0, -1) + String.fromCharCode(last ^ 1);
      document.getElementById('avInputB').value = flipped;
      renderAvalancheModal();
    });

    // Inspector Modal header edits
    document.getElementById('inspTimestamp').addEventListener('input', (e) => {
      const { blk, branch } = getSelectedBlockContext();
      if (branch !== 'main') return;
      blk.timestamp = Number(e.target.value) || 0;
      recomputeStateAndRender(true);
    });
    document.getElementById('inspNonce').addEventListener('input', (e) => {
      const { blk, branch } = getSelectedBlockContext();
      if (branch !== 'main') return;
      blk.nonce = Math.max(0, Math.floor(Number(e.target.value) || 0));
      recomputeStateAndRender(true);
    });
    document.getElementById('btnToggleRawJson').addEventListener('click', () => {
      state.showRawJson = !state.showRawJson;
      document.getElementById('btnToggleRawJson').textContent = state.showRawJson ? '隐藏原始 JSON' : '查看原始 JSON';
      renderInspectorModal();
    });
    document.getElementById('btnInspRemineOne').addEventListener('click', () => {
      const { blk, branch } = getSelectedBlockContext();
      if (branch !== 'main') return;
      document.getElementById('inspectorDialog').close();
      startMining('remine-one', blk.uid);
    });
    document.getElementById('btnInspRemineCascade').addEventListener('click', () => {
      const { blk, branch } = getSelectedBlockContext();
      if (branch !== 'main') return;
      document.getElementById('inspectorDialog').close();
      startMining('remine-cascade', blk.uid);
    });

    // UTXO modal filter buttons
    document.getElementById('btnFilterUnspent').addEventListener('click', () => {
      state.utxoFilterUnspentOnly = true;
      document.getElementById('btnFilterUnspent').className = 'btn-xs btn-emerald';
      document.getElementById('btnFilterAllOut').className = 'btn-xs';
      renderUtxoModal();
    });
    document.getElementById('btnFilterAllOut').addEventListener('click', () => {
      state.utxoFilterUnspentOnly = false;
      document.getElementById('btnFilterAllOut').className = 'btn-xs btn-emerald';
      document.getElementById('btnFilterUnspent').className = 'btn-xs';
      renderUtxoModal();
    });

    // Resize redraw for crisp HiDPI canvases
    window.addEventListener('resize', () => {
      drawHashrateChart();
    });
  }

  /* =========================================================================
   * 13. PUBLIC READ/VERIFY HOOK & INITIALIZATION
   * ========================================================================= */
  window.ChainForge = {
    sha256,
    countLeadingZeros,
    countBitDiff,
    buildMerkleTree,
    computeSpvProof,
    getState: () => ({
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
        txCount: b.txs.length
      }))
    }),
    verifyMerkleSelected: () => {
      const { blk } = getSelectedBlockContext();
      const tree = buildMerkleTree(blk.txs.map(t => computeTxId(t)));
      const proof = computeSpvProof(tree, state.selectedTxIdx);
      return {
        blockHeight: blk.height,
        selectedTxIdx: state.selectedTxIdx,
        storedRoot: blk.merkleRoot,
        liveRoot: tree.root,
        proofRoot: proof.computedRoot,
        matchesHeader: proof.computedRoot === blk.merkleRoot,
        stepCount: proof.steps.length
      };
    }
  };

  initDialogs();
  bindEvents();
  resetAllState(2);
  requestAnimationFrame(drawP2PFrame);
})();
