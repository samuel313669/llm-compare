/* ZenGo 工作台：棋盘绘制、交互、分析叠层与复盘面板 */
(function (root) {
  'use strict';

  const STAR = {
    9: [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]],
    13: [[3, 3], [9, 3], [6, 6], [3, 9], [9, 9], [3, 6], [9, 6], [6, 3], [6, 9]],
    19: [[3, 3], [9, 3], [15, 3], [3, 9], [9, 9], [15, 9], [3, 15], [9, 15], [15, 15]],
  };

  const overlays = {
    heatmap: true,
    candidates: true,
    atari: true,
    liberties: true,
    numbers: false,
  };

  let canvas, ctx, trendCanvas, trendCtx;
  let hoverPos = -1;
  let woodCache = null;
  let audioCtx = null;
  let illegalTimer = 0;
  let aiTimer = 0;
  let pulse = 0;

  function Z() { return root.ZenGo; }
  function game() { return Z().getGame(); }

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playStoneSound(capture) {
    if (!Z().isSoundOn()) return;
    const ac = ensureAudio();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(capture ? 180 : 420, t);
    osc.frequency.exponentialRampToValueAtTime(capture ? 90 : 160, t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(gain); gain.connect(ac.destination);
    osc.start(t); osc.stop(t + 0.13);
  }

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function buildWood(w, h) {
    const off = document.createElement('canvas');
    off.width = w; off.height = h;
    const c = off.getContext('2d');
    const img = c.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = hash2(x * 0.035, y * 0.012) * 0.55 + hash2(x * 0.01, y * 0.08) * 0.45;
        const grain = Math.sin((x * 0.035) + n * 6.2) * 10 + Math.sin(y * 0.08 + n * 3) * 4;
        const i = (y * w + x) * 4;
        img.data[i] = 198 + grain + n * 18;
        img.data[i + 1] = 148 + grain * 0.7 + n * 10;
        img.data[i + 2] = 72 + n * 12;
        img.data[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    const g = c.createRadialGradient(w * 0.5, h * 0.42, w * 0.1, w * 0.5, h * 0.5, w * 0.72);
    g.addColorStop(0, 'rgba(255, 230, 170, 0.10)');
    g.addColorStop(1, 'rgba(70, 40, 12, 0.22)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    return off;
  }

  function layout() {
    const g = game();
    const size = g.size;
    const w = canvas.width;
    const h = canvas.height;
    const pad = Math.round(w * 0.08);
    const span = w - pad * 2;
    const cell = span / (size - 1);
    return { size: size, w: w, h: h, pad: pad, cell: cell };
  }

  function posXY(pos, L) {
    const x = pos % L.size;
    const y = (pos / L.size) | 0;
    return { x: L.pad + x * L.cell, y: L.pad + y * L.cell };
  }

  function xyToPos(mx, my, L) {
    const x = Math.round((mx - L.pad) / L.cell);
    const y = Math.round((my - L.pad) / L.cell);
    if (x < 0 || y < 0 || x >= L.size || y >= L.size) return -1;
    const px = L.pad + x * L.cell;
    const py = L.pad + y * L.cell;
    if (Math.hypot(mx - px, my - py) > L.cell * 0.48) return -1;
    return y * L.size + x;
  }

  function drawStone(x, y, r, color, dead) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x + r * 0.12, y + r * 0.18, r * 0.92, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(40, 22, 8, 0.28)';
    ctx.fill();
    const grd = ctx.createRadialGradient(x - r * 0.32, y - r * 0.36, r * 0.1, x, y, r);
    if (color === 1) {
      grd.addColorStop(0, '#6a6a6a');
      grd.addColorStop(0.35, '#2a2a2a');
      grd.addColorStop(1, '#090909');
    } else {
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(0.45, '#f3eee4');
      grd.addColorStop(1, '#cfc3ae');
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grd;
    ctx.fill();
    ctx.strokeStyle = color === 1 ? 'rgba(255,255,255,0.08)' : 'rgba(80,60,30,0.25)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.28, y - r * 0.3, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = color === 1 ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.7)';
    ctx.fill();
    if (dead) {
      ctx.strokeStyle = 'rgba(200, 60, 40, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.45, y - r * 0.45);
      ctx.lineTo(x + r * 0.45, y + r * 0.45);
      ctx.moveTo(x + r * 0.45, y - r * 0.45);
      ctx.lineTo(x - r * 0.45, y + r * 0.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHeat(L, inf) {
    const size = L.size;
    const field = inf.contour || inf.field;
    for (let p = 0; p < size * size; p++) {
      const v = field[p];
      if (Math.abs(v) < 0.04) continue;
      const pt = posXY(p, L);
      const a = Math.min(0.52, 0.10 + Math.abs(v) * 0.42);
      ctx.fillStyle = v > 0 ? 'rgba(18, 14, 12,' + a + ')' : 'rgba(250, 242, 224,' + a + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, L.cell * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(216, 178, 114, 0.35)';
    ctx.lineWidth = 1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size - 1; x++) {
        const a = inf.field[y * size + x];
        const b = inf.field[y * size + x + 1];
        if (a === 0 || b === 0 || a * b > 0) continue;
        const t = Math.abs(a) / (Math.abs(a) + Math.abs(b));
        const px = L.pad + (x + t) * L.cell;
        const py = L.pad + y * L.cell;
        ctx.beginPath();
        ctx.moveTo(px, py - L.cell * 0.28);
        ctx.lineTo(px, py + L.cell * 0.28);
        ctx.stroke();
      }
    }
    for (let p = 0; p < size * size; p++) {
      if (game().board[p]) continue;
      if (!inf.owner[p]) continue;
      const pt = posXY(p, L);
      ctx.fillStyle = inf.owner[p] > 0 ? 'rgba(10,10,10,0.7)' : 'rgba(255,250,240,0.85)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBoard() {
    if (!canvas) return;
    const g = game();
    const L = layout();
    if (!woodCache || woodCache.width !== canvas.width) woodCache = buildWood(canvas.width, canvas.height);
    ctx.drawImage(woodCache, 0, 0);

    if (overlays.heatmap && root.ZenGoHeatmap) {
      drawHeat(L, root.ZenGoHeatmap.computeInfluence(g.board, g.size, g.komi));
    }

    ctx.strokeStyle = 'rgba(62, 38, 16, 0.82)';
    ctx.lineWidth = 1;
    for (let i = 0; i < L.size; i++) {
      const a = L.pad + i * L.cell;
      ctx.beginPath(); ctx.moveTo(L.pad, a); ctx.lineTo(L.pad + (L.size - 1) * L.cell, a); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(a, L.pad); ctx.lineTo(a, L.pad + (L.size - 1) * L.cell); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(42, 24, 10, 0.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(L.pad, L.pad, (L.size - 1) * L.cell, (L.size - 1) * L.cell);

    const stars = STAR[L.size] || [];
    ctx.fillStyle = '#3a2412';
    for (let i = 0; i < stars.length; i++) {
      ctx.beginPath();
      ctx.arc(L.pad + stars[i][0] * L.cell, L.pad + stars[i][1] * L.cell, Math.max(2.4, L.cell * 0.08), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(62, 38, 16, 0.8)';
    ctx.font = Math.max(10, L.cell * 0.28) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cols = Z().COLS;
    for (let i = 0; i < L.size; i++) {
      ctx.fillText(cols[i], L.pad + i * L.cell, L.pad - L.cell * 0.48);
      ctx.fillText(cols[i], L.pad + i * L.cell, L.pad + (L.size - 1) * L.cell + L.cell * 0.48);
      ctx.fillText(String(L.size - i), L.pad - L.cell * 0.48, L.pad + i * L.cell);
      ctx.fillText(String(L.size - i), L.pad + (L.size - 1) * L.cell + L.cell * 0.48, L.pad + i * L.cell);
    }

    const r = L.cell * 0.46;
    const moveIndex = {};
    if (overlays.numbers) {
      let n = Z().getTreeRoot();
      let k = 0;
      while (n && n.children.length) {
        n = n.children[0];
        k++;
        if (n.move && n.move.pos >= 0) moveIndex[n.move.pos] = k;
      }
    }

    for (let p = 0; p < g.board.length; p++) {
      if (!g.board[p]) continue;
      const pt = posXY(p, L);
      drawStone(pt.x, pt.y, r, g.board[p], g.dead.has(p));
      if (overlays.numbers && moveIndex[p]) {
        ctx.fillStyle = g.board[p] === 1 ? '#f0e2c4' : '#2a2118';
        ctx.font = Math.max(9, L.cell * 0.28) + 'px sans-serif';
        ctx.fillText(String(moveIndex[p]), pt.x, pt.y);
      }
    }

    if (g.lastMove >= 0 && g.board[g.lastMove]) {
      const pt = posXY(g.lastMove, L);
      ctx.strokeStyle = g.board[g.lastMove] === 1 ? '#f0cf91' : '#8d2f28';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r * 0.38, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (g.koPoint >= 0) {
      const pt = posXY(g.koPoint, L);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#e29d48';
      ctx.lineWidth = 2;
      ctx.strokeRect(-L.cell * 0.18, -L.cell * 0.18, L.cell * 0.36, L.cell * 0.36);
      ctx.restore();
    }

    if (overlays.atari && root.ZenGoHeatmap) {
      const dangers = root.ZenGoHeatmap.scanAtari(g.board, g.size);
      const glow = 0.45 + Math.sin(pulse) * 0.25;
      for (let i = 0; i < dangers.length; i++) {
        const d = dangers[i];
        ctx.strokeStyle = d.libertyCount === 1
          ? 'rgba(207, 78, 63,' + glow + ')'
          : 'rgba(226, 157, 72,' + (glow * 0.8) + ')';
        ctx.lineWidth = d.libertyCount === 1 ? 3.2 : 2.0;
        for (let s = 0; s < d.stones.length; s++) {
          const pt = posXY(d.stones[s], L);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (d.libertyCount === 1 && d.escape >= 0) {
          const pt = posXY(d.escape, L);
          ctx.fillStyle = '#cf4e3f';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(8, L.cell * 0.22), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(207, 78, 63, 0.92)';
          ctx.fill();
          ctx.fillStyle = '#fff6ea';
          ctx.font = 'bold ' + Math.max(12, L.cell * 0.38) + 'px sans-serif';
          ctx.fillText('!', pt.x, pt.y + 0.5);
        }
      }
    }

    if (overlays.liberties && hoverPos >= 0 && g.board[hoverPos]) {
      const grp = Z().GoEngine.getGroupAt(g.board, g.size, hoverPos);
      ctx.fillStyle = 'rgba(94, 168, 146, 0.85)';
      for (let i = 0; i < grp.liberties.length; i++) {
        const pt = posXY(grp.liberties[i], L);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(3, L.cell * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
      const hint = document.getElementById('hoverHint');
      if (hint) hint.textContent = (grp.color === 1 ? '黑' : '白') + '棋 ' + grp.stones.length + ' 子，余气 ' + grp.libertyCount;
    }

    const snap = Z().getSnapshot();
    if (overlays.candidates && snap.candidates && snap.candidates.length) {
      for (let i = 0; i < snap.candidates.length; i++) {
        const c = snap.candidates[i];
        if (c.pos < 0 || g.board[c.pos]) continue;
        const pt = posXY(c.pos, L);
        ctx.fillStyle = 'rgba(94, 168, 146, 0.38)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8fff6';
        ctx.font = 'bold ' + Math.max(10, L.cell * 0.3) + 'px sans-serif';
        ctx.fillText(String(i + 1), pt.x, pt.y);
      }
    }

    if (hoverPos >= 0 && !g.board[hoverPos] && !g.scoring) {
      const pt = posXY(hoverPos, L);
      ctx.globalAlpha = 0.45;
      drawStone(pt.x, pt.y, r, g.toPlay, false);
      ctx.globalAlpha = 1;
    }
  }

  function drawTrend() {
    if (!trendCanvas) return;
    const data = Z().getTrend();
    const w = trendCanvas.width;
    const h = trendCanvas.height;
    trendCtx.clearRect(0, 0, w, h);
    trendCtx.fillStyle = 'rgba(18, 14, 10, 0.9)';
    trendCtx.fillRect(0, 0, w, h);
    trendCtx.strokeStyle = 'rgba(216,178,114,0.25)';
    trendCtx.beginPath();
    trendCtx.moveTo(0, h / 2); trendCtx.lineTo(w, h / 2); trendCtx.stroke();
    if (data.length < 2) return;
    const smoothW = [];
    const smoothL = [];
    let aw = data[0].winrate;
    let al = data[0].lead;
    for (let i = 0; i < data.length; i++) {
      aw = aw * 0.62 + data[i].winrate * 0.38;
      al = al * 0.62 + data[i].lead * 0.38;
      smoothW.push(aw);
      smoothL.push(al);
    }
    trendCtx.fillStyle = 'rgba(94, 168, 146, 0.16)';
    trendCtx.beginPath();
    trendCtx.moveTo(4, h - 6);
    for (let i = 0; i < smoothW.length; i++) {
      const x = (i / (smoothW.length - 1)) * (w - 8) + 4;
      const y = h - 6 - smoothW[i] * (h - 12);
      trendCtx.lineTo(x, y);
    }
    trendCtx.lineTo(w - 4, h - 6);
    trendCtx.closePath();
    trendCtx.fill();
    trendCtx.strokeStyle = '#5ea892';
    trendCtx.lineWidth = 1.6;
    trendCtx.beginPath();
    for (let i = 0; i < smoothW.length; i++) {
      const x = (i / (smoothW.length - 1)) * (w - 8) + 4;
      const y = h - 6 - smoothW[i] * (h - 12);
      if (i === 0) trendCtx.moveTo(x, y); else trendCtx.lineTo(x, y);
    }
    trendCtx.stroke();
    trendCtx.strokeStyle = '#d8b272';
    trendCtx.lineWidth = 1.3;
    trendCtx.beginPath();
    for (let i = 0; i < smoothL.length; i++) {
      const x = (i / (smoothL.length - 1)) * (w - 8) + 4;
      const lead = Math.max(-30, Math.min(30, smoothL[i]));
      const y = h / 2 - lead * ((h - 16) / 60);
      if (i === 0) trendCtx.moveTo(x, y); else trendCtx.lineTo(x, y);
    }
    trendCtx.stroke();
  }

  function renderTree() {
    const box = document.getElementById('sgfTree');
    if (!box) return;
    const cur = Z().getCurrentNode();
    function walk(node) {
      let html = '';
      if (node.move) {
        const coord = node.move.pass ? '虚着' : Z().posToCoord(node.move.pos, game().size);
        const tags = (node.tags || []).map(function (t) { return '<span class="tag">' + t + '</span>'; }).join('');
        html += '<div class="tree-node' + (node.id === cur.id ? ' current' : '') + '" data-node="' + node.id + '">' +
          (node.move.color === 1 ? '黑 ' : '白 ') + coord + tags + '</div>';
      }
      if (node.children.length === 1) html += walk(node.children[0]);
      else if (node.children.length > 1) {
        for (let i = 0; i < node.children.length; i++) {
          html += '<div class="tree-branch">' + walk(node.children[i]) + '</div>';
        }
      }
      return html;
    }
    box.innerHTML = walk(Z().getTreeRoot()) || '<div class="hint">尚无着法</div>';
    const comment = document.getElementById('moveComment');
    if (comment) comment.textContent = cur.comment || (Z().getTreeRoot().comment || '尚无着法注释。');
  }

  function refreshHud() {
    const snap = Z().getSnapshot();
    const g = game();
    const capB = document.getElementById('statCapB');
    const capW = document.getElementById('statCapW');
    const win = document.getElementById('statWin');
    if (capB) capB.textContent = String(snap.captures.black);
    if (capW) capW.textContent = String(snap.captures.white);
    if (win) win.textContent = Math.round((snap.eval.winrate || 0.5) * 100) + '%';
    const lead = document.getElementById('evalLead');
    if (lead) {
      const v = snap.eval.lead || 0;
      lead.textContent = v > 0.4 ? ('黑领先约 ' + v.toFixed(1) + ' 目') : v < -0.4 ? ('白领先约 ' + (-v).toFixed(1) + ' 目') : '形势胶着';
    }
    const turn = document.getElementById('turnLabel');
    if (turn) turn.textContent = g.scoring ? '终局数子' : (g.toPlay === 1 ? '黑方行棋' : '白方行棋');
    const blackShare = Math.max(8, Math.min(92, (snap.eval.winrate || 0.5) * 100));
    const eb = document.getElementById('evalBlack');
    const ew = document.getElementById('evalWhite');
    if (eb) eb.style.width = blackShare + '%';
    if (ew) ew.style.width = (100 - blackShare) + '%';
    const status = document.getElementById('statusLine');
    if (status) {
      status.textContent = g.koPoint >= 0
        ? '劫争未解：请先找劫材，菱形标记处暂不可立即回提。'
        : (g.scoring ? '双方连续虚着，已进入中国规则数子。' : '可直接落子、切换人机或进入复盘分析。');
    }
    const scoreCard = document.getElementById('scoreCard');
    if (scoreCard) scoreCard.hidden = !g.scoring;
    if (g.scoring) updateScoreText();
    const top = document.getElementById('topMoves');
    if (top) {
      top.innerHTML = (snap.candidates || []).slice(0, 3).map(function (c) {
        return '<li>' + c.coord + ' · 访问 ' + c.visits + ' · 胜率 ' + Math.round((c.winrate || 0.5) * 100) + '%</li>';
      }).join('');
    }
    document.querySelectorAll('.size-switch button').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-size')) === g.size);
    });
    drawTrend();
    renderTree();
  }

  function updateScoreText() {
    const sc = Z().scoreNow();
    const el = document.getElementById('scoreText');
    if (!el) return;
    const winner = sc.winner === 1 ? '黑胜' : sc.winner === 2 ? '白胜' : '和棋';
    el.textContent =
      '黑：活子 ' + sc.blackAlive + ' + 空 ' + sc.blackTerr + ' = ' + sc.blackScore.toFixed(1) + '\n' +
      '白：活子 ' + sc.whiteAlive + ' + 空 ' + sc.whiteTerr + ' + 贴目 ' + sc.komi + ' = ' + sc.whiteScore.toFixed(1) + '\n' +
      '盘面差 ' + sc.diff.toFixed(1) + ' · ' + winner;
  }

  function redraw() {
    drawBoard();
    refreshHud();
  }

  function showIllegal(reason) {
    const toast = document.getElementById('illegalToast');
    if (!toast) return;
    const map = { suicide: '禁入点：落子后无气且未能提子', ko: '劫禁：需先找劫材', superko: '全局同形禁着', occupied: '此处已有棋子' };
    toast.textContent = map[reason] || '此点不可落子';
    toast.hidden = false;
    clearTimeout(illegalTimer);
    illegalTimer = setTimeout(function () { toast.hidden = true; }, 1400);
  }

  function budgetForTier(tier, size) {
    if (tier <= 0) return 24;
    if (tier === 1) return size === 19 ? 70 : 110;
    return size === 19 ? 140 : 220;
  }

  function maybeAiTurn() {
    const g = game();
    if (g.scoring || Z().isThinking()) return;
    const mode = Z().getMode();
    if (mode === 'pvp') return;
    if (Z().isAiPaused() && mode === 'ava') return;
    const human = Z().humanColor();
    if (mode !== 'ava' && g.toPlay === human) return;
    Z().setThinking(true);
    const tier = Z().getTier();
    const budget = budgetForTier(tier, g.size);
    const bar = document.getElementById('thinkBar');
    root.ZenGoAI.searchAsync({ budget: budget, tierLevel: tier }, function (p) {
      if (bar) bar.style.width = Math.round((p.sims / p.total) * 100) + '%';
      const sims = document.getElementById('statSims');
      if (sims) sims.textContent = String(p.sims);
    }, function (res) {
      Z().setLastSearch(res);
      Z().setThinking(false);
      if (bar) bar.style.width = '100%';
      const delay = Z().getMode() === 'ava' ? Math.max(80, 900 - Z().getAiSpeed() * 80) : 40;
      clearTimeout(aiTimer);
      aiTimer = setTimeout(function () {
        if (res.bestMove >= 0) {
          const r = Z().tryPlayPos(res.bestMove);
          if (r.ok) playStoneSound(r.captured && r.captured.length);
          else Z().passMove();
        } else {
          Z().passMove();
        }
        redraw();
        maybeAiTurn();
      }, delay);
    });
  }

  function onBoardClick(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const my = (ev.clientY - rect.top) * (canvas.height / rect.height);
    const pos = xyToPos(mx, my, layout());
    if (pos < 0) return;
    const g = game();
    if (g.scoring) {
      if (g.board[pos]) {
        Z().toggleDeadAt(pos);
        redraw();
      }
      return;
    }
    if (Z().isThinking()) return;
    const mode = Z().getMode();
    if (mode === 'ava') return;
    if (mode !== 'pvp' && g.toPlay !== Z().humanColor()) return;
    const r = Z().tryPlayPos(pos);
    if (!r.ok) {
      showIllegal(r.reason);
      return;
    }
    playStoneSound(r.captured && r.captured.length);
    redraw();
    maybeAiTurn();
  }

  function bind() {
    canvas = document.getElementById('goBoard');
    ctx = canvas.getContext('2d');
    trendCanvas = document.getElementById('trendChart');
    trendCtx = trendCanvas.getContext('2d');

    canvas.addEventListener('click', onBoardClick);
    canvas.addEventListener('mousemove', function (ev) {
      const rect = canvas.getBoundingClientRect();
      const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
      const my = (ev.clientY - rect.top) * (canvas.height / rect.height);
      hoverPos = xyToPos(mx, my, layout());
      drawBoard();
    });
    canvas.addEventListener('mouseleave', function () { hoverPos = -1; drawBoard(); });

    document.querySelectorAll('.size-switch button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sz = Number(btn.getAttribute('data-size'));
        if (sz === 9) Z().setPreset('ko9');
        else if (sz === 19) Z().setPreset('fuseki19');
        else Z().setPreset('midgame13');
        redraw();
      });
    });
    document.querySelectorAll('[data-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Z().setMode(btn.getAttribute('data-mode'));
      });
    });
    document.querySelectorAll('[data-overlay]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.getAttribute('data-overlay');
        overlays[key] = !overlays[key];
        btn.classList.toggle('active', overlays[key]);
        redraw();
      });
    });
    document.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Z().setPreset(btn.getAttribute('data-preset'));
        redraw();
      });
    });

    document.getElementById('btnPass').addEventListener('click', function () {
      if (game().scoring) return;
      Z().passMove();
      redraw();
      maybeAiTurn();
    });
    document.getElementById('btnUndo').addEventListener('click', function () { Z().undoMove(); redraw(); });
    document.getElementById('btnRedo').addEventListener('click', function () { Z().redoMove(); redraw(); });
    document.getElementById('btnStart').addEventListener('click', function () { Z().gotoStart(); redraw(); });
    document.getElementById('btnEnd').addEventListener('click', function () { Z().gotoEnd(); redraw(); });
    document.getElementById('btnNew').addEventListener('click', function () { Z().startBlank(game().size); redraw(); });
    document.getElementById('btnSound').addEventListener('click', function () {
      Z().setSoundOn(!Z().isSoundOn());
      this.classList.toggle('active', Z().isSoundOn());
      ensureAudio();
    });
    document.getElementById('btnPauseAi').addEventListener('click', function () {
      Z().setAiPaused(!Z().isAiPaused());
      this.textContent = Z().isAiPaused() ? '继续推演' : '暂停推演';
      if (!Z().isAiPaused()) maybeAiTurn();
    });
    document.getElementById('tierSlider').addEventListener('input', function () {
      Z().setTier(Number(this.value));
    });
    document.getElementById('aiSpeed').addEventListener('input', function () {
      Z().setAiSpeed(Number(this.value));
    });
    document.getElementById('komiSelect').addEventListener('change', function () {
      Z().setKomi(parseFloat(this.value));
      updateScoreText();
      redraw();
    });
    document.getElementById('btnRescore').addEventListener('click', function () { updateScoreText(); redraw(); });
    document.getElementById('btnResume').addEventListener('click', function () { Z().resumePlay(); redraw(); });

    document.getElementById('sgfTree').addEventListener('click', function (ev) {
      const node = ev.target.closest('[data-node]');
      if (!node) return;
      Z().gotoNode(Number(node.getAttribute('data-node')));
      redraw();
    });

    document.getElementById('btnExportSgf').addEventListener('click', function () {
      const text = Z().exportSgf();
      const blob = new Blob([text], { type: 'application/x-go-sgf' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'zengo-' + game().size + '.sgf';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
    });
    document.getElementById('btnCopySgf').addEventListener('click', function () {
      const text = Z().exportSgf();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
    });
    document.getElementById('btnPasteSgf').addEventListener('click', function () {
      document.getElementById('pasteModal').hidden = false;
    });
    document.getElementById('btnPasteCancel').addEventListener('click', function () {
      document.getElementById('pasteModal').hidden = true;
    });
    document.getElementById('btnPasteOk').addEventListener('click', function () {
      const text = document.getElementById('pasteArea').value;
      try {
        Z().loadSgfText(text);
        document.getElementById('pasteModal').hidden = true;
        redraw();
      } catch (err) {
        showIllegal('occupied');
        document.getElementById('illegalToast').textContent = 'SGF 解析失败：' + err.message;
      }
    });
    document.getElementById('sgfFile').addEventListener('change', function () {
      const file = this.files && this.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try { Z().loadSgfText(String(reader.result || '')); redraw(); }
        catch (err) { document.getElementById('statusLine').textContent = 'SGF 导入失败'; }
      };
      reader.readAsText(file);
    });
  }

  function syncModeButtons() {
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === Z().getMode());
    });
  }

  function boot() {
    bind();
    syncModeButtons();
    document.getElementById('btnSound').classList.toggle('active', Z().isSoundOn());
    redraw();
    function tick() {
      pulse += 0.08;
      if (overlays.atari) drawBoard();
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    maybeAiTurn();
  }

  root.ZenGoUI = {
    boot: boot,
    redraw: redraw,
    onGameReset: redraw,
    onMove: function () { redraw(); },
    maybeAiTurn: maybeAiTurn,
    syncModeButtons: syncModeButtons,
  };
})(window);
