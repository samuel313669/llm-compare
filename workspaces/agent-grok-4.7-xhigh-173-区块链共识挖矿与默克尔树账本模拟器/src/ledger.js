import { sha256 } from './sha256.js';

export const BLOCK_REWARD_CENTS = 5000;

export const ACTORS = [
  { id: 'Miner', label: '创世矿工', short: '矿工', isEvil: false, privSeed: 'cf-key-miner-0x91a' },
  { id: 'Alice', label: 'Alice', short: 'Alice', isEvil: false, privSeed: 'cf-key-alice-0x4e7' },
  { id: 'Bob', label: 'Bob', short: 'Bob', isEvil: false, privSeed: 'cf-key-bob-0x7b2' },
  { id: 'Charlie', label: 'Charlie', short: 'Charlie', isEvil: false, privSeed: 'cf-key-charlie-0x2c8' },
  { id: 'Eve', label: 'Eve (攻击)', short: 'Eve', isEvil: true, privSeed: 'cf-key-eve-0x666' },
];

export function actorById(id) {
  return ACTORS.find((a) => a.id === id) || ACTORS[0];
}

export function actorLabel(id) {
  if (id === 'COINBASE') return 'COINBASE';
  const a = ACTORS.find((x) => x.id === id);
  return a ? a.label : id;
}

export function toCents(cf) {
  const n = Number(cf);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fmtCF(cents) {
  const safe = Number.isFinite(cents) ? cents : 0;
  return (safe / 100).toFixed(2);
}

export function makeSignatureDigest(owner, inputs, outputs, feeCents, memo) {
  const actor = actorById(owner);
  const inStr = inputs.map((i) => `${i.txId}:${i.vout}`).join(',');
  const outStr = outputs.map((o) => `${o.owner}:${o.amountCents}`).join(',');
  return sha256(`CF-SIG-V1|${actor.privSeed}|${inStr}|${outStr}|${feeCents}|${memo}`);
}

export function computeTxId(tx) {
  const inCanon = (tx.inputs || []).map((i) => `${i.txId}:${i.vout}:${i.owner}:${i.amountCents}`).join(';');
  const outCanon = (tx.outputs || []).map((o) => `${o.owner}:${o.amountCents}`).join(';');
  const payload = `TXV1|${tx.isCoinbase ? 1 : 0}|${tx.from}|${inCanon}|${outCanon}|${tx.feeCents}|${tx.memo}|${tx.timestamp}`;
  return sha256(payload);
}

export function cloneTx(tx) {
  return {
    ...tx,
    inputs: (tx.inputs || []).map((i) => ({ ...i })),
    outputs: (tx.outputs || []).map((o) => ({ ...o })),
  };
}

export function buildCoinbaseTx(minerId, rewardCents, feeCents, height, timestamp) {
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
    id: '',
  };
  tx.id = computeTxId(tx);
  return tx;
}

/**
 * Scan every confirmed output, mark spends, then overlay mempool locks.
 * Balances are always derived from unspent outputs — never a static account map.
 */
export function computeUtxoState(chainBlocks, mempoolTxs = []) {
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
          isCoinbase: !!tx.isCoinbase,
          outputType: tx.isCoinbase ? 'Coinbase' : oi === 0 ? '转账输出' : '找零输出',
          spent: false,
          lockedInMempool: false,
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
      const key = `${inp.txId}:${inp.vout}`;
      mempoolLocked.add(key);
      const rec = outpointMap.get(key);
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
    totalUnspentCount,
  };
}

export function detectMempoolDoubleSpend(tx, mempoolTxs) {
  const locked = new Set();
  for (const mtx of mempoolTxs) {
    for (const inp of mtx.inputs || []) locked.add(`${inp.txId}:${inp.vout}`);
  }
  for (const inp of tx.inputs || []) {
    const key = `${inp.txId}:${inp.vout}`;
    if (locked.has(key)) return key;
  }
  return null;
}

export function constructSignedTx(fromId, toId, amountCents, feeCents, memo, utxoState, forceInputs = null) {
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
    for (const u of selected) {
      const key = `${u.txId}:${u.vout}`;
      if (utxoState.mempoolLocked && utxoState.mempoolLocked.has(key)) {
        return { ok: false, error: `拦截：同池双花，UTXO ${key.slice(0, 10)}…:${u.vout} 已被内存池锁定` };
      }
    }
  } else {
    const pool = (utxoState.unspentByOwner[fromId] || [])
      .filter((u) => !u.lockedInMempool)
      .sort((a, b) => a.blockHeight - b.blockHeight || a.amountCents - b.amountCents);
    for (const u of pool) {
      selected.push(u);
      collected += u.amountCents;
      if (collected >= needed) break;
    }
    if (collected < needed) {
      const lockedCount = (utxoState.unspentByOwner[fromId] || []).filter((u) => u.lockedInMempool).length;
      const suffix = lockedCount > 0 ? `（另有 ${lockedCount} 笔 UTXO 已在内存池锁定，防双花）` : '';
      return {
        ok: false,
        error: `拦截：${actorLabel(fromId)} 可用 UTXO 余额不足（可用 ${fmtCF(utxoState.spendable[fromId] || 0)} CF，需要 ${fmtCF(needed)} CF）${suffix}`,
      };
    }
  }

  const inputs = selected.map((u) => ({
    txId: u.txId,
    vout: u.vout,
    owner: u.owner,
    amountCents: u.amountCents,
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
    id: '',
  };
  tx.id = computeTxId(tx);
  return { ok: true, tx, changeCents };
}

export function refreshTxIdentity(tx) {
  tx.sigDigest = tx.isCoinbase
    ? tx.sigDigest
    : makeSignatureDigest(tx.from, tx.inputs, tx.outputs, tx.feeCents, tx.memo);
  tx.id = computeTxId(tx);
  return tx;
}
