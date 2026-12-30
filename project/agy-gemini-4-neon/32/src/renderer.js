// ============================================================================
// Module 2: Static Environment Pre-Renderer & Dynamic Scene Renderer
// Pure Canvas 2D API, zero external dependencies, 960x960 Smart-City Diorama
// ============================================================================
(function (global) {
  'use strict';

  let Geo = global.TrafficGeo;

  // Cached offscreen static background layer (960x960)
  let _staticCanvas = null;

  // Deterministic pseudo-random generator (Mulberry32) for crisp consistent textures
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Compatible rounded rectangle path helper
  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // ==========================================================================
  // STATIC LAYER HELPERS
  // ==========================================================================

  // Trace one of the 4 corner blocks ('NW' | 'NE' | 'SW' | 'SE')
  // inset = 0 -> outer road curb (radius = CURB_R = 34)
  // inset = SIDEWALK_W -> inner park lawn edge (radius = CURB_R - SIDEWALK_W = 10)
  function traceCornerBlock(ctx, corner, inset) {
    const W = Geo.WORLD_SIZE;
    const CX = Geo.CX;
    const CY = Geo.CY;
    const RH = Geo.ROAD_HALF;
    const R = Geo.CURB_R;
    const r = Math.max(2, R - inset);

    // Exact fillet arc centers
    const cxNW = CX - RH - R; // 355
    const cyNW = CY - RH - R; // 355
    const cxNE = CX + RH + R; // 605
    const cyNE = CY - RH - R; // 355
    const cxSW = CX - RH - R; // 355
    const cySW = CY + RH + R; // 605
    const cxSE = CX + RH + R; // 605
    const cySE = CY + RH + R; // 605

    ctx.beginPath();
    if (corner === 'NW') {
      ctx.moveTo(0, 0);
      ctx.lineTo(cxNW + r, 0);
      ctx.lineTo(cxNW + r, cyNW);
      ctx.arc(cxNW, cyNW, r, 0, Math.PI * 0.5, false);
      ctx.lineTo(0, cyNW + r);
      ctx.closePath();
    } else if (corner === 'NE') {
      ctx.moveTo(W, 0);
      ctx.lineTo(W, cyNE + r);
      ctx.lineTo(cxNE, cyNE + r);
      ctx.arc(cxNE, cyNE, r, Math.PI * 0.5, Math.PI, false);
      ctx.lineTo(cxNE - r, 0);
      ctx.closePath();
    } else if (corner === 'SE') {
      ctx.moveTo(W, W);
      ctx.lineTo(cxSE - r, W);
      ctx.lineTo(cxSE - r, cySE);
      ctx.arc(cxSE, cySE, r, Math.PI, Math.PI * 1.5, false);
      ctx.lineTo(W, cySE - r);
      ctx.closePath();
    } else if (corner === 'SW') {
      ctx.moveTo(0, W);
      ctx.lineTo(0, cySW - r);
      ctx.lineTo(cxSW, cySW - r);
      ctx.arc(cxSW, cySW, r, -Math.PI * 0.5, 0, false);
      ctx.lineTo(cxSW + r, W);
      ctx.closePath();
    }
  }

  // Create subtle seamless asphalt aggregate grain pattern
  function createAsphaltPattern(ctx) {
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext('2d');
    const rng = createRng(20260401);

    tctx.fillStyle = '#2c323b';
    tctx.fillRect(0, 0, 128, 128);

    // Subtle aggregate speckles (light mineral & dark bitumen grain)
    for (let i = 0; i < 650; i++) {
      const x = rng() * 128;
      const y = rng() * 128;
      const sz = rng() < 0.75 ? 1 : 1.5;
      if (rng() < 0.52) {
        tctx.fillStyle = 'rgba(226, 232, 240, ' + (0.02 + rng() * 0.045).toFixed(3) + ')';
      } else {
        tctx.fillStyle = 'rgba(15, 23, 42, ' + (0.05 + rng() * 0.08).toFixed(3) + ')';
      }
      tctx.fillRect(x, y, sz, sz);
    }

    return ctx.createPattern(tile, 'repeat');
  }

  // Draw base asphalt surface, subtle lane tire wear & storm drains
  function drawAsphaltBase(ctx) {
    const W = Geo.WORLD_SIZE;
    const CX = Geo.CX;
    const CY = Geo.CY;
    const RH = Geo.ROAD_HALF;
    const IN_OFF = Geo.INNER_OFF;
    const OUT_OFF = Geo.OUTER_OFF;

    const pattern = createAsphaltPattern(ctx);
    ctx.fillStyle = pattern || '#2c323b';
    ctx.fillRect(0, 0, W, W);

    // Very subtle radial highlight over the intersection center
    const centerGlow = ctx.createRadialGradient(CX, CY, 16, CX, CY, 240);
    centerGlow.addColorStop(0, 'rgba(71, 85, 105, 0.14)');
    centerGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, W, W);

    // Subtle tire-wear bands along the 4 lanes of each arm
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.13)';
    const offsets = [-OUT_OFF, -IN_OFF, IN_OFF, OUT_OFF];
    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      // Horizontal arm tire tracks
      ctx.fillRect(0, CY + off - 9, CX - Geo.CROSSWALK_OUT, 5);
      ctx.fillRect(0, CY + off + 4, CX - Geo.CROSSWALK_OUT, 5);
      ctx.fillRect(CX + Geo.CROSSWALK_OUT, CY + off - 9, W - (CX + Geo.CROSSWALK_OUT), 5);
      ctx.fillRect(CX + Geo.CROSSWALK_OUT, CY + off + 4, W - (CX + Geo.CROSSWALK_OUT), 5);
      // Vertical arm tire tracks
      ctx.fillRect(CX + off - 9, 0, 5, CY - Geo.CROSSWALK_OUT);
      ctx.fillRect(CX + off + 4, 0, 5, CY - Geo.CROSSWALK_OUT);
      ctx.fillRect(CX + off - 9, CY + Geo.CROSSWALK_OUT, 5, W - (CY + Geo.CROSSWALK_OUT));
      ctx.fillRect(CX + off + 4, CY + Geo.CROSSWALK_OUT, 5, W - (CY + Geo.CROSSWALK_OUT));
    }

    // Subtle curb gutter shading right along road outer edges
    ctx.fillStyle = 'rgba(15, 23, 42, 0.20)';
    ctx.fillRect(0, CY - RH, W, 4);
    ctx.fillRect(0, CY + RH - 4, W, 4);
    ctx.fillRect(CX - RH, 0, 4, W);
    ctx.fillRect(CX + RH - 4, 0, 4, W);

    // Storm drain grates near curb gutters outside crosswalks
    const drains = [
      { x: CX - 196, y: CY - RH + 3, horiz: true },
      { x: CX - 196, y: CY + RH - 9, horiz: true },
      { x: CX + 178, y: CY - RH + 3, horiz: true },
      { x: CX + 178, y: CY + RH - 9, horiz: true },
      { x: CX - RH + 3, y: CY - 196, horiz: false },
      { x: CX + RH - 9, y: CY - 196, horiz: false },
      { x: CX - RH + 3, y: CY + 178, horiz: false },
      { x: CX + RH - 9, y: CY + 178, horiz: false }
    ];
    for (let i = 0; i < drains.length; i++) {
      const d = drains[i];
      const dw = d.horiz ? 18 : 6;
      const dh = d.horiz ? 6 : 18;
      ctx.fillStyle = '#1e242c';
      ctx.fillRect(d.x, d.y, dw, dh);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(d.x, d.y, dw, dh);
      ctx.fillStyle = '#0f172a';
      if (d.horiz) {
        for (let gx = d.x + 3; gx < d.x + dw - 2; gx += 3) {
          ctx.fillRect(gx, d.y + 1, 1.4, dh - 2);
        }
      } else {
        for (let gy = d.y + 3; gy < d.y + dh - 2; gy += 3) {
          ctx.fillRect(d.x + 1, gy, dw - 2, 1.4);
        }
      }
    }
    ctx.restore();
  }

  // Painted thermoplastic directional road arrow: Left-turn (local +x = forward, -y = left)
  function drawRoadLeftArrow(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.78)';
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    // Curved stem from back (-15, 2) turning smoothly toward -y (left)
    ctx.beginPath();
    ctx.moveTo(-15, 2.5);
    ctx.lineTo(-1, 2.5);
    ctx.quadraticCurveTo(3.5, 2.5, 3.5, -3);
    ctx.lineTo(3.5, -7);
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // Crisp left-pointing arrowhead
    ctx.beginPath();
    ctx.moveTo(3.5, -14.5);
    ctx.lineTo(-2.8, -5.5);
    ctx.lineTo(9.8, -5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Painted thermoplastic directional road arrow: Straight + Right combined (local +x = forward, +y = right)
  function drawRoadStraightRightArrow(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.78)';
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    // Straight stem
    ctx.beginPath();
    ctx.moveTo(-16, -2.5);
    ctx.lineTo(9, -2.5);
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // Straight arrowhead
    ctx.beginPath();
    ctx.moveTo(17.5, -2.5);
    ctx.lineTo(7.5, -8.2);
    ctx.lineTo(7.5, 3.2);
    ctx.closePath();
    ctx.fill();

    // Right-turn branch curving to +y
    ctx.beginPath();
    ctx.moveTo(-6, -2.5);
    ctx.quadraticCurveTo(1.5, -2.5, 1.5, 3.5);
    ctx.lineTo(1.5, 7);
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // Right arrowhead
    ctx.beginPath();
    ctx.moveTo(1.5, 14.5);
    ctx.lineTo(-4.2, 5.8);
    ctx.lineTo(7.2, 5.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Draw all asphalt road markings (center box, left-turn guide arcs, crosswalks, dividers, stop lines, arrows)
  function drawRoadMarkings(ctx) {
    const W = Geo.WORLD_SIZE;
    const CX = Geo.CX;
    const CY = Geo.CY;
    const RH = Geo.ROAD_HALF;
    const CW_IN = Geo.CROSSWALK_IN;
    const CW_OUT = Geo.CROSSWALK_OUT;
    const STOP_D = Geo.STOP_LINE_DIST;
    const MED_HALF = Geo.MEDIAN_W * 0.5;
    const LANE_W = Geo.LANE_W;
    const SOLID_LEN = 108; // Approach solid lane divider length behind stop line

    ctx.save();

    // 1. Subtle center intersection diamond & conflict-box corner ticks
    ctx.save();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.085)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(CX - RH + 6, CY - RH + 6, (RH - 6) * 2, (RH - 6) * 2);
    ctx.setLineDash([]);

    // Center diamond marker
    ctx.beginPath();
    ctx.moveTo(CX, CY - 14);
    ctx.lineTo(CX + 14, CY);
    ctx.lineTo(CX, CY + 14);
    ctx.lineTo(CX - 14, CY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(241, 245, 249, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Small center cross dot
    ctx.beginPath();
    ctx.arc(CX, CY, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.16)';
    ctx.fill();
    ctx.restore();

    // 2. Subtle dashed left-turn guide arcs matching TrafficGeo.PATHS[W/E/N/S_left].bezier
    ctx.save();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 8]);
    const leftKeys = ['W_left', 'E_left', 'N_left', 'S_left'];
    for (let i = 0; i < leftKeys.length; i++) {
      const path = Geo.PATHS[leftKeys[i]];
      if (!path || !path.bezier) continue;
      const b = path.bezier;
      const steps = 28;
      ctx.beginPath();
      // Sample t in [0.11, 0.89] so guide arcs sit strictly inside the intersection clear of crosswalks
      for (let k = 0; k <= steps; k++) {
        const t = 0.11 + (0.78 * k) / steps;
        const pt = Geo.quadBezier(b.p0, b.p1, b.p2, t);
        if (k === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 3. Crisp White Zebra Crosswalks on all 4 arms
    ctx.save();
    ctx.fillStyle = 'rgba(241, 245, 249, 0.90)';
    const stripeLen = CW_OUT - CW_IN; // 30px
    const stripeW = 9;
    const stripeCount = 9;
    const totalSpan = (RH - 9) * 2; // 164px
    const pitch = (totalSpan - stripeW) / (stripeCount - 1);

    for (let i = 0; i < stripeCount; i++) {
      const offset = -(RH - 9) + i * pitch;
      // West crosswalk
      roundRectPath(ctx, CX - CW_OUT, CY + offset, stripeLen, stripeW, 1.5);
      ctx.fill();
      // East crosswalk
      roundRectPath(ctx, CX + CW_IN, CY + offset, stripeLen, stripeW, 1.5);
      ctx.fill();
      // North crosswalk
      roundRectPath(ctx, CX + offset, CY - CW_OUT, stripeW, stripeLen, 1.5);
      ctx.fill();
      // South crosswalk
      roundRectPath(ctx, CX + offset, CY + CW_IN, stripeW, stripeLen, 1.5);
      ctx.fill();
    }
    ctx.restore();

    // 4. Subtle white road-edge lines along curbs (outside crosswalks)
    ctx.save();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.32)';
    ctx.lineWidth = 1.5;
    const edgeIn = RH - 3.5;
    const edgeStart = CW_OUT + 6;
    // Horizontal arms
    ctx.beginPath();
    ctx.moveTo(0, CY - edgeIn); ctx.lineTo(CX - edgeStart, CY - edgeIn);
    ctx.moveTo(0, CY + edgeIn); ctx.lineTo(CX - edgeStart, CY + edgeIn);
    ctx.moveTo(CX + edgeStart, CY - edgeIn); ctx.lineTo(W, CY - edgeIn);
    ctx.moveTo(CX + edgeStart, CY + edgeIn); ctx.lineTo(W, CY + edgeIn);
    // Vertical arms
    ctx.moveTo(CX - edgeIn, 0); ctx.lineTo(CX - edgeIn, CY - edgeStart);
    ctx.moveTo(CX + edgeIn, 0); ctx.lineTo(CX + edgeIn, CY - edgeStart);
    ctx.moveTo(CX - edgeIn, CY + edgeStart); ctx.lineTo(CX - edgeIn, W);
    ctx.moveTo(CX + edgeIn, CY + edgeStart); ctx.lineTo(CX + edgeIn, W);
    ctx.stroke();
    ctx.restore();

    // 5. Warm Double Yellow Center Dividers (#f59e0b)
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.lineCap = 'butt';
    const yOff = 2; // Two 2px lines centered at ±2px => 6px total = MEDIAN_W
    const medEnd = STOP_D;

    ctx.beginPath();
    // West arm
    ctx.moveTo(0, CY - yOff); ctx.lineTo(CX - medEnd, CY - yOff);
    ctx.moveTo(0, CY + yOff); ctx.lineTo(CX - medEnd, CY + yOff);
    // East arm
    ctx.moveTo(CX + medEnd, CY - yOff); ctx.lineTo(W, CY - yOff);
    ctx.moveTo(CX + medEnd, CY + yOff); ctx.lineTo(W, CY + yOff);
    // North arm
    ctx.moveTo(CX - yOff, 0); ctx.lineTo(CX - yOff, CY - medEnd);
    ctx.moveTo(CX + yOff, 0); ctx.lineTo(CX + yOff, CY - medEnd);
    // South arm
    ctx.moveTo(CX - yOff, CY + medEnd); ctx.lineTo(CX - yOff, W);
    ctx.moveTo(CX + yOff, CY + medEnd); ctx.lineTo(CX + yOff, W);
    ctx.stroke();
    ctx.restore();

    // 6. Solid Approach Lane Dividers (near stop lines) & Dashed Lane Dividers
    const divOff = MED_HALF + LANE_W; // 47px from road center
    const solidStart = STOP_D;
    const solidEnd = STOP_D + SOLID_LEN; // 272px from center

    // Solid white approach lane dividers (incoming sides only)
    ctx.save();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    // West incoming (y = CY + 47)
    ctx.moveTo(CX - solidEnd, CY + divOff); ctx.lineTo(CX - solidStart, CY + divOff);
    // East incoming (y = CY - 47)
    ctx.moveTo(CX + solidStart, CY - divOff); ctx.lineTo(CX + solidEnd, CY - divOff);
    // North incoming (x = CX - 47)
    ctx.moveTo(CX - divOff, CY - solidEnd); ctx.lineTo(CX - divOff, CY - solidStart);
    // South incoming (x = CX + 47)
    ctx.moveTo(CX + divOff, CY + solidStart); ctx.lineTo(CX + divOff, CY + solidEnd);
    ctx.stroke();
    ctx.restore();

    // Dashed white lane dividers (upstream incoming + full outgoing)
    ctx.save();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.70)';
    ctx.lineWidth = 2;
    ctx.setLineDash([16, 16]);
    ctx.beginPath();
    // West incoming upstream & West outgoing full
    ctx.moveTo(CX - solidEnd - 8, CY + divOff); ctx.lineTo(0, CY + divOff);
    ctx.moveTo(CX - STOP_D, CY - divOff); ctx.lineTo(0, CY - divOff);
    // East incoming upstream & East outgoing full
    ctx.moveTo(CX + solidEnd + 8, CY - divOff); ctx.lineTo(W, CY - divOff);
    ctx.moveTo(CX + STOP_D, CY + divOff); ctx.lineTo(W, CY + divOff);
    // North incoming upstream & North outgoing full
    ctx.moveTo(CX - divOff, CY - solidEnd - 8); ctx.lineTo(CX - divOff, 0);
    ctx.moveTo(CX + divOff, CY - STOP_D); ctx.lineTo(CX + divOff, 0);
    // South incoming upstream & South outgoing full
    ctx.moveTo(CX + divOff, CY + solidEnd + 8); ctx.lineTo(CX + divOff, W);
    ctx.moveTo(CX - divOff, CY + STOP_D); ctx.lineTo(CX - divOff, W);
    ctx.stroke();
    ctx.restore();

    // 7. Bold White Stop Lines on incoming halves only (at STOP_LINE_DIST = 164)
    ctx.save();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    // West incoming (x = CX - 164, y from CY+3 to CY+89)
    ctx.moveTo(CX - STOP_D, CY + MED_HALF + 1);
    ctx.lineTo(CX - STOP_D, CY + RH - 3);
    // East incoming (x = CX + 164, y from CY-89 to CY-3)
    ctx.moveTo(CX + STOP_D, CY - RH + 3);
    ctx.lineTo(CX + STOP_D, CY - MED_HALF - 1);
    // North incoming (y = CY - 164, x from CX-89 to CX-3)
    ctx.moveTo(CX - RH + 3, CY - STOP_D);
    ctx.lineTo(CX - MED_HALF - 1, CY - STOP_D);
    // South incoming (y = CY + 164, x from CX+3 to CX+89)
    ctx.moveTo(CX + MED_HALF + 1, CY + STOP_D);
    ctx.lineTo(CX + RH - 3, CY + STOP_D);
    ctx.stroke();
    ctx.restore();

    // 8. Painted Road Directional Arrows (two per incoming lane, clear of sensor zone 170..226)
    const arrowDists = [256, 392];
    const laneKeys = Object.keys(Geo.INCOMING_LANES);
    for (let i = 0; i < laneKeys.length; i++) {
      const lane = Geo.INCOMING_LANES[laneKeys[i]];
      for (let j = 0; j < arrowDists.length; j++) {
        const backDist = arrowDists[j] - STOP_D;
        const ax = lane.stop.x - lane.dir.x * backDist;
        const ay = lane.stop.y - lane.dir.y * backDist;
        if (lane.type === 'L') {
          drawRoadLeftArrow(ctx, ax, ay, lane.angle);
        } else {
          drawRoadStraightRightArrow(ctx, ax, ay, lane.angle);
        }
      }
    }

    ctx.restore();
  }

  // Draw bright concrete sidewalks with subtle tile joints, curb bevels & tactile crosswalk ramps
  function drawSidewalks(ctx) {
    const W = Geo.WORLD_SIZE;
    const CX = Geo.CX;
    const CY = Geo.CY;
    const RH = Geo.ROAD_HALF;
    const R = Geo.CURB_R;
    const SW = Geo.SIDEWALK_W;
    const CW_IN = Geo.CROSSWALK_IN;
    const CW_OUT = Geo.CROSSWALK_OUT;
    const corners = ['NW', 'NE', 'SE', 'SW'];

    // 1. Subtle curb cast shadow onto asphalt
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.lineWidth = 6;
    for (let i = 0; i < corners.length; i++) {
      traceCornerBlock(ctx, corners[i], 0);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Concrete sidewalk base, tile joints & raised curb lip for each corner
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      ctx.save();
      traceCornerBlock(ctx, c, 0);
      ctx.clip();

      // Concrete base gradient
      const grad = ctx.createLinearGradient(0, 0, W, W);
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.5, '#bfc9d6');
      grad.addColorStop(1, '#aebac9');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, W);

      // Subtle concrete paver tile joints every 24px
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.36)';
      ctx.lineWidth = 1;
      const step = 24;
      if (c === 'NW') {
        const yEdge = CY - RH;
        const xEdge = CX - RH;
        for (let x = 24; x <= CX - RH - R; x += step) {
          ctx.beginPath(); ctx.moveTo(x, yEdge - SW); ctx.lineTo(x, yEdge); ctx.stroke();
        }
        for (let y = 24; y <= CY - RH - R; y += step) {
          ctx.beginPath(); ctx.moveTo(xEdge - SW, y); ctx.lineTo(xEdge, y); ctx.stroke();
        }
        // Radial corner tile joints
        const acx = CX - RH - R, acy = CY - RH - R;
        for (let a = 0.25; a <= 1.35; a += 0.52) {
          ctx.beginPath();
          ctx.moveTo(acx + Math.cos(a) * (R - SW), acy + Math.sin(a) * (R - SW));
          ctx.lineTo(acx + Math.cos(a) * R, acy + Math.sin(a) * R);
          ctx.stroke();
        }
      } else if (c === 'NE') {
        const yEdge = CY - RH;
        const xEdge = CX + RH;
        for (let x = CX + RH + R; x < W; x += step) {
          ctx.beginPath(); ctx.moveTo(x, yEdge - SW); ctx.lineTo(x, yEdge); ctx.stroke();
        }
        for (let y = 24; y <= CY - RH - R; y += step) {
          ctx.beginPath(); ctx.moveTo(xEdge, y); ctx.lineTo(xEdge + SW, y); ctx.stroke();
        }
        const acx = CX + RH + R, acy = CY - RH - R;
        for (let a = Math.PI * 0.5 + 0.25; a <= Math.PI - 0.2; a += 0.52) {
          ctx.beginPath();
          ctx.moveTo(acx + Math.cos(a) * (R - SW), acy + Math.sin(a) * (R - SW));
          ctx.lineTo(acx + Math.cos(a) * R, acy + Math.sin(a) * R);
          ctx.stroke();
        }
      } else if (c === 'SE') {
        const yEdge = CY + RH;
        const xEdge = CX + RH;
        for (let x = CX + RH + R; x < W; x += step) {
          ctx.beginPath(); ctx.moveTo(x, yEdge); ctx.lineTo(x, yEdge + SW); ctx.stroke();
        }
        for (let y = CY + RH + R; y < W; y += step) {
          ctx.beginPath(); ctx.moveTo(xEdge, y); ctx.lineTo(xEdge + SW, y); ctx.stroke();
        }
        const acx = CX + RH + R, acy = CY + RH + R;
        for (let a = Math.PI + 0.25; a <= Math.PI * 1.5 - 0.2; a += 0.52) {
          ctx.beginPath();
          ctx.moveTo(acx + Math.cos(a) * (R - SW), acy + Math.sin(a) * (R - SW));
          ctx.lineTo(acx + Math.cos(a) * R, acy + Math.sin(a) * R);
          ctx.stroke();
        }
      } else if (c === 'SW') {
        const yEdge = CY + RH;
        const xEdge = CX - RH;
        for (let x = 24; x <= CX - RH - R; x += step) {
          ctx.beginPath(); ctx.moveTo(x, yEdge); ctx.lineTo(x, yEdge + SW); ctx.stroke();
        }
        for (let y = CY + RH + R; y < W; y += step) {
          ctx.beginPath(); ctx.moveTo(xEdge - SW, y); ctx.lineTo(xEdge, y); ctx.stroke();
        }
        const acx = CX - RH - R, acy = CY + RH + R;
        for (let a = -Math.PI * 0.5 + 0.25; a <= -0.2; a += 0.52) {
          ctx.beginPath();
          ctx.moveTo(acx + Math.cos(a) * (R - SW), acy + Math.sin(a) * (R - SW));
          ctx.lineTo(acx + Math.cos(a) * R, acy + Math.sin(a) * R);
          ctx.stroke();
        }
      }

      // Outer raised concrete curb bevel highlight
      traceCornerBlock(ctx, c, 0);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.restore();
    }

    // 3. Tactile yellow pedestrian crosswalk curb ramps (8 ramps aligned with zebra crosswalks)
    ctx.save();
    const rampLen = CW_OUT - CW_IN - 4; // 26px
    const rampThick = 6;
    const ramps = [
      // West crosswalk top & bottom
      { x: CX - CW_OUT + 2, y: CY - RH - rampThick - 2, w: rampLen, h: rampThick },
      { x: CX - CW_OUT + 2, y: CY + RH + 2, w: rampLen, h: rampThick },
      // East crosswalk top & bottom
      { x: CX + CW_IN + 2, y: CY - RH - rampThick - 2, w: rampLen, h: rampThick },
      { x: CX + CW_IN + 2, y: CY + RH + 2, w: rampLen, h: rampThick },
      // North crosswalk left & right
      { x: CX - RH - rampThick - 2, y: CY - CW_OUT + 2, w: rampThick, h: rampLen },
      { x: CX + RH + 2, y: CY - CW_OUT + 2, w: rampThick, h: rampLen },
      // South crosswalk left & right
      { x: CX - RH - rampThick - 2, y: CY + CW_IN + 2, w: rampThick, h: rampLen },
      { x: CX + RH + 2, y: CY + CW_IN + 2, w: rampThick, h: rampLen }
    ];
    for (let i = 0; i < ramps.length; i++) {
      const rp = ramps[i];
      ctx.fillStyle = '#eab308';
      roundRectPath(ctx, rp.x, rp.y, rp.w, rp.h, 1.5);
      ctx.fill();
      // Subtle tactile dot pattern
      ctx.fillStyle = 'rgba(120, 53, 15, 0.35)';
      for (let dx = 2; dx < rp.w - 1; dx += 3.5) {
        for (let dy = 2; dy < rp.h - 1; dy += 3.5) {
          ctx.fillRect(rp.x + dx, rp.y + dy, 1.2, 1.2);
        }
      }
    }
    ctx.restore();
  }

  // Draw a modern timber & steel park bench
  function drawParkBench(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Cast shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    roundRectPath(ctx, -11, -2.5, 24, 9, 2);
    ctx.fill();
    // Steel frame legs
    ctx.fillStyle = '#334155';
    ctx.fillRect(-10, -4, 2.5, 8);
    ctx.fillRect(7.5, -4, 2.5, 8);
    // Warm timber slats
    ctx.fillStyle = '#b47441';
    roundRectPath(ctx, -12, -4, 24, 3.2, 1);
    ctx.fill();
    ctx.fillStyle = '#c98852';
    roundRectPath(ctx, -12, 0.2, 24, 3.2, 1);
    ctx.fill();
    ctx.restore();
  }

  // Draw an ornamental flowering shrub cluster
  function drawShrubCluster(ctx, x, y, r, rng, flowerColor) {
    ctx.save();
    ctx.translate(x, y);
    // Soft ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.beginPath();
    ctx.arc(2.5, 3.2, r * 1.02, 0, Math.PI * 2);
    ctx.fill();

    // Base deep green shrub
    ctx.fillStyle = '#256b3d';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Mid foliage lobes
    ctx.fillStyle = '#369154';
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * 2 * i) / 4 + rng() * 0.6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sunlit highlight
    ctx.fillStyle = '#52b06b';
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.24, r * 0.44, 0, Math.PI * 2);
    ctx.fill();

    // Tiny decorative flowers if provided
    if (flowerColor) {
      ctx.fillStyle = flowerColor;
      for (let i = 0; i < 5; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng() * r * 0.58;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 1.5 + rng() * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Draw a layered urban park tree with soft directional sunlight & shadow
  function drawLayeredTree(ctx, x, y, r, rng, variant) {
    ctx.save();
    ctx.translate(x, y);

    // 1. Soft directional drop shadow (light from top-left)
    const shGrad = ctx.createRadialGradient(5, 7, r * 0.2, 5, 7, r * 1.18);
    shGrad.addColorStop(0, 'rgba(15, 23, 42, 0.30)');
    shGrad.addColorStop(0.75, 'rgba(15, 23, 42, 0.16)');
    shGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.arc(5, 7, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Palette per tree variant (lush emerald, bright sage, warm olive-green)
    let cDark = '#215f38';
    let cMid = '#2f7d4b';
    let cLight = '#47a663';
    let cSpec = '#69c97e';
    if (variant === 1) {
      cDark = '#266942';
      cMid = '#3b9459';
      cLight = '#52b06b';
      cSpec = '#7ad48e';
    } else if (variant === 2) {
      cDark = '#30693a';
      cMid = '#468a4d';
      cLight = '#63ab62';
      cSpec = '#89cc7f';
    }

    // 2. Deep canopy crown base
    ctx.fillStyle = cDark;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 3. Organic mid canopy lobes
    ctx.fillStyle = cMid;
    const lobes = 5;
    for (let i = 0; i < lobes; i++) {
      const a = (Math.PI * 2 * i) / lobes + rng() * 0.45;
      const dist = r * (0.26 + rng() * 0.14);
      const lr = r * (0.56 + rng() * 0.12);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, lr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Sunlit upper-left crown layer
    ctx.fillStyle = cLight;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI * 0.78 + (i - 1) * 0.65 + (rng() - 0.5) * 0.25;
      const dist = r * (0.22 + rng() * 0.12);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Crisp top-left highlight cluster
    ctx.fillStyle = cSpec;
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.28, r * 0.30, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.05, -r * 0.38, r * 0.20, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dark crown center texture dot
    ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.beginPath();
    ctx.arc(r * 0.12, r * 0.14, r * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Draw sleek urban streetlamp post along the sidewalk
  function drawStreetlamp(ctx, x, y, armAngle) {
    ctx.save();
    ctx.translate(x, y);

    // Subtle shadow of pole & overhanging luminaire
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 3);
    ctx.lineTo(2 + Math.cos(armAngle) * 14, 3 + Math.sin(armAngle) * 14);
    ctx.stroke();

    // Metallic pole base ring
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Cantilever arm reaching toward road edge
    const lx = Math.cos(armAngle) * 13;
    const ly = Math.sin(armAngle) * 13;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(lx, ly);
    ctx.stroke();

    // Modern LED luminaire head
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(armAngle);
    ctx.fillStyle = '#1e293b';
    roundRectPath(ctx, -2, -2.6, 7.5, 5.2, 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    roundRectPath(ctx, 1, -1.4, 3.5, 2.8, 1);
    ctx.fill();
    ctx.restore();

    // Pole top cap
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Draw the 4 lush urban corner parks, pathways, architectural features, benches, trees & streetlamps
  function drawCornerParks(ctx) {
    const W = Geo.WORLD_SIZE;
    const CX = Geo.CX;
    const CY = Geo.CY;
    const RH = Geo.ROAD_HALF;
    const SW = Geo.SIDEWALK_W;
    const rng = createRng(960480);
    const corners = ['NW', 'NE', 'SE', 'SW'];

    // --- PART A: Clipped lawn bases + park footpaths + architectural plazas ---
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      ctx.save();
      traceCornerBlock(ctx, c, SW);
      ctx.clip();

      // Rich lush daylight turf gradient
      const lg = ctx.createLinearGradient(0, 0, W, W);
      lg.addColorStop(0, '#3f9c5d');
      lg.addColorStop(0.5, '#358951');
      lg.addColorStop(1, '#2d7a49');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, W, W);

      // Subtle manicured diagonal lawn mowing stripes
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
      ctx.translate(CX, CY);
      ctx.rotate(-Math.PI / 4);
      for (let s = -900; s < 900; s += 36) {
        ctx.fillRect(s, -900, 18, 1800);
      }
      ctx.restore();

      // Subtle grass texture dots
      const bx = (c === 'NW' || c === 'SW') ? 0 : CX + RH;
      const by = (c === 'NW' || c === 'NE') ? 0 : CY + RH;
      for (let g = 0; g < 180; g++) {
        const gx = bx + rng() * 370;
        const gy = by + rng() * 370;
        ctx.fillStyle = rng() < 0.5 ? 'rgba(82, 176, 107, 0.16)' : 'rgba(22, 78, 46, 0.14)';
        ctx.fillRect(gx, gy, 2, 2);
      }

      // Per-corner bespoke urban park architecture
      if (c === 'NW') {
        // NW: Civic Fountain Plaza & Diagonal Promenade
        // Warm stone walkways connecting sidewalk to central plaza
        ctx.strokeStyle = '#d6d3c8';
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 155);
        ctx.quadraticCurveTo(85, 165, 148, 148);
        ctx.quadraticCurveTo(215, 215, 368, 368);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(155, 0);
        ctx.quadraticCurveTo(162, 85, 148, 148);
        ctx.stroke();

        // Subtle stone path border
        ctx.strokeStyle = '#b6b2a4';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(148, 148, 52, 0, Math.PI * 2);
        ctx.fillStyle = '#ddd9ce';
        ctx.fill();
        ctx.stroke();

        // Concentric plaza paving ring
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
        ctx.beginPath();
        ctx.arc(148, 148, 41, 0, Math.PI * 2);
        ctx.stroke();

        // Architectural reflection fountain
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(148, 148, 28, 0, Math.PI * 2);
        ctx.fill();
        const waterGrad = ctx.createRadialGradient(143, 143, 3, 148, 148, 24);
        waterGrad.addColorStop(0, '#7dd3fc');
        waterGrad.addColorStop(0.55, '#38bdf8');
        waterGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = waterGrad;
        ctx.beginPath();
        ctx.arc(148, 148, 24, 0, Math.PI * 2);
        ctx.fill();

        // Fountain water ripples & center nozzle
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(148, 148, 14, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(148, 148, 7, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath(); ctx.arc(148, 148, 3, 0, Math.PI * 2); ctx.fill();

        // Benches facing the fountain
        drawParkBench(ctx, 148, 106, 0);
        drawParkBench(ctx, 106, 148, Math.PI * 0.5);
        drawParkBench(ctx, 189, 148, -Math.PI * 0.5);
      } else if (c === 'NE') {
        // NE: Botanical Courtyard & Modern Timber Pergola
        ctx.strokeStyle = '#ddd7c5';
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(592, 368);
        ctx.quadraticCurveTo(680, 260, 815, 145);
        ctx.quadraticCurveTo(885, 85, 960, 95);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(755, 0);
        ctx.quadraticCurveTo(775, 82, 815, 145);
        ctx.stroke();

        // Rectangular stone courtyard terrace
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        roundRectPath(ctx, 767, 108, 102, 76, 8);
        ctx.fill();
        ctx.fillStyle = '#e2ddd0';
        roundRectPath(ctx, 764, 105, 102, 76, 8);
        ctx.fill();
        ctx.strokeStyle = '#b8b2a2';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Modern slatted timber pergola roof over half the terrace
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        roundRectPath(ctx, 779, 117, 78, 36, 3);
        ctx.fill();
        ctx.fillStyle = '#925a32';
        roundRectPath(ctx, 774, 112, 78, 36, 3);
        ctx.fill();
        // Slats
        ctx.fillStyle = '#b47441';
        for (let sx = 778; sx < 848; sx += 9) {
          ctx.fillRect(sx, 114, 5.5, 32);
        }
        // Corner pillars
        ctx.fillStyle = '#475569';
        ctx.fillRect(774, 112, 4, 4);
        ctx.fillRect(848, 112, 4, 4);
        ctx.fillRect(774, 144, 4, 4);
        ctx.fillRect(848, 144, 4, 4);

        // Benches
        drawParkBench(ctx, 795, 168, 0);
        drawParkBench(ctx, 836, 168, 0);
        drawParkBench(ctx, 712, 224, -Math.PI * 0.25);
      } else if (c === 'SW') {
        // SW: Smart-City Eco Park & Circular Amphitheater Plaza
        ctx.strokeStyle = '#d6d9dd';
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(368, 592);
        ctx.quadraticCurveTo(255, 695, 152, 812);
        ctx.quadraticCurveTo(82, 885, 0, 865);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(152, 812);
        ctx.quadraticCurveTo(175, 895, 185, 960);
        ctx.stroke();

        // Stepped light-concrete circular eco-plaza
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(152, 812, 54, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(152, 812, 38, 0, Math.PI * 2);
        ctx.fill();

        // Central raised planter ring with lush accent greenery
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(152, 812, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3b9459';
        ctx.beginPath();
        ctx.arc(152, 812, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#52b06b';
        ctx.beginPath();
        ctx.arc(149, 809, 10, 0, Math.PI * 2);
        ctx.fill();
        // Flower accents
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(147, 814, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(156, 807, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(155, 818, 2, 0, Math.PI * 2); ctx.fill();

        // Benches around the plaza
        drawParkBench(ctx, 152, 767, 0);
        drawParkBench(ctx, 196, 812, Math.PI * 0.5);
        drawParkBench(ctx, 152, 857, 0);
      } else if (c === 'SE') {
        // SE: Urban Pocket Park & Modern Smart-Transit Civic Pavilion
        ctx.strokeStyle = '#d6d9dd';
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(592, 592);
        ctx.quadraticCurveTo(695, 695, 815, 815);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(815, 815);
        ctx.lineTo(960, 815);
        ctx.stroke();

        // Paved civic plaza pad under pavilion
        ctx.fillStyle = '#cbd5e1';
        roundRectPath(ctx, 756, 764, 148, 128, 12);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Modern smart-city architectural pavilion (crisp glass + brushed aluminum roof)
        // Drop shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        roundRectPath(ctx, 780, 788, 108, 84, 8);
        ctx.fill();
        // Roof slab
        const roofGrad = ctx.createLinearGradient(774, 780, 882, 864);
        roofGrad.addColorStop(0, '#475569');
        roofGrad.addColorStop(1, '#334155');
        ctx.fillStyle = roofGrad;
        roundRectPath(ctx, 774, 780, 108, 84, 8);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Solar / skylight glass panels embedded in roof
        ctx.fillStyle = '#1e3a5f';
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < 3; col++) {
            const px = 786 + col * 29;
            const py = 792 + row * 31;
            roundRectPath(ctx, px, py, 24, 25, 3);
            ctx.fill();
            // Subtle glass sheen
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
            ctx.fillRect(px + 2, py + 2, 10, 21);
            ctx.fillStyle = '#1e3a5f';
          }
        }

        // Benches along walkway
        drawParkBench(ctx, 686, 686, Math.PI * 0.25);
        drawParkBench(ctx, 766, 738, 0);
      }

      // Inner garden stone curbing along park edge
      traceCornerBlock(ctx, c, SW);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.restore();
    }

    // --- PART B: Dedicated Concrete Mounting Pads for Signal Gantries ---
    ctx.save();
    const pads = [
      { c: 'SW', x: 224, y: 575, w: 136, h: 56 }, // W signal apron (SW)
      { c: 'NE', x: 600, y: 329, w: 136, h: 56 }, // E signal apron (NE)
      { c: 'NW', x: 329, y: 224, w: 56, h: 136 }, // N signal apron (NW)
      { c: 'SE', x: 575, y: 600, w: 56, h: 136 }  // S signal apron (SE)
    ];
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      ctx.save();
      traceCornerBlock(ctx, p.c, 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
      roundRectPath(ctx, p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // --- PART C: Decorative Shrubs (positioned clear of signal heads & queue badges) ---
    const shrubs = [
      // NW
      { x: 204, y: 122, r: 9, fl: '#f472b6' },
      { x: 184, y: 188, r: 10, fl: '#fbbf24' },
      { x: 96, y: 202, r: 9, fl: '#f472b6' },
      { x: 256, y: 182, r: 9, fl: '#a78bfa' },
      { x: 266, y: 336, r: 10, fl: '#fbbf24' },
      // NE
      { x: 742, y: 118, r: 10, fl: '#f472b6' },
      { x: 748, y: 175, r: 9, fl: '#fbbf24' },
      { x: 874, y: 192, r: 10, fl: '#fb7185' },
      { x: 662, y: 294, r: 9, fl: '#fbbf24' },
      { x: 762, y: 274, r: 10, fl: '#a78bfa' },
      // SW
      { x: 214, y: 760, r: 10, fl: '#fbbf24' },
      { x: 102, y: 738, r: 9, fl: '#f472b6' },
      { x: 212, y: 856, r: 10, fl: '#fb7185' },
      { x: 282, y: 694, r: 9, fl: '#a78bfa' },
      // SE
      { x: 726, y: 774, r: 10, fl: '#fbbf24' },
      { x: 760, y: 696, r: 9, fl: '#f472b6' },
      { x: 866, y: 732, r: 10, fl: '#fb7185' },
      { x: 726, y: 872, r: 9, fl: '#a78bfa' }
    ];
    for (let i = 0; i < shrubs.length; i++) {
      const sh = shrubs[i];
      drawShrubCluster(ctx, sh.x, sh.y, sh.r, rng, sh.fl);
    }

    // --- PART D: Layered Trees with Soft Shadows (carefully curated clear sightlines) ---
    const trees = [
      // NW corner (avoid signal heads x:285..389,y:220..365 and N badge x:248..376,y:94..142)
      { x: 46, y: 52, r: 26, v: 0 },
      { x: 102, y: 42, r: 21, v: 1 },
      { x: 44, y: 120, r: 20, v: 2 },
      { x: 226, y: 46, r: 25, v: 1 },
      { x: 292, y: 44, r: 22, v: 0 },
      { x: 46, y: 238, r: 24, v: 1 },
      { x: 56, y: 312, r: 26, v: 0 },
      { x: 122, y: 318, r: 22, v: 2 },
      { x: 194, y: 306, r: 23, v: 1 },
      { x: 194, y: 248, r: 18, v: 2 },

      // NE corner (avoid signal heads x:595..740,y:310..389 and E badge x:778..906,y:328..376)
      { x: 644, y: 48, r: 24, v: 1 },
      { x: 702, y: 42, r: 22, v: 0 },
      { x: 856, y: 44, r: 23, v: 2 },
      { x: 912, y: 54, r: 26, v: 0 },
      { x: 916, y: 142, r: 22, v: 1 },
      { x: 646, y: 124, r: 24, v: 0 },
      { x: 652, y: 208, r: 25, v: 2 },
      { x: 766, y: 258, r: 19, v: 1 },
      { x: 896, y: 248, r: 26, v: 0 },
      { x: 832, y: 256, r: 21, v: 1 },

      // SW corner (avoid signal heads x:220..365,y:571..650 and W badge x:54..182,y:584..632)
      { x: 46, y: 696, r: 24, v: 0 },
      { x: 44, y: 774, r: 23, v: 1 },
      { x: 48, y: 906, r: 26, v: 2 },
      { x: 112, y: 916, r: 22, v: 0 },
      { x: 246, y: 910, r: 25, v: 1 },
      { x: 312, y: 904, r: 24, v: 0 },
      { x: 316, y: 822, r: 23, v: 2 },
      { x: 314, y: 742, r: 22, v: 1 },
      { x: 196, y: 694, r: 18, v: 0 },

      // SE corner (avoid signal heads x:571..670,y:595..740 and S badge x:584..712,y:818..866)
      { x: 722, y: 640, r: 24, v: 1 },
      { x: 794, y: 638, r: 26, v: 0 },
      { x: 874, y: 644, r: 24, v: 2 },
      { x: 920, y: 716, r: 22, v: 1 },
      { x: 706, y: 734, r: 19, v: 2 },
      { x: 644, y: 772, r: 21, v: 0 },
      { x: 746, y: 916, r: 24, v: 1 },
      { x: 836, y: 918, r: 21, v: 0 },
      { x: 914, y: 912, r: 25, v: 2 }
    ];
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      drawLayeredTree(ctx, t.x, t.y, t.r, rng, t.v);
    }

    // --- PART E: Urban Streetlamp Posts along sidewalks ---
    const lampOffset = RH + 10; // sits cleanly on sidewalk
    const lamps = [
      // West arm (north & south sidewalks)
      { x: 68,  y: CY - lampOffset, a: Math.PI * 0.5 },
      { x: 196, y: CY - lampOffset, a: Math.PI * 0.5 },
      { x: 68,  y: CY + lampOffset, a: -Math.PI * 0.5 },
      { x: 196, y: CY + lampOffset, a: -Math.PI * 0.5 },
      // East arm
      { x: 764, y: CY - lampOffset, a: Math.PI * 0.5 },
      { x: 892, y: CY - lampOffset, a: Math.PI * 0.5 },
      { x: 764, y: CY + lampOffset, a: -Math.PI * 0.5 },
      { x: 892, y: CY + lampOffset, a: -Math.PI * 0.5 },
      // North arm
      { x: CX - lampOffset, y: 68,  a: 0 },
      { x: CX - lampOffset, y: 196, a: 0 },
      { x: CX + lampOffset, y: 68,  a: Math.PI },
      { x: CX + lampOffset, y: 196, a: Math.PI },
      // South arm
      { x: CX - lampOffset, y: 764, a: 0 },
      { x: CX - lampOffset, y: 892, a: 0 },
      { x: CX + lampOffset, y: 764, a: Math.PI },
      { x: CX + lampOffset, y: 892, a: Math.PI }
    ];
    for (let i = 0; i < lamps.length; i++) {
      drawStreetlamp(ctx, lamps[i].x, lamps[i].y, lamps[i].a);
    }
  }

  // Subtle compass direction tags (N / S / E / W) anchored on outer road median edges (clear of all vehicles)
  function drawCompassTags(ctx) {
    const CX = Geo.CX;
    const CY = Geo.CY;
    const W = Geo.WORLD_SIZE;
    const tags = [
      { label: 'N', x: CX, y: 16 },
      { label: 'S', x: CX, y: W - 16 },
      { label: 'W', x: 16, y: CY },
      { label: 'E', x: W - 16, y: CY }
    ];

    ctx.save();
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < tags.length; i++) {
      const t = tags[i];
      // Radius 11px sits strictly inside ±11px of road median (bus inner edge is ±14px -> zero overlap)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(t.label, t.x, t.y + 0.5);
    }
    ctx.restore();
  }

  // Pre-render the entire static urban diorama onto a 960x960 offscreen canvas
  function createStaticLayer() {
    if (!Geo) Geo = global.TrafficGeo;
    const canvas = document.createElement('canvas');
    canvas.width = Geo.WORLD_SIZE;
    canvas.height = Geo.WORLD_SIZE;
    const ctx = canvas.getContext('2d');

    drawAsphaltBase(ctx);
    drawRoadMarkings(ctx);
    drawSidewalks(ctx);
    drawCornerParks(ctx);
    drawCompassTags(ctx);

    _staticCanvas = canvas;
    return canvas;
  }

  // ==========================================================================
  // DYNAMIC LAYER HELPERS
  // ==========================================================================

  function getPhaseState(signalSnapshot, phaseId) {
    if (
      signalSnapshot &&
      Array.isArray(signalSnapshot.phaseStates) &&
      signalSnapshot.phaseStates[phaseId]
    ) {
      return signalSnapshot.phaseStates[phaseId];
    }
    return { color: 'red', countdown: 0, isActive: false };
  }

  // Layer 2: Induction Loop / AI Vision Sensor Zones + Live Stop-Line LED Strips
  function drawSensorsAndStopLEDs(ctx, state) {
    const simTime = state.simTime || 0;
    const laneStats = state.laneStats || null;
    const showSensors = state.showSensors !== false;
    const mode = state.mode || 'fixed';
    const isAdaptive = mode === 'adaptive' || mode === 'ai' || mode === 'smart';
    const signalSnapshot = state.signalSnapshot || null;
    const isClearing = Boolean(signalSnapshot && signalSnapshot.isClearing);

    const laneKeys = Object.keys(Geo.INCOMING_LANES);
    const LANE_W = Geo.LANE_W;

    for (let i = 0; i < laneKeys.length; i++) {
      const lane = Geo.INCOMING_LANES[laneKeys[i]];
      const st = laneStats && laneStats[lane.id] ? laneStats[lane.id] : null;
      const queue = st ? (st.queue || 0) : 0;
      const waiting = st ? (st.waiting || 0) : 0;
      const phaseState = getPhaseState(signalSnapshot, lane.phaseId);
      const effectiveColor = isClearing ? 'red' : (phaseState.color || 'red');

      // 2a. Induction loop / AI vision sensor pad right behind stop line
      if (showSensors) {
        const padLen = 54;
        const padW = LANE_W - 12; // 32px
        const centerBack = 36; // 9px to 63px behind stop line
        const sx = lane.stop.x - lane.dir.x * centerBack;
        const sy = lane.stop.y - lane.dir.y * centerBack;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(lane.angle);

        const active = queue > 0;
        const pulse = 0.5 + 0.5 * Math.sin(simTime * (isAdaptive ? 5.2 : 3.0) + i * 0.9);
        const intensity = active ? Math.min(1, 0.42 + queue * 0.12) : 0;

        if (active) {
          // Soft luminous AI / induction fill
          const isHighDemand = isAdaptive && (queue >= 5 || waiting >= 14);
          const fillRgb = isAdaptive
            ? (isHighDemand ? '16, 185, 129' : '6, 182, 212')
            : '56, 189, 248';
          const fillAlpha = (isAdaptive ? 0.17 + 0.13 * pulse : 0.10 + 0.06 * pulse) * intensity;

          ctx.fillStyle = 'rgba(' + fillRgb + ', ' + fillAlpha.toFixed(3) + ')';
          roundRectPath(ctx, -padLen * 0.5, -padW * 0.5, padLen, padW, 5);
          ctx.fill();

          // Outer glow stroke
          ctx.strokeStyle = 'rgba(' + fillRgb + ', ' + ((isAdaptive ? 0.65 + 0.25 * pulse : 0.42 + 0.15 * pulse)).toFixed(3) + ')';
          ctx.lineWidth = isAdaptive ? 1.8 : 1.3;
          ctx.stroke();

          // Inner induction coil trace
          ctx.strokeStyle = 'rgba(' + fillRgb + ', ' + (isAdaptive ? '0.42' : '0.25') + ')';
          ctx.lineWidth = 1;
          roundRectPath(ctx, -padLen * 0.5 + 5, -padW * 0.5 + 5, padLen - 10, padW - 10, 3);
          ctx.stroke();

          // Animated AI vision scan line sweeping forward toward stop line in Adaptive mode
          if (isAdaptive) {
            const scanT = (simTime * 1.15 + i * 0.23) % 1;
            const scanX = -padLen * 0.5 + 4 + scanT * (padLen - 8);
            const scanGrad = ctx.createLinearGradient(scanX - 10, 0, scanX + 3, 0);
            scanGrad.addColorStop(0, 'rgba(52, 211, 153, 0)');
            scanGrad.addColorStop(0.8, 'rgba(52, 211, 153, 0.55)');
            scanGrad.addColorStop(1, 'rgba(167, 243, 208, 0.85)');
            ctx.fillStyle = scanGrad;
            ctx.fillRect(scanX - 10, -padW * 0.5 + 2, 13, padW - 4);
          }
        } else {
          // Subtle passive induction loop outline
          ctx.strokeStyle = isAdaptive ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.18)';
          ctx.lineWidth = 1.1;
          roundRectPath(ctx, -padLen * 0.5, -padW * 0.5, padLen, padW, 5);
          ctx.stroke();

          // Tiny corner sensor reticles
          ctx.strokeStyle = isAdaptive ? 'rgba(56, 189, 248, 0.32)' : 'rgba(148, 163, 184, 0.24)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-padLen * 0.5 + 7, -padW * 0.5 + 7);
          ctx.lineTo(padLen * 0.5 - 7, -padW * 0.5 + 7);
          ctx.moveTo(-padLen * 0.5 + 7, padW * 0.5 - 7);
          ctx.lineTo(padLen * 0.5 - 7, padW * 0.5 - 7);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 2b. Crisp Live Stop-Line LED Strip showing red/yellow/green status per lane
      ctx.save();
      ctx.translate(lane.stop.x, lane.stop.y);
      ctx.rotate(lane.angle);

      const stripLen = LANE_W - 8; // 36px across the lane
      let ledCore = '#ef4444';
      let ledHighlight = '#fca5a5';
      let ledGlow = 'rgba(239, 68, 68, 0.42)';
      if (effectiveColor === 'green') {
        ledCore = '#22c55e';
        ledHighlight = '#bbf7d0';
        ledGlow = 'rgba(34, 197, 94, 0.48)';
      } else if (effectiveColor === 'yellow') {
        ledCore = '#f59e0b';
        ledHighlight = '#fef08a';
        ledGlow = 'rgba(245, 158, 11, 0.52)';
      }

      // Soft LED ambient bloom right on the stop bar
      ctx.fillStyle = ledGlow;
      roundRectPath(ctx, -1.5, -stripLen * 0.5 - 2, 7.5, stripLen + 4, 3);
      ctx.fill();

      // Solid LED strip recessed at front edge of stop line
      ctx.fillStyle = ledCore;
      roundRectPath(ctx, 0.5, -stripLen * 0.5, 3.2, stripLen, 1.5);
      ctx.fill();

      // Bright luminous center filament
      ctx.fillStyle = ledHighlight;
      ctx.fillRect(1.5, -stripLen * 0.5 + 3, 1.2, stripLen - 6);

      ctx.restore();
    }
  }

  // Crisp miniature vector arrow icon inside traffic signal head
  function drawSignalArrowIcon(ctx, type, approach, color) {
    let angle = 0;
    if (approach === 'E') angle = Math.PI;
    else if (approach === 'N') angle = Math.PI * 0.5;
    else if (approach === 'S') angle = -Math.PI * 0.5;

    ctx.save();
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'L') {
      // Compact left-turn icon (+x forward, -y left)
      ctx.beginPath();
      ctx.moveTo(-5, 1.5);
      ctx.lineTo(0, 1.5);
      ctx.quadraticCurveTo(2, 1.5, 2, -1);
      ctx.lineTo(2, -2.5);
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(2, -6);
      ctx.lineTo(-1.2, -1.8);
      ctx.lineTo(5.2, -1.8);
      ctx.closePath();
      ctx.fill();
    } else {
      // Compact straight + right icon (+x forward, +y right)
      ctx.beginPath();
      ctx.moveTo(-5.5, -1.2);
      ctx.lineTo(2.8, -1.2);
      ctx.lineWidth = 1.7;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(6.2, -1.2);
      ctx.lineTo(2.0, -3.8);
      ctx.lineTo(2.0, 1.4);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-2.2, -1.2);
      ctx.quadraticCurveTo(1.0, -1.2, 1.0, 2.2);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(1.0, 5.8);
      ctx.lineTo(-1.6, 2.0);
      ctx.lineTo(3.6, 2.0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // Draw a single authentic LED bulb (recessed hood + dark unlit lens OR luminous radial glow)
  function drawLedBulb(ctx, x, y, radius, bulbColor, isLit) {
    // Dark recessed metal visor ring
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(x, y, radius + 1.2, 0, Math.PI * 2);
    ctx.fill();

    if (!isLit) {
      // Authentic dark unlit tinted lens
      const unlit = bulbColor === 'red' ? '#3d131b' : (bulbColor === 'yellow' ? '#3d2c0b' : '#0c3621');
      ctx.fillStyle = unlit;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glass lens sheen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.arc(x - radius * 0.3, y - radius * 0.3, radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Lit LED: luminous radial bloom + vivid lens + white-hot center core
    let glowInner, glowMid, glowOuter, midCol, coreCol;
    if (bulbColor === 'red') {
      glowInner = 'rgba(239, 68, 68, 0.85)';
      glowMid = 'rgba(239, 68, 68, 0.28)';
      glowOuter = 'rgba(239, 68, 68, 0)';
      midCol = '#ef4444';
      coreCol = '#fecaca';
    } else if (bulbColor === 'yellow') {
      glowInner = 'rgba(245, 158, 11, 0.90)';
      glowMid = 'rgba(245, 158, 11, 0.30)';
      glowOuter = 'rgba(245, 158, 11, 0)';
      midCol = '#f59e0b';
      coreCol = '#fef9c3';
    } else {
      glowInner = 'rgba(34, 197, 94, 0.88)';
      glowMid = 'rgba(34, 197, 94, 0.28)';
      glowOuter = 'rgba(34, 197, 94, 0)';
      midCol = '#22c55e';
      coreCol = '#dcfce7';
    }

    // Outer radiant halo
    const haloR = radius * 2.9;
    const halo = ctx.createRadialGradient(x, y, radius * 0.25, x, y, haloR);
    halo.addColorStop(0, glowInner);
    halo.addColorStop(0.45, glowMid);
    halo.addColorStop(1, glowOuter);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Vivid saturated LED lens
    const lens = ctx.createRadialGradient(x - radius * 0.2, y - radius * 0.2, 0.5, x, y, radius);
    lens.addColorStop(0, coreCol);
    lens.addColorStop(0.55, midCol);
    lens.addColorStop(1, midCol);
    ctx.fillStyle = lens;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Layer 4: High-Visibility Interactive Traffic Signal Heads (all 8 in TrafficGeo.SIGNAL_HEADS)
  function drawSignalHeads(ctx, state) {
    const simTime = state.simTime || 0;
    const signalSnapshot = state.signalSnapshot || null;
    const hoveredSignalId = state.hoveredSignalId || null;
    const isClearing = Boolean(signalSnapshot && signalSnapshot.isClearing);
    const activePhaseId = signalSnapshot ? signalSnapshot.activePhaseId : -1;
    const heads = Geo.SIGNAL_HEADS;

    // 4a. Draw metallic cantilever gantry arms connecting each approach's pair toward the curb
    ctx.save();
    const CX = Geo.CX;
    const CY = Geo.CY;
    const RH = Geo.ROAD_HALF;
    const STOP_D = Geo.STOP_LINE_DIST;

    // Crossbars along sidewalk connecting SR and L heads per approach
    const gantryBars = [
      // W approach (SW sidewalk y = CY + RH + 10)
      { x1: CX - STOP_D - 58, y1: CY + RH + 10, x2: CX - STOP_D + 10, y2: CY + RH + 10 },
      // E approach (NE sidewalk y = CY - RH - 10)
      { x1: CX + STOP_D - 10, y1: CY - RH - 10, x2: CX + STOP_D + 58, y2: CY - RH - 10 },
      // N approach (NW sidewalk x = CX - RH - 10)
      { x1: CX - RH - 10, y1: CY - STOP_D - 58, x2: CX - RH - 10, y2: CY - STOP_D + 10 },
      // S approach (SE sidewalk x = CX + RH + 10)
      { x1: CX + RH + 10, y1: CY + STOP_D - 10, x2: CX + RH + 10, y2: CY + STOP_D + 58 }
    ];

    for (let i = 0; i < gantryBars.length; i++) {
      const b = gantryBars[i];
      // Shadow
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1 + 2, b.y1 + 3);
      ctx.lineTo(b.x2 + 2, b.y2 + 3);
      ctx.stroke();

      // Metallic gantry rail
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }

    // Individual cantilever struts from curb pole to each signal housing
    for (let i = 0; i < heads.length; i++) {
      const h = heads[i];
      let px = h.x;
      let py = h.y;
      if (h.approach === 'W') py = CY + RH + 10;
      else if (h.approach === 'E') py = CY - RH - 10;
      else if (h.approach === 'N') px = CX - RH - 10;
      else if (h.approach === 'S') px = CX + RH + 10;

      // Shadow
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(px + 2, py + 3);
      ctx.lineTo(h.x + 2, h.y + 3);
      ctx.stroke();

      // Strut
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();

      // Anchor pole bolt cap on curb side
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    let hoveredHead = null;

    // 4b. Draw each signal head housing, 3 LEDs, directional arrow, countdown & label tag
    for (let i = 0; i < heads.length; i++) {
      const h = heads[i];
      const phaseState = getPhaseState(signalSnapshot, h.phaseId);
      const color = isClearing ? 'red' : (phaseState.color || 'red');
      const isHovered = hoveredSignalId === h.id;
      if (isHovered) hoveredHead = h;

      const isHoriz = h.orientation === 'h';
      const w = isHoriz ? 58 : 42;
      const ht = isHoriz ? 42 : 58;
      const x0 = h.x - w * 0.5;
      const y0 = h.y - ht * 0.5;

      // Determine countdown display text & color
      let cdText = '--';
      if (isClearing && (h.phaseId === activePhaseId || activePhaseId < 0 || activePhaseId == null)) {
        cdText = '清';
      } else if (typeof phaseState.countdown === 'number' && isFinite(phaseState.countdown) && phaseState.countdown > 0) {
        cdText = String(Math.min(99, Math.ceil(phaseState.countdown)));
      }

      let accentColor = '#f87171';
      let borderColor = '#475569';
      if (color === 'green') {
        accentColor = '#4ade80';
        borderColor = 'rgba(74, 222, 128, 0.72)';
      } else if (color === 'yellow') {
        accentColor = '#facc15';
        borderColor = 'rgba(250, 204, 21, 0.78)';
      } else if (isClearing && h.phaseId === activePhaseId) {
        accentColor = '#fb923c';
        borderColor = 'rgba(251, 146, 60, 0.75)';
      }

      ctx.save();

      // Hover glowing highlight ring around housing
      if (isHovered) {
        const pulse = 0.65 + 0.35 * Math.sin(simTime * 7);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, ' + (0.45 * pulse).toFixed(3) + ')';
        ctx.lineWidth = 7;
        roundRectPath(ctx, x0 - 4, y0 - 4, w + 8, ht + 8, 10);
        ctx.stroke();

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        roundRectPath(ctx, x0 - 3, y0 - 3, w + 6, ht + 6, 9);
        ctx.stroke();
        ctx.restore();
      }

      // Housing drop shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.44)';
      roundRectPath(ctx, x0 + 3, y0 + 4, w, ht, 7);
      ctx.fill();

      // Sleek dark slate housing with metallic bevel
      const bodyGrad = ctx.createLinearGradient(x0, y0, x0 + w, y0 + ht);
      bodyGrad.addColorStop(0, '#273449');
      bodyGrad.addColorStop(0.45, '#172033');
      bodyGrad.addColorStop(1, '#0b1120');
      ctx.fillStyle = bodyGrad;
      roundRectPath(ctx, x0, y0, w, ht, 7);
      ctx.fill();

      // Outer metallic bevel border (subtly tinted when active or hovered)
      ctx.strokeStyle = isHovered ? '#7dd3fc' : borderColor;
      ctx.lineWidth = isHovered ? 1.8 : 1.3;
      ctx.stroke();

      // Subtle inner specular rim
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 0.8;
      roundRectPath(ctx, x0 + 1.5, y0 + 1.5, w - 3, ht - 3, 5.5);
      ctx.stroke();

      const bulbR = 5.6;

      if (isHoriz) {
        // Top row: 3 LED bulbs (Red, Yellow, Green)
        const ledY = h.y - 9;
        drawLedBulb(ctx, h.x - 16, ledY, bulbR, 'red', color === 'red');
        drawLedBulb(ctx, h.x,      ledY, bulbR, 'yellow', color === 'yellow');
        drawLedBulb(ctx, h.x + 16, ledY, bulbR, 'green', color === 'green');

        // Bottom recessed LED display strip: directional arrow + monospace countdown
        ctx.fillStyle = '#060c18';
        roundRectPath(ctx, x0 + 4, h.y + 1, w - 8, 16, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Crisp directional vector arrow on left of strip
        ctx.save();
        ctx.translate(h.x - 13, h.y + 9);
        drawSignalArrowIcon(ctx, h.type, h.approach, accentColor);
        ctx.restore();

        // Divider tick
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.fillRect(h.x - 2, h.y + 4, 1, 10);

        // High-contrast monospace countdown on right of strip
        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = cdText === '--' ? '#64748b' : accentColor;
        ctx.fillText(cdText, h.x + 12, h.y + 9.5);
      } else {
        // Left column: 3 LED bulbs stacked vertically (Red top, Yellow mid, Green bottom)
        const ledX = h.x - 9;
        drawLedBulb(ctx, ledX, h.y - 16, bulbR, 'red', color === 'red');
        drawLedBulb(ctx, ledX, h.y,      bulbR, 'yellow', color === 'yellow');
        drawLedBulb(ctx, ledX, h.y + 16, bulbR, 'green', color === 'green');

        // Right recessed LED display strip: arrow top, countdown bottom
        ctx.fillStyle = '#060c18';
        roundRectPath(ctx, h.x + 1, y0 + 4, 16, ht - 8, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Crisp directional vector arrow in upper half
        ctx.save();
        ctx.translate(h.x + 9, h.y - 12);
        drawSignalArrowIcon(ctx, h.type, h.approach, accentColor);
        ctx.restore();

        // Divider tick
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.fillRect(h.x + 4, h.y - 1, 10, 1);

        // High-contrast monospace countdown in lower half
        ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = cdText === '--' ? '#64748b' : accentColor;
        ctx.fillText(cdText, h.x + 9, h.y + 12.5);
      }

      // Clear compact micro-pill label ('直右' or '左转') anchored on the park-facing outer edge
      const tagText = h.type === 'L' ? '左转' : '直右';
      const tagW = 30;
      const tagH = 14;
      let tx = h.x;
      let ty = h.y;
      if (h.approach === 'W') ty = y0 + ht + 9;
      else if (h.approach === 'E') ty = y0 - 9;
      else if (h.approach === 'N') tx = x0 - 18;
      else if (h.approach === 'S') tx = x0 + w + 18;

      ctx.fillStyle = isHovered ? 'rgba(14, 116, 144, 0.94)' : 'rgba(15, 23, 42, 0.84)';
      roundRectPath(ctx, tx - tagW * 0.5, ty - tagH * 0.5, tagW, tagH, 4);
      ctx.fill();
      ctx.strokeStyle = isHovered
        ? '#7dd3fc'
        : (color === 'green' ? 'rgba(74, 222, 128, 0.55)' : 'rgba(148, 163, 184, 0.36)');
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = '600 9.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color === 'green' ? '#bbf7d0' : '#e2e8f0';
      ctx.fillText(tagText, tx, ty + 0.5);

      ctx.restore();
    }

    // 4c. Floating Hover Tooltip Prompt ("点击切换信号") rendered above all signal heads
    if (hoveredHead) {
      drawSignalTooltip(ctx, hoveredHead);
    }
  }

  function drawSignalTooltip(ctx, head) {
    const W = Geo.WORLD_SIZE;
    const tipText = (head.label ? head.label + ' · ' : '') + '点击切换信号';
    ctx.save();
    ctx.font = '600 11.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    const textW = ctx.measureText(tipText).width;
    const padX = 10;
    const boxW = Math.ceil(textW + padX * 2);
    const boxH = 26;

    // Position cleanly toward the park side of the hovered signal head and stay clear of asphalt roads
    const CX = Geo.CX;
    const CY = Geo.CY;
    const RH = Geo.ROAD_HALF;
    let cx = head.x;
    let cy = head.y;
    if (head.approach === 'W') {
      cy = head.y + 52;
      cx = Math.min(cx, CX - RH - 10 - boxW * 0.5);
    } else if (head.approach === 'E') {
      cy = head.y - 52;
      cx = Math.max(cx, CX + RH + 10 + boxW * 0.5);
    } else if (head.approach === 'N') {
      cx = head.x - 42 - boxW * 0.5;
      cy = Math.min(cy, CY - RH - 10 - boxH * 0.5);
    } else if (head.approach === 'S') {
      cx = head.x + 42 + boxW * 0.5;
      cy = Math.max(cy, CY + RH + 10 + boxH * 0.5);
    }

    // Clamp cleanly inside canvas bounds
    const bx = Math.max(10, Math.min(W - boxW - 10, cx - boxW * 0.5));
    const by = Math.max(10, Math.min(W - boxH - 10, cy - boxH * 0.5));

    // Shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
    roundRectPath(ctx, bx + 2, by + 3, boxW, boxH, 6);
    ctx.fill();

    // Glassy slate pill
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    roundRectPath(ctx, bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Text
    ctx.fillStyle = '#f0f9ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tipText, bx + boxW * 0.5, by + boxH * 0.5 + 0.5);

    ctx.restore();
  }

  // Layer 5: Subtle Per-Approach Queue Count Badges near the outer sidewalk corners
  function drawApproachQueueBadges(ctx, state) {
    const laneStats = state.laneStats;
    if (!laneStats) return;

    const badges = [
      { dir: 'W', title: '西进口', x: 118, y: 608 },
      { dir: 'E', title: '东进口', x: 842, y: 352 },
      { dir: 'N', title: '北进口', x: 312, y: 118 },
      { dir: 'S', title: '南进口', x: 648, y: 842 }
    ];

    const bw = 112;
    const bh = 36;

    ctx.save();
    for (let i = 0; i < badges.length; i++) {
      const b = badges[i];
      const srStat = laneStats[b.dir + '_SR'];
      const lStat = laneStats[b.dir + '_L'];
      const srQ = srStat ? (srStat.queue || 0) : 0;
      const lQ = lStat ? (lStat.queue || 0) : 0;
      const totalQ = srQ + lQ;

      let dotColor = '#64748b';
      let borderCol = 'rgba(148, 163, 184, 0.34)';
      let numColor = '#e2e8f0';
      if (totalQ >= 9) {
        dotColor = '#ef4444';
        borderCol = 'rgba(239, 68, 68, 0.78)';
        numColor = '#fca5a5';
      } else if (totalQ >= 5) {
        dotColor = '#f59e0b';
        borderCol = 'rgba(245, 158, 11, 0.70)';
        numColor = '#fde68a';
      } else if (totalQ >= 1) {
        dotColor = '#22c55e';
        borderCol = 'rgba(56, 189, 248, 0.52)';
        numColor = '#bae6fd';
      }

      const x0 = b.x - bw * 0.5;
      const y0 = b.y - bh * 0.5;

      // Subtle shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      roundRectPath(ctx, x0 + 2, y0 + 2.5, bw, bh, 8);
      ctx.fill();

      // Translucent slate HUD pill
      ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
      roundRectPath(ctx, x0, y0, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Status indicator dot
      ctx.fillStyle = dotColor;
      ctx.beginPath();
      ctx.arc(x0 + 11, y0 + 12, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Top row: Approach label + Total queued vehicles
      ctx.font = '600 10.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(b.title, x0 + 19, y0 + 12.5);

      ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = numColor;
      ctx.fillText(totalQ + ' 辆', x0 + bw - 8, y0 + 12.5);

      // Bottom row: Per-lane mini breakdown
      ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('直右 ' + srQ + '  ·  左转 ' + lQ, b.x, y0 + 26.5);
    }
    ctx.restore();
  }

  // ==========================================================================
  // PUBLIC SCENE RENDER ENTRYPOINT
  // ==========================================================================
  function drawScene(ctx, state) {
    if (!ctx) return;
    if (!Geo) Geo = global.TrafficGeo;
    const safeState = state || {};

    // 1. Pre-rendered static offscreen background (960x960)
    if (!_staticCanvas) {
      createStaticLayer();
    }
    ctx.drawImage(_staticCanvas, 0, 0);

    // 2. Induction loop / AI vision sensor zones + live stop-line LED strips
    drawSensorsAndStopLEDs(ctx, safeState);

    // 3. Vehicles (delegated to VehicleRenderer when loaded)
    if (global.VehicleRenderer && typeof global.VehicleRenderer.drawVehicles === 'function') {
      global.VehicleRenderer.drawVehicles(ctx, safeState.vehicles || [], safeState.simTime || 0);
    }

    // 4. High-visibility interactive traffic signal heads (all 8) + hover tooltip
    drawSignalHeads(ctx, safeState);

    // 5. Subtle per-approach queue count badges
    drawApproachQueueBadges(ctx, safeState);
  }

  global.IntersectionRenderer = {
    createStaticLayer: createStaticLayer,
    drawScene: drawScene
  };
})(window);
