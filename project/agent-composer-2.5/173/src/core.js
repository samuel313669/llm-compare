/* ===== CHAINFORGE_ENGINE_START ===== */
(function () {
  'use strict';
/* =========================================================================
   * 1. PURE-JS FIPS 180-4 SHA-256 ENGINE (ZERO EXTERNAL LIBS / ZERO CRYPTO.SUBTLE)
   * ========================================================================= */
  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  const SHA256_W = new Uint32Array(64);
  const HEX_LUT = new Array(256);
  for (let i = 0; i < 256; i++) HEX_LUT[i] = i.toString(16).padStart(2, '0');

  function utf8Bytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        const cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function sha256(message) {
    const bytes = utf8Bytes(String(message));
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;

    const hiLen = Math.floor(bitLen / 0x100000000);
    const loLen = bitLen >>> 0;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, hiLen, false);
    view.setUint32(paddedLen - 4, loLen, false);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const w = SHA256_W;
    const k = SHA256_K;

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const y = w[i - 2];
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + k[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    const words = [h0, h1, h2, h3, h4, h5, h6, h7];
    let hex = '';
    for (let i = 0; i < 8; i++) {
      const val = words[i];
      hex += HEX_LUT[(val >>> 24) & 0xff] +
             HEX_LUT[(val >>> 16) & 0xff] +
             HEX_LUT[(val >>> 8) & 0xff] +
             HEX_LUT[val & 0xff];
    }
    return hex;
  }

  function hexToBits(hex) {
    const bits = new Uint8Array(256);
    for (let i = 0; i < 64; i++) {
      const v = parseInt(hex[i], 16) || 0;
      const base = i * 4;
      bits[base] = (v >> 3) & 1;
      bits[base + 1] = (v >> 2) & 1;
      bits[base + 2] = (v >> 1) & 1;
      bits[base + 3] = v & 1;
    }
    return bits;
  }

  function countBitDiff(hexA, hexB) {
    const a = hexToBits(hexA);
    const b = hexToBits(hexB);
    let diff = 0;
    const mask = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      if (a[i] !== b[i]) {
        diff++;
        mask[i] = 1;
      }
    }
    return { diff, mask };
  }

  function countLeadingZeros(hex) {
    let n = 0;
    while (n < hex.length && hex[n] === '0') n++;
    return n;
  }

  function shortHash(h, left = 6, right = 4) {
    if (!h) return '—';
    if (h.length <= left + right + 1) return h;
    return `${h.slice(0, left)}…${h.slice(-right)}`;
  }

  /* Integer-precision currency helpers (cents = CF * 100) */
  const BLOCK_REWARD_CENTS = 5000;
  function toCents(cf) {
    const n = Number(cf);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100);
  }
  function fmtCF(cents) {
    const safe = Number.isFinite(cents) ? cents : 0;
    return (safe / 100).toFixed(2);
  }

  /* =========================================================================
   * 2. DOMAIN MODEL: ACTORS, TX, MERKLE TREE, BLOCK, UTXO, P2P NODES
   * ========================================================================= */
  const ACTORS = [
    { id: 'Miner', label: '创世矿工', short: '矿工', isEvil: false, privSeed: 'cf-key-miner-0x91a' },
    { id: 'Alice', label: 'Alice', short: 'Alice', isEvil: false, privSeed: 'cf-key-alice-0x4e7' },
    { id: 'Bob', label: 'Bob', short: 'Bob', isEvil: false, privSeed: 'cf-key-bob-0x7b2' },
    { id: 'Charlie', label: 'Charlie', short: 'Charlie', isEvil: false, privSeed: 'cf-key-charlie-0x2c8' },
    { id: 'Eve', label: 'Eve (攻击)', short: 'Eve', isEvil: true, privSeed: 'cf-key-eve-0x666' }
  ];

  function actorById(id) {
    return ACTORS.find(a => a.id === id) || ACTORS[0];
  }
  function actorLabel(id) {
    if (id === 'COINBASE') return 'COINBASE';
    const a = actorById(id);
    return a ? a.label : id;
  }

  function makeSignatureDigest(owner, inputs, outputs, feeCents, memo) {
    const actor = actorById(owner);
    const inStr = inputs.map(i => `${i.txId}:${i.vout}`).join(',');
    const outStr = outputs.map(o => `${o.owner}:${o.amountCents}`).join(',');
    return sha256(`ECDSA-MOCK-V1|${actor.privSeed}|${inStr}|${outStr}|${feeCents}|${memo}`);
  }

  function computeTxId(tx) {
    const inCanon = (tx.inputs || []).map(i => `${i.txId}:${i.vout}:${i.owner}:${i.amountCents}`).join(';');
    const outCanon = (tx.outputs || []).map(o => `${o.owner}:${o.amountCents}`).join(';');
    const payload = `TXV1|${tx.isCoinbase ? 1 : 0}|${tx.from}|${inCanon}|${outCanon}|${tx.feeCents}|${tx.memo}|${tx.timestamp}`;
    return sha256(payload);
  }

  function buildCoinbaseTx(minerId, rewardCents, feeCents, height, timestamp) {
    const totalCents = rewardCents + feeCents;
    const tx = {
      isCoinbase: true,
      from: 'COINBASE',
      to: minerId,
      amountCents: totalCents,
      feeCents: 0,
      blockRewardCents: rewardCents,
      collectedFeeCents: feeCents,
      memo: height === 0 ? 'Genesis Block #0 — ChainForge PoW' : `Block #${height} Coinbase 铸币奖励`,
      inputs: [],
      outputs: [{ owner: minerId, amountCents: totalCents }],
      timestamp,
      sigDigest: sha256(`COINBASE|${height}|${minerId}|${totalCents}|${timestamp}`),
      id: ''
    };
    tx.id = computeTxId(tx);
    return tx;
  }

  function cloneTx(tx) {
    return {
      ...tx,
      inputs: tx.inputs.map(i => ({ ...i })),
      outputs: tx.outputs.map(o => ({ ...o }))
    };
  }

  /* Pure Merkle Tree Builder with full level structure & odd-leaf duplication flag */
  function buildMerkleTree(txHashes) {
    if (!txHashes || txHashes.length === 0) {
      const zero = sha256('');
      return { root: zero, levels: [[{ hash: zero, index: 0, isDup: false, leftIdx: null, rightIdx: null }]], hasOddDup: false };
    }
    const levels = [];
    let hasOddDup = false;
    const leaves = txHashes.map((h, i) => ({
      hash: h,
      index: i,
      isDup: false,
      leftIdx: null,
      rightIdx: null
    }));
    levels.push(leaves);

    let current = leaves;
    while (current.length > 1) {
      const next = [];
      for (let i = 0; i < current.length; i += 2) {
        const left = current[i];
        const isOdd = (i + 1 >= current.length);
        const right = isOdd ? current[i] : current[i + 1];
        if (isOdd) hasOddDup = true;
        const parentHash = sha256(left.hash + right.hash);
        next.push({
          hash: parentHash,
          index: next.length,
          leftIdx: i,
          rightIdx: isOdd ? i : i + 1,
          isOddPair: isOdd,
          leftHash: left.hash,
          rightHash: right.hash
        });
      }
      levels.push(next);
      current = next;
    }

    return {
      root: levels[levels.length - 1][0].hash,
      levels,
      hasOddDup
    };
  }

  /* Compute SPV Audit Proof for leaf index `leafIdx` */
  function computeSpvProof(tree, leafIdx) {
    if (!tree || !tree.levels.length) return { leafHash: '', steps: [], computedRoot: '', matches: false };
    const safeIdx = Math.max(0, Math.min(leafIdx, tree.levels[0].length - 1));
    const leafHash = tree.levels[0][safeIdx].hash;
    let running = leafHash;
    let idx = safeIdx;
    const steps = [];

    for (let lvl = 0; lvl < tree.levels.length - 1; lvl++) {
      const row = tree.levels[lvl];
      const isLeft = (idx % 2 === 0);
      const isOddDup = isLeft && (idx + 1 >= row.length);
      const siblingIdx = isLeft ? (isOddDup ? idx : idx + 1) : (idx - 1);
      const siblingHash = row[siblingIdx].hash;
      const concatDir = isLeft ? 'R' : 'L'; // sibling sits on Right when node is Left
      const combined = isLeft ? (running + siblingHash) : (siblingHash + running);
      const parentHash = sha256(combined);
      const parentIdx = Math.floor(idx / 2);

      steps.push({
        level: lvl,
        nodeIdx: idx,
        siblingIdx,
        isOddDup,
        direction: concatDir, // 'R' means hash(current || sibling), 'L' means hash(sibling || current)
        currentHash: running,
        siblingHash,
        parentHash,
        parentIdx
      });

      running = parentHash;
      idx = parentIdx;
    }

    return {
      leafIdx: safeIdx,
      leafHash,
      steps,
      computedRoot: running,
      matches: running === tree.root
    };
  }

  function computeBlockHash(height, prevHash, merkleRoot, timestamp, difficulty, nonce) {
    return sha256(`${height}|${prevHash}|${merkleRoot}|${timestamp}|${difficulty}|${nonce}`);
  }

  function mineBlockSync(height, prevHash, txs, difficulty, timestamp, minerId = 'Miner') {
    const txIds = txs.map(t => t.id);
    const tree = buildMerkleTree(txIds);
    const target = '0'.repeat(difficulty);
    let nonce = 0;
    let hash = '';
    const maxIter = 2000000;
    while (nonce < maxIter) {
      hash = computeBlockHash(height, prevHash, tree.root, timestamp, difficulty, nonce);
      if (hash.startsWith(target)) break;
      nonce++;
    }
    const block = {
      uid: `blk-${height}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      height,
      prevHash,
      merkleRoot: tree.root,
      timestamp,
      difficulty,
      nonce,
      hash,
      minerId,
      txs,
      originalMerkleRoot: tree.root,
      originalHash: hash,
      originalTxIds: txIds.slice(),
      originalLevels: tree.levels.map(r => r.map(n => n.hash)),
      branchTag: 'main',
      isOrphan: false,
      justMinedAt: 0
    };
    return block;
  }

  function cloneBlock(b) {
    return {
      ...b,
      txs: b.txs.map(cloneTx),
      originalTxIds: b.originalTxIds ? b.originalTxIds.slice() : [],
      originalLevels: b.originalLevels ? b.originalLevels.map(r => r.slice()) : []
    };
  }

  /* =========================================================================
   * 3. REAL UTXO SET SCANNER (NEVER STATIC BALANCES)
   * ========================================================================= */
  function computeUtxoState(chainBlocks, mempoolTxs = []) {
    const allOutputs = [];
    const spentKeys = new Set();
    const outpointMap = new Map();

    for (const blk of chainBlocks) {
      for (let ti = 0; ti < blk.txs.length; ti++) {
        const tx = blk.txs[ti];
        const txId = computeTxId(tx);
        for (const inp of tx.inputs || []) {
          spentKeys.add(`${inp.txId}:${inp.vout}`);
        }
        for (let oi = 0; oi < (tx.outputs || []).length; oi++) {
          const out = tx.outputs[oi];
          const key = `${txId}:${oi}`;
          const rec = {
            key,
            txId,
            vout: oi,
            owner: out.owner,
            amountCents: out.amountCents,
            blockHeight: blk.height,
            isCoinbase: tx.isCoinbase,
            outputType: tx.isCoinbase ? 'Coinbase' : (oi === 0 ? '转账输出' : '找零输出'),
            spent: false,
            lockedInMempool: false
          };
          allOutputs.push(rec);
          outpointMap.set(key, rec);
        }
      }
    }

    for (const key of spentKeys) {
      const rec = outpointMap.get(key);
      if (rec) rec.spent = true;
    }

    const mempoolLocked = new Set();
    for (const mtx of mempoolTxs) {
      for (const inp of mtx.inputs || []) {
        mempoolLocked.add(`${inp.txId}:${inp.vout}`);
        const rec = outpointMap.get(`${inp.txId}:${inp.vout}`);
        if (rec && !rec.spent) rec.lockedInMempool = true;
      }
    }

    const balances = {};
    const spendable = {};
    const utxoCount = {};
    const unspentByOwner = {};

    for (const a of ACTORS) {
      balances[a.id] = 0;
      spendable[a.id] = 0;
      utxoCount[a.id] = 0;
      unspentByOwner[a.id] = [];
    }

    let totalSupplyCents = 0;
    let totalUnspentCount = 0;
    for (const rec of allOutputs) {
      if (!rec.spent) {
        totalSupplyCents += rec.amountCents;
        totalUnspentCount++;
        if (balances[rec.owner] !== undefined) {
          balances[rec.owner] += rec.amountCents;
          utxoCount[rec.owner]++;
          unspentByOwner[rec.owner].push(rec);
          if (!rec.lockedInMempool) spendable[rec.owner] += rec.amountCents;
        }
      }
    }

    return {
      allOutputs,
      unspentByOwner,
      balances,
      spendable,
      utxoCount,
      mempoolLocked,
      totalSupplyCents,
      totalUnspentCount
    };
  }

  /* Create a real UTXO-backed transaction */
  function constructSignedTx(fromId, toId, amountCents, feeCents, memo, utxoState, forceInputs = null) {
    if (fromId === toId) {
      return { ok: false, error: '付款方与收款方不能相同' };
    }
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      return { ok: false, error: '转账金额必须大于 0 CF' };
    }
    if (!Number.isFinite(feeCents) || feeCents < 0) {
      return { ok: false, error: '手续费不能为负数' };
    }

    const needed = amountCents + feeCents;
    let selected = [];
    let collected = 0;

    if (forceInputs) {
      selected = forceInputs.slice();
      collected = selected.reduce((s, r) => s + r.amountCents, 0);
      if (collected < needed) {
        return { ok: false, error: `指定 UTXO 金额不足 (${fmtCF(collected)} < ${fmtCF(needed)} CF)` };
      }
    } else {
      const pool = (utxoState.unspentByOwner[fromId] || [])
        .filter(u => !u.lockedInMempool)
        .sort((a, b) => a.blockHeight - b.blockHeight || a.amountCents - b.amountCents);
      for (const u of pool) {
        selected.push(u);
        collected += u.amountCents;
        if (collected >= needed) break;
      }
      if (collected < needed) {
        const lockedCount = (utxoState.unspentByOwner[fromId] || []).filter(u => u.lockedInMempool).length;
        const suffix = lockedCount > 0 ? `（另有 ${lockedCount} 笔 UTXO 已在内存池锁定，防双花）` : '';
        return { ok: false, error: `拦截：${actorLabel(fromId)} 可用 UTXO 余额不足（可用 ${fmtCF(utxoState.spendable[fromId])} CF，需要 ${fmtCF(needed)} CF）${suffix}` };
      }
    }

    const inputs = selected.map(u => ({
      txId: u.txId,
      vout: u.vout,
      owner: u.owner,
      amountCents: u.amountCents
    }));

    const outputs = [{ owner: toId, amountCents }];
    const changeCents = collected - needed;
    if (changeCents > 0) {
      outputs.push({ owner: fromId, amountCents: changeCents });
    }

    const cleanMemo = String(memo || '').trim() || `${fromId}->${toId}`;
    const timestamp = Date.now();
    const sigDigest = makeSignatureDigest(fromId, inputs, outputs, feeCents, cleanMemo);
    const tx = {
      isCoinbase: false,
      from: fromId,
      to: toId,
      amountCents,
      feeCents,
      memo: cleanMemo,
      inputs,
      outputs,
      timestamp,
      sigDigest,
      id: ''
    };
    tx.id = computeTxId(tx);
    return { ok: true, tx, changeCents };
  }

  /* Verify full chain integrity with cascading parent hash validation */
  function validateChain(chainBlocks) {
    const results = [];
    let anyInvalid = false;
    let firstInvalidIdx = -1;
    let expectedPrev = '0'.repeat(64);

    for (let i = 0; i < chainBlocks.length; i++) {
      const b = chainBlocks[i];
      const liveTxIds = b.txs.map(t => computeTxId(t));
      const liveTree = buildMerkleTree(liveTxIds);
      const liveMerkleRoot = liveTree.root;
      const target = '0'.repeat(b.difficulty);

      const merkleMatchesHeader = (liveMerkleRoot === b.merkleRoot);
      const liveHashWithStoredHeader = computeBlockHash(b.height, b.prevHash, b.merkleRoot, b.timestamp, b.difficulty, b.nonce);
      const liveHashWithLiveMerkle = computeBlockHash(b.height, expectedPrev, liveMerkleRoot, b.timestamp, b.difficulty, b.nonce);

      const prevMatches = (i === 0) ? (b.prevHash === '0'.repeat(64)) : (b.prevHash === expectedPrev);
      const powValid = liveHashWithStoredHeader.startsWith(target) && liveHashWithLiveMerkle.startsWith(target);
      const hashMatchesStored = (liveHashWithStoredHeader === b.hash) && (liveHashWithLiveMerkle === b.hash);

      const txTamperedFlags = liveTxIds.map((id, ti) => {
        if (!b.originalTxIds || b.originalTxIds[ti] === undefined) return false;
        return id !== b.originalTxIds[ti];
      });
      const hasTxTamper = txTamperedFlags.some(Boolean) || !merkleMatchesHeader;

      let status = 'valid';
      let reason = '';
      if (!prevMatches) {
        status = 'broken';
        reason = `前驱链接断裂（期望 ${shortHash(expectedPrev)}）`;
      } else if (hasTxTamper || !hashMatchesStored || !powValid) {
        status = 'tampered';
        const parts = [];
        if (!merkleMatchesHeader) parts.push('默克尔根失配');
        if (!powValid) parts.push(`不满足 ${b.difficulty} 位前导零`);
        if (!hashMatchesStored && merkleMatchesHeader && powValid) parts.push('摘要被改写');
        reason = parts.join(' · ') || '区块数据已篡改';
      }

      if (status !== 'valid' && !anyInvalid) {
        anyInvalid = true;
        firstInvalidIdx = i;
      }

      results.push({
        uid: b.uid,
        height: b.height,
        status,
        reason,
        prevMatches,
        merkleMatchesHeader,
        powValid,
        hashMatchesStored,
        liveTxIds,
        liveTree,
        liveMerkleRoot,
        liveHash: liveHashWithLiveMerkle,
        expectedPrev,
        txTamperedFlags
      });

      expectedPrev = liveHashWithLiveMerkle;
    }

    return { results, anyInvalid, firstInvalidIdx };
  }

/* Build fresh initial chain with real PoW mining & clean UTXO ledger */
  function createInitialChain(difficulty = 2) {
    const baseTime = Date.now() - 4 * 60000;
    const chain = [];

    // Block #0: Genesis
    const cb0 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 0, 0, baseTime);
    const b0 = mineBlockSync(0, '0'.repeat(64), [cb0], difficulty, baseTime, 'Miner');
    chain.push(b0);

    // Block #1: 2 TXs (Coinbase + Miner->Alice 30.00)
    let u = computeUtxoState(chain);
    const t1 = constructSignedTx('Miner', 'Alice', 3000, 20, '初始注资给 Alice', u).tx;
    t1.timestamp = baseTime + 60000;
    t1.id = computeTxId(t1);
    const cb1 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 20, 1, baseTime + 60000);
    const b1 = mineBlockSync(1, b0.hash, [cb1, t1], difficulty, baseTime + 60000, 'Miner');
    chain.push(b1);

    // Block #2: 4 TXs (Coinbase + 3 spends from #1 UTXOs)
    u = computeUtxoState(chain);
    const t2a = constructSignedTx('Miner', 'Charlie', 1400, 20, '给 Charlie 研发经费', u).tx;
    t2a.timestamp = baseTime + 120000;
    t2a.id = computeTxId(t2a);
    u = computeUtxoState(chain, [t2a]);
    const t2b = constructSignedTx('Miner', 'Eve', 800, 20, '给 Eve 测试资金', u).tx;
    t2b.timestamp = baseTime + 121000;
    t2b.id = computeTxId(t2b);
    u = computeUtxoState(chain, [t2a, t2b]);
    const t2c = constructSignedTx('Alice', 'Bob', 500, 20, 'Alice 支付硬件订金', u).tx;
    t2c.timestamp = baseTime + 122000;
    t2c.id = computeTxId(t2c);
    const cb2 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 60, 2, baseTime + 122000);
    const b2 = mineBlockSync(2, b1.hash, [cb2, t2a, t2b, t2c], difficulty, baseTime + 122000, 'Miner');
    chain.push(b2);

    // Block #3: 3 TXs (demonstrates odd-leaf Merkle duplication immediately!)
    u = computeUtxoState(chain);
    const t3a = constructSignedTx('Alice', 'Bob', 600, 20, 'Alice 结清云算力尾款', u).tx;
    t3a.timestamp = baseTime + 180000;
    t3a.id = computeTxId(t3a);
    u = computeUtxoState(chain, [t3a]);
    const t3b = constructSignedTx('Charlie', 'Bob', 300, 20, 'Charlie 采购安全审计', u).tx;
    t3b.timestamp = baseTime + 181000;
    t3b.id = computeTxId(t3b);
    const cb3 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 40, 3, baseTime + 181000);
    const b3 = mineBlockSync(3, b2.hash, [cb3, t3a, t3b], difficulty, baseTime + 181000, 'Miner');
    chain.push(b3);

    return chain;
  }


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
    for (const key of Object.keys(CHAINFORGE_EXPORT)) {
      window[key] = CHAINFORGE_EXPORT[key];
    }
  }
})();
/* ===== CHAINFORGE_ENGINE_END ===== */
