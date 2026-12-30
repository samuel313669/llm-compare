/* ===== CIPHER_ENGINE_START ===== */
(() => {
  "use strict";
const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const QWERTY_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
      const ETAOIN_ORDER = "ETAOINSHRDLCUMWFGYPBVKJXQZ";

      // Standard English letter frequencies (%)
      const EN_FREQ_PCT = {
        A: 8.167, B: 1.492, C: 2.782, D: 4.253, E: 12.702, F: 2.228, G: 2.015,
        H: 6.094, I: 6.966, J: 0.153, K: 0.772, L: 4.025, M: 2.406, N: 6.749,
        O: 7.507, P: 1.929, Q: 0.095, R: 5.987, S: 6.327, T: 9.056, U: 2.758,
        V: 0.978, W: 2.360, X: 0.150, Y: 1.974, Z: 0.074
      };

      // Historical Wehrmacht / M3 Rotors I-V & Reflectors UKW-B/C
      const ROTORS = {
        I:   { wiring: "EKMFLGDQVZNTOWYHXUSPAIBRCJ", notch: "Q", desc: "1930 Enigma I" },
        II:  { wiring: "AJDKSIRUXBLHWTMCQGZNPYFVOE", notch: "E", desc: "1930 Enigma I" },
        III: { wiring: "BDFHJLCPRTXVZNYEIWGAKMUSQO", notch: "V", desc: "1930 Enigma I" },
        IV:  { wiring: "ESOVPZJAYQUIRHXLNFTGKDCMWB", notch: "J", desc: "1938 M3 Army" },
        V:   { wiring: "VZBRGITYUPSDNHLXAWMJQOFECK", notch: "Z", desc: "1938 M3 Army" }
      };

      const REFLECTORS = {
        B: { wiring: "YRUHQSLDPXNGOKMIEBFZCWVJAT", name: "UKW-B" },
        C: { wiring: "FVPJIAOYEDRZXWGCTKUQSBNMHL", name: "UKW-C" }
      };

      const PLUG_COLORS = [
        "#e86b58", "#67d698", "#5ea8e6", "#f5c156", "#c985e6", "#eb9350", "#55d2c8",
        "#e878a8", "#9cd663", "#8d96f0", "#d8b467", "#e05a74", "#70c9b0"
      ];

      // ============================================================

function idxOf(ch) {
        return ALPHA.indexOf(ch);
      }

      function charOf(idx) {
        return ALPHA[((idx % 26) + 26) % 26];
      }

      function buildRotorTable(type) {
        const w = ROTORS[type].wiring;
        const fwd = Array.from(w, (c) => idxOf(c));
        const inv = new Array(26);
        for (let i = 0; i < 26; i++) inv[fwd[i]] = i;
        return { fwd, inv, notch: idxOf(ROTORS[type].notch), notchChar: ROTORS[type].notch };
      }

      function buildPlugMap(pairs) {
        const map = Array.from({ length: 26 }, (_, i) => i);
        for (const [a, b] of pairs) {
          const ia = idxOf(a);
          const ib = idxOf(b);
          if (ia >= 0 && ib >= 0 && ia !== ib) {
            map[ia] = ib;
            map[ib] = ia;
          }
        }
        return map;
      }

      function rotorPassForward(sig, wiringFwd, pos, ring) {
        const shift = (pos - ring + 26) % 26;
        const entered = (sig + shift) % 26;
        const outPin = wiringFwd[entered];
        return (outPin - shift + 26) % 26;
      }

      function rotorPassBackward(sig, wiringInv, pos, ring) {
        const shift = (pos - ring + 26) % 26;
        const entered = (sig + shift) % 26;
        const outPin = wiringInv[entered];
        return (outPin - shift + 26) % 26;
      }

      function stepEnigmaState(config) {
        const tL = ROTORS[config.rotors[0]];
        const tM = ROTORS[config.rotors[1]];
        const tR = ROTORS[config.rotors[2]];

        const midAtNotch = config.pos[1] === idxOf(tM.notch);
        const rightAtNotch = config.pos[2] === idxOf(tR.notch);

        const prevPos = [...config.pos];
        // Mechanical pawl stepping (with authentic Double-Stepping)
        if (midAtNotch) {
          config.pos[0] = (config.pos[0] + 1) % 26;
        }
        if (rightAtNotch || midAtNotch) {
          config.pos[1] = (config.pos[1] + 1) % 26;
        }
        config.pos[2] = (config.pos[2] + 1) % 26;

        return {
          prevPos,
          nextPos: [...config.pos],
          doubleStepped: midAtNotch,
          rightTurnedMid: rightAtNotch,
          notches: [tL.notch, tM.notch, tR.notch]
        };
      }

      function encryptCharWithTrace(ch, config) {
        const inIdx = idxOf(ch.toUpperCase());
        if (inIdx < 0) return null;

        const stepInfo = stepEnigmaState(config);
        const plug = buildPlugMap(config.plugs);
        const rL = buildRotorTable(config.rotors[0]);
        const rM = buildRotorTable(config.rotors[1]);
        const rR = buildRotorTable(config.rotors[2]);
        const refWiring = REFLECTORS[config.reflector].wiring;

        const s0 = inIdx;
        const s1 = plug[s0];
        const s2 = rotorPassForward(s1, rR.fwd, config.pos[2], config.rings[2]);
        const s3 = rotorPassForward(s2, rM.fwd, config.pos[1], config.rings[1]);
        const s4 = rotorPassForward(s3, rL.fwd, config.pos[0], config.rings[0]);
        const s5 = idxOf(refWiring[s4]);
        const s6 = rotorPassBackward(s5, rL.inv, config.pos[0], config.rings[0]);
        const s7 = rotorPassBackward(s6, rM.inv, config.pos[1], config.rings[1]);
        const s8 = rotorPassBackward(s7, rR.inv, config.pos[2], config.rings[2]);
        const s9 = plug[s8];

        return {
          inputChar: charOf(s0),
          outputChar: charOf(s9),
          stepInfo,
          nodes: [
            charOf(s0), // 0: Keyboard Input
            charOf(s1), // 1: Plugboard Out
            charOf(s2), // 2: Right Rotor Fwd
            charOf(s3), // 3: Mid Rotor Fwd
            charOf(s4), // 4: Left Rotor Fwd
            charOf(s5), // 5: Reflector Out
            charOf(s6), // 6: Left Rotor Rev
            charOf(s7), // 7: Mid Rotor Rev
            charOf(s8), // 8: Right Rotor Rev
            charOf(s9)  // 9: Plugboard Return -> Lamp
          ]
        };
      }

      function cloneEnigmaConfig(cfg) {
        return {
          rotors: [...cfg.rotors],
          reflector: cfg.reflector,
          rings: [...cfg.rings],
          pos: [...cfg.pos],
          plugs: cfg.plugs.map(([a, b]) => [a, b])
        };
      }

      function runEnigmaBatch(text, baseCfg) {
        const cfg = cloneEnigmaConfig(baseCfg);
        let out = "";
        let lastTrace = null;
        for (const raw of text.toUpperCase()) {
          if (idxOf(raw) >= 0) {
            const tr = encryptCharWithTrace(raw, cfg);
            out += tr.outputChar;
            lastTrace = tr;
          }
        }
        return { output: out, finalCfg: cfg, lastTrace };
      }

      // ============================================================

function computeLetterStats(text) {
        const clean = text.toUpperCase().replace(/[^A-Z]/g, "");
        const n = clean.length;
        const counts = {};
        for (const ch of ALPHA) counts[ch] = 0;
        for (const ch of clean) counts[ch] += 1;

        let ic = 0;
        if (n >= 2) {
          let num = 0;
          for (const ch of ALPHA) {
            const c = counts[ch];
            num += c * (c - 1);
          }
          ic = num / (n * (n - 1));
        }

        const pct = {};
        for (const ch of ALPHA) {
          pct[ch] = n > 0 ? (counts[ch] / n) * 100 : 0;
        }

        return { clean, n, counts, pct, ic };
      }

      function computeChiSquared(counts, n, shift = 0) {
        if (n === 0) return Infinity;
        let chi = 0;
        for (let p = 0; p < 26; p++) {
          const pChar = ALPHA[p];
          const cChar = ALPHA[(p + shift + 26) % 26];
          const obs = counts[cChar];
          const exp = n * (EN_FREQ_PCT[pChar] / 100);
          if (exp > 0) {
            chi += ((obs - exp) ** 2) / exp;
          }
        }
        return chi;
      }

      function findBestCaesarShift(text) {
        const { counts, n } = computeLetterStats(text);
        if (n === 0) return { shift: 0, chi2: 0 };
        let bestShift = 0;
        let bestChi = Infinity;
        for (let sh = 0; sh < 26; sh++) {
          const chi = computeChiSquared(counts, n, sh);
          if (chi < bestChi) {
            bestChi = chi;
            bestShift = sh;
          }
        }
        return { shift: bestShift, chi2: bestChi };
      }

      function computeVigenerePeriodStats(clean) {
        const res = [];
        for (let k = 1; k <= 12; k++) {
          if (clean.length < k * 2) {
            res.push({ k, avgIC: 0, cols: [] });
            continue;
          }
          const cols = Array.from({ length: k }, () => "");
          for (let i = 0; i < clean.length; i++) {
            cols[i % k] += clean[i];
          }
          let sumIC = 0;
          const colStats = cols.map((colStr) => {
            const st = computeLetterStats(colStr);
            sumIC += st.ic;
            return st;
          });
          res.push({ k, avgIC: sumIC / k, cols: colStats, colTexts: cols });
        }
        return res;
      }

      function findKasiskiRepeats(clean) {
        const seen = new Map();
        const distances = [];
        for (let i = 0; i <= clean.length - 3; i++) {
          const tri = clean.slice(i, i + 3);
          if (seen.has(tri)) {
            for (const prev of seen.get(tri)) {
              distances.push({ gram: tri, dist: i - prev });
            }
            seen.get(tri).push(i);
          } else {
            seen.set(tri, [i]);
          }
        }
        const factorCounts = {};
        for (let k = 2; k <= 12; k++) factorCounts[k] = 0;
        for (const d of distances) {
          for (let k = 2; k <= 12; k++) {
            if (d.dist % k === 0) factorCounts[k] += 1;
          }
        }
        return { distances: distances.slice(0, 5), factorCounts };
      }

  globalThis.__CIPHER_ENGINE_EXPORT__ = {
    ALPHA,
    QWERTY_ROWS,
    ETAOIN_ORDER,
    PLUG_COLORS,
    ROTORS,
    REFLECTORS,
    idxOf,
    charOf,
    buildRotorTable,
    buildPlugMap,
    stepEnigmaState,
    encryptCharWithTrace,
    cloneEnigmaConfig,
    runEnigmaBatch,
    computeLetterStats,
    computeChiSquared,
    findBestCaesarShift,
    computeVigenerePeriodStats,
    findKasiskiRepeats,
    EN_FREQ_PCT,
  };
})();
/* ===== CIPHER_ENGINE_END ===== */
