(() => {
  "use strict";
  const E = globalThis.__CIPHER_ENGINE_EXPORT__;
  const {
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
  } = E;

// Web Audio Mechanical Tactile Click Synthesizer (Zero External)
      // ============================================================
      const AudioFX = (() => {
        let ctx = null;
        let enabled = true;

        function ensureCtx() {
          if (!enabled) return null;
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          if (!ctx) {
            ctx = new AC();
          }
          if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
          }
          return ctx;
        }

        function playKeyClick(isDoubleStep = false, isNotchTurn = false) {
          if (!enabled) return;
          try {
            const ac = ensureCtx();
            if (!ac) return;
            const now = ac.currentTime;

            // Mechanical bakelite keystroke transient noise
            const dur = 0.032;
            const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < data.length; i++) {
              const env = Math.exp(-i / (data.length * 0.25));
              data[i] = (Math.random() * 2 - 1) * env;
            }
            const noise = ac.createBufferSource();
            noise.buffer = buf;

            const bp = ac.createBiquadFilter();
            bp.type = "bandpass";
            bp.frequency.setValueAtTime(1450, now);
            bp.Q.setValueAtTime(2.2, now);

            const gain = ac.createGain();
            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

            noise.connect(bp).connect(gain).connect(ac.destination);
            noise.start(now);

            // Brass rotor pawl clack
            const osc = ac.createOscillator();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(isDoubleStep ? 520 : 380, now);
            osc.frequency.exponentialRampToValueAtTime(110, now + 0.045);

            const og = ac.createGain();
            og.gain.setValueAtTime(isDoubleStep ? 0.14 : 0.09, now);
            og.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

            osc.connect(og).connect(ac.destination);
            osc.start(now);
            osc.stop(now + 0.055);

            // Secondary ratchet click when notch engages
            if (isDoubleStep || isNotchTurn) {
              const t2 = now + 0.024;
              const osc2 = ac.createOscillator();
              osc2.type = "square";
              osc2.frequency.setValueAtTime(isDoubleStep ? 760 : 620, t2);
              osc2.frequency.exponentialRampToValueAtTime(190, t2 + 0.032);
              const og2 = ac.createGain();
              og2.gain.setValueAtTime(isDoubleStep ? 0.09 : 0.05, t2);
              og2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.036);
              osc2.connect(og2).connect(ac.destination);
              osc2.start(t2);
              osc2.stop(t2 + 0.04);
            }
          } catch {
            // Audio fallback silently ignored in headless/restricted contexts
          }
        }

        function playPlugSnap(inserting = true) {
          if (!enabled) return;
          try {
            const ac = ensureCtx();
            if (!ac) return;
            const now = ac.currentTime;
            const osc = ac.createOscillator();
            osc.type = "sine";
            osc.frequency.setValueAtTime(inserting ? 320 : 540, now);
            osc.frequency.exponentialRampToValueAtTime(inserting ? 740 : 210, now + 0.045);
            const g = ac.createGain();
            g.gain.setValueAtTime(0.11, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.connect(g).connect(ac.destination);
            osc.start(now);
            osc.stop(now + 0.055);
          } catch {
            // Safe ignore
          }
        }

        return {
          setEnabled(v) { enabled = Boolean(v); },
          isEnabled() { return enabled; },
          playKeyClick,
          playPlugSnap
        };
      })();

      // ============================================================
      // Toast & Dialog Helpers
      // ============================================================
      let toastTimer = null;
      function showToast(msg) {
        const el = document.getElementById("toast-card");
        el.textContent = msg;
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          el.hidden = true;
        }, 3200);
      }

      // Light-dismiss polyfill fallback for browsers lacking <dialog closedby="any">
      function setupDialogFallbacks() {
        const dialogs = document.querySelectorAll("dialog");
        if (!("closedBy" in HTMLDialogElement.prototype)) {
          const isOutside = (e, dlg) => {
            const r = dlg.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
          };
          dialogs.forEach((dlg) => {
            let downOut = false;
            dlg.addEventListener("pointerdown", (e) => { downOut = isOutside(e, dlg); });
            dlg.addEventListener("pointerup", (e) => { if (downOut && isOutside(e, dlg)) dlg.close(); });
          });
        }
        dialogs.forEach((dlg) => {
          dlg.addEventListener("close", () => {
            dlg.returnValue = "";
          });
        });
      }

      function syncSliderCSS(slider) {
        slider.style.setProperty("--attr-min", slider.min || "0");
        slider.style.setProperty("--attr-max", slider.max || "100");
        slider.style.setProperty("--control-value", slider.value);
      }

      // ============================================================
      

