/* CipherLab Enigma — cryptographic core (Enigma M3 + classical statistics) */
(function (root) {
  "use strict";

  /* ===== CIPHER_ENGINE_START ===== */
  const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const ROTOR_SPECS = {
    I: { id: "I", wiring: "EKMFLGDQVZNTOWYHXUSPAIBRCJ", notch: "Q", turnover: "Q" },
    II: { id: "II", wiring: "AJDKSIRUXBLHWTMCQGZNPYFVOE", notch: "E", turnover: "E" },
    III: { id: "III", wiring: "BDFHJLCPRTXVZNYEIWGAKMUSQO", notch: "V", turnover: "V" },
    IV: { id: "IV", wiring: "ESOVPZJAYQUIRHXLNFTGKDCMWB", notch: "J", turnover: "J" },
    V: { id: "V", wiring: "VZBRGITYUPSDNHLXAWMJQOFECK", notch: "Z", turnover: "Z" },
  };

  const REFLECTOR_SPECS = {
    B: { id: "B", name: "UKW-B", wiring: "YRUHQSLDPXNGOKMIEBFZCWVJAT" },
    C: { id: "C", name: "UKW-C", wiring: "FVPJIAOYEDRZXWGCTKUQSBNMHL" },
  };

  const ENGLISH_FREQ = {
    A: 0.08167, B: 0.01492, C: 0.02782, D: 0.04253, E: 0.12702, F: 0.02228,
    G: 0.02015, H: 0.06094, I: 0.06966, J: 0.00153, K: 0.00772, L: 0.04025,
    M: 0.02406, N: 0.06749, O: 0.07507, P: 0.01929, Q: 0.00095, R: 0.05987,
    S: 0.06327, T: 0.09056, U: 0.02758, V: 0.00978, W: 0.0236, X: 0.0015,
    Y: 0.01974, Z: 0.00074,
  };

  const ENGLISH_FREQ_ORDER = "ETAOINSHRDLCUMWFGYPBVKJXQZ";
  const IC_ENGLISH = 0.0667;
  const IC_RANDOM = 0.0385;

  function idxOf(ch) {
    return ALPHA.indexOf(String(ch).toUpperCase());
  }

  function charOf(i) {
    return ALPHA[((i % 26) + 26) % 26];
  }

  function mod26(n) {
    return ((n % 26) + 26) % 26;
  }

  function invertWiring(wiring) {
    const inv = new Array(26);
    for (let i = 0; i < 26; i++) inv[idxOf(wiring[i])] = ALPHA[i];
    return inv.join("");
  }

  const ROTOR_INV = {};
  Object.keys(ROTOR_SPECS).forEach((k) => {
    ROTOR_INV[k] = invertWiring(ROTOR_SPECS[k].wiring);
  });

  function normalizeLetters(text) {
    return String(text || "")
      .toUpperCase()
      .replace(/[^A-Z]/g, "");
  }

  function cloneEnigmaConfig(cfg) {
    return {
      rotors: cfg.rotors.slice(),
      reflector: cfg.reflector,
      rings: cfg.rings.slice(),
      pos: cfg.pos.slice(),
      plugs: (cfg.plugs || []).map((p) => p.slice()),
    };
  }

  function defaultEnigmaConfig() {
    return {
      rotors: ["I", "II", "III"],
      reflector: "B",
      rings: [0, 0, 0],
      pos: [0, 0, 0],
      plugs: [],
    };
  }

  function plugMapFromPairs(pairs) {
    const map = {};
    for (let i = 0; i < 26; i++) map[ALPHA[i]] = ALPHA[i];
    (pairs || []).forEach((pair) => {
      const a = String(pair[0]).toUpperCase();
      const b = String(pair[1]).toUpperCase();
      if (idxOf(a) < 0 || idxOf(b) < 0 || a === b) return;
      map[a] = b;
      map[b] = a;
    });
    return map;
  }

  function applyPlug(ch, map) {
    return map[ch] || ch;
  }

  function rotorForward(c, wiring, pos, ring) {
    const shift = mod26(pos - ring);
    const entered = mod26(c + shift);
    const wired = idxOf(wiring[entered]);
    return mod26(wired - shift);
  }

  function rotorBackward(c, invWiring, pos, ring) {
    const shift = mod26(pos - ring);
    const entered = mod26(c + shift);
    const wired = idxOf(invWiring[entered]);
    return mod26(wired - shift);
  }

  function atNotch(rotorId, posIndex) {
    return charOf(posIndex) === ROTOR_SPECS[rotorId].notch;
  }

  function stepEnigmaState(cfg) {
    const leftId = cfg.rotors[0];
    const midId = cfg.rotors[1];
    const rightId = cfg.rotors[2];
    const midAt = atNotch(midId, cfg.pos[1]);
    const rightAt = atNotch(rightId, cfg.pos[2]);
    if (midAt) {
      cfg.pos[0] = mod26(cfg.pos[0] + 1);
      cfg.pos[1] = mod26(cfg.pos[1] + 1);
    } else if (rightAt) {
      cfg.pos[1] = mod26(cfg.pos[1] + 1);
    }
    cfg.pos[2] = mod26(cfg.pos[2] + 1);
    return cfg;
  }

  function positionsLabel(cfg) {
    return cfg.pos.map((p) => charOf(p)).join("-");
  }

  function encryptCharWithTrace(letter, cfg) {
    const inputChar = String(letter).toUpperCase();
    if (idxOf(inputChar) < 0) {
      return { skipped: true, inputChar: letter, outputChar: letter, cfg };
    }
    const before = cfg.pos.slice();
    stepEnigmaState(cfg);
    const after = cfg.pos.slice();
    const plugs = plugMapFromPairs(cfg.plugs);
    const stages = [];

    function push(name, from, to, extra) {
      stages.push(Object.assign({ name, from, to }, extra || {}));
    }

    push("keyboard", inputChar, inputChar, { label: "键盘输入" });

    const plugOut = applyPlug(inputChar, plugs);
    push("plug-out", inputChar, plugOut, { label: "接线板去程" });

    let c = idxOf(plugOut);
    const rIds = cfg.rotors;
    const rings = cfg.rings;
    const pos = cfg.pos;

    const rIn = charOf(c);
    c = rotorForward(c, ROTOR_SPECS[rIds[2]].wiring, pos[2], rings[2]);
    push("rotor-r-fwd", rIn, charOf(c), { label: "右转子", rotor: rIds[2] });

    const mIn = charOf(c);
    c = rotorForward(c, ROTOR_SPECS[rIds[1]].wiring, pos[1], rings[1]);
    push("rotor-m-fwd", mIn, charOf(c), { label: "中转子", rotor: rIds[1] });

    const lIn = charOf(c);
    c = rotorForward(c, ROTOR_SPECS[rIds[0]].wiring, pos[0], rings[0]);
    push("rotor-l-fwd", lIn, charOf(c), { label: "左转子", rotor: rIds[0] });

    const ukwIn = charOf(c);
    c = idxOf(REFLECTOR_SPECS[cfg.reflector].wiring[c]);
    push("reflector", ukwIn, charOf(c), {
      label: "反射器折返",
      reflector: cfg.reflector,
      defect: ukwIn !== charOf(c),
    });

    const lBackIn = charOf(c);
    c = rotorBackward(c, ROTOR_INV[rIds[0]], pos[0], rings[0]);
    push("rotor-l-back", lBackIn, charOf(c), { label: "左转子返程", rotor: rIds[0] });

    const mBackIn = charOf(c);
    c = rotorBackward(c, ROTOR_INV[rIds[1]], pos[1], rings[1]);
    push("rotor-m-back", mBackIn, charOf(c), { label: "中转子返程", rotor: rIds[1] });

    const rBackIn = charOf(c);
    c = rotorBackward(c, ROTOR_INV[rIds[2]], pos[2], rings[2]);
    push("rotor-r-back", rBackIn, charOf(c), { label: "右转子返程", rotor: rIds[2] });

    const plugIn = charOf(c);
    const outputChar = applyPlug(plugIn, plugs);
    push("plug-in", plugIn, outputChar, { label: "接线板回程" });
    push("lamp", outputChar, outputChar, { label: "灯泡点亮" });

    return {
      skipped: false,
      inputChar,
      outputChar,
      selfEncrypt: inputChar === outputChar,
      positionsBefore: before.map(charOf),
      positionsAfter: after.map(charOf),
      stages,
      cfg,
    };
  }

  function runEnigmaBatch(text, cfg) {
    const state = cloneEnigmaConfig(cfg);
    const input = String(text || "");
    let output = "";
    const traces = [];
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      const up = ch.toUpperCase();
      if (idxOf(up) < 0) {
        output += ch;
        continue;
      }
      const tr = encryptCharWithTrace(up, state);
      output += tr.outputChar;
      traces.push(tr);
    }
    return { output, traces, cfg: state };
  }

  function letterCounts(text) {
    const counts = {};
    for (let i = 0; i < 26; i++) counts[ALPHA[i]] = 0;
    const clean = normalizeLetters(text);
    for (let i = 0; i < clean.length; i++) counts[clean[i]] += 1;
    return { counts, n: clean.length, clean };
  }

  function indexOfCoincidence(text) {
    const { counts, n } = letterCounts(text);
    if (n < 2) return 0;
    let sum = 0;
    for (let i = 0; i < 26; i++) {
      const c = counts[ALPHA[i]];
      sum += c * (c - 1);
    }
    return sum / (n * (n - 1));
  }

  function computeLetterStats(text) {
    const { counts, n, clean } = letterCounts(text);
    const freq = {};
    for (let i = 0; i < 26; i++) {
      const ch = ALPHA[i];
      freq[ch] = n ? counts[ch] / n : 0;
    }
    const ranked = ALPHA.split("").sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
    return {
      counts,
      freq,
      n,
      clean,
      ic: indexOfCoincidence(clean),
      ranked,
    };
  }

  function chiSquaredAgainstEnglish(text) {
    const { counts, n } = letterCounts(text);
    if (!n) return Infinity;
    let chi = 0;
    for (let i = 0; i < 26; i++) {
      const ch = ALPHA[i];
      const expected = ENGLISH_FREQ[ch] * n;
      const diff = counts[ch] - expected;
      chi += (diff * diff) / (expected || 1e-9);
    }
    return chi;
  }

  function caesarShiftChar(ch, shift) {
    const i = idxOf(ch);
    if (i < 0) return ch;
    return charOf(i + shift);
  }

  function caesarTransform(text, shift, decrypt) {
    const s = decrypt ? -shift : shift;
    return String(text || "")
      .split("")
      .map((ch) => {
        const up = ch.toUpperCase();
        if (idxOf(up) < 0) return ch;
        const out = caesarShiftChar(up, s);
        return ch === up ? out : out.toLowerCase();
      })
      .join("");
  }

  function findBestCaesarShift(text) {
    const clean = normalizeLetters(text);
    let best = { shift: 0, chi: Infinity, plain: clean };
    const trials = [];
    for (let shift = 0; shift < 26; shift++) {
      const plain = caesarTransform(clean, shift, true);
      const chi = chiSquaredAgainstEnglish(plain);
      trials.push({ shift, chi, plain });
      if (chi < best.chi) best = { shift, chi, plain };
    }
    return { shift: best.shift, chi: best.chi, plain: best.plain, trials };
  }

  function vigenereTransform(text, key, decrypt) {
    const k = normalizeLetters(key);
    if (!k) return String(text || "");
    let ki = 0;
    return String(text || "")
      .split("")
      .map((ch) => {
        const up = ch.toUpperCase();
        if (idxOf(up) < 0) return ch;
        const shift = idxOf(k[ki % k.length]);
        ki += 1;
        const out = caesarShiftChar(up, decrypt ? -shift : shift);
        return ch === up ? out : out.toLowerCase();
      })
      .join("");
  }

  function computeVigenerePeriodStats(text, maxK) {
    const clean = normalizeLetters(text);
    const limit = Math.max(1, Math.min(maxK || 12, 12));
    const rows = [];
    for (let k = 1; k <= limit; k++) {
      const columns = [];
      let icSum = 0;
      for (let c = 0; c < k; c++) {
        let slice = "";
        for (let i = c; i < clean.length; i += k) slice += clean[i];
        const ic = indexOfCoincidence(slice);
        const stats = computeLetterStats(slice);
        columns.push({ index: c, text: slice, ic, stats });
        icSum += ic;
      }
      rows.push({ k, avgIC: k ? icSum / k : 0, columns });
    }
    return rows;
  }

  function kasiskiExamination(text, minLen, maxLen) {
    const clean = normalizeLetters(text);
    const lo = minLen || 3;
    const hi = maxLen || 5;
    const repeats = [];
    const seen = {};
    for (let len = hi; len >= lo; len--) {
      for (let i = 0; i + len <= clean.length; i++) {
        const gram = clean.slice(i, i + len);
        if (!seen[gram]) seen[gram] = [];
        seen[gram].push(i);
      }
    }
    Object.keys(seen).forEach((gram) => {
      const pos = seen[gram];
      if (pos.length < 2) return;
      const distances = [];
      for (let i = 1; i < pos.length; i++) distances.push(pos[i] - pos[0]);
      repeats.push({ gram, positions: pos, distances, count: pos.length });
    });
    repeats.sort((a, b) => b.gram.length - a.gram.length || b.count - a.count);

    function gcd(a, b) {
      a = Math.abs(a);
      b = Math.abs(b);
      while (b) {
        const t = a % b;
        a = b;
        b = t;
      }
      return a;
    }

    const factorVotes = {};
    for (let f = 2; f <= 20; f++) factorVotes[f] = 0;
    const allDistances = [];
    repeats.slice(0, 40).forEach((r) => {
      r.distances.forEach((d) => {
        allDistances.push(d);
        for (let f = 2; f <= 20; f++) {
          if (d % f === 0) factorVotes[f] += 1;
        }
      });
    });
    let overallGcd = 0;
    allDistances.forEach((d) => {
      overallGcd = overallGcd ? gcd(overallGcd, d) : d;
    });
    const rankedFactors = Object.keys(factorVotes)
      .map((f) => ({ factor: Number(f), votes: factorVotes[f] }))
      .sort((a, b) => b.votes - a.votes || a.factor - b.factor);
    return { repeats: repeats.slice(0, 24), rankedFactors, overallGcd, allDistances };
  }

  function applySubstitution(text, mapping) {
    return String(text || "")
      .split("")
      .map((ch) => {
        const up = ch.toUpperCase();
        if (idxOf(up) < 0) return ch;
        const mapped = mapping[up];
        if (!mapped) return ch;
        return ch === up ? mapped : mapped.toLowerCase();
      })
      .join("");
  }

  function identityMapping() {
    const m = {};
    for (let i = 0; i < 26; i++) m[ALPHA[i]] = "";
    return m;
  }

  function suggestMappingByFrequency(text) {
    const stats = computeLetterStats(text);
    const mapping = identityMapping();
    for (let i = 0; i < 26; i++) {
      mapping[stats.ranked[i]] = ENGLISH_FREQ_ORDER[i];
    }
    return mapping;
  }

  function mappingFromCaesarShift(shift) {
    const mapping = identityMapping();
    for (let i = 0; i < 26; i++) {
      mapping[ALPHA[i]] = charOf(i - shift);
    }
    return mapping;
  }

  function invertMapping(mapping) {
    const inv = identityMapping();
    Object.keys(mapping).forEach((ciph) => {
      const plain = mapping[ciph];
      if (plain) inv[plain] = ciph;
    });
    return inv;
  }

  function scorePlaintextEnglish(text) {
    return chiSquaredAgainstEnglish(text);
  }

  const ENGINE = {
    ALPHA,
    ROTOR_SPECS,
    REFLECTOR_SPECS,
    ROTOR_INV,
    ENGLISH_FREQ,
    ENGLISH_FREQ_ORDER,
    IC_ENGLISH,
    IC_RANDOM,
    idxOf,
    charOf,
    mod26,
    invertWiring,
    normalizeLetters,
    cloneEnigmaConfig,
    defaultEnigmaConfig,
    plugMapFromPairs,
    applyPlug,
    rotorForward,
    rotorBackward,
    stepEnigmaState,
    positionsLabel,
    encryptCharWithTrace,
    runEnigmaBatch,
    letterCounts,
    indexOfCoincidence,
    computeLetterStats,
    chiSquaredAgainstEnglish,
    caesarShiftChar,
    caesarTransform,
    findBestCaesarShift,
    vigenereTransform,
    computeVigenerePeriodStats,
    kasiskiExamination,
    applySubstitution,
    identityMapping,
    suggestMappingByFrequency,
    mappingFromCaesarShift,
    invertMapping,
    scorePlaintextEnglish,
  };

  root.__CIPHER_ENGINE_EXPORT__ = ENGINE;
  if (typeof module !== "undefined" && module.exports) module.exports = ENGINE;
  /* ===== CIPHER_ENGINE_END ===== */
})(typeof globalThis !== "undefined" ? globalThis : this);
