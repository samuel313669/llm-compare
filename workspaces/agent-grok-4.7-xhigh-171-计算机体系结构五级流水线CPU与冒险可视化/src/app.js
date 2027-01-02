(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const PRESET_ORDER = ["raw", "loaduse", "branch", "loop"];

  const state = {
    presetId: "raw",
    source: "",
    assembled: null,
    cpu: null,
    baseline: null,
    running: false,
    timer: null,
    hz: 2,
    inspecting: false
  };

  function hex(n) {
    return "0x" + ((n >>> 0).toString(16).padStart(8, "0"));
  }

  function alias(i) {
    return PipeSim.REG_ALIASES[i] || "";
  }

  function slotText(slot) {
    if (!slot || (!slot.valid && !slot.dynId)) return "—";
    if (slot.bubble || !slot.valid) return "bubble";
    return slot.inst ? slot.inst.text : "—";
  }

  function ctrlBits(slot) {
    if (!slot || !slot.valid) return "—";
    const c = slot.ctrl;
    return [
      c.regWrite ? "RegW" : "·",
      c.memRead ? "MemR" : "·",
      c.memWrite ? "MemW" : "·",
      c.aluSrc ? "Imm" : "Rs2",
      c.branch ? "Br" : c.jump ? "Jmp" : "·"
    ].join(" ");
  }

  function loadProgram(source, presetId, dmem, prestep) {
    stopRun();
    const assembled = PipeSim.assemble(source);
    $("asm-status").className = "asm-status" + (assembled.ok ? "" : " err");
    if (!assembled.ok) {
      $("asm-status").textContent = assembled.errors.join("\n");
      return false;
    }
    $("asm-status").textContent = "汇编成功 · " + assembled.instructions.length + " 条指令 · 标签 " +
      Object.keys(assembled.labels).length + " 个";
    state.source = source;
    state.presetId = presetId || "";
    state.assembled = assembled;
    state.dmemInit = dmem || {};
    const fwd = $("sw-forward").checked;
    const pred = $("sw-predict").checked ? "2bit" : "static";
    state.cpu = new PipeSim.PipelineCPU({
      instructions: assembled.instructions,
      dmem: state.dmemInit,
      forwarding: fwd,
      predictorMode: pred,
      source: source
    });
    state.baseline = PipeSim.baselineKPI(assembled, state.dmemInit);
    const n = prestep == null ? 8 : prestep;
    for (let i = 0; i < n && !state.cpu.halted; i++) state.cpu.step();
    state.inspecting = false;
    renderAll();
    return true;
  }

  function currentPreset() {
    return PipeSim.PRESETS[state.presetId] || PipeSim.PRESETS.raw;
  }

  function applyPreset(id, prestep) {
    const p = PipeSim.PRESETS[id];
    $("preset-select").value = id;
    $("asm-editor").value = p.source;
    $("preset-blurb").textContent = p.blurb;
    $("chip-preset").textContent = p.name;
    loadProgram(p.source, id, p.dmem, prestep);
  }

  function resetProgram() {
    if (!state.assembled) return;
    loadProgram(state.source, state.presetId, state.dmemInit, 8);
  }

  function stepOnce() {
    if (!state.cpu) return;
    state.cpu.step();
    state.inspecting = state.cpu.cycle < state.cpu.liveCycle;
    renderAll();
    if (state.cpu.halted && state.cpu.cycle >= state.cpu.liveCycle) stopRun();
  }

  function stepBack() {
    if (!state.cpu) return;
    stopRun();
    state.cpu.stepBack();
    state.inspecting = state.cpu.cycle < state.cpu.liveCycle;
    renderAll();
  }

  function gotoCycle(n) {
    if (!state.cpu) return;
    stopRun();
    state.cpu.gotoCycle(n);
    state.inspecting = state.cpu.cycle < state.cpu.liveCycle;
    renderAll();
  }

  function tickDelay() {
    return Math.max(50, Math.round(1000 / state.hz));
  }

  function startRun() {
    if (!state.cpu || state.running) return;
    if (state.cpu.halted && state.cpu.cycle >= state.cpu.liveCycle) return;
    state.running = true;
    $("btn-run").textContent = "暂停";
    const loop = () => {
      if (!state.running) return;
      stepOnce();
      if (state.running && !(state.cpu.halted && state.cpu.cycle >= state.cpu.liveCycle)) {
        state.timer = setTimeout(loop, tickDelay());
      } else {
        stopRun();
      }
    };
    state.timer = setTimeout(loop, tickDelay());
    renderChrome();
  }

  function stopRun() {
    state.running = false;
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    if ($("btn-run")) $("btn-run").textContent = "运行";
  }

  function toggleRun() {
    if (state.running) stopRun();
    else startRun();
    renderChrome();
  }

  function onSwitchChange() {
    if (!state.assembled) return;
    const keep = $("asm-editor").value;
    loadProgram(keep, state.presetId, state.dmemInit, 8);
  }

  function renderChrome() {
    const cpu = state.cpu;
    if (!cpu) return;
    $("chip-cycle").textContent = "CC" + cpu.cycle + (state.inspecting ? " · 回溯" : "");
    $("chip-state").textContent = state.running ? "运行中" : (cpu.halted && cpu.cycle >= cpu.liveCycle ? "已停机" : "暂停");
    const hz = state.hazardText();
    $("chip-hazard").textContent = hz.text;
    $("chip-hazard").className = "chip " + hz.cls;
    $("btn-run").textContent = state.running ? "暂停" : "运行";
    $("freq-label").textContent = state.hz.toFixed(1) + " Hz";
    const fwd = $("sw-forward").checked;
    const pred = $("sw-predict").checked;
    $("switch-hint").textContent = "当前：" + (fwd ? "前递开启" : "前递关闭") + " · " +
      (pred ? "2-bit 动态预测" : "静态预测不跳转") + "。切换开关将按新微架构重新仿真。";
    $("pred-mode").textContent = pred ? "2-bit 饱和计数器动态预测" : "静态 · 总是预测不跳转";
  }

  state.hazardText = function () {
    const h = state.cpu && state.cpu.hazard;
    if (!h) return { text: "无冒险", cls: "ok" };
    if (h.flush) return { text: "冲刷误取", cls: "bad" };
    if (h.loadUse) return { text: "Load-Use 停顿", cls: "warn" };
    if (h.stall) return { text: "RAW 停顿", cls: "warn" };
    if (h.forwardA || h.forwardB || h.storeForward) return { text: "旁路前递", cls: "ok" };
    return { text: "无冒险", cls: "ok" };
  };

  function renderKPI() {
    const cpu = state.cpu;
    const k = cpu.getKPI();
    $("kpi-inst").textContent = String(k.completed);
    $("kpi-cycle").textContent = String(k.cycles);
    $("kpi-cpi").textContent = k.completed ? k.cpi.toFixed(2) : "0.00";
    $("kpi-ipc").textContent = k.cycles ? k.ipc.toFixed(2) : "0.00";
    $("kpi-stall").textContent = String(k.stalls);
    $("kpi-flush").textContent = String(k.flushes);
    $("kpi-fwd").textContent = String(k.forwards);
    $("kpi-acc").textContent = k.branches ? (k.predAccuracy * 100).toFixed(1) + "%" : "—";
    const base = state.baseline;
    if (base && base.cpi > 0 && k.completed) {
      const drop = ((base.cpi - k.cpi) / base.cpi) * 100;
      $("kpi-base").textContent = "相对无前递 + 静态预测基准 CPI " + base.cpi.toFixed(2) +
        " → 当前 " + k.cpi.toFixed(2) + "，降幅 " + drop.toFixed(1) + "%";
    } else {
      $("kpi-base").textContent = "相对无前递 + 静态预测基准：CPI 降幅 —";
    }
  }

  function renderRegs() {
    const cpu = state.cpu;
    const box = $("reg-file");
    const hot = cpu.lastWb ? cpu.lastWb.rd : -1;
    let html = "";
    for (let i = 0; i < 32; i++) {
      const cls = "reg" + (i === 0 ? " zero" : "") + (i === hot ? " hot" : "");
      html += '<div class="' + cls + '" data-reg="' + i + '"><span class="nm">x' + i +
        " " + alias(i) + '</span><span>' + (cpu.regs[i] | 0) + "</span></div>";
    }
    box.innerHTML = html;
    if (cpu.lastWb) {
      $("wb-delta").textContent = "写回 x" + cpu.lastWb.rd + " (" + alias(cpu.lastWb.rd) + ")  " +
        cpu.lastWb.oldVal + " → " + cpu.lastWb.newVal + "  ·  " + cpu.lastWb.text;
    } else {
      $("wb-delta").textContent = "写回：本拍无寄存器更新";
    }
  }

  function renderMem() {
    const cpu = state.cpu;
    const box = $("dmem");
    let html = "";
    for (let i = 0; i < 16; i++) {
      const addr = i * 4;
      let cls = "memc";
      if (cpu.lastMem && cpu.lastMem.addr === addr) cls += cpu.lastMem.type === "write" ? " wr" : " rd";
      html += '<div class="' + cls + '"><b>[' + addr + "]</b>" + (cpu.dmem[i] | 0) + "</div>";
    }
    box.innerHTML = html;
  }

  function stageClass(slot, name) {
    if (!slot) return "";
    if (state.cpu.hazard.flush && (name === "IF" || name === "ID")) return "flush";
    if (state.cpu.hazard.stall && (name === "IF" || name === "ID")) return "stall";
    if (slot.bubble || !slot.valid) return "bubble";
    return "live";
  }

  function card(x, y, w, h, title, lines, tone) {
    const fill = tone === "flush" ? "#3a1520" : tone === "stall" ? "#2a2416" : tone === "bubble" ? "#121826" : "#13203a";
    const stroke = tone === "flush" ? "#ef4444" : tone === "stall" ? "#f59e0b" : tone === "live" ? "#3ee0ff" : "#314564";
    let t = '<g transform="translate(' + x + "," + y + ')">';
    t += '<rect width="' + w + '" height="' + h + '" rx="8" fill="' + fill + '" stroke="' + stroke + '" />';
    t += '<text x="8" y="16" fill="#8ea0c0" font-size="10" font-family="Segoe UI, sans-serif">' + title + "</text>";
    lines.forEach((ln, i) => {
      t += '<text x="8" y="' + (34 + i * 15) + '" fill="#e8eefc" font-size="12" font-family="Consolas, monospace">' +
        escapeXml(ln) + "</text>";
    });
    t += "</g>";
    return t;
  }

  function escapeXml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderDatapath() {
    const cpu = state.cpu;
    const ifS = cpu.ifSlot && (cpu.ifSlot.valid || cpu.ifSlot.hold) ? cpu.ifSlot : { valid: false, bubble: true, pc: cpu.pc };
    const idS = cpu.if_id;
    const exS = cpu.id_ex;
    const memS = cpu.ex_mem;
    const wbS = cpu.mem_wb;
    const h = cpu.hazard;
    const fwdA = h.forwardA;
    const fwdB = h.forwardB;

    const w = 1520, ht = 640;
    let s = '<svg id="datapath-svg" viewBox="0 0 ' + w + " " + ht + '" xmlns="http://www.w3.org/2000/svg">';
    s += "<defs>";
    s += '<filter id="glow"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    s += '<marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#7dd3fc"/></marker>';
    s += '<marker id="arrHot" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#3ee0ff"/></marker>';
    s += "</defs>";

    s += '<text x="20" y="24" fill="#8ea0c0" font-size="12">教材级五级流水：取指 IF · 译码 ID · 执行 EX · 访存 MEM · 写回 WB</text>';

    // stage banners
    const banners = [
      [20, "IF 取指", "#3b82f6"],
      [250, "ID 译码", "#8b5cf6"],
      [560, "EX 执行", "#f59e0b"],
      [900, "MEM 访存", "#10b981"],
      [1180, "WB 写回", "#f43f5e"]
    ];
    banners.forEach((b) => {
      s += '<rect x="' + b[0] + '" y="36" width="200" height="8" rx="4" fill="' + b[2] + '" opacity="0.85"/>';
      s += '<text x="' + b[0] + '" y="58" fill="' + b[2] + '" font-size="12">' + b[1] + "</text>";
    });

    // PC
    const pcTone = h.freezePC ? "stall" : "live";
    s += card(20, 80, 88, 78, "PC", [hex(cpu.pc), h.freezePC ? "冻结" : "运行"], pcTone);

    // IMEM
    s += '<g id="imem" transform="translate(124,72)">';
    s += '<rect width="156" height="214" rx="8" fill="#13203a" stroke="#3b82f6"/>';
    s += '<text x="8" y="16" fill="#8ea0c0" font-size="10">指令存储器</text>';
    const prog = state.assembled.instructions;
    const start = Math.max(0, Math.min(Math.max(0, prog.length - 8), ((((cpu.ifSlot && cpu.ifSlot.valid) ? cpu.ifSlot.pc : cpu.pc) / 4) | 0) - 2));
    for (let i = 0; i < 8; i++) {
      const idx = start + i;
      if (idx >= prog.length) break;
      const inst = prog[idx];
      const on = cpu.ifSlot && cpu.ifSlot.valid && cpu.ifSlot.pc === inst.pc;
      s += '<rect x="6" y="' + (24 + i * 23) + '" width="144" height="21" rx="4" fill="' + (on ? "#1d4ed8" : "#0d1730") + '"/>';
      s += '<text x="10" y="' + (38 + i * 23) + '" fill="#e8eefc" font-size="10" font-family="Consolas, monospace">' +
        escapeXml(String(inst.pc).padStart(2, "0") + " " + inst.text.replace(/\s+/g, " ").slice(0, 18)) + "</text>";
    }
    s += "</g>";

    // IF/ID
    s += card(296, 72, 176, 168, "IF/ID", [
      slotText(idS).slice(0, 20),
      "PC " + (idS.valid ? hex(idS.pc) : "—"),
      "rs1 " + (idS.valid ? ("x" + idS.rs1 + "=" + idS.rs1Val) : "—"),
      "rs2 " + (idS.valid ? ("x" + idS.rs2 + "=" + idS.rs2Val) : "—"),
      ctrlBits(idS),
      h.freezeIFID ? "保持 / 冻结" : (idS.valid ? "锁存有效" : "气泡")
    ], stageClass(idS, "ID"));

    // REGFILE compact
    s += '<g id="regfile-mini" transform="translate(488,72)">';
    s += '<rect width="150" height="214" rx="8" fill="#13203a" stroke="#8b5cf6"/>';
    s += '<text x="8" y="16" fill="#8ea0c0" font-size="10">寄存器堆</text>';
    for (let i = 0; i < 16; i++) {
      const hot = cpu.lastWb && cpu.lastWb.rd === i;
      s += '<text x="8" y="' + (34 + i * 11) + '" fill="' + (hot ? "#ffbf47" : "#dbe7ff") +
        '" font-size="10" font-family="Consolas, monospace">x' + i + " " + (cpu.regs[i] | 0) + "</text>";
      const j = i + 16;
      const hot2 = cpu.lastWb && cpu.lastWb.rd === j;
      s += '<text x="78" y="' + (34 + i * 11) + '" fill="' + (hot2 ? "#ffbf47" : "#dbe7ff") +
        '" font-size="10" font-family="Consolas, monospace">x' + j + " " + (cpu.regs[j] | 0) + "</text>";
    }
    s += "</g>";

    // ID/EX
    s += card(654, 72, 176, 168, "ID/EX", [
      slotText(exS).slice(0, 20),
      "PC " + (exS.valid ? hex(exS.pc) : "—"),
      "A " + (exS.valid ? exS.rs1Val : "—") + "  B " + (exS.valid ? exS.rs2Val : "—"),
      "rd x" + (exS.valid ? exS.rd : "—") + "  imm " + (exS.valid ? exS.imm : "—"),
      ctrlBits(exS)
    ], stageClass(exS, "EX"));

    // ALU + comparator
    const aluTone = exS.valid ? "live" : "bubble";
    s += card(846, 72, 158, 132, "ALU / 分支比较器", [
      exS.valid ? ("ALU " + (exS.aluOut | 0)) : "ALU —",
      exS.valid && exS.isControl ? ("比较 " + (exS.actualTaken ? "成立" : "不成立")) : "比较 —",
      fwdA ? ("前递A x" + fwdA.reg) : "A 来自 ID/EX",
      fwdB ? ("前递B x" + fwdB.reg) : "B 来自 ID/EX"
    ], aluTone);

    // EX/MEM
    s += card(1020, 72, 168, 168, "EX/MEM", [
      slotText(memS).slice(0, 20),
      "ALU " + (memS.valid ? memS.aluOut : "—"),
      "store " + (memS.valid ? memS.storeVal : "—"),
      "rd x" + (memS.valid ? memS.rd : "—"),
      ctrlBits(memS)
    ], stageClass(memS, "MEM"));

    // DMEM
    s += '<g id="dmem-mini" transform="translate(1204,72)">';
    s += '<rect width="130" height="168" rx="8" fill="#13203a" stroke="#10b981"/>';
    s += '<text x="8" y="16" fill="#8ea0c0" font-size="10">数据存储器</text>';
    const focus = cpu.lastMem ? (cpu.lastMem.addr >>> 2) : 0;
    for (let i = 0; i < 6; i++) {
      const idx = Math.max(0, focus - 1) + i;
      if (idx >= cpu.dmem.length) break;
      const on = cpu.lastMem && (cpu.lastMem.addr >>> 2) === idx;
      s += '<text x="8" y="' + (36 + i * 16) + '" fill="' + (on ? "#3ee0a0" : "#dbe7ff") +
        '" font-size="11" font-family="Consolas, monospace">[' + (idx * 4) + "] " + (cpu.dmem[idx] | 0) + "</text>";
    }
    s += "</g>";

    // MEM/WB
    s += card(1350, 72, 150, 168, "MEM/WB", [
      slotText(wbS).slice(0, 16),
      "WB " + (wbS.valid ? cpu.wbValueOf(wbS) : "—"),
      "rd x" + (wbS.valid ? wbS.rd : "—"),
      ctrlBits(wbS)
    ], stageClass(wbS, "WB"));

    // main wires
    function wire(x1, y1, x2, y2) {
      return '<path d="M' + x1 + " " + y1 + " L" + x2 + " " + y2 + '" stroke="#4b6288" stroke-width="2" fill="none" marker-end="url(#arr)"/>';
    }
    s += wire(108, 118, 124, 118);
    s += wire(280, 150, 296, 150);
    s += wire(472, 150, 488, 150);
    s += wire(638, 150, 654, 150);
    s += wire(830, 150, 846, 150);
    s += wire(1004, 150, 1020, 150);
    s += wire(1188, 150, 1204, 150);
    s += wire(1334, 150, 1350, 150);

    // WB back to regfile
    s += '<path d="M1424 240 L1424 312 L563 312 L563 286" stroke="#f43f5e" stroke-width="2" fill="none" marker-end="url(#arr)"/>';
    s += '<text x="900" y="306" fill="#f43f5e" font-size="11">写回寄存器堆</text>';

    // forwarding wires
    const aHot = !!fwdA;
    const bHot = !!fwdB;
    const exmemHot = (fwdA && fwdA.from === "EX/MEM") || (fwdB && fwdB.from === "EX/MEM");
    const memwbHot = (fwdA && fwdA.from === "MEM/WB") || (fwdB && fwdB.from === "MEM/WB");
    s += '<path id="fwd-exmem" d="M1104 240 C1104 368, 920 368, 920 204" stroke="' + (exmemHot ? "#3ee0ff" : "#35506e") +
      '" stroke-width="' + (exmemHot ? 3.4 : 1.6) + '" fill="none" marker-end="url(#' + (exmemHot ? "arrHot" : "arr") + ')"' +
      (exmemHot ? ' filter="url(#glow)"' : "") + "/>";
    s += '<path id="fwd-memwb" d="M1424 240 C1424 408, 880 408, 880 204" stroke="' + (memwbHot ? "#3ee0ff" : "#35506e") +
      '" stroke-width="' + (memwbHot ? 3.4 : 1.6) +
      '" fill="none" marker-end="url(#' + (memwbHot ? "arrHot" : "arr") + ')"' +
      (memwbHot ? ' filter="url(#glow)"' : "") + "/>";
    s += '<text x="940" y="360" fill="#7dd3fc" font-size="11">EX/MEM 前递' +
      (fwdA && fwdA.from === "EX/MEM" ? "  x" + fwdA.reg : "") +
      (fwdB && fwdB.from === "EX/MEM" ? "  x" + fwdB.reg : "") + "</text>";
    s += '<text x="940" y="400" fill="#7dd3fc" font-size="11">MEM/WB 前递' +
      (fwdA && fwdA.from === "MEM/WB" ? "  x" + fwdA.reg : "") +
      (fwdB && fwdB.from === "MEM/WB" ? "  x" + fwdB.reg : "") + "</text>";

    // hazard unit
    const huTone = h.flush ? "#ef4444" : h.stall ? "#f59e0b" : "#3ee0a0";
    s += '<g id="hazard-unit" transform="translate(20,448)">';
    s += '<rect width="1480" height="172" rx="10" fill="#10192c" stroke="' + huTone + '"/>';
    s += '<text x="16" y="24" fill="#e8eefc" font-size="13">冒险检测与停顿 / 冲刷单元</text>';
    s += '<text x="16" y="48" fill="' + huTone + '" font-size="12">' + escapeXml(h.reason || "本拍无数据冒险、无控制冲刷") + "</text>";
    const leds = [
      [16, "冻结 PC", h.freezePC],
      [140, "冻结 IF/ID", h.freezeIFID],
      [280, "注入气泡", h.bubbleEX],
      [420, "Load-Use", h.loadUse],
      [540, "RAW 停顿", h.raw],
      [660, "冲刷", h.flush],
      [760, "前递 A", !!h.forwardA],
      [860, "前递 B", !!h.forwardB]
    ];
    leds.forEach((L) => {
      s += '<circle cx="' + (L[0] + 8) + '" cy="78" r="6" fill="' + (L[2] ? huTone : "#243352") + '"/>';
      s += '<text x="' + (L[0] + 20) + '" y="82" fill="#c9d6ef" font-size="11">' + L[1] + "</text>";
    });
    s += '<text x="16" y="112" fill="#8ea0c0" font-size="11">IF ' + escapeXml(slotText(cpu.ifSlot).slice(0, 18)) +
      "   ID " + escapeXml(slotText(idS).slice(0, 18)) +
      "   EX " + escapeXml(slotText(exS).slice(0, 18)) + "</text>";
    s += '<text x="16" y="130" fill="#8ea0c0" font-size="11">MEM ' + escapeXml(slotText(memS).slice(0, 18)) +
      "   WB " + escapeXml(slotText(wbS).slice(0, 18)) +
      "   预测 " + (cpu.predictorMode === "2bit" ? "2-bit" : "静态不跳") +
      "   前递 " + (cpu.forwarding ? "开" : "关") + "</text>";
    s += '<text x="16" y="148" fill="#8ea0c0" font-size="11">IF 取指 ' + hex((cpu.ifSlot && cpu.ifSlot.pc) || cpu.pc) +
      "   下一 PC " + hex(cpu.pc) +
      (cpu.lastPred ? ("   最近分支 PC=" + cpu.lastPred.pc + " " + (cpu.lastPred.correct ? "命中" : "失误") +
        " " + cpu.lastPred.beforeName + "→" + cpu.lastPred.afterName) : "") + "</text>";
    s += "</g>";

    s += "</svg>";
    $("datapath").innerHTML = s;
  }

  function findStageCell(rowEl, cycle, stage) {
    if (!rowEl) return null;
    const cells = rowEl.querySelectorAll("td[data-cycle='" + cycle + "'] .cell");
    for (let i = 0; i < cells.length; i++) {
      if (cells[i].classList.contains(stage) || cells[i].textContent === stage) return cells[i];
    }
    return rowEl.querySelector("td[data-cycle='" + cycle + "']");
  }

  function drawGanttForwards() {
    const cpu = state.cpu;
    const host = $("gantt");
    const inner = host.querySelector(".gantt-inner");
    if (!inner) return;
    const old = inner.querySelector(".gantt-fwd");
    if (old) old.remove();
    if (!cpu.forwarding) return;
    const ev = cpu.forwardEvents.filter((e) => e.cycle <= cpu.cycle && (e.toStage === "EX" || e.toStage === "MEM"));
    if (!ev.length) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("gantt-fwd");
    svg.setAttribute("width", String(inner.scrollWidth));
    svg.setAttribute("height", String(inner.scrollHeight));
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
        defs.innerHTML = '<marker id="ganttArr" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path class="gantt-arrhead" d="M0,0 L6,3 L0,6 Z" fill="#3ee0ff"/></marker>';
    svg.appendChild(defs);
    const box = inner.getBoundingClientRect();
    ev.forEach((e) => {
      const fromRow = inner.querySelector('tr[data-dyn="' + e.fromDynId + '"]');
      const toRow = inner.querySelector('tr[data-dyn="' + e.toDynId + '"]');
      const fromCell = findStageCell(fromRow, e.cycle, e.fromStage);
      const toCell = findStageCell(toRow, e.cycle, e.toStage);
      if (!fromCell || !toCell) return;
      const a = fromCell.getBoundingClientRect();
      const b = toCell.getBoundingClientRect();
      const x1 = a.right - 2 - box.left + host.scrollLeft;
      const y1 = a.top + a.height / 2 - box.top + host.scrollTop;
      const x2 = b.right - 2 - box.left + host.scrollLeft;
      const y2 = b.top + b.height / 2 - box.top + host.scrollTop;
      const mid = Math.max(x1, x2) + 16;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M" + x1 + " " + y1 + " C " + mid + " " + y1 + ", " + mid + " " + y2 + ", " + x2 + " " + y2);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "#3ee0ff");
      path.setAttribute("stroke-width", e.cycle === cpu.cycle ? "2.4" : "1.8");
      path.setAttribute("marker-end", "url(#ganttArr)");
      path.setAttribute("opacity", e.cycle === cpu.cycle ? "1" : "0.7");
      svg.appendChild(path);
    });
    inner.appendChild(svg);
  }

  function renderGantt() {
    const cpu = state.cpu;
    const maxC = Math.max(cpu.liveCycle, cpu.cycle, 1);
    const rows = cpu.ganttRows;
    let html = '<div class="gantt-inner"><table><thead><tr><th class="lab">动态指令 \\ 周期</th>';
    for (let c = 1; c <= maxC; c++) {
      html += '<th data-cycle="' + c + '" class="' + (c === cpu.cycle ? "now" : "") + '">CC' + c + "</th>";
    }
    html += "</tr></thead><tbody>";
    rows.forEach((row) => {
      html += '<tr data-dyn="' + row.dynId + '" class="' + (row.flushed ? "flushed" : "") + (row.kind === "bubble" ? " bubble" : "") + '">';
      html += '<td class="lab" title="' + escapeXml(row.text) + '">' +
        (row.kind === "bubble" ? "bubble" : escapeXml(row.text)) + "</td>";
      for (let c = 1; c <= maxC; c++) {
        const st = row.cells[c] || "";
        html += '<td data-cycle="' + c + '" class="' + (c === cpu.cycle ? "now" : "") + '">' +
          (st ? '<div class="cell ' + st + '">' + st + "</div>" : "") + "</td>";
      }
      html += "</tr>";
    });
    html += "</tbody></table></div>";
    $("gantt").innerHTML = html;
    $("gantt").querySelectorAll("[data-cycle]").forEach((el) => {
      el.addEventListener("click", () => gotoCycle(parseInt(el.getAttribute("data-cycle"), 10)));
    });
    drawGanttForwards();
  }

  function renderPred() {
    const cpu = state.cpu;
    const last = cpu.lastPred;
    const activePc = last ? last.pc : null;
    const st = activePc != null ? (cpu.pht[activePc] == null ? 1 : cpu.pht[activePc]) : 1;
    const names = PipeSim.PRED_NAMES;
    const xs = [36, 108, 180, 252];
    let svg = '<svg id="pred-fsm-svg" viewBox="0 0 300 118">';
    svg += '<defs><marker id="fsmArr" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#8ea0c0"/></marker>';
    svg += '<marker id="fsmArrHot" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#ffbf47"/></marker></defs>';
    svg += '<text x="8" y="14" fill="#8ea0c0" font-size="10">T 向右增强跳转 · NT 向左回到不跳</text>';
    for (let i = 0; i < 3; i++) {
      const hotT = last && last.before === i && last.after === i + 1;
      const hotN = last && last.before === i + 1 && last.after === i;
      svg += '<path class="fsm-arr' + (hotT ? " hot" : "") + '" marker-end="url(#' + (hotT ? "fsmArrHot" : "fsmArr") +
        ')" d="M' + (xs[i] + 28) + " 42 L" + (xs[i + 1] - 28) + ' 42"/>';
      svg += '<path class="fsm-arr' + (hotN ? " hot" : "") + '" marker-end="url(#' + (hotN ? "fsmArrHot" : "fsmArr") +
        ')" d="M' + (xs[i + 1] - 28) + " 78 L" + (xs[i] + 28) + ' 78"/>';
    }
    const hotStayT = last && last.before === 3 && last.after === 3;
    const hotStayN = last && last.before === 0 && last.after === 0;
    svg += '<path class="fsm-arr' + (hotStayT ? " hot" : "") + '" d="M268 36 c 16 -16 28 8 8 12"/>';
    svg += '<path class="fsm-arr' + (hotStayN ? " hot" : "") + '" d="M20 84 c -16 16 -28 -8 -8 -12"/>';
    names.forEach((nm, i) => {
      svg += '<g transform="translate(' + (xs[i] - 28) + ',46)">';
      svg += '<rect class="fsm-node' + (i === st && cpu.predictorMode === "2bit" ? " on" : "") +
        '" width="56" height="28" rx="8"/>';
      svg += '<text x="28" y="18" text-anchor="middle" fill="#e8eefc" font-size="10">' + nm + "</text></g>";
    });
    svg += '<text x="70" y="38" fill="#3ee0a0" font-size="9">T</text>';
    svg += '<text x="70" y="96" fill="#ff8b98" font-size="9">NT</text>';
    svg += "</svg>";
    $("pred-fsm").innerHTML = svg;

    const pcs = Object.keys(cpu.pht).map((k) => parseInt(k, 10)).sort((a, b) => a - b);
    let tb = "<table><thead><tr><th>分支PC</th><th>状态</th><th>BTB</th><th>最近</th></tr></thead><tbody>";
    if (!pcs.length) tb += '<tr><td colspan="4">尚无分支记录</td></tr>';
    pcs.forEach((pc) => {
      const rec = [...cpu.predHistory].reverse().find((r) => r.pc === pc);
      tb += "<tr><td>" + pc + "</td><td>" + names[cpu.pht[pc]] + "</td><td>" +
        (cpu.btb[pc] ? cpu.btb[pc].target : "—") + '</td><td class="' +
        (rec ? (rec.correct ? "hit" : "miss") : "") + '">' +
        (rec ? (rec.correct ? "命中" : "失误") : "—") + "</td></tr>";
    });
    tb += "</tbody></table>";
    $("pred-table").innerHTML = tb;
  }

  function renderAll() {
    if (!state.cpu) return;
    renderChrome();
    renderKPI();
    renderRegs();
    renderMem();
    renderDatapath();
    renderGantt();
    renderPred();
  }

  function bind() {
    $("btn-run").addEventListener("click", toggleRun);
    $("btn-step").addEventListener("click", () => { stopRun(); stepOnce(); });
    $("btn-back").addEventListener("click", stepBack);
    $("btn-reset").addEventListener("click", resetProgram);
    $("clk-slider").addEventListener("input", () => {
      state.hz = parseInt($("clk-slider").value, 10) / 2;
      $("freq-label").textContent = state.hz.toFixed(1) + " Hz";
    });
    $("sw-forward").addEventListener("change", onSwitchChange);
    $("sw-predict").addEventListener("change", onSwitchChange);
    $("preset-select").addEventListener("change", () => applyPreset($("preset-select").value, 8));
    $("btn-assemble").addEventListener("click", () => {
      loadProgram($("asm-editor").value, state.presetId, state.dmemInit, 0);
    });
    state.hz = parseInt($("clk-slider").value, 10) / 2;
  }

  function boot() {
    bind();
    applyPreset("raw", 8);
    window.__PIPESIM__ = {
      state: state,
      getState: () => state.cpu.captureSnapshot(),
      getKPI: () => state.cpu.getKPI(),
      step: stepOnce,
      stepBack: stepBack,
      reset: resetProgram,
      gotoCycle: gotoCycle,
      loadPreset: (id) => applyPreset(id, 8),
      assembleAndLoad: (src) => loadProgram(src, state.presetId, state.dmemInit, 0),
      setForwarding: (on) => { $("sw-forward").checked = !!on; onSwitchChange(); },
      setPredictor: (on) => { $("sw-predict").checked = !!on; onSwitchChange(); },
      run: startRun,
      pause: stopRun,
      render: renderAll,
      runUntilHalt: () => {
        stopRun();
        state.cpu.runUntilHalt();
        state.inspecting = false;
        renderAll();
      },
      cpu: () => state.cpu
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
