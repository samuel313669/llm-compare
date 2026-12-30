
  (() => {
    "use strict";

    const canvas = document.getElementById("table");
    const ctx = canvas.getContext("2d");
    const powerWrap = document.getElementById("powerWrap");
    const powerFill = document.getElementById("powerFill");
    const overlay = document.getElementById("overlay");

    const PLAY_W = 920;
    const PLAY_H = 460;
    const RAIL = 58;
    const VIEW_W = PLAY_W + RAIL * 2;
    const VIEW_H = PLAY_H + RAIL * 2;
    const BALL_R = 12.15;
    const BALL_D = BALL_R * 2;
    const SUBSTEPS = 12;
    const COLLIDE_ITERS = 8;
    const BALL_RESTITUTION = 1;
    const CUSHION_RESTITUTION = 0.82;
    const ROLL_FRICTION = 275;
    const CLOTH_DRAG = 0.48;
    const STOP_SPEED = 9.2;
    const MAX_SHOT_SPEED = 2280;
    const MAX_PULL = 168;
    const CORNER_GAP = 30.5;
    const SIDE_GAP = 26.5;
    const CORNER_CAPTURE = 20.4;
    const SIDE_CAPTURE = 19.2;
    const HEAD_X = PLAY_W * 0.25;
    const FOOT_X = PLAY_W * 0.75;
    const MID_Y = PLAY_H * 0.5;

    const COLORS = {
      0: "#f4efe4",
      1: "#f0c431",
      2: "#1f5fbf",
      3: "#d1322a",
      4: "#6d2f8f",
      5: "#ef7a1a",
      6: "#1f8a45",
      7: "#7a1d24",
      8: "#161616",
      9: "#f0c431",
      10: "#1f5fbf",
      11: "#d1322a",
      12: "#6d2f8f",
      13: "#ef7a1a",
      14: "#1f8a45",
      15: "#7a1d24"
    };

    const POCKETS = [
      { x: 0, y: 0, kind: "corner" },
      { x: PLAY_W * 0.5, y: 0, kind: "side" },
      { x: PLAY_W, y: 0, kind: "corner" },
      { x: 0, y: PLAY_H, kind: "corner" },
      { x: PLAY_W * 0.5, y: PLAY_H, kind: "side" },
      { x: PLAY_W, y: PLAY_H, kind: "corner" }
    ];

    const JAWS = [];
    (function buildJaws() {
      const gC = CORNER_GAP;
      const gS = SIDE_GAP;
      const pts = [
        [gC, 0], [PLAY_W * 0.5 - gS, 0], [PLAY_W * 0.5 + gS, 0], [PLAY_W - gC, 0],
        [gC, PLAY_H], [PLAY_W * 0.5 - gS, PLAY_H], [PLAY_W * 0.5 + gS, PLAY_H], [PLAY_W - gC, PLAY_H],
        [0, gC], [0, PLAY_H - gC], [PLAY_W, gC], [PLAY_W, PLAY_H - gC]
      ];
      for (const [x, y] of pts) JAWS.push({ x, y, r: 3.2 });
    })();

    let dpr = 1;
    let balls = [];
    let mode = "ai";
    let guidesOn = true;
    let current = 0;
    let groups = [null, null];
    let phase = "aim";
    let breakShot = true;
    let winner = -1;
    let message = "开球";
    let subMessage = "玩家 1 开球，将母球击向三角阵";
    let aimAngle = 0;
    let charging = false;
    let chargePower = 0;
    let chargeAnchor = null;
    let cuePull = 0;
    let striking = 0;
    let pointer = { x: HEAD_X - 80, y: MID_Y };
    let placingCue = false;
    let firstHit = null;
    let pocketedThisShot = [];
    let cueScratched = false;
    let shotActive = false;
    let settleTimer = 0;
    let audioCtx = null;
    let lastTs = 0;
    let aiThink = 0;
    let aiPlan = null;
    let mouseDownPos = null;
    let lastClackAt = 0;
    let lastCushionAt = 0;

    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function hypot(x, y) { return Math.hypot(x, y); }
    function ballGroup(id) {
      if (id >= 1 && id <= 7) return "solid";
      if (id >= 9 && id <= 15) return "stripe";
      if (id === 8) return "eight";
      return "cue";
    }
    function groupLabel(g) {
      if (g === "solid") return "全色球 Solids";
      if (g === "stripe") return "花色球 Stripes";
      return "花色未定";
    }
    function cueBall() { return balls[0]; }
    function liveBalls() { return balls.filter((b) => b.onTable && !b.sinking); }
    function allStopped() {
      for (const b of balls) {
        if (b.sinking) return false;
        if (b.onTable && hypot(b.vx, b.vy) > 0) return false;
      }
      return true;
    }
    function remainingIds(group) {
      const ids = group === "solid" ? [1, 2, 3, 4, 5, 6, 7] : group === "stripe" ? [9, 10, 11, 12, 13, 14, 15] : [];
      return ids.filter((id) => balls[id] && balls[id].onTable);
    }
    function playerOnEight(p) {
      return groups[p] && remainingIds(groups[p]).length === 0;
    }
    function legalTargets(p) {
      if (!groups[p]) return balls.filter((b) => b.id !== 0 && b.id !== 8 && b.onTable);
      if (playerOnEight(p)) return balls[8].onTable ? [balls[8]] : [];
      return remainingIds(groups[p]).map((id) => balls[id]);
    }

    function ensureAudio() {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    }

    function noiseBuffer(seconds) {
      const n = Math.floor(audioCtx.sampleRate * seconds);
      const buf = audioCtx.createBuffer(1, n, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    function playClack(relSpeed) {
      if (!audioCtx) return;
      const t = audioCtx.currentTime;
      if (t - lastClackAt < 0.028) return;
      lastClackAt = t;
      const amp = clamp(relSpeed / 1600, 0.05, 0.85);
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer(0.045);
      const bp = audioCtx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800 + clamp(relSpeed, 0, 2000) * 0.7;
      bp.Q.value = 2.4;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.05);
      src.connect(bp); bp.connect(g); g.connect(audioCtx.destination);
      src.start(t); src.stop(t + 0.05);

      const osc = audioCtx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(920 + relSpeed * 0.12, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.04);
      const og = audioCtx.createGain();
      og.gain.setValueAtTime(amp * 0.35, t);
      og.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);
      osc.connect(og); og.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.05);
    }

    function playCushion(speed) {
      if (!audioCtx) return;
      const t = audioCtx.currentTime;
      if (t - lastCushionAt < 0.04) return;
      lastCushionAt = t;
      const amp = clamp(speed / 1800, 0.04, 0.55);
      const osc = audioCtx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(180, t);
      osc.frequency.exponentialRampToValueAtTime(90, t + 0.09);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.1);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.11);
    }

    function playPocket() {
      if (!audioCtx) return;
      const t = audioCtx.currentTime;
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer(0.22);
      const lp = audioCtx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + 0.2);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
      src.connect(lp); lp.connect(g); g.connect(audioCtx.destination);
      src.start(t); src.stop(t + 0.23);
    }

    function playCueHit(power) {
      if (!audioCtx) return;
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(240, t);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.08 + power * 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.04);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.045);
    }

    function makeBall(id, x, y) {
      return {
        id, x, y, vx: 0, vy: 0,
        onTable: true,
        sinking: false,
        sinkT: 0,
        sinkX: x,
        sinkY: y,
        spin: Math.random() * Math.PI * 2
      };
    }

    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }

    function rackBalls() {
      balls = new Array(16);
      balls[0] = makeBall(0, HEAD_X, MID_Y);
      const gap = BALL_D + 0.12;
      const dx = gap * Math.sqrt(3) / 2;
      const slots = [];
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col <= row; col++) {
          slots.push({
            row, col,
            x: FOOT_X + row * dx,
            y: MID_Y + (col - row / 2) * gap
          });
        }
      }
      const solids = shuffle([1, 2, 3, 4, 5, 6, 7]);
      const stripes = shuffle([9, 10, 11, 12, 13, 14, 15]);
      const placed = new Array(15);
      placed[4] = 8;
      const cornerA = 10;
      const cornerB = 14;
      if (Math.random() < 0.5) {
        placed[cornerA] = solids.pop();
        placed[cornerB] = stripes.pop();
      } else {
        placed[cornerA] = stripes.pop();
        placed[cornerB] = solids.pop();
      }
      const rest = shuffle(solids.concat(stripes));
      let k = 0;
      for (let i = 0; i < 15; i++) {
        if (placed[i] == null) placed[i] = rest[k++];
      }
      for (let i = 0; i < 15; i++) {
        balls[placed[i]] = makeBall(placed[i], slots[i].x, slots[i].y);
      }
    }

    function resetGame() {
      rackBalls();
      current = 0;
      groups = [null, null];
      phase = "aim";
      breakShot = true;
      winner = -1;
      charging = false;
      chargePower = 0;
      cuePull = 0;
      striking = 0;
      placingCue = false;
      shotActive = false;
      firstHit = null;
      pocketedThisShot = [];
      cueScratched = false;
      aiThink = 0;
      aiPlan = null;
      winnerOverlay(false);
      setStatus("开球", mode === "ai" ? "玩家开球，将母球击向三角阵" : "玩家 1 开球");
      syncHud();
    }

    function setStatus(main, sub) {
      message = main;
      subMessage = sub || "";
      document.getElementById("statusMain").textContent = message;
      document.getElementById("statusSub").textContent = subMessage;
    }

    function winnerOverlay(show, title, text) {
      overlay.classList.toggle("show", !!show);
      if (show) {
        document.getElementById("overlayTitle").textContent = title;
        document.getElementById("overlayText").textContent = text;
      }
    }

    function miniBallHtml(id) {
      const stripe = id >= 9;
      const bg = stripe ? "#f4efe4" : COLORS[id];
      const color = id === 8 ? "#f4efe4" : "#1a120c";
      return `<span class="mini${stripe ? " stripe" : ""}" style="background:${bg};color:${color}"><span class="n">${id}</span></span>`;
    }

    function syncHud() {
      document.getElementById("p1Name").textContent = "玩家 1";
      document.getElementById("p2Name").textContent = mode === "ai" ? "AI 球手" : "玩家 2";
      document.getElementById("p1Group").textContent = groupLabel(groups[0]);
      document.getElementById("p2Group").textContent = groupLabel(groups[1]);
      document.getElementById("p1Box").classList.toggle("turn", current === 0 && winner < 0);
      document.getElementById("p2Box").classList.toggle("turn", current === 1 && winner < 0);
      const fill = (el, p) => {
        const g = groups[p];
        if (!g) {
          el.innerHTML = [1, 2, 3, 4, 5, 6, 7].map(miniBallHtml).join("") + miniBallHtml(8);
          return;
        }
        const ids = remainingIds(g);
        el.innerHTML = ids.map(miniBallHtml).join("") + (balls[8].onTable ? miniBallHtml(8) : "");
      };
      fill(document.getElementById("p1Balls"), 0);
      fill(document.getElementById("p2Balls"), 1);
      document.getElementById("btnMode").textContent = mode === "ai" ? "模式：挑战 AI" : "模式：本地双人";
      document.getElementById("btnGuides").textContent = guidesOn ? "辅助线：开" : "辅助线：关";
      document.getElementById("btnGuides").classList.toggle("active", guidesOn);
    }

    function inCornerMouth(x, y) {
      const left = x < CORNER_GAP;
      const right = x > PLAY_W - CORNER_GAP;
      const top = y < CORNER_GAP;
      const bot = y > PLAY_H - CORNER_GAP;
      return (left || right) && (top || bot);
    }
    function inSideMouth(x, y) {
      const nearMid = Math.abs(x - PLAY_W * 0.5) < SIDE_GAP;
      return nearMid && (y < SIDE_GAP || y > PLAY_H - SIDE_GAP);
    }
    function inPocketMouth(x, y) {
      return inCornerMouth(x, y) || inSideMouth(x, y);
    }

    function separate(a, b, dist, nx, ny) {
      const overlap = BALL_D - dist;
      if (overlap <= 0) return;
      const corr = overlap * 0.5 + 0.01;
      a.x -= nx * corr;
      a.y -= ny * corr;
      b.x += nx * corr;
      b.y += ny * corr;
    }

    function resolveBallPair(a, b) {
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = hypot(dx, dy);
      if (dist >= BALL_D) return false;
      if (dist < 1e-8) {
        dx = 0.01; dy = 0; dist = 0.01;
      }
      const nx = dx / dist;
      const ny = dy / dist;
      separate(a, b, dist, nx, ny);
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velN = rvx * nx + rvy * ny;
      if (velN >= 0) return true;
      const j = -(1 + BALL_RESTITUTION) * velN * 0.5;
      a.vx -= j * nx;
      a.vy -= j * ny;
      b.vx += j * nx;
      b.vy += j * ny;
      const impact = Math.abs(velN);
      if (impact > 18) playClack(impact);
      if (shotActive && firstHit == null) {
        if (a.id === 0 && b.id !== 0) firstHit = b.id;
        else if (b.id === 0 && a.id !== 0) firstHit = a.id;
      }
      return true;
    }

    function bounceCushion(ball, nx, ny, speed) {
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn >= 0) return;
      ball.vx -= (1 + CUSHION_RESTITUTION) * vn * nx;
      ball.vy -= (1 + CUSHION_RESTITUTION) * vn * ny;
      if (speed > 30) playCushion(speed);
    }

    function resolveCushions(ball) {
      const r = BALL_R;
      const mouth = inPocketMouth(ball.x, ball.y);
      if (!mouth) {
        if (ball.x < r) {
          ball.x = r;
          bounceCushion(ball, 1, 0, Math.abs(ball.vx));
        } else if (ball.x > PLAY_W - r) {
          ball.x = PLAY_W - r;
          bounceCushion(ball, -1, 0, Math.abs(ball.vx));
        }
        if (ball.y < r) {
          ball.y = r;
          bounceCushion(ball, 0, 1, Math.abs(ball.vy));
        } else if (ball.y > PLAY_H - r) {
          ball.y = PLAY_H - r;
          bounceCushion(ball, 0, -1, Math.abs(ball.vy));
        }
      }
      if (inPocketMouth(ball.x, ball.y)) {
        for (const jaw of JAWS) {
          const dx = ball.x - jaw.x;
          const dy = ball.y - jaw.y;
          const dist = hypot(dx, dy);
          const minD = r + jaw.r;
          if (dist < minD && dist > 1e-6) {
            const nx = dx / dist;
            const ny = dy / dist;
            ball.x = jaw.x + nx * minD;
            ball.y = jaw.y + ny * minD;
            bounceCushion(ball, nx, ny, hypot(ball.vx, ball.vy));
          }
        }
      }
    }

    function tryPocket(ball) {
      if (!ball.onTable || ball.sinking) return;
      for (const p of POCKETS) {
        const cap = p.kind === "corner" ? CORNER_CAPTURE : SIDE_CAPTURE;
        const d = hypot(ball.x - p.x, ball.y - p.y);
        const pastRail =
          ball.x < -1 || ball.x > PLAY_W + 1 || ball.y < -1 || ball.y > PLAY_H + 1;
        if (d < cap || (pastRail && d < cap + 10)) {
          ball.sinking = true;
          ball.sinkT = 0;
          ball.sinkX = p.x;
          ball.sinkY = p.y;
          ball.vx = 0;
          ball.vy = 0;
          playPocket();
          if (ball.id === 0) cueScratched = true;
          else pocketedThisShot.push(ball.id);
          return;
        }
      }
      if (ball.x < -BALL_R * 1.8 || ball.x > PLAY_W + BALL_R * 1.8 || ball.y < -BALL_R * 1.8 || ball.y > PLAY_H + BALL_R * 1.8) {
        let nearest = POCKETS[0];
        let best = 1e9;
        for (const p of POCKETS) {
          const d = hypot(ball.x - p.x, ball.y - p.y);
          if (d < best) { best = d; nearest = p; }
        }
        ball.sinking = true;
        ball.sinkT = 0;
        ball.sinkX = nearest.x;
        ball.sinkY = nearest.y;
        ball.vx = 0;
        ball.vy = 0;
        playPocket();
        if (ball.id === 0) cueScratched = true;
        else pocketedThisShot.push(ball.id);
      }
    }

    function applyFriction(ball, h) {
      let sp = hypot(ball.vx, ball.vy);
      if (sp <= STOP_SPEED) {
        ball.vx = 0;
        ball.vy = 0;
        return;
      }
      const drop = ROLL_FRICTION * h;
      let nsp = Math.max(0, sp - drop);
      nsp *= Math.exp(-CLOTH_DRAG * h);
      if (nsp <= STOP_SPEED) {
        ball.vx = 0;
        ball.vy = 0;
        return;
      }
      const s = nsp / sp;
      ball.vx *= s;
      ball.vy *= s;
      ball.spin += (nsp * h) / BALL_R;
    }

    function physicsStep(dt) {
      const h = dt / SUBSTEPS;
      for (let s = 0; s < SUBSTEPS; s++) {
        for (const b of balls) {
          if (!b.onTable || b.sinking) continue;
          b.x += b.vx * h;
          b.y += b.vy * h;
        }
        for (let iter = 0; iter < COLLIDE_ITERS; iter++) {
          for (let i = 0; i < balls.length; i++) {
            const a = balls[i];
            if (!a.onTable || a.sinking) continue;
            for (let j = i + 1; j < balls.length; j++) {
              const b = balls[j];
              if (!b.onTable || b.sinking) continue;
              resolveBallPair(a, b);
            }
          }
        }
        for (const b of balls) {
          if (!b.onTable || b.sinking) continue;
          resolveCushions(b);
          tryPocket(b);
          applyFriction(b, h);
        }
      }
      for (const b of balls) {
        if (!b.sinking) continue;
        b.sinkT += dt * 3.4;
        const t = clamp(b.sinkT, 0, 1);
        b.x += (b.sinkX - b.x) * Math.min(1, dt * 10);
        b.y += (b.sinkY - b.y) * Math.min(1, dt * 10);
        if (t >= 1) {
          b.sinking = false;
          b.onTable = false;
        }
      }
    }

    function rayCircle(ox, oy, dx, dy, cx, cy, radius) {
      const fx = ox - cx;
      const fy = oy - cy;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - radius * radius;
      const disc = b * b - 4 * c;
      if (disc < 0) return null;
      const sd = Math.sqrt(disc);
      const t1 = (-b - sd) / 2;
      const t2 = (-b + sd) / 2;
      if (t1 > 0.05) return t1;
      if (t2 > 0.05) return t2;
      return null;
    }

    function rayPlayBounds(ox, oy, dx, dy) {
      const r = BALL_R;
      const minX = r, maxX = PLAY_W - r, minY = r, maxY = PLAY_H - r;
      let tBest = Infinity;
      let nx = 0, ny = 0;
      const hits = [];
      if (dx < -1e-8) hits.push({ t: (minX - ox) / dx, nx: 1, ny: 0 });
      if (dx > 1e-8) hits.push({ t: (maxX - ox) / dx, nx: -1, ny: 0 });
      if (dy < -1e-8) hits.push({ t: (minY - oy) / dy, nx: 0, ny: 1 });
      if (dy > 1e-8) hits.push({ t: (maxY - oy) / dy, nx: 0, ny: -1 });
      for (const h of hits) {
        if (h.t > 0.05 && h.t < tBest) {
          const hx = ox + dx * h.t;
          const hy = oy + dy * h.t;
          if (inPocketMouth(hx, hy)) continue;
          tBest = h.t;
          nx = h.nx;
          ny = h.ny;
        }
      }
      if (!isFinite(tBest)) return null;
      return { t: tBest, nx, ny, x: ox + dx * tBest, y: oy + dy * tBest };
    }

    function predictShot(angle) {
      const cue = cueBall();
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let bestT = Infinity;
      let hitBall = null;
      for (const b of balls) {
        if (b.id === 0 || !b.onTable || b.sinking) continue;
        const t = rayCircle(cue.x, cue.y, dx, dy, b.x, b.y, BALL_D);
        if (t != null && t < bestT) {
          bestT = t;
          hitBall = b;
        }
      }
      const cush = rayPlayBounds(cue.x, cue.y, dx, dy);
      if (hitBall && bestT < (cush ? cush.t : Infinity)) {
        const gx = cue.x + dx * bestT;
        const gy = cue.y + dy * bestT;
        let nx = hitBall.x - gx;
        let ny = hitBall.y - gy;
        const nl = hypot(nx, ny) || 1;
        nx /= nl; ny /= nl;
        const proj = dx * nx + dy * ny;
        let tx = dx - nx * proj;
        let ty = dy - ny * proj;
        const tl = hypot(tx, ty);
        return {
          type: "ball",
          t: bestT,
          ghostX: gx,
          ghostY: gy,
          ball: hitBall,
          objX: nx,
          objY: ny,
          cueX: tl > 0.04 ? tx / tl : 0,
          cueY: tl > 0.04 ? ty / tl : 0,
          cueLen: tl
        };
      }
      if (cush) {
        const rx = dx - 2 * (dx * cush.nx + dy * cush.ny) * cush.nx;
        const ry = dy - 2 * (dx * cush.nx + dy * cush.ny) * cush.ny;
        return { type: "cushion", t: cush.t, x: cush.x, y: cush.y, rx, ry };
      }
      return { type: "none", t: 240, x: cue.x + dx * 240, y: cue.y + dy * 240 };
    }

    function pathBlocked(x1, y1, x2, y2, ignoreIds) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = hypot(dx, dy);
      if (len < 1e-6) return false;
      const ux = dx / len;
      const uy = dy / len;
      for (const b of balls) {
        if (!b.onTable || b.sinking) continue;
        if (ignoreIds.has(b.id)) continue;
        const t = rayCircle(x1, y1, ux, uy, b.x, b.y, BALL_D - 0.35);
        if (t != null && t < len - 0.4) return true;
      }
      return false;
    }

    function canPlaceCue(x, y) {
      if (x < BALL_R + 1 || x > PLAY_W - BALL_R - 1 || y < BALL_R + 1 || y > PLAY_H - BALL_R - 1) return false;
      for (const p of POCKETS) {
        if (hypot(x - p.x, y - p.y) < CORNER_CAPTURE + 2) return false;
      }
      for (const b of balls) {
        if (b.id === 0 || !b.onTable || b.sinking) continue;
        if (hypot(x - b.x, y - b.y) < BALL_D + 0.4) return false;
      }
      return true;
    }

    function findOpenSpot(preferX, preferY) {
      if (canPlaceCue(preferX, preferY)) return { x: preferX, y: preferY };
      for (let rad = 8; rad < 220; rad += 8) {
        for (let a = 0; a < Math.PI * 2; a += 0.35) {
          const x = preferX + Math.cos(a) * rad;
          const y = preferY + Math.sin(a) * rad;
          if (canPlaceCue(x, y)) return { x, y };
        }
      }
      return { x: HEAD_X, y: MID_Y };
    }

    function respotEight() {
      const spot = findOpenSpot(FOOT_X, MID_Y);
      const b = balls[8];
      b.onTable = true;
      b.sinking = false;
      b.x = spot.x;
      b.y = spot.y;
      b.vx = 0;
      b.vy = 0;
    }

    function assignGroupsFromShot() {
      if (groups[0] || groups[1]) return;
      const solids = pocketedThisShot.filter((id) => ballGroup(id) === "solid");
      const stripes = pocketedThisShot.filter((id) => ballGroup(id) === "stripe");
      if (solids.length && !stripes.length) {
        groups[current] = "solid";
        groups[1 - current] = "stripe";
      } else if (stripes.length && !solids.length) {
        groups[current] = "stripe";
        groups[1 - current] = "solid";
      }
    }

    function endGame(winPlayer, reason) {
      winner = winPlayer;
      phase = "over";
      const name = winPlayer === 0 ? "玩家 1" : (mode === "ai" ? "AI 球手" : "玩家 2");
      setStatus(name + " 获胜", reason);
      winnerOverlay(true, name + " 获胜", reason);
      syncHud();
    }

    function giveBallInHand(nextPlayer, why) {
      current = nextPlayer;
      phase = "hand";
      placingCue = true;
      const cue = cueBall();
      cue.onTable = true;
      cue.sinking = false;
      cue.vx = 0;
      cue.vy = 0;
      const spot = findOpenSpot(HEAD_X, MID_Y);
      cue.x = spot.x;
      cue.y = spot.y;
      const who = current === 0 ? "玩家 1" : (mode === "ai" ? "AI 球手" : "玩家 2");
      setStatus("自由球", why + " · " + who + " 放置母球");
      if (mode === "ai" && current === 1) {
        aiPlaceAndShoot();
      }
      syncHud();
    }

    function switchTurn(why) {
      current = 1 - current;
      phase = "aim";
      placingCue = false;
      const who = current === 0 ? "玩家 1" : (mode === "ai" ? "AI 球手" : "玩家 2");
      setStatus(who + " 击球", why);
      if (mode === "ai" && current === 1) aiThink = 0.7;
      syncHud();
    }

    function continueTurn(why) {
      phase = "aim";
      placingCue = false;
      const who = current === 0 ? "玩家 1" : (mode === "ai" ? "AI 球手" : "玩家 2");
      setStatus(who + " 继续击球", why);
      if (mode === "ai" && current === 1) aiThink = 0.65;
      syncHud();
    }

    function resolveShot() {
      shotActive = false;
      const shooter = current;
      const eightIn = pocketedThisShot.includes(8);
      const objectPocketed = pocketedThisShot.filter((id) => id !== 8);
      const ownGroup = groups[shooter];
      const wasBreak = breakShot;
      breakShot = false;

      if (wasBreak && eightIn) {
        respotEight();
      }

      if (!wasBreak && eightIn) {
        const ownLeft = ownGroup ? remainingIds(ownGroup).length : 1;
        const pocketedOwn = ownGroup ? objectPocketed.some((id) => ballGroup(id) === ownGroup) : false;
        const legalEight = ownGroup && ownLeft === 0 && !pocketedOwn && !cueScratched && firstHit === 8;
        if (legalEight) {
          endGame(shooter, "清台后合法打进黑 8");
          return;
        }
        endGame(1 - shooter, "提前或犯规打进黑 8");
        return;
      }

      let foul = false;
      let foulWhy = "";
      if (cueScratched) {
        foul = true;
        foulWhy = "母球洗袋";
      } else if (!wasBreak) {
        if (firstHit == null) {
          foul = true;
          foulWhy = "空杆未触及目标球";
        } else if (!ownGroup) {
          if (firstHit === 8) {
            foul = true;
            foulWhy = "开放球局先击中黑 8";
          }
        } else if (playerOnEight(shooter) || (remainingIds(ownGroup).length === 0)) {
          if (firstHit !== 8) {
            foul = true;
            foulWhy = "应先击打黑 8";
          }
        } else if (ballGroup(firstHit) !== ownGroup) {
          foul = true;
          foulWhy = "先击中对方花色";
        }
      } else if (firstHit == null && !cueScratched) {
        foul = true;
        foulWhy = "开球未触及球堆";
      }

      if (!foul && !wasBreak) assignGroupsFromShot();
      if (!foul && wasBreak) assignGroupsFromShot();

      const pocketedOwn = ownGroup
        ? pocketedThisShot.some((id) => ballGroup(id) === ownGroup)
        : objectPocketed.length > 0;
      const assignedOwn = groups[shooter]
        ? pocketedThisShot.some((id) => ballGroup(id) === groups[shooter])
        : objectPocketed.length > 0;

      cueScratched = false;
      pocketedThisShot = [];
      firstHit = null;

      if (cueBall().onTable === false) {
        cueBall().onTable = true;
      }

      if (foul) {
        giveBallInHand(1 - shooter, foulWhy);
        return;
      }

      if (wasBreak) {
        if (assignedOwn || objectPocketed.length) continueTurn(groups[shooter] ? "开球定色成功" : "开球有球落袋，台面仍开放");
        else switchTurn("开球结束，交换击球权");
        return;
      }

      if (pocketedOwn || assignedOwn) continueTurn("合法进球，继续击打");
      else switchTurn("未进己方球，交换击球权");
    }

    function strike(angle, power) {
      const cue = cueBall();
      if (!cue.onTable) return;
      const p = clamp(power, 0.05, 1);
      const speed = 280 + p * (MAX_SHOT_SPEED - 280);
      cue.vx = Math.cos(angle) * speed;
      cue.vy = Math.sin(angle) * speed;
      phase = "sim";
      shotActive = true;
      firstHit = null;
      pocketedThisShot = [];
      cueScratched = false;
      charging = false;
      chargePower = 0;
      striking = 0.12;
      cuePull = 0;
      playCueHit(p);
      setStatus("球局进行中", "等待台面停稳");
      powerWrap.classList.remove("show");
      syncHud();
    }

    function aiChooseShot() {
      const cue = cueBall();
      const targets = legalTargets(current);
      let best = null;
      for (const target of targets) {
        for (const pocket of POCKETS) {
          const toPocketX = pocket.x - target.x;
          const toPocketY = pocket.y - target.y;
          const plen = hypot(toPocketX, toPocketY);
          if (plen < BALL_R) continue;
          const px = toPocketX / plen;
          const py = toPocketY / plen;
          const ghostX = target.x - px * BALL_D;
          const ghostY = target.y - py * BALL_D;
          if (ghostX < BALL_R || ghostX > PLAY_W - BALL_R || ghostY < BALL_R || ghostY > PLAY_H - BALL_R) continue;
          const ignore = new Set([0, target.id]);
          if (pathBlocked(cue.x, cue.y, ghostX, ghostY, ignore)) continue;
          if (pathBlocked(target.x, target.y, pocket.x, pocket.y, new Set([target.id]))) continue;
          const aimX = ghostX - cue.x;
          const aimY = ghostY - cue.y;
          const aimLen = hypot(aimX, aimY);
          if (aimLen < 1) continue;
          const ax = aimX / aimLen;
          const ay = aimY / aimLen;
          const cut = Math.acos(clamp(ax * px + ay * py, -1, 1));
          if (cut > 1.25) continue;
          const score = aimLen * 0.55 + plen * 0.7 + cut * 180;
          if (!best || score < best.score) {
            best = {
              score,
              angle: Math.atan2(aimY, aimX),
              power: clamp(0.34 + (aimLen + plen) / 1400, 0.38, 0.92),
              ghostX, ghostY, target
            };
          }
        }
      }
      if (best) {
        best.angle += (Math.random() - 0.5) * 0.018;
        return best;
      }
      if (targets.length) {
        const t = targets[0];
        return {
          angle: Math.atan2(t.y - cue.y, t.x - cue.x),
          power: 0.55,
          target: t
        };
      }
      return { angle: 0, power: 0.4 };
    }

    function aiPlaceAndShoot() {
      const plan = aiChooseShot();
      const cue = cueBall();
      if (plan.ghostX != null) {
        const backX = plan.ghostX - Math.cos(plan.angle) * 90;
        const backY = plan.ghostY - Math.sin(plan.angle) * 90;
        const spot = findOpenSpot(backX, backY);
        cue.x = spot.x;
        cue.y = spot.y;
      }
      placingCue = false;
      phase = "aim";
      aiPlan = aiChooseShot();
      aimAngle = aiPlan.angle;
      aiThink = 0.55;
      setStatus("AI 自由球", "AI 正在摆放母球并选点");
    }

    function canvasPoint(ev) {
      const rect = canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left) * (VIEW_W / rect.width) - RAIL;
      const y = (ev.clientY - rect.top) * (VIEW_H / rect.height) - RAIL;
      return { x, y };
    }

    function humanCanAct() {
      if (winner >= 0) return false;
      if (phase !== "aim" && phase !== "hand") return false;
      if (mode === "ai" && current === 1) return false;
      return allStopped();
    }

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => {
      ensureAudio();
      const p = canvasPoint(e);
      pointer = p;
      mouseDownPos = p;
      if (!humanCanAct()) return;
      if (e.button === 2) {
        charging = false;
        chargePower = 0;
        cuePull = 0;
        powerWrap.classList.remove("show");
        return;
      }
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      if (phase === "hand") {
        if (canPlaceCue(p.x, p.y)) {
          const cue = cueBall();
          cue.x = p.x;
          cue.y = p.y;
          cue.onTable = true;
          placingCue = false;
          phase = "aim";
          setStatus("自由球已放置", "继续瞄准击球");
        }
        return;
      }
      charging = true;
      chargePower = 0;
      chargeAnchor = { x: cueBall().x, y: cueBall().y, angle: aimAngle };
    });
    canvas.addEventListener("pointermove", (e) => {
      const p = canvasPoint(e);
      pointer = p;
      if (phase === "hand" && humanCanAct()) {
        const cue = cueBall();
        cue.x = clamp(p.x, BALL_R, PLAY_W - BALL_R);
        cue.y = clamp(p.y, BALL_R, PLAY_H - BALL_R);
        cue.onTable = true;
        return;
      }
      if (!humanCanAct()) return;
      if (charging) {
        const cue = cueBall();
        const dx = p.x - cue.x;
        const dy = p.y - cue.y;
        const back = -(dx * Math.cos(aimAngle) + dy * Math.sin(aimAngle));
        const pull = clamp(back, 0, MAX_PULL);
        const distHome = hypot(p.x - mouseDownPos.x, p.y - mouseDownPos.y);
        if (back < 6 && distHome < 10) {
          chargePower = 0;
          cuePull = 0;
        } else {
          chargePower = pull / MAX_PULL;
          cuePull = pull;
        }
        powerWrap.classList.add("show");
        powerFill.style.height = (chargePower * 100).toFixed(1) + "%";
      } else if (phase === "aim") {
        const cue = cueBall();
        aimAngle = Math.atan2(p.y - cue.y, p.x - cue.x);
      }
    });
    function releaseShot() {
      if (!charging) return;
      const power = chargePower;
      charging = false;
      powerWrap.classList.remove("show");
      if (power < 0.045) {
        chargePower = 0;
        cuePull = 0;
        return;
      }
      strike(aimAngle, power);
    }
    canvas.addEventListener("pointerup", () => releaseShot());
    canvas.addEventListener("pointercancel", () => {
      charging = false;
      chargePower = 0;
      cuePull = 0;
      powerWrap.classList.remove("show");
    });

    document.getElementById("btnMode").addEventListener("click", () => {
      mode = mode === "ai" ? "pvp" : "ai";
      resetGame();
    });
    document.getElementById("btnGuides").addEventListener("click", () => {
      guidesOn = !guidesOn;
      syncHud();
    });
    document.getElementById("btnReset").addEventListener("click", () => resetGame());
    document.getElementById("btnAgain").addEventListener("click", () => resetGame());
    window.addEventListener("keydown", (e) => {
      if (e.key === "g" || e.key === "G") { guidesOn = !guidesOn; syncHud(); }
      if (e.key === "r" || e.key === "R") resetGame();
    });

    function resizeCanvas() {
      dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      canvas.width = Math.round(VIEW_W * dpr);
      canvas.height = Math.round(VIEW_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawWood() {
      const g = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
      g.addColorStop(0, "#6a3d22");
      g.addColorStop(0.35, "#4a2a18");
      g.addColorStop(0.7, "#5a3420");
      g.addColorStop(1, "#3a2114");
      ctx.fillStyle = g;
      roundRect(0, 0, VIEW_W, VIEW_H, 16);
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = 0.18;
      for (let i = 0; i < 28; i++) {
        ctx.strokeStyle = i % 2 ? "#2a160c" : "#8a5530";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 12 + i * 22);
        ctx.bezierCurveTo(VIEW_W * 0.3, 8 + i * 22, VIEW_W * 0.7, 18 + i * 22, VIEW_W, 10 + i * 22);
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = "rgba(255, 214, 150, 0.18)";
      ctx.lineWidth = 3;
      roundRect(6, 6, VIEW_W - 12, VIEW_H - 12, 13);
      ctx.stroke();
      ctx.strokeStyle = "rgba(20, 10, 6, 0.55)";
      ctx.lineWidth = 8;
      roundRect(RAIL - 10, RAIL - 10, PLAY_W + 20, PLAY_H + 20, 8);
      ctx.stroke();
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawFelt() {
      ctx.save();
      ctx.translate(RAIL, RAIL);
      const felt = ctx.createRadialGradient(PLAY_W * 0.5, PLAY_H * 0.48, 30, PLAY_W * 0.5, PLAY_H * 0.5, PLAY_W * 0.62);
      felt.addColorStop(0, "#1f8a52");
      felt.addColorStop(0.45, "#146b3d");
      felt.addColorStop(1, "#0c4a2b");
      ctx.fillStyle = felt;
      ctx.fillRect(0, 0, PLAY_W, PLAY_H);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(HEAD_X, 10);
      ctx.lineTo(HEAD_X, PLAY_H - 10);
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 236, 190, 0.35)";
      ctx.beginPath(); ctx.arc(HEAD_X, MID_Y, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(FOOT_X, MID_Y, 2.2, 0, Math.PI * 2); ctx.fill();

      const vignette = ctx.createRadialGradient(PLAY_W * 0.5, PLAY_H * 0.5, PLAY_H * 0.2, PLAY_W * 0.5, PLAY_H * 0.5, PLAY_W * 0.7);
      vignette.addColorStop(0, "rgba(0,0,0,0)");
      vignette.addColorStop(1, "rgba(0,0,0,0.22)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, PLAY_W, PLAY_H);
      ctx.restore();
    }

    function drawDiamonds() {
      ctx.fillStyle = "#e8d7a8";
      const marksX = [0.125, 0.375, 0.625, 0.875];
      const marksY = [0.25, 0.5, 0.75];
      for (const t of marksX) {
        diamond(RAIL + PLAY_W * t, RAIL * 0.48, 4.2);
        diamond(RAIL + PLAY_W * t, VIEW_H - RAIL * 0.48, 4.2);
      }
      for (const t of marksY) {
        diamond(RAIL * 0.48, RAIL + PLAY_H * t, 4.2);
        diamond(VIEW_W - RAIL * 0.48, RAIL + PLAY_H * t, 4.2);
      }
    }
    function diamond(x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.7, y);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x - s * 0.7, y);
      ctx.closePath();
      ctx.fill();
    }

    function drawPockets() {
      for (const p of POCKETS) {
        const x = RAIL + p.x;
        const y = RAIL + p.y;
        const rad = p.kind === "corner" ? 24 : 22;
        const hole = ctx.createRadialGradient(x, y, 4, x, y, rad);
        hole.addColorStop(0, "#050505");
        hole.addColorStop(0.55, "#0b0b0b");
        hole.addColorStop(0.82, "#1a120c");
        hole.addColorStop(1, "#3a2416");
        ctx.fillStyle = hole;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = "rgba(90, 60, 30, 0.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, rad - 3, 0.2, Math.PI * 1.1);
        ctx.stroke();
      }
    }

    function drawCopperCorners() {
      const caps = [
        [10, 10], [VIEW_W - 10, 10], [10, VIEW_H - 10], [VIEW_W - 10, VIEW_H - 10]
      ];
      for (const [x, y] of caps) {
        const g = ctx.createRadialGradient(x - 3, y - 3, 2, x, y, 16);
        g.addColorStop(0, "#f0d7a0");
        g.addColorStop(0.45, "#b6843d");
        g.addColorStop(1, "#6d4a1e");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(40, 22, 8, 0.6)";
        ctx.stroke();
      }
    }

    function drawBall(b) {
      if (!b.onTable && !b.sinking) return;
      const scale = b.sinking ? Math.max(0.18, 1 - b.sinkT * 0.82) : 1;
      const x = RAIL + b.x;
      const y = RAIL + b.y;
      const r = BALL_R * scale;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(2.2, 3.4, r * 0.92, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      const base = b.id === 0 ? "#f7f2e8" : (b.id >= 9 ? "#f6f1e6" : COLORS[b.id]);
      const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.38, r * 0.1, 0, 0, r);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.18, base);
      grad.addColorStop(1, shade(base, -38));
      ctx.fillStyle = grad;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      if (b.id >= 9) {
        ctx.save();
        ctx.rotate(b.spin);
        ctx.fillStyle = COLORS[b.id];
        ctx.fillRect(-r, -r * 0.42, r * 2, r * 0.84);
        ctx.restore();
      }
      if (b.id === 8) {
        ctx.fillStyle = "#111";
        ctx.fillRect(-r, -r, r * 2, r * 2);
      }
      ctx.restore();

      if (b.id !== 0) {
        ctx.fillStyle = "#f7f1e4";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1a120c";
        ctx.font = `bold ${Math.max(8, r * 0.62)}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(b.id), 0, 0.6);
      } else {
        ctx.fillStyle = "rgba(180, 40, 40, 0.0)";
      }

      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.34, r * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    function shade(hex, amt) {
      const n = hex.replace("#", "");
      const num = parseInt(n, 16);
      let r = (num >> 16) + amt;
      let g = ((num >> 8) & 255) + amt;
      let b = (num & 255) + amt;
      r = clamp(r, 0, 255); g = clamp(g, 0, 255); b = clamp(b, 0, 255);
      return `rgb(${r},${g},${b})`;
    }

    function drawCue() {
      if (!(phase === "aim" || phase === "hand" || striking > 0)) return;
      if (!allStopped() && striking <= 0) return;
      if (phase === "hand") return;
      if (mode === "ai" && current === 1 && phase === "aim" && !aiPlan) return;
      const cue = cueBall();
      if (!cue.onTable) return;
      const pull = striking > 0 ? -18 * (striking / 0.12) : cuePull;
      const back = 22 + pull;
      const ang = aimAngle + Math.PI;
      ctx.save();
      ctx.translate(RAIL + cue.x, RAIL + cue.y);
      ctx.rotate(ang);
      const len = 268;
      const grd = ctx.createLinearGradient(back, 0, back + len, 0);
      grd.addColorStop(0, "#d9b27a");
      grd.addColorStop(0.08, "#f0e2c4");
      grd.addColorStop(0.12, "#c9a066");
      grd.addColorStop(0.55, "#8a542c");
      grd.addColorStop(1, "#4a2a16");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(back, -2.1);
      ctx.lineTo(back + len, -5.4);
      ctx.lineTo(back + len, 5.4);
      ctx.lineTo(back, 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#2d6aa3";
      ctx.fillRect(back, -2.2, 7, 4.4);
      ctx.fillStyle = "#efe6d2";
      ctx.fillRect(back + 7, -2.3, 5, 4.6);
      ctx.restore();
    }

    function drawGuides() {
      if (!guidesOn) return;
      if (!(phase === "aim" && allStopped() && cueBall().onTable)) return;
      if (mode === "ai" && current === 1 && !aiPlan) return;
      const cue = cueBall();
      const pred = predictShot(aimAngle);
      ctx.save();
      ctx.translate(RAIL, RAIL);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.moveTo(cue.x, cue.y);
      if (pred.type === "ball") ctx.lineTo(pred.ghostX, pred.ghostY);
      else if (pred.type === "cushion") ctx.lineTo(pred.x, pred.y);
      else ctx.lineTo(pred.x, pred.y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (pred.type === "ball") {
        ctx.beginPath();
        ctx.arc(pred.ghostX, pred.ghostY, BALL_R, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fill();

        ctx.strokeStyle = "rgba(255, 214, 90, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pred.ball.x, pred.ball.y);
        ctx.lineTo(pred.ball.x + pred.objX * 78, pred.ball.y + pred.objY * 78);
        ctx.stroke();
        drawArrow(pred.ball.x + pred.objX * 78, pred.ball.y + pred.objY * 78, pred.objX, pred.objY, "rgba(255, 214, 90, 0.95)");

        if (pred.cueLen > 0.05) {
          ctx.strokeStyle = "rgba(180, 220, 255, 0.9)";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(pred.ghostX, pred.ghostY);
          ctx.lineTo(pred.ghostX + pred.cueX * 62, pred.ghostY + pred.cueY * 62);
          ctx.stroke();
          drawArrow(pred.ghostX + pred.cueX * 62, pred.ghostY + pred.cueY * 62, pred.cueX, pred.cueY, "rgba(180, 220, 255, 0.95)");
        }
      } else if (pred.type === "cushion") {
        ctx.strokeStyle = "rgba(180, 220, 255, 0.75)";
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(pred.x, pred.y);
        ctx.lineTo(pred.x + pred.rx * 70, pred.y + pred.ry * 70);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawArrow(x, y, dx, dy, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - dx * 8 - dy * 4, y - dy * 8 + dx * 4);
      ctx.lineTo(x - dx * 8 + dy * 4, y - dy * 8 - dx * 4);
      ctx.closePath();
      ctx.fill();
    }

    function drawHandHint() {
      if (phase !== "hand") return;
      const cue = cueBall();
      ctx.save();
      ctx.translate(RAIL, RAIL);
      ctx.beginPath();
      ctx.arc(cue.x, cue.y, BALL_R + 5, 0, Math.PI * 2);
      ctx.strokeStyle = canPlaceCue(cue.x, cue.y) ? "rgba(180,255,190,0.9)" : "rgba(255,90,90,0.95)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    function render() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      drawWood();
      drawFelt();
      drawPockets();
      drawDiamonds();
      drawCopperCorners();
      drawGuides();
      const order = balls.slice().sort((a, b) => a.y - b.y);
      for (const b of order) drawBall(b);
      drawCue();
      drawHandHint();
    }

    function updateAi(dt) {
      if (mode !== "ai" || current !== 1 || winner >= 0) return;
      if (phase === "hand") return;
      if (phase !== "aim" || !allStopped()) return;
      if (aiThink > 0) {
        aiThink -= dt;
        if (!aiPlan) aiPlan = aiChooseShot();
        aimAngle = aiPlan.angle;
        cuePull = clamp((0.7 - aiThink) / 0.7, 0, 1) * 70;
        if (aiThink <= 0) {
          const plan = aiPlan;
          aiPlan = null;
          cuePull = 0;
          strike(plan.angle, plan.power);
        }
      } else {
        aiPlan = aiChooseShot();
        aimAngle = aiPlan.angle;
        aiThink = 0.75;
        setStatus("AI 球手瞄准", "正在计算目标球与袋口连线");
      }
    }

    function frame(ts) {
      if (!lastTs) lastTs = ts;
      let dt = (ts - lastTs) / 1000;
      lastTs = ts;
      dt = clamp(dt, 0, 0.033);
      if (striking > 0) striking -= dt;
      if (phase === "sim" || balls.some((b) => b.sinking) || !allStopped()) {
        physicsStep(dt);
        if (phase === "sim" && allStopped()) {
          settleTimer += dt;
          if (settleTimer > 0.12) {
            settleTimer = 0;
            resolveShot();
          }
        } else {
          settleTimer = 0;
        }
      } else {
        updateAi(dt);
      }
      render();
      requestAnimationFrame(frame);
    }

    window.__POOL__ = {
      getState() {
        return {
          phase, current, mode, groups: groups.slice(), winner, breakShot,
          firstHit, pocketed: pocketedThisShot.slice(), cueScratched,
          balls: balls.map((b) => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, onTable: b.onTable, sinking: b.sinking })),
          stopped: allStopped()
        };
      },
      predictShot,
      strike,
      resetGame,
      canPlaceCue,
      SUBSTEPS
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    resetGame();
    requestAnimationFrame(frame);
  })();
  