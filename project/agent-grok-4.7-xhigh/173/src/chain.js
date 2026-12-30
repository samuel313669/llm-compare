import { sha256, countLeadingZeros, meetsDifficulty, shortHash } from './sha256.js';
import { buildMerkleTree } from './merkle.js';
import {
  BLOCK_REWARD_CENTS,
  buildCoinbaseTx,
  cloneTx,
  computeTxId,
  computeUtxoState,
  constructSignedTx,
} from './ledger.js';

export const GENESIS_PREV = '0'.repeat(64);
export const CHAIN_EPOCH_MS = 1704067200000;

export function computeBlockHash(height, prevHash, merkleRoot, timestamp, difficulty, nonce) {
  return sha256(`${height}|${prevHash}|${merkleRoot}|${timestamp}|${difficulty}|${nonce}`);
}

export function cloneBlock(b) {
  return {
    ...b,
    txs: b.txs.map(cloneTx),
    originalTxIds: b.originalTxIds ? b.originalTxIds.slice() : [],
    originalLevels: b.originalLevels ? b.originalLevels.map((r) => r.slice()) : [],
  };
}

export function sealBlockFields(block) {
  const txIds = block.txs.map((t) => computeTxId(t));
  const tree = buildMerkleTree(txIds);
  block.merkleRoot = tree.root;
  block.hash = computeBlockHash(
    block.height,
    block.prevHash,
    block.merkleRoot,
    block.timestamp,
    block.difficulty,
    block.nonce,
  );
  block.originalMerkleRoot = tree.root;
  block.originalHash = block.hash;
  block.originalTxIds = txIds.slice();
  block.originalLevels = tree.levels.map((r) => r.map((n) => n.hash));
  return { block, tree, txIds };
}

export function mineBlockSync(height, prevHash, txs, difficulty, timestamp, minerId = 'Miner') {
  const txIds = txs.map((t) => t.id || computeTxId(t));
  const tree = buildMerkleTree(txIds);
  const targetZeros = Math.max(1, Math.min(5, difficulty | 0));
  let nonce = 0;
  let hash = '';
  const maxIter = 20_000_000;
  while (nonce < maxIter) {
    hash = computeBlockHash(height, prevHash, tree.root, timestamp, targetZeros, nonce);
    if (meetsDifficulty(hash, targetZeros)) break;
    nonce++;
  }
  return {
    uid: `blk-${height}-${timestamp.toString(36)}-${nonce.toString(36)}`,
    height,
    prevHash,
    merkleRoot: tree.root,
    timestamp,
    difficulty: targetZeros,
    nonce,
    hash,
    minerId,
    txs,
    originalMerkleRoot: tree.root,
    originalHash: hash,
    originalTxIds: txIds.slice(),
    originalLevels: tree.levels.map((r) => r.map((n) => n.hash)),
    branchTag: 'main',
    isOrphan: false,
    justMinedAt: 0,
  };
}

export function validateChain(chainBlocks) {
  const results = [];
  let anyInvalid = false;
  let firstInvalidIdx = -1;
  let expectedPrev = GENESIS_PREV;

  for (let i = 0; i < chainBlocks.length; i++) {
    const b = chainBlocks[i];
    const liveTxIds = b.txs.map((t) => computeTxId(t));
    const liveTree = buildMerkleTree(liveTxIds);
    const liveMerkleRoot = liveTree.root;
    const target = '0'.repeat(b.difficulty);

    const merkleMatchesHeader = liveMerkleRoot === b.merkleRoot;
    const liveHashWithStoredHeader = computeBlockHash(
      b.height, b.prevHash, b.merkleRoot, b.timestamp, b.difficulty, b.nonce,
    );
    const liveHashWithLiveMerkle = computeBlockHash(
      b.height, expectedPrev, liveMerkleRoot, b.timestamp, b.difficulty, b.nonce,
    );

    const prevMatches = i === 0 ? b.prevHash === GENESIS_PREV : b.prevHash === expectedPrev;
    const powValid = liveHashWithStoredHeader.startsWith(target)
      && liveHashWithLiveMerkle.startsWith(target);
    const hashMatchesStored = liveHashWithStoredHeader === b.hash && liveHashWithLiveMerkle === b.hash;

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
      storedHash: b.hash,
      expectedPrev,
      txTamperedFlags,
      leadingZeros: countLeadingZeros(liveHashWithLiveMerkle),
    });

    expectedPrev = liveHashWithLiveMerkle;
  }

  return { results, anyInvalid, firstInvalidIdx };
}

export function createInitialChain(difficulty = 2) {
  const d = Math.max(1, Math.min(5, difficulty | 0));
  const baseTime = CHAIN_EPOCH_MS;
  const chain = [];

  const cb0 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 0, 0, baseTime);
  const b0 = mineBlockSync(0, GENESIS_PREV, [cb0], d, baseTime, 'Miner');
  chain.push(b0);

  let u = computeUtxoState(chain);
  const t1 = constructSignedTx('Miner', 'Alice', 3000, 20, '初始注资给 Alice', u).tx;
  t1.timestamp = baseTime + 60000;
  t1.id = computeTxId(t1);
  const cb1 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 20, 1, baseTime + 60000);
  const b1 = mineBlockSync(1, b0.hash, [cb1, t1], d, baseTime + 60000, 'Miner');
  chain.push(b1);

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
  const b2 = mineBlockSync(2, b1.hash, [cb2, t2a, t2b, t2c], d, baseTime + 122000, 'Miner');
  chain.push(b2);

  u = computeUtxoState(chain);
  const t3a = constructSignedTx('Alice', 'Bob', 600, 20, 'Alice 结清云算力尾款', u).tx;
  t3a.timestamp = baseTime + 180000;
  t3a.id = computeTxId(t3a);
  u = computeUtxoState(chain, [t3a]);
  const t3b = constructSignedTx('Charlie', 'Bob', 300, 20, 'Charlie 采购安全审计', u).tx;
  t3b.timestamp = baseTime + 181000;
  t3b.id = computeTxId(t3b);
  const cb3 = buildCoinbaseTx('Miner', BLOCK_REWARD_CENTS, 40, 3, baseTime + 181000);
  const b3 = mineBlockSync(3, b2.hash, [cb3, t3a, t3b], d, baseTime + 181000, 'Miner');
  chain.push(b3);

  return chain;
}

export function packCandidateBlock(chain, mempool, difficulty, minerId, timestamp) {
  const height = chain.length;
  const prevHash = chain.length ? chain[chain.length - 1].hash : GENESIS_PREV;
  const feeCents = mempool.reduce((s, t) => s + (t.feeCents || 0), 0);
  const cb = buildCoinbaseTx(minerId, BLOCK_REWARD_CENTS, feeCents, height, timestamp);
  const txs = [cb, ...mempool.map(cloneTx)];
  const txIds = txs.map((t) => computeTxId(t));
  const tree = buildMerkleTree(txIds);
  return {
    height,
    prevHash,
    txs,
    feeCents,
    merkleRoot: tree.root,
    timestamp,
    difficulty,
    minerId,
    tree,
    txIds,
  };
}
