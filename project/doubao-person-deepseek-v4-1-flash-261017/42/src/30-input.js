/* ============================================================
   30-input.js — 键盘 / 鼠标输入、指针锁定与失焦清理
   · 键盘：WASD 移动、方向键转向/前后、Shift 冲刺、空格开火、Esc 暂停、R 重开
   · 鼠标：指针锁定（或未锁定时在画布上移动）产生 movementX 转向；左键开火
   · 指针锁定被浏览器解除（Esc / 切窗）时回调 onLockLost，由主控制器暂停
   ============================================================ */

const TRACKED_KEYS = {
  KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, KeyR: 1, KeyM: 1, KeyF: 1,
  ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1,
  Space: 1, ShiftLeft: 1, ShiftRight: 1, Escape: 1,
};
const PREVENT_DEFAULT_KEYS = { Space: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };

class InputManager {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.doc = document;
    this.win = window;
    this.keys = Object.create(null);
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.mouseDown = false;
    this.fireQueued = false;          // 单次开火请求（左键按下 / 空格按下），由主控制器消费
    this.pointerLocked = false;
    this.lockRequests = 0;
    this.lockErrors = 0;
    this.lastLockLostAt = -1e9;
    this.mouseLookEnabled = null;     // () => boolean，由主控制器注入
    this.onAction = null;             // (code, down) => void
    this.onLockLost = null;
    this.onCanvasPress = null;
    this._wasLocked = false;
    this._bind();
  }

  _bind() {
    const self = this;

    this.win.addEventListener('keydown', function (e) {
      const code = e.code;
      if (!TRACKED_KEYS[code]) return;
      if (PREVENT_DEFAULT_KEYS[code]) e.preventDefault();
      const first = !self.keys[code];
      self.keys[code] = true;
      if (first && code === 'Space') self.fireQueued = true;
      if (first && self.onAction) self.onAction(code, true, e);
    });

    this.win.addEventListener('keyup', function (e) {
      const code = e.code;
      if (!(code in self.keys)) return;
      self.keys[code] = false;
      if (self.onAction) self.onAction(code, false, e);
    });

    this.win.addEventListener('blur', function () {
      self.clearKeys();
      self.mouseDown = false;
    });

    this.win.addEventListener('mousemove', function (e) {
      if (self.mouseLookEnabled && self.mouseLookEnabled()) {
        self.mouseDX += (e.movementX || 0);
        self.mouseDY += (e.movementY || 0);
      }
    });

    this.canvas.addEventListener('mousedown', function (e) {
      if (e.button === 0) {
        self.mouseDown = true;
        self.fireQueued = true;
        e.preventDefault();
        if (self.onCanvasPress) self.onCanvasPress(e.button);
      }
    });

    this.win.addEventListener('mouseup', function (e) {
      if (e.button === 0) self.mouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    this.doc.addEventListener('pointerlockchange', function () {
      const locked = self.doc.pointerLockElement === self.canvas;
      const was = self._wasLocked;
      self._wasLocked = locked;
      self.pointerLocked = locked;
      if (!locked && was) {
        self.lastLockLostAt = performance.now();
        self.clearKeys();
        self.mouseDown = false;
        if (self.onLockLost) self.onLockLost();
      }
    });

    this.doc.addEventListener('pointerlockerror', function () {
      self.lockErrors++;
    });
  }

  isDown(code) {
    return !!this.keys[code];
  }

  clearKeys() {
    this.keys = Object.create(null);
  }

  consumeMouseDX() {
    const v = this.mouseDX;
    this.mouseDX = 0;
    return v;
  }

  consumeMouseDY() {
    const v = this.mouseDY;
    this.mouseDY = 0;
    return v;
  }

  consumeFire() {
    const v = this.fireQueued;
    this.fireQueued = false;
    return v;
  }

  reset() {
    this.clearKeys();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.mouseDown = false;
    this.fireQueued = false;
  }

  requestLock() {
    if (this.doc.pointerLockElement === this.canvas) return;
    this.lockRequests++;
    try {
      const ret = this.canvas.requestPointerLock();
      if (ret && typeof ret.catch === 'function') {
        const self = this;
        ret.catch(function () { self.lockErrors++; });
      }
    } catch (err) {
      this.lockErrors++;
    }
  }

  releaseLock() {
    try {
      if (this.doc.pointerLockElement === this.canvas) this.doc.exitPointerLock();
    } catch (err) { /* 忽略：退出锁定失败不影响游戏流程 */ }
    /* 立即同步逻辑状态；异步到达的 pointerlockchange 仍会按 _wasLocked 走 onLockLost（暂停中为空操作） */
    this.pointerLocked = false;
  }

  /* 模拟“指针锁定被系统解除”的同一代码路径（供自动化测试 / 失焦兜底） */
  simulateLockLost() {
    const was = this.pointerLocked || this._wasLocked;
    this.pointerLocked = false;
    this._wasLocked = false;
    this.lastLockLostAt = performance.now();
    this.clearKeys();
    this.mouseDown = false;
    if (this.onLockLost) this.onLockLost();
    return was;
  }
}