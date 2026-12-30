'use strict';
/* ===== CRYPTO_ENGINE_START ===== */
/* =====================================================================
     CORE CRYPTO ENGINE (100% pure native JS, ZERO external dependencies)
     1. BigInt Fast Modular Exponentiation (square-and-multiply)
     2. FIPS 180-4 SHA-256
     3. RFC 2104 HMAC-SHA256 & RFC 5869 HKDF-Expand-Label
     ===================================================================== */
  const UTF8 = new TextEncoder();

  function bytesToHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function hexToBytes(hex) {
    const clean = hex.length % 2 ? '0' + hex : hex;
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function concatBytes(...arrays) {
    let total = 0;
    for (const a of arrays) total += a.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) {
      out.set(a, offset);
      offset += a.length;
    }
    return out;
  }

  // Exact FIPS 180-4 Round Constants K[0..63]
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

  const SHA256_H0 = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function sha256Bytes(inputBytes, traceOut = null) {
    const bitLen = BigInt(inputBytes.length) * 8n;
    const padZeroCount = (55 - (inputBytes.length % 64) + 64) % 64;
    const padded = new Uint8Array(inputBytes.length + 1 + padZeroCount + 8);
    padded.set(inputBytes, 0);
    padded[inputBytes.length] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 8, Number((bitLen >> 32n) & 0xffffffffn), false);
    dv.setUint32(padded.length - 4, Number(bitLen & 0xffffffffn), false);

    let h0 = SHA256_H0[0], h1 = SHA256_H0[1], h2 = SHA256_H0[2], h3 = SHA256_H0[3];
    let h4 = SHA256_H0[4], h5 = SHA256_H0[5], h6 = SHA256_H0[6], h7 = SHA256_H0[7];
    const w = new Uint32Array(64);
    const numBlocks = padded.length / 64;

    for (let offset = 0; offset < padded.length; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = dv.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g; g = f; f = e;
        e = (d + temp1) >>> 0;
        d = c; c = b; b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;

      if (traceOut && offset === 0) {
        traceOut.blocks = numBlocks;
        traceOut.paddedLen = padded.length;
        traceOut.paddedHex = bytesToHex(padded.slice(0, 64));
        traceOut.wHead = Array.from(w.slice(0, 20), v => '0x' + v.toString(16).padStart(8, '0'));
        traceOut.finalH = [h0, h1, h2, h3, h4, h5, h6, h7].map(v => v.toString(16).padStart(8, '0'));
      }
    }

    const digest = new Uint8Array(32);
    const outView = new DataView(digest.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
    return digest;
  }

  function sha256Hex(str) {
    return bytesToHex(sha256Bytes(UTF8.encode(str)));
  }

  function hmacSha256(keyBytes, msgBytes) {
    const blockSize = 64;
    let k = keyBytes;
    if (k.length > blockSize) k = sha256Bytes(k);
    const kPad = new Uint8Array(blockSize);
    kPad.set(k, 0);
    const ipad = new Uint8Array(blockSize);
    const opad = new Uint8Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
      ipad[i] = kPad[i] ^ 0x36;
      opad[i] = kPad[i] ^ 0x5c;
    }
    const inner = sha256Bytes(concatBytes(ipad, msgBytes));
    return sha256Bytes(concatBytes(opad, inner));
  }

  function hkdfExtract(saltBytes, ikmBytes) {
    const salt = saltBytes && saltBytes.length ? saltBytes : new Uint8Array(32);
    return hmacSha256(salt, ikmBytes);
  }

  function hkdfExpandLabel(secretBytes, label, contextBytes, length) {
    const fullLabel = UTF8.encode('tls13 ' + label);
    const info = new Uint8Array(2 + 1 + fullLabel.length + 1 + contextBytes.length);
    info[0] = (length >> 8) & 0xff;
    info[1] = length & 0xff;
    info[2] = fullLabel.length;
    info.set(fullLabel, 3);
    info[3 + fullLabel.length] = contextBytes.length;
    info.set(contextBytes, 4 + fullLabel.length);
    const out = new Uint8Array(length);
    let prev = new Uint8Array(0);
    let pos = 0;
    let counter = 1;
    while (pos < length) {
      prev = hmacSha256(secretBytes, concatBytes(prev, info, new Uint8Array([counter++])));
      const take = Math.min(prev.length, length - pos);
      out.set(prev.slice(0, take), pos);
      pos += take;
    }
    return out;
  }

  function modPow(base, exp, mod, trace = null) {
    if (mod === 1n) return 0n;
    let result = 1n;
    let b = ((base % mod) + mod) % mod;
    let e = exp < 0n ? 0n : exp;
    let step = 0;
    while (e > 0n) {
      const bit = e & 1n;
      const before = result;
      if (bit === 1n) {
        result = (result * b) % mod;
      }
      if (trace && step < 80) {
        trace.push({ step, bit: Number(bit), base: b.toString(), before: before.toString(), after: result.toString() });
      }
      e >>= 1n;
      if (e > 0n) {
        b = (b * b) % mod;
      }
      step++;
    }
    return result;
  }

  function shortHex(hex, left = 6, right = 4) {
    if (!hex || hex.length <= left + right + 1) return hex || '';
    return hex.slice(0, left) + '…' + hex.slice(-right);
  }

  function formatBigIntShort(val, maxLen = 18) {
    const s = val.toString();
    if (s.length <= maxLen) return s;
    return s.slice(0, 8) + '…' + s.slice(-6) + ' (' + s.length + '位)';
  }

  function formatBigIntSvg(val, maxLen = 7) {
    const s = val.toString();
    if (s.length <= maxLen) return s;
    return s.slice(0, 3) + '…' + s.slice(-3);
  }


