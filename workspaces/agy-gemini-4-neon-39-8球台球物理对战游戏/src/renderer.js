// ============================================================================
// Pro 8-Ball Pool — High-Craft HTML5 Canvas 2D Renderer
// ============================================================================

class PoolRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.tableCache = null;
    this.feltPattern = null;
    this.setupCanvasSize();
    this.buildStaticTableCache();
  }

  setupCanvasSize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(TABLE.CANVAS_W * this.dpr);
    this.canvas.height = Math.round(TABLE.CANVAS_H * this.dpr);
  }

  // Procedural subtle emerald wool felt weave texture (cached offscreen)
  createFeltTexture() {
    const size = 96;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    const img = octx.createImageData(size, size);
    const data = img.data;
    // Deterministic PRNG for consistent crisp micro-grain
    let seed = 133742;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const weave = ((x + y) % 2 === 0 ? 4 : -3) + (nextRand() - 0.5) * 14;
        data[idx] = Math.max(0, Math.min(255, 16 + weave * 0.45));
        data[idx + 1] = Math.max(0, Math.min(255, 118 + weave));
        data[idx + 2] = Math.max(0, Math.min(255, 76 + weave * 0.65));
        data[idx + 3] = 28; // subtle alpha blend over main emerald gradient
      }
    }
    octx.putImageData(img, 0, 0);
    return off;
  }

  // Pre-render the entire static table (walnut frame, brass corners, emerald felt,
  // cushions, diamond sights, and 6 deep pockets with recessed drop chutes)
  buildStaticTableCache() {
    const off = document.createElement('canvas');
    off.width = Math.round(TABLE.CANVAS_W * this.dpr);
    off.height = Math.round(TABLE.CANVAS_H * this.dpr);
    const ctx = off.getContext('2d');
    ctx.scale(this.dpr, this.dpr);

    const {
      CANVAS_W, CANVAS_H, RAIL_W, PLAY_LEFT, PLAY_RIGHT,
      PLAY_TOP, PLAY_BOTTOM, PLAY_W, PLAY_H, MID_X, MID_Y,
      CORNER_GAP, SIDE_GAP, POCKETS, DIAMONDS, HEAD_STRING_X,
      HEAD_SPOT, FOOT_SPOT,
    } = TABLE;

    // ------------------------------------------------------------------------
    // 1. Carved Walnut Outer Frame (胡桃木立体边框)
    // ------------------------------------------------------------------------
    const outerRadius = 30;
    this.roundRectPath(ctx, 2, 2, CANVAS_W - 4, CANVAS_H - 4, outerRadius);

    const woodGrad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    woodGrad.addColorStop(0.0, '#6a381d');
    woodGrad.addColorStop(0.22, '#4f2713');
    woodGrad.addColorStop(0.5, '#68361b');
    woodGrad.addColorStop(0.78, '#46210f');
    woodGrad.addColorStop(1.0, '#361709');
    ctx.fillStyle = woodGrad;
    ctx.fill();

    // Procedural walnut wood-grain streaks clipped to outer frame
    ctx.save();
    this.roundRectPath(ctx, 2, 2, CANVAS_W - 4, CANVAS_H - 4, outerRadius);
    ctx.clip();
    let wSeed = 918273;
    const wRand = () => {
      wSeed = (wSeed * 1664525 + 1013904223) >>> 0;
      return wSeed / 4294967296;
    };
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 110; i++) {
      const y = wRand() * CANVAS_H;
      const dark = i % 2 === 0;
      ctx.strokeStyle = dark ? 'rgba(22, 8, 2, 0.17)' : 'rgba(176, 108, 60, 0.08)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      const cp1y = y + (wRand() - 0.5) * 26;
      const cp2y = y + (wRand() - 0.5) * 26;
      ctx.bezierCurveTo(CANVAS_W * 0.33, cp1y, CANVAS_W * 0.66, cp2y, CANVAS_W, y + (wRand() - 0.5) * 14);
      ctx.stroke();
    }
    // 3D beveled wood rail highlight & shadow molding
    const bevelTop = ctx.createLinearGradient(0, 2, 0, RAIL_W);
    bevelTop.addColorStop(0, 'rgba(255, 214, 168, 0.24)');
    bevelTop.addColorStop(0.16, 'rgba(255, 200, 145, 0.08)');
    bevelTop.addColorStop(0.85, 'rgba(0, 0, 0, 0)');
    bevelTop.addColorStop(1, 'rgba(0, 0, 0, 0.32)');
    ctx.fillStyle = bevelTop;
    ctx.fillRect(0, 2, CANVAS_W, RAIL_W);

    const bevelBot = ctx.createLinearGradient(0, CANVAS_H - RAIL_W, 0, CANVAS_H - 2);
    bevelBot.addColorStop(0, 'rgba(0, 0, 0, 0.22)');
    bevelBot.addColorStop(0.75, 'rgba(0, 0, 0, 0.14)');
    bevelBot.addColorStop(1, 'rgba(10, 3, 0, 0.55)');
    ctx.fillStyle = bevelBot;
    ctx.fillRect(0, CANVAS_H - RAIL_W, CANVAS_W, RAIL_W);

    // Decorative recessed dark gold/ebony inlay line running along rail perimeter
    this.roundRectPath(ctx, 13, 13, CANVAS_W - 26, CANVAS_H - 26, 22);
    ctx.strokeStyle = 'rgba(218, 174, 98, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    this.roundRectPath(ctx, 15, 15, CANVAS_W - 30, CANVAS_H - 30, 20);
    ctx.strokeStyle = 'rgba(16, 6, 2, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Outer frame crisp rim
    this.roundRectPath(ctx, 2, 2, CANVAS_W - 4, CANVAS_H - 4, outerRadius);
    ctx.strokeStyle = '#250f06';
    ctx.lineWidth = 3;
    ctx.stroke();

    // ------------------------------------------------------------------------
    // 2. Sculpted Antique Brass Corner Guards (四角铜色护角) & Side Saddles
    // ------------------------------------------------------------------------
    this.drawBrassCornerGuards(ctx, CANVAS_W, CANVAS_H);
    this.drawBrassSideSaddles(ctx, MID_X, CANVAS_H);

    // ------------------------------------------------------------------------
    // 3. Recessed Inner Wood Apron & Emerald Playing Surface (祖母绿绒面)
    // ------------------------------------------------------------------------
    const apronPad = 20;
    const feltX = PLAY_LEFT - apronPad;
    const feltY = PLAY_TOP - apronPad;
    const feltW = PLAY_W + apronPad * 2;
    const feltH = PLAY_H + apronPad * 2;

    ctx.save();
    this.roundRectPath(ctx, feltX, feltY, feltW, feltH, 18);
    ctx.clip();

    // Base rich emerald felt gradient with soft overhead spotlight
    const spotGrad = ctx.createRadialGradient(
      MID_X, MID_Y - 12, 35,
      MID_X, MID_Y, PLAY_W * 0.62
    );
    spotGrad.addColorStop(0.0, '#18965d');
    spotGrad.addColorStop(0.32, '#127c4d');
    spotGrad.addColorStop(0.68, '#0c5c39');
    spotGrad.addColorStop(1.0, '#073c25');
    ctx.fillStyle = spotGrad;
    ctx.fillRect(feltX, feltY, feltW, feltH);

    // Subtle secondary elongated club overhead lamp pool
    ctx.save();
    ctx.translate(MID_X, MID_Y);
    ctx.scale(1.65, 0.92);
    const lampGlow = ctx.createRadialGradient(0, 0, 10, 0, 0, 310);
    lampGlow.addColorStop(0, 'rgba(182, 255, 210, 0.14)');
    lampGlow.addColorStop(0.55, 'rgba(110, 224, 165, 0.05)');
    lampGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 310, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Procedural baize wool micro-grain texture overlay
    const feltTex = this.createFeltTexture();
    const pattern = ctx.createPattern(feltTex, 'repeat');
    ctx.fillStyle = pattern;
    ctx.fillRect(feltX, feltY, feltW, feltH);

    // Table markings: Head string (baulk line), head spot, foot spot
    ctx.strokeStyle = 'rgba(225, 250, 235, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(HEAD_STRING_X, PLAY_TOP + 2);
    ctx.lineTo(HEAD_STRING_X, PLAY_BOTTOM - 2);
    ctx.stroke();

    // Head spot & Foot spot subtle tournament rings
    this.drawTableSpot(ctx, HEAD_SPOT.x, HEAD_SPOT.y, false);
    this.drawTableSpot(ctx, FOOT_SPOT.x, FOOT_SPOT.y, true);

    // ------------------------------------------------------------------------
    // 4. 6 Raised Emerald Rubber Cushions with Angled Pocket Jaws & Cast Shadows
    // ------------------------------------------------------------------------
    this.drawCushions(ctx, {
      PLAY_LEFT, PLAY_RIGHT, PLAY_TOP, PLAY_BOTTOM,
      MID_X, CORNER_GAP, SIDE_GAP, apronPad,
    });

    ctx.restore();

    // Inner walnut lip border framing the cushion apron
    this.roundRectPath(ctx, feltX, feltY, feltW, feltH, 18);
    ctx.strokeStyle = '#240f05';
    ctx.lineWidth = 3;
    ctx.stroke();

    // ------------------------------------------------------------------------
    // 5. Diamond Rail Sights (母贝黄铜星点)
    // ------------------------------------------------------------------------
    for (const d of DIAMONDS) {
      this.drawDiamondSight(ctx, d.x, d.y);
    }

    // ------------------------------------------------------------------------
    // 6. Six Deep Recessed Pockets with Realistic Ball-Drop Chutes (落球槽)
    // ------------------------------------------------------------------------
    for (const pocket of POCKETS) {
      this.drawPocket(ctx, pocket);
    }

    this.tableCache = off;
  }

  drawBrassCornerGuards(ctx, W, H) {
    const corners = [
      { cx: 0, cy: 0, sx: 1, sy: 1 },
      { cx: W, cy: 0, sx: -1, sy: 1 },
      { cx: 0, cy: H, sx: 1, sy: -1 },
      { cx: W, cy: H, sx: -1, sy: -1 },
    ];
    for (const c of corners) {
      ctx.save();
      ctx.translate(c.cx, c.cy);
      ctx.scale(c.sx, c.sy);

      // Ornate L-shaped brass corner casting wrapping outer corner
      ctx.beginPath();
      ctx.moveTo(30, 1);
      ctx.lineTo(106, 1);
      ctx.quadraticCurveTo(116, 1, 114, 11);
      ctx.lineTo(104, 34);
      ctx.quadraticCurveTo(99, 44, 88, 44);
      ctx.lineTo(66, 44);
      ctx.quadraticCurveTo(44, 44, 44, 66);
      ctx.lineTo(44, 88);
      ctx.quadraticCurveTo(44, 99, 34, 104);
      ctx.lineTo(11, 114);
      ctx.quadraticCurveTo(1, 116, 1, 106);
      ctx.lineTo(1, 30);
      ctx.quadraticCurveTo(1, 1, 30, 1);
      ctx.closePath();

      const brass = ctx.createLinearGradient(0, 0, 110, 110);
      brass.addColorStop(0.0, '#f4dc95');
      brass.addColorStop(0.22, '#cf9c3f');
      brass.addColorStop(0.45, '#f7e4a8');
      brass.addColorStop(0.7, '#9c6c1e');
      brass.addColorStop(1.0, '#6a440d');
      ctx.fillStyle = brass;
      ctx.fill();

      ctx.strokeStyle = 'rgba(42, 22, 4, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Inner specular highlight curve on brass casting
      ctx.beginPath();
      ctx.moveTo(31, 6);
      ctx.lineTo(100, 6);
      ctx.moveTo(6, 31);
      ctx.lineTo(6, 100);
      ctx.strokeStyle = 'rgba(255, 248, 214, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Engraved corner rivets
      const rivets = [
        { x: 92, y: 17 },
        { x: 17, y: 92 },
        { x: 22, y: 22 },
      ];
      for (const rv of rivets) {
        const rg = ctx.createRadialGradient(rv.x - 1.2, rv.y - 1.2, 0.5, rv.x, rv.y, 4.2);
        rg.addColorStop(0, '#fff2c4');
        rg.addColorStop(0.55, '#b88228');
        rg.addColorStop(1, '#4a2c07');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(rv.x, rv.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawBrassSideSaddles(ctx, midX, H) {
    const sides = [
      { y: 1, sy: 1 },
      { y: H - 1, sy: -1 },
    ];
    for (const s of sides) {
      ctx.save();
      ctx.translate(midX, s.y);
      ctx.scale(1, s.sy);

      ctx.beginPath();
      ctx.moveTo(-46, 0);
      ctx.lineTo(46, 0);
      ctx.quadraticCurveTo(50, 12, 42, 34);
      ctx.lineTo(31, 43);
      ctx.lineTo(-31, 43);
      ctx.lineTo(-42, 34);
      ctx.quadraticCurveTo(-50, 12, -46, 0);
      ctx.closePath();

      const brass = ctx.createLinearGradient(-46, 0, 46, 40);
      brass.addColorStop(0.0, '#8a5d17');
      brass.addColorStop(0.28, '#e3be68');
      brass.addColorStop(0.5, '#f6e1a3');
      brass.addColorStop(0.75, '#b7822a');
      brass.addColorStop(1.0, '#6c450d');
      ctx.fillStyle = brass;
      ctx.fill();
      ctx.strokeStyle = 'rgba(42, 22, 4, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Side saddle brass rivets
      for (const rx of [-36, 36]) {
        ctx.fillStyle = '#5d390b';
        ctx.beginPath();
        ctx.arc(rx, 13, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fae7ad';
        ctx.beginPath();
        ctx.arc(rx - 0.8, 12.2, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawCushions(ctx, g) {
    const {
      PLAY_LEFT, PLAY_RIGHT, PLAY_TOP, PLAY_BOTTOM,
      MID_X, CORNER_GAP, SIDE_GAP, apronPad,
    } = g;

    const cushionPolys = [
      // Top-Left cushion
      {
        pts: [
          [PLAY_LEFT + 12, PLAY_TOP - apronPad],
          [MID_X - 18, PLAY_TOP - apronPad],
          [MID_X - SIDE_GAP, PLAY_TOP],
          [PLAY_LEFT + CORNER_GAP, PLAY_TOP],
        ],
        shadow: [0, 7],
        grad: [0, PLAY_TOP - apronPad, 0, PLAY_TOP],
      },
      // Top-Right cushion
      {
        pts: [
          [MID_X + 18, PLAY_TOP - apronPad],
          [PLAY_RIGHT - 12, PLAY_TOP - apronPad],
          [PLAY_RIGHT - CORNER_GAP, PLAY_TOP],
          [MID_X + SIDE_GAP, PLAY_TOP],
        ],
        shadow: [0, 7],
        grad: [0, PLAY_TOP - apronPad, 0, PLAY_TOP],
      },
      // Bottom-Left cushion
      {
        pts: [
          [PLAY_LEFT + CORNER_GAP, PLAY_BOTTOM],
          [MID_X - SIDE_GAP, PLAY_BOTTOM],
          [MID_X - 18, PLAY_BOTTOM + apronPad],
          [PLAY_LEFT + 12, PLAY_BOTTOM + apronPad],
        ],
        shadow: [0, -6],
        grad: [0, PLAY_BOTTOM + apronPad, 0, PLAY_BOTTOM],
      },
      // Bottom-Right cushion
      {
        pts: [
          [MID_X + SIDE_GAP, PLAY_BOTTOM],
          [PLAY_RIGHT - CORNER_GAP, PLAY_BOTTOM],
          [PLAY_RIGHT - 12, PLAY_BOTTOM + apronPad],
          [MID_X + 18, PLAY_BOTTOM + apronPad],
        ],
        shadow: [0, -6],
        grad: [0, PLAY_BOTTOM + apronPad, 0, PLAY_BOTTOM],
      },
      // Left cushion
      {
        pts: [
          [PLAY_LEFT - apronPad, PLAY_TOP + 12],
          [PLAY_LEFT, PLAY_TOP + CORNER_GAP],
          [PLAY_LEFT, PLAY_BOTTOM - CORNER_GAP],
          [PLAY_LEFT - apronPad, PLAY_BOTTOM - 12],
        ],
        shadow: [7, 0],
        grad: [PLAY_LEFT - apronPad, 0, PLAY_LEFT, 0],
      },
      // Right cushion
      {
        pts: [
          [PLAY_RIGHT, PLAY_TOP + CORNER_GAP],
          [PLAY_RIGHT + apronPad, PLAY_TOP + 12],
          [PLAY_RIGHT + apronPad, PLAY_BOTTOM - 12],
          [PLAY_RIGHT, PLAY_BOTTOM - CORNER_GAP],
        ],
        shadow: [-7, 0],
        grad: [PLAY_RIGHT + apronPad, 0, PLAY_RIGHT, 0],
      },
    ];

    for (const c of cushionPolys) {
      // Soft cast shadow onto emerald felt
      ctx.save();
      ctx.shadowColor = 'rgba(0, 14, 7, 0.56)';
      ctx.shadowBlur = 11;
      ctx.shadowOffsetX = c.shadow[0];
      ctx.shadowOffsetY = c.shadow[1];

      ctx.beginPath();
      ctx.moveTo(c.pts[0][0], c.pts[0][1]);
      for (let i = 1; i < c.pts.length; i++) {
        ctx.lineTo(c.pts[i][0], c.pts[i][1]);
      }
      ctx.closePath();

      const cg = ctx.createLinearGradient(c.grad[0], c.grad[1], c.grad[2], c.grad[3]);
      cg.addColorStop(0, '#073b24');
      cg.addColorStop(0.75, '#0e663f');
      cg.addColorStop(1, '#198b57');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.restore();

      // Subtle bright cushion nose edge line
      ctx.beginPath();
      ctx.moveTo(c.pts[0][0], c.pts[0][1]);
      for (let i = 1; i < c.pts.length; i++) {
        ctx.lineTo(c.pts[i][0], c.pts[i][1]);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(4, 30, 18, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  drawPocket(ctx, pocket) {
    const { x, y, visualR, kind } = pocket;
    ctx.save();

    // Direction outward into the wooden rail (where the pocket hood & drop chute sit)
    const dirX = x < TABLE.MID_X - 40 ? -1 : x > TABLE.MID_X + 40 ? 1 : 0;
    const dirY = y < TABLE.MID_Y ? -1 : 1;
    const ang = Math.atan2(dirY, dirX);

    // 1. Subtle beveled emerald slate drop-lip shadow on the felt-facing entry throat
    const throatGrad = ctx.createRadialGradient(x, y, visualR * 0.72, x, y, visualR + 5);
    throatGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    throatGrad.addColorStop(0.65, 'rgba(3, 20, 12, 0.65)');
    throatGrad.addColorStop(1, 'rgba(3, 20, 12, 0)');
    ctx.fillStyle = throatGrad;
    ctx.beginPath();
    ctx.arc(x, y, visualR + 5, 0, Math.PI * 2);
    ctx.fill();

    // 2. Outer stitched leather & brass pocket hood arc (rail-facing 210° side only)
    const outerR = visualR + 7.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    const hoodSpan = kind === 'corner' ? Math.PI * 0.62 : Math.PI * 0.54;
    const collarGrad = ctx.createRadialGradient(-4, -4, visualR * 0.7, 0, 0, outerR);
    collarGrad.addColorStop(0, '#2a180d');
    collarGrad.addColorStop(0.55, '#4b2a14');
    collarGrad.addColorStop(0.84, '#d19e42');
    collarGrad.addColorStop(1, '#3b2109');
    ctx.fillStyle = collarGrad;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, -hoodSpan, hoodSpan);
    ctx.arc(0, 0, visualR - 1, hoodSpan, -hoodSpan, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 14, 4, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Dark stitched leather rim lining the outer hood
    ctx.strokeStyle = '#1b110b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, visualR + 1.4, -hoodSpan, hoodSpan);
    ctx.stroke();
    ctx.restore();

    // 3. Deep recessed pocket void with real drop-chute depth (真实进袋落球槽)
    const voidGrad = ctx.createRadialGradient(x, y, 2, x, y, visualR);
    voidGrad.addColorStop(0.0, '#020203');
    voidGrad.addColorStop(0.58, '#07080b');
    voidGrad.addColorStop(0.86, '#15120f');
    voidGrad.addColorStop(1.0, '#211811');
    ctx.fillStyle = voidGrad;
    ctx.beginPath();
    ctx.arc(x, y, visualR, 0, Math.PI * 2);
    ctx.fill();

    // 4. Recessed drop-chute curved trough ribs inside the pocket well
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, visualR - 0.8, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(x, y);
    ctx.rotate(ang);
    const chuteGrad = ctx.createLinearGradient(-visualR, 0, visualR, 0);
    chuteGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    chuteGrad.addColorStop(0.45, 'rgba(58, 36, 20, 0.38)');
    chuteGrad.addColorStop(1, 'rgba(98, 60, 30, 0.68)');
    ctx.fillStyle = chuteGrad;
    ctx.fillRect(-4, -visualR * 0.56, visualR + 4, visualR * 1.12);

    // Recessed drop-chute side guide tracks & dark drop hole
    ctx.strokeStyle = 'rgba(155, 106, 54, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, -visualR * 0.52);
    ctx.lineTo(visualR, -visualR * 0.44);
    ctx.moveTo(-2, visualR * 0.52);
    ctx.lineTo(visualR, visualR * 0.44);
    ctx.stroke();

    // Deep pitch-black drop chute throat aperture
    ctx.fillStyle = '#010102';
    ctx.beginPath();
    ctx.ellipse(visualR * 0.3, 0, visualR * 0.48, visualR * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle specular rim glint on pocket throat lip
    ctx.strokeStyle = kind === 'corner' ? 'rgba(235, 198, 122, 0.24)' : 'rgba(235, 198, 122, 0.2)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, visualR - 1.5, Math.PI * 0.68, Math.PI * 1.32);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  drawDiamondSight(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -5.2);
    ctx.lineTo(4.2, 0);
    ctx.lineTo(0, 5.2);
    ctx.lineTo(-4.2, 0);
    ctx.closePath();

    const dg = ctx.createLinearGradient(-4, -5, 4, 5);
    dg.addColorStop(0, '#fff5d6');
    dg.addColorStop(0.5, '#d6b267');
    dg.addColorStop(1, '#7c571c');
    ctx.fillStyle = dg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(26, 12, 3, 0.65)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }

  drawTableSpot(ctx, x, y, emphasized) {
    ctx.save();
    ctx.fillStyle = emphasized ? 'rgba(235, 252, 242, 0.42)' : 'rgba(225, 250, 235, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, emphasized ? 4.2 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (emphasized) {
      ctx.strokeStyle = 'rgba(6, 36, 22, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // --------------------------------------------------------------------------
  // Render a single tournament pool ball with soft ground shadow, realistic
  // solid/stripe band, crisp white number medallion, and 3D spherical lighting
  // --------------------------------------------------------------------------
  drawBall(ctx, ball, alphaOverride) {
    if (ball.state === 'pocketed') return;
    const r = ball.r * (ball.scale !== undefined ? ball.scale : 1);
    if (r <= 1.2) return;

    const x = ball.x;
    const y = ball.y;
    const isPocketing = ball.state === 'pocketing';
    const alpha = alphaOverride !== undefined ? alphaOverride : (isPocketing ? Math.max(0.15, 1 - ball.pocketProgress * 0.72) : 1);

    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;

    // 1. Soft directional ground micro-shadow (柔和地面微投影)
    if (!isPocketing) {
      const lampDx = (x - TABLE.MID_X) / TABLE.PLAY_W;
      const lampDy = (y - TABLE.MID_Y) / TABLE.PLAY_H;
      const shX = x + 3.2 + lampDx * 4.5;
      const shY = y + 4.0 + lampDy * 4.0;
      const shGrad = ctx.createRadialGradient(shX, shY, r * 0.18, shX, shY, r * 1.18);
      shGrad.addColorStop(0.0, 'rgba(2, 16, 9, 0.56)');
      shGrad.addColorStop(0.62, 'rgba(2, 16, 9, 0.28)');
      shGrad.addColorStop(1.0, 'rgba(2, 16, 9, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.arc(shX, shY, r * 1.18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clip to ball sphere
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();

    // 2. Base material fill
    if (ball.type === 'cue') {
      const cg = ctx.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.1, x, y, r * 1.05);
      cg.addColorStop(0.0, '#ffffff');
      cg.addColorStop(0.62, '#f5f1e6');
      cg.addColorStop(0.92, '#cdc5b4');
      cg.addColorStop(1.0, '#9e9584');
      ctx.fillStyle = cg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);

      // Subtle classic pro-cup crimson training dot that orbits with roll
      const dotX = x + ball.rollOffsetX * r * 1.25;
      const dotY = y + ball.rollOffsetY * r * 1.25;
      ctx.fillStyle = 'rgba(196, 36, 36, 0.65)';
      ctx.beginPath();
      ctx.arc(dotX, dotY, r * 0.125, 0, Math.PI * 2);
      ctx.fill();
    } else if (ball.type === 'stripe') {
      // Warm ivory base sphere
      const ivg = ctx.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.1, x, y, r * 1.05);
      ivg.addColorStop(0.0, '#fffefb');
      ivg.addColorStop(0.65, '#f2ede0');
      ivg.addColorStop(1.0, '#c6beab');
      ctx.fillStyle = ivg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);

      // Colored equatorial stripe band rotated naturally
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ball.stripeAngle || 0);
      const bandHalf = r * 0.54;
      const bandGrad = ctx.createLinearGradient(0, -bandHalf, 0, bandHalf);
      bandGrad.addColorStop(0.0, ball.dark);
      bandGrad.addColorStop(0.25, ball.color);
      bandGrad.addColorStop(0.75, ball.color);
      bandGrad.addColorStop(1.0, ball.dark);
      ctx.fillStyle = bandGrad;
      ctx.fillRect(-r * 1.15, -bandHalf, r * 2.3, bandHalf * 2);
      ctx.restore();
    } else {
      // Solid (1-7) or Black 8
      const sg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.32, r * 0.08, x, y, r * 1.08);
      if (ball.type === 'eight') {
        sg.addColorStop(0.0, '#444652');
        sg.addColorStop(0.35, '#1c1d24');
        sg.addColorStop(0.85, '#09090d');
        sg.addColorStop(1.0, '#020203');
      } else {
        sg.addColorStop(0.0, this.lightenHex(ball.color, 34));
        sg.addColorStop(0.45, ball.color);
        sg.addColorStop(0.88, ball.dark);
        sg.addColorStop(1.0, '#090909');
      }
      ctx.fillStyle = sg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // 3. Crisp white number medallion (清晰白底编号圆) for balls 1-15
    if (ball.id > 0) {
      const ox = (ball.rollOffsetX || 0) * r * 0.22;
      const oy = (ball.rollOffsetY || 0) * r * 0.22;
      const mx = x + ox;
      const my = y + oy;
      const medR = r * 0.44;

      ctx.fillStyle = '#fbfaf5';
      ctx.beginPath();
      ctx.arc(mx, my, medR, 0, Math.PI * 2);
      ctx.fill();

      // Thin crisp edge around white circle for contrast on stripes
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Bold legible tournament number
      ctx.fillStyle = '#111216';
      const fontSize = ball.id >= 10 ? r * 0.56 : r * 0.62;
      ctx.font = `800 ${fontSize.toFixed(1)}px "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ball.label, mx, my + 0.5);

      // Classic tournament underline on 6 and 9
      if (ball.id === 6 || ball.id === 9) {
        ctx.strokeStyle = '#111216';
        ctx.lineWidth = Math.max(1, r * 0.085);
        ctx.beginPath();
        ctx.moveTo(mx - medR * 0.36, my + medR * 0.62);
        ctx.lineTo(mx + medR * 0.36, my + medR * 0.62);
        ctx.stroke();
      }
    }

    // 4. Spherical 3D ambient-occlusion shading & green felt rim bounce light
    const rimShade = ctx.createRadialGradient(
      x - r * 0.26, y - r * 0.28, r * 0.38,
      x, y, r * 1.02
    );
    rimShade.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    rimShade.addColorStop(0.66, 'rgba(0, 0, 0, 0.05)');
    rimShade.addColorStop(0.88, 'rgba(0, 0, 0, 0.28)');
    rimShade.addColorStop(1.0, 'rgba(0, 0, 0, 0.52)');
    ctx.fillStyle = rimShade;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    // Subtle emerald cloth bounce light on bottom-right edge
    if (!isPocketing) {
      ctx.strokeStyle = 'rgba(40, 178, 112, 0.18)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r - 0.8, 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    // 5. Crisp glassy specular highlight (逼真高光球面阴影)
    ctx.save();
    ctx.translate(x - r * 0.32, y - r * 0.35);
    ctx.rotate(-Math.PI / 5);
    const specGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.42);
    specGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.88)');
    specGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.34)');
    specGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.36, r * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Secondary crisp pinpoint catchlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(x - r * 0.37, y - r * 0.39, r * 0.095, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dark outline so even dark balls separate crisply from felt/other balls
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(x, y, r - 0.45, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  lightenHex(hex, amount) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = Math.min(255, ((num >> 16) & 255) + amount);
    const g = Math.min(255, ((num >> 8) & 255) + amount);
    const b = Math.min(255, (num & 255) + amount);
    return `rgb(${r}, ${g}, ${b})`;
  }

  // --------------------------------------------------------------------------
  // Stage 3 Hook: Aiming Prediction Overlay (ghost ball + target & tangent lines)
  // --------------------------------------------------------------------------
  drawAimPrediction(ctx, cueBall, prediction, aimState) {
    if (!prediction || !cueBall || cueBall.state !== 'active') return;
    const R = TABLE.BALL_RADIUS;
    const gx = prediction.ghostX;
    const gy = prediction.ghostY;

    ctx.save();

    // 1. Primary cue travel guideline (crisp dashed ivory-gold line)
    ctx.strokeStyle = 'rgba(255, 252, 235, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(cueBall.x, cueBall.y);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Ghost cue ball contact circle (半透明幽灵白球接触圆)
    const ghostFill = prediction.hitType === 'ball'
      ? (prediction.isLegalTarget === false ? 'rgba(255, 92, 92, 0.22)' : 'rgba(255, 252, 240, 0.22)')
      : 'rgba(255, 252, 240, 0.16)';
    const ghostStroke = prediction.hitType === 'ball'
      ? (prediction.isLegalTarget === false ? 'rgba(255, 108, 108, 0.92)' : 'rgba(255, 252, 240, 0.90)')
      : 'rgba(255, 252, 240, 0.78)';

    ctx.fillStyle = ghostFill;
    ctx.strokeStyle = ghostStroke;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(gx, gy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny center crosshair inside ghost ball
    ctx.fillStyle = ghostStroke;
    ctx.beginPath();
    ctx.arc(gx, gy, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // 3. Post-collision prediction vectors
    if (prediction.hitType === 'ball') {
      // Target ball forced travel direction line (目标球受力前进方向线)
      const targetColor = prediction.isLegalTarget === false
        ? 'rgba(255, 96, 96, 0.92)'
        : 'rgba(255, 218, 96, 0.94)';
      ctx.strokeStyle = targetColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(prediction.targetX, prediction.targetY);
      ctx.lineTo(prediction.targetEndX, prediction.targetEndY);
      ctx.stroke();

      // Small arrow tip on target line
      const tAng = Math.atan2(prediction.targetDirY, prediction.targetDirX);
      const ax = prediction.targetEndX;
      const ay = prediction.targetEndY;
      ctx.fillStyle = targetColor;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.cos(tAng - 0.42) * 9, ay - Math.sin(tAng - 0.42) * 9);
      ctx.lineTo(ax - Math.cos(tAng + 0.42) * 9, ay - Math.sin(tAng + 0.42) * 9);
      ctx.closePath();
      ctx.fill();

      // Cue ball post-collision tangent separation line (白球碰撞切线分离预测线)
      if (prediction.tangentLength > 8) {
        const tx = gx + prediction.cueTangentX * prediction.tangentLength;
        const ty = gy + prediction.cueTangentY * prediction.tangentLength;
        ctx.strokeStyle = 'rgba(130, 224, 255, 0.86)';
        ctx.lineWidth = 1.9;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(130, 224, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(tx, ty, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (prediction.hitType === 'cushion' && prediction.reflectEndX !== undefined) {
      // Cushion rebound reflection preview line
      ctx.strokeStyle = 'rgba(155, 232, 255, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(prediction.reflectEndX, prediction.reflectEndY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // Stage 3 Hook: Hand-Crafted Wooden Cue Stick & Pullback Power Indicator
  // --------------------------------------------------------------------------
  drawCueStick(ctx, cueBall, aimState) {
    if (!aimState || !aimState.showCue || !cueBall || cueBall.state !== 'active') return;

    const angle = aimState.angle; // direction ball will travel
    const power = aimState.power || 0; // 0..1
    const strikeAnim = aimState.strikeAnim || 0; // >0 during strike follow-through
    const maxPull = 128;
    const baseGap = TABLE.BALL_RADIUS + 10;
    const pullback = strikeAnim > 0
      ? Math.max(-6, (1 - strikeAnim) * maxPull * (aimState.lastStrikePower || 0.4))
      : power * maxPull;

    const cueLen = 365;
    const tipDist = baseGap + pullback;

    ctx.save();
    ctx.translate(cueBall.x, cueBall.y);
    ctx.rotate(angle + Math.PI); // Cue extends behind the cue ball

    // Drop shadow beneath cue stick
    ctx.save();
    ctx.translate(4, 7);
    ctx.strokeStyle = 'rgba(0, 12, 6, 0.42)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(tipDist + 4, 0);
    ctx.lineTo(tipDist + cueLen, 0);
    ctx.stroke();
    ctx.restore();

    // Helper for tapered cue segment
    const drawTaper = (x0, x1, r0, r1, fill) => {
      ctx.beginPath();
      ctx.moveTo(x0, -r0);
      ctx.lineTo(x1, -r1);
      ctx.lineTo(x1, r1);
      ctx.lineTo(x0, r0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    const t0 = tipDist;
    // 1. Blue-chalked leather tip (皮头)
    drawTaper(t0, t0 + 6, 3.1, 3.3, '#2d68a8');
    // 2. Ivory ferrule (先角)
    drawTaper(t0 + 6, t0 + 17, 3.3, 3.6, '#f4efe2');
    // 3. Maple shaft (枫木前节)
    const shaftGrad = ctx.createLinearGradient(0, -5, 0, 5);
    shaftGrad.addColorStop(0, '#f4dfb7');
    shaftGrad.addColorStop(0.45, '#e2be84');
    shaftGrad.addColorStop(1, '#a97e46');
    drawTaper(t0 + 17, t0 + 195, 3.6, 5.2, shaftGrad);
    // 4. Brass joint collar
    const jointGrad = ctx.createLinearGradient(0, -5.5, 0, 5.5);
    jointGrad.addColorStop(0, '#fae59f');
    jointGrad.addColorStop(0.5, '#c48f31');
    jointGrad.addColorStop(1, '#6f4a0e');
    drawTaper(t0 + 195, t0 + 206, 5.2, 5.4, jointGrad);
    // 5. Ebony & mahogany forearm with inlaid points
    const foreGrad = ctx.createLinearGradient(0, -6.5, 0, 6.5);
    foreGrad.addColorStop(0, '#6a2d17');
    foreGrad.addColorStop(0.45, '#3b1509');
    foreGrad.addColorStop(1, '#1b0803');
    drawTaper(t0 + 206, t0 + 258, 5.4, 6.1, foreGrad);
    // 6. Irish linen textured wrap grip (缠线握把)
    const gripGrad = ctx.createLinearGradient(0, -7, 0, 7);
    gripGrad.addColorStop(0, '#3e3a37');
    gripGrad.addColorStop(0.5, '#1e1c1b');
    gripGrad.addColorStop(1, '#0d0c0c');
    drawTaper(t0 + 258, t0 + 342, 6.1, 7.0, gripGrad);
    // Fine wrap ribs
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = t0 + 264; gx < t0 + 340; gx += 4.5) {
      ctx.beginPath();
      ctx.moveTo(gx, -6.2);
      ctx.lineTo(gx, 6.2);
      ctx.stroke();
    }
    // 7. Brass butt cap & rubber bumper
    drawTaper(t0 + 342, t0 + 357, 7.0, 7.2, jointGrad);
    drawTaper(t0 + 357, t0 + 365, 7.2, 6.6, '#141416');

    // Glossy specular ridge along cue length
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(t0 + 10, -2.0);
    ctx.lineTo(t0 + 354, -3.5);
    ctx.stroke();

    ctx.restore();

    // On-canvas subtle pullback power ring & progress gauge when actively dragging
    if (aimState.isDragging && power > 0.01) {
      ctx.save();
      const gaugeR = TABLE.BALL_RADIUS + 14;
      const pctColor = power < 0.45 ? '#4ade80' : power < 0.78 ? '#facc15' : '#f87171';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cueBall.x, cueBall.y, gaugeR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = pctColor;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        cueBall.x,
        cueBall.y,
        gaugeR,
        angle + Math.PI - power * Math.PI,
        angle + Math.PI + power * Math.PI
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  // --------------------------------------------------------------------------
  // Stage 4 Hook: Ball-in-Hand Placement Cursor & Highlight Overlay
  // --------------------------------------------------------------------------
  drawBallInHandOverlay(ctx, bihState) {
    if (!bihState || !bihState.active) return;
    const { x, y, valid } = bihState;
    const R = TABLE.BALL_RADIUS;

    ctx.save();
    // Subtle translucent highlight over the entire playable table felt
    ctx.strokeStyle = 'rgba(250, 224, 130, 0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(
      TABLE.PLAY_LEFT + R,
      TABLE.PLAY_TOP + R,
      TABLE.PLAY_W - R * 2,
      TABLE.PLAY_H - R * 2
    );
    ctx.setLineDash([]);

    // Pulsing placement target halo around cursor ball
    const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.12;
    ctx.strokeStyle = valid ? 'rgba(74, 222, 128, 0.92)' : 'rgba(248, 113, 113, 0.92)';
    ctx.fillStyle = valid ? 'rgba(74, 222, 128, 0.16)' : 'rgba(248, 113, 113, 0.22)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, (R + 7) * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Preview ghost cue ball
    const previewBall = {
      id: 0, type: 'cue', x, y, r: R, state: 'active',
      scale: 1, rollOffsetX: 0, rollOffsetY: 0,
    };
    this.drawBall(ctx, previewBall, valid ? 0.85 : 0.45);
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // Main Render Entry Point
  // --------------------------------------------------------------------------
  render(balls, extras) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Static cached vintage table
    ctx.drawImage(this.tableCache, 0, 0, TABLE.CANVAS_W, TABLE.CANVAS_H);

    // 2. Optional Ball-in-Hand placement overlay (Stage 4)
    if (extras && extras.ballInHand) {
      this.drawBallInHandOverlay(ctx, extras.ballInHand);
    }

    // 3. Optional Aiming Prediction lines & ghost ball (Stage 3)
    const cueBall = balls[0];
    if (extras && extras.prediction && extras.assistEnabled !== false) {
      this.drawAimPrediction(ctx, cueBall, extras.prediction, extras.aimState);
    }

    // 4. Pocketing balls first (clipped softly inside their pockets)
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state === 'pocketing') {
        const pocket = TABLE.POCKETS[b.pocketId];
        ctx.save();
        if (pocket) {
          ctx.beginPath();
          ctx.arc(pocket.x, pocket.y, pocket.visualR + 1, 0, Math.PI * 2);
          ctx.clip();
        }
        this.drawBall(ctx, b);
        ctx.restore();
      }
    }

    // 5. Active balls on felt
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.state === 'active') {
        this.drawBall(ctx, b);
      }
    }

    // 6. Optional Cue Stick (Stage 3)
    if (extras && extras.aimState) {
      this.drawCueStick(ctx, cueBall, extras.aimState);
    }

    ctx.restore();
  }
}
