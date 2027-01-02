(function () {
  "use strict";

  const E = globalThis.__CIPHER_ENGINE_EXPORT__;
  const ALPHA = E.ALPHA;
  const QWERTY = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
  const LAMP_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
  const PLUG_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
  const CABLE_COLORS = [
    "#d4543c", "#e0a03a", "#d6d06a", "#6aaa5a", "#4a9aaa",
    "#4a6ad4", "#8a5ad4", "#c45a9a", "#c47a4a", "#7a8a4a",
    "#3a8a7a", "#a05050", "#8a7040",
  ];

  const PUZZLES = [
    {
      id: "caesar",
      title: "档案甲 · 斯卡帕湾护航令",
      badge: "入门 · 凯撒",
      difficulty: 1,
      analysis: "overview",
      cipher:
        "AOL UVYAOLYU JVUCVF DPSS ZHPS HA KHDU MYVT ZJHWH MSVD ZAVW RLLW YHKPV ZPSLUJL BUAPS AOL LZJVYA KLZAYVFLYZ JSLHY AOL WLUASHUK MPYAO",
      answer:
        "THE NORTHERN CONVOY WILL SAIL AT DAWN FROM SCAPA FLOW STOP KEEP RADIO SILENCE UNTIL THE ESCORT DESTROYERS CLEAR THE PENTLAND FIRTH",
      hints: [
        "这是单表移位密码。密文重合指数应接近英文自然文本。",
        "观察频率双柱图：密文最高峰相对英文 E 向右偏移。",
        "将凯撒滑块移到 7，或点击「自动移位试算」。",
      ],
    },
    {
      id: "vigenere",
      title: "档案乙 · 罗弗敦群岛敌情",
      badge: "进阶 · 维吉尼亚",
      difficulty: 2,
      analysis: "vigenere",
      cipher:
        "SGCAWFN K TLDFRGU LBVML DHHKLR IYCLP FKNVKEQ YLGK OS VOS COSQASE IFNHBUS FVVD KHEGL RVSGTVMVRF CUR FNR EYIZSRT ZHVAZKUU JOHVO GFUGJDSJT NV LWXHGGLB BNBVZ GKOC TLELEFV PADEQKHHV AVT YSTOAPHWJSNPJS RNQ RYSGAEG OCDE SNLSK TB KUHVRPGWH SESQYS EITJATRLY",
      answer:
        "STATION X REPORTS ENEMY BATTLE GROUP SIGHTED WEST OF THE LOFOTEN ISLANDS STOP THREE DESTROYERS AND ONE CRUISER STEAMING SOUTH SOUTHWEST AT EIGHTEEN KNOTS STOP REQUEST IMMEDIATE AIR RECONNAISSANCE AND PREPARE HOME FLEET TO INTERCEPT BEFORE NIGHTFALL",
      hints: [
        "IC 明显低于 0.0667，更像多表密码。请切换到维吉尼亚分析。",
        "周期 IC 柱状图在密钥长度 6 附近应出现高峰，卡西斯基因子也会指向 6。",
        "密钥是一个与锚有关的六字母英文单词。",
      ],
    },
    {
      id: "substitution",
      title: "档案丙 · 布莱切利封缄便条",
      badge: "挑战 · 单表置换",
      difficulty: 3,
      analysis: "substitution",
      cipher:
        "VITF ZIT ZORT ZXKFTR ZIT VQZEI GYYOETK GHTFTR ZIT LTQSTR GKRTKL QFR KTQR ZIQZ WSTZEISTN HQKA IQR WKGATF ZIT RQOSN ATN LZGH QSS IXZL VTKT ZG ATTH QWLGSXZT LOSTFET VIOST ZIT EGFCGN VQL KTKGXZTR QKGXFR ZIT VGSY HQEA",
      answer:
        "WHEN THE TIDE TURNED THE WATCH OFFICER OPENED THE SEALED ORDERS AND READ THAT BLETCHLEY PARK HAD BROKEN THE DAILY KEY STOP ALL HUTS WERE TO KEEP ABSOLUTE SILENCE WHILE THE CONVOY WAS REROUTED AROUND THE WOLF PACK",
      hints: [
        "IC 接近英文，但频率峰并不只是整体平移，说明是任意单表置换。",
        "高频密文字母 T、Z、I 很可能对应 E、T、H 一带。短词 ZIT 极常见。",
        "短词 ZIT 可试 THE；随后用置换表逐字母染色推进。",
      ],
    },
    {
      id: "enigma",
      title: "档案丁 · 海峡气象截收稿",
      badge: "截获 · 恩尼格玛",
      difficulty: 4,
      analysis: "enigma",
      cipher:
        "BVWNNYAJNBIQKHST QDYQ IGN EKLUOIKMI ETFFNG ZREYFUY VLGG HYOI NBJC NIGDEMR YPHF RSYKTYA KKLMQAV OAIBY ZPQ JMGN",
      answer:
        "WETTERVORHERSAGE FUER DIE NAECHSTEN ZWOELF STUNDEN STOP WIND WEST STAERKE VIER SEEGANG MAESSIG SICHT GUT ENDE",
      hints: [
        "IC 接近随机，且明文提示出现德文气象格式 WETTERVORHERSAGE。",
        "日密钥残片：转子 II-IV-V，UKW-B，环设定 01-01-01，初始窗位 C-L-E。",
        "接线板十对：AR DK FT GY HU IO JP LZ MX NW。装入模式一后回译即可。",
      ],
      enigma: {
        rotors: ["II", "IV", "V"],
        reflector: "B",
        rings: [0, 0, 0],
        pos: [2, 11, 4],
        plugs: [
          ["A", "R"], ["D", "K"], ["F", "T"], ["G", "Y"], ["H", "U"],
          ["I", "O"], ["J", "P"], ["L", "Z"], ["M", "X"], ["N", "W"],
        ],
      },
    },
  ];

  const MODE1_INTERCEPT = {
    cipher: "TJOUVKCXOCLH WSG IPTYDKUBGXZZ QPNK DFXJBM ZT VNL GPG ENSWYB ZOIGV IBDTB TB SLGVWNXDORLV",
    plain: "OBERKOMMANDO DER KRIEGSMARINE STOP KONVOI HX ZWO ELF MELDET UBOOT ALARM IM NORDATLANTIK",
    cfg: {
      rotors: ["I", "II", "III"],
      reflector: "B",
      rings: [0, 0, 0],
      pos: [0, 0, 0],
      plugs: [["A", "M"], ["F", "L"], ["E", "N"]],
    },
  };

  const state = {
    mode: "enigma",
    cfg: E.defaultEnigmaConfig(),
    grund: E.defaultEnigmaConfig(),
    plugPending: null,
    plainTape: "",
    cipherTape: "",
    lastTrace: null,
    audioCtx: null,
    puzzle: null,
    hintLevel: 0,
    analysis: "overview",
    caesarShift: 0,
    mapping: E.identityMapping(),
    undoStack: [],
    selectedCipherLetter: null,
    vigPlain: "",
  };

  const $ = (id) => document.getElementById(id);

  function cloneCfg(cfg) {
    return E.cloneEnigmaConfig(cfg);
  }

  function ensureAudio() {
    if (!state.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) state.audioCtx = new Ctx();
    }
    if (state.audioCtx && state.audioCtx.state === "suspended") state.audioCtx.resume();
    return state.audioCtx;
  }

  function playClick() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.06);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);

    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.04), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    const noise = ctx.createBufferSource();
    const ng = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    noise.buffer = buffer;
    ng.gain.value = 0.08;
    noise.connect(filter).connect(ng).connect(ctx.destination);
    noise.start(t);
  }

  function setMode(mode) {
    state.mode = mode;
    $("tab-enigma").classList.toggle("is-active", mode === "enigma");
    $("tab-crypto").classList.toggle("is-active", mode === "crypto");
    $("tab-enigma").setAttribute("aria-selected", mode === "enigma" ? "true" : "false");
    $("tab-crypto").setAttribute("aria-selected", mode === "crypto" ? "true" : "false");
    $("panel-enigma").hidden = mode !== "enigma";
    $("panel-crypto").hidden = mode !== "crypto";
    if (mode === "crypto") refreshCrypto();
  }

  function renderRotorSlots() {
    const host = $("rotor-slots");
    const labels = ["左 Walze L", "中 Walze M", "右 Walze R"];
    host.innerHTML = "";
    for (let i = 0; i < 3; i++) {
      const slot = document.createElement("div");
      slot.className = "rotor-slot";
      slot.innerHTML =
        '<div class="rotor-meta">' +
        "<strong>" + labels[i] + "</strong>" +
        '<label>型号 <select data-rotor-idx="' + i + '" class="sel-rotor">' +
        ["I", "II", "III", "IV", "V"].map((r) => '<option value="' + r + '"' + (state.cfg.rotors[i] === r ? " selected" : "") + ">" + r + "</option>").join("") +
        "</select></label>" +
        '<label>环设定 <input type="number" min="1" max="26" data-ring-idx="' + i + '" class="inp-ring" value="' + String(state.cfg.rings[i] + 1).padStart(2, "0") + '" /></label>' +
        "</div>" +
        '<div class="rotor-wheel" data-wheel-idx="' + i + '" title="点击步进，右键回退">' + E.charOf(state.cfg.pos[i]) + "</div>";
      host.appendChild(slot);
    }
    $("sel-reflector").value = state.cfg.reflector;
    $("window-readout").textContent = state.cfg.pos.map((p) => E.charOf(p)).join(" ");
  }

  function renderLamps() {
    const host = $("lampboard");
    host.innerHTML = "";
    LAMP_ROWS.forEach((row) => {
      const r = document.createElement("div");
      r.className = "lamp-row";
      row.split("").forEach((ch) => {
        const d = document.createElement("div");
        d.className = "lamp-bulb";
        d.dataset.lamp = ch;
        d.textContent = ch;
        r.appendChild(d);
      });
      host.appendChild(r);
    });
  }

  function renderKeyboard() {
    const host = $("keyboard-rows");
    host.innerHTML = "";
    QWERTY.forEach((row) => {
      const r = document.createElement("div");
      r.className = "key-row";
      row.split("").forEach((ch) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "enigma-key";
        b.dataset.key = ch;
        b.textContent = ch;
        b.addEventListener("click", () => pressKey(ch));
        r.appendChild(b);
      });
      host.appendChild(r);
    });
  }

  function plugPartner(ch) {
    const map = E.plugMapFromPairs(state.cfg.plugs);
    return map[ch] !== ch ? map[ch] : null;
  }

  function renderPlugboard() {
    const host = $("plugboard-rows");
    host.innerHTML = "";
    PLUG_ROWS.forEach((row) => {
      const r = document.createElement("div");
      r.className = "plug-row";
      row.split("").forEach((ch) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "plug-jack";
        b.dataset.plug = ch;
        b.textContent = ch;
        if (plugPartner(ch)) b.classList.add("is-wired");
        if (state.plugPending === ch) b.classList.add("is-selected");
        b.addEventListener("click", () => onPlugClick(ch));
        r.appendChild(b);
      });
      host.appendChild(r);
    });
    $("plug-count").textContent = state.cfg.plugs.length + " / 13 对";
    drawCables();
  }

  function jackCenter(ch) {
    const el = document.querySelector('.plug-jack[data-plug="' + ch + '"]');
    const wrap = document.querySelector(".plugboard-wrap");
    if (!el || !wrap) return null;
    const a = el.getBoundingClientRect();
    const b = wrap.getBoundingClientRect();
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: b.width, h: b.height };
  }

  function drawCables() {
    const svg = $("plug-cables");
    const wrap = document.querySelector(".plugboard-wrap");
    if (!svg || !wrap) return;
    const w = wrap.clientWidth || 1040;
    const h = wrap.clientHeight || 168;
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    let html = "";
    state.cfg.plugs.forEach((pair, i) => {
      const p1 = jackCenter(pair[0]);
      const p2 = jackCenter(pair[1]);
      if (!p1 || !p2) return;
      const mx = (p1.x + p2.x) / 2;
      const my = Math.min(p1.y, p2.y) - 18 - (i % 4) * 6;
      const color = CABLE_COLORS[i % CABLE_COLORS.length];
      html +=
        '<path d="M' + p1.x + " " + p1.y + " Q " + mx + " " + my + " " + p2.x + " " + p2.y +
        '" fill="none" stroke="' + color + '" stroke-width="4" stroke-linecap="round" opacity="0.9"/>' +
        '<path d="M' + p1.x + " " + p1.y + " Q " + mx + " " + my + " " + p2.x + " " + p2.y +
        '" fill="none" stroke="rgba(255,230,180,0.45)" stroke-width="1.4" stroke-dasharray="3 4"/>';
    });
    svg.innerHTML = html;
  }

  function onPlugClick(ch) {
    const partner = plugPartner(ch);
    if (partner) {
      state.cfg.plugs = state.cfg.plugs.filter((p) => p[0] !== ch && p[1] !== ch);
      state.plugPending = null;
      $("plug-status").textContent = "已拔除 " + ch + "-" + partner;
      renderPlugboard();
      return;
    }
    if (!state.plugPending) {
      state.plugPending = ch;
      $("plug-status").textContent = "已选择 " + ch + "，再点另一个空闲插孔";
      renderPlugboard();
      return;
    }
    if (state.plugPending === ch) {
      state.plugPending = null;
      $("plug-status").textContent = "已取消选择";
      renderPlugboard();
      return;
    }
    if (state.cfg.plugs.length >= 13) {
      $("plug-status").textContent = "接线板已满 13 对";
      state.plugPending = null;
      renderPlugboard();
      return;
    }
    const a = state.plugPending;
    state.cfg.plugs.push([a, ch]);
    state.plugPending = null;
    $("plug-status").textContent = "已接通 " + a + " ↔ " + ch;
    renderPlugboard();
  }

  function drawCircuit(trace) {
    const svg = $("circuit-svg");
    const stations = [
      { id: "keyboard", x: 70, y: 70, title: "键盘" },
      { id: "plug-out", x: 200, y: 70, title: "接线去程" },
      { id: "rotor-r-fwd", x: 340, y: 70, title: "右转子" },
      { id: "rotor-m-fwd", x: 480, y: 70, title: "中转子" },
      { id: "rotor-l-fwd", x: 620, y: 70, title: "左转子" },
      { id: "reflector", x: 800, y: 160, title: "反射器" },
      { id: "rotor-l-back", x: 620, y: 250, title: "左返程" },
      { id: "rotor-m-back", x: 480, y: 250, title: "中返程" },
      { id: "rotor-r-back", x: 340, y: 250, title: "右返程" },
      { id: "plug-in", x: 200, y: 250, title: "接线回程" },
      { id: "lamp", x: 70, y: 250, title: "灯泡" },
    ];
    const byName = {};
    (trace && trace.stages ? trace.stages : []).forEach((s) => {
      byName[s.name] = s;
    });
    let paths = "";
    for (let i = 0; i < stations.length - 1; i++) {
      const a = stations[i];
      const b = stations[i + 1];
      paths +=
        '<path class="wire" d="M' + a.x + " " + a.y + " L " + b.x + " " + b.y +
        '" fill="none" stroke="#6a4e2a" stroke-width="3"/>';
      if (trace) {
        paths +=
          '<path d="M' + a.x + " " + a.y + " L " + b.x + " " + b.y +
          '" fill="none" stroke="#f5c156" stroke-width="3" stroke-dasharray="8 10">' +
          '<animate attributeName="stroke-dashoffset" from="36" to="0" dur="0.6s" repeatCount="indefinite"/></path>';
      }
    }
    let nodes = "";
    stations.forEach((st) => {
      const info = byName[st.id];
      const letter = info ? info.to : "·";
      const hot = !!info;
      nodes +=
        '<g>' +
        '<circle cx="' + st.x + '" cy="' + st.y + '" r="26" fill="' + (hot ? "#3a2a14" : "#22180f") +
        '" stroke="' + (hot ? "#f5c156" : "#8a6a32") + '" stroke-width="2"/>' +
        '<text x="' + st.x + '" y="' + (st.y + 6) + '" text-anchor="middle" fill="' + (hot ? "#ffe09a" : "#c9a15a") +
        '" font-size="18" font-family="Consolas, monospace">' + letter + "</text>" +
        '<text x="' + st.x + '" y="' + (st.y + 46) + '" text-anchor="middle" fill="#b9a27a" font-size="11">' + st.title + "</text>" +
        "</g>";
    });
    svg.innerHTML = paths + nodes;

    const list = $("trace-stations");
    list.innerHTML = "";
    if (!trace) {
      $("circuit-trace-meta").textContent = "待命 · 按下字母键接通回路";
      return;
    }
    $("circuit-trace-meta").textContent =
      trace.inputChar + " → " + trace.outputChar + "  ·  窗位 " +
      trace.positionsBefore.join("") + " → " + trace.positionsAfter.join("") +
      "  ·  自加密：" + (trace.selfEncrypt ? "发生（异常）" : "不可能");
    trace.stages.forEach((s) => {
      const li = document.createElement("li");
      li.className = "hot";
      li.textContent = s.label + " " + s.from + "→" + s.to;
      list.appendChild(li);
    });
  }

  function lightLamp(ch) {
    document.querySelectorAll(".lamp-bulb").forEach((el) => el.classList.remove("is-lit"));
    const lamp = document.querySelector('.lamp-bulb[data-lamp="' + ch + '"]');
    if (lamp) lamp.classList.add("is-lit");
    $("lamp-caption").textContent = "灯泡 " + ch + " 点亮 · 钨丝余辉";
  }

  function updateTapes() {
    $("plain-tape").textContent = state.plainTape || "（尚无输入）";
    $("cipher-tape").textContent = state.cipherTape || "（尚无输出）";
  }

  function snapshotGrundIfIdle() {
    if (!state.plainTape) state.grund = cloneCfg(state.cfg);
  }

  function pressKey(raw) {
    const ch = String(raw || "").toUpperCase();
    if (E.idxOf(ch) < 0) return;
    snapshotGrundIfIdle();
    playClick();
    const keyEl = document.querySelector('.enigma-key[data-key="' + ch + '"]');
    if (keyEl) {
      keyEl.classList.add("is-down");
      setTimeout(() => keyEl.classList.remove("is-down"), 120);
    }
    const trace = E.encryptCharWithTrace(ch, state.cfg);
    state.lastTrace = trace;
    state.plainTape += ch;
    state.cipherTape += trace.outputChar;
    renderRotorSlots();
    drawCircuit(trace);
    lightLamp(trace.outputChar);
    updateTapes();
    $("clock-chip").textContent = "STEP " + state.cipherTape.replace(/[^A-Z]/g, "").length;
  }

  function resetGrund() {
    state.cfg.rotors = state.grund.rotors.slice();
    state.cfg.reflector = state.grund.reflector;
    state.cfg.rings = state.grund.rings.slice();
    state.cfg.pos = state.grund.pos.slice();
    state.cfg.plugs = state.grund.plugs.map((p) => p.slice());
    renderRotorSlots();
    renderPlugboard();
    drawCircuit(null);
  }

  function applyConfig(cfg) {
    state.cfg = cloneCfg(cfg);
    state.grund = cloneCfg(cfg);
    renderRotorSlots();
    renderPlugboard();
  }

  function verifyRoundtrip() {
    const cipher = E.normalizeLetters(state.cipherTape);
    const plain = E.normalizeLetters(state.plainTape);
    if (!cipher) {
      $("verify-result").textContent = "纸带为空，先输入若干字母。";
      return;
    }
    const recovered = E.runEnigmaBatch(cipher, cloneCfg(state.grund)).output;
    const ok = recovered === plain;
    $("verify-result").textContent = ok
      ? "回译成功：归位后送入密文，输出与原明文完全一致 → " + recovered
      : "回译不一致。得到 " + recovered + " ，原文 " + plain;
    $("verify-result").style.color = ok ? "#8fbf6a" : "#d36b4a";
  }

  function bindEnigmaControls() {
    $("sel-reflector").addEventListener("change", (ev) => {
      state.cfg.reflector = ev.target.value;
    });
    $("rotor-slots").addEventListener("change", (ev) => {
      const t = ev.target;
      if (t.classList.contains("sel-rotor")) {
        const i = Number(t.dataset.rotorIdx);
        const next = t.value;
        const used = state.cfg.rotors.slice();
        const clash = used.findIndex((r, idx) => r === next && idx !== i);
        if (clash >= 0) {
          used[clash] = used[i];
        }
        used[i] = next;
        state.cfg.rotors = used;
        renderRotorSlots();
      }
      if (t.classList.contains("inp-ring")) {
        const i = Number(t.dataset.ringIdx);
        let v = parseInt(t.value, 10);
        if (!v || v < 1) v = 1;
        if (v > 26) v = 26;
        state.cfg.rings[i] = v - 1;
        t.value = String(v).padStart(2, "0");
      }
    });
    $("rotor-slots").addEventListener("click", (ev) => {
      const wheel = ev.target.closest(".rotor-wheel");
      if (!wheel) return;
      const i = Number(wheel.dataset.wheelIdx);
      state.cfg.pos[i] = E.mod26(state.cfg.pos[i] + 1);
      renderRotorSlots();
    });
    $("rotor-slots").addEventListener("contextmenu", (ev) => {
      const wheel = ev.target.closest(".rotor-wheel");
      if (!wheel) return;
      ev.preventDefault();
      const i = Number(wheel.dataset.wheelIdx);
      state.cfg.pos[i] = E.mod26(state.cfg.pos[i] - 1);
      renderRotorSlots();
    });
    $("btn-rotor-reset").addEventListener("click", () => {
      resetGrund();
      $("verify-result").textContent = "转子与接线已归位至本次作业初始设定。";
    });
    $("btn-step-demo").addEventListener("click", () => {
      applyConfig({
        rotors: ["I", "II", "III"],
        reflector: "B",
        rings: [0, 0, 0],
        pos: [0, 3, 21],
        plugs: [],
      });
      state.plainTape = "";
      state.cipherTape = "";
      pressKey("A");
      const mid = E.positionsLabel(state.cfg);
      pressKey("A");
      const end = E.positionsLabel(state.cfg);
      $("step-demo-note").textContent = "双步进演示：A-D-V → " + mid + " → " + end;
    });
    $("btn-plug-preset").addEventListener("click", () => {
      state.cfg.plugs = [["A", "M"], ["F", "L"], ["E", "N"], ["R", "T"], ["P", "O"]];
      state.plugPending = null;
      renderPlugboard();
    });
    $("btn-plug-clear").addEventListener("click", () => {
      state.cfg.plugs = [];
      state.plugPending = null;
      $("plug-status").textContent = "接线已清空";
      renderPlugboard();
    });
    $("btn-tape-clear").addEventListener("click", () => {
      state.plainTape = "";
      state.cipherTape = "";
      updateTapes();
      $("verify-result").textContent = "";
    });
    $("btn-verify-roundtrip").addEventListener("click", verifyRoundtrip);
    $("btn-copy-cipher").addEventListener("click", () => copyText(state.cipherTape));
    $("btn-open-batch").addEventListener("click", () => {
      $("batch-drawer").hidden = false;
    });
    $("btn-close-batch").addEventListener("click", () => {
      $("batch-drawer").hidden = true;
    });
    $("btn-batch-run").addEventListener("click", () => {
      const input = $("batch-input").value;
      const out = E.runEnigmaBatch(input, cloneCfg(state.cfg)).output;
      $("batch-output").textContent = out;
    });
    $("mode1-intercept-cipher").textContent = MODE1_INTERCEPT.cipher;
    $("btn-load-mode1-key").addEventListener("click", () => {
      applyConfig(MODE1_INTERCEPT.cfg);
      $("mode1-intercept-plain").textContent = "日密钥已装定：I-II-III / UKW-B / 01-01-01 / AAA / AM FL EN";
    });
    $("btn-run-mode1-intercept").addEventListener("click", () => {
      applyConfig(MODE1_INTERCEPT.cfg);
      const out = E.runEnigmaBatch(MODE1_INTERCEPT.cipher, cloneCfg(MODE1_INTERCEPT.cfg)).output;
      $("mode1-intercept-plain").textContent = out;
    });
  }

  function copyText(text) {
    const value = String(text || "");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).catch(() => fallbackCopy(value));
    } else fallbackCopy(value);
  }

  function fallbackCopy(value) {
    const ta = document.createElement("textarea");
    ta.value = value;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }

  function currentCipher() {
    return $("crypto-cipher-input").value || "";
  }

  function renderCases() {
    const host = $("case-list");
    host.innerHTML = "";
    PUZZLES.forEach((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "case-card" + (state.puzzle && state.puzzle.id === p.id ? " is-active" : "");
      b.dataset.case = p.id;
      b.innerHTML = p.title + '<span class="badge">' + p.badge + "</span>";
      b.addEventListener("click", () => loadPuzzle(p.id));
      host.appendChild(b);
    });
  }

  function loadPuzzle(id) {
    const p = PUZZLES.find((x) => x.id === id);
    if (!p) return;
    state.puzzle = p;
    state.hintLevel = 0;
    state.mapping = E.identityMapping();
    state.undoStack = [];
    state.caesarShift = 0;
    $("caesar-slider").value = "0";
    $("crypto-cipher-input").value = p.cipher;
    $("answer-input").value = "";
    $("hint-output").textContent = "";
    $("case-detail").innerHTML =
      "<strong>" + p.title + "</strong><p class='hint-line'>难度 " + p.difficulty +
      " / 4 · " + p.badge + "</p><p class='hint-line'>点击「渐进提示」获取分层线索，完成后用「校验答案」核对。</p>";
    setAnalysis(p.analysis);
    renderCases();
    refreshCrypto();
  }

  function setAnalysis(name) {
    state.analysis = name;
    document.querySelectorAll("#analysis-tabs .mini-tab").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.analysis === name);
    });
    $("block-caesar").hidden = false;
    $("block-vigenere").hidden = name !== "vigenere";
    $("block-sub").hidden = name !== "substitution" && name !== "overview";
    $("block-enigma-hint").hidden = name !== "enigma";
    refreshCrypto();
  }

  function drawICGauge(ic) {
    const c = $("ic-gauge");
    const ctx = c.getContext("2d");
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#16110c";
    ctx.fillRect(0, 0, w, h);
    const x0 = 30;
    const x1 = w - 30;
    const y = 48;
    ctx.strokeStyle = "#6a4e2a";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    function xpos(v) {
      const t = Math.max(0, Math.min(1, (v - 0.03) / 0.05));
      return x0 + t * (x1 - x0);
    }
    function mark(v, label, color) {
      const x = xpos(v);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x, y + 16);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = "12px Consolas, monospace";
      ctx.fillText(label, x - 18, 22);
    }
    mark(0.0385, "0.0385", "#d36b4a");
    mark(0.0667, "0.0667", "#8fbf6a");
    const nx = xpos(ic);
    ctx.fillStyle = "#f5c156";
    ctx.beginPath();
    ctx.arc(nx, y, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFreqChart(cipher, shift) {
    const c = $("freq-chart");
    const ctx = c.getContext("2d");
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#16110c";
    ctx.fillRect(0, 0, w, h);
    const stats = E.computeLetterStats(cipher);
    const padL = 28;
    const padB = 28;
    const padT = 16;
    const bw = (w - padL - 12) / 26;
    const maxF = 0.16;
    for (let i = 0; i < 26; i++) {
      const src = ALPHA[(i + shift) % 26];
      const obs = stats.freq[src] || 0;
      const theo = E.ENGLISH_FREQ[ALPHA[i]] || 0;
      const x = padL + i * bw;
      const h1 = (obs / maxF) * (h - padT - padB);
      const h2 = (theo / maxF) * (h - padT - padB);
      ctx.fillStyle = "#c9a15a";
      ctx.fillRect(x + 2, h - padB - h1, bw * 0.38, h1);
      ctx.fillStyle = "#f5c156";
      ctx.fillRect(x + 2 + bw * 0.42, h - padB - h2, bw * 0.38, h2);
      ctx.fillStyle = "#b9a27a";
      ctx.font = "10px Consolas, monospace";
      ctx.fillText(ALPHA[i], x + 4, h - 10);
    }
    ctx.fillStyle = "#c9a15a";
    ctx.fillText("铜柱=密文(已按滑块平移)", 30, 14);
    ctx.fillStyle = "#f5c156";
    ctx.fillText("琥珀=英文理论频率", 220, 14);
  }

  function drawPeriodChart(rows) {
    const c = $("period-chart");
    const ctx = c.getContext("2d");
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#16110c";
    ctx.fillRect(0, 0, w, h);
    const pad = 28;
    const bw = (w - pad * 2) / rows.length;
    const maxIC = 0.09;
    rows.forEach((r, i) => {
      const bh = (r.avgIC / maxIC) * (h - 50);
      ctx.fillStyle = r.avgIC > 0.055 ? "#f5c156" : "#8a6a32";
      ctx.fillRect(pad + i * bw + 8, h - 24 - bh, bw - 16, bh);
      ctx.fillStyle = "#efe2c4";
      ctx.font = "11px Consolas, monospace";
      ctx.fillText(String(r.k), pad + i * bw + bw / 2 - 4, h - 8);
    });
    ctx.strokeStyle = "#8fbf6a";
    const yEng = h - 24 - (0.0667 / maxIC) * (h - 50);
    ctx.beginPath();
    ctx.moveTo(pad, yEng);
    ctx.lineTo(w - pad, yEng);
    ctx.stroke();
  }

  function renderKasiski(cipher) {
    const k = E.kasiskiExamination(cipher, 3, 5);
    const top = k.rankedFactors.slice(0, 6).map((f) => f.factor + "×" + f.votes).join("  ");
    const grams = k.repeats.slice(0, 8).map((r) => r.gram + "@" + r.positions.join("/")).join(" · ");
    $("kasiski-box").innerHTML =
      "<div>因子投票：" + (top || "重复片段不足") + "</div>" +
      "<div>重复片段：" + (grams || "无") + "</div>" +
      "<div>距离最大公约数：" + (k.overallGcd || "—") + "</div>";
  }

  function renderPeriodSlices(rows) {
    const best = rows.slice().sort((a, b) => b.avgIC - a.avgIC)[0];
    const show = rows.find((r) => r.k === (best && best.k > 1 ? best.k : 6)) || rows[5] || rows[0];
    const host = $("period-slices");
    host.innerHTML = "<div>当前展示密钥长度 k=" + show.k + " 的分栏切片（平均 IC " + show.avgIC.toFixed(4) + "）</div>";
    show.columns.forEach((col) => {
      const div = document.createElement("div");
      div.className = "slice-card";
      const top = col.stats.ranked.slice(0, 5).join("");
      div.textContent = "栏 " + (col.index + 1) + "  IC=" + col.ic.toFixed(4) + "  n=" + col.stats.n + "  高频 " + top + "  " + col.text.slice(0, 48);
      host.appendChild(div);
    });
  }

  function renderSubMap() {
    const host = $("sub-map");
    host.innerHTML = "";
    ALPHA.split("").forEach((ch) => {
      const cell = document.createElement("label");
      cell.className = "sub-cell";
      cell.innerHTML = '<span class="ciph">' + ch + '</span><input maxlength="1" data-ciph="' + ch + '" value="' + (state.mapping[ch] || "") + '" />';
      host.appendChild(cell);
    });
  }

  function currentPlainGuess() {
    const cipher = currentCipher();
    if (state.analysis === "vigenere" && $("vig-key-input").value) {
      return E.vigenereTransform(cipher, $("vig-key-input").value, true);
    }
    if (state.analysis === "overview") {
      return E.caesarTransform(cipher, state.caesarShift, true);
    }
    return E.applySubstitution(cipher, state.mapping);
  }

  function renderDecoded() {
    const cipher = currentCipher();
    const host = $("decoded-view");
    const guess = currentPlainGuess();
    let html = "";
    for (let i = 0; i < cipher.length; i++) {
      const c = cipher[i];
      const g = guess[i] || c;
      const up = c.toUpperCase();
      if (E.idxOf(up) < 0) {
        html += c;
        continue;
      }
      const mapped = state.analysis === "overview" || state.analysis === "vigenere" ? true : !!state.mapping[up];
      html += '<span class="' + (mapped ? "hit" : "unk") + '">' + g + "</span>";
    }
    host.innerHTML = html || "（无译文）";
  }

  function classifyIC(ic, n) {
    if (n < 20) return "样本偏短，判别仅供参考";
    if (ic >= 0.058) return "接近英文自然文本，倾向单表密码（凯撒 / 置换）";
    if (ic <= 0.045) return "接近随机，倾向多表或恩尼格玛";
    return "介于两者之间，建议同时查看周期 IC 与卡西斯基";
  }

  function refreshCrypto() {
    const cipher = currentCipher();
    const stats = E.computeLetterStats(cipher);
    $("ic-value").textContent = stats.ic.toFixed(4);
    $("ic-classify").textContent = classifyIC(stats.ic, stats.n);
    drawICGauge(stats.ic);
    drawFreqChart(cipher, state.caesarShift);
    $("caesar-shift-label").textContent = String(state.caesarShift);
    const rows = E.computeVigenerePeriodStats(cipher, 12);
    drawPeriodChart(rows);
    renderKasiski(cipher);
    renderPeriodSlices(rows);
    renderSubMap();
    renderDecoded();
    if (state.puzzle && state.puzzle.id === "enigma") {
      $("enigma-crib-box").innerHTML =
        "<p>明文片语提示：报文开头很可能是气象格式 <strong>WETTERVORHERSAGE</strong>（天气预报）。</p>" +
        "<p>完整日密钥在第三层提示中。也可先在模式一按提示装定机器后回译。</p>";
    } else {
      $("enigma-crib-box").innerHTML = "<p>载入档案丁后显示明文片语与日密钥线索。</p>";
    }
  }

  function pushUndo() {
    state.undoStack.push(JSON.stringify(state.mapping));
    if (state.undoStack.length > 80) state.undoStack.shift();
  }

  function bindCryptoControls() {
    $("crypto-cipher-input").addEventListener("input", refreshCrypto);
    $("analysis-tabs").addEventListener("click", (ev) => {
      const btn = ev.target.closest(".mini-tab");
      if (btn) setAnalysis(btn.dataset.analysis);
    });
    $("caesar-slider").addEventListener("input", (ev) => {
      state.caesarShift = Number(ev.target.value);
      state.mapping = E.mappingFromCaesarShift(state.caesarShift);
      refreshCrypto();
    });
    $("btn-caesar-auto").addEventListener("click", () => {
      const found = E.findBestCaesarShift(currentCipher());
      state.caesarShift = found.shift;
      $("caesar-slider").value = String(found.shift);
      state.mapping = E.mappingFromCaesarShift(found.shift);
      refreshCrypto();
    });
    $("btn-freq-suggest").addEventListener("click", () => {
      pushUndo();
      state.mapping = E.suggestMappingByFrequency(currentCipher());
      setAnalysis("substitution");
    });
    $("sub-map").addEventListener("input", (ev) => {
      const inp = ev.target;
      if (!inp.dataset.ciph) return;
      pushUndo();
      const v = (inp.value || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 1);
      state.mapping[inp.dataset.ciph] = v;
      inp.value = v;
      renderDecoded();
    });
    $("btn-sub-undo").addEventListener("click", () => {
      const prev = state.undoStack.pop();
      if (!prev) return;
      state.mapping = JSON.parse(prev);
      refreshCrypto();
    });
    $("btn-sub-reset").addEventListener("click", () => {
      pushUndo();
      state.mapping = E.identityMapping();
      refreshCrypto();
    });
    $("btn-vig-decrypt").addEventListener("click", refreshCrypto);
    $("btn-copy-work-cipher").addEventListener("click", () => copyText(currentCipher()));
    $("btn-copy-plain").addEventListener("click", () => copyText(currentPlainGuess()));
    $("btn-export-report").addEventListener("click", () => {
      const stats = E.computeLetterStats(currentCipher());
      const rows = E.computeVigenerePeriodStats(currentCipher(), 12);
      const best = rows.slice().sort((a, b) => b.avgIC - a.avgIC)[0];
      const report = [
        "=== CipherLab Enigma 古典密码破译分析报告 ===",
        "密文长度(字母): " + stats.n,
        "重合指数 IC: " + stats.ic.toFixed(4),
        "判别: " + classifyIC(stats.ic, stats.n),
        "最佳凯撒移位: " + E.findBestCaesarShift(currentCipher()).shift,
        "维吉尼亚最佳周期: k=" + best.k + " avgIC=" + best.avgIC.toFixed(4),
        "当前译文:",
        currentPlainGuess(),
      ].join("\n");
      copyText(report);
      $("hint-output").textContent = "分析报告已复制到剪贴板。";
    });
    $("btn-hint").addEventListener("click", () => {
      if (!state.puzzle) {
        $("hint-output").textContent = "请先从左侧载入一份悬案。";
        return;
      }
      const hints = state.puzzle.hints;
      if (state.hintLevel < hints.length) {
        $("hint-output").textContent = "提示 " + (state.hintLevel + 1) + " / " + hints.length + " ： " + hints[state.hintLevel];
        state.hintLevel += 1;
      } else {
        $("hint-output").textContent = "提示已全部给出。";
      }
    });
    $("btn-check-answer").addEventListener("click", () => {
      const submitted = ($("answer-input").value || "").trim();
      const guess = E.normalizeLetters(submitted || currentPlainGuess());
      const modal = $("answer-modal");
      modal.hidden = false;
      if (!state.puzzle) {
        $("answer-modal-title").textContent = "尚未选择悬案";
        $("answer-modal-body").textContent = "请先载入档案，再提交当前译文进行校验。也可把还原后的明文与档案答案人工对照。当前还原字母数：" + guess.length;
        return;
      }
      const ans = E.normalizeLetters(state.puzzle.answer);
      const ok = guess === ans;
      $("answer-modal-title").textContent = ok ? "校验通过" : "尚未完全吻合";
      $("answer-modal-body").textContent = ok
        ? "译文与档案明文完全一致。布莱切利园今晚可以准时发出警报。"
        : "当前还原与标准答案仍有差异。已匹配前缀长度 " + commonPrefix(guess, ans) + " / " + ans.length + "。可继续使用提示与频率工具。";
    });
    $("btn-close-modal").addEventListener("click", () => {
      $("answer-modal").hidden = true;
    });
    $("btn-send-to-enigma").addEventListener("click", () => {
      const p = PUZZLES.find((x) => x.id === "enigma");
      setMode("enigma");
      applyConfig(p.enigma);
      $("mode1-intercept-plain").textContent = "已装定档案丁日密钥。可将密文送入机器或使用批量加密回译。";
      $("batch-input").value = p.cipher;
      $("batch-drawer").hidden = false;
    });
  }

  function commonPrefix(a, b) {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return i;
  }

  function bindGlobal() {
    $("tab-enigma").addEventListener("click", () => setMode("enigma"));
    $("tab-crypto").addEventListener("click", () => setMode("crypto"));
    window.addEventListener("keydown", (ev) => {
      if (state.mode !== "enigma") return;
      if (ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA" || ev.target.tagName === "SELECT")) return;
      const ch = ev.key.toUpperCase();
      if (E.idxOf(ch) >= 0 && ch.length === 1) {
        ev.preventDefault();
        pressKey(ch);
      }
    });
    window.addEventListener("resize", () => drawCables());
  }

  function boot() {
    renderRotorSlots();
    renderLamps();
    renderKeyboard();
    renderPlugboard();
    drawCircuit(null);
    updateTapes();
    renderCases();
    bindEnigmaControls();
    bindCryptoControls();
    bindGlobal();
    $("crypto-cipher-input").value = PUZZLES[0].cipher;
    loadPuzzle("caesar");
    setMode("enigma");
    setTimeout(drawCables, 50);

    window.__CIPHERLAB__ = {
      getEnigmaState() {
        return {
          cfg: cloneCfg(state.cfg),
          plainTape: state.plainTape,
          cipherTape: state.cipherTape,
          lastTrace: state.lastTrace,
          plugs: state.cfg.plugs.map((p) => p.slice()),
        };
      },
      pressKey,
      setMode,
      loadPuzzle,
      getCryptoState() {
        return {
          puzzle: state.puzzle && state.puzzle.id,
          ic: E.indexOfCoincidence(currentCipher()),
          caesarShift: state.caesarShift,
          mapping: Object.assign({}, state.mapping),
          guess: currentPlainGuess(),
        };
      },
      engine: E,
      puzzles: PUZZLES,
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
