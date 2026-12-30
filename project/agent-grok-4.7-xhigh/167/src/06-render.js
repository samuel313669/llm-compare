(function (global) {
  "use strict";

  const H = global.HoldemEQ;
  const C = H.Cards;

  const SEAT_POS = [
    { x: 0.5, y: 0.84 },
    { x: 0.13, y: 0.62 },
    { x: 0.18, y: 0.22 },
    { x: 0.5, y: 0.12 },
    { x: 0.82, y: 0.22 },
    { x: 0.87, y: 0.62 },
  ];

  const PIP_MAP = {
    0: [[0.5, 0.32], [0.5, 0.68]],
    1: [[0.5, 0.26], [0.5, 0.5], [0.5, 0.74]],
    2: [[0.34, 0.3], [0.66, 0.3], [0.34, 0.7], [0.66, 0.7]],
    3: [[0.34, 0.28], [0.66, 0.28], [0.5, 0.5], [0.34, 0.72], [0.66, 0.72]],
    4: [[0.34, 0.26], [0.66, 0.26], [0.34, 0.5], [0.66, 0.5], [0.34, 0.74], [0.66, 0.74]],
    5: [[0.34, 0.24], [0.66, 0.24], [0.34, 0.5], [0.66, 0.5], [0.5, 0.38], [0.34, 0.76], [0.66, 0.76]],
    6: [[0.34, 0.22], [0.66, 0.22], [0.5, 0.36], [0.34, 0.5], [0.66, 0.5], [0.34, 0.78], [0.66, 0.78]],
    7: [[0.34, 0.2], [0.66, 0.2], [0.5, 0.34], [0.34, 0.46], [0.66, 0.46], [0.5, 0.62], [0.34, 0.8], [0.66, 0.8]],
    8: [[0.34, 0.2], [0.66, 0.2], [0.34, 0.38], [0.66, 0.38], [0.5, 0.5], [0.34, 0.62], [0.66, 0.62], [0.34, 0.8], [0.66, 0.8]],
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawSuit(ctx, suit, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (suit === 3) {
      ctx.moveTo(0, -size * 0.55);
      ctx.bezierCurveTo(size * 0.7, -size * 0.1, size * 0.55, size * 0.45, 0, size * 0.18);
      ctx.bezierCurveTo(-size * 0.55, size * 0.45, -size * 0.7, -size * 0.1, 0, -size * 0.55);
      ctx.fill();
      ctx.fillRect(-size * 0.08, size * 0.12, size * 0.16, size * 0.42);
    } else if (suit === 2) {
      ctx.moveTo(0, size * 0.55);
      ctx.bezierCurveTo(size * 0.7, size * 0.05, size * 0.45, -size * 0.55, 0, -size * 0.18);
      ctx.bezierCurveTo(-size * 0.45, -size * 0.55, -size * 0.7, size * 0.05, 0, size * 0.55);
      ctx.fill();
    } else if (suit === 1) {
      ctx.moveTo(0, -size * 0.58);
      ctx.lineTo(size * 0.42, 0);
      ctx.lineTo(0, size * 0.58);
      ctx.lineTo(-size * 0.42, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.arc(0, -size * 0.18, size * 0.28, 0, Math.PI * 2);
      ctx.arc(-size * 0.26, size * 0.12, size * 0.26, 0, Math.PI * 2);
      ctx.arc(size * 0.26, size * 0.12, size * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-size * 0.08, size * 0.12, size * 0.16, size * 0.4);
    }
    ctx.restore();
  }

  function drawCard(ctx, x, y, w, h, card, faceUp, highlight) {
    ctx.save();
    ctx.shadowColor = highlight ? "rgba(243, 224, 164, 0.85)" : "rgba(0,0,0,0.35)";
    ctx.shadowBlur = highlight ? 16 : 8;
    ctx.shadowOffsetY = 3;
    roundRect(ctx, x, y, w, h, 7);
    if (!faceUp) {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, "#1d4f8a");
      g.addColorStop(1, "#0d2748");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = "rgba(232, 210, 140, 0.28)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(x + 7, y + 8 + i * ((h - 16) / 5));
        ctx.lineTo(x + w - 7, y + 8 + i * ((h - 16) / 5));
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 5);
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.fillStyle = "#f7f3ea";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = highlight ? "#e4c36a" : "rgba(20,30,24,0.25)";
    ctx.lineWidth = highlight ? 2.4 : 1.1;
    ctx.stroke();

    const rank = C.rankOf(card);
    const suit = C.suitOf(card);
    const red = suit === 1 || suit === 2;
    const color = red ? "#c81e3a" : "#1b2430";
    const label = C.RANK_CHARS[rank];
    ctx.fillStyle = color;
    ctx.font = "700 " + Math.round(h * 0.2) + "px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(label, x + 5, y + 4);
    drawSuit(ctx, suit, x + 12, y + h * 0.34, h * 0.12, color);

    if (rank <= 8) {
      const pips = PIP_MAP[rank] || [];
      for (let i = 0; i < pips.length; i++) {
        drawSuit(ctx, suit, x + pips[i][0] * w, y + pips[i][1] * h, h * 0.13, color);
      }
    } else {
      ctx.font = "800 " + Math.round(h * 0.34) + "px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(rank === 12 ? "A" : label, x + w / 2, y + h * 0.52);
      drawSuit(ctx, suit, x + w / 2, y + h * 0.78, h * 0.12, color);
    }
    ctx.restore();
  }

  function chipColor(v) {
    if (v >= 500) return ["#6b3fa0", "#d7c2f0"];
    if (v >= 100) return ["#1b1f24", "#d0d5dc"];
    if (v >= 25) return ["#1f8a4c", "#d9f5e4"];
    if (v >= 5) return ["#b4232c", "#ffd5d8"];
    return ["#d9dde3", "#334155"];
  }

  function drawChipStack(ctx, x, y, amount) {
    if (!amount) return;
    const denoms = [500, 100, 25, 5, 1];
    let left = amount;
    let col = 0;
    for (let d = 0; d < denoms.length; d++) {
      const n = Math.min(6, Math.floor(left / denoms[d]));
      left -= n * denoms[d];
      if (!n) continue;
      const colors = chipColor(denoms[d]);
      for (let i = 0; i < n; i++) {
        const cy = y - i * 3.2;
        ctx.beginPath();
        ctx.ellipse(x + col * 16, cy, 12, 5.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = colors[0];
        ctx.fill();
        ctx.strokeStyle = colors[1];
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x + col * 16, cy, 6.2, 2.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      col++;
    }
    ctx.fillStyle = "#f3e0a4";
    ctx.font = "700 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(amount), x + 10, y + 16);
  }

  function drawFelt(ctx, w, h) {
    ctx.fillStyle = "#1a100a";
    ctx.fillRect(0, 0, w, h);
    const rail = ctx.createLinearGradient(0, 0, 0, h);
    rail.addColorStop(0, "#6a4328");
    rail.addColorStop(0.5, "#3d2414");
    rail.addColorStop(1, "#2a180e");
    ctx.fillStyle = rail;
    roundRect(ctx, 10, 10, w - 20, h - 20, 48);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2 + 6, w * 0.42, h * 0.36, 0, 0, Math.PI * 2);
    const felt = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.42);
    felt.addColorStop(0, "#178554");
    felt.addColorStop(0.7, "#0e6a42");
    felt.addColorStop(1, "#08482c");
    ctx.fillStyle = felt;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#c9a24a";
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2 + 6, w * 0.4, h * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(255,255,255,0.035)";
    for (let i = 0; i < 80; i++) {
      const px = ((i * 97) % 1000) / 1000 * w;
      const py = ((i * 53) % 1000) / 1000 * h;
      ctx.fillRect(px, py, 1.2, 1.2);
    }
  }

  function posLabel(snap, seat) {
    if (seat === snap.button) return "BTN";
    if (seat === snap.sbSeat) return "SB";
    if (seat === snap.bbSeat) return "BB";
    return "";
  }

  function drawTable(canvas, view) {
    const snap = view.snap;
    const dpr = global.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || 1280;
    const cssH = canvas.clientHeight || 800;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = cssW;
    const h = cssH;
    drawFelt(ctx, w, h);

    const potX = w * 0.5;
    const potY = h * 0.4;
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    roundRect(ctx, potX - 70, potY - 18, 140, 36, 12);
    ctx.fill();
    ctx.fillStyle = "#f3e0a4";
    ctx.font = "700 14px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("底池 " + (snap.potTotal || 0), potX, potY + 5);
    drawChipStack(ctx, potX - 18, potY + 38, snap.potTotal);

    const cardW = Math.max(42, w * 0.046);
    const cardH = cardW * 1.42;
    const board = snap.board || [];
    const startX = w / 2 - (cardW * 5 + 8 * 4) / 2;
    for (let i = 0; i < 5; i++) {
      const x = startX + i * (cardW + 8);
      const y = h * 0.46;
      if (board[i] != null) drawCard(ctx, x, y, cardW, cardH, board[i], true, view.highlightBoard && view.highlightBoard.indexOf(board[i]) >= 0);
      else {
        ctx.save();
        ctx.globalAlpha = 0.18;
        roundRect(ctx, x, y, cardW, cardH, 7);
        ctx.strokeStyle = "#fff";
        ctx.stroke();
        ctx.restore();
      }
    }

    const streetZh = { preflop: "翻牌前", flop: "翻牌", turn: "转牌", river: "河牌", showdown: "摊牌", handOver: "本手结束" };
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = "600 12px Segoe UI, sans-serif";
    ctx.fillText((streetZh[snap.street] || snap.street) + "  ·  第 " + snap.handId + " 手", w / 2, h * 0.44);

    for (let seat = 0; seat < 6; seat++) {
      const p = snap.players[seat];
      const sp = SEAT_POS[seat];
      const x = sp.x * w;
      const y = sp.y * h;
      const acting = snap.actionSeat === seat && !snap.handComplete;
      const winner = snap.winnersSummary && snap.winnersSummary.seats && snap.winnersSummary.seats.indexOf(seat) >= 0;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x, y, 78, 46, 0, 0, Math.PI * 2);
      ctx.fillStyle = acting ? "rgba(92, 224, 160, 0.18)" : "rgba(4, 16, 12, 0.55)";
      ctx.fill();
      ctx.lineWidth = acting || winner ? 2.4 : 1.2;
      ctx.strokeStyle = winner ? "#e4c36a" : acting ? "#5ce0a0" : "rgba(255,255,255,0.16)";
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#eef6f0";
      ctx.font = "700 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.name, x, y - 18);
      if (p.aiPersona) {
        ctx.fillStyle = p.aiPersona.color;
        ctx.font = "700 10px Segoe UI, sans-serif";
        ctx.fillText(p.aiPersona.badge + " · " + p.aiPersona.style, x, y - 4);
      } else {
        ctx.fillStyle = "#8fb59a";
        ctx.font = "600 10px Segoe UI, sans-serif";
        ctx.fillText("英雄位", x, y - 4);
      }
      ctx.fillStyle = "#f3e0a4";
      ctx.font = "700 12px Consolas, monospace";
      ctx.fillText(String(p.chips), x, y + 12);
      const tag = acting && !p.isHuman ? "思考中" : p.folded ? "弃牌" : p.allIn ? "全下" : p.aiStatus || posLabel(snap, seat);
      ctx.fillStyle = "#b7d4c2";
      ctx.font = "600 10px Segoe UI, sans-serif";
      ctx.fillText(tag || "", x, y + 26);

      const showFace = p.isHuman || snap.street === "showdown" || view.revealAll;
      if (p.chips > 0) {
        const stackX = x + (seat === 0 || seat === 3 ? 64 : sp.x < 0.5 ? 6 : -52);
        const stackY = y + (seat === 0 ? -6 : seat === 3 ? 10 : 46);
        drawChipStack(ctx, stackX, stackY, p.chips);
      }
      if (p.hole && p.hole.length && !p.sittingOut) {
        let hx;
        let hy;
        if (seat === 0) {
          hx = x - cardW * 0.78;
          hy = y - cardH - 54;
        } else if (seat === 3) {
          hx = x - cardW * 0.78;
          hy = y + 48;
        } else if (sp.x < 0.5) {
          hx = x + 52;
          hy = y - cardH * 0.42;
        } else {
          hx = x - 52 - cardW * 1.55;
          hy = y - cardH * 0.42;
        }
        for (let i = 0; i < p.hole.length; i++) {
          const hi = view.bestFive && view.bestFive[seat] && view.bestFive[seat].indexOf(p.hole[i]) >= 0;
          drawCard(ctx, hx + i * (cardW * 0.72), hy, cardW * 0.92, cardH * 0.92, p.hole[i], showFace && !p.folded, hi);
        }
      }

      if (p.betThisStreet > 0) {
        const bx = w * 0.5 + (sp.x - 0.5) * w * 0.42;
        const by = h * 0.52 + (sp.y - 0.5) * h * 0.38;
        drawChipStack(ctx, bx, by, p.betThisStreet);
      }

      if (seat === snap.button) {
        ctx.beginPath();
        ctx.arc(x + 58, y - 28, 11, 0, Math.PI * 2);
        ctx.fillStyle = "#f4efe2";
        ctx.fill();
        ctx.strokeStyle = "#8a6a22";
        ctx.stroke();
        ctx.fillStyle = "#1b2430";
        ctx.font = "800 10px Segoe UI, sans-serif";
        ctx.fillText("D", x + 58, y - 24);
      }
    }

    if (view.heroEval) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      roundRect(ctx, 18, h - 42, 280, 26, 8);
      ctx.fill();
      ctx.fillStyle = "#f3e0a4";
      ctx.font = "600 12px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("当前牌力：" + view.heroEval, 28, h - 24);
    }
  }

  H.Render = {
    drawTable: drawTable,
    drawCard: drawCard,
    SEAT_POS: SEAT_POS,
  };
})(typeof window !== "undefined" ? window : globalThis);
