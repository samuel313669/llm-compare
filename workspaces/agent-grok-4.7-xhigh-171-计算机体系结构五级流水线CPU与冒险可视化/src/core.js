/* RISC-V PipeSim — assembler + cycle-accurate 5-stage pipeline kernel */
(function (root) {
  "use strict";

  const ABI = {
    zero: 0, ra: 1, sp: 2, gp: 3, tp: 4,
    t0: 5, t1: 6, t2: 7,
    s0: 8, fp: 8, s1: 9,
    a0: 10, a1: 11, a2: 12, a3: 13, a4: 14, a5: 15, a6: 16, a7: 17,
    s2: 18, s3: 19, s4: 20, s5: 21, s6: 22, s7: 23, s8: 24, s9: 25,
    s10: 26, s11: 27, t3: 28, t4: 29, t5: 30, t6: 31
  };

  const REG_ALIASES = [
    "zero", "ra", "sp", "gp", "tp", "t0", "t1", "t2",
    "s0", "s1", "a0", "a1", "a2", "a3", "a4", "a5",
    "a6", "a7", "s2", "s3", "s4", "s5", "s6", "s7",
    "s8", "s9", "s10", "s11", "t3", "t4", "t5", "t6"
  ];

  const PRED_NAMES = ["强不跳", "弱不跳", "弱跳", "强跳"];
  const DMEM_WORDS = 64;
  const MAX_CYCLES = 20000;

  const PRESETS = {
    raw: {
      id: "raw",
      name: "RAW 数据冒险",
      blurb: "连续写后读算术链：关闭前递会出现大量停顿，开启后零停顿直通。",
      dmem: {},
      source:
        "# RAW 数据冒险：连续写后读\n" +
        "    addi x1, x0, 1\n" +
        "    addi x2, x1, 2      # 依赖 x1\n" +
        "    addi x3, x2, 3      # 依赖 x2\n" +
        "    add  x4, x3, x2     # 依赖 x3 与 x2\n" +
        "    sub  x5, x4, x1     # 依赖 x4\n" +
        "    and  x6, x5, x4     # 依赖 x5 与 x4\n" +
        "    or   x7, x6, x3     # 依赖 x6\n" +
        "    slt  x8, x1, x7     # 依赖 x7\n" +
        "    add  x9, x8, x7     # 依赖 x8 与 x7\n"
    },
    loaduse: {
      id: "loaduse",
      name: "Load-Use 冒险停顿",
      blurb: "lw 紧跟使用目标寄存器的算术指令，即使全前递仍需一拍强制气泡。",
      dmem: {},
      source:
        "# Load-Use：载入后立即使用\n" +
        "    addi x1, x0, 16\n" +
        "    addi x2, x0, 42\n" +
        "    sw   x2, 0(x1)\n" +
        "    lw   x3, 0(x1)\n" +
        "    add  x4, x3, x2     # load-use：必须停顿 1 拍\n" +
        "    sub  x5, x4, x3     # 依赖 x4，前递可消除\n" +
        "    sw   x5, 4(x1)\n"
    },
    branch: {
      id: "branch",
      name: "分支控制冒险",
      blurb: "成立与不成立分支交替出现，展示误取冲刷代价与预测命中收益。",
      dmem: {},
      source:
        "# 分支控制冒险\n" +
        "    addi x1, x0, 5\n" +
        "    addi x2, x0, 5\n" +
        "    addi x3, x0, 0\n" +
        "    beq  x1, x2, eqok   # 成立，静态预测失败\n" +
        "    addi x3, x0, 99     # 误取路径\n" +
        "eqok:\n" +
        "    addi x4, x0, 1\n" +
        "    bne  x1, x4, neok   # 成立\n" +
        "    addi x4, x0, 77     # 误取路径\n" +
        "neok:\n" +
        "    beq  x1, x3, never  # 不成立\n" +
        "    addi x5, x0, 8\n" +
        "never:\n" +
        "    jal  x0, done       # 无条件跳转\n" +
        "    addi x5, x0, 66     # 误取路径\n" +
        "done:\n" +
        "    add  x6, x4, x5\n"
    },
    loop: {
      id: "loop",
      name: "循环累加求和",
      blurb: "四轮数组求和写回内存，观察 2-bit 预测器逐渐学会循环回跳。",
      dmem: { 0: 5, 4: 7, 8: 11, 12: 13, 16: 2, 20: 9, 24: 4, 28: 6 },
      source:
        "# 循环累加：sum(mem[0..7]) 写回 mem[32]\n" +
        "    addi x1, x0, 0      # ptr\n" +
        "    addi x2, x0, 0      # sum\n" +
        "    addi x3, x0, 8      # count\n" +
        "loop:\n" +
        "    lw   x4, 0(x1)\n" +
        "    add  x2, x2, x4     # load-use\n" +
        "    addi x1, x1, 4\n" +
        "    addi x3, x3, -1\n" +
        "    bne  x3, x0, loop   # 回跳 7 次后退出\n" +
        "    sw   x2, 32(x0)\n"
    }
  };

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function s32(x) {
    return x | 0;
  }

  function u32(x) {
    return x >>> 0;
  }

  function hex32(x) {
    return "0x" + u32(x).toString(16).padStart(8, "0");
  }

  function parseReg(tok) {
    if (tok == null) return null;
    const t = String(tok).trim().toLowerCase().replace(/,/g, "");
    const m = /^x([0-9]|[12][0-9]|3[01])$/.exec(t);
    if (m) return parseInt(m[1], 10);
    if (Object.prototype.hasOwnProperty.call(ABI, t)) return ABI[t];
    return null;
  }

  function parseImm(tok) {
    if (tok == null) return null;
    const t = String(tok).trim().replace(/,/g, "");
    if (!t) return null;
    if (/^[-+]?0x[0-9a-f]+$/i.test(t)) return s32(parseInt(t, 16));
    if (/^[-+]?[0-9]+$/.test(t)) return s32(parseInt(t, 10));
    return null;
  }

  function tokenizeLine(line) {
    const cut = line.replace(/#.*$/, "").replace(/\/\/.*$/, "").trim();
    if (!cut) return { label: null, parts: [] };
    let label = null;
    let rest = cut;
    const lm = /^([A-Za-z_.$][\w.$]*)\s*:\s*(.*)$/.exec(cut);
    if (lm) {
      label = lm[1];
      rest = lm[2].trim();
    }
    if (!rest) return { label, parts: [] };
    const parts = rest.replace(/,/g, " ").replace(/\(/g, " ( ").replace(/\)/g, " ) ").trim().split(/\s+/);
    return { label, parts };
  }

  function assemble(source) {
    const errors = [];
    const labels = Object.create(null);
    const rawLines = String(source || "").split(/\r?\n/);
    const pending = [];

    for (let i = 0; i < rawLines.length; i++) {
      const lineNo = i + 1;
      const { label, parts } = tokenizeLine(rawLines[i]);
      if (label) {
        if (labels[label] != null) errors.push("第 " + lineNo + " 行：标签重复 `" + label + "`");
        else labels[label] = pending.length;
      }
      if (!parts.length) continue;
      pending.push({ lineNo, parts, text: rawLines[i].replace(/#.*$/, "").replace(/\/\/.*$/, "").trim() });
    }

    const instructions = [];
    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      const pc = i * 4;
      try {
        instructions.push(parseInst(item.parts, pc, item.lineNo, item.text, labels, pending.length));
      } catch (err) {
        errors.push("第 " + item.lineNo + " 行：" + err.message);
      }
    }

    const labelAddr = {};
    Object.keys(labels).forEach(function (k) {
      labelAddr[k] = labels[k] * 4;
    });

    return {
      ok: errors.length === 0,
      errors: errors,
      labels: labelAddr,
      instructions: errors.length ? [] : instructions
    };
  }

  function needReg(tok, role) {
    const r = parseReg(tok);
    if (r == null) throw new Error("无效" + role + "寄存器 `" + tok + "`");
    return r;
  }

  function resolveTarget(tok, pc, labels, instCount) {
    const imm = parseImm(tok);
    if (imm != null) {
      if (imm % 4 === 0 && Math.abs(imm) > instCount * 4) return pc + imm;
      if (imm % 4 === 0 && imm >= 0 && imm < instCount * 4 && String(tok).indexOf("0x") === 0) return imm;
      return pc + imm;
    }
    const name = String(tok).replace(/,/g, "");
    if (labels[name] == null) throw new Error("未定义标签 `" + name + "`");
    return labels[name] * 4;
  }

  function parseMemOp(parts, idx) {
    // lw rd, imm(rs1)  => parts: lw rd imm ( rs1 )
    // or lw rd, imm, rs1
    if (parts[idx + 2] === "(") {
      const imm = parseImm(parts[idx + 1]);
      if (imm == null) throw new Error("无效偏移 `" + parts[idx + 1] + "`");
      const rs1 = needReg(parts[idx + 3], "基址");
      if (parts[idx + 4] !== ")") throw new Error("缺少右括号");
      return { imm: imm, rs1: rs1 };
    }
    const imm = parseImm(parts[idx + 1]);
    const rs1 = parseReg(parts[idx + 2]);
    if (imm != null && rs1 != null) return { imm: imm, rs1: rs1 };
    throw new Error("内存操作数格式应为 imm(rs1)");
  }

  function parseInst(parts, pc, lineNo, text, labels, instCount) {
    const op = parts[0].toLowerCase();
    const base = {
      pc: pc,
      lineNo: lineNo,
      text: text,
      op: op,
      rd: 0,
      rs1: 0,
      rs2: 0,
      imm: 0,
      target: 0,
      usesRs1: false,
      usesRs2: false,
      writesRd: false
    };

    if (op === "nop") {
      base.op = "addi";
      base.rd = 0;
      base.rs1 = 0;
      base.imm = 0;
      base.text = text || "nop";
      base.isNop = true;
      return base;
    }

    if (op === "add" || op === "sub" || op === "and" || op === "or" || op === "slt") {
      if (parts.length < 4) throw new Error(op + " 需要 rd, rs1, rs2");
      base.rd = needReg(parts[1], "目的");
      base.rs1 = needReg(parts[2], "源1");
      base.rs2 = needReg(parts[3], "源2");
      base.usesRs1 = true;
      base.usesRs2 = true;
      base.writesRd = base.rd !== 0;
      return base;
    }

    if (op === "addi") {
      if (parts.length < 4) throw new Error("addi 需要 rd, rs1, imm");
      base.rd = needReg(parts[1], "目的");
      base.rs1 = needReg(parts[2], "源1");
      const imm = parseImm(parts[3]);
      if (imm == null) throw new Error("无效立即数 `" + parts[3] + "`");
      base.imm = imm;
      base.usesRs1 = true;
      base.writesRd = base.rd !== 0;
      return base;
    }

    if (op === "lw") {
      if (parts.length < 3) throw new Error("lw 需要 rd, imm(rs1)");
      base.rd = needReg(parts[1], "目的");
      const mem = parseMemOp(parts, 1);
      base.imm = mem.imm;
      base.rs1 = mem.rs1;
      base.usesRs1 = true;
      base.writesRd = base.rd !== 0;
      return base;
    }

    if (op === "sw") {
      if (parts.length < 3) throw new Error("sw 需要 rs2, imm(rs1)");
      base.rs2 = needReg(parts[1], "源2");
      const mem = parseMemOp(parts, 1);
      base.imm = mem.imm;
      base.rs1 = mem.rs1;
      base.usesRs1 = true;
      base.usesRs2 = true;
      return base;
    }

    if (op === "beq" || op === "bne") {
      if (parts.length < 4) throw new Error(op + " 需要 rs1, rs2, label");
      base.rs1 = needReg(parts[1], "源1");
      base.rs2 = needReg(parts[2], "源2");
      base.target = resolveTarget(parts[3], pc, labels, instCount);
      base.imm = base.target - pc;
      base.usesRs1 = true;
      base.usesRs2 = true;
      return base;
    }

    if (op === "jal") {
      if (parts.length === 2) {
        base.rd = 1;
        base.target = resolveTarget(parts[1], pc, labels, instCount);
      } else if (parts.length >= 3) {
        base.rd = needReg(parts[1], "目的");
        base.target = resolveTarget(parts[2], pc, labels, instCount);
      } else {
        throw new Error("jal 需要 label 或 rd, label");
      }
      base.imm = base.target - pc;
      base.writesRd = base.rd !== 0;
      return base;
    }

    if (op === "j") {
      base.op = "jal";
      base.rd = 0;
      base.target = resolveTarget(parts[1], pc, labels, instCount);
      base.imm = base.target - pc;
      base.text = text;
      return base;
    }

    throw new Error("不支持的指令 `" + parts[0] + "`");
  }

  function ctrlOf(inst) {
    const c = {
      regWrite: false,
      memRead: false,
      memWrite: false,
      memToReg: false,
      aluSrc: false,
      branch: false,
      jump: false,
      aluOp: "add"
    };
    if (!inst) return c;
    switch (inst.op) {
      case "add":
        c.regWrite = inst.rd !== 0; c.aluOp = "add"; break;
      case "sub":
        c.regWrite = inst.rd !== 0; c.aluOp = "sub"; break;
      case "and":
        c.regWrite = inst.rd !== 0; c.aluOp = "and"; break;
      case "or":
        c.regWrite = inst.rd !== 0; c.aluOp = "or"; break;
      case "slt":
        c.regWrite = inst.rd !== 0; c.aluOp = "slt"; break;
      case "addi":
        c.regWrite = inst.rd !== 0; c.aluSrc = true; c.aluOp = "add"; break;
      case "lw":
        c.regWrite = inst.rd !== 0; c.memRead = true; c.memToReg = true; c.aluSrc = true; c.aluOp = "add"; break;
      case "sw":
        c.memWrite = true; c.aluSrc = true; c.aluOp = "add"; break;
      case "beq":
      case "bne":
        c.branch = true; c.aluOp = "sub"; break;
      case "jal":
        c.jump = true; c.regWrite = inst.rd !== 0; c.aluOp = "add"; break;
      default:
        break;
    }
    return c;
  }

  function aluCompute(op, a, b) {
    a = s32(a); b = s32(b);
    switch (op) {
      case "add": return s32(a + b);
      case "sub": return s32(a - b);
      case "and": return s32(a & b);
      case "or": return s32(a | b);
      case "slt": return a < b ? 1 : 0;
      default: return s32(a + b);
    }
  }

  function emptySlot() {
    return {
      valid: false,
      bubble: true,
      dynId: 0,
      inst: null,
      pc: 0,
      pc4: 0,
      rs1: 0,
      rs2: 0,
      rd: 0,
      imm: 0,
      rs1Val: 0,
      rs2Val: 0,
      aluOut: 0,
      memOut: 0,
      storeVal: 0,
      wbVal: 0,
      ctrl: ctrlOf(null),
      predictedTaken: false,
      predictedTarget: 0,
      actualTaken: false,
      actualTarget: 0,
      isControl: false,
      flushed: false
    };
  }

  function makeSlotFromInst(inst, dynId, predictedTaken, predictedTarget) {
    const slot = emptySlot();
    slot.valid = true;
    slot.bubble = false;
    slot.dynId = dynId;
    slot.inst = inst;
    slot.pc = inst.pc;
    slot.pc4 = inst.pc + 4;
    slot.rs1 = inst.rs1;
    slot.rs2 = inst.rs2;
    slot.rd = inst.rd;
    slot.imm = inst.imm;
    slot.ctrl = ctrlOf(inst);
    slot.predictedTaken = !!predictedTaken;
    slot.predictedTarget = predictedTarget == null ? inst.pc + 4 : predictedTarget;
    slot.isControl = inst.op === "beq" || inst.op === "bne" || inst.op === "jal";
    return slot;
  }

  function PipelineCPU(options) {
    this.configure(options || {});
  }

  PipelineCPU.prototype.configure = function (options) {
    this.forwarding = options.forwarding !== false;
    this.predictorMode = options.predictorMode === "2bit" ? "2bit" : "static";
    this.program = options.instructions || [];
    this.initialDmem = options.dmem || {};
    this.source = options.source || "";
    this.reset();
  };

  PipelineCPU.prototype.reset = function () {
    this.cycle = 0;
    this.pc = 0;
    this.regs = new Array(32).fill(0);
    this.dmem = new Array(DMEM_WORDS).fill(0);
    const init = this.initialDmem || {};
    Object.keys(init).forEach((k) => {
      const addr = parseInt(k, 10);
      const idx = (addr >>> 2);
      if (idx >= 0 && idx < DMEM_WORDS) this.dmem[idx] = s32(init[k]);
    });
    this.if_id = emptySlot();
    this.id_ex = emptySlot();
    this.ex_mem = emptySlot();
    this.mem_wb = emptySlot();
    this.ifSlot = emptySlot();
    this.dynSeq = 1;
    this.ganttRows = [];
    this.ganttIndex = Object.create(null);
    this.forwardEvents = [];
    this.halted = false;
    this.fetchDone = false;
    this.btb = Object.create(null);
    this.pht = Object.create(null);
    this.predHistory = [];
    this.lastPred = null;
    this.lastWb = null;
    this.lastMem = null;
    this.hazard = this.emptyHazard();
    this.stats = {
      completed: 0,
      cycles: 0,
      stalls: 0,
      flushes: 0,
      flushedInsts: 0,
      forwards: 0,
      branches: 0,
      predCorrect: 0,
      predWrong: 0
    };
    this.snapshots = [this.captureSnapshot()];
    this.liveCycle = 0;
  };

  PipelineCPU.prototype.emptyHazard = function () {
    return {
      stall: false,
      flush: false,
      loadUse: false,
      raw: false,
      freezePC: false,
      freezeIFID: false,
      bubbleEX: false,
      forwardA: null,
      forwardB: null,
      storeForward: null,
      mispredict: false,
      redirect: 0,
      reason: ""
    };
  };

  PipelineCPU.prototype.wbValueOf = function (slot) {
    if (!slot || !slot.valid) return 0;
    return slot.ctrl.memToReg ? slot.memOut : slot.aluOut;
  };

  PipelineCPU.prototype.readReg = function (r) {
    if (!r) return 0;
    return this.regs[r] | 0;
  };

  PipelineCPU.prototype.ensureGanttRow = function (slot, kind) {
    if (!slot || !slot.dynId) return null;
    if (this.ganttIndex[slot.dynId] != null) return this.ganttRows[this.ganttIndex[slot.dynId]];
    const row = {
      dynId: slot.dynId,
      kind: kind || (slot.bubble ? "bubble" : "inst"),
      text: slot.bubble ? "bubble" : (slot.inst ? slot.inst.text : "bubble"),
      pc: slot.pc,
      flushed: false,
      cells: {}
    };
    this.ganttIndex[slot.dynId] = this.ganttRows.length;
    this.ganttRows.push(row);
    return row;
  };

  PipelineCPU.prototype.markCell = function (slot, cycle, stage) {
    if (!slot || !slot.dynId) return;
    const row = this.ensureGanttRow(slot, slot.bubble ? "bubble" : "inst");
    row.cells[cycle] = stage;
    if (slot.flushed) row.flushed = true;
  };

  PipelineCPU.prototype.predictAt = function (pc) {
    const entry = this.btb[pc];
    if (!entry) {
      return { taken: false, target: pc + 4, known: false, state: this.pht[pc] == null ? 1 : this.pht[pc] };
    }
    let taken = false;
    if (this.predictorMode === "2bit") {
      const st = this.pht[pc] == null ? 1 : this.pht[pc];
      taken = st >= 2;
    }
    return {
      taken: taken,
      target: taken ? entry.target : pc + 4,
      known: true,
      state: this.pht[pc] == null ? 1 : this.pht[pc]
    };
  };

  PipelineCPU.prototype.updatePredictor = function (pc, actualTaken, actualTarget, predictedTaken) {
    if (this.pht[pc] == null) this.pht[pc] = 1;
    const before = this.pht[pc];
    if (actualTaken) this.pht[pc] = Math.min(3, before + 1);
    else this.pht[pc] = Math.max(0, before - 1);
    this.btb[pc] = { target: actualTarget, taken: actualTaken };
    const rec = {
      cycle: this.cycle,
      pc: pc,
      predictedTaken: predictedTaken,
      actualTaken: actualTaken,
      correct: predictedTaken === actualTaken,
      before: before,
      after: this.pht[pc],
      beforeName: PRED_NAMES[before],
      afterName: PRED_NAMES[this.pht[pc]]
    };
    this.predHistory.push(rec);
    this.lastPred = rec;
    this.stats.branches += 1;
    if (rec.correct) this.stats.predCorrect += 1;
    else this.stats.predWrong += 1;
    return rec;
  };

  PipelineCPU.prototype.detectHazard = function (idInst) {
    const h = this.emptyHazard();
    if (!idInst || !idInst.valid || !idInst.inst) return h;
    const inst = idInst.inst;
    const rs1 = inst.usesRs1 ? inst.rs1 : -1;
    const rs2 = inst.usesRs2 ? inst.rs2 : -1;
    const depends = (slot) => {
      if (!slot || !slot.valid || slot.bubble) return false;
      if (!slot.ctrl.regWrite || slot.rd === 0) return false;
      return slot.rd === rs1 || slot.rd === rs2;
    };

    if (this.forwarding) {
      if (this.id_ex.valid && this.id_ex.ctrl.memRead && depends(this.id_ex)) {
        h.stall = true;
        h.loadUse = true;
        h.freezePC = true;
        h.freezeIFID = true;
        h.bubbleEX = true;
        h.reason = "Load-Use：lw x" + this.id_ex.rd + " 尚未完成 MEM，冻结 PC/IF-ID 并注入气泡";
      }
    } else {
      if (depends(this.id_ex) || depends(this.ex_mem)) {
        h.stall = true;
        h.raw = true;
        h.freezePC = true;
        h.freezeIFID = true;
        h.bubbleEX = true;
        const who = depends(this.id_ex) ? this.id_ex : this.ex_mem;
        h.reason = "RAW 数据冒险：等待 x" + who.rd + " 写回后再读寄存器";
      }
    }
    return h;
  };

  PipelineCPU.prototype.forwardEX = function (idex) {
    const res = {
      a: idex.rs1Val,
      b: idex.ctrl.aluSrc ? idex.imm : idex.rs2Val,
      bRaw: idex.rs2Val,
      forwardA: null,
      forwardB: null
    };
    if (!this.forwarding || !idex.valid) return res;

    const tryFwd = (srcSlot, stageName, value) => {
      if (!srcSlot || !srcSlot.valid || srcSlot.bubble) return;
      if (!srcSlot.ctrl.regWrite || srcSlot.rd === 0) return;
      if (srcSlot.ctrl.memRead && stageName === "EX/MEM") return;
      if (srcSlot.rd === idex.rs1 && !res.forwardA) {
        res.a = value;
        res.forwardA = { from: stageName, reg: srcSlot.rd, value: value, dynId: srcSlot.dynId };
      }
      if (!idex.ctrl.aluSrc && srcSlot.rd === idex.rs2 && !res.forwardB) {
        res.b = value;
        res.bRaw = value;
        res.forwardB = { from: stageName, reg: srcSlot.rd, value: value, dynId: srcSlot.dynId };
      } else if (idex.ctrl.aluSrc && idex.inst && idex.inst.op === "sw" && srcSlot.rd === idex.rs2 && !res.forwardB) {
        res.bRaw = value;
        res.forwardB = { from: stageName, reg: srcSlot.rd, value: value, dynId: srcSlot.dynId };
      }
    };

    tryFwd(this.ex_mem, "EX/MEM", this.ex_mem.aluOut);
    tryFwd(this.mem_wb, "MEM/WB", this.wbValueOf(this.mem_wb));
    return res;
  };

  PipelineCPU.prototype.step = function () {
    if (this.cycle < this.snapshots.length - 1) {
      return this.gotoCycle(this.cycle + 1);
    }
    if (this.halted) return this.captureSnapshot();

    this.cycle += 1;
    this.stats.cycles = this.cycle;
    this.lastWb = null;
    this.lastMem = null;
    this.hazard = this.emptyHazard();

    const cur = {
      if_id: this.if_id,
      id_ex: this.id_ex,
      ex_mem: this.ex_mem,
      mem_wb: this.mem_wb,
      pc: this.pc
    };

    // ---- WB ----
    if (cur.mem_wb.valid && !cur.mem_wb.bubble) {
      this.markCell(cur.mem_wb, this.cycle, "WB");
      if (cur.mem_wb.ctrl.regWrite && cur.mem_wb.rd !== 0) {
        const oldVal = this.regs[cur.mem_wb.rd] | 0;
        const newVal = this.wbValueOf(cur.mem_wb);
        this.regs[cur.mem_wb.rd] = newVal;
        this.lastWb = {
          rd: cur.mem_wb.rd,
          oldVal: oldVal,
          newVal: newVal,
          dynId: cur.mem_wb.dynId,
          text: cur.mem_wb.inst ? cur.mem_wb.inst.text : ""
        };
      }
      this.regs[0] = 0;
      this.stats.completed += 1;
    } else if (cur.mem_wb.dynId) {
      this.markCell(cur.mem_wb, this.cycle, cur.mem_wb.bubble ? "BUBBLE" : "WB");
    }

    // ---- MEM ----
    const memSlot = cloneSlot(cur.ex_mem);
    if (memSlot.valid && !memSlot.bubble) {
      this.markCell(memSlot, this.cycle, "MEM");
      let storeVal = memSlot.storeVal;
      if (this.forwarding && memSlot.ctrl.memWrite && cur.mem_wb.valid && cur.mem_wb.ctrl.regWrite &&
          cur.mem_wb.rd !== 0 && cur.mem_wb.rd === memSlot.rs2) {
        storeVal = this.wbValueOf(cur.mem_wb);
        this.hazard.storeForward = { from: "MEM/WB", reg: cur.mem_wb.rd, value: storeVal };
        this.stats.forwards += 1;
        this.forwardEvents.push({
          cycle: this.cycle,
          fromDynId: cur.mem_wb.dynId,
          toDynId: memSlot.dynId,
          reg: cur.mem_wb.rd,
          fromStage: "WB",
          toStage: "MEM",
          path: "MEM/WB"
        });
      }
      const addr = memSlot.aluOut | 0;
      const idx = (addr >>> 2);
      if (memSlot.ctrl.memRead) {
        memSlot.memOut = (idx >= 0 && idx < DMEM_WORDS) ? this.dmem[idx] : 0;
        this.lastMem = { type: "read", addr: addr, value: memSlot.memOut, dynId: memSlot.dynId };
      }
      if (memSlot.ctrl.memWrite) {
        if (idx >= 0 && idx < DMEM_WORDS) this.dmem[idx] = s32(storeVal);
        memSlot.storeVal = storeVal;
        this.lastMem = { type: "write", addr: addr, value: s32(storeVal), dynId: memSlot.dynId };
      }
      memSlot.wbVal = memSlot.ctrl.memToReg ? memSlot.memOut : memSlot.aluOut;
    } else if (memSlot.dynId) {
      this.markCell(memSlot, this.cycle, "BUBBLE");
    }

    // ---- EX ----
    const exSlot = cloneSlot(cur.id_ex);
    let mispredict = false;
    let redirect = this.pc;
    if (exSlot.valid && !exSlot.bubble) {
      this.markCell(exSlot, this.cycle, "EX");
      const fwd = this.forwardEX(cur.id_ex);
      if (fwd.forwardA) {
        this.hazard.forwardA = fwd.forwardA;
        this.stats.forwards += 1;
        this.forwardEvents.push({
          cycle: this.cycle,
          fromDynId: fwd.forwardA.dynId,
          toDynId: exSlot.dynId,
          reg: fwd.forwardA.reg,
          fromStage: fwd.forwardA.from === "EX/MEM" ? "MEM" : "WB",
          toStage: "EX",
          path: fwd.forwardA.from
        });
      }
      if (fwd.forwardB) {
        this.hazard.forwardB = fwd.forwardB;
        this.stats.forwards += 1;
        this.forwardEvents.push({
          cycle: this.cycle,
          fromDynId: fwd.forwardB.dynId,
          toDynId: exSlot.dynId,
          reg: fwd.forwardB.reg,
          fromStage: fwd.forwardB.from === "EX/MEM" ? "MEM" : "WB",
          toStage: "EX",
          path: fwd.forwardB.from
        });
      }
      exSlot.rs1Val = fwd.a;
      exSlot.rs2Val = fwd.bRaw;
      const aluB = exSlot.ctrl.aluSrc ? exSlot.imm : fwd.b;
      if (exSlot.ctrl.jump) {
        exSlot.aluOut = exSlot.pc4;
      } else {
        exSlot.aluOut = aluCompute(exSlot.ctrl.aluOp, fwd.a, aluB);
      }
      exSlot.storeVal = fwd.bRaw;

      if (exSlot.isControl) {
        let actualTaken = false;
        if (exSlot.ctrl.jump) actualTaken = true;
        else if (exSlot.inst.op === "beq") actualTaken = s32(fwd.a) === s32(fwd.bRaw);
        else if (exSlot.inst.op === "bne") actualTaken = s32(fwd.a) !== s32(fwd.bRaw);
        const actualTarget = actualTaken ? (exSlot.pc + exSlot.imm) : exSlot.pc4;
        exSlot.actualTaken = actualTaken;
        exSlot.actualTarget = actualTarget;
        const predTaken = !!exSlot.predictedTaken;
        const predTarget = exSlot.predictedTarget;
        this.updatePredictor(exSlot.pc, actualTaken, exSlot.pc + exSlot.imm, predTaken);
        if (predTaken !== actualTaken || (actualTaken && predTaken && predTarget !== actualTarget)) {
          mispredict = true;
          redirect = actualTarget;
          this.hazard.mispredict = true;
          this.hazard.flush = true;
          this.hazard.redirect = actualTarget;
          this.hazard.reason = "分支预测失败：预测" + (predTaken ? "跳转" : "不跳") +
            "，实际" + (actualTaken ? "跳转" : "不跳") + "，冲刷误取指令";
        }
      }
    } else if (exSlot.dynId) {
      this.markCell(exSlot, this.cycle, "BUBBLE");
    }

    // ---- ID ----
    const idSlot = cloneSlot(cur.if_id);
    let stallInfo = this.emptyHazard();
    if (idSlot.valid && !idSlot.bubble) {
      idSlot.rs1Val = this.readReg(idSlot.rs1);
      idSlot.rs2Val = this.readReg(idSlot.rs2);
      idSlot.ctrl = ctrlOf(idSlot.inst);
      stallInfo = this.detectHazard(idSlot);
      if (!mispredict && stallInfo.stall) {
        this.markCell(idSlot, this.cycle, "STALL");
        this.hazard.stall = true;
        this.hazard.loadUse = stallInfo.loadUse;
        this.hazard.raw = stallInfo.raw;
        this.hazard.freezePC = true;
        this.hazard.freezeIFID = true;
        this.hazard.bubbleEX = true;
        this.hazard.reason = stallInfo.reason;
        this.stats.stalls += 1;
      } else if (mispredict) {
        this.markCell(idSlot, this.cycle, "FLUSH");
        idSlot.flushed = true;
      } else {
        this.markCell(idSlot, this.cycle, "ID");
      }
    } else if (idSlot.dynId) {
      this.markCell(idSlot, this.cycle, mispredict ? "FLUSH" : "BUBBLE");
    }

    // ---- IF ----
    let fetched = emptySlot();
    const stall = !mispredict && stallInfo.stall;
    if (stall) {
      this.ifSlot = cloneSlot(cur.if_id.valid ? {
        valid: true, bubble: false, dynId: 0, inst: { text: "IF hold", pc: this.pc }, pc: this.pc
      } : emptySlot());
      // show held fetch in IF visually via pc freeze; mark a synthetic hold if current if_id exists
    }

    if (!stall) {
      const progLen = this.program.length * 4;
      if (this.pc >= 0 && this.pc < progLen && (this.pc % 4 === 0)) {
        const inst = this.program[this.pc / 4];
        const pred = this.predictAt(this.pc);
        fetched = makeSlotFromInst(inst, this.dynSeq++, pred.taken, pred.target);
        this.ensureGanttRow(fetched, "inst");
        this.markCell(fetched, this.cycle, mispredict ? "FLUSH" : "IF");
        if (mispredict) {
          fetched.flushed = true;
          const row = this.ganttRows[this.ganttIndex[fetched.dynId]];
          if (row) row.flushed = true;
          this.stats.flushedInsts += 1;
        }
        this.ifSlot = fetched;
        if (!mispredict) {
          this.pc = pred.target;
        }
      } else {
        this.ifSlot = emptySlot();
        this.fetchDone = true;
      }
    } else {
      // frozen IF: re-display the instruction currently waiting? PC frozen, IF/ID holds.
      // The instruction in IF/ID is in ID; IF stage is holding the same PC for next fetch.
      this.ifSlot = emptySlot();
      this.ifSlot.pc = this.pc;
      this.ifSlot.hold = true;
    }

    if (mispredict) {
      this.stats.flushes += 1;
      if (cur.if_id.valid && !cur.if_id.bubble) {
        this.stats.flushedInsts += 1;
        const row = this.ganttRows[this.ganttIndex[cur.if_id.dynId]];
        if (row) row.flushed = true;
      }
      this.pc = redirect;
      this.fetchDone = false;
    }

    // ---- latch ----
    const next_mem_wb = memSlot.valid || memSlot.dynId ? memSlot : emptySlot();
    const next_ex_mem = exSlot.valid || exSlot.dynId ? exSlot : emptySlot();
    let next_id_ex;
    let next_if_id;

    if (mispredict) {
      next_id_ex = emptySlot();
      next_if_id = emptySlot();
    } else if (stall) {
      next_id_ex = emptySlot();
      next_id_ex.dynId = this.dynSeq++;
      next_id_ex.bubble = true;
      next_id_ex.valid = false;
      this.ensureGanttRow(next_id_ex, "bubble");
      this.markCell(next_id_ex, this.cycle, "BUBBLE");
      next_if_id = cur.if_id;
    } else {
      next_id_ex = idSlot.valid ? idSlot : emptySlot();
      next_if_id = fetched.valid ? fetched : emptySlot();
    }

    this.mem_wb = next_mem_wb;
    this.ex_mem = next_ex_mem;
    this.id_ex = next_id_ex;
    this.if_id = next_if_id;

    const pipeEmpty = !this.if_id.valid && !this.id_ex.valid && !this.ex_mem.valid && !this.mem_wb.valid;
    if (this.fetchDone && pipeEmpty && !stall) this.halted = true;

    const snap = this.captureSnapshot();
    this.snapshots.push(snap);
    this.liveCycle = this.cycle;
    return snap;
  };

  function cloneSlot(s) {
    if (!s) return emptySlot();
    return {
      valid: !!s.valid,
      bubble: !!s.bubble,
      dynId: s.dynId || 0,
      inst: s.inst,
      pc: s.pc || 0,
      pc4: s.pc4 || 0,
      rs1: s.rs1 || 0,
      rs2: s.rs2 || 0,
      rd: s.rd || 0,
      imm: s.imm || 0,
      rs1Val: s.rs1Val || 0,
      rs2Val: s.rs2Val || 0,
      aluOut: s.aluOut || 0,
      memOut: s.memOut || 0,
      storeVal: s.storeVal || 0,
      wbVal: s.wbVal || 0,
      ctrl: s.ctrl ? clone(s.ctrl) : ctrlOf(null),
      predictedTaken: !!s.predictedTaken,
      predictedTarget: s.predictedTarget || 0,
      actualTaken: !!s.actualTaken,
      actualTarget: s.actualTarget || 0,
      isControl: !!s.isControl,
      flushed: !!s.flushed,
      hold: !!s.hold
    };
  }

  PipelineCPU.prototype.captureSnapshot = function () {
    return {
      cycle: this.cycle,
      pc: this.pc,
      regs: this.regs.slice(),
      dmem: this.dmem.slice(),
      if_id: cloneSlot(this.if_id),
      id_ex: cloneSlot(this.id_ex),
      ex_mem: cloneSlot(this.ex_mem),
      mem_wb: cloneSlot(this.mem_wb),
      ifSlot: cloneSlot(this.ifSlot),
      halted: this.halted,
      fetchDone: this.fetchDone,
      forwarding: this.forwarding,
      predictorMode: this.predictorMode,
      stats: clone(this.stats),
      hazard: clone(this.hazard),
      lastWb: this.lastWb ? clone(this.lastWb) : null,
      lastMem: this.lastMem ? clone(this.lastMem) : null,
      lastPred: this.lastPred ? clone(this.lastPred) : null,
      pht: clone(this.pht),
      btb: clone(this.btb),
      ganttRows: clone(this.ganttRows),
      forwardEvents: clone(this.forwardEvents),
      dynSeq: this.dynSeq,
      predHistory: clone(this.predHistory)
    };
  };

  PipelineCPU.prototype.restoreSnapshot = function (snap) {
    this.cycle = snap.cycle;
    this.pc = snap.pc;
    this.regs = snap.regs.slice();
    this.dmem = snap.dmem.slice();
    this.if_id = cloneSlot(snap.if_id);
    this.id_ex = cloneSlot(snap.id_ex);
    this.ex_mem = cloneSlot(snap.ex_mem);
    this.mem_wb = cloneSlot(snap.mem_wb);
    this.ifSlot = cloneSlot(snap.ifSlot);
    this.halted = snap.halted;
    this.fetchDone = snap.fetchDone;
    this.stats = clone(snap.stats);
    this.hazard = clone(snap.hazard);
    this.lastWb = snap.lastWb ? clone(snap.lastWb) : null;
    this.lastMem = snap.lastMem ? clone(snap.lastMem) : null;
    this.lastPred = snap.lastPred ? clone(snap.lastPred) : null;
    this.pht = clone(snap.pht);
    this.btb = clone(snap.btb);
    this.ganttRows = clone(snap.ganttRows);
    this.forwardEvents = clone(snap.forwardEvents);
    this.dynSeq = snap.dynSeq;
    this.predHistory = clone(snap.predHistory);
  };

  PipelineCPU.prototype.stepBack = function () {
    if (this.cycle <= 0) return this.captureSnapshot();
    return this.gotoCycle(this.cycle - 1);
  };

  PipelineCPU.prototype.gotoCycle = function (n) {
    n = Math.max(0, Math.min(n | 0, this.snapshots.length - 1));
    const snap = this.snapshots[n];
    this.restoreSnapshot(snap);
    return this.captureSnapshot();
  };

  PipelineCPU.prototype.runUntilHalt = function (limit) {
    const max = limit || MAX_CYCLES;
    while (!this.halted && this.cycle < max) this.step();
    return this.captureSnapshot();
  };

  PipelineCPU.prototype.getKPI = function () {
    const c = this.stats.cycles || 0;
    const n = this.stats.completed || 0;
    const cpi = n ? c / n : 0;
    const ipc = c ? n / c : 0;
    const acc = this.stats.branches ? this.stats.predCorrect / this.stats.branches : 1;
    return {
      completed: n,
      cycles: c,
      cpi: cpi,
      ipc: ipc,
      stalls: this.stats.stalls,
      flushes: this.stats.flushes,
      flushedInsts: this.stats.flushedInsts,
      forwards: this.stats.forwards,
      branches: this.stats.branches,
      predCorrect: this.stats.predCorrect,
      predAccuracy: acc,
      halted: this.halted
    };
  };

  PipelineCPU.prototype.setForwarding = function (on) {
    this.forwarding = !!on;
  };

  PipelineCPU.prototype.setPredictorMode = function (mode) {
    this.predictorMode = mode === "2bit" ? "2bit" : "static";
  };

  function interpret(instructions, dmemInit) {
    const regs = new Array(32).fill(0);
    const dmem = new Array(DMEM_WORDS).fill(0);
    Object.keys(dmemInit || {}).forEach((k) => {
      const idx = (parseInt(k, 10) >>> 2);
      if (idx >= 0 && idx < DMEM_WORDS) dmem[idx] = s32(dmemInit[k]);
    });
    let pc = 0;
    let steps = 0;
    const end = instructions.length * 4;
    while (pc >= 0 && pc < end && steps < 10000) {
      const inst = instructions[pc / 4];
      const next = pc + 4;
      const rs1 = regs[inst.rs1] | 0;
      const rs2 = regs[inst.rs2] | 0;
      switch (inst.op) {
        case "add": regs[inst.rd] = s32(rs1 + rs2); pc = next; break;
        case "sub": regs[inst.rd] = s32(rs1 - rs2); pc = next; break;
        case "and": regs[inst.rd] = s32(rs1 & rs2); pc = next; break;
        case "or": regs[inst.rd] = s32(rs1 | rs2); pc = next; break;
        case "slt": regs[inst.rd] = rs1 < rs2 ? 1 : 0; pc = next; break;
        case "addi": regs[inst.rd] = s32(rs1 + inst.imm); pc = next; break;
        case "lw": {
          const addr = s32(rs1 + inst.imm);
          regs[inst.rd] = dmem[(addr >>> 2)] | 0;
          pc = next;
          break;
        }
        case "sw": {
          const addr = s32(rs1 + inst.imm);
          dmem[(addr >>> 2)] = s32(rs2);
          pc = next;
          break;
        }
        case "beq": pc = rs1 === rs2 ? inst.target : next; break;
        case "bne": pc = rs1 !== rs2 ? inst.target : next; break;
        case "jal":
          if (inst.rd) regs[inst.rd] = next;
          pc = inst.target;
          break;
        default: pc = next; break;
      }
      regs[0] = 0;
      steps += 1;
    }
    return { regs: regs, dmem: dmem, steps: steps };
  }

  function simulateProgram(assembled, options) {
    const cpu = new PipelineCPU({
      instructions: assembled.instructions,
      dmem: options.dmem || {},
      forwarding: options.forwarding !== false,
      predictorMode: options.predictorMode || "static",
      source: options.source || ""
    });
    cpu.runUntilHalt(options.limit || MAX_CYCLES);
    return cpu;
  }

  function baselineKPI(assembled, dmem) {
    const cpu = simulateProgram(assembled, {
      dmem: dmem || {},
      forwarding: false,
      predictorMode: "static"
    });
    return cpu.getKPI();
  }

  const PipeSim = {
    ABI: ABI,
    REG_ALIASES: REG_ALIASES,
    PRED_NAMES: PRED_NAMES,
    PRESETS: PRESETS,
    DMEM_WORDS: DMEM_WORDS,
    assemble: assemble,
    interpret: interpret,
    PipelineCPU: PipelineCPU,
    simulateProgram: simulateProgram,
    baselineKPI: baselineKPI,
    ctrlOf: ctrlOf,
    hex32: hex32,
    parseReg: parseReg
  };

  root.PipeSim = PipeSim;
  if (typeof module !== "undefined" && module.exports) module.exports = PipeSim;
})(typeof globalThis !== "undefined" ? globalThis : this);