function buildMerkleTree(payloads) {
  const leaves = payloads.map((p, idx) => ({
    id: `T${idx}`,
    hash: sha256Hex('tx:' + p),
    payload: p,
    level: 0,
    idx,
  }));
  const levels = [leaves];
  let cur = leaves;
  while (cur.length > 1) {
    const next = [];
    for (let i = 0; i < cur.length; i += 2) {
      const left = cur[i];
      const right = cur[i + 1] || left;
      next.push({
        id: `L${levels.length}_${i >> 1}`,
        hash: sha256Hex(left.hash + right.hash),
        left,
        right,
        level: levels.length,
      });
    }
    levels.push(next);
    cur = next;
  }
  return { root: cur[0].hash, levels, leaves };
}

function merkleProof(levels, leafIdx) {
  const proof = [];
  let idx = leafIdx;
  for (let level = 0; level < levels.length - 1; level++) {
    const layer = levels[level];
    const sibIdx = idx ^ 1;
    const sib = layer[sibIdx] || layer[idx];
    proof.push({ level, side: idx % 2 === 0 ? 'R' : 'L', siblingHash: sib.hash });
    idx = Math.floor(idx / 2);
  }
  return proof;
}

function verifyMerkleProof(leafHash, proof, root) {
  let rolling = leafHash;
  for (const step of proof) {
    rolling =
      step.side === 'L' ? sha256Hex(step.siblingHash + rolling) : sha256Hex(rolling + step.siblingHash);
  }
  return rolling === root;
}

const DH_PRESETS = {
  toy: { p: 23n, g: 5n, label: 'p=23, g=5' },
};


globalThis.__CRYPTO_ENGINE_EXPORT__ = {
  sha256Hex,
  sha256Bytes,
  bytesToHex,
  hmacSha256,
  hkdfExtract,
  hkdfExpandLabel,
  modPow,
  buildMerkleTree,
  merkleProof,
  verifyMerkleProof,
  DH_PRESETS,
};
/* ===== CRYPTO_ENGINE_END ===== */

if (typeof window !== 'undefined') {
  window.__CRYPTOLAB__ = {
    sha256Hex,
    hmacSha256Hex: (k, m) => bytesToHex(hmacSha256(UTF8.encode(k), UTF8.encode(m))),
    modPow: (b, e, m) => modPow(BigInt(b), BigInt(e), BigInt(m)).toString(),
    buildMerkleTree,
    verifyMerkleProof,
  };
}
