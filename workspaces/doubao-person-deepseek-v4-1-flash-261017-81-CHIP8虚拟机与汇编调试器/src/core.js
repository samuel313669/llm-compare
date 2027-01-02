/*
 * CHIP-8 Forge — Core VM, assembler and disassembler
 * Pure browser/Node compatible JavaScript. No external dependencies.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Chip8Core = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MEMORY_SIZE = 4096;
  const PROGRAM_START = 0x200;
  const FONT_ADDRESS = 0x050;
  const DISPLAY_WIDTH = 64;
  const DISPLAY_HEIGHT = 32;
  const STACK_DEPTH = 16;
  const MAX_PROGRAM_SIZE = MEMORY_SIZE - PROGRAM_START;

  // Standard 4x5 hexadecimal font sprites (0-F), loaded at 0x050-0x09F.
  const FONT_SET = Object.freeze([
    0xF0, 0x90, 0x90, 0x90, 0xF0, // 0
    0x20, 0x60, 0x20, 0x20, 0x70, // 1
    0xF0, 0x10, 0xF0, 0x80, 0xF0, // 2
    0xF0, 0x10, 0xF0, 0x10, 0xF0, // 3
    0x90, 0x90, 0xF0, 0x10, 0x10, // 4
    0xF0, 0x80, 0xF0, 0x10, 0xF0, // 5
    0xF0, 0x80, 0xF0, 0x90, 0xF0, // 6
    0xF0, 0x10, 0x20, 0x40, 0x40, // 7
    0xF0, 0x90, 0xF0, 0x90, 0xF0, // 8
    0xF0, 0x90, 0xF0, 0x10, 0xF0, // 9
    0xF0, 0x90, 0xF0, 0x90, 0x90, // A
    0xE0, 0x90, 0xE0, 0x90, 0xE0, // B
    0xF0, 0x80, 0x80, 0x80, 0xF0, // C
    0xE0, 0x90, 0x90, 0x90, 0xE0, // D
    0xF0, 0x80, 0xF0, 0x80, 0xF0, // E
    0xF0, 0x80, 0xF0, 0x80, 0x80  // F
  ]);

  /* ======================================================================
   * Virtual machine
   * ==================================================================== */
  class Chip8VM {
    constructor(options) {
      options = options || {};
      this.random = typeof options.random === 'function' ? options.random : Math.random;
      this.reset();
    }

    reset() {
      this.memory = new Uint8Array(MEMORY_SIZE);
      for (let i = 0; i < FONT_SET.length; i++) this.memory[FONT_ADDRESS + i] = FONT_SET[i];

      this.v = new Uint8Array(16);
      this.i = 0;
      this.pc = PROGRAM_START;
      this.sp = 0;
      this.stack = new Uint16Array(STACK_DEPTH);
      this.display = new Uint8Array(DISPLAY_WIDTH * DISPLAY_HEIGHT);
      this.dt = 0;
      this.st = 0;
      this.keys = new Uint8Array(16);
      this.waitingForKey = null;

      this.halted = false;
      this.error = null;
      this.cycles = 0;
      this.drawCount = 0;
      this.lastDisplayOpCycle = 0;
      this.lastPc = PROGRAM_START;
      this.lastOpcode = 0;
      this.currentOpcode = 0;
      this.timerTicks = 0;

      this.programStart = PROGRAM_START;
      this.programEnd = PROGRAM_START;
      this.programLength = 0;

      this.memoryVersion = 1;
      this.displayVersion = 1;
      this.resetCount = (this.resetCount || 0) + 1;
    }

    /**
     * Load a raw .ch8 image at 0x200 (or a custom even start address), reset CPU
     * state, keep the standard font intact and leave the machine paused.
     */
    loadProgram(input, start) {
      start = (start === undefined || start === null) ? PROGRAM_START : start;
      const bytes = input instanceof Uint8Array ? input : Uint8Array.from(input || []);
      if (!Number.isInteger(start) || start < 0 || start >= MEMORY_SIZE) {
        throw new RangeError('程序起始地址超出 4KB 内存范围');
      }
      if (bytes.length === 0) throw new RangeError('程序不能为空');
      if (start + bytes.length > MEMORY_SIZE) {
        throw new RangeError('程序超出 4KB 内存边界（最多 ' + MAX_PROGRAM_SIZE + ' 字节）');
      }
      this.reset();
      for (let k = 0; k < bytes.length; k++) this.memory[start + k] = bytes[k] & 0xFF;
      this.pc = start;
      this.programStart = start;
      this.programEnd = start + bytes.length;
      this.programLength = bytes.length;
      this.memoryVersion++;
      return this;
    }

    /** Direct memory write helper (wraps inside 4KB). */
    writeByte(address, value) {
      this.memory[address & 0xFFF] = value & 0xFF;
      this.memoryVersion++;
    }

    /** Execute exactly one opcode. Timers are deliberately NOT advanced here. */
    executeInstruction() {
      if (this.halted) {
        return { ok: false, error: this.error, pc: this.pc, opcode: 0, opPc: this.pc };
      }
      if (this.waitingForKey !== null) {
        return { ok: true, waiting: true, pc: this.pc, opcode: this.lastOpcode, opPc: this.lastPc };
      }

      const opPc = this.pc;
      const opcode = (this.memory[opPc] << 8) | this.memory[(opPc + 1) & 0xFFF];
      this.pc = (opPc + 2) & 0xFFF;
      this.lastPc = opPc;
      this.lastOpcode = opcode;
      this.currentOpcode = opcode;
      this.cycles++;

      this._executeOpcode(opcode, opPc);
      return {
        ok: !this.halted,
        waiting: this.waitingForKey !== null,
        error: this.error,
        pc: this.pc,
        opcode: opcode,
        opPc: opPc
      };
    }

    _fail(message) {
      this.halted = true;
      this.error = message;
    }

    _skip() {
      this.pc = (this.pc + 2) & 0xFFF;
    }

    _executeOpcode(opcode, opPc) {
      const family = (opcode >> 12) & 0xF;
      const x = (opcode >> 8) & 0xF;
      const y = (opcode >> 4) & 0xF;
      const n = opcode & 0xF;
      const nn = opcode & 0xFF;
      const nnn = opcode & 0xFFF;
      const vx = this.v[x];
      const vy = this.v[y];

      switch (family) {
        case 0x0:
          if (opcode === 0x00E0) {
            this.display.fill(0);
            this.displayVersion++;
            this.lastDisplayOpCycle = this.cycles;
            return;
          }
          if (opcode === 0x00EE) {
            if (this.sp === 0) {
              this._fail('栈下溢：SP=0 时执行 RET (PC=0x' + hex(opPc, 3) + ')');
              return;
            }
            this.sp--;
            this.pc = this.stack[this.sp] & 0xFFF;
            return;
          }
          this._fail('非法 Opcode 0x' + hex(opcode, 4) + ' @ 0x' + hex(opPc, 3));
          return;

        case 0x1: // JP addr
          this.pc = nnn;
          return;

        case 0x2: // CALL addr
          if (this.sp >= STACK_DEPTH) {
            this._fail('调用栈溢出：16 级调用栈已满 (PC=0x' + hex(opPc, 3) + ')');
            return;
          }
          this.stack[this.sp] = this.pc;
          this.sp++;
          this.pc = nnn;
          return;

        case 0x3: // SE Vx, byte
          if (vx === nn) this._skip();
          return;

        case 0x4: // SNE Vx, byte
          if (vx !== nn) this._skip();
          return;

        case 0x5: // SE Vx, Vy
          if (n !== 0) {
            this._fail('非法 Opcode 0x' + hex(opcode, 4) + ' @ 0x' + hex(opPc, 3));
            return;
          }
          if (vx === vy) this._skip();
          return;

        case 0x6: // LD Vx, byte
          this.v[x] = nn;
          return;

        case 0x7: // ADD Vx, byte
          this.v[x] = (vx + nn) & 0xFF;
          return;

        case 0x8:
          this._executeALU(x, y, n, vx, vy, opcode, opPc);
          return;

        case 0x9: // SNE Vx, Vy
          if (n !== 0) {
            this._fail('非法 Opcode 0x' + hex(opcode, 4) + ' @ 0x' + hex(opPc, 3));
            return;
          }
          if (vx !== vy) this._skip();
          return;

        case 0xA: // LD I, addr
          this.i = nnn;
          return;

        case 0xB: // JP V0, addr
          this.pc = (nnn + this.v[0]) & 0xFFF;
          return;

        case 0xC: // RND Vx, byte
          this.v[x] = (Math.floor(this.random()) & 0xFF) & nn;
          return;

        case 0xD: // DRW Vx, Vy, nibble
          this._draw(x, y, n);
          return;

        case 0xE:
          if (nn === 0x9E) {
            if (this.keys[vx & 0xF]) this._skip();
            return;
          }
          if (nn === 0xA1) {
            if (!this.keys[vx & 0xF]) this._skip();
            return;
          }
          this._fail('非法 Opcode 0x' + hex(opcode, 4) + ' @ 0x' + hex(opPc, 3));
          return;

        case 0xF:
          this._executeMisc(x, nn, vx, opcode, opPc);
          return;

        default:
          this._fail('非法 Opcode 0x' + hex(opcode, 4) + ' @ 0x' + hex(opPc, 3));
      }
    }

    _executeALU(x, y, n, vx, vy, opcode, opPc) {
      const v = this.v;
      switch (n) {
        case 0x0: // LD Vx, Vy
          v[x] = vy;
          return;
        case 0x1: // OR
          v[x] = vx | vy;
          return;
        case 0x2: // AND
          v[x] = vx & vy;
          return;
        case 0x3: // XOR
          v[x] = vx ^ vy;
          return;
        case 0x4: { // ADD Vx, Vy (VF = carry)
          const sum = vx + vy;
          v[x] = sum & 0xFF;
          v[0xF] = sum > 0xFF ? 1 : 0;
          return;
        }
        case 0x5: { // SUB Vx, Vy (VF = NOT borrow)
          const flag = vx >= vy ? 1 : 0;
          v[x] = (vx - vy) & 0xFF;
          v[0xF] = flag;
          return;
        }
        case 0x6: { // SHR Vx (in-place modern CHIP-8 semantics)
          const flag = vx & 0x1;
          v[x] = vx >> 1;
          v[0xF] = flag;
          return;
        }
        case 0x7: { // SUBN Vx, Vy (VF = NOT borrow of Vy - Vx)
          const flag = vy >= vx ? 1 : 0;
          v[x] = (vy - vx) & 0xFF;
          v[0xF] = flag;
          return;
        }
        case 0xE: { // SHL Vx (in-place modern CHIP-8 semantics)
          const flag = (vx & 0x80) !== 0 ? 1 : 0;
          v[x] = (vx << 1) & 0xFF;
          v[0xF] = flag;
          return;
        }
        default:
          this._fail('非法 Opcode 0x' + hex(opcode, 4) + ' @ 0x' + hex(opPc, 3));
      }
    }

    _executeMisc(x, nn, vx, opcode, opPc) {
      const v = this.v;
      switch (nn) {
        case 0x07: // LD Vx, DT
          v[x] = this.dt;
          return;
        case 0x0A: // LD Vx, K (blocking key wait)
          this.waitingForKey = x;
          return;
        case 0x15: // LD DT, Vx
          this.dt = vx;
          return;
        case 0x18: // LD ST, Vx
          this.st = vx;
          return;
        case 0x1E: // ADD I, Vx
          this.i = (this.i + vx) & 0xFFF;
          return;
        case 0x29: // LD F, Vx
          this.i = FONT_ADDRESS + ((vx & 0xF) * 5);
          return;
        case 0x33: { // LD B, Vx (BCD)
          const value = vx;
          const base = this.i;
          this.memory[base & 0xFFF] = Math.floor(value / 100) % 10;
          this.memory[(base + 1) & 0xFFF] = Math.floor(value / 10) % 10;
          this.memory[(base + 2) & 0xFFF] = value % 10;
          this.memoryVersion++;
          return;
        }
        case 0x55: { // LD [I], Vx (store V0..Vx, then I += x + 1)
          const base = this.i;
          for (let k = 0; k <= x; k++) this.memory[(base + k) & 0xFFF] = v[k];
          this.i = (base + x + 1) & 0xFFF;
          this.memoryVersion++;
          return;
        }
        case 0x65: { // LD Vx, [I] (load V0..Vx, then I += x + 1)
          const base = this.i;
          const vals = [];
          for (let k = 0; k <= x; k++) vals.push(this.memory[(base + k) & 0xFFF]);
          for (let k = 0; k <= x; k++) v[k] = vals[k];
          this.i = (base + x + 1) & 0xFFF;
          return;
        }
        default:
          this._fail('非法 Opcode 0x' + hex(opcode, 4) + ' @ 0x' + hex(opPc, 3));
      }
    }

    _draw(x, y, rows) {
      const startX = this.v[x] & (DISPLAY_WIDTH - 1);
      const startY = this.v[y] & (DISPLAY_HEIGHT - 1);
      let collision = 0;

      for (let row = 0; row < rows; row++) {
        const byte = this.memory[(this.i + row) & 0xFFF];
        if (byte === 0) continue;
        const py = (startY + row) & (DISPLAY_HEIGHT - 1);
        for (let col = 0; col < 8; col++) {
          if ((byte & (0x80 >> col)) === 0) continue;
          const px = (startX + col) & (DISPLAY_WIDTH - 1);
          const index = py * DISPLAY_WIDTH + px;
          if (this.display[index] === 1) collision = 1;
          this.display[index] ^= 1;
        }
      }

      this.v[0xF] = collision;
      this.drawCount++;
      this.displayVersion++;
      this.lastDisplayOpCycle = this.cycles;
    }

    /** Independent 60 Hz timer tick: DT and ST each decrement once, clamped at zero. */
    tickTimers() {
      if (this.dt > 0) this.dt--;
      if (this.st > 0) this.st--;
      this.timerTicks++;
    }

    /** Press one hex key (0-F). Returns true when the press satisfied FX0A. */
    keyDown(key) {
      if (!Number.isInteger(key) || key < 0 || key > 15) return false;
      if (this.keys[key]) return false;
      this.keys[key] = 1;
      if (this.waitingForKey !== null) {
        this.v[this.waitingForKey] = key;
        this.waitingForKey = null;
        return true;
      }
      return false;
    }

    keyUp(key) {
      if (!Number.isInteger(key) || key < 0 || key > 15) return false;
      const wasDown = this.keys[key] === 1;
      this.keys[key] = 0;
      return wasDown;
    }

    releaseAllKeys() {
      this.keys.fill(0);
    }
  }

  /* ======================================================================
   * Assembler
   * ==================================================================== */
  class AsmError extends Error {
    constructor(code, message) {
      super(message);
      this.name = 'AsmError';
      this.code = code;
    }
  }

  function asmFail(code, message) {
    throw new AsmError(code, message);
  }

  function parseNumberToken(token) {
    if (typeof token !== 'string' || token.length === 0) return null;
    let value;
    if (/^0[xX][0-9a-fA-F]+$/.test(token)) {
      value = parseInt(token.slice(2), 16);
    } else if (/^[0-9]+$/.test(token)) {
      value = parseInt(token, 10);
    } else {
      return null;
    }
    if (!Number.isSafeInteger(value) || value < 0) return null;
    return value;
  }

  function splitOperands(text) {
    const normalized = String(text || '').replace(/\[\s*I\s*\]/gi, '[I]');
    const trimmed = normalized.trim();
    if (!trimmed) return [];
    return trimmed.split(/[\s,]+/).filter(Boolean);
  }

  function parseRegister(token, context) {
    const m = /^[vV]([0-9a-fA-F])$/.exec(token);
    if (!m) {
      asmFail('INVALID_REGISTER', (context ? context + '：' : '') + '无效寄存器 "' + token + '"（应为 V0–VF）');
    }
    return parseInt(m[1], 16);
  }

  function tryRegister(token) {
    const m = /^[vV]([0-9a-fA-F])$/.exec(token);
    return m ? parseInt(m[1], 16) : null;
  }

  function parseImmediate(token, max, bits, context) {
    const value = parseNumberToken(token);
    if (value === null) {
      if (/^[vV].*/.test(token)) parseRegister(token, context);
      asmFail('INVALID_IMMEDIATE', context + '：无效立即数 "' + token + '"（支持十进制或 0x 十六进制）');
    }
    if (value > max) {
      asmFail('IMMEDIATE_OUT_OF_RANGE', context + '：立即数 "' + token + '" 超出 ' + bits + ' 位范围 (0–' + max + ')');
    }
    return value;
  }

  function expectArgs(mnemonic, args, allowedCounts, usage) {
    if (!allowedCounts.includes(args.length)) {
      asmFail('INVALID_OPERANDS', mnemonic + ' 操作数数量错误（实际 ' + args.length + ' 个）；用法：' + usage);
    }
  }

  function encodeInstruction(stmt) {
    const m = stmt.mnemonic;
    const args = splitOperands(stmt.operandStr);
    const original = stmt.mnemonic;

    const resolveAddress = (token, context) => {
      let value;
      if (Object.prototype.hasOwnProperty.call(stmt.labels, token)) {
        value = stmt.labels[token];
      } else {
        const parsed = parseNumberToken(token);
        if (parsed !== null) value = parsed;
        else {
          if (/^[vV][0-9a-fA-F]$/.test(token) || token.toUpperCase() === '[I]') {
            asmFail('INVALID_OPERAND', context + '：需要 12 位地址，不能使用 "' + token + '"');
          }
          asmFail('UNDEFINED_LABEL', context + '：未定义标签 "' + token + '"');
        }
      }
      if (value < 0 || value > 0xFFF) {
        asmFail('ADDRESS_OUT_OF_RANGE', context + '：地址 "' + token + '" (0x' + value.toString(16).toUpperCase() + ') 超出 12 位范围 (0x000–0xFFF)');
      }
      return value;
    };

    const imm8 = (token, what) => parseImmediate(token, 0xFF, 8, (what || m));
    const imm4 = (token, what) => parseImmediate(token, 0xF, 4, (what || m));

    switch (m) {
      case 'CLS':
        expectArgs(m, args, [0], 'CLS');
        return [0x00, 0xE0];
      case 'RET':
        expectArgs(m, args, [0], 'RET');
        return [0x00, 0xEE];

      case 'JP': {
        if (args.length === 2) {
          const rx = parseRegister(args[0], 'JP');
          if (rx !== 0) asmFail('INVALID_OPERAND', 'JP 仅支持 JP addr 或 JP V0, addr');
          const addr = resolveAddress(args[1], 'JP');
          return [0xB0 | ((addr >> 8) & 0xF), addr & 0xFF];
        }
        expectArgs(m, args, [1], 'JP addr 或 JP V0, addr');
        const addr = resolveAddress(args[0], 'JP');
        return [0x10 | ((addr >> 8) & 0xF), addr & 0xFF];
      }

      case 'BNNN': {
        expectArgs(m, args, [1], 'BNNN addr');
        const addr = resolveAddress(args[0], 'BNNN');
        return [0xB0 | ((addr >> 8) & 0xF), addr & 0xFF];
      }

      case 'CALL': {
        expectArgs(m, args, [1], 'CALL addr');
        const addr = resolveAddress(args[0], 'CALL');
        return [0x20 | ((addr >> 8) & 0xF), addr & 0xFF];
      }

      case 'SE':
      case 'SNE': {
        expectArgs(m, args, [2], m + ' Vx, byte 或 ' + m + ' Vx, Vy');
        const rx = parseRegister(args[0], m);
        const ry = tryRegister(args[1]);
        if (ry !== null) {
          const base = m === 'SE' ? 0x50 : 0x90;
          return [base | rx, (ry << 4) | 0x00];
        }
        if (/^[vV]/.test(args[1])) parseRegister(args[1], m);
        const byte = imm8(args[1], m);
        const base = m === 'SE' ? 0x30 : 0x40;
        return [base | rx, byte];
      }

      case 'LD': {
        expectArgs(m, args, [2], 'LD Vx, byte | LD Vx, Vy | LD I, addr | LD DT, Vx | LD [I], Vx ...');
        const destRaw = args[0];
        const srcRaw = args[1];
        const dest = destRaw.toUpperCase();
        const src = srcRaw.toUpperCase();

        if (dest === 'I') {
          const addr = resolveAddress(srcRaw, 'LD I');
          return [0xA0 | ((addr >> 8) & 0xF), addr & 0xFF];
        }
        if (dest === 'DT' || dest === 'ST') {
          const rx = parseRegister(srcRaw, 'LD ' + dest);
          return [0xF0 | rx, dest === 'DT' ? 0x15 : 0x18];
        }
        if (dest === '[I]') {
          const rx = parseRegister(srcRaw, 'LD [I]');
          return [0xF0 | rx, 0x55];
        }
        if (dest === 'F' || dest === 'B') {
          const rx = parseRegister(srcRaw, 'LD ' + dest);
          return [0xF0 | rx, dest === 'F' ? 0x29 : 0x33];
        }

        const rx = parseRegister(destRaw, 'LD');
        if (src === 'DT') return [0xF0 | rx, 0x07];
        if (src === 'ST') asmFail('INVALID_OPERAND', 'LD 不能读取 ST 声音定时器（CHIP-8 无对应指令）');
        if (src === 'K') return [0xF0 | rx, 0x0A];
        if (src === '[I]') return [0xF0 | rx, 0x65];
        if (src === 'F') return [0xF0 | rx, 0x29];
        if (src === 'B') return [0xF0 | rx, 0x33];
        if (src === 'I') asmFail('INVALID_OPERAND', 'LD Vx, I 不存在（CHIP-8 无对应指令）');

        const ry = tryRegister(srcRaw);
        if (ry !== null) return [0x80 | rx, (ry << 4) | 0x00];
        if (/^[vV]/.test(srcRaw)) parseRegister(srcRaw, 'LD');
        const byte = imm8(srcRaw, 'LD');
        return [0x60 | rx, byte];
      }

      case 'ADD': {
        expectArgs(m, args, [2], 'ADD Vx, byte | ADD Vx, Vy | ADD I, Vx');
        if (args[0].toUpperCase() === 'I') {
          const rx = parseRegister(args[1], 'ADD I');
          return [0xF0 | rx, 0x1E];
        }
        const rx = parseRegister(args[0], 'ADD');
        const ry = tryRegister(args[1]);
        if (ry !== null) return [0x80 | rx, (ry << 4) | 0x04];
        if (/^[vV]/.test(args[1])) parseRegister(args[1], 'ADD');
        return [0x70 | rx, imm8(args[1], 'ADD')];
      }

      case 'OR':
      case 'AND':
      case 'XOR':
      case 'SUB':
      case 'SUBN': {
        const n = { OR: 0x1, AND: 0x2, XOR: 0x3, SUB: 0x5, SUBN: 0x7 }[m];
        expectArgs(m, args, [2], m + ' Vx, Vy');
        const rx = parseRegister(args[0], m);
        const ry = parseRegister(args[1], m);
        return [0x80 | rx, (ry << 4) | n];
      }

      case 'SHR':
      case 'SHL': {
        expectArgs(m, args, [1, 2], m + ' Vx {, Vy}');
        const rx = parseRegister(args[0], m);
        const ry = args.length === 2 ? parseRegister(args[1], m) : 0;
        return [0x80 | rx, (ry << 4) | (m === 'SHR' ? 0x6 : 0xE)];
      }

      case 'RND': {
        expectArgs(m, args, [2], 'RND Vx, byte');
        const rx = parseRegister(args[0], 'RND');
        return [0xC0 | rx, imm8(args[1], 'RND')];
      }

      case 'DRW': {
        expectArgs(m, args, [2, 3], 'DRW Vx, Vy {, nibble}');
        const rx = parseRegister(args[0], 'DRW');
        const ry = parseRegister(args[1], 'DRW');
        const rows = args.length === 3 ? imm4(args[2], 'DRW') : 0;
        return [0xD0 | rx, (ry << 4) | rows];
      }

      case 'SKP':
      case 'SKNP': {
        expectArgs(m, args, [1], m + ' Vx');
        const rx = parseRegister(args[0], m);
        return [0xE0 | rx, m === 'SKP' ? 0x9E : 0xA1];
      }

      default:
        asmFail('UNKNOWN_MNEMONIC', '未知助记符 "' + original + '"');
    }
  }

  /**
   * Assemble CHIP-8 source text. Never throws for source errors: returns
   * { ok, errors, bytes, labels, byteCount, programStart, programEnd, statements }.
   */
  function assemble(source) {
    const text = String(source === undefined || source === null ? '' : source).replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/);
    const items = [];
    const errors = [];
    const labels = Object.create(null);

    for (let li = 0; li < lines.length; li++) {
      const lineNo = li + 1;
      const commentFree = lines[li].split(';')[0];
      let rest = commentFree.trim();
      if (!rest) continue;

      // One or more labels may share a line with an instruction.
      while (true) {
        const lm = /^([A-Za-z_.][A-Za-z0-9_.]*):(.*)$/.exec(rest);
        if (!lm) break;
        items.push({ type: 'label', name: lm[1], line: lineNo, source: commentFree.trim() });
        rest = lm[2].trim();
      }
      if (!rest) continue;

      const im = /^(\S+)(?:\s+(.*))?$/.exec(rest);
      const rawMnemonic = im[1];
      items.push({
        type: 'stmt',
        line: lineNo,
        mnemonic: rawMnemonic.toUpperCase(),
        operandStr: im[2] || '',
        source: commentFree.trim()
      });
    }

    const stmtItems = items.filter(item => item.type === 'stmt');
    if (stmtItems.length === 0) {
      errors.push({
        line: 1,
        code: 'EMPTY_PROGRAM',
        message: '源代码为空：至少需要一条指令或 DB 数据'
      });
      return {
        ok: false,
        errors: errors,
        bytes: new Uint8Array(0),
        labels: labels,
        byteCount: 0,
        programStart: PROGRAM_START,
        programEnd: PROGRAM_START,
        statements: []
      };
    }

    // Pass 1: assign labels and establish every statement's byte offset.
    let offset = 0;
    let overflowReported = false;
    const statements = [];
    for (const item of items) {
      if (item.type === 'label') {
        const address = PROGRAM_START + offset;
        if (Object.prototype.hasOwnProperty.call(labels, item.name)) {
          errors.push({
            line: item.line,
            code: 'DUPLICATE_LABEL',
            message: '标签 "' + item.name + '" 重复定义（首次定义于 0x' + hex(labels[item.name], 3) + '）'
          });
        } else {
          labels[item.name] = address;
          if (address > 0xFFF) {
            errors.push({
              line: item.line,
              code: 'ADDRESS_OUT_OF_RANGE',
              message: '标签 "' + item.name + '" 地址 0x' + address.toString(16).toUpperCase() + ' 超出 12 位地址范围 (0x000–0xFFF)'
            });
          }
        }
        continue;
      }

      let size;
      if (item.mnemonic === 'DB') {
        const vals = splitOperands(item.operandStr);
        size = vals.length;
        if (size === 0) {
          errors.push({ line: item.line, code: 'INVALID_DB', message: 'DB 至少需要一个字节值（0–255）' });
        }
      } else {
        size = 2;
      }

      item.offset = offset;
      item.address = PROGRAM_START + offset;
      item.size = size;
      statements.push(item);

      if (offset + size > MAX_PROGRAM_SIZE && !overflowReported) {
        overflowReported = true;
        errors.push({
          line: item.line,
          code: 'PROGRAM_OUT_OF_RANGE',
          message: '该行代码越过 4KB 内存边界：程序从 0x200 起最多容纳 ' + MAX_PROGRAM_SIZE + ' 字节'
        });
      }
      offset += size;
    }

    // Pass 2: encode each statement. Errors are isolated per line.
    const chunks = [];
    for (const stmt of statements) {
      stmt.labels = labels;
      let encoded;
      try {
        if (stmt.mnemonic === 'DB') {
          const vals = splitOperands(stmt.operandStr);
          if (vals.length === 0) throw new AsmError('INVALID_DB', 'DB 至少需要一个字节值（0–255）');
          encoded = [];
          for (let k = 0; k < vals.length; k++) {
            const token = vals[k];
            const value = parseNumberToken(token);
            if (value === null) {
              throw new AsmError('INVALID_DB', 'DB 的第 ' + (k + 1) + ' 个值 "' + token + '" 不是有效数字（支持十进制或 0x 十六进制）');
            }
            if (value > 0xFF) {
              throw new AsmError('IMMEDIATE_OUT_OF_RANGE', 'DB 值 "' + token + '" 超出 8 位范围 (0–255)');
            }
            encoded.push(value);
          }
        } else {
          encoded = encodeInstruction(stmt);
        }
      } catch (err) {
        if (err instanceof AsmError) {
          errors.push({ line: stmt.line, code: err.code, message: err.message });
        } else {
          errors.push({ line: stmt.line, code: 'INTERNAL_ERROR', message: '汇编内部错误：' + (err && err.message ? err.message : String(err)) });
        }
        // Keep offsets stable for the remaining lines/labels.
        encoded = new Array(stmt.size).fill(0);
      }
      stmt.bytes = encoded;
      chunks.push(encoded);
    }

    errors.sort((a, b) => a.line - b.line || a.code.localeCompare(b.code));
    const ok = errors.length === 0;
    let bytes = new Uint8Array(0);
    if (ok) {
      bytes = new Uint8Array(offset);
      let p = 0;
      for (const chunk of chunks) {
        for (let k = 0; k < chunk.length; k++) bytes[p++] = chunk[k] & 0xFF;
      }
    }

    const publicStatements = statements.map(s => ({
      line: s.line,
      address: s.address,
      offset: s.offset,
      size: s.size,
      mnemonic: s.mnemonic,
      operands: s.operandStr,
      bytes: s.bytes ? s.bytes.slice() : []
    }));

    return {
      ok: ok,
      errors: errors,
      bytes: bytes,
      labels: labels,
      byteCount: offset,
      programStart: PROGRAM_START,
      programEnd: PROGRAM_START + offset,
      statements: publicStatements
    };
  }

  /* ======================================================================
   * Disassembler
   * ==================================================================== */
  function formatOpcode(opcode) {
    const hi = (opcode >> 12) & 0xF;
    const x = (opcode >> 8) & 0xF;
    const y = (opcode >> 4) & 0xF;
    const n = opcode & 0xF;
    const nn = opcode & 0xFF;
    const nnn = opcode & 0xFFF;
    const h2 = '0x' + hex(nn, 2);
    const h4 = '0x' + hex(x, 1);
    const hy = 'V' + hex(y, 1);
    const hx = 'V' + hex(x, 1);

    switch (hi) {
      case 0x0:
        if (opcode === 0x00E0) return 'CLS';
        if (opcode === 0x00EE) return 'RET';
        return null;
      case 0x1: return 'JP 0x' + hex(nnn, 3);
      case 0x2: return 'CALL 0x' + hex(nnn, 3);
      case 0x3: return 'SE ' + hx + ', ' + h2;
      case 0x4: return 'SNE ' + hx + ', ' + h2;
      case 0x5: return n === 0 ? 'SE ' + hx + ', ' + hy : null;
      case 0x6: return 'LD ' + hx + ', ' + h2;
      case 0x7: return 'ADD ' + hx + ', ' + h2;
      case 0x8:
        switch (n) {
          case 0x0: return 'LD ' + hx + ', ' + hy;
          case 0x1: return 'OR ' + hx + ', ' + hy;
          case 0x2: return 'AND ' + hx + ', ' + hy;
          case 0x3: return 'XOR ' + hx + ', ' + hy;
          case 0x4: return 'ADD ' + hx + ', ' + hy;
          case 0x5: return 'SUB ' + hx + ', ' + hy;
          case 0x6: return 'SHR ' + hx;
          case 0x7: return 'SUBN ' + hx + ', ' + hy;
          case 0xE: return 'SHL ' + hx;
          default: return null;
        }
      case 0x9: return n === 0 ? 'SNE ' + hx + ', ' + hy : null;
      case 0xA: return 'LD I, 0x' + hex(nnn, 3);
      case 0xB: return 'JP V0, 0x' + hex(nnn, 3);
      case 0xC: return 'RND ' + hx + ', ' + h2;
      case 0xD: return 'DRW ' + hx + ', ' + hy + ', ' + n;
      case 0xE:
        if (nn === 0x9E) return 'SKP ' + hx;
        if (nn === 0xA1) return 'SKNP ' + hx;
        return null;
      case 0xF:
        switch (nn) {
          case 0x07: return 'LD ' + hx + ', DT';
          case 0x0A: return 'LD ' + hx + ', K';
          case 0x15: return 'LD DT, ' + hx;
          case 0x18: return 'LD ST, ' + hx;
          case 0x1E: return 'ADD I, ' + hx;
          case 0x29: return 'LD F, ' + hx;
          case 0x33: return 'LD B, ' + hx;
          case 0x55: return 'LD [I], ' + hx;
          case 0x65: return 'LD ' + hx + ', [I]';
          default: return null;
        }
      default:
        return null;
    }
  }

  function disassembleInstruction(memory, address) {
    const a = address & 0xFFF;
    const opcode = ((memory[a] || 0) << 8) | (memory[(a + 1) & 0xFFF] || 0);
    return {
      address: a,
      opcode: opcode,
      text: formatOpcode(opcode) || ('DB 0x' + hex((opcode >> 8) & 0xFF, 2) + ', 0x' + hex(opcode & 0xFF, 2))
    };
  }

  function hex(value, digits) {
    return (value >>> 0).toString(16).toUpperCase().padStart(digits, '0');
  }

  return {
    MEMORY_SIZE: MEMORY_SIZE,
    PROGRAM_START: PROGRAM_START,
    FONT_ADDRESS: FONT_ADDRESS,
    DISPLAY_WIDTH: DISPLAY_WIDTH,
    DISPLAY_HEIGHT: DISPLAY_HEIGHT,
    STACK_DEPTH: STACK_DEPTH,
    MAX_PROGRAM_SIZE: MAX_PROGRAM_SIZE,
    FONT_SET: FONT_SET,
    Chip8VM: Chip8VM,
    assemble: assemble,
    formatOpcode: formatOpcode,
    disassembleInstruction: disassembleInstruction,
    hex: hex
  };
});