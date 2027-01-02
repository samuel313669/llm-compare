/**
 * CyberPinball — Arcade Rules Engine, Scoring, Combos, Multiball & State Machine
 * Pure vanilla JS IIFE module exposing `window.CyberRules` (zero external libraries).
 * Wires into `CyberPhysics.PhysicsWorld` and `CyberTable` to drive full 3-ball arcade rules,
 * rollover multiplier upgrades (1x -> 5x), drop-target banks, 2-ball multiball, gentle nudge/tilt,
 * safe localStorage high-score persistence, and deterministic fixed-step simulation.
 */
(function (root) {
  'use strict';

  const HIGH_SCORE_KEY = 'cyberpinball_highscore';
  const INITIAL_BALLS = 3;
  const MAX_MULTIPLIER = 5;
  const COMBO_WINDOW = 2.6;
  const MULTIBALL_COMBO_THRESHOLD = 10;
  const NUDGE_COOLDOWN = 0.45;
  const TILT_WARNING_DECAY = 5.0;
  const TILT_LIMIT = 3;
  const TILT_LOCK_DURATION = 2.2;
  const DROP_BANK_RESET_DELAY = 1.2;
  const POWER_TARGET_DEBOUNCE = 0.12;
  const PLUNGER_PULL_AUDIO_INTERVAL = 0.10;
  const DRAIN_FALLBACK_Y = 832;
  const MAX_TRAIL_POINTS = 16;
  const MAX_FRAME_DT = 0.05;

  const DEFAULT_SPAWN_X = 445;
  const DEFAULT_SPAWN_Y = 720;
  const DEFAULT_BALL_RADIUS = 10.5;
  const DEFAULT_MULTIBALL_PORTS = [
    { x: 388, y: 245, vx: -340, vy: -240 },
    { x: 58, y: 245, vx: 340, vy: -240 },
  ];

  const STATE = {
    ATTRACT: 'ATTRACT',
    READY_TO_LAUNCH: 'READY_TO_LAUNCH',
    PLAYING: 'PLAYING',
    GAME_OVER: 'GAME_OVER',
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function getFixedDt() {
    if (root.CyberPhysics && typeof root.CyberPhysics.FIXED_DT === 'number') {
      return root.CyberPhysics.FIXED_DT;
    }
    return 1 / 60;
  }

  /**
   * Safely read non-negative integer high score from localStorage.
   */
  function loadHighScore() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) {
        return 0;
      }
      const raw = localStorage.getItem(HIGH_SCORE_KEY);
      if (raw == null || raw === '') {
        return 0;
      }
      const parsed = parseInt(raw, 10);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return 0;
      }
      return Math.floor(parsed);
    } catch (_err) {
      return 0;
    }
  }

  /**
   * Safely persist high score to localStorage only if greater than stored value.
   */
  function saveHighScore(score) {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) {
        return 0;
      }
      const clean = Math.max(0, Math.floor(Number(score) || 0));
      const existing = loadHighScore();
      if (clean > existing) {
        localStorage.setItem(HIGH_SCORE_KEY, String(clean));
        return clean;
      }
      return existing;
    } catch (_err) {
      return 0;
    }
  }

  /**
   * Core CyberPinball game rules & state engine.
   */
  class GameEngine {
    constructor(world, table, callbacks) {
      if (!world) {
        throw new Error('CyberRules.GameEngine requires a PhysicsWorld instance.');
      }
      this.world = world;
      this.table = table || {};
      this.callbacks = callbacks || {};

      // Public state properties
      this.state = STATE.ATTRACT;
      this.score = 0;
      this.highScore = loadHighScore();
      this.isNewHighScore = false;
      this.ballsLeft = INITIAL_BALLS;
      this.currentBallNumber = 1;
      this.multiplier = 1;
      this.combo = 0;
      this.comboTimer = 0;
      this.maxCombo = 0;
      this.multiballActive = false;
      this.multiballCount = 0;
      this.dropBankClears = 0;
      this.nudgeCooldown = 0;
      this.tiltWarnings = 0;
      this.tiltDecayTimer = 0;
      this.tilted = false;
      this.tiltTimer = 0;
      this.nextBallId = 1;
      this.plungerHolding = false;
      this.enableLaneChange = true;
      this.dropBankResetTimer = 0;
      this.stats = {
        bumperHits: 0,
        slingshotHits: 0,
        dropTargetHits: 0,
        rolloverClears: 0,
      };

      // Internal bookkeeping
      this._accumulator = 0;
      this._elapsedTime = 0;
      this._plungerPullAudioTimer = 0;
      this._nextComboMultiballAt = MULTIBALL_COMBO_THRESHOLD;
      this._powerTargetDebounce = new Map();

      // Wire physics callbacks automatically
      this.world.onCollision = (ev) => this._handleCollision(ev);
      this.world.onSensor = (ev, maybeBall) => this._handleSensor(ev, maybeBall);
    }

    // -------------------------------------------------------------------------
    // Callback Dispatch Helpers
    // -------------------------------------------------------------------------

    _emitAudio(cue, payload) {
      if (this.callbacks && typeof this.callbacks.onAudio === 'function') {
        try {
          this.callbacks.onAudio(cue, payload || {});
        } catch (_err) {
          // Never allow audio callback failure to stall gameplay
        }
      }
    }

    _emitEffect(fx) {
      if (this.callbacks && typeof this.callbacks.onEffect === 'function') {
        try {
          this.callbacks.onEffect(fx);
        } catch (_err) {
          // Never allow visual FX callback failure to stall gameplay
        }
      }
    }

    _setState(nextState, forceNotify) {
      const prevState = this.state;
      if (prevState === nextState && !forceNotify) {
        return;
      }
      this.state = nextState;
      if (this.callbacks && typeof this.callbacks.onStateChange === 'function') {
        try {
          this.callbacks.onStateChange(nextState, prevState, this);
        } catch (_err) {
          // Isolate UI state callback failures
        }
      }
    }

    // -------------------------------------------------------------------------
    // Table Element Access Helpers
    // -------------------------------------------------------------------------

    _getSpawnCoords() {
      const T = root.CyberTable;
      const x = (T && T.BALL_SPAWN_X != null) ? T.BALL_SPAWN_X : DEFAULT_SPAWN_X;
      const y = (T && T.BALL_SPAWN_Y != null) ? T.BALL_SPAWN_Y : DEFAULT_SPAWN_Y;
      return { x: x, y: y };
    }

    _getBallRadius() {
      if (this.table && this.table.ballRadius != null) {
        return this.table.ballRadius;
      }
      if (root.CyberTable && root.CyberTable.BALL_RADIUS != null) {
        return root.CyberTable.BALL_RADIUS;
      }
      return DEFAULT_BALL_RADIUS;
    }

    _getFlipper(side) {
      if (!this.table || !this.table.flippers) return null;
      if (this.table.flippers[side]) {
        return this.table.flippers[side];
      }
      if (Array.isArray(this.table.flippers)) {
        for (let i = 0; i < this.table.flippers.length; i++) {
          if (this.table.flippers[i] && this.table.flippers[i].side === side) {
            return this.table.flippers[i];
          }
        }
      }
      return null;
    }

    _releaseFlippers() {
      const sides = ['left', 'right'];
      for (let i = 0; i < sides.length; i++) {
        const flipper = this._getFlipper(sides[i]);
        if (flipper) {
          flipper.pressed = false;
        }
      }
    }

    _getRollovers() {
      if (!this.table) return [];
      if (Array.isArray(this.table.rollovers)) return this.table.rollovers;
      if (Array.isArray(this.table.rolloverLanes)) return this.table.rolloverLanes;
      return [];
    }

    _getDropTargets() {
      if (!this.table || !Array.isArray(this.table.dropTargets)) return [];
      return this.table.dropTargets;
    }

    _getSlingshots() {
      if (!this.table || !Array.isArray(this.table.slingshots)) return [];
      return this.table.slingshots;
    }

    _getMultiballPorts() {
      if (
        this.table &&
        this.table.decor &&
        Array.isArray(this.table.decor.multiballPorts) &&
        this.table.decor.multiballPorts.length > 0
      ) {
        return this.table.decor.multiballPorts;
      }
      if (
        root.CyberTable &&
        Array.isArray(root.CyberTable.MULTIBALL_PORTS) &&
        root.CyberTable.MULTIBALL_PORTS.length > 0
      ) {
        return root.CyberTable.MULTIBALL_PORTS;
      }
      return DEFAULT_MULTIBALL_PORTS;
    }

    _resetPlunger() {
      if (root.CyberTable && typeof root.CyberTable.resetPlunger === 'function') {
        root.CyberTable.resetPlunger(this.table);
      } else if (this.table && this.table.plunger) {
        const p = this.table.plunger;
        p.charge = 0;
        p.charging = false;
        if (p.restY != null) p.currentY = p.restY;
        p.releaseFlash = 0;
        const seg = this.table.plungerSegment || p.segment;
        if (seg && p.restY != null) {
          seg.y1 = p.restY;
          seg.y2 = p.restY;
        }
      }
    }

    _resetRollovers(flashVal) {
      const lanes = this._getRollovers();
      for (let i = 0; i < lanes.length; i++) {
        lanes[i].lit = false;
        if (flashVal !== undefined) {
          lanes[i].flash = flashVal;
        }
      }
    }

    _resetDropTargets(withPopFlash, resetAnim) {
      const targets = this._getDropTargets();
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        t.dropped = false;
        t.flash = withPopFlash ? 1.0 : 0;
        if (resetAnim && 'dropAnim' in t) {
          t.dropAnim = 0;
        }
        if (t.segment) t.segment.active = true;
        if (t.seg) t.seg.active = true;
        if (typeof t.active === 'boolean') t.active = true;
      }
      // Ensure any physics dropTarget segment is active too
      if (this.world && Array.isArray(this.world.segments)) {
        for (let i = 0; i < this.world.segments.length; i++) {
          if (this.world.segments[i].type === 'dropTarget') {
            this.world.segments[i].active = true;
          }
        }
      }
    }

    _getActiveBalls() {
      const active = [];
      if (!this.world || !Array.isArray(this.world.balls)) return active;
      for (let i = 0; i < this.world.balls.length; i++) {
        const b = this.world.balls[i];
        if (b && b.active) {
          active.push(b);
        }
      }
      return active;
    }

    _hasBallInPlungerLane() {
      const balls = this.world.balls;
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b && b.active && b.x > 425 && b.y > 500) {
          return true;
        }
      }
      return false;
    }

    _isBallInShooterChannel(ball) {
      return !!(ball && ball.x > 422 && ball.y > 160);
    }

    _findBumperInfo(circle) {
      let points = circle && circle.points != null
        ? circle.points
        : (circle && circle.meta && circle.meta.points != null ? circle.meta.points : null);
      let color = (circle && circle.color) || '#ff00aa';

      if (points == null && this.table && Array.isArray(this.table.bumpers)) {
        for (let i = 0; i < this.table.bumpers.length; i++) {
          const b = this.table.bumpers[i];
          if (b === circle || b.circle === circle || (circle && b.id === circle.id)) {
            if (b.points != null) points = b.points;
            else if (b.meta && b.meta.points != null) points = b.meta.points;
            if (b.color) color = b.color;
            break;
          }
        }
      }
      return {
        points: points != null ? points : 150,
        color: color,
      };
    }

    _findSlingshot(seg) {
      const slings = this._getSlingshots();
      for (let i = 0; i < slings.length; i++) {
        const s = slings[i];
        if (
          s.activeSegment === seg ||
          s.kickerSegment === seg ||
          s.segment === seg ||
          s.id === seg.id ||
          (seg.meta && (seg.meta.slingshotId === s.id || (s.side && seg.meta.side === s.side)))
        ) {
          return s;
        }
      }
      return null;
    }

    _findDropTarget(seg) {
      const targets = this._getDropTargets();
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (
          t.segment === seg ||
          t.seg === seg ||
          t === seg ||
          t.id === seg.id ||
          (seg.meta && seg.meta.index != null && t.index === seg.meta.index)
        ) {
          return t;
        }
      }
      return null;
    }

    _findRollover(sensor) {
      const lanes = this._getRollovers();
      for (let i = 0; i < lanes.length; i++) {
        const lane = lanes[i];
        if (
          lane.sensor === sensor ||
          lane === sensor ||
          lane.id === sensor.id ||
          (sensor.meta && sensor.meta.index != null && lane.index === sensor.meta.index)
        ) {
          return lane;
        }
      }
      return null;
    }

    _createBall(opts) {
      if (root.CyberPhysics && typeof root.CyberPhysics.createBall === 'function') {
        return root.CyberPhysics.createBall(opts);
      }
      return Object.assign({
        id: 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: DEFAULT_BALL_RADIUS,
        mass: 1,
        isMultiball: false,
        active: true,
        inShooterLane: true,
        trail: [],
        spin: 0,
        lastHitTime: 0,
      }, opts || {});
    }

    // -------------------------------------------------------------------------
    // Core Public API
    // -------------------------------------------------------------------------

    /**
     * Start a fresh 3-ball game and stage Ball #1 in the spring plunger lane.
     */
    startGame() {
      this.score = 0;
      this.highScore = Math.max(this.highScore, loadHighScore());
      this.isNewHighScore = false;
      this.ballsLeft = INITIAL_BALLS;
      this.currentBallNumber = 1;
      this.multiplier = 1;
      this.combo = 0;
      this.comboTimer = 0;
      this.maxCombo = 0;
      this.multiballActive = false;
      this.multiballCount = 0;
      this.dropBankClears = 0;
      this.nudgeCooldown = 0;
      this.tiltWarnings = 0;
      this.tiltDecayTimer = 0;
      this.tilted = false;
      this.tiltTimer = 0;
      this.plungerHolding = false;
      this.dropBankResetTimer = 0;
      this._accumulator = 0;
      this._plungerPullAudioTimer = 0;
      this._nextComboMultiballAt = MULTIBALL_COMBO_THRESHOLD;
      this._powerTargetDebounce.clear();
      this.stats = {
        bumperHits: 0,
        slingshotHits: 0,
        dropTargetHits: 0,
        rolloverClears: 0,
      };

      this._releaseFlippers();
      this._resetDropTargets(false, true);
      this._resetRollovers(0);
      this._resetPlunger();

      this.world.balls = [];
      if (this.world._sensorOccupancy && typeof this.world._sensorOccupancy.clear === 'function') {
        this.world._sensorOccupancy.clear();
      }

      this.spawnBallInPlunger();
      this._setState(STATE.READY_TO_LAUNCH, true);
    }

    /**
     * Clear any existing shooter-lane ball, reset plunger, and spawn a fresh ball in plunger lane.
     */
    spawnBallInPlunger() {
      // Remove any existing ball sitting inside the plunger lane so balls never overlap
      if (Array.isArray(this.world.balls) && this.world.balls.length > 0) {
        const kept = [];
        for (let i = 0; i < this.world.balls.length; i++) {
          const b = this.world.balls[i];
          if (!b || !b.active) continue;
          if (b.inShooterLane || (b.x > 425 && b.y > 500)) {
            b.active = false;
            continue;
          }
          kept.push(b);
        }
        this.world.balls = kept;
      }

      this._resetPlunger();
      this.plungerHolding = false;
      this._plungerPullAudioTimer = 0;

      const spawn = this._getSpawnCoords();
      const ball = this._createBall({
        id: this.nextBallId++,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        radius: this._getBallRadius(),
        isMultiball: false,
        inShooterLane: true,
      });

      this.world.addBall(ball);
      this._setState(STATE.READY_TO_LAUNCH);
      return ball;
    }

    /**
     * Trigger 2-ball Multiball (or award +2000 MULTIBALL JACKPOT if 2+ active balls already in play).
     */
    triggerMultiball(reason) {
      const activeBalls = this._getActiveBalls();
      this.multiballCount++;

      // Cap active balls at 2; if already in Multiball, award massive Jackpot bonus!
      if (activeBalls.length >= 2) {
        this.multiballActive = true;
        const jackpotPts = this.addScore(2000, 223, 300, '#ffd700', 'JACKPOT ');
        this._emitAudio('multiball', { reason: reason || 'JACKPOT', jackpot: true, count: this.multiballCount });
        this._emitEffect({
          type: 'banner',
          title: 'MULTIBALL JACKPOT!',
          subtitle: '+' + jackpotPts + ' BONUS PTS',
          color: '#ffd700',
          duration: 2.4,
        });
        this._emitEffect({ type: 'sparks', x: 223, y: 260, color: '#ffd700', count: 32, speed: 440 });
        this._emitEffect({ type: 'ring', x: 223, y: 260, color: '#ffd700', maxRadius: 100 });
        this._emitEffect({ type: 'shake', intensity: 12 });
        return null;
      }

      // Pick the multiball port farthest from existing ball(s) to guarantee zero overlap
      const ports = this._getMultiballPorts();
      let chosenPort = ports[0];
      if (activeBalls.length > 0 && ports.length > 1) {
        let bestMinDistSq = -1;
        for (let p = 0; p < ports.length; p++) {
          const port = ports[p];
          let minDistSq = Infinity;
          for (let i = 0; i < activeBalls.length; i++) {
            const dx = port.x - activeBalls[i].x;
            const dy = port.y - activeBalls[i].y;
            const dSq = dx * dx + dy * dy;
            if (dSq < minDistSq) {
              minDistSq = dSq;
            }
          }
          if (minDistSq > bestMinDistSq) {
            bestMinDistSq = minDistSq;
            chosenPort = port;
          }
        }
      }

      const newBall = this._createBall({
        id: this.nextBallId++,
        x: chosenPort.x,
        y: chosenPort.y,
        vx: chosenPort.vx != null ? chosenPort.vx : 0,
        vy: chosenPort.vy != null ? chosenPort.vy : -240,
        radius: this._getBallRadius(),
        isMultiball: true,
        inShooterLane: false,
      });

      this.world.addBall(newBall);
      this.multiballActive = true;
      this._setState(STATE.PLAYING);

      const subtitle = reason === 'DROP_BANK'
        ? 'DROP TARGETS CLEARED!'
        : (reason === 'COMBO' ? (this.combo + 'X COMBO UNLEASHED!') : '2ND BALL RELEASED!');

      this._emitAudio('multiball', { reason: reason || 'BONUS', jackpot: false, count: this.multiballCount });
      this._emitEffect({
        type: 'banner',
        title: 'MULTIBALL!!',
        subtitle: subtitle,
        color: '#00f0ff',
        duration: 2.6,
      });
      this._emitEffect({
        type: 'sparks',
        x: chosenPort.x,
        y: chosenPort.y,
        color: '#00f0ff',
        count: 34,
        speed: 460,
      });
      this._emitEffect({
        type: 'ring',
        x: chosenPort.x,
        y: chosenPort.y,
        color: '#00f0ff',
        maxRadius: 105,
      });
      this._emitEffect({ type: 'shake', intensity: 14 });

      return newBall;
    }

    /**
     * Control left or right flipper. Emits audio only on actual press/release transitions,
     * respects brief tilt lock, and supports classic cyclic rollover lane-change while PLAYING.
     */
    setFlipper(side, pressed) {
      const flipper = this._getFlipper(side);
      if (!flipper) return;

      if (this.tilted) {
        this._releaseFlippers();
        return;
      }

      const nextPressed = !!pressed;
      const prevPressed = !!flipper.pressed;
      if (nextPressed === prevPressed) {
        return;
      }

      flipper.pressed = nextPressed;
      if (nextPressed) {
        flipper.lastFlipTime = this._elapsedTime;
        this._emitAudio('flipperUp', { side: side });
        if (this.enableLaneChange && this.state === STATE.PLAYING) {
          this._shiftRolloverLanes(side);
        }
      } else {
        this._emitAudio('flipperDown', { side: side });
      }
    }

    /**
     * Classic arcade pinball lane-change: cyclically shifts lit Rollover lights left or right
     * ONLY when 1 or 2 lanes are lit (preserves exact lit count).
     */
    _shiftRolloverLanes(side) {
      const lanes = this._getRollovers();
      const n = lanes.length;
      if (n < 2) return;

      let litCount = 0;
      const prevLit = new Array(n);
      for (let i = 0; i < n; i++) {
        prevLit[i] = !!lanes[i].lit;
        if (prevLit[i]) litCount++;
      }

      if (litCount === 0 || litCount === n) return;

      if (side === 'right') {
        for (let i = 0; i < n; i++) {
          lanes[i].lit = prevLit[(i - 1 + n) % n];
          if (lanes[i].lit) {
            lanes[i].flash = Math.max(lanes[i].flash || 0, 0.35);
          }
        }
      } else if (side === 'left') {
        for (let i = 0; i < n; i++) {
          lanes[i].lit = prevLit[(i + 1) % n];
          if (lanes[i].lit) {
            lanes[i].flash = Math.max(lanes[i].flash || 0, 0.35);
          }
        }
      }
    }

    /**
     * Hold or release the spring plunger. Allowed in READY_TO_LAUNCH or whenever
     * an active ball is inside the plunger lane (x > 425 && y > 500).
     */
    setPlungerHold(holding) {
      const wantHold = !!holding;
      if (!wantHold) {
        this.plungerHolding = false;
        return;
      }
      if (this.state === STATE.ATTRACT || this.state === STATE.GAME_OVER) {
        this.plungerHolding = false;
        return;
      }
      if (this.state === STATE.READY_TO_LAUNCH || this._hasBallInPlungerLane()) {
        this.plungerHolding = true;
      }
    }

    /**
     * Gently nudge the table to free stuck balls or influence bounce angle.
     * Single tap carries zero penalty; rapidly spamming 3+ times triggers a brief tilt lock.
     */
    nudge(dirX) {
      if (this.state === STATE.ATTRACT || this.state === STATE.GAME_OVER) {
        return false;
      }
      if (this.tilted || this.nudgeCooldown > 0) {
        return false;
      }

      // Check if there is at least one ball in the main playfield when still READY_TO_LAUNCH
      const activeBalls = this._getActiveBalls();
      let hasMainPlayfieldBall = false;
      for (let i = 0; i < activeBalls.length; i++) {
        if (!this._isBallInShooterChannel(activeBalls[i])) {
          hasMainPlayfieldBall = true;
          break;
        }
      }
      if (this.state === STATE.READY_TO_LAUNCH && !hasMainPlayfieldBall) {
        return false;
      }

      const dir = (dirX != null && dirX !== 0)
        ? Math.sign(dirX)
        : (Math.random() < 0.5 ? -1 : 1);
      const ix = dir * 135;
      const iy = -155;

      // Apply nudge via world.applyNudge while preserving any ball sitting in the shooter lane
      const savedShooterVels = [];
      for (let i = 0; i < this.world.balls.length; i++) {
        const b = this.world.balls[i];
        if (b && b.active && this._isBallInShooterChannel(b)) {
          savedShooterVels.push({ ball: b, vx: b.vx, vy: b.vy });
        }
      }

      if (typeof this.world.applyNudge === 'function') {
        this.world.applyNudge(ix, iy);
      }

      for (let i = 0; i < savedShooterVels.length; i++) {
        const saved = savedShooterVels[i];
        saved.ball.vx = saved.vx;
        saved.ball.vy = saved.vy;
      }

      this.nudgeCooldown = NUDGE_COOLDOWN;
      this.tiltWarnings += 1;
      this.tiltDecayTimer = TILT_WARNING_DECAY;

      if (this.tiltWarnings >= TILT_LIMIT) {
        this.tilted = true;
        this.tiltTimer = TILT_LOCK_DURATION;
        this._releaseFlippers();
        this._emitAudio('tiltWarning', { warnings: this.tiltWarnings, tilted: true });
        this._emitEffect({ type: 'shake', intensity: 12 });
        this._emitEffect({
          type: 'banner',
          title: 'TILT WARNING!',
          subtitle: 'FLIPPERS LOCKED BRIEFLY',
          color: '#ff2a55',
          duration: TILT_LOCK_DURATION,
        });
      } else {
        this._emitAudio('nudge', { dirX: dir, warnings: this.tiltWarnings });
        this._emitEffect({ type: 'shake', intensity: 7 });
        this._emitEffect({
          type: 'floatText',
          x: 223,
          y: 655,
          text: 'NUDGE!',
          color: '#00f0ff',
          scale: 1.05,
        });
      }

      return true;
    }

    /**
     * Add score multiplied by current multiplier, persist high score immediately if beaten,
     * and emit floating score text effect.
     */
    addScore(basePoints, x, y, color, labelPrefix) {
      const pts = Math.round((Number(basePoints) || 0) * this.multiplier);
      if (pts <= 0) return 0;

      this.score += pts;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.isNewHighScore = true;
        saveHighScore(this.highScore);
      }

      const prefix = labelPrefix ? String(labelPrefix) : '';
      const scale = pts >= 1500 ? 1.45 : (pts >= 500 ? 1.22 : (pts >= 250 ? 1.08 : 1.0));
      this._emitEffect({
        type: 'floatText',
        x: x != null ? x : 223,
        y: y != null ? y : 380,
        text: prefix + '+' + pts,
        color: color || '#00f0ff',
        scale: scale,
      });

      return pts;
    }

    /**
     * Real-time requestAnimationFrame update using fixed-timestep accumulation.
     */
    update(frameDt) {
      const fixedDt = getFixedDt();
      const clampedDt = clamp(Number(frameDt) || 0, 0, MAX_FRAME_DT);
      this._accumulator += clampedDt;
      let steps = 0;
      while (this._accumulator >= fixedDt - 1e-9 && steps < 4) {
        this.stepFixed(fixedDt);
        this._accumulator = Math.max(0, this._accumulator - fixedDt);
        steps++;
      }
      return steps;
    }

    /**
     * Deterministic single fixed-step advancement of timers, plunger, physics, visuals,
     * trails, shooter-exit/drain fallbacks, and multiball tracking.
     */
    stepFixed(dt) {
      const stepDt = (dt != null && dt > 0) ? dt : getFixedDt();
      this._elapsedTime += stepDt;

      // 1. Update timers
      if (this.combo > 0) {
        this.comboTimer -= stepDt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
          this.comboTimer = 0;
          this._nextComboMultiballAt = MULTIBALL_COMBO_THRESHOLD;
        }
      }

      if (this.nudgeCooldown > 0) {
        this.nudgeCooldown = Math.max(0, this.nudgeCooldown - stepDt);
      }

      if (this.tilted) {
        this._releaseFlippers();
        this.tiltTimer -= stepDt;
        if (this.tiltTimer <= 0) {
          this.tilted = false;
          this.tiltTimer = 0;
          this.tiltWarnings = 0;
          this.tiltDecayTimer = 0;
          this._emitEffect({
            type: 'floatText',
            x: 223,
            y: 620,
            text: 'SYSTEM RESTORED',
            color: '#00f0ff',
            scale: 1.0,
          });
        }
      } else if (this.tiltWarnings > 0) {
        this.tiltDecayTimer -= stepDt;
        if (this.tiltDecayTimer <= 0) {
          this.tiltWarnings = Math.max(0, this.tiltWarnings - 1);
          this.tiltDecayTimer = this.tiltWarnings > 0 ? TILT_WARNING_DECAY : 0;
        }
      }

      if (this.dropBankResetTimer > 0) {
        this.dropBankResetTimer -= stepDt;
        if (this.dropBankResetTimer <= 0) {
          this.dropBankResetTimer = 0;
          this._resetDropTargets(true, false);
        }
      }

      // 2. Plunger update + throttled charging sound + release sound
      this._stepPlunger(stepDt);

      // 3. Advance rigid-body physics (8 substeps inside stepFrame)
      this.world.stepFrame(stepDt);

      // 4. Decay table visual flashes & animations
      if (root.CyberTable && typeof root.CyberTable.decayVisuals === 'function') {
        root.CyberTable.decayVisuals(this.table, stepDt);
      }

      // 5. Post-physics ball updates: trail history, shooter exit fallback, drain fallback
      const ballsSnapshot = this.world.balls.slice();
      for (let i = 0; i < ballsSnapshot.length; i++) {
        const b = ballsSnapshot[i];
        if (!b || !b.active) continue;

        // Smooth ball trail history (max 16 points)
        if (!Array.isArray(b.trail)) {
          b.trail = [];
        }
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > MAX_TRAIL_POINTS) {
          b.trail.splice(0, b.trail.length - MAX_TRAIL_POINTS);
        }

        // Shooter-exit fallback in case a ball clears the shooter arch outside sensor bounds
        if (b.inShooterLane && b.x < 420 && b.y < 240) {
          b.inShooterLane = false;
          if (this.state === STATE.READY_TO_LAUNCH) {
            this._setState(STATE.PLAYING);
          }
          this._emitAudio('ballLaunch', { ballId: b.id });
        }

        // Safety drain fallback so a ball can never hang below the table
        if (b.y > DRAIN_FALLBACK_Y) {
          this._handleBallDrain(b);
        }
      }

      // 6. Keep multiballActive synchronized with active ball count
      this.multiballActive = this._getActiveBalls().length >= 2;
    }

    _stepPlunger(stepDt) {
      const canPlunge =
        (this.state === STATE.READY_TO_LAUNCH || this._hasBallInPlungerLane()) &&
        this.state !== STATE.ATTRACT &&
        this.state !== STATE.GAME_OVER;
      const effectiveHolding = this.plungerHolding && canPlunge;

      const plunger = this.table && this.table.plunger;
      const prevCharge = plunger && typeof plunger.charge === 'number' ? plunger.charge : 0;

      let res = null;
      if (root.CyberTable && typeof root.CyberTable.updatePlunger === 'function') {
        res = root.CyberTable.updatePlunger(this.table, this.world, stepDt, effectiveHolding);
      }

      const currCharge = plunger && typeof plunger.charge === 'number'
        ? plunger.charge
        : (res && typeof res.charge === 'number' ? res.charge : 0);

      // Throttled plungerPull audio while spring is actively compressing
      if (effectiveHolding && currCharge > prevCharge + 1e-4) {
        this._plungerPullAudioTimer -= stepDt;
        if (this._plungerPullAudioTimer <= 0) {
          this._emitAudio('plungerPull', { charge: currCharge });
          this._plungerPullAudioTimer = PLUNGER_PULL_AUDIO_INTERVAL;
        }
      } else if (!effectiveHolding) {
        this._plungerPullAudioTimer = 0;
      }

      // Detect plunger launch
      const launched =
        (res && typeof res === 'object' && !!res.launched) ||
        res === true ||
        (typeof res === 'number' && res > 0);

      if (launched) {
        const power = (res && typeof res === 'object' && res.power != null)
          ? res.power
          : Math.max(0.1, prevCharge);
        const speed = (res && typeof res === 'object' && res.speed != null)
          ? res.speed
          : (760 + power * 700);

        this._emitAudio('plungerRelease', { power: power, speed: speed });
        const px = plunger && plunger.x != null ? plunger.x : DEFAULT_SPAWN_X;
        const py = plunger && plunger.restY != null ? plunger.restY - 12 : 728;
        this._emitEffect({
          type: 'sparks',
          x: px,
          y: py,
          color: '#00f0ff',
          count: Math.round(6 + power * 10),
          speed: 180 + power * 160,
        });
      }
    }

    // -------------------------------------------------------------------------
    // Combo Management
    // -------------------------------------------------------------------------

    _registerCombo() {
      this.combo += 1;
      this.comboTimer = COMBO_WINDOW;
      if (this.combo > this.maxCombo) {
        this.maxCombo = this.combo;
      }
      return this.combo;
    }

    _checkComboMultiball() {
      if (this.combo >= this._nextComboMultiballAt && !this.multiballActive) {
        this._nextComboMultiballAt = this.combo + MULTIBALL_COMBO_THRESHOLD;
        this.triggerMultiball('COMBO');
      }
    }

    // -------------------------------------------------------------------------
    // Collision & Sensor Rule Handlers
    // -------------------------------------------------------------------------

    _handleCollision(ev) {
      if (!ev || !ev.ball || !ev.ball.active) return;
      if (this.state === STATE.ATTRACT || this.state === STATE.GAME_OVER) return;

      if (ev.kind === 'bumper' && ev.circle) {
        this._handleBumperHit(ev);
      } else if (ev.kind === 'segment' && ev.segment) {
        const seg = ev.segment;
        if (seg.type === 'slingshot' && ev.kicked === true) {
          this._handleSlingshotHit(ev);
        } else if (seg.type === 'dropTarget') {
          this._handleDropTargetHit(ev);
        } else if (seg.type === 'powerTarget') {
          this._handlePowerTargetHit(ev);
        }
      } else if (ev.kind === 'ball' && ev.impactSpeed > 120) {
        this._emitEffect({
          type: 'sparks',
          x: ev.x,
          y: ev.y,
          color: '#ffffff',
          count: 8,
          speed: 220,
        });
      } else if (ev.kind === 'flipper' && ev.impactSpeed > 280 && ev.surfaceSpeed > 150) {
        this._emitEffect({
          type: 'sparks',
          x: ev.x,
          y: ev.y,
          color: (ev.flipper && ev.flipper.color) || '#00f0ff',
          count: 6,
          speed: 200,
        });
      }
    }

    _handleBumperHit(ev) {
      const circle = ev.circle;
      const info = this._findBumperInfo(circle);

      this.stats.bumperHits += 1;
      const combo = this._registerCombo();
      const comboBonus = combo >= 2 ? Math.min((combo - 1) * 25, 250) : 0;
      const prefix = combo >= 3 ? (combo + 'x ') : '';

      this.addScore(
        info.points + comboBonus,
        circle.x,
        circle.y - (circle.radius || 20) - 6,
        info.color,
        prefix
      );

      this._emitAudio('bumper', {
        id: circle.id,
        combo: combo,
        multiplier: this.multiplier,
        x: ev.x,
        y: ev.y,
        impactSpeed: ev.impactSpeed,
      });

      this._emitEffect({
        type: 'sparks',
        x: ev.x,
        y: ev.y,
        color: info.color,
        count: 14,
        speed: 320,
      });
      this._emitEffect({
        type: 'ring',
        x: circle.x,
        y: circle.y,
        color: info.color,
        maxRadius: (circle.radius || 20) + 36,
      });
      this._emitEffect({
        type: 'shake',
        intensity: Math.min(7.5, 3.5 + combo * 0.25),
      });

      this._checkComboMultiball();
    }

    _handleSlingshotHit(ev) {
      const seg = ev.segment;
      const sling = this._findSlingshot(seg);
      if (sling) {
        sling.flash = 1.0;
      }

      const color = (sling && sling.color) || seg.color || '#00f0ff';
      const basePoints = (sling && sling.points != null) ? sling.points : 100;

      this.stats.slingshotHits += 1;
      const combo = this._registerCombo();
      this.addScore(basePoints, ev.x, ev.y - 12, color);

      this._emitAudio('slingshot', {
        id: seg.id,
        side: sling ? sling.side : (seg.meta ? seg.meta.side : ''),
        combo: combo,
        multiplier: this.multiplier,
      });

      this._emitEffect({
        type: 'sparks',
        x: ev.x,
        y: ev.y,
        color: color,
        count: 12,
        speed: 300,
      });
      this._emitEffect({
        type: 'ring',
        x: ev.x,
        y: ev.y,
        color: color,
        maxRadius: 34,
      });
      this._emitEffect({ type: 'shake', intensity: 4.5 });

      this._checkComboMultiball();
    }

    _handleDropTargetHit(ev) {
      const seg = ev.segment;
      const target = this._findDropTarget(seg);
      if (!target || target.dropped) {
        return;
      }

      target.dropped = true;
      seg.active = false;
      if (target.segment && target.segment !== seg) {
        target.segment.active = false;
      }
      target.flash = 1.0;

      const mx = (seg.x1 + seg.x2) * 0.5;
      const my = (seg.y1 + seg.y2) * 0.5;
      const color = target.color || seg.color || '#00ffaa';
      const basePoints = target.points != null
        ? target.points
        : (seg.meta && seg.meta.points != null ? seg.meta.points : 300);

      this.stats.dropTargetHits += 1;
      const combo = this._registerCombo();
      this.addScore(basePoints, mx + 24, my, color);

      this._emitAudio('dropTarget', {
        id: target.id,
        index: target.index,
        combo: combo,
        multiplier: this.multiplier,
      });
      this._emitEffect({
        type: 'sparks',
        x: ev.x,
        y: ev.y,
        color: color,
        count: 14,
        speed: 310,
      });
      this._emitEffect({
        type: 'ring',
        x: mx,
        y: my,
        color: color,
        maxRadius: 34,
      });
      this._emitEffect({ type: 'shake', intensity: 4 });

      // Check if ALL drop targets in bank are now dropped
      const targets = this._getDropTargets();
      let allDropped = targets.length > 0;
      let sumX = 0;
      let sumY = 0;
      for (let i = 0; i < targets.length; i++) {
        if (!targets[i].dropped) {
          allDropped = false;
        }
        const s = targets[i].segment || targets[i].seg;
        if (s) {
          sumX += (s.x1 + s.x2) * 0.5;
          sumY += (s.y1 + s.y2) * 0.5;
        }
      }

      if (allDropped) {
        const bankCx = targets.length > 0 ? sumX / targets.length : 38;
        const bankCy = targets.length > 0 ? sumY / targets.length : 408;

        this.dropBankClears += 1;
        const bonusPts = this.addScore(1500, bankCx + 75, bankCy, '#ffd700', 'BANK CLEAR ');
        this._emitAudio('bankClear', {
          clears: this.dropBankClears,
          multiplier: this.multiplier,
        });
        this._emitEffect({
          type: 'banner',
          title: 'DROP BANK CLEARED!',
          subtitle: '+' + bonusPts + ' BONUS',
          color: '#ffd700',
          duration: 2.0,
        });
        this._emitEffect({
          type: 'sparks',
          x: bankCx,
          y: bankCy,
          color: '#ffd700',
          count: 28,
          speed: 400,
        });
        this._emitEffect({
          type: 'ring',
          x: bankCx,
          y: bankCy,
          color: '#ffd700',
          maxRadius: 85,
        });
        this._emitEffect({ type: 'shake', intensity: 10 });

        this.triggerMultiball('DROP_BANK');
        this.dropBankResetTimer = DROP_BANK_RESET_DELAY;
      } else {
        this._checkComboMultiball();
      }
    }

    _handlePowerTargetHit(ev) {
      const seg = ev.segment;
      const debounceKey = (seg.id || 'power_target') + ':' + ev.ball.id;
      const lastHit = this._powerTargetDebounce.get(debounceKey);
      if (lastHit != null && (this._elapsedTime - lastHit) < POWER_TARGET_DEBOUNCE) {
        return;
      }
      this._powerTargetDebounce.set(debounceKey, this._elapsedTime);

      if (!seg.meta) seg.meta = {};
      seg.meta.flash = 1.0;
      if (this.table && this.table.powerTarget && this.table.powerTarget !== seg) {
        if (this.table.powerTarget.meta) {
          this.table.powerTarget.meta.flash = 1.0;
        } else {
          this.table.powerTarget.flash = 1.0;
        }
      }

      const mx = (seg.x1 + seg.x2) * 0.5;
      const my = (seg.y1 + seg.y2) * 0.5;
      const color = seg.color || '#ffd700';
      const basePoints = (seg.meta && seg.meta.points != null) ? seg.meta.points : 350;

      const combo = this._registerCombo();
      this.addScore(basePoints, mx - 28, my, color, 'POWER ');

      this._emitAudio('powerTarget', {
        id: seg.id,
        combo: combo,
        multiplier: this.multiplier,
      });
      this._emitEffect({
        type: 'sparks',
        x: ev.x,
        y: ev.y,
        color: color,
        count: 16,
        speed: 340,
      });
      this._emitEffect({
        type: 'ring',
        x: ev.x,
        y: ev.y,
        color: color,
        maxRadius: 42,
      });
      this._emitEffect({ type: 'shake', intensity: 5.5 });

      this._checkComboMultiball();
    }

    _handleSensor(ev, maybeBall) {
      if (!ev) return;

      let kind = 'enter';
      let sensor = null;
      let ball = null;
      if (ev.sensor) {
        kind = ev.kind || 'enter';
        sensor = ev.sensor;
        ball = ev.ball;
      } else {
        sensor = ev;
        ball = maybeBall;
      }

      if (kind !== 'enter' || !sensor || !ball || !ball.active) {
        return;
      }

      if (sensor.type === 'shooterExit') {
        this._handleShooterExit(ball);
      } else if (sensor.type === 'rollover') {
        if (this.state === STATE.ATTRACT || this.state === STATE.GAME_OVER) return;
        this._handleRolloverEnter(sensor, ball);
      } else if (sensor.type === 'drain') {
        this._handleBallDrain(ball);
      }
    }

    _handleShooterExit(ball) {
      const wasInShooter = !!ball.inShooterLane;
      ball.inShooterLane = false;

      if (this.state === STATE.READY_TO_LAUNCH) {
        this._setState(STATE.PLAYING);
      }
      if (wasInShooter) {
        this._emitAudio('ballLaunch', { ballId: ball.id });
      }
    }

    _handleRolloverEnter(sensor, _ball) {
      const lane = this._findRollover(sensor);
      const lx = lane && lane.cx != null
        ? lane.cx
        : (sensor.radius != null ? sensor.x : sensor.x + (sensor.width || 0) * 0.5);
      const ly = lane && lane.cy != null
        ? lane.cy
        : (sensor.radius != null ? sensor.y : sensor.y + (sensor.height || 0) * 0.5);
      const color = (lane && lane.color) || '#00f0ff';

      if (lane) {
        lane.lit = true;
        lane.flash = 1.0;
      }

      // Keep active combo alive without incrementing combo counter
      if (this.combo > 0) {
        this.comboTimer = COMBO_WINDOW;
      }

      this.addScore(200, lx, ly - 16, color);
      this._emitAudio('rollover', {
        id: sensor.id,
        index: lane ? lane.index : (sensor.meta ? sensor.meta.index : 0),
        multiplier: this.multiplier,
      });
      this._emitEffect({
        type: 'sparks',
        x: lx,
        y: ly,
        color: color,
        count: 10,
        speed: 220,
      });

      // Check if ALL rollover lanes are now lit -> Upgrade multiplier (1x -> 2x -> 3x -> 4x -> 5x)!
      const lanes = this._getRollovers();
      let allLit = lanes.length > 0;
      let sumX = 0;
      let sumY = 0;
      for (let i = 0; i < lanes.length; i++) {
        if (!lanes[i].lit) {
          allLit = false;
        }
        sumX += lanes[i].cx != null ? lanes[i].cx : lx;
        sumY += lanes[i].cy != null ? lanes[i].cy : ly;
      }

      if (allLit) {
        const cx = sumX / lanes.length;
        const cy = sumY / lanes.length;

        this.stats.rolloverClears += 1;
        this.multiplier = Math.min(MAX_MULTIPLIER, this.multiplier + 1);
        const bonusPts = this.addScore(1000, cx, cy + 28, '#a855f7', this.multiplier + 'X ');

        this._emitAudio('multiplierUp', { multiplier: this.multiplier });
        this._emitEffect({
          type: 'banner',
          title: this.multiplier + 'X MULTIPLIER!',
          subtitle: '+' + bonusPts + ' BONUS',
          color: '#a855f7',
          duration: 2.0,
        });
        this._emitEffect({
          type: 'sparks',
          x: cx,
          y: cy,
          color: '#a855f7',
          count: 26,
          speed: 380,
        });
        this._emitEffect({
          type: 'ring',
          x: cx,
          y: cy,
          color: '#a855f7',
          maxRadius: 84,
        });
        this._emitEffect({ type: 'shake', intensity: 9 });

        // Reset rollover lanes to unlit while keeping bright celebratory flash
        this._resetRollovers(1.0);
      }
    }

    _handleBallDrain(ball) {
      if (!ball || !ball.active) return;
      if (this.state === STATE.ATTRACT || this.state === STATE.GAME_OVER) {
        ball.active = false;
        this.world.balls = this.world.balls.filter((b) => b && b.active);
        return;
      }

      const drainX = clamp(ball.x || 223, 110, 336);
      ball.active = false;
      this.world.balls = this.world.balls.filter((b) => b && b.active);

      const remainingActiveBalls = this._getActiveBalls().length;

      // Multiball survival: losing 1 ball while another remains active costs ZERO lives!
      if (remainingActiveBalls > 0) {
        this.multiballActive = remainingActiveBalls >= 2;
        this._emitEffect({
          type: 'floatText',
          x: drainX,
          y: 760,
          text: remainingActiveBalls === 1 ? '1 BALL LEFT - KEEP GOING!' : 'BALL SAVED - KEEP GOING!',
          color: '#00ffaa',
          scale: 1.12,
        });
        this._emitEffect({ type: 'shake', intensity: 3.5 });
        return;
      }

      // Last active ball drained: lose 1 life and reset per-ball state
      this._emitAudio('drain', { ballsLeftAfter: Math.max(0, this.ballsLeft - 1) });
      this._emitEffect({ type: 'shake', intensity: 8 });

      this.ballsLeft = Math.max(0, this.ballsLeft - 1);
      this.combo = 0;
      this.comboTimer = 0;
      this.multiplier = 1;
      this.multiballActive = false;
      this.dropBankResetTimer = 0;
      this.tiltWarnings = 0;
      this.tiltDecayTimer = 0;
      this.tilted = false;
      this.tiltTimer = 0;
      this.plungerHolding = false;
      this._nextComboMultiballAt = MULTIBALL_COMBO_THRESHOLD;
      this._powerTargetDebounce.clear();

      this._resetRollovers(0);
      this._resetDropTargets(false, false);
      this._resetPlunger();

      if (this.ballsLeft > 0) {
        this.currentBallNumber += 1;
        this._emitEffect({
          type: 'floatText',
          x: 223,
          y: 690,
          text: 'BALL ' + this.currentBallNumber + ' READY',
          color: '#ff00aa',
          scale: 1.2,
        });
        this.spawnBallInPlunger();
      } else {
        this._releaseFlippers();
        this.highScore = Math.max(this.highScore, saveHighScore(this.score));
        this._setState(STATE.GAME_OVER);
        this._emitAudio('gameOver', {
          score: this.score,
          highScore: this.highScore,
          isNewHighScore: this.isNewHighScore,
        });
        this._emitEffect({
          type: 'banner',
          title: 'GAME OVER',
          subtitle: this.isNewHighScore ? 'NEW HIGH SCORE!' : ('SCORE: ' + this.score),
          color: '#ff00aa',
          duration: 3.0,
        });
      }
    }
  }

  root.CyberRules = {
    HIGH_SCORE_KEY: HIGH_SCORE_KEY,
    INITIAL_BALLS: INITIAL_BALLS,
    MAX_MULTIPLIER: MAX_MULTIPLIER,
    COMBO_WINDOW: COMBO_WINDOW,
    MULTIBALL_COMBO_THRESHOLD: MULTIBALL_COMBO_THRESHOLD,
    NUDGE_COOLDOWN: NUDGE_COOLDOWN,
    TILT_WARNING_DECAY: TILT_WARNING_DECAY,
    TILT_LIMIT: TILT_LIMIT,
    STATE: STATE,
    loadHighScore: loadHighScore,
    saveHighScore: saveHighScore,
    GameEngine: GameEngine,
  };
})(typeof window !== 'undefined' ? window : globalThis);