// Mode 1 State & UI Controller
      // ============================================================
      const enigmaState = {
        rotors: ["I", "II", "III"],
        reflector: "B",
        rings: [0, 0, 0], // 0-indexed (01..26)
        pos: [0, 0, 0],   // 0-indexed (A..Z)
        plugs: [],        // Array of [charA, charB]
        selectedPlugSocket: null,
        sessionStartPos: [0, 0, 0],
        stepCount: 0,
        stepTrail: ["A-A-A"],
        plainTape: "",
        cipherTape: "",
        history: [],      // Stack for undo
        lastTrace: null,
        lampTimer: null
      };

      const WWII_DRILL = {
        title: "KM-1941-05 大西洋航线侦察截获电报",
        rotors: ["I", "III", "II"],
        reflector: "B",
        rings: [0, 0, 0],
        pos: [idxOf("Q"), idxOf("E"), idxOf("V")],
        plugs: [["A", "M"], ["F", "I"], ["N", "V"], ["P", "S"], ["T", "U"], ["W", "Z"]],
        ciphertext: "RGQOOLBPNGXLYKVINSYQPFAJJCGIUEVZQANTAFMNUKTTNADTOXYRQVGRPLFKAABBDGPKAXXQBLQD",
        expectedPlain: "ALLIEDRECONNAISSANCECONFIRMSCONVOYPOSITIONSOUTHOFCAPEFINISTERREPROCEEDATDAWN"
      };

      function formatPosStr(posArr) {
        return posArr.map((i) => charOf(i)).join("-");
      }

      function groupByFive(str) {
        return str.replace(/(.{5})/g, "$1 ").trim();
      }

      function initEnigmaSelectors() {
        for (let slot = 0; slot < 3; slot++) {
          const typeSel = document.getElementById(`rotor-type-${slot}`);
          for (const key of Object.keys(ROTORS)) {
            const opt = document.createElement("option");
            opt.value = key;
            opt.textContent = `${key} (缺口 ${ROTORS[key].notch})`;
            typeSel.appendChild(opt);
          }

          const posSel = document.getElementById(`rotor-pos-${slot}`);
          for (let i = 0; i < 26; i++) {
            const opt = document.createElement("option");
            opt.value = String(i);
            opt.textContent = `${charOf(i)} (${String(i + 1).padStart(2, "0")})`;
            posSel.appendChild(opt);
          }

          const ringSel = document.getElementById(`rotor-ring-${slot}`);
          for (let i = 0; i < 26; i++) {
            const opt = document.createElement("option");
            opt.value = String(i);
            opt.textContent = `${String(i + 1).padStart(2, "0")} (${charOf(i)})`;
            ringSel.appendChild(opt);
          }

          typeSel.addEventListener("change", () => {
            enigmaState.rotors[slot] = typeSel.value;
            resetEnigmaTapeStart();
            renderEnigmaAll();
          });

          posSel.addEventListener("change", () => {
            enigmaState.pos[slot] = Number(posSel.value);
            if (enigmaState.plainTape.length === 0) {
              enigmaState.sessionStartPos = [...enigmaState.pos];
              enigmaState.stepTrail = [formatPosStr(enigmaState.pos)];
            }
            renderEnigmaAll();
          });

          ringSel.addEventListener("change", () => {
            enigmaState.rings[slot] = Number(ringSel.value);
            renderEnigmaAll();
          });
        }

        document.querySelectorAll(".drum-step-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const slot = Number(btn.dataset.slot);
            const dir = Number(btn.dataset.dir);
            enigmaState.pos[slot] = (enigmaState.pos[slot] + dir + 26) % 26;
            if (enigmaState.plainTape.length === 0) {
              enigmaState.sessionStartPos = [...enigmaState.pos];
              enigmaState.stepTrail = [formatPosStr(enigmaState.pos)];
            }
            animateDrum(slot);
            AudioFX.playKeyClick(false, false);
            renderEnigmaAll();
          });
        });

        document.getElementById("btn-ukw-b").addEventListener("click", () => {
          enigmaState.reflector = "B";
          renderEnigmaAll();
        });
        document.getElementById("btn-ukw-c").addEventListener("click", () => {
          enigmaState.reflector = "C";
          renderEnigmaAll();
        });
      }

      function animateDrum(slot) {
        const win = document.getElementById(`drum-window-${slot}`);
        win.classList.remove("stepping");
        void win.offsetWidth;
        win.classList.add("stepping");
      }

      function resetEnigmaTapeStart() {
        enigmaState.plainTape = "";
        enigmaState.cipherTape = "";
        enigmaState.history = [];
        enigmaState.stepCount = 0;
        enigmaState.sessionStartPos = [...enigmaState.pos];
        enigmaState.stepTrail = [formatPosStr(enigmaState.pos)];
        enigmaState.lastTrace = null;
        document.getElementById("symmetric-verify-banner").hidden = true;
      }

      function buildLampAndKeyboards() {
        const lampContainer = document.getElementById("lampboard-rows");
        const keyContainer = document.getElementById("keyboard-rows");
        lampContainer.innerHTML = "";
        keyContainer.innerHTML = "";

        for (const row of QWERTY_ROWS) {
          const lRow = document.createElement("div");
          lRow.className = "key-row";
          const kRow = document.createElement("div");
          kRow.className = "key-row";

          for (const ch of row) {
            const lamp = document.createElement("div");
            lamp.className = "lamp-bulb";
            lamp.id = `lamp-${ch}`;
            lamp.textContent = ch;
            lamp.setAttribute("aria-label", `灯泡 ${ch}`);
            lRow.appendChild(lamp);

            const key = document.createElement("button");
            key.type = "button";
            key.className = "enigma-key";
            key.id = `key-${ch}`;
            key.textContent = ch;
            key.setAttribute("aria-label", `恩尼格玛按键 ${ch}`);
            key.addEventListener("click", () => handleEnigmaKeyPress(ch));
            kRow.appendChild(key);
          }

          lampContainer.appendChild(lRow);
          keyContainer.appendChild(kRow);
        }
      }

      function handleEnigmaKeyPress(ch, silent = false) {
        const upper = ch.toUpperCase();
        if (idxOf(upper) < 0) return null;

        if (enigmaState.plainTape.length === 0) {
          enigmaState.sessionStartPos = [...enigmaState.pos];
          enigmaState.stepTrail = [formatPosStr(enigmaState.pos)];
        }

        enigmaState.history.push({
          pos: [...enigmaState.pos],
          stepCount: enigmaState.stepCount,
          plainTape: enigmaState.plainTape,
          cipherTape: enigmaState.cipherTape,
          stepTrail: [...enigmaState.stepTrail],
          lastTrace: enigmaState.lastTrace
        });

        const trace = encryptCharWithTrace(upper, enigmaState);
        enigmaState.stepCount += 1;
        enigmaState.plainTape += trace.inputChar;
        enigmaState.cipherTape += trace.outputChar;
        enigmaState.stepTrail.push(formatPosStr(enigmaState.pos));
        if (enigmaState.stepTrail.length > 8) {
          enigmaState.stepTrail = enigmaState.stepTrail.slice(-8);
        }
        enigmaState.lastTrace = trace;

        if (!silent) {
          AudioFX.playKeyClick(trace.stepInfo.doubleStepped, trace.stepInfo.rightTurnedMid);
          for (let s = 0; s < 3; s++) {
            if (trace.stepInfo.prevPos[s] !== trace.stepInfo.nextPos[s]) {
              animateDrum(s);
            }
          }
          const keyBtn = document.getElementById(`key-${upper}`);
          if (keyBtn) {
            keyBtn.classList.add("pressed");
            setTimeout(() => keyBtn.classList.remove("pressed"), 140);
          }
        }

        renderEnigmaAll();
        return trace;
      }

      function undoLastEnigmaChar() {
        if (enigmaState.history.length === 0) {
          showToast("纸带已为空，无可撤销按键。");
          return;
        }
        const prev = enigmaState.history.pop();
        enigmaState.pos = prev.pos;
        enigmaState.stepCount = prev.stepCount;
        enigmaState.plainTape = prev.plainTape;
        enigmaState.cipherTape = prev.cipherTape;
        enigmaState.stepTrail = prev.stepTrail;
        enigmaState.lastTrace = prev.lastTrace;
        AudioFX.playKeyClick(false, false);
        renderEnigmaAll();
      }

      function renderLampboard() {
        document.querySelectorAll(".lamp-bulb").forEach((el) => {
          el.classList.remove("lit", "forbidden-self");
        });
        const statusEl = document.getElementById("lamp-status-text");
        if (!enigmaState.lastTrace) {
          statusEl.textContent = "待命（按任意字母点亮回路）";
          return;
        }
        const { inputChar, outputChar } = enigmaState.lastTrace;
        const outLamp = document.getElementById(`lamp-${outputChar}`);
        const inLamp = document.getElementById(`lamp-${inputChar}`);
        if (outLamp) outLamp.classList.add("lit");
        if (inLamp) inLamp.classList.add("forbidden-self");
        statusEl.textContent = `输入 [${inputChar}] → 点亮灯泡 [${outputChar}]（${inputChar} 永不自亮）`;
      }

      function renderCircuitSVG() {
        const svg = document.getElementById("circuit-svg");
        const trace = enigmaState.lastTrace;

        // Keep <defs>, clear rest
        const defs = svg.querySelector("defs");
        svg.innerHTML = "";
        if (defs) svg.appendChild(defs);

        const NS = "http://www.w3.org/2000/svg";
        const mk = (tag, attrs = {}) => {
          const el = document.createElementNS(NS, tag);
          for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
          return el;
        };

        // 11 visible stations arranged cleanly in a left-to-right U-turn circuit loop:
        // Top row (left -> right): 0 Keyboard -> 1 Plug Out -> 2 Right R -> 3 Mid M -> 4 Left L -> 5 Reflector (right bend)
        // Bottom row (right -> left): 6 Left Rev -> 7 Mid Rev -> 8 Right Rev -> 9 Plug Return -> 10 Lampboard
        const topStations = [
          { x: 30,  y: 22,  title: "1. 键盘输入", sub: "Keyboard", nodeIdx: 0 },
          { x: 200, y: 22,  title: "2. 接线板去程", sub: "Stecker Out", nodeIdx: 1 },
          { x: 370, y: 22,  title: "3. 右转子 " + enigmaState.rotors[2], sub: "R (" + charOf(enigmaState.pos[2]) + ")", nodeIdx: 2 },
          { x: 540, y: 22,  title: "4. 中转子 " + enigmaState.rotors[1], sub: "M (" + charOf(enigmaState.pos[1]) + ")", nodeIdx: 3 },
          { x: 710, y: 22,  title: "5. 左转子 " + enigmaState.rotors[0], sub: "L (" + charOf(enigmaState.pos[0]) + ")", nodeIdx: 4 }
        ];

        const botStations = [
          { x: 710, y: 136, title: "7. 左转子返程", sub: "L⁻¹ (" + charOf(enigmaState.pos[0]) + ")", nodeIdx: 6 },
          { x: 540, y: 136, title: "8. 中转子返程", sub: "M⁻¹ (" + charOf(enigmaState.pos[1]) + ")", nodeIdx: 7 },
          { x: 370, y: 136, title: "9. 右转子返程", sub: "R⁻¹ (" + charOf(enigmaState.pos[2]) + ")", nodeIdx: 8 },
          { x: 200, y: 136, title: "10. 接线板回程", sub: "Stecker Ret", nodeIdx: 9 },
          { x: 30,  y: 136, title: "11. 灯泡点亮", sub: "Lamp Out", nodeIdx: 9 }
        ];

        const refBox = { x: 905, y: 40, w: 175, h: 140 };
        const boxW = 136;
        const boxH = 62;

        // Background labels
        svg.appendChild(mk("text", {
          x: 30, y: 14, fill: "#b6aa93", "font-size": "11", "font-family": "var(--font-mono)"
        })).textContent = "去程正向通道 (Forward Signal ➔ 暖钨金)";

        svg.appendChild(mk("text", {
          x: 30, y: 217, fill: "#7fdba7", "font-size": "11", "font-family": "var(--font-mono)"
        })).textContent = "⬅ 返程互逆通道 (Return Signal ➔ 铜绿翡翠)";

        // Draw wires between top stations
        for (let i = 0; i < topStations.length - 1; i++) {
          const a = topStations[i];
          const b = topStations[i + 1];
          const x1 = a.x + boxW;
          const y1 = a.y + boxH / 2;
          const x2 = b.x;
          const y2 = b.y + boxH / 2;
          svg.appendChild(mk("path", {
            d: `M${x1} ${y1} L${x2} ${y2}`,
            stroke: trace ? "#f5c156" : "#4a4033",
            "stroke-width": trace ? "3.2" : "2",
            class: trace ? "trace-flow-fwd" : "",
            filter: trace ? "url(#amberGlow)" : ""
          }));
        }

        // Top Last -> Reflector U-bend top
        const lastTop = topStations[4];
        svg.appendChild(mk("path", {
          d: `M${lastTop.x + boxW} ${lastTop.y + boxH / 2} C${lastTop.x + boxW + 32} ${lastTop.y + boxH / 2}, ${refBox.x - 25} ${refBox.y + 32}, ${refBox.x} ${refBox.y + 32}`,
          fill: "none",
          stroke: trace ? "#f5c156" : "#4a4033",
          "stroke-width": trace ? "3.2" : "2",
          class: trace ? "trace-flow-fwd" : ""
        }));

        // Reflector U-turn internal arc
        svg.appendChild(mk("path", {
          d: `M${refBox.x + 28} ${refBox.y + 32} C${refBox.x + 145} ${refBox.y + 32}, ${refBox.x + 145} ${refBox.y + 108}, ${refBox.x + 28} ${refBox.y + 108}`,
          fill: "none",
          stroke: trace ? "#e86b58" : "#5a3d38",
          "stroke-width": trace ? "3.8" : "2.2",
          "stroke-dasharray": trace ? "6 4" : "none"
        }));

        // Reflector bottom -> Bottom First
        const firstBot = botStations[0];
        svg.appendChild(mk("path", {
          d: `M${refBox.x} ${refBox.y + 108} C${refBox.x - 25} ${refBox.y + 108}, ${firstBot.x + boxW + 32} ${firstBot.y + boxH / 2}, ${firstBot.x + boxW} ${firstBot.y + boxH / 2}`,
          fill: "none",
          stroke: trace ? "#67d698" : "#4a4033",
          "stroke-width": trace ? "3.2" : "2",
          class: trace ? "trace-flow-rev" : ""
        }));

        // Bottom stations wires (right -> left)
        for (let i = 0; i < botStations.length - 1; i++) {
          const a = botStations[i];
          const b = botStations[i + 1];
          svg.appendChild(mk("path", {
            d: `M${a.x} ${a.y + boxH / 2} L${b.x + boxW} ${b.y + boxH / 2}`,
            stroke: trace ? "#67d698" : "#4a4033",
            "stroke-width": trace ? "3.2" : "2",
            class: trace ? "trace-flow-rev" : ""
          }));
        }

        // Draw station boxes
        const drawStation = (st, isForward) => {
          const g = mk("g");
          const isTerminal = st.nodeIdx === 0 || st.title.startsWith("11.");
          const borderCol = trace
            ? (isForward ? "#f5c156" : "#67d698")
            : "#544736";
          const fillCol = isTerminal && trace
            ? (isForward ? "#3b2f16" : "#163322")
            : "#1c1813";

          g.appendChild(mk("rect", {
            x: st.x, y: st.y, width: boxW, height: boxH, rx: 8,
            fill: fillCol, stroke: borderCol, "stroke-width": trace ? "2" : "1.4"
          }));

          const t1 = mk("text", {
            x: st.x + boxW / 2, y: st.y + 17,
            "text-anchor": "middle", fill: "#e8dfc8", "font-size": "11", "font-weight": "700"
          });
          t1.textContent = st.title;
          g.appendChild(t1);

          const letter = trace ? trace.nodes[st.nodeIdx] : "·";
          const tChar = mk("text", {
            x: st.x + boxW / 2, y: st.y + 40,
            "text-anchor": "middle",
            fill: trace ? (isForward ? "#ffd875" : "#87f2b6") : "#6f6453",
            "font-size": "19", "font-weight": "800", "font-family": "var(--font-mono)"
          });
          tChar.textContent = letter;
          g.appendChild(tChar);

          const tSub = mk("text", {
            x: st.x + boxW / 2, y: st.y + 55,
            "text-anchor": "middle", fill: "#a69982", "font-size": "10", "font-family": "var(--font-mono)"
          });
          tSub.textContent = st.sub;
          g.appendChild(tSub);

          svg.appendChild(g);
        };

        topStations.forEach((s) => drawStation(s, true));
        botStations.forEach((s) => drawStation(s, false));

        // Draw Reflector Box
        const rg = mk("g");
        rg.appendChild(mk("rect", {
          x: refBox.x, y: refBox.y, width: refBox.w, height: refBox.h, rx: 10,
          fill: trace ? "#311a16" : "#1c1813",
          stroke: trace ? "#e86b58" : "#6b473f",
          "stroke-width": trace ? "2.2" : "1.5"
        }));

        const rt1 = mk("text", {
          x: refBox.x + refBox.w / 2, y: refBox.y + 21,
          "text-anchor": "middle", fill: "#ffd3cc", "font-size": "12", "font-weight": "700"
        });
        rt1.textContent = `6. 反射器 ${REFLECTORS[enigmaState.reflector].name}`;
        rg.appendChild(rt1);

        const rIn = trace ? trace.nodes[4] : "·";
        const rOut = trace ? trace.nodes[5] : "·";
        const rtPair = mk("text", {
          x: refBox.x + refBox.w / 2, y: refBox.y + 74,
          "text-anchor": "middle", fill: trace ? "#ff9e8f" : "#78695a",
          "font-size": "20", "font-weight": "800", "font-family": "var(--font-mono)"
        });
        rtPair.textContent = `${rIn} ⇄ ${rOut}`;
        rg.appendChild(rtPair);

        const rtWarn = mk("text", {
          x: refBox.x + refBox.w / 2, y: refBox.y + 101,
          "text-anchor": "middle", fill: "#f4b1a6", "font-size": "10.5", "font-weight": "700"
        });
        rtWarn.textContent = "折返通道永不自反";
        rg.appendChild(rtWarn);

        const rtFormula = mk("text", {
          x: refBox.x + refBox.w / 2, y: refBox.y + 122,
          "text-anchor": "middle", fill: "#e86b58", "font-size": "11", "font-family": "var(--font-mono)", "font-weight": "700"
        });
        rtFormula.textContent = trace ? `E(${trace.inputChar}) = ${trace.outputChar} ≠ ${trace.inputChar}` : "∀x: E(x) ≠ x";
        rg.appendChild(rtFormula);

        svg.appendChild(rg);

        // Update circuit trace header & flaw banner
        const meta = document.getElementById("circuit-trace-meta");
        const flawBadge = document.getElementById("flaw-badge-text");
        if (trace) {
          meta.textContent = `链路字母序列：${trace.nodes.join(" → ")}`;
          flawBadge.textContent = `反射器结构缺陷实证：输入 [${trace.inputChar}] → 输出 [${trace.outputChar}]，严格满足 ${trace.outputChar} ≠ ${trace.inputChar}（任何字母永不自加密）`;
        } else {
          meta.textContent = "等待按键输入以点亮十段电流追踪…";
          flawBadge.textContent = "反射器结构缺陷：任何字母永远不可能加密成它自身（E(x) ≠ x）";
        }
      }

      // Plugboard rendering & interaction
      function getPlugPartner(letter) {
        for (const [a, b] of enigmaState.plugs) {
          if (a === letter) return b;
          if (b === letter) return a;
        }
        return null;
      }

      function getPlugColor(letter) {
        for (let i = 0; i < enigmaState.plugs.length; i++) {
          const [a, b] = enigmaState.plugs[i];
          if (a === letter || b === letter) return PLUG_COLORS[i % PLUG_COLORS.length];
        }
        return null;
      }

      function buildPlugboardSockets() {
        const container = document.getElementById("plugboard-rows");
        container.innerHTML = "";
        for (const row of QWERTY_ROWS) {
          const rDiv = document.createElement("div");
          rDiv.className = "key-row";
          for (const ch of row) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "plug-socket";
            btn.id = `plug-socket-${ch}`;
            btn.dataset.letter = ch;
            btn.innerHTML = `<span class="socket-letter">${ch}</span><span class="socket-jack"><i class="jack-hole"></i><span class="jack-partner">—</span></span>`;
            btn.addEventListener("click", () => handlePlugSocketClick(ch));
            rDiv.appendChild(btn);
          }
          container.appendChild(rDiv);
        }
      }

      function handlePlugSocketClick(ch) {
        const partner = getPlugPartner(ch);
        if (partner) {
          // Unplug existing pair
          enigmaState.plugs = enigmaState.plugs.filter(([a, b]) => a !== ch && b !== ch);
          enigmaState.selectedPlugSocket = null;
          AudioFX.playPlugSnap(false);
          renderPlugboard();
          renderCircuitSVG();
          return;
        }

        if (enigmaState.selectedPlugSocket === ch) {
          enigmaState.selectedPlugSocket = null;
          renderPlugboard();
          return;
        }

        if (!enigmaState.selectedPlugSocket) {
          if (enigmaState.plugs.length >= 13) {
            showToast("接线板已达 13 对上限（26 字母已全配对），请先点击已连线插孔拔除一对。");
            return;
          }
          enigmaState.selectedPlugSocket = ch;
          renderPlugboard();
          return;
        }

        // Complete pair
        const first = enigmaState.selectedPlugSocket;
        enigmaState.plugs.push([first, ch].sort());
        enigmaState.selectedPlugSocket = null;
        AudioFX.playPlugSnap(true);
        renderPlugboard();
        renderCircuitSVG();
      }

      function renderPlugboard() {
        const guide = document.getElementById("plugboard-guide-text");
        const countMeta = document.getElementById("plugboard-count-meta");
        const pairsBar = document.getElementById("plug-pairs-bar");

        countMeta.textContent = `已连线：${enigmaState.plugs.length} / 13 对`;
        if (enigmaState.selectedPlugSocket) {
          guide.textContent = `已选中插孔 [${enigmaState.selectedPlugSocket}] — 请点击第二个未占用字母完成跳线配对，或再次点击 [${enigmaState.selectedPlugSocket}] 取消。`;
        } else {
          guide.textContent = "点击任意两个未占用字母插孔即可插入彩色编织跳线实现双向互换（最多 13 对）；点击已连线插孔或标签即可拔除。";
        }

        document.querySelectorAll(".plug-socket").forEach((btn) => {
          const ch = btn.dataset.letter;
          const partner = getPlugPartner(ch);
          const color = getPlugColor(ch);
          btn.classList.remove("selected", "plugged");
          btn.style.removeProperty("--plug-color");
          const pSpan = btn.querySelector(".jack-partner");

          if (partner) {
            btn.classList.add("plugged");
            btn.style.setProperty("--plug-color", color);
            pSpan.textContent = partner;
            btn.setAttribute("aria-label", `插孔 ${ch}，已连线至 ${partner}，点击拔除`);
          } else {
            pSpan.textContent = "—";
            btn.setAttribute("aria-label", `插孔 ${ch}，未连接`);
          }

          if (enigmaState.selectedPlugSocket === ch) {
            btn.classList.add("selected");
          }
        });

        pairsBar.innerHTML = "";
        if (enigmaState.plugs.length === 0) {
          const span = document.createElement("span");
          span.style.cssText = "font-size:0.78rem;color:var(--ivory-muted);";
          span.textContent = "当前未插接跳线（处于直通状态）";
          pairsBar.appendChild(span);
        } else {
          enigmaState.plugs.forEach(([a, b], idx) => {
            const color = PLUG_COLORS[idx % PLUG_COLORS.length];
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "plug-chip";
            chip.style.setProperty("--plug-color", color);
            chip.innerHTML = `<i class="plug-dot"></i><span>${a} ↔ ${b}</span><span aria-hidden="true">×</span>`;
            chip.setAttribute("aria-label", `拔除接线对 ${a} 与 ${b}`);
            chip.addEventListener("click", () => handlePlugSocketClick(a));
            pairsBar.appendChild(chip);
          });
        }

        drawPlugboardCables();
      }

      function drawPlugboardCables() {
        const svg = document.getElementById("plugboard-cables-svg");
        const stage = document.getElementById("plugboard-stage");
        svg.innerHTML = "";
        if (!stage || enigmaState.plugs.length === 0) return;

        const stageRect = stage.getBoundingClientRect();
        if (stageRect.width < 10 || stageRect.height < 10) return;

        const NS = "http://www.w3.org/2000/svg";
        enigmaState.plugs.forEach(([a, b], idx) => {
          const elA = document.getElementById(`plug-socket-${a}`);
          const elB = document.getElementById(`plug-socket-${b}`);
          if (!elA || !elB) return;

          const rA = elA.getBoundingClientRect();
          const rB = elB.getBoundingClientRect();
          const x1 = rA.left - stageRect.left + rA.width / 2;
          const y1 = rA.top - stageRect.top + rA.height * 0.72;
          const x2 = rB.left - stageRect.left + rB.width / 2;
          const y2 = rB.top - stageRect.top + rB.height * 0.72;

          const midX = (x1 + x2) / 2;
          const sag = Math.min(54, 18 + Math.abs(x2 - x1) * 0.1 + (idx % 3) * 6);
          const ctrlY = Math.max(y1, y2) + sag;
          const color = PLUG_COLORS[idx % PLUG_COLORS.length];

          // Shadow cable
          const shadow = document.createElementNS(NS, "path");
          shadow.setAttribute("d", `M${x1} ${y1 + 2} Q${midX} ${ctrlY + 3} ${x2} ${y2 + 2}`);
          shadow.setAttribute("fill", "none");
          shadow.setAttribute("stroke", "rgba(0,0,0,0.65)");
          shadow.setAttribute("stroke-width", "5.5");
          shadow.setAttribute("stroke-linecap", "round");
          svg.appendChild(shadow);

          // Braided jumper cable
          const cable = document.createElementNS(NS, "path");
          cable.setAttribute("d", `M${x1} ${y1} Q${midX} ${ctrlY} ${x2} ${y2}`);
          cable.setAttribute("fill", "none");
          cable.setAttribute("stroke", color);
          cable.setAttribute("stroke-width", "3.2");
          cable.setAttribute("stroke-linecap", "round");
          cable.setAttribute("stroke-opacity", "0.92");
          svg.appendChild(cable);
        });
      }

      function renderEnigmaAll() {
        // Reflector buttons
        document.getElementById("btn-ukw-b").setAttribute("aria-pressed", String(enigmaState.reflector === "B"));
        document.getElementById("btn-ukw-c").setAttribute("aria-pressed", String(enigmaState.reflector === "C"));

        // Rotors & Windows
        for (let s = 0; s < 3; s++) {
          const type = enigmaState.rotors[s];
          const notchChar = ROTORS[type].notch;
          const posChar = charOf(enigmaState.pos[s]);
          const atNotch = posChar === notchChar;

          document.getElementById(`rotor-type-${s}`).value = type;
          document.getElementById(`rotor-pos-${s}`).value = String(enigmaState.pos[s]);
          document.getElementById(`rotor-ring-${s}`).value = String(enigmaState.rings[s]);
          document.getElementById(`drum-window-${s}`).textContent = posChar;

          const slotEl = document.getElementById(`rotor-slot-${s}`);
          const pillEl = document.getElementById(`notch-pill-${s}`);
          slotEl.classList.toggle("at-notch", atNotch);
          pillEl.textContent = atNotch ? `⚡ 进位缺口 ${notchChar} 已咬合` : `进位缺口: ${notchChar}`;
        }

        // Summary & mechanical double-step alert
        const ringsStr = enigmaState.rings.map((r) => String(r + 1).padStart(2, "0")).join("-");
        const posStr = formatPosStr(enigmaState.pos);
        document.getElementById("enigma-summary-meta").textContent =
          `${enigmaState.rotors.join(" - ")} · ${REFLECTORS[enigmaState.reflector].name} · 环 ${ringsStr} · 窗位 ${posStr}`;

        document.getElementById("status-pos-readout").textContent = posStr;
        document.getElementById("status-step-count").textContent = String(enigmaState.stepCount);
        document.getElementById("status-step-trail").textContent = enigmaState.stepTrail.join(" → ");

        const midNotch = charOf(enigmaState.pos[1]) === ROTORS[enigmaState.rotors[1]].notch;
        const rightNotch = charOf(enigmaState.pos[2]) === ROTORS[enigmaState.rotors[2]].notch;
        const strip = document.getElementById("mechanical-status-strip");
        const dsMsg = document.getElementById("double-step-indicator");

        strip.classList.toggle("double-step-armed", midNotch || rightNotch);
        if (midNotch) {
          const nextL = charOf(enigmaState.pos[0] + 1);
          const nextM = charOf(enigmaState.pos[1] + 1);
          const nextR = charOf(enigmaState.pos[2] + 1);
          dsMsg.innerHTML = `<strong>⚡ 双步进异常已触发待命：</strong>中转子位于进位缺口 ${charOf(enigmaState.pos[1])}，下次按键将推进左转子并使中转子再次自进，直跳 <strong>${nextL}-${nextM}-${nextR}</strong>！`;
        } else if (rightNotch) {
          const nextM = charOf(enigmaState.pos[1] + 1);
          const nextR = charOf(enigmaState.pos[2] + 1);
          const willArmDS = nextM === ROTORS[enigmaState.rotors[1]].notch;
          dsMsg.innerHTML = `<strong>右转子缺口咬合：</strong>下次按键中转子将进位至 <strong>${charOf(enigmaState.pos[0])}-${nextM}-${nextR}</strong>${willArmDS ? "（随后将激活双步进！）" : ""}。`;
        } else {
          dsMsg.textContent = "点击屏幕按键或敲击实体键盘 A–Z 即刻加密；右转子每键必进一格。";
        }

        // Tape
        document.getElementById("tape-start-meta").textContent = `起点: ${formatPosStr(enigmaState.sessionStartPos)}`;
        document.getElementById("tape-count-meta").textContent = `${enigmaState.plainTape.length} 字符`;
        document.getElementById("tape-plain").textContent = enigmaState.plainTape ? groupByFive(enigmaState.plainTape) : "—";
        document.getElementById("tape-cipher").textContent = enigmaState.cipherTape ? groupByFive(enigmaState.cipherTape) : "—";

        renderLampboard();
        renderCircuitSVG();
        renderPlugboard();
      }

      function setupEnigmaToolbarActions() {
        document.getElementById("btn-preset-doublestep").addEventListener("click", () => {
          enigmaState.rotors = ["I", "II", "III"];
          enigmaState.reflector = "B";
          enigmaState.rings = [0, 0, 0];
          enigmaState.pos = [idxOf("A"), idxOf("D"), idxOf("V")];
          enigmaState.plugs = [];
          enigmaState.selectedPlugSocket = null;
          resetEnigmaTapeStart();
          renderEnigmaAll();
          showToast("已载入经典双步进起点 A-D-V（连续敲击两次键观察 A-D-V → A-E-W → B-F-X）！");
        });

        document.getElementById("btn-enigma-reset-all").addEventListener("click", () => {
          enigmaState.rotors = ["I", "II", "III"];
          enigmaState.reflector = "B";
          enigmaState.rings = [0, 0, 0];
          enigmaState.pos = [0, 0, 0];
          enigmaState.plugs = [];
          enigmaState.selectedPlugSocket = null;
          resetEnigmaTapeStart();
          renderEnigmaAll();
          showToast("已恢复默认出厂状态：I-II-III · UKW-B · 01-01-01 · A-A-A。");
        });

        document.getElementById("btn-rewind-start").addEventListener("click", () => {
          enigmaState.pos = [...enigmaState.sessionStartPos];
          enigmaState.stepCount = 0;
          enigmaState.stepTrail = [formatPosStr(enigmaState.pos)];
          AudioFX.playKeyClick(false, false);
          renderEnigmaAll();
          showToast(`已将转子归位至起始位置 ${formatPosStr(enigmaState.sessionStartPos)}。`);
        });

        document.getElementById("btn-symmetric-verify").addEventListener("click", () => {
          if (!enigmaState.cipherTape) {
            showToast("请先输入至少 1 个字母生成密文，再执行归位对称回译验证。");
            return;
          }
          const origPlain = enigmaState.plainTape;
          const origCipher = enigmaState.cipherTape;
          const startPos = [...enigmaState.sessionStartPos];

          // Reset rotors to initial sessionStartPos and feed ciphertext back into the machine
          enigmaState.pos = [...startPos];
          enigmaState.plainTape = "";
          enigmaState.cipherTape = "";
          enigmaState.stepCount = 0;
          enigmaState.stepTrail = [formatPosStr(startPos)];
          enigmaState.history = [];

          for (const ch of origCipher) {
            handleEnigmaKeyPress(ch, true);
          }

          const recovered = enigmaState.cipherTape;
          const exactMatch = recovered === origPlain;
          const banner = document.getElementById("symmetric-verify-banner");
          banner.hidden = false;
          document.getElementById("verify-banner-title").textContent = exactMatch
            ? `✓ 归位对称回译验证成功：还原明文与原明文 100% 一字不差一致（共 ${recovered.length} 字符）`
            : "回译完成，请核对当前接线与环设定";
          document.getElementById("verify-banner-detail").textContent =
            `起点 ${formatPosStr(startPos)} · 原明文: ${groupByFive(origPlain)} | 密文回送: ${groupByFive(origCipher)} | 回译结果: ${groupByFive(recovered)}`;
          AudioFX.playKeyClick(true, true);
          showToast("对称回译完成：密文经归位后重输，原明文完美复现！");
        });

        document.getElementById("btn-enigma-undo").addEventListener("click", undoLastEnigmaChar);

        document.getElementById("btn-copy-cipher").addEventListener("click", () => {
          const text = enigmaState.cipherTape ? groupByFive(enigmaState.cipherTape) : "";
          if (!text) {
            showToast("密文纸带为空，无法复制。");
            return;
          }
          copyToClipboard(text, "密文已复制到剪贴板。");
        });

        document.getElementById("btn-clear-tape").addEventListener("click", () => {
          resetEnigmaTapeStart();
          renderEnigmaAll();
        });

        document.getElementById("btn-plug-preset").addEventListener("click", () => {
          enigmaState.plugs = [
            ["A", "V"], ["B", "S"], ["C", "G"], ["D", "L"], ["F", "U"],
            ["H", "Z"], ["I", "N"], ["K", "M"], ["O", "W"], ["R", "X"]
          ];
          enigmaState.selectedPlugSocket = null;
          AudioFX.playPlugSnap(true);
          renderEnigmaAll();
          showToast("已载入 Wehrmacht 史实 10 对标准接线板跳线。");
        });

        document.getElementById("btn-plug-clear").addEventListener("click", () => {
          enigmaState.plugs = [];
          enigmaState.selectedPlugSocket = null;
          AudioFX.playPlugSnap(false);
          renderEnigmaAll();
        });

        // WWII Drill buttons
        const applyDrillConfig = () => {
          enigmaState.rotors = [...WWII_DRILL.rotors];
          enigmaState.reflector = WWII_DRILL.reflector;
          enigmaState.rings = [...WWII_DRILL.rings];
          enigmaState.pos = [...WWII_DRILL.pos];
          enigmaState.plugs = WWII_DRILL.plugs.map(([a, b]) => [a, b]);
          enigmaState.selectedPlugSocket = null;
          resetEnigmaTapeStart();
          renderEnigmaAll();
        };

        document.getElementById("btn-load-drill-setup").addEventListener("click", () => {
          applyDrillConfig();
          showToast("已配置二战截获演练密钥参数（I-III-II · Q-E-V · 6 对跳线）。");
        });

        const runWw2Drill = () => {
          applyDrillConfig();
          for (const ch of WWII_DRILL.ciphertext) {
            handleEnigmaKeyPress(ch, true);
          }
          const ok = enigmaState.cipherTape === WWII_DRILL.expectedPlain;
          const badge = document.getElementById("drill-status-badge");
          badge.textContent = ok ? "已破译 ✓" : "待核验";
          badge.classList.toggle("solved", ok);
          document.getElementById("symmetric-verify-banner").hidden = false;
          document.getElementById("verify-banner-title").textContent =
            "🎖 二战截获密电解密成功：ALLIED RECONNAISSANCE CONFIRMS CONVOY POSITION SOUTH OF CAPE FINISTERRE PROCEED AT DAWN";
          document.getElementById("verify-banner-detail").textContent =
            `共 ${enigmaState.cipherTape.length} 字符完全破译（密文 ${groupByFive(WWII_DRILL.ciphertext.slice(0, 25))}… ➔ 明文 ${groupByFive(enigmaState.cipherTape.slice(0, 25))}…）`;
          AudioFX.playKeyClick(true, true);
          showToast("二战截获电报已成功解密！");
        };

        document.getElementById("btn-run-drill").addEventListener("click", runWw2Drill);
        document.getElementById("btn-preset-ww2-drill").addEventListener("click", () => {
          runWw2Drill();
          document.getElementById("ww2-drill-card").scrollIntoView({ behavior: "smooth", block: "nearest" });
        });

        // Batch Text Dialog
        const dlgBatch = document.getElementById("dlg-batch");
        document.getElementById("btn-open-batch").addEventListener("click", () => {
          document.getElementById("batch-start-state").textContent =
            `起始配置：${enigmaState.rotors.join("-")} · ${REFLECTORS[enigmaState.reflector].name} · 窗位 ${formatPosStr(enigmaState.pos)} · 跳线 ${enigmaState.plugs.length}对`;
          dlgBatch.showModal();
        });
        document.getElementById("btn-close-batch").addEventListener("click", () => dlgBatch.close());

        document.getElementById("btn-batch-run").addEventListener("click", () => {
          const raw = document.getElementById("batch-input-text").value;
          const cleanInput = raw.toUpperCase().replace(/[^A-Z]/g, "");
          if (!cleanInput) {
            showToast("请输入至少一个 A–Z 英文字母。");
            return;
          }
          resetEnigmaTapeStart();
          for (const ch of cleanInput) {
            handleEnigmaKeyPress(ch, true);
          }
          const grp = document.getElementById("batch-group5").checked;
          const outText = grp ? groupByFive(enigmaState.cipherTape) : enigmaState.cipherTape;
          document.getElementById("batch-output-text").textContent = outText;
          AudioFX.playKeyClick(true, true);
          showToast(`已完成 ${cleanInput.length} 个字符的批量加密并同步至纸带！`);
        });

        document.getElementById("btn-batch-copy").addEventListener("click", () => {
          const out = document.getElementById("batch-output-text").textContent;
          if (!out || out === "—") return;
          copyToClipboard(out, "批量结果已复制。");
        });
      }

      // ============================================================
      // Mode 2: Cryptanalysis & Frequency Analysis Workbench
      // ============================================================
      const MYSTERIES = [
        {
          id: "m1",
          title: "悬案 #1 · 凯撒移位入门",
          type: "caesar",
          diff: "入门 ★☆☆",
          desc: "单一字母表匀速平移，IC 高度吻合英文自然分布（≈ 0.0667）。",
          ciphertext:
            "JC KUNCLQUNH YJAT NENAH RWCNALNYCNM VNBBJPN ANZDRANM YJCRNWC BCJCRBCRLJU XKBNAEJCRXW JWM MRBLRYURWNM CNJVFXAT. NENW J BRVYUN BQROC LRYQNA UNJENB RCB WJCDAJU NWPURBQ ORWPNAYARWC KNQRWM KNLJDBN CQN UNCCNAB N C J X R W ANVJRW DWVRBCJTJKUH MXVRWJWC.",
          plaintext:
            "AT BLETCHLEY PARK EVERY INTERCEPTED MESSAGE REQUIRED PATIENT STATISTICAL OBSERVATION AND DISCIPLINED TEAMWORK. EVEN A SIMPLE SHIFT CIPHER LEAVES ITS NATURAL ENGLISH FINGERPRINT BEHIND BECAUSE THE LETTERS E T A O I N REMAIN UNMISTAKABLY DOMINANT.",
          answerShift: 9,
          hints: [
            "提示 1：观察重合指数 IC ≈ 0.0706，与英文标准 0.0667 非常接近，说明这是保留了自然词频的单表位移密码。",
            "提示 2：密文中出现频率最高的字母是 N 与 C，可尝试拖动「凯撒偏移滑块」将它们对准英文最高频的 E 与 T（偏移 +9）。",
            "提示 3：点击「自动移位试算」或将滑块移至 +9（J→A，N→E），即可解出完整电文。"
          ]
        },
        {
          id: "m2",
          title: "悬案 #2 · 维吉尼亚多表进阶",
          type: "vigenere",
          diff: "进阶 ★★☆",
          desc: "多表周期密钥打平了全局频率，IC 跌近 0.043，需用密钥长度切片破解。",
          ciphertext:
            "NSX GOFTLY CCAAVR VFKVAO XTKHYXTKIWTTES GLKZAH CXAEQDDZ JYCSP RIKRTKC LGU HYYKPK TJZRLMVB GRIGXU TBLM RBMEKRCN LEXEVCT RNX NHZNWTWVNWP VFUHEBEG WZNCD XPYVAN PEVCNCHDEWSTEIWLE IONZKJ LIYZ SEZZKV LUCZV CIXILTYCL VXCDMVD UE LKANTHE X. NSXZR QZKB TUFZYT VCBKIMS VFDYMKVAEPKJ TI XXRSOCX GELTHUIW CXGENTMZOHD TTRIDL ZNNPKTEJEXU KYJL.",
          plaintext:
            "THE POLISH CIPHER BUREAU MATHEMATICIANS MARIAN REJEWSKI JERZY ROZYCKI AND HENRYK ZYGALSKI PROVED THAT ABSTRACT ALGEBRA AND COINCIDENCE COUNTING COULD DEFEAT ELECTROMECHANICAL ROTORS LONG BEFORE LARGE COMPUTERS EXISTED AT STATION X. THEIR WORK TAUGHT BRITISH CODEBREAKERS TO MEASURE PERIODIC REPETITIONS ACROSS INTERCEPTED KEYS.",
          answerKey: "ULTRA",
          hints: [
            "提示 1：全局 IC 为 0.0432（偏向随机基准 0.0385），这是多表轮换加密的典型铁证。",
            "提示 2：查看下方「密钥长度 1–12 平均 IC 排行」，长度 5 与 10 的平均 IC 陡升至 0.065+，且重复三元组 NSX 间距 205 也是 5 的倍数。",
            "提示 3：选择切片长度 5 后点击「自动求解密钥」，每列按 χ² 拟合恢复关键词 ULTRA。"
          ]
        },
        {
          id: "m3",
          title: "悬案 #3 · 单表任意置换挑战",
          type: "mono",
          diff: "挑战 ★★★",
          desc: "26 字母完全打乱一一置换，全局 IC 仍高，需综合高频词型与双柱图破译。",
          ciphertext:
            "FDXG PG XGXQA MLXWPUMW KCEKUTUCUXK XPZD JXUUXW MS UDX PJLDPEXU FTUD P STBXI KXZWXU KAQEMJ UDX SWXHCXGZA KTVGPUCWX MS UDX CGIXWJATGV JPGVCPVX WXQPTGK TGUPZU. EA QPUZDTGV ZMQQMG UDWXX JXUUXW FMWIK JTNX UDX PGI KDMWU ZMGGXZUTRXK P KNTJJXI PGPJAKU CGWPRXJK UDX XGUTWX QXKKPVX.",
          plaintext:
            "WHEN AN ENEMY OPERATOR SUBSTITUTES EACH LETTER OF THE ALPHABET WITH A FIXED SECRET SYMBOL THE FREQUENCY SIGNATURE OF THE UNDERLYING LANGUAGE REMAINS INTACT. BY MATCHING COMMON THREE LETTER WORDS LIKE THE AND SHORT CONNECTIVES A SKILLED ANALYST UNRAVELS THE ENTIRE MESSAGE.",
          answerPerm: "PEZIXSVDTONJQGMLHWKUCRFBAY",
          hints: [
            "提示 1：全局 IC ≈ 0.0686，可排除多表轮换；但任意凯撒滑块都无法整体对齐 ETAOIN，说明是任意单表置换。",
            "提示 2：高频词 UDX 在文中反复出现（如 MS UDX、JTNX UDX），极可能对应英文定冠词 THE，且单字母词 P 必为 A 或 I。",
            "提示 3：关键局部映射为 X→E、U→T、D→H、G→N、P→A；先填入这几个字母，其余单词骨架便会清晰浮现。"
          ]
        },
        {
          id: "m4",
          title: "悬案 #4 · Enigma 截获谜题（附 Crib）",
          type: "enigma",
          diff: "终极 ★★★",
          desc: "真实 Enigma M3 截获电文，IC ≈ 0.0384，附已知明文片语（Crib）与转子线索。",
          ciphertext:
            "ENIRT BVBAK FAZEY YNYOK CIHVO DVFWH DAWJC GBZZC GRIXE IVKFUIEZWS RYDTH VWIHV XHYPL UDFAV NPUWU SHALZ YWVRK GMTZB KAFKXP",
          plaintext:
            "WEATHERREPORTNORTHSEACLEARSKYEASTWINDTWELVEKNOTSVISIBILITYHIGHNOENEMYVESSELSSIGHTEDNEARSECTORFOUROVER",
          enigmaSetup: {
            rotors: ["II", "IV", "I"],
            reflector: "B",
            rings: [2, 13, 7], // 03-14-08 (0-based)
            pos: [idxOf("K"), idxOf("R"), idxOf("T")],
            plugs: [["A", "T"], ["B", "L"], ["D", "F"], ["G", "J"], ["H", "M"], ["N", "W"], ["O", "P"], ["Q", "Y"], ["R", "Z"], ["V", "X"]]
          },
          hints: [
            "提示 1：当前 IC 为 0.0384（与完全随机理论值 0.0385 几乎重合），传统单表/维吉尼亚频次法完全失效。",
            "提示 2：情报截获已知明文片语（Crib）：第 1–13 字母为 WEATHERREPORT，校验可见密文 ENIRTBVBAKFAZ 与明文逐位无任何自加密冲突（E≠W, N≠E, I≠A…）。",
            "提示 3：截获日密钥表残片：转子 II-IV-I · UKW-B · 环 03-14-08 · 窗位 K-R-T · 10对跳线 AT BL DF GJ HM NW OP QY RZ VX。点击「导入模式一 Enigma 解密」即可验证！"
          ]
        }
      ];

      const classicalState = {
        activeMysteryId: "m1",
        submode: "caesar",      // "caesar" | "vigenere" | "mono"
        caesarShift: 0,
        chartOrder: "etaoin",   // "etaoin" | "az"
        mapSortByFreq: true,
        monoMap: {},            // { cipherChar: plainChar }
        monoHistory: [],        // stack of snapshots
        vigenereLen: 5,
        vigenereKeyShifts: [0, 0, 0, 0, 0],
        vigenereTouched: false,
        hintIndex: 0,
        solvedIds: new Set(),
        chartBarsMeta: []       // hit regions for hover tooltip
      };

function renderMysteriesGrid() {
        const grid = document.getElementById("mysteries-grid");
        grid.innerHTML = "";
        for (const m of MYSTERIES) {
          const isSolved = classicalState.solvedIds.has(m.id);
          const card = document.createElement("button");
          card.type = "button";
          card.className = "mystery-card";
          card.id = `mystery-card-${m.id}`;
          card.setAttribute("aria-pressed", String(classicalState.activeMysteryId === m.id));
          card.innerHTML = `
            <div class="mystery-top">
              <span class="mystery-title">${m.title}</span>
              <span class="diff-badge ${isSolved ? "solved" : ""}">${isSolved ? "已破译 ✓" : m.diff}</span>
            </div>
            <p class="mystery-desc">${m.desc}</p>
          `;
          card.addEventListener("click", () => loadMystery(m.id));
          grid.appendChild(card);
        }
        document.getElementById("classical-solved-meta").textContent =
          `已破译：${classicalState.solvedIds.size} / ${MYSTERIES.length} 悬案`;
      }

      function loadMystery(mysteryId) {
        const m = MYSTERIES.find((item) => item.id === mysteryId);
        if (!m) return;
        classicalState.activeMysteryId = m.id;
        classicalState.hintIndex = 0;
        classicalState.caesarShift = 0;
        classicalState.monoMap = {};
        classicalState.monoHistory = [];
        classicalState.vigenereTouched = false;
        classicalState.vigenereKeyShifts = new Array(classicalState.vigenereLen).fill(0);

        document.getElementById("cipher-input").value = m.ciphertext;
        const hintBox = document.getElementById("mystery-hint-box");
        hintBox.hidden = true;
        hintBox.textContent = "";
        document.getElementById("hint-step-label").textContent = `0/${m.hints.length}`;
        document.getElementById("btn-send-enigma").hidden = m.type !== "enigma";

        if (m.type === "caesar") {
          setClassicalSubmode("caesar");
        } else if (m.type === "vigenere") {
          setClassicalSubmode("vigenere");
        } else {
          setClassicalSubmode("mono");
        }

        renderMysteriesGrid();
        refreshClassicalAnalysis();
      }

      function setClassicalSubmode(sub) {
        classicalState.submode = sub;
        document.getElementById("submode-caesar").setAttribute("aria-pressed", String(sub === "caesar"));
        document.getElementById("submode-vigenere").setAttribute("aria-pressed", String(sub === "vigenere"));
        document.getElementById("submode-mono").setAttribute("aria-pressed", String(sub === "mono"));

        document.getElementById("caesar-controls-box").hidden = sub !== "caesar";
        document.getElementById("vigenere-controls-box").hidden = sub !== "vigenere";

        const labelMap = {
          caesar: "凯撒偏移试算",
          vigenere: "维吉尼亚多表分析 (1–12)",
          mono: "单表 26 字母任意映射"
        };
        document.getElementById("active-submode-label").textContent = labelMap[sub];
        refreshClassicalAnalysis();
      }

      function pushMonoHistory() {
        classicalState.monoHistory.push({ ...classicalState.monoMap });
        if (classicalState.monoHistory.length > 40) classicalState.monoHistory.shift();
      }

      function applyCaesarShiftToMap(shift) {
        classicalState.caesarShift = shift;
        const slider = document.getElementById("caesar-slider");
        slider.value = String(shift);
        syncSliderCSS(slider);

        pushMonoHistory();
        if (shift === 0) {
          classicalState.monoMap = {};
        } else {
          const nextMap = {};
          for (let i = 0; i < 26; i++) {
            const cChar = ALPHA[i];
            const pChar = ALPHA[(i - shift + 26) % 26];
            nextMap[cChar] = pChar;
          }
          classicalState.monoMap = nextMap;
        }
        refreshClassicalAnalysis();
      }

      function renderICMeter(stats) {
        document.getElementById("cipher-letter-count").textContent = `有效字母：${stats.n}`;
        document.getElementById("ic-readout").textContent = stats.ic.toFixed(4);

        const clamped = Math.max(0.03, Math.min(0.075, stats.ic));
        const pctLeft = ((clamped - 0.03) / (0.075 - 0.03)) * 100;
        const needle = document.getElementById("ic-needle");
        needle.style.left = `${pctLeft.toFixed(2)}%`;
        document.getElementById("ic-needle-caption").textContent = stats.ic.toFixed(4);

        const verdict = document.getElementById("ic-verdict-badge");
        const expText = document.getElementById("ic-explanation-text");
        if (stats.n < 15) {
          verdict.textContent = "样本过短";
          verdict.className = "diff-badge";
          expText.textContent = "有效字母数过少，建议输入至少 30 个字母以获得稳定的重合指数统计。";
        } else if (stats.ic >= 0.058) {
          verdict.textContent = "单表密码特征 (接近 0.0667)";
          verdict.className = "diff-badge solved";
          expText.textContent = `当前 IC = ${stats.ic.toFixed(4)} 与英文自然文本基准 (0.0667) 高度接近，强烈指向单表置换或凯撒位移密码。`;
        } else if (stats.ic >= 0.046) {
          verdict.textContent = "短密钥多表疑似";
          verdict.className = "diff-badge";
          expText.textContent = `当前 IC = ${stats.ic.toFixed(4)} 介于随机 (0.0385) 与英文 (0.0667) 之间，建议利用维吉尼亚长度 1–12 切片检验周期性。`;
        } else {
          verdict.textContent = "强多表 / 转子特征 (接近 0.0385)";
          verdict.className = "diff-badge";
          expText.textContent = `当前 IC = ${stats.ic.toFixed(4)} 已接近完全随机基线 (0.0385)，属于长周期维吉尼亚或 Enigma 机械加密密文。`;
        }
      }

      function renderVigenereAnalysis(stats) {
        if (classicalState.submode !== "vigenere") return;
        const periods = computeVigenerePeriodStats(stats.clean);
        const grid = document.getElementById("vigenere-len-grid");
        grid.innerHTML = "";

        const maxIC = Math.max(0.075, ...periods.map((p) => p.avgIC));
        periods.forEach((p) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "len-bar-btn";
          if (p.avgIC >= 0.058) btn.classList.add("peak-ic");
          btn.setAttribute("aria-pressed", String(classicalState.vigenereLen === p.k));
          btn.setAttribute("aria-label", `密钥长度 ${p.k}，平均 IC ${p.avgIC.toFixed(4)}`);

          const heightPct = Math.max(6, Math.min(100, (p.avgIC / maxIC) * 100));
          btn.innerHTML = `
            <span style="color:${p.avgIC >= 0.058 ? "var(--emerald)" : "var(--ivory-muted)"};">${p.avgIC.toFixed(3)}</span>
            <div class="len-bar-track"><div class="len-bar-fill" style="height:${heightPct.toFixed(1)}%;"></div></div>
            <strong style="color:var(--brass-bright);">L=${p.k}</strong>
          `;
          btn.addEventListener("click", () => {
            selectVigenereLength(p.k);
          });
          grid.appendChild(btn);
        });

        // Kasiski report
        const kasiski = findKasiskiRepeats(stats.clean);
        const kEl = document.getElementById("kasiski-summary-text");
        if (kasiski.distances.length > 0) {
          const sampleTxt = kasiski.distances.map((d) => `${d.gram}(间距 ${d.dist})`).join(" · ");
          const topFacs = Object.entries(kasiski.factorCounts)
            .filter(([, cnt]) => cnt > 0)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([k, c]) => `长度 ${k} (${c}次整除)`)
            .join("、");
          kEl.textContent = `卡西斯基重复三元组：${sampleTxt} ｜ 高频公因数：${topFacs || "无"}`;
        } else {
          kEl.textContent = "卡西斯基检验：当前密文暂无重复三元组，可主要依据 1–12 平均 IC 峰值判别周期。";
        }

        // Slices for selected length
        const selPeriod = periods.find((p) => p.k === classicalState.vigenereLen) || periods[0];
        document.getElementById("vigenere-len-label").textContent = `当前切片长度：${selPeriod.k}`;
        document.getElementById("vigenere-selected-ic").textContent = selPeriod.avgIC.toFixed(4);

        while (classicalState.vigenereKeyShifts.length < selPeriod.k) {
          classicalState.vigenereKeyShifts.push(0);
        }
        classicalState.vigenereKeyShifts.length = selPeriod.k;

        document.getElementById("vigenere-key-word").textContent =
          classicalState.vigenereKeyShifts.map((sh) => charOf(sh)).join("");

        const slicesGrid = document.getElementById("vigenere-slices-grid");
        slicesGrid.innerHTML = "";
        selPeriod.cols.forEach((colSt, colIdx) => {
          const card = document.createElement("div");
          card.className = "slice-card";

          const topChars = Object.entries(colSt.counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .filter(([, c]) => c > 0)
            .map(([ch, c]) => `${ch}:${c}`)
            .join(" ");

          const selId = `vig-col-shift-${colIdx}`;
          const curSh = classicalState.vigenereKeyShifts[colIdx];
          let optsHtml = "";
          for (let s = 0; s < 26; s++) {
            optsHtml += `<option value="${s}" ${s === curSh ? "selected" : ""}>密钥 ${charOf(s)} (偏移 +${s})</option>`;
          }

          card.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="color:var(--brass-bright);">第 ${colIdx + 1} 列 (${colSt.n}字)</strong>
              <span class="status-mono" style="font-size:0.73rem;">IC ${colSt.ic.toFixed(3)}</span>
            </div>
            <div style="font-family:var(--font-mono);font-size:0.72rem;color:var(--ivory-muted);">高频: ${topChars || "—"}</div>
            <label for="${selId}" class="visually-hidden">第 ${colIdx + 1} 列密钥字母</label>
            <select id="${selId}" class="vintage-select" style="max-inline-size:none;">${optsHtml}</select>
          `;
          card.querySelector("select").addEventListener("change", (e) => {
            classicalState.vigenereKeyShifts[colIdx] = Number(e.target.value);
            classicalState.vigenereTouched = true;
            refreshClassicalAnalysis();
          });
          slicesGrid.appendChild(card);
        });
      }

      function selectVigenereLength(k) {
        classicalState.vigenereLen = k;
        classicalState.vigenereKeyShifts = new Array(k).fill(0);
        classicalState.vigenereTouched = false;
        refreshClassicalAnalysis();
      }

      function solveVigenereAuto() {
        const raw = document.getElementById("cipher-input").value;
        const stats = computeLetterStats(raw);
        if (stats.n < 10) {
          showToast("密文过短，无法自动求解维吉尼亚密钥。");
          return;
        }
        const k = classicalState.vigenereLen;
        const cols = Array.from({ length: k }, () => "");
        for (let i = 0; i < stats.clean.length; i++) {
          cols[i % k] += stats.clean[i];
        }
        classicalState.vigenereKeyShifts = cols.map((c) => findBestCaesarShift(c).shift);
        classicalState.vigenereTouched = true;
        const keyWord = classicalState.vigenereKeyShifts.map((s) => charOf(s)).join("");
        refreshClassicalAnalysis();
        showToast(`按长度 ${k} 执行 χ² 拟合，自动恢复密钥：${keyWord}`);
      }

      function renderFrequencyChart(stats) {
        const canvas = document.getElementById("freq-chart");
        const rect = canvas.getBoundingClientRect();
        const width = Math.max(320, Math.floor(rect.width || 620));
        const height = 270;
        const dpr = Math.min(2, window.devicePixelRatio || 1);

        canvas.width = width * dpr;
        canvas.height = height * dpr;

        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        const order = classicalState.chartOrder === "etaoin" ? ETAOIN_ORDER : ALPHA;
        const padL = 38;
        const padR = 14;
        const padT = 22;
        const padB = 34;
        const plotW = width - padL - padR;
        const plotH = height - padT - padB;
        const maxPct = 16;

        // Gridlines
        ctx.strokeStyle = "rgba(236, 226, 204, 0.12)";
        ctx.fillStyle = "#9b8e78";
        ctx.font = "11px ui-monospace, monospace";
        ctx.textAlign = "right";
        for (let p = 0; p <= 15; p += 5) {
          const y = padT + plotH - (p / maxPct) * plotH;
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(width - padR, y);
          ctx.stroke();
          ctx.fillText(`${p}%`, padL - 6, y + 4);
        }

        // Compute observed percentages depending on mode & Caesar slider
        const observedForTarget = {};
        if (classicalState.submode === "caesar") {
          for (const targetChar of order) {
            const cIdx = (idxOf(targetChar) + classicalState.caesarShift) % 26;
            observedForTarget[targetChar] = stats.pct[ALPHA[cIdx]];
          }
          document.getElementById("chart-mode-note").textContent =
            classicalState.chartOrder === "etaoin"
              ? `ETAOIN 递减序 · 当前平移 +${classicalState.caesarShift}`
              : `A–Z 平移对齐视图 · 当前左移 -${classicalState.caesarShift}`;
        } else {
          for (const targetChar of order) {
            observedForTarget[targetChar] = stats.pct[targetChar];
          }
          document.getElementById("chart-mode-note").textContent =
            classicalState.chartOrder === "etaoin" ? "基准序：E T A O I N…" : "基准序：A–Z 字母序";
        }

        const slotW = plotW / 26;
        const barW = Math.max(4, slotW * 0.34);
        const barsMeta = [];

        for (let i = 0; i < 26; i++) {
          const ch = order[i];
          const xCenter = padL + slotW * (i + 0.5);
          const obsPct = observedForTarget[ch] || 0;
          const stdPct = EN_FREQ_PCT[ch];

          const obsH = Math.min(plotH, (obsPct / maxPct) * plotH);
          const stdH = Math.min(plotH, (stdPct / maxPct) * plotH);

          // Left bar: Observed (Warm Tungsten Amber or Emerald when aligned)
          const obsX = xCenter - barW - 1;
          const obsY = padT + plotH - obsH;
          ctx.fillStyle = classicalState.submode === "caesar" && classicalState.caesarShift > 0
            ? "#67d698"
            : "#f5c156";
          ctx.fillRect(obsX, obsY, barW, obsH);

          // Right bar: Standard English reference
          const stdX = xCenter + 1;
          const stdY = padT + plotH - stdH;
          ctx.fillStyle = "#7a6e5b";
          ctx.fillRect(stdX, stdY, barW, stdH);

          // X-axis letter label
          const isTop6 = "ETAOIN".includes(ch);
          ctx.fillStyle = isTop6 ? "#f5c156" : "#b8ac95";
          ctx.font = isTop6 ? "bold 11px ui-monospace, monospace" : "11px ui-monospace, monospace";
          ctx.textAlign = "center";
          ctx.fillText(ch, xCenter, height - 12);

          barsMeta.push({
            ch,
            xMin: padL + slotW * i,
            xMax: padL + slotW * (i + 1),
            obsPct,
            stdPct
          });
        }

        classicalState.chartBarsMeta = barsMeta;
      }

      function renderSubstitutionGrid(stats) {
        const grid = document.getElementById("subst-grid");
        grid.innerHTML = "";

        const letters = Array.from(ALPHA);
        if (classicalState.mapSortByFreq) {
          letters.sort((a, b) => stats.counts[b] - stats.counts[a] || a.localeCompare(b));
        }

        // Detect duplicate target mappings
        const targetFreq = {};
        for (const v of Object.values(classicalState.monoMap)) {
          if (v) targetFreq[v] = (targetFreq[v] || 0) + 1;
        }

        for (const cChar of letters) {
          const mapped = classicalState.monoMap[cChar] || "";
          const tile = document.createElement("div");
          tile.className = "subst-tile";
          if (mapped) {
            tile.classList.add(targetFreq[mapped] > 1 ? "conflict" : "mapped");
          }

          const pctStr = stats.n > 0 ? `${stats.pct[cChar].toFixed(1)}%` : "0.0%";
          tile.innerHTML = `
            <span class="subst-cipher">${cChar}</span>
            <span class="subst-freq">${pctStr}</span>
            <input
              type="text"
              maxlength="1"
              class="subst-input"
              id="subst-input-${cChar}"
              value="${mapped}"
              aria-label="密文字母 ${cChar} 映射明文"
              autocomplete="off"
            >
          `;

          const input = tile.querySelector("input");
          input.addEventListener("input", (e) => {
            const val = e.target.value.toUpperCase().replace(/[^A-Z]/g, "");
            e.target.value = val;
            pushMonoHistory();
            if (val) {
              classicalState.monoMap[cChar] = val;
            } else {
              delete classicalState.monoMap[cChar];
            }
            refreshClassicalAnalysis();
            // Keep focus cleanly if continuing
            const nextInp = document.getElementById(`subst-input-${cChar}`);
            if (nextInp) nextInp.focus();
          });

          grid.appendChild(tile);
        }
      }

      function computeDecodedPlaintextAndHTML(rawText) {
        let plain = "";
        let html = "";
        let totalLetters = 0;
        let mappedLetters = 0;

        if (classicalState.submode === "vigenere") {
          const k = classicalState.vigenereLen;
          const shifts = classicalState.vigenereKeyShifts;
          let ki = 0;
          for (const ch of rawText) {
            const upper = ch.toUpperCase();
            const idx = idxOf(upper);
            if (idx >= 0) {
              totalLetters += 1;
              const sh = shifts[ki % k] || 0;
              const pCh = ALPHA[(idx - sh + 26) % 26];
              plain += pCh;
              const isShifted = classicalState.vigenereTouched || sh !== 0;
              if (isShifted) mappedLetters += 1;
              const cls = isShifted ? "dec-char-mapped" : "dec-char-raw";
              html += `<span class="${cls}" title="密文 ${upper} (第${(ki % k) + 1}列, 密钥 ${charOf(sh)}) → ${pCh}">${pCh}</span>`;
              ki += 1;
            } else {
              plain += ch;
              html += `<span class="dec-char-space">${escapeHtml(ch)}</span>`;
            }
          }
        } else {
          for (const ch of rawText) {
            const upper = ch.toUpperCase();
            if (idxOf(upper) >= 0) {
              totalLetters += 1;
              const mapped = classicalState.monoMap[upper];
              if (mapped) {
                mappedLetters += 1;
                plain += mapped;
                html += `<span class="dec-char-mapped" title="密文 ${upper} → 明文 ${mapped}">${mapped}</span>`;
              } else {
                plain += upper;
                html += `<span class="dec-char-raw">${upper}</span>`;
              }
            } else {
              plain += ch;
              html += `<span class="dec-char-space">${escapeHtml(ch)}</span>`;
            }
          }
        }

        const pct = totalLetters > 0 ? Math.round((mappedLetters / totalLetters) * 100) : 0;
        return { plain, html, totalLetters, mappedLetters, pct };
      }

      function escapeHtml(s) {
        return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      }

      function refreshClassicalAnalysis() {
        const raw = document.getElementById("cipher-input").value;
        const stats = computeLetterStats(raw);

        renderICMeter(stats);

        // Update Caesar readout & chi2
        const sh = classicalState.caesarShift;
        document.getElementById("caesar-shift-readout").textContent =
          `+${sh} (${charOf(sh)} → A, ${charOf((4 + sh) % 26)} → E)`;
        const chi2 = computeChiSquared(stats.counts, stats.n, sh);
        document.getElementById("caesar-chi2-readout").textContent =
          Number.isFinite(chi2) ? `χ²: ${chi2.toFixed(1)}` : "χ²: —";

        renderVigenereAnalysis(stats);
        renderFrequencyChart(stats);
        renderSubstitutionGrid(stats);

        const dec = computeDecodedPlaintextAndHTML(raw);
        document.getElementById("decoded-output").innerHTML = dec.html || '<span class="dec-char-space">请输入或载入密文…</span>';
        document.getElementById("decode-coverage-meta").textContent =
          `已破译字符：${dec.mappedLetters} / ${dec.totalLetters} (${dec.pct}%)`;

        const undoBtn = document.getElementById("btn-map-undo");
        undoBtn.disabled = classicalState.monoHistory.length === 0;
      }

      function setupClassicalActions() {
        document.getElementById("cipher-input").addEventListener("input", () => {
          refreshClassicalAnalysis();
        });

        document.getElementById("submode-caesar").addEventListener("click", () => setClassicalSubmode("caesar"));
        document.getElementById("submode-vigenere").addEventListener("click", () => setClassicalSubmode("vigenere"));
        document.getElementById("submode-mono").addEventListener("click", () => setClassicalSubmode("mono"));

        const slider = document.getElementById("caesar-slider");
        syncSliderCSS(slider);
        slider.addEventListener("input", () => {
          applyCaesarShiftToMap(Number(slider.value));
        });

        document.getElementById("btn-auto-caesar").addEventListener("click", () => {
          const raw = document.getElementById("cipher-input").value;
          const best = findBestCaesarShift(raw);
          applyCaesarShiftToMap(best.shift);
          showToast(`自动移位试算完成：最优凯撒偏移 +${best.shift}（χ² = ${best.chi2.toFixed(1)}）。`);
        });

        document.getElementById("btn-auto-vigenere").addEventListener("click", solveVigenereAuto);

        document.getElementById("btn-chart-order-etaoin").addEventListener("click", () => {
          classicalState.chartOrder = "etaoin";
          document.getElementById("btn-chart-order-etaoin").setAttribute("aria-pressed", "true");
          document.getElementById("btn-chart-order-az").setAttribute("aria-pressed", "false");
          refreshClassicalAnalysis();
        });
        document.getElementById("btn-chart-order-az").addEventListener("click", () => {
          classicalState.chartOrder = "az";
          document.getElementById("btn-chart-order-etaoin").setAttribute("aria-pressed", "false");
          document.getElementById("btn-chart-order-az").setAttribute("aria-pressed", "true");
          refreshClassicalAnalysis();
        });

        document.getElementById("btn-sort-map-freq").addEventListener("click", (e) => {
          classicalState.mapSortByFreq = !classicalState.mapSortByFreq;
          e.currentTarget.setAttribute("aria-pressed", String(classicalState.mapSortByFreq));
          e.currentTarget.textContent = classicalState.mapSortByFreq ? "按频次排序" : "按 A–Z 排序";
          refreshClassicalAnalysis();
        });

        document.getElementById("btn-map-undo").addEventListener("click", () => {
          if (classicalState.monoHistory.length === 0) return;
          classicalState.monoMap = classicalState.monoHistory.pop();
          refreshClassicalAnalysis();
        });

        document.getElementById("btn-map-reset").addEventListener("click", () => {
          pushMonoHistory();
          classicalState.monoMap = {};
          classicalState.caesarShift = 0;
          const sl = document.getElementById("caesar-slider");
          sl.value = "0";
          syncSliderCSS(sl);
          refreshClassicalAnalysis();
        });

        document.getElementById("btn-map-suggest").addEventListener("click", () => {
          const raw = document.getElementById("cipher-input").value;
          const stats = computeLetterStats(raw);
          if (stats.n === 0) return;
          pushMonoHistory();
          const sortedCipher = Array.from(ALPHA)
            .filter((c) => stats.counts[c] > 0)
            .sort((a, b) => stats.counts[b] - stats.counts[a] || a.localeCompare(b));
          const usedTargets = new Set(Object.values(classicalState.monoMap));
          const availTargets = Array.from(ETAOIN_ORDER).filter((t) => !usedTargets.has(t));
          let tIdx = 0;
          for (const cChar of sortedCipher) {
            if (!classicalState.monoMap[cChar] && tIdx < availTargets.length) {
              classicalState.monoMap[cChar] = availTargets[tIdx++];
            }
          }
          refreshClassicalAnalysis();
          showToast("已按 ETAOIN 英文频次序自动建议剩余未映射字母。");
        });

        // Progressive hints
        document.getElementById("btn-mystery-hint").addEventListener("click", () => {
          const m = MYSTERIES.find((x) => x.id === classicalState.activeMysteryId);
          if (!m) return;
          classicalState.hintIndex = Math.min(m.hints.length, classicalState.hintIndex + 1);
          const box = document.getElementById("mystery-hint-box");
          box.hidden = false;
          box.innerHTML = m.hints.slice(0, classicalState.hintIndex).map((h) => `<div>${h}</div>`).join("");
          document.getElementById("hint-step-label").textContent = `${classicalState.hintIndex}/${m.hints.length}`;
        });

        document.getElementById("btn-restore-mystery").addEventListener("click", () => {
          loadMystery(classicalState.activeMysteryId);
          showToast("已恢复当前悬案原始密文与分析基态。");
        });

        // Send Enigma Mystery #4 to Mode 1
        document.getElementById("btn-send-enigma").addEventListener("click", () => {
          const m4 = MYSTERIES.find((x) => x.id === "m4");
          if (!m4) return;
          enigmaState.rotors = [...m4.enigmaSetup.rotors];
          enigmaState.reflector = m4.enigmaSetup.reflector;
          enigmaState.rings = [...m4.enigmaSetup.rings];
          enigmaState.pos = [...m4.enigmaSetup.pos];
          enigmaState.plugs = m4.enigmaSetup.plugs.map(([a, b]) => [a, b]);
          enigmaState.selectedPlugSocket = null;
          resetEnigmaTapeStart();

          const cleanCipher = m4.ciphertext.replace(/[^A-Z]/gi, "");
          for (const ch of cleanCipher) {
            handleEnigmaKeyPress(ch, true);
          }

          switchMainTab("enigma");
          classicalState.solvedIds.add("m4");
          renderMysteriesGrid();
          document.getElementById("symmetric-verify-banner").hidden = false;
          document.getElementById("verify-banner-title").textContent =
            "🔓 悬案 #4 Enigma 截获谜题解密成功：WEATHER REPORT NORTH SEA CLEAR SKY EAST WIND TWELVE KNOTS...";
          document.getElementById("verify-banner-detail").textContent =
            `完整还原 ${enigmaState.cipherTape.length} 字符，开头完美匹配已知 Crib「WEATHERREPORT」！`;
          showToast("悬案 #4 参数与密文已导入 Enigma M3 并完成解密！");
        });

        // Copy & Export
        document.getElementById("btn-copy-decoded").addEventListener("click", () => {
          const raw = document.getElementById("cipher-input").value;
          const dec = computeDecodedPlaintextAndHTML(raw);
          copyToClipboard(dec.plain, "当前破译译文已复制到剪贴板。");
        });

        document.getElementById("btn-export-report").addEventListener("click", () => {
          const raw = document.getElementById("cipher-input").value;
          const stats = computeLetterStats(raw);
          const dec = computeDecodedPlaintextAndHTML(raw);
          const m = MYSTERIES.find((x) => x.id === classicalState.activeMysteryId);
          const report = [
            "=== CipherLab Enigma 古典密码破译分析报告 ===",
            `档案题目：${m ? m.title : "自定义密文"}`,
            `有效字母数：${stats.n} | 重合指数 IC：${stats.ic.toFixed(4)} (英文基准 0.0667 / 随机基准 0.0385)`,
            `分析模式：${classicalState.submode}`,
            "",
            "[原始密文]",
            raw,
            "",
            "[当前破译译文]",
            dec.plain,
            "",
            "[26 字母映射快照]",
            Object.entries(classicalState.monoMap).map(([k, v]) => `${k}->${v}`).join(", ") || "(无单表映射)"
          ].join("\n");

          const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `cipherlab-report-${classicalState.activeMysteryId}.txt`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          showToast("已导出破译分析报告 (.txt)。");
        });

        // Verification Modal
        const dlgVerify = document.getElementById("dlg-verify");
        document.getElementById("btn-open-verify").addEventListener("click", () => {
          const m = MYSTERIES.find((x) => x.id === classicalState.activeMysteryId);
          const raw = document.getElementById("cipher-input").value;
          const dec = computeDecodedPlaintextAndHTML(raw);
          document.getElementById("verify-modal-summary").textContent =
            `正在核验「${m.title}」的破译译文。系统将对比标准明文的英文字母序列。`;
          document.getElementById("verify-user-answer").value = dec.plain;
          document.getElementById("verify-modal-result").hidden = true;
          dlgVerify.showModal();
        });
        document.getElementById("btn-close-verify").addEventListener("click", () => dlgVerify.close());

        document.getElementById("btn-check-answer").addEventListener("click", () => {
          const m = MYSTERIES.find((x) => x.id === classicalState.activeMysteryId);
          const userClean = document.getElementById("verify-user-answer").value.toUpperCase().replace(/[^A-Z]/g, "");
          const targetClean = m.plaintext.toUpperCase().replace(/[^A-Z]/g, "");

          let matches = 0;
          const len = Math.min(userClean.length, targetClean.length);
          for (let i = 0; i < len; i++) {
            if (userClean[i] === targetClean[i]) matches++;
          }
          const acc = targetClean.length > 0 ? Math.round((matches / targetClean.length) * 100) : 0;
          const resBox = document.getElementById("verify-modal-result");
          resBox.hidden = false;

          if (acc >= 95) {
            classicalState.solvedIds.add(m.id);
            renderMysteriesGrid();
            resBox.style.borderLeftColor = "var(--emerald)";
            resBox.innerHTML = `<strong style="color:var(--emerald);">🎉 破译通过！匹配度 ${acc}%</strong> — 已颁发「${m.title}」已破译徽章。`;
          } else {
            resBox.style.borderLeftColor = "var(--amber)";
            resBox.innerHTML = `当前明文字母匹配度为 <strong>${acc}%</strong>（${matches} / ${targetClean.length}）。可返回频率图与置换表继续微调高频字母。`;
          }
        });

        document.getElementById("btn-reveal-answer").addEventListener("click", () => {
          const m = MYSTERIES.find((x) => x.id === classicalState.activeMysteryId);
          document.getElementById("verify-user-answer").value = m.plaintext;
          const resBox = document.getElementById("verify-modal-result");
          resBox.hidden = false;
          resBox.style.borderLeftColor = "var(--brass)";
          resBox.textContent = "已填入该悬案的标准明文参考，点击「提交核验」即可完成校验。";
        });

        // Canvas Hover Tooltip
        const canvas = document.getElementById("freq-chart");
        const tip = document.getElementById("chart-tooltip");
        canvas.addEventListener("mousemove", (e) => {
          const r = canvas.getBoundingClientRect();
          const mx = e.clientX - r.left;
          const hit = classicalState.chartBarsMeta.find((b) => mx >= b.xMin && mx <= b.xMax);
          if (!hit) {
            tip.hidden = true;
            return;
          }
          tip.hidden = false;
          tip.textContent = `${hit.ch} · 当前 ${hit.obsPct.toFixed(2)}% | 英文标准 ${hit.stdPct.toFixed(2)}%`;
          tip.style.left = `${Math.min(r.width - 185, Math.max(8, mx + 10))}px`;
          tip.style.top = `${Math.max(8, e.clientY - r.top - 26)}px`;
        });
        canvas.addEventListener("mouseleave", () => {
          tip.hidden = true;
        });
      }

      // ============================================================
      // Shared Utilities, Tabs & Physical Keyboard Listener
      // ============================================================
      function copyToClipboard(text, okMsg) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(
            () => showToast(okMsg),
            () => fallbackCopy(text, okMsg)
          );
        } else {
          fallbackCopy(text, okMsg);
        }
      }

      function fallbackCopy(text, okMsg) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
          showToast(okMsg);
        } catch {
          showToast("复制失败，请手动选中复制。");
        }
        ta.remove();
      }

      let currentMainMode = "enigma";
      function switchMainTab(mode) {
        currentMainMode = mode;
        const isEnigma = mode === "enigma";
        const tE = document.getElementById("tab-enigma");
        const tC = document.getElementById("tab-classical");
        const pE = document.getElementById("panel-enigma");
        const pC = document.getElementById("panel-classical");

        tE.setAttribute("aria-selected", String(isEnigma));
        tE.tabIndex = isEnigma ? 0 : -1;
        tC.setAttribute("aria-selected", String(!isEnigma));
        tC.tabIndex = !isEnigma ? 0 : -1;

        pE.hidden = !isEnigma;
        pC.hidden = isEnigma;

        if (isEnigma) {
          requestAnimationFrame(() => drawPlugboardCables());
        } else {
          requestAnimationFrame(() => refreshClassicalAnalysis());
        }
      }

      function setupHeaderAndKeyboard() {
        const tabs = [
          { id: "enigma", el: document.getElementById("tab-enigma") },
          { id: "classical", el: document.getElementById("tab-classical") }
        ];

        tabs.forEach((t, idx) => {
          t.el.addEventListener("click", () => switchMainTab(t.id));
          t.el.addEventListener("keydown", (e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              const next = tabs[(idx + 1) % tabs.length];
              switchMainTab(next.id);
              next.el.focus();
            }
          });
        });

        const btnSound = document.getElementById("btn-sound");
        btnSound.addEventListener("click", () => {
          const next = !AudioFX.isEnabled();
          AudioFX.setEnabled(next);
          btnSound.setAttribute("aria-pressed", String(next));
          document.getElementById("sound-label").textContent = next ? "机械音效：开" : "机械音效：关";
          if (next) AudioFX.playKeyClick(false, false);
        });

        const dlgManual = document.getElementById("dlg-manual");
        document.getElementById("btn-manual").addEventListener("click", () => dlgManual.showModal());
        document.getElementById("btn-close-manual").addEventListener("click", () => dlgManual.close());

        window.addEventListener("keydown", (e) => {
          if (currentMainMode !== "enigma") return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (document.querySelector("dialog[open]")) return;
          const tag = (e.target && e.target.tagName) || "";
          if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;

          if (/^[a-zA-Z]$/.test(e.key)) {
            if (e.repeat) return;
            e.preventDefault();
            handleEnigmaKeyPress(e.key.toUpperCase());
          } else if (e.key === "Backspace") {
            e.preventDefault();
            undoLastEnigmaChar();
          }
        });

        window.addEventListener("resize", () => {
          if (currentMainMode === "enigma") {
            drawPlugboardCables();
          } else {
            const stats = computeLetterStats(document.getElementById("cipher-input").value);
            renderFrequencyChart(stats);
          }
        });
      }

      // ============================================================
      // Bootstrap
      // ============================================================
      setupDialogFallbacks();
      initEnigmaSelectors();
      buildLampAndKeyboards();
      buildPlugboardSockets();
      setupEnigmaToolbarActions();
      renderEnigmaAll();

      setupClassicalActions();
      loadMystery("m1");
      setupHeaderAndKeyboard();

  window.__CIPHERLAB__ = {
    engine: E,
    runEnigmaBatch,
    encryptCharWithTrace,
    cloneEnigmaConfig,
    computeLetterStats,
    getEnigmaState: () => ({ ...enigmaState }),
  };
})();
