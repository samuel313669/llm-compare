import { sha256 } from './sha256.js';

/**
 * Pairwise SHA-256 Merkle tree. Odd leftover leaf is duplicated (Bitcoin-style).
 * Parent = SHA-256(leftHex || rightHex).
 */
export function buildMerkleTree(txHashes) {
  if (!txHashes || txHashes.length === 0) {
    const zero = sha256('');
    return {
      root: zero,
      levels: [[{ hash: zero, index: 0, isDup: false, leftIdx: null, rightIdx: null }]],
      hasOddDup: false,
    };
  }

  const levels = [];
  let hasOddDup = false;
  const leaves = txHashes.map((h, i) => ({
    hash: h,
    index: i,
    isDup: false,
    leftIdx: null,
    rightIdx: null,
  }));
  levels.push(leaves);

  let current = leaves;
  while (current.length > 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const isOdd = i + 1 >= current.length;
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
        rightHash: right.hash,
      });
    }
    levels.push(next);
    current = next;
  }

  return {
    root: levels[levels.length - 1][0].hash,
    levels,
    hasOddDup,
  };
}

/** SPV audit path from leaf `leafIdx` up to the Merkle root. */
export function computeSpvProof(tree, leafIdx) {
  if (!tree || !tree.levels.length) {
    return { leafHash: '', steps: [], computedRoot: '', matches: false };
  }
  const safeIdx = Math.max(0, Math.min(leafIdx, tree.levels[0].length - 1));
  const leafHash = tree.levels[0][safeIdx].hash;
  let running = leafHash;
  let idx = safeIdx;
  const steps = [];

  for (let lvl = 0; lvl < tree.levels.length - 1; lvl++) {
    const row = tree.levels[lvl];
    const isLeft = idx % 2 === 0;
    const isOddDup = isLeft && idx + 1 >= row.length;
    const siblingIdx = isLeft ? (isOddDup ? idx : idx + 1) : idx - 1;
    const siblingHash = row[siblingIdx].hash;
    const concatDir = isLeft ? 'R' : 'L';
    const combined = isLeft ? running + siblingHash : siblingHash + running;
    const parentHash = sha256(combined);
    const parentIdx = Math.floor(idx / 2);

    steps.push({
      level: lvl,
      nodeIdx: idx,
      siblingIdx,
      isOddDup,
      direction: concatDir,
      currentHash: running,
      siblingHash,
      parentHash,
      parentIdx,
    });

    running = parentHash;
    idx = parentIdx;
  }

  return {
    leafIdx: safeIdx,
    leafHash,
    steps,
    computedRoot: running,
    matches: running === tree.root,
  };
}
