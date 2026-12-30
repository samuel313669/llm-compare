"use strict";

    const FONT = [
      0xF0,0x90,0x90,0x90,0xF0, 0x20,0x60,0x20,0x20,0x70, 0xF0,0x10,0xF0,0x80,0xF0, 0xF0,0x10,0xF0,0x10,0xF0,
      0x90,0x90,0xF0,0x10,0x10, 0xF0,0x80,0xF0,0x10,0xF0, 0xF0,0x80,0xF0,0x90,0xF0, 0xF0,0x10,0x20,0x40,0x40,
      0xF0,0x90,0xF0,0x90,0xF0, 0xF0,0x90,0xF0,0x10,0xF0, 0xF0,0x90,0xF0,0x90,0x90, 0xE0,0x90,0xE0,0x90,0xE0,
      0xF0,0x80,0x80,0x80,0xF0, 0xE0,0x90,0x90,0x90,0xE0, 0xF0,0x80,0xF0,0x80,0xF0, 0xF0,0x80,0xF0,0x80,0x80
    ];
    const KEYMAP = {
      Digit1:1, Digit2:2, Digit3:3, Digit4:0xC,
      KeyQ:4, KeyW:5, KeyE:6, KeyR:0xD,
      KeyA:7, KeyS:8, KeyD:9, KeyF:0xE,
      KeyZ:0xA, KeyX:0, KeyC:0xB, KeyV:0xF
    };
    const KEY_LABELS = [
      ["1","1"],["2","2"],["3","3"],["C","4"],
      ["4","Q"],["5","W"],["6","E"],["D","R"],
      ["7","A"],["8","S"],["9","D"],["E","F"],
      ["A","Z"],["0","X"],["B","C"],["F","V"]
    ];
    const PHOSPHOR = {
      amber: { on:[255,176,0], off:[18,10,0] },
      green: { on:[80,255,120], off:[4,18,8] },
      ice: { on:[140,220,255], off:[4,10,18] }
    };

    const ROMS = {
      pong: `; Pong 人机弹球
; 左拍: 1 上 / Q 下    右拍: AI 追踪, 4/R 可接管
START:
    CLS
    LD V0, 12
    LD V1, 12
    LD V2, 31
    LD V3, 15
    LD V4, 1
    LD V5, 1
    LD V6, 0
    LD V7, 0
    CALL REDRAW
LOOP:
    LD VA, 2
    LD DT, VA
WDT:
    LD VA, DT
    SE VA, 0
    JP WDT
    CALL DRAWLP
    CALL DRAWRP
    CALL DRAWBL
    CALL CTRLL
    CALL CTRLR
    CALL STEPB
    CALL DRAWLP
    CALL DRAWRP
    CALL DRAWBL
    JP LOOP
CTRLL:
    LD VA, 1
    SKP VA
    JP CLDN
    ADD V0, 255
CLDN:
    LD VA, 4
    SKP VA
    JP CLMPL
    ADD V0, 1
CLMPL:
    LD VA, V0
    LD VB, 250
    SUB VA, VB
    SE VF, 1
    JP CLMAX
    LD V0, 0
CLMAX:
    LD VA, 26
    LD VB, V0
    SUB VA, VB
    SE VF, 0
    RET
    LD V0, 26
    RET
CTRLR:
    LD VA, 12
    SKP VA
    JP CRR
    ADD V1, 255
    JP CLMPR
CRR:
    LD VA, 13
    SKP VA
    JP CRAI
    ADD V1, 1
    JP CLMPR
CRAI:
    LD VA, V1
    ADD VA, 2
    LD VB, V3
    SUB VB, VA
    SE VF, 0
    JP CRDN
    ADD V1, 255
    JP CLMPR
CRDN:
    LD VA, V1
    ADD VA, 3
    LD VB, VA
    SUB VB, V3
    SE VF, 0
    JP CLMPR
    ADD V1, 1
CLMPR:
    LD VA, V1
    LD VB, 250
    SUB VA, VB
    SE VF, 1
    JP CRMAX
    LD V1, 0
CRMAX:
    LD VA, 26
    LD VB, V1
    SUB VA, VB
    SE VF, 0
    RET
    LD V1, 26
    RET
STEPB:
    ADD V2, V4
    ADD V3, V5
    LD VA, V3
    SE VA, 0
    JP SBBOT
    LD V3, 1
    LD V5, 1
SBBOT:
    LD VA, 30
    LD VB, V3
    SUB VA, VB
    SE VF, 0
    JP SBLEFT
    LD V3, 30
    LD V5, 255
SBLEFT:
    SE V2, 0
    JP SBRIGHT
    ADD V7, 1
    LD VA, 4
    LD ST, VA
    CALL MISS
    RET
SBRIGHT:
    SE V2, 63
    JP SBLPAD
    ADD V6, 1
    LD VA, 4
    LD ST, VA
    CALL MISS
    RET
SBLPAD:
    SE V4, 255
    JP SBRPAD
    SE V2, 3
    JP SBRPAD
    LD VA, V3
    LD VB, V0
    SUB VA, VB
    SE VF, 1
    JP SBRPAD
    LD VA, V0
    ADD VA, 5
    LD VB, V3
    SUB VA, VB
    SE VF, 1
    JP SBRPAD
    LD V4, 1
    LD V2, 4
    RET
SBRPAD:
    SE V4, 1
    RET
    SE V2, 60
    RET
    LD VA, V3
    LD VB, V1
    SUB VA, VB
    SE VF, 1
    RET
    LD VA, V1
    ADD VA, 5
    LD VB, V3
    SUB VA, VB
    SE VF, 1
    RET
    LD V4, 255
    LD V2, 59
    RET
MISS:
    SE V6, 16
    JP MISS1
    LD V6, 15
MISS1:
    SE V7, 16
    JP MISS2
    LD V7, 15
MISS2:
    LD V2, 31
    LD V3, 15
    SE V4, 1
    JP MISS3
    LD V4, 255
    JP MISS4
MISS3:
    LD V4, 1
MISS4:
    CLS
    CALL REDRAW
    RET
REDRAW:
    CALL DRAWSCORE
    CALL DRAWNET
    CALL DRAWLP
    CALL DRAWRP
    CALL DRAWBL
    RET
DRAWLP:
    LD VA, 2
    LD I, PAD
    DRW VA, V0, 6
    RET
DRAWRP:
    LD VA, 61
    LD I, PAD
    DRW VA, V1, 6
    RET
DRAWBL:
    LD I, BALL
    DRW V2, V3, 1
    RET
DRAWSCORE:
    LD VA, 20
    LD VB, 0
    LD F, V6
    DRW VA, VB, 5
    LD VA, 40
    LD F, V7
    DRW VA, VB, 5
    RET
DRAWNET:
    LD I, NET
    LD VA, 32
    LD VB, 1
    DRW VA, VB, 1
    LD VB, 5
    DRW VA, VB, 1
    LD VB, 9
    DRW VA, VB, 1
    LD VB, 13
    DRW VA, VB, 1
    LD VB, 17
    DRW VA, VB, 1
    LD VB, 21
    DRW VA, VB, 1
    LD VB, 25
    DRW VA, VB, 1
    LD VB, 29
    DRW VA, VB, 1
    RET
PAD:
    DB 0x80, 0x80, 0x80, 0x80, 0x80, 0x80
BALL:
    DB 0x80
NET:
    DB 0x80
`,
      breakout: `; 打砖块: Q/A 左移, E/D 右移
; 24 块砖, 碰砖加分, 掉球扣命
START:
    CLS
    LD V0, 28
    LD V1, 31
    LD V2, 27
    LD V3, 1
    LD V4, 255
    LD V5, 0
    LD V6, 24
    LD V7, 3
    CALL DRAWSCORE
    CALL DRAWLIFE
    CALL DRAWBRICKS
    CALL DRAWPAD
    CALL DRAWBALL
LOOP:
    LD V8, 2
    LD DT, V8
WAIT:
    LD V8, DT
    SE V8, 0
    JP WAIT
    CALL DRAWPAD
    CALL DRAWBALL
    CALL MOVEPAD
    CALL MOVEBALL
    CALL DRAWPAD
    CALL DRAWBALL
    SE V6, 0
    JP CHKDEAD
    JP WINGAME
CHKDEAD:
    SE V7, 0
    JP LOOP
    JP LOSEGAME
MOVEPAD:
    LD V8, 4
    SKP V8
    JP MPL2
    ADD V0, 254
MPL2:
    LD V8, 7
    SKP V8
    JP MPR1
    ADD V0, 254
MPR1:
    LD V8, 6
    SKP V8
    JP MPR2
    ADD V0, 2
MPR2:
    LD V8, 9
    SKP V8
    JP MPCL
    ADD V0, 2
MPCL:
    LD V8, V0
    LD V9, 250
    SUB V8, V9
    SE VF, 1
    JP MPMAX
    LD V0, 0
MPMAX:
    LD V8, 56
    LD V9, V0
    SUB V8, V9
    SE VF, 0
    RET
    LD V0, 56
    RET
MOVEBALL:
    ADD V1, V3
    ADD V2, V4
    SE V1, 0
    JP MBLEFT
    LD V1, 1
    LD V3, 1
MBLEFT:
    SE V1, 63
    JP MBTOP
    LD V1, 62
    LD V3, 255
MBTOP:
    SE V2, 0
    JP MBBOT
    LD V2, 1
    LD V4, 1
MBBOT:
    LD V8, 31
    SE V2, 31
    JP MBPAD
    LD V2, 27
    LD V1, 31
    LD V4, 255
    CALL DRAWLIFE
    ADD V7, 255
    LD V8, 6
    LD ST, V8
    CLS
    CALL DRAWSCORE
    CALL DRAWLIFE
    CALL DRAWBRICKS
    RET
MBPAD:
    SE V4, 1
    JP MBBRK
    SE V2, 29
    JP MBBRK
    LD V8, V1
    LD V9, V0
    SUB V8, V9
    SE VF, 1
    JP MBBRK
    LD V8, V0
    ADD V8, 7
    LD V9, V1
    SUB V8, V9
    SE VF, 1
    JP MBBRK
    LD V4, 255
    LD V2, 28
MBBRK:
    LD V8, 6
    LD V9, V2
    SUB V8, V9
    SE VF, 1
    RET
    LD V8, V2
    SHR V8
    LD V9, 3
    LD VA, V8
    SUB VA, V9
    SE VF, 0
    RET
    LD VD, V1
    SHR VD
    SHR VD
    SHR VD
    LD VE, V8
    SHL VE
    SHL VE
    SHL VE
    ADD VE, VD
    LD VA, V0
    LD I, BRKMAP
    ADD I, VE
    LD V0, [I]
    LD VB, V0
    LD V0, VA
    SE VB, 1
    RET
    LD VA, V0
    LD I, BRKMAP
    ADD I, VE
    LD V0, 0
    LD [I], V0
    LD V0, VA
    LD V8, VD
    SHL V8
    SHL V8
    SHL V8
    LD V9, V2
    SHR V9
    SHL V9
    LD I, BRKSPR
    DRW V8, V9, 2
    LD V4, V4
    SE V4, 1
    JP BRKUP
    LD V4, 255
    JP BRKS
BRKUP:
    LD V4, 1
BRKS:
    CALL DRAWSCORE
    ADD V5, 1
    ADD V6, 255
    LD V8, 3
    LD ST, V8
    CALL DRAWSCORE
    RET
DRAWPAD:
    LD I, PAD
    LD V8, 30
    DRW V0, V8, 1
    RET
DRAWBALL:
    LD I, BALL
    DRW V1, V2, 1
    RET
DRAWSCORE:
    LD V8, 0
    LD V9, 26
    LD F, V5
    DRW V8, V9, 5
    RET
DRAWLIFE:
    LD V8, 58
    LD V9, 26
    LD F, V7
    DRW V8, V9, 5
    RET
DRAWBRICKS:
    LD VC, 0
DBLP:
    LD VA, V0
    LD I, BRKMAP
    ADD I, VC
    LD V0, [I]
    LD V9, V0
    LD V0, VA
    SE V9, 1
    JP DBNEXT
    LD V8, VC
    LD VA, 7
    AND V8, VA
    SHL V8
    SHL V8
    SHL V8
    LD V9, VC
    SHR V9
    SHR V9
    SHR V9
    SHL V9
    LD I, BRKSPR
    DRW V8, V9, 2
DBNEXT:
    ADD VC, 1
    SE VC, 24
    JP DBLP
    RET
WINGAME:
    CLS
    LD V8, 24
    LD V9, 12
    LD VA, 10
    LD F, VA
    DRW V8, V9, 5
    LD V8, 8
    LD ST, V8
HALT1:
    JP HALT1
LOSEGAME:
    CLS
    LD V8, 24
    LD V9, 12
    LD VA, 11
    LD F, VA
    DRW V8, V9, 5
HALT2:
    JP HALT2
PAD:
    DB 0xFF
BALL:
    DB 0x80
BRKSPR:
    DB 0xFF, 0xFF
BRKMAP:
    DB 1,1,1,1,1,1,1,1
    DB 1,1,1,1,1,1,1,1
    DB 1,1,1,1,1,1,1,1
`,
      stars: `; 星空靶心射击
; Q/A 左移  E/D 右移  W/S 开火
START:
    CLS
    LD V0, 30
    LD V1, 0
    LD V2, 0
    LD V3, 0
    LD V4, 10
    LD V5, 3
    LD V6, 1
    LD V7, 0
    CALL INITSTAR
    CALL DRAWSCORE
    CALL DRAWALL
LOOP:
    LD V8, 2
    LD DT, V8
WAIT:
    LD V8, DT
    SE V8, 0
    JP WAIT
    CALL ERASEALL
    CALL INPUT
    CALL MOVEBUL
    CALL MOVEFOE
    CALL MOVESTAR
    CALL HITTEST
    CALL DRAWALL
    JP LOOP
INPUT:
    LD V8, 4
    SKP V8
    JP INA
    ADD V0, 254
INA:
    LD V8, 7
    SKP V8
    JP INR
    ADD V0, 254
INR:
    LD V8, 6
    SKP V8
    JP IND
    ADD V0, 2
IND:
    LD V8, 9
    SKP V8
    JP INCL
    ADD V0, 2
INCL:
    LD V8, V0
    LD V9, 250
    SUB V8, V9
    SE VF, 1
    JP INMAX
    LD V0, 0
INMAX:
    LD V8, 60
    LD V9, V0
    SUB V8, V9
    SE VF, 0
    JP INFIRE
    LD V0, 60
INFIRE:
    SE V3, 0
    JP INW
    JP INS
INW:
    LD V8, 5
    SKP V8
    JP INS
    JP FIRE
INS:
    LD V8, 8
    SKP V8
    RET
FIRE:
    LD V3, 1
    LD V1, V0
    ADD V1, 2
    LD V2, 26
    LD V8, 2
    LD ST, V8
    RET
MOVEBUL:
    SE V3, 1
    RET
    ADD V2, 254
    LD V8, V2
    LD V9, 200
    SUB V8, V9
    SE VF, 1
    RET
    LD V3, 0
    RET
MOVEFOE:
    ADD V4, V6
    SE V4, 1
    JP MF2
    LD V6, 1
    ADD V5, 1
MF2:
    SE V4, 56
    JP MF3
    LD V6, 255
    ADD V5, 1
MF3:
    SE V5, 22
    RET
    LD V5, 2
    RET
MOVESTAR:
    LD VC, 0
MSLP:
    LD VA, V0
    LD I, STARY
    ADD I, VC
    LD V0, [I]
    LD V8, V0
    LD V0, VA
    ADD V8, 1
    SE V8, 32
    JP MSOK
    LD V8, 0
    RND V9, 63
    LD VA, V0
    LD V0, V9
    LD I, STARX
    ADD I, VC
    LD [I], V0
    LD V0, VA
MSOK:
    LD VA, V0
    LD V0, V8
    LD I, STARY
    ADD I, VC
    LD [I], V0
    LD V0, VA
    ADD VC, 1
    SE VC, 8
    JP MSLP
    RET
HITTEST:
    SE V3, 1
    RET
    LD V8, V1
    LD V9, V4
    SUB V8, V9
    SE VF, 1
    RET
    LD V8, V4
    ADD V8, 6
    LD V9, V1
    SUB V8, V9
    SE VF, 1
    RET
    LD V8, V2
    LD V9, V5
    SUB V8, V9
    SE VF, 1
    RET
    LD V8, V5
    ADD V8, 4
    LD V9, V2
    SUB V8, V9
    SE VF, 1
    RET
    LD V3, 0
    CALL DRAWSCORE
    ADD V7, 1
    SE V7, 16
    JP HIT2
    LD V7, 15
HIT2:
    LD V4, 8
    LD V5, 2
    LD V8, 5
    LD ST, V8
    CALL DRAWSCORE
    RET
INITSTAR:
    LD VC, 0
ISLP:
    RND V8, 63
    RND V9, 31
    LD VA, V0
    LD V0, V8
    LD I, STARX
    ADD I, VC
    LD [I], V0
    LD V0, V9
    LD I, STARY
    ADD I, VC
    LD [I], V0
    LD V0, VA
    ADD VC, 1
    SE VC, 8
    JP ISLP
    RET
DRAWALL:
    CALL DRAWSTARS
    CALL DRAWFOE
    CALL DRAWSHIP
    CALL DRAWBUL
    RET
ERASEALL:
    CALL DRAWSTARS
    CALL DRAWFOE
    CALL DRAWSHIP
    CALL DRAWBUL
    RET
DRAWSTARS:
    LD VC, 0
DSLP:
    LD VA, V0
    LD I, STARX
    ADD I, VC
    LD V0, [I]
    LD V8, V0
    LD I, STARY
    ADD I, VC
    LD V0, [I]
    LD V9, V0
    LD V0, VA
    LD I, PIXEL
    DRW V8, V9, 1
    ADD VC, 1
    SE VC, 8
    JP DSLP
    RET
DRAWFOE:
    LD I, FOE
    DRW V4, V5, 4
    RET
DRAWSHIP:
    LD I, SHIP
    LD V8, 28
    DRW V0, V8, 3
    RET
DRAWBUL:
    SE V3, 1
    RET
    LD I, PIXEL
    DRW V1, V2, 1
    RET
DRAWSCORE:
    LD V8, 0
    LD V9, 0
    LD F, V7
    DRW V8, V9, 5
    RET
SHIP:
    DB 0x20, 0x70, 0xF8
FOE:
    DB 0x7E, 0xDB, 0xFF, 0x5A
PIXEL:
    DB 0x80
STARX:
    DB 0,0,0,0,0,0,0,0
STARY:
    DB 0,0,0,0,0,0,0,0
`
    };

    class Chip8 {
      constructor() {
        this.mem = new Uint8Array(4096);
        this.V = new Uint8Array(16);
        this.I = 0;
        this.pc = 0x200;
        this.sp = 0;
        this.stack = new Uint16Array(16);
        this.dt = 0;
        this.st = 0;
        this.display = new Uint8Array(64 * 32);
        this.keys = new Uint8Array(16);
        this.waiting = false;
        this.waitReg = 0;
        this.waitKey = -1;
        this.rom = new Uint8Array(0);
        this.drawFlag = true;
        this.halted = false;
        this.lastError = "";
        this.resetCore();
      }
      resetCore() {
        this.mem.fill(0);
        this.mem.set(FONT, 0x50);
        this.V.fill(0);
        this.I = 0;
        this.pc = 0x200;
        this.sp = 0;
        this.stack.fill(0);
        this.dt = 0;
        this.st = 0;
        this.display.fill(0);
        this.keys.fill(0);
        this.waiting = false;
        this.waitReg = 0;
        this.waitKey = -1;
        this.drawFlag = true;
        this.halted = false;
        this.lastError = "";
        if (this.rom.length) this.mem.set(this.rom, 0x200);
      }
      loadRom(bytes) {
        this.rom = bytes.slice(0, 3584);
        this.resetCore();
      }
      tickTimers() {
        if (this.dt > 0) this.dt--;
        if (this.st > 0) this.st--;
      }
      setKey(k, down) {
        this.keys[k] = down ? 1 : 0;
        if (this.waiting) {
          if (this.waitKey < 0 && down) this.waitKey = k;
          else if (this.waitKey === k && !down) {
            this.V[this.waitReg] = k;
            this.waiting = false;
            this.waitKey = -1;
          }
        }
      }
      step() {
        if (this.halted || this.waiting) return;
        if (this.pc < 0 || this.pc > 0xFFE) {
          this.halted = true;
          this.lastError = "PC 越界";
          return;
        }
        const op = (this.mem[this.pc] << 8) | this.mem[this.pc + 1];
        this.pc = (this.pc + 2) & 0xFFF;
        this.exec(op);
      }
      exec(op) {
        const nnn = op & 0x0FFF;
        const nn = op & 0x00FF;
        const n = op & 0x000F;
        const x = (op >> 8) & 0xF;
        const y = (op >> 4) & 0xF;
        switch (op & 0xF000) {
          case 0x0000:
            if (op === 0x00E0) { this.display.fill(0); this.drawFlag = true; }
            else if (op === 0x00EE) {
              if (this.sp === 0) { this.halted = true; this.lastError = "栈下溢"; return; }
              this.sp--;
              this.pc = this.stack[this.sp];
            } else if (op !== 0x0000) {
              this.halted = true;
              this.lastError = "未知指令 0x" + op.toString(16).toUpperCase();
            }
            break;
          case 0x1000: this.pc = nnn; break;
          case 0x2000:
            if (this.sp >= 16) { this.halted = true; this.lastError = "栈溢出"; return; }
            this.stack[this.sp++] = this.pc;
            this.pc = nnn;
            break;
          case 0x3000: if (this.V[x] === nn) this.pc = (this.pc + 2) & 0xFFF; break;
          case 0x4000: if (this.V[x] !== nn) this.pc = (this.pc + 2) & 0xFFF; break;
          case 0x5000:
            if (n !== 0) { this.halted = true; this.lastError = "未知指令"; return; }
            if (this.V[x] === this.V[y]) this.pc = (this.pc + 2) & 0xFFF;
            break;
          case 0x6000: this.V[x] = nn; break;
          case 0x7000: this.V[x] = (this.V[x] + nn) & 0xFF; break;
          case 0x8000: this.alu(x, y, n); break;
          case 0x9000:
            if (n !== 0) { this.halted = true; this.lastError = "未知指令"; return; }
            if (this.V[x] !== this.V[y]) this.pc = (this.pc + 2) & 0xFFF;
            break;
          case 0xA000: this.I = nnn; break;
          case 0xB000: this.pc = (nnn + this.V[0]) & 0xFFF; break;
          case 0xC000: this.V[x] = (Math.random() * 256 | 0) & nn; break;
          case 0xD000: this.draw(this.V[x], this.V[y], n); break;
          case 0xE000:
            if (nn === 0x9E) { if (this.keys[this.V[x] & 0xF]) this.pc = (this.pc + 2) & 0xFFF; }
            else if (nn === 0xA1) { if (!this.keys[this.V[x] & 0xF]) this.pc = (this.pc + 2) & 0xFFF; }
            else { this.halted = true; this.lastError = "未知指令"; }
            break;
          case 0xF000: this.fx(x, nn); break;
          default:
            this.halted = true;
            this.lastError = "未知指令";
        }
      }
      alu(x, y, n) {
        const vx = this.V[x], vy = this.V[y];
        switch (n) {
          case 0x0: this.V[x] = vy; break;
          case 0x1: this.V[x] = vx | vy; break;
          case 0x2: this.V[x] = vx & vy; break;
          case 0x3: this.V[x] = vx ^ vy; break;
          case 0x4: {
            const s = vx + vy;
            this.V[x] = s & 0xFF;
            this.V[0xF] = s > 255 ? 1 : 0;
            break;
          }
          case 0x5: {
            const noBorrow = vx >= vy ? 1 : 0;
            this.V[x] = (vx - vy) & 0xFF;
            this.V[0xF] = noBorrow;
            break;
          }
          case 0x6: {
            const lsb = vx & 1;
            this.V[x] = vx >> 1;
            this.V[0xF] = lsb;
            break;
          }
          case 0x7: {
            const noBorrow = vy >= vx ? 1 : 0;
            this.V[x] = (vy - vx) & 0xFF;
            this.V[0xF] = noBorrow;
            break;
          }
          case 0xE: {
            const msb = (vx >> 7) & 1;
            this.V[x] = (vx << 1) & 0xFF;
            this.V[0xF] = msb;
            break;
          }
          default:
            this.halted = true;
            this.lastError = "未知 ALU 指令";
        }
      }
      fx(x, nn) {
        switch (nn) {
          case 0x07: this.V[x] = this.dt; break;
          case 0x0A:
            this.waiting = true;
            this.waitReg = x;
            this.waitKey = -1;
            break;
          case 0x15: this.dt = this.V[x]; break;
          case 0x18: this.st = this.V[x]; break;
          case 0x1E: this.I = (this.I + this.V[x]) & 0xFFFF; break;
          case 0x29: this.I = 0x50 + ((this.V[x] & 0xF) * 5); break;
          case 0x33:
            this.mem[this.I & 0xFFF] = Math.floor(this.V[x] / 100);
            this.mem[(this.I + 1) & 0xFFF] = Math.floor(this.V[x] / 10) % 10;
            this.mem[(this.I + 2) & 0xFFF] = this.V[x] % 10;
            break;
          case 0x55:
            for (let i = 0; i <= x; i++) this.mem[(this.I + i) & 0xFFF] = this.V[i];
            this.I = (this.I + x + 1) & 0xFFFF;
            break;
          case 0x65:
            for (let i = 0; i <= x; i++) this.V[i] = this.mem[(this.I + i) & 0xFFF];
            this.I = (this.I + x + 1) & 0xFFFF;
            break;
          default:
            this.halted = true;
            this.lastError = "未知指令 FX";
        }
      }
      draw(vx, vy, n) {
        const x0 = vx & 63;
        const y0 = vy & 31;
        this.V[0xF] = 0;
        for (let row = 0; row < n; row++) {
          const spr = this.mem[(this.I + row) & 0xFFF];
          const py = y0 + row;
          if (py > 31) continue;
          for (let bit = 0; bit < 8; bit++) {
            if ((spr & (0x80 >> bit)) === 0) continue;
            const px = x0 + bit;
            if (px > 63) continue;
            const idx = py * 64 + px;
            if (this.display[idx]) this.V[0xF] = 1;
            this.display[idx] ^= 1;
          }
        }
        this.drawFlag = true;
      }
    }

    function hex(n, w) {
      return n.toString(16).toUpperCase().padStart(w, "0");
    }

    function disasm(op) {
      const nnn = op & 0x0FFF, nn = op & 0xFF, n = op & 0xF;
      const x = (op >> 8) & 0xF, y = (op >> 4) & 0xF;
      const X = "V" + x.toString(16).toUpperCase();
      const Y = "V" + y.toString(16).toUpperCase();
      switch (op & 0xF000) {
        case 0x0000:
          if (op === 0x00E0) return "CLS";
          if (op === 0x00EE) return "RET";
          return "SYS " + hex(nnn, 3);
        case 0x1000: return "JP " + hex(nnn, 3);
        case 0x2000: return "CALL " + hex(nnn, 3);
        case 0x3000: return "SE " + X + ", " + nn;
        case 0x4000: return "SNE " + X + ", " + nn;
        case 0x5000: return n === 0 ? "SE " + X + ", " + Y : "DW " + hex(op, 4);
        case 0x6000: return "LD " + X + ", " + nn;
        case 0x7000: return "ADD " + X + ", " + nn;
        case 0x8000: {
          const map = {0:"LD",1:"OR",2:"AND",3:"XOR",4:"ADD",5:"SUB",6:"SHR",7:"SUBN",0xE:"SHL"};
          return map[n] ? map[n] + " " + X + ", " + Y : "DW " + hex(op, 4);
        }
        case 0x9000: return n === 0 ? "SNE " + X + ", " + Y : "DW " + hex(op, 4);
        case 0xA000: return "LD I, " + hex(nnn, 3);
        case 0xB000: return "JP V0, " + hex(nnn, 3);
        case 0xC000: return "RND " + X + ", " + nn;
        case 0xD000: return "DRW " + X + ", " + Y + ", " + n;
        case 0xE000:
          if (nn === 0x9E) return "SKP " + X;
          if (nn === 0xA1) return "SKNP " + X;
          return "DW " + hex(op, 4);
        case 0xF000: {
          const m = {0x07:"LD "+X+", DT",0x0A:"LD "+X+", K",0x15:"LD DT, "+X,0x18:"LD ST, "+X,
            0x1E:"ADD I, "+X,0x29:"LD F, "+X,0x33:"LD B, "+X,0x55:"LD [I], "+X,0x65:"LD "+X+", [I]"};
          return m[nn] || ("DW " + hex(op, 4));
        }
        default: return "DW " + hex(op, 4);
      }
    }

    function parseNumber(tok) {
      if (/^0x[0-9a-f]+$/i.test(tok)) return parseInt(tok, 16);
      if (/^[0-9]+$/.test(tok)) return parseInt(tok, 10);
      if (/^\$[0-9a-f]+$/i.test(tok)) return parseInt(tok.slice(1), 16);
      return null;
    }
    function isReg(tok) { return /^V[0-9A-F]$/i.test(tok); }
    function regIndex(tok) { return parseInt(tok[1], 16); }

    function assemble(source) {
      const lines = source.replace(/\r\n/g, "\n").split("\n");
      const labels = Object.create(null);
      const items = [];
      let addr = 0x200;
      const errors = [];

      function err(line, msg) { errors.push("第 " + line + " 行: " + msg); }

      for (let i = 0; i < lines.length; i++) {
        const lineNo = i + 1;
        let raw = lines[i].replace(/;.*$/, "").trim();
        if (!raw) continue;
        let label = null;
        const lm = raw.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:(.*)$/);
        if (lm) {
          label = lm[1].toUpperCase();
          if (labels[label] != null) err(lineNo, "标签重复 " + lm[1]);
          labels[label] = addr;
          raw = lm[2].trim();
          if (!raw) continue;
        }
        const parts = raw.replace(/,/g, " ").trim().split(/\s+/);
        const mnem = parts[0].toUpperCase();
        const args = parts.slice(1);
        let size = 2;
        if (mnem === "DB") {
          if (!args.length) err(lineNo, "DB 缺少数据");
          size = 0;
          for (const a of args) {
            const n = parseNumber(a);
            if (n == null) {
              if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(a)) size += 1;
              else { err(lineNo, "DB 数据无效 " + a); size += 1; }
            } else {
              if (n < 0 || n > 255) err(lineNo, "数值越界 " + a);
              size += 1;
            }
          }
        }
        items.push({ lineNo, mnem, args, addr, size, raw });
        addr += size;
        if (addr > 0x1000) err(lineNo, "程序越界，超出 0xFFF");
      }

      const out = [];
      function emit(b) { out.push(b & 0xFF); }
      function emit16(op) { emit(op >> 8); emit(op); }
      function need(item, n) {
        if (item.args.length !== n) { err(item.lineNo, item.mnem + " 参数个数错误"); return false; }
        return true;
      }
      function resolve(item, tok, bits) {
        const num = parseNumber(tok);
        if (num != null) {
          const max = bits === 12 ? 0xFFF : bits === 8 ? 0xFF : 0xF;
          if (num < 0 || num > max) { err(item.lineNo, "数值越界 " + tok); return 0; }
          return num;
        }
        const key = tok.toUpperCase();
        if (labels[key] == null) { err(item.lineNo, "未定义标签 " + tok); return 0; }
        const v = labels[key];
        if (bits === 12 && (v < 0 || v > 0xFFF)) { err(item.lineNo, "地址越界 " + tok); return 0; }
        if (bits === 8 && (v < 0 || v > 0xFF)) { err(item.lineNo, "数值越界 " + tok); return 0; }
        return v;
      }
      function vx(item, tok) {
        if (!isReg(tok)) { err(item.lineNo, "期望寄存器，得到 " + tok); return 0; }
        return regIndex(tok);
      }

      for (const item of items) {
        const { mnem, args, lineNo } = item;
        try {
          if (mnem === "DB") {
            for (const a of args) {
              const n = parseNumber(a);
              if (n != null) emit(n);
              else emit(resolve(item, a, 8) & 0xFF);
            }
            continue;
          }
          if (mnem === "CLS") { if (need(item, 0)) emit16(0x00E0); continue; }
          if (mnem === "RET") { if (need(item, 0)) emit16(0x00EE); continue; }
          if (mnem === "JP") {
            if (args.length === 1) emit16(0x1000 | resolve(item, args[0], 12));
            else if (args.length === 2 && args[0].toUpperCase() === "V0") emit16(0xB000 | resolve(item, args[1], 12));
            else err(lineNo, "JP 语法错误");
            continue;
          }
          if (mnem === "CALL") { if (need(item, 1)) emit16(0x2000 | resolve(item, args[0], 12)); continue; }
          if (mnem === "SE") {
            if (!need(item, 2)) continue;
            const x = vx(item, args[0]);
            if (isReg(args[1])) emit16(0x5000 | (x << 8) | (vx(item, args[1]) << 4));
            else emit16(0x3000 | (x << 8) | resolve(item, args[1], 8));
            continue;
          }
          if (mnem === "SNE") {
            if (!need(item, 2)) continue;
            const x = vx(item, args[0]);
            if (isReg(args[1])) emit16(0x9000 | (x << 8) | (vx(item, args[1]) << 4));
            else emit16(0x4000 | (x << 8) | resolve(item, args[1], 8));
            continue;
          }
          if (mnem === "LD") {
            if (!need(item, 2)) continue;
            const a0 = args[0].toUpperCase(), a1 = args[1].toUpperCase();
            if (isReg(args[0]) && isReg(args[1])) emit16(0x8000 | (vx(item, args[0]) << 8) | (vx(item, args[1]) << 4));
            else if (isReg(args[0]) && a1 === "DT") emit16(0xF007 | (vx(item, args[0]) << 8));
            else if (isReg(args[0]) && a1 === "K") emit16(0xF00A | (vx(item, args[0]) << 8));
            else if (isReg(args[0]) && (a1 === "[I]" || a1 === "[I]")) emit16(0xF065 | (vx(item, args[0]) << 8));
            else if (isReg(args[0])) emit16(0x6000 | (vx(item, args[0]) << 8) | resolve(item, args[1], 8));
            else if (a0 === "I") emit16(0xA000 | resolve(item, args[1], 12));
            else if (a0 === "DT" && isReg(args[1])) emit16(0xF015 | (vx(item, args[1]) << 8));
            else if (a0 === "ST" && isReg(args[1])) emit16(0xF018 | (vx(item, args[1]) << 8));
            else if (a0 === "F" && isReg(args[1])) emit16(0xF029 | (vx(item, args[1]) << 8));
            else if (a0 === "B" && isReg(args[1])) emit16(0xF033 | (vx(item, args[1]) << 8));
            else if (a0 === "[I]" && isReg(args[1])) emit16(0xF055 | (vx(item, args[1]) << 8));
            else err(lineNo, "LD 语法错误");
            continue;
          }
          if (mnem === "ADD") {
            if (!need(item, 2)) continue;
            if (args[0].toUpperCase() === "I" && isReg(args[1])) emit16(0xF01E | (vx(item, args[1]) << 8));
            else if (isReg(args[0]) && isReg(args[1])) emit16(0x8004 | (vx(item, args[0]) << 8) | (vx(item, args[1]) << 4));
            else if (isReg(args[0])) emit16(0x7000 | (vx(item, args[0]) << 8) | resolve(item, args[1], 8));
            else err(lineNo, "ADD 语法错误");
            continue;
          }
          const aluMap = { OR:1, AND:2, XOR:3, SUB:5, SUBN:7 };
          if (aluMap[mnem] != null) {
            if (!need(item, 2)) continue;
            emit16(0x8000 | (vx(item, args[0]) << 8) | (vx(item, args[1]) << 4) | aluMap[mnem]);
            continue;
          }
          if (mnem === "SHR" || mnem === "SHL") {
            const x = vx(item, args[0]);
            const y = args[1] ? vx(item, args[1]) : x;
            if (args.length < 1 || args.length > 2) err(lineNo, mnem + " 参数个数错误");
            else emit16(0x8000 | (x << 8) | (y << 4) | (mnem === "SHR" ? 6 : 0xE));
            continue;
          }
          if (mnem === "RND") { if (need(item, 2)) emit16(0xC000 | (vx(item, args[0]) << 8) | resolve(item, args[1], 8)); continue; }
          if (mnem === "DRW") { if (need(item, 3)) emit16(0xD000 | (vx(item, args[0]) << 8) | (vx(item, args[1]) << 4) | resolve(item, args[2], 4)); continue; }
          if (mnem === "SKP") { if (need(item, 1)) emit16(0xE09E | (vx(item, args[0]) << 8)); continue; }
          if (mnem === "SKNP") { if (need(item, 1)) emit16(0xE0A1 | (vx(item, args[0]) << 8)); continue; }
          err(lineNo, "未知助记符 " + item.mnem);
        } catch (e) {
          err(lineNo, e.message || "汇编失败");
        }
      }

      if (errors.length) return { ok: false, errors, bytes: null };
      return { ok: true, errors: [], bytes: Uint8Array.from(out) };
    }

    const cpu = new Chip8();
    const canvas = document.getElementById("screen");
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(64, 32);
    const glow = new Float32Array(64 * 32);
    const breakpoints = new Set();
    const sourceEl = document.getElementById("source");
    const highlightEl = document.getElementById("highlight");
    const gutterEl = document.getElementById("gutter");
    const statusEl = document.getElementById("status");
    const regsEl = document.getElementById("regs");
    const stackEl = document.getElementById("stack");
    const disasmEl = document.getElementById("disasm");
    const dumpEl = document.getElementById("dump");
    const keypadEl = document.getElementById("keypad");

    let running = false;
    let cpuHz = 600;
    let muted = false;
    let phosphor = "amber";
    let scanOn = true;
    let glowOn = true;
    let skipBreakpointOnce = false;
    let lastSnap = null;
    let audioCtx = null, osc = null, gain = null;
    let accCpu = 0, accTimer = 0, lastTs = 0;
    let romEnd = 0x200;

    function setStatus(text, kind) {
      statusEl.textContent = text;
      statusEl.className = "status" + (kind ? " " + kind : "");
    }

    function ensureAudio() {
      if (audioCtx) {
        if (audioCtx.state === "suspended") audioCtx.resume();
        return;
      }
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      osc = audioCtx.createOscillator();
      gain = audioCtx.createGain();
      osc.type = "square";
      osc.frequency.value = 440;
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
    }
    function updateBeep() {
      if (!gain) return;
      const on = !muted && cpu.st > 0;
      gain.gain.setTargetAtTime(on ? 0.06 : 0, audioCtx.currentTime, 0.01);
    }

    function highlight(src) {
      const lines = src.replace(/\r\n/g, "\n").split("\n");
      gutterEl.textContent = lines.map((_, i) => String(i + 1)).join("\n");
      highlightEl.innerHTML = lines.map((line) => {
        const esc = line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        return esc.replace(/(;.*)$/g, '<span class="tok-c">$1</span>')
          .replace(/\b([A-Za-z_][A-Za-z0-9_]*)(:)/g, '<span class="tok-l">$1</span>$2')
          .replace(/\b(CLS|RET|JP|CALL|SE|SNE|LD|ADD|OR|AND|XOR|SUB|SHR|SUBN|SHL|RND|DRW|SKP|SKNP)\b/gi, '<span class="tok-m">$1</span>')
          .replace(/\b(DB)\b/gi, '<span class="tok-d">$1</span>')
          .replace(/\b(V[0-9A-F]|I|DT|ST|F|B|K)\b/gi, '<span class="tok-r">$1</span>')
          .replace(/\b(0x[0-9A-F]+|\d+)\b/gi, '<span class="tok-n">$1</span>');
      }).join("\n") + "\n";
    }

    function syncScroll() {
      highlightEl.scrollTop = sourceEl.scrollTop;
      highlightEl.scrollLeft = sourceEl.scrollLeft;
      gutterEl.scrollTop = sourceEl.scrollTop;
    }

    function snapshot() {
      return {
        V: Array.from(cpu.V),
        I: cpu.I, pc: cpu.pc, sp: cpu.sp, dt: cpu.dt, st: cpu.st
      };
    }

    function renderRegs() {
      const snap = snapshot();
      const names = [];
      for (let i = 0; i < 16; i++) names.push(["V" + i.toString(16).toUpperCase(), snap.V[i], 2]);
      names.push(["I", snap.I, 3], ["PC", snap.pc, 3], ["SP", snap.sp, 2], ["DT", snap.dt, 2], ["ST", snap.st, 2]);
      if (!regsEl.childElementCount) {
        regsEl.innerHTML = names.map((n) => '<div class="reg" data-k="' + n[0] + '"><span>' + n[0] + "</span><b>00</b></div>").join("");
      }
      const prev = lastSnap;
      names.forEach((n) => {
        const el = regsEl.querySelector('[data-k="' + n[0] + '"]');
        el.querySelector("b").textContent = hex(n[1], n[2]);
        let changed = false;
        if (prev) {
          if (n[0][0] === "V" && n[0].length === 2) changed = prev.V[parseInt(n[0][1], 16)] !== n[1];
          else changed = prev[n[0]] !== n[1];
        }
        if (changed) {
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 120);
        }
      });
      lastSnap = snap;
    }

    function renderStack() {
      if (cpu.sp === 0) { stackEl.textContent = "(空)"; return; }
      let html = "";
      for (let i = cpu.sp - 1; i >= 0; i--) {
        html += '<div class="stack-row">#' + i + "  返回 " + hex(cpu.stack[i], 3) + "</div>";
      }
      stackEl.innerHTML = html;
    }

    function renderDisasm(force) {
      const end = Math.min(0x1000, Math.max(romEnd, cpu.pc + 2, 0x202));
      if (force || disasmEl.dataset.end !== String(end) || !disasmEl.childElementCount) {
        let html = "";
        for (let a = 0x200; a < end; a += 2) {
          const op = (cpu.mem[a] << 8) | cpu.mem[a + 1];
          html += '<div class="dis-row" data-addr="' + a + '"><span class="dot">●</span><span>' +
            hex(a, 3) + "</span><span>" + hex(op, 4) + "</span><span>" + disasm(op) + "</span></div>";
        }
        disasmEl.innerHTML = html;
        disasmEl.dataset.end = String(end);
      }
      const rows = disasmEl.children;
      for (let i = 0; i < rows.length; i++) {
        const a = Number(rows[i].dataset.addr);
        rows[i].classList.toggle("pc", a === cpu.pc);
        rows[i].classList.toggle("bp", breakpoints.has(a));
      }
      const cur = disasmEl.querySelector(".dis-row.pc");
      if (cur && document.activeElement !== sourceEl) cur.scrollIntoView({ block: "nearest" });
    }

    function renderDump() {
      let html = "";
      for (let a = 0; a < 4096; a += 16) {
        let hexes = "", ascii = "";
        for (let i = 0; i < 16; i++) {
          const b = cpu.mem[a + i];
          const mark = (a + i === cpu.pc || a + i === cpu.pc + 1 || a + i === cpu.I);
          hexes += (mark ? "<b>" : "") + hex(b, 2) + (mark ? "</b>" : "") + " ";
          ascii += b >= 32 && b < 127 ? String.fromCharCode(b) : ".";
        }
        html += '<div class="mem-row">' + hex(a, 3) + ": " + hexes + " " + ascii + "</div>";
      }
      dumpEl.innerHTML = html;
    }

    function drawScreen() {
      const pal = PHOSPHOR[phosphor];
      const data = img.data;
      for (let i = 0; i < 64 * 32; i++) {
        if (cpu.display[i]) glow[i] = 1;
        else if (glowOn) glow[i] *= 0.72;
        else glow[i] = 0;
        const t = glowOn ? glow[i] : (cpu.display[i] ? 1 : 0);
        const o = i * 4;
        data[o] = pal.off[0] + (pal.on[0] - pal.off[0]) * t;
        data[o + 1] = pal.off[1] + (pal.on[1] - pal.off[1]) * t;
        data[o + 2] = pal.off[2] + (pal.on[2] - pal.off[2]) * t;
        data[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }

    function refreshDebug() {
      renderRegs();
      renderStack();
      renderDisasm();
      if (!dumpEl.classList.contains("hidden")) renderDump();
    }

    function loadBytes(bytes, runAfter) {
      cpu.loadRom(bytes);
      romEnd = 0x200 + bytes.length;
      glow.fill(0);
      lastSnap = null;
      skipBreakpointOnce = false;
      running = !!runAfter;
      renderDisasm(true);
      refreshDebug();
      drawScreen();
      setStatus(runAfter ? "运行中" : "已装载 " + bytes.length + " 字节", "ok");
    }

    function assembleAndRun() {
      const result = assemble(sourceEl.value);
      if (!result.ok) {
        running = false;
        setStatus(result.errors[0] + (result.errors.length > 1 ? " 等 " + result.errors.length + " 处" : ""), "err");
        return false;
      }
      loadBytes(result.bytes, true);
      setStatus("汇编成功，已烧录 " + result.bytes.length + " 字节并运行", "ok");
      return true;
    }

    function loadDemo(name, runAfter) {
      sourceEl.value = ROMS[name];
      highlight(sourceEl.value);
      const result = assemble(ROMS[name]);
      if (!result.ok) {
        setStatus(result.errors.join(" | "), "err");
        return;
      }
      loadBytes(result.bytes, runAfter);
    }

    function stepOnce() {
      if (cpu.halted) { setStatus(cpu.lastError || "已停机", "err"); running = false; return; }
      cpu.step();
      if (cpu.halted) { running = false; setStatus(cpu.lastError, "err"); }
    }

    function frame(ts) {
      if (!lastTs) lastTs = ts;
      let dt = ts - lastTs;
      lastTs = ts;
      if (dt > 100) dt = 100;
      if (running && !cpu.halted) {
        accCpu += dt;
        const interval = 1000 / cpuHz;
        let steps = 0;
        while (accCpu >= interval && steps < 80) {
          if (!skipBreakpointOnce && breakpoints.has(cpu.pc)) {
            running = false;
            setStatus("断点命中 0x" + hex(cpu.pc, 3), "ok");
            break;
          }
          skipBreakpointOnce = false;
          stepOnce();
          accCpu -= interval;
          steps++;
          if (!running) break;
        }
        if (steps >= 80) accCpu = 0;
      }
      accTimer += dt;
      while (accTimer >= 1000 / 60) {
        if (running || cpu.waiting) cpu.tickTimers();
        updateBeep();
        drawScreen();
        accTimer -= 1000 / 60;
      }
      refreshDebug();
      requestAnimationFrame(frame);
    }

    function buildKeypad() {
      keypadEl.innerHTML = KEY_LABELS.map((pair, idx) => {
        const val = parseInt(pair[0], 16);
        return '<button class="key" data-k="' + val + '">' + pair[0] + "<small>" + pair[1] + "</small></button>";
      }).join("");
      const press = (k, down, el) => {
        cpu.setKey(k, down);
        if (el) el.classList.toggle("down", down);
        ensureAudio();
      };
      keypadEl.querySelectorAll(".key").forEach((btn) => {
        const k = Number(btn.dataset.k);
        btn.addEventListener("pointerdown", (e) => { e.preventDefault(); press(k, true, btn); });
        btn.addEventListener("pointerup", () => press(k, false, btn));
        btn.addEventListener("pointerleave", () => press(k, false, btn));
      });
    }

    function bindKeys() {
      const apply = (e, down) => {
        if (document.activeElement === sourceEl) return;
        const k = KEYMAP[e.code];
        if (k == null) return;
        e.preventDefault();
        cpu.setKey(k, down);
        const btn = keypadEl.querySelector('[data-k="' + k + '"]');
        if (btn) btn.classList.toggle("down", down);
        ensureAudio();
      };
      window.addEventListener("keydown", (e) => { if (!e.repeat) apply(e, true); });
      window.addEventListener("keyup", (e) => apply(e, false));
    }

    document.getElementById("btn-run").onclick = () => {
      ensureAudio();
      if (cpu.halted) cpu.resetCore();
      skipBreakpointOnce = breakpoints.has(cpu.pc);
      running = true;
      setStatus("运行中", "ok");
    };
    document.getElementById("btn-pause").onclick = () => { running = false; setStatus("已暂停"); };
    document.getElementById("btn-step").onclick = () => {
      ensureAudio();
      running = false;
      skipBreakpointOnce = true;
      stepOnce();
      refreshDebug();
      drawScreen();
      setStatus("单步 PC=0x" + hex(cpu.pc, 3));
    };
    document.getElementById("btn-reset").onclick = () => {
      cpu.resetCore();
      glow.fill(0);
      running = false;
      lastSnap = null;
      refreshDebug();
      drawScreen();
      setStatus("已重置");
    };
    document.getElementById("btn-asm").onclick = () => { ensureAudio(); assembleAndRun(); };
    document.getElementById("btn-mute").onclick = () => {
      muted = !muted;
      document.getElementById("btn-mute").textContent = muted ? "静音: 开" : "静音: 关";
      updateBeep();
    };
    document.getElementById("hz").oninput = (e) => {
      cpuHz = Number(e.target.value);
      document.getElementById("hz-val").textContent = cpuHz + " Hz";
    };
    document.getElementById("btn-scan").onclick = (e) => {
      scanOn = !scanOn;
      e.target.classList.toggle("active", scanOn);
      document.getElementById("scanlines").classList.toggle("off", !scanOn);
    };
    document.getElementById("btn-glow").onclick = (e) => {
      glowOn = !glowOn;
      e.target.classList.toggle("active", glowOn);
    };
    document.querySelectorAll("[data-phosphor]").forEach((btn) => {
      btn.onclick = () => {
        phosphor = btn.dataset.phosphor;
        document.querySelectorAll("[data-phosphor]").forEach((b) => b.classList.toggle("active", b === btn));
        const colors = { amber: "#ffb000", green: "#50ff78", ice: "#8cdcff" };
        document.documentElement.style.setProperty("--crt", colors[phosphor]);
      };
    });
    document.querySelectorAll("[data-rom]").forEach((btn) => {
      btn.onclick = () => { ensureAudio(); loadDemo(btn.dataset.rom, true); };
    });
    document.getElementById("btn-export").onclick = () => {
      const blob = new Blob([cpu.rom], { type: "application/octet-stream" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "chip8-forge.ch8";
      a.click();
      URL.revokeObjectURL(a.href);
    };
    document.getElementById("file-import").onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const bytes = new Uint8Array(reader.result);
        sourceEl.value = "; 已导入 " + file.name + " (" + bytes.length + " 字节)\n; 可用反汇编窗口查看机器码\n";
        highlight(sourceEl.value);
        loadBytes(bytes, false);
        setStatus("已导入 " + file.name, "ok");
      };
      reader.readAsArrayBuffer(file);
    };
    document.getElementById("tab-dis").onclick = () => {
      document.getElementById("tab-dis").classList.add("active");
      document.getElementById("tab-mem").classList.remove("active");
      disasmEl.classList.remove("hidden");
      dumpEl.classList.add("hidden");
    };
    document.getElementById("tab-mem").onclick = () => {
      document.getElementById("tab-mem").classList.add("active");
      document.getElementById("tab-dis").classList.remove("active");
      dumpEl.classList.remove("hidden");
      disasmEl.classList.add("hidden");
      renderDump();
    };
    disasmEl.addEventListener("click", (e) => {
      const row = e.target.closest(".dis-row");
      if (!row) return;
      const addr = Number(row.dataset.addr);
      if (breakpoints.has(addr)) breakpoints.delete(addr);
      else breakpoints.add(addr);
      renderDisasm(false);
    });
    sourceEl.addEventListener("input", () => highlight(sourceEl.value));
    sourceEl.addEventListener("scroll", syncScroll);
    window.addEventListener("pointerdown", ensureAudio, { once: true });

    buildKeypad();
    bindKeys();
    loadDemo("pong", true);
    requestAnimationFrame(frame);

    window.__chip8 = {
      cpu, assemble, disasm, loadDemo, breakpoints,
      getDisplayOnCount() {
        let n = 0;
        for (let i = 0; i < cpu.display.length; i++) n += cpu.display[i];
        return n;
      }
    };