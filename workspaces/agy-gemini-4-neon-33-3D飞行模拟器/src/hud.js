/**
 * SkyVoyager — Pure Canvas 2D Vector Aviation HUD
 * Zero Three.js dependency. Draws responsive military-green / cyan vector
 * flight instrumentation with high-contrast dark backing for legibility
 * against bright sunlit clouds and ocean.
 */

import { ISLANDS, RUNWAY, AIRCRAFT_CONFIG, UNITS } from './config.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

const COLORS = {
  primary: '#34f5a3',
  primaryDim: 'rgba(52, 245, 163, 0.45)',
  primaryFaint: 'rgba(52, 245, 163, 0.18)',
  cyan: '#2ee6d6',
  cyanDim: 'rgba(46, 230, 214, 0.55)',
  gold: '#ffd23f',
  goldDim: 'rgba(255, 210, 63, 0.35)',
  red: '#ff4d4f',
  redBg: 'rgba(72, 10, 14, 0.78)',
  amber: '#ffb020',
  amberBg: 'rgba(66, 40, 4, 0.78)',
  shadow: 'rgba(0, 18, 12, 0.72)',
  panelBg: 'rgba(3, 20, 16, 0.52)',
  panelBgStrong: 'rgba(3, 18, 14, 0.80)',
  railBg: 'rgba(3, 20, 16, 0.32)',
  islandFill: 'rgba(52, 245, 163, 0.22)',
  islandStroke: 'rgba(52, 245, 163, 0.52)',
  snowFill: 'rgba(205, 252, 242, 0.22)',
  whiteTint: 'rgba(225, 255, 245, 0.92)',
};

const FONT_STACK = "'JetBrains Mono', 'Cascadia Mono', 'Consolas', 'SFMono-Regular', monospace";
const STALL_KNOTS = AIRCRAFT_CONFIG.stallSpeed * UNITS.MPS_TO_KNOTS;
const MIN_FLY_KNOTS = AIRCRAFT_CONFIG.minFlySpeed * UNITS.MPS_TO_KNOTS;
const VNE_KNOTS = AIRCRAFT_CONFIG.maxSpeed * UNITS.MPS_TO_KNOTS;

const COMPASS_POINTS = {
  0: 'N',
  45: 'NE',
  90: 'E',
  135: 'SE',
  180: 'S',
  225: 'SW',
  270: 'W',
  315: 'NW',
};

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function normHeading(deg) {
  const n = Number.isFinite(deg) ? deg : 0;
  return ((n % 360) + 360) % 360;
}

function angleDiffDeg(targetDeg, currentDeg) {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

function pad3(n) {
  const v = Math.round(n) % 360;
  const pos = (v + 360) % 360;
  return String(pos).padStart(3, '0');
}

function padScore(n) {
  return String(Math.max(0, Math.round(n))).padStart(4, '0');
}

function getThrottleRegime(throttle) {
  if (throttle < 0.08) return { label: 'IDLE', color: COLORS.cyan };
  if (throttle < 0.30) return { label: 'TAXI', color: COLORS.cyan };
  if (throttle < 0.72) return { label: 'CRUISE', color: COLORS.primary };
  if (throttle < 0.94) return { label: 'CLIMB', color: COLORS.gold };
  return { label: 'MAX', color: COLORS.amber };
}

function findNextRing(ringState, pos) {
  if (!ringState) return null;
  if (ringState.nextRing && !ringState.nextRing.collected) {
    return ringState.nextRing;
  }
  const rings = Array.isArray(ringState.rings) ? ringState.rings : [];
  let best = null;
  let bestDistSq = Infinity;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    if (!r || r.collected) continue;
    const dx = r.x - pos.x;
    const dy = (r.y ?? 0) - pos.y;
    const dz = r.z - pos.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = r;
    }
  }
  return best;
}

/**
 * Create the SkyVoyager Canvas 2D Aviation HUD controller.
 * @param {HTMLCanvasElement} canvas
 */
export function createHUD(canvas) {
  const ctx = canvas ? canvas.getContext('2d') : null;

  let width = canvas ? (canvas.clientWidth || canvas.width || 1280) : 1280;
  let height = canvas ? (canvas.clientHeight || canvas.height || 720) : 720;
  let dpr = 1;

  const metrics = {
    width,
    height,
    lastPitchDeg: 0,
    lastRollDeg: 0,
    lastKnots: 0,
    lastAltFeet: 0,
    lastThrottlePct: 0,
    stallShown: false,
    crashedShown: false,
    ringCount: 0,
    score: 0,
  };

  function applyShadow(blur = 4, offsetY = 1) {
    ctx.shadowColor = COLORS.shadow;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = offsetY;
  }

  function clearShadow() {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  function setFont(sizePx, weight = '600') {
    ctx.font = `${weight} ${Math.round(sizePx)}px ${FONT_STACK}`;
  }

  function setDash(pattern) {
    if (typeof ctx.setLineDash === 'function') {
      ctx.setLineDash(pattern);
    }
  }

  function drawRoundedRectPath(x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawPanel(x, y, w, h, {
    fill = COLORS.panelBg,
    stroke = COLORS.primaryDim,
    radius = 5,
    lineWidth = 1.2,
  } = {}) {
    clearShadow();
    drawRoundedRectPath(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function strokeBackedLine(x1, y1, x2, y2, color, widthPx = 1.8) {
    // Crisp dark halo stroke underneath for ultra-legibility over white clouds
    clearShadow();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = COLORS.shadow;
    ctx.lineWidth = widthPx + 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = widthPx;
    ctx.stroke();
  }

  function resize(newWidth, newHeight) {
    width = Math.max(1, Number(newWidth) || 1280);
    height = Math.max(1, Number(newHeight) || 720);
    const rawDpr = (typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio))
      ? window.devicePixelRatio
      : 1;
    dpr = Math.max(1, rawDpr);

    if (canvas) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (canvas.style) {
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
    }
    if (ctx) {
      if (typeof ctx.setTransform === 'function') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else if (typeof ctx.scale === 'function') {
        ctx.scale(dpr, dpr);
      }
    }

    metrics.width = width;
    metrics.height = height;
  }

  // ---------------------------------------------------------------------------
  // 1. Center Artificial Horizon (Pitch Ladder, Waterline & Bank-Angle Arc)
  // ---------------------------------------------------------------------------
  function drawArtificialHorizon(cx, cy, scale, pitchDeg, rollDeg, isStalling) {
    const halfW = clamp(width * 0.165, 118, 205);
    const halfH = clamp(height * 0.225, 108, 186);
    const pxPerDeg = 4.6 * scale;
    const rollRad = rollDeg * DEG2RAD;
    const hudColor = isStalling ? COLORS.amber : COLORS.primary;

    // Clipped pitch ladder aperture
    ctx.save();
    drawRoundedRectPath(cx - halfW, cy - halfH, halfW * 2, halfH * 2, 16 * scale);
    ctx.clip();

    ctx.save();
    ctx.translate(cx, cy);
    // Right bank (rollDeg > 0) rotates horizon counter-clockwise (-rollRad)
    ctx.rotate(-rollRad);

    const horizonY = pitchDeg * pxPerDeg;
    const horizonSpan = halfW * 0.92;
    const centerGap = 28 * scale;

    // Extended 0-degree horizon line with center gap
    setDash([]);
    ctx.lineCap = 'square';
    strokeBackedLine(-horizonSpan, horizonY, -centerGap, horizonY, hudColor, 2.2);
    strokeBackedLine(centerGap, horizonY, horizonSpan, horizonY, hudColor, 2.2);

    // Subtle horizon wing-edge upward reference ticks
    strokeBackedLine(-horizonSpan, horizonY, -horizonSpan, horizonY + 6 * scale, hudColor, 1.8);
    strokeBackedLine(horizonSpan, horizonY, horizonSpan, horizonY + 6 * scale, hudColor, 1.8);

    // Pitch ladder rungs every 10° from -60° to +60°
    const rungInner = 34 * scale;
    const rungOuter = 82 * scale;
    const endTickLen = 8 * scale;
    setFont(11 * scale, '700');
    ctx.textBaseline = 'middle';

    for (let deg = -60; deg <= 60; deg += 10) {
      if (deg === 0) continue;
      const y = (pitchDeg - deg) * pxPerDeg;
      if (Math.abs(y) > halfH + 80 * scale) continue;

      const isPositive = deg > 0;
      const tickDir = isPositive ? 1 : -1; // Downward ticks above horizon, upward below

      if (isPositive) {
        setDash([]);
      } else {
        setDash([7 * scale, 5 * scale]);
      }

      // Left bar
      strokeBackedLine(-rungOuter, y, -rungInner, y, hudColor, 1.7);
      // Right bar
      strokeBackedLine(rungInner, y, rungOuter, y, hudColor, 1.7);

      // Solid end ticks pointing back toward the horizon
      setDash([]);
      strokeBackedLine(-rungOuter, y, -rungOuter, y + tickDir * endTickLen, hudColor, 1.7);
      strokeBackedLine(rungOuter, y, rungOuter, y + tickDir * endTickLen, hudColor, 1.7);

      // Degree labels outside both ends
      const label = deg > 0 ? `+${deg}` : `${deg}`;
      applyShadow(4, 1);
      ctx.fillStyle = hudColor;
      ctx.textAlign = 'right';
      ctx.fillText(label, -rungOuter - 7 * scale, y);
      ctx.textAlign = 'left';
      ctx.fillText(label, rungOuter + 7 * scale, y);
    }

    ctx.restore();
    ctx.restore();

    // Subtle aperture corner brackets for crisp military HUD framing
    const cornerLen = 14 * scale;
    clearShadow();
    ctx.strokeStyle = COLORS.primaryDim;
    ctx.lineWidth = 1.4;
    const corners = [
      [cx - halfW, cy - halfH, 1, 1],
      [cx + halfW, cy - halfH, -1, 1],
      [cx - halfW, cy + halfH, 1, -1],
      [cx + halfW, cy + halfH, -1, -1],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [x, y, sx, sy] = corners[i];
      ctx.beginPath();
      ctx.moveTo(x + sx * cornerLen, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * cornerLen);
      ctx.stroke();
    }

    // Top curved bank-angle arc (-60° .. +60°)
    const arcRadius = halfH + 10 * scale;
    const startAngle = -Math.PI / 2 - 60 * DEG2RAD;
    const endAngle = -Math.PI / 2 + 60 * DEG2RAD;

    clearShadow();
    ctx.beginPath();
    ctx.arc(cx, cy, arcRadius, startAngle, endAngle);
    ctx.strokeStyle = COLORS.shadow;
    ctx.lineWidth = 3.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, arcRadius, startAngle, endAngle);
    ctx.strokeStyle = COLORS.primaryDim;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Bank angle tick marks
    const bankTicks = [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60];
    for (let i = 0; i < bankTicks.length; i++) {
      const deg = bankTicks[i];
      const ang = -Math.PI / 2 + deg * DEG2RAD;
      const isMajor = deg === 0 || Math.abs(deg) === 30 || Math.abs(deg) === 45 || Math.abs(deg) === 60;
      const innerR = arcRadius;
      const outerR = arcRadius + (isMajor ? 9 : 5) * scale;
      strokeBackedLine(
        cx + Math.cos(ang) * innerR,
        cy + Math.sin(ang) * innerR,
        cx + Math.cos(ang) * outerR,
        cy + Math.sin(ang) * outerR,
        deg === 0 ? COLORS.cyan : hudColor,
        isMajor ? 1.8 : 1.3,
      );
    }

    // Fixed 0° top reference caret above arc
    const topY = cy - arcRadius - 10 * scale;
    applyShadow(3, 1);
    ctx.fillStyle = COLORS.cyan;
    ctx.beginPath();
    ctx.moveTo(cx, topY + 7 * scale);
    ctx.lineTo(cx - 4.5 * scale, topY);
    ctx.lineTo(cx + 4.5 * scale, topY);
    ctx.closePath();
    ctx.fill();

    // Dynamic roll triangle pointer inside arc
    const clampedRoll = clamp(rollDeg, -60, 60);
    const ptrAng = -Math.PI / 2 + clampedRoll * DEG2RAD;
    ctx.save();
    ctx.translate(cx + Math.cos(ptrAng) * (arcRadius - 2 * scale), cy + Math.sin(ptrAng) * (arcRadius - 2 * scale));
    ctx.rotate(clampedRoll * DEG2RAD);
    applyShadow(4, 1);
    ctx.fillStyle = Math.abs(rollDeg) > 45 ? COLORS.amber : COLORS.primary;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-5.5 * scale, 9 * scale);
    ctx.lineTo(5.5 * scale, 9 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Fixed center aircraft waterline / boresight reticle (- v -)
    const wingOut = 28 * scale;
    const wingIn = 10 * scale;
    const vDrop = 7 * scale;

    clearShadow();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - wingOut, cy);
    ctx.lineTo(cx - wingIn, cy);
    ctx.lineTo(cx, cy + vDrop);
    ctx.lineTo(cx + wingIn, cy);
    ctx.lineTo(cx + wingOut, cy);
    ctx.strokeStyle = COLORS.shadow;
    ctx.lineWidth = 4.6;
    ctx.stroke();

    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 2.3;
    ctx.stroke();

    // Center boresight dot
    ctx.beginPath();
    ctx.arc(cx, cy, 2.3 * scale, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.primary;
    ctx.fill();

    return { halfW, halfH, arcTopY: topY };
  }

  // ---------------------------------------------------------------------------
  // 2. Left Airspeed Tape (Knots)
  // ---------------------------------------------------------------------------
  function drawAirspeedTape(tapeRightX, cy, tapeH, scale, knots, isStalling) {
    const tapeW = 66 * scale;
    const leftX = tapeRightX - tapeW;
    const topY = cy - tapeH * 0.5;
    const bottomY = cy + tapeH * 0.5;
    const pxPerKnot = 3.2 * scale;
    const accent = isStalling ? COLORS.red : COLORS.primary;

    // Subtle dark translucent rail
    drawPanel(leftX, topY, tapeW, tapeH, {
      fill: COLORS.railBg,
      stroke: null,
      radius: 4,
    });

    // Top label with subtle dark backing pill for sky-contrast legibility
    drawPanel(tapeRightX - tapeW, topY - 21 * scale, tapeW, 17 * scale, {
      fill: COLORS.panelBg,
      stroke: COLORS.primaryDim,
      radius: 3,
      lineWidth: 1,
    });
    applyShadow(4, 1);
    setFont(10.5 * scale, '700');
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPD · KTS', tapeRightX - tapeW * 0.5, topY - 12.5 * scale);

    // Clipped scrolling tape
    ctx.save();
    ctx.beginPath();
    ctx.rect(leftX, topY, tapeW, tapeH);
    ctx.clip();

    // Red danger band below stall speed (~47 KTS)
    const stallY = cy - (STALL_KNOTS - knots) * pxPerKnot;
    const zeroY = cy - (0 - knots) * pxPerKnot;
    if (stallY < bottomY && zeroY > topY) {
      const bandTop = Math.max(topY, stallY);
      const bandBottom = Math.min(bottomY, zeroY);
      if (bandBottom > bandTop) {
        clearShadow();
        ctx.fillStyle = 'rgba(255, 77, 79, 0.34)';
        ctx.fillRect(tapeRightX - 7 * scale, bandTop, 7 * scale, bandBottom - bandTop);
        ctx.fillStyle = COLORS.red;
        ctx.fillRect(tapeRightX - 3 * scale, bandTop, 3 * scale, bandBottom - bandTop);
      }
    }

    // Amber caution band between stall speed and minFlySpeed (~54 KTS)
    const minFlyY = cy - (MIN_FLY_KNOTS - knots) * pxPerKnot;
    if (minFlyY < bottomY && stallY > topY) {
      const bandTop = Math.max(topY, minFlyY);
      const bandBottom = Math.min(bottomY, stallY);
      if (bandBottom > bandTop) {
        clearShadow();
        ctx.fillStyle = 'rgba(255, 176, 32, 0.45)';
        ctx.fillRect(tapeRightX - 4 * scale, bandTop, 4 * scale, bandBottom - bandTop);
      }
    }

    // Vne high-speed marker band
    const vneY = cy - (VNE_KNOTS - knots) * pxPerKnot;
    if (vneY > topY) {
      clearShadow();
      ctx.fillStyle = 'rgba(255, 77, 79, 0.55)';
      ctx.fillRect(tapeRightX - 4 * scale, topY, 4 * scale, Math.max(0, vneY - topY));
    }

    // Tick marks every 10 kts, labeled every 20 kts
    const visibleSpanKnots = (tapeH * 0.5) / pxPerKnot + 15;
    const minTick = Math.max(0, Math.floor((knots - visibleSpanKnots) / 10) * 10);
    const maxTick = Math.ceil((knots + visibleSpanKnots) / 10) * 10;

    setFont(11 * scale, '600');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let spd = minTick; spd <= maxTick; spd += 10) {
      const y = cy - (spd - knots) * pxPerKnot;
      if (y < topY - 12 || y > bottomY + 12) continue;

      const isMajor = spd % 20 === 0;
      const tickLen = (isMajor ? 12 : 7) * scale;
      const tickColor = spd < STALL_KNOTS ? COLORS.red : COLORS.primary;

      strokeBackedLine(tapeRightX - tickLen, y, tapeRightX, y, tickColor, isMajor ? 1.8 : 1.2);

      if (isMajor) {
        applyShadow(4, 1);
        ctx.fillStyle = tickColor;
        ctx.fillText(String(spd), tapeRightX - tickLen - 5 * scale, y);
      }
    }

    ctx.restore();

    // Crisp right vertical rail border + top/bottom caps
    strokeBackedLine(tapeRightX, topY, tapeRightX, bottomY, accent, 1.8);
    strokeBackedLine(tapeRightX - 10 * scale, topY, tapeRightX, topY, accent, 1.8);
    strokeBackedLine(tapeRightX - 10 * scale, bottomY, tapeRightX, bottomY, accent, 1.8);

    // Center digital readout pointer box
    const boxW = 62 * scale;
    const boxH = 30 * scale;
    const ptrW = 9 * scale;
    const bx = tapeRightX - ptrW - boxW;
    const by = cy - boxH * 0.5;

    clearShadow();
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + boxW, by);
    ctx.lineTo(bx + boxW, cy - 6 * scale);
    ctx.lineTo(tapeRightX - 1, cy);
    ctx.lineTo(bx + boxW, cy + 6 * scale);
    ctx.lineTo(bx + boxW, by + boxH);
    ctx.lineTo(bx, by + boxH);
    ctx.closePath();
    ctx.fillStyle = isStalling ? COLORS.redBg : COLORS.panelBgStrong;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    applyShadow(3, 1);
    setFont(16 * scale, '700');
    ctx.fillStyle = isStalling ? COLORS.red : COLORS.whiteTint;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.max(0, Math.round(knots))), bx + boxW - 6 * scale, cy + 0.5);
  }

  // ---------------------------------------------------------------------------
  // 3. Right Altitude Tape (Feet + AGL Ground Clearance)
  // ---------------------------------------------------------------------------
  function drawAltitudeTape(tapeLeftX, cy, tapeH, scale, altFeet, aglMeters, terrainWarning, isGrounded) {
    const tapeW = 72 * scale;
    const topY = cy - tapeH * 0.5;
    const bottomY = cy + tapeH * 0.5;
    const pxPerFoot = 0.62 * scale;
    const accent = terrainWarning ? COLORS.amber : COLORS.primary;

    drawPanel(tapeLeftX, topY, tapeW, tapeH, {
      fill: COLORS.railBg,
      stroke: null,
      radius: 4,
    });

    drawPanel(tapeLeftX, topY - 21 * scale, tapeW, 17 * scale, {
      fill: COLORS.panelBg,
      stroke: COLORS.primaryDim,
      radius: 3,
      lineWidth: 1,
    });
    applyShadow(4, 1);
    setFont(10.5 * scale, '700');
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ALT · FT', tapeLeftX + tapeW * 0.5, topY - 12.5 * scale);

    ctx.save();
    ctx.beginPath();
    ctx.rect(tapeLeftX, topY, tapeW, tapeH);
    ctx.clip();

    // Sea-level reference line (0 ft)
    const seaY = cy - (0 - altFeet) * pxPerFoot;
    if (seaY > topY - 4 && seaY < bottomY + 4) {
      clearShadow();
      ctx.fillStyle = 'rgba(46, 230, 214, 0.25)';
      ctx.fillRect(tapeLeftX, seaY, tapeW, Math.max(0, bottomY - seaY));
      strokeBackedLine(tapeLeftX, seaY, tapeLeftX + tapeW, seaY, COLORS.cyan, 1.6);
    }

    // Tick marks every 50 ft, labeled every 100 ft
    const visibleSpanFeet = (tapeH * 0.5) / pxPerFoot + 75;
    const minTick = Math.floor((altFeet - visibleSpanFeet) / 50) * 50;
    const maxTick = Math.ceil((altFeet + visibleSpanFeet) / 50) * 50;

    setFont(11 * scale, '600');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (let ft = minTick; ft <= maxTick; ft += 50) {
      if (ft < -50) continue;
      const y = cy - (ft - altFeet) * pxPerFoot;
      if (y < topY - 12 || y > bottomY + 12) continue;

      const isMajor = ft % 100 === 0;
      const tickLen = (isMajor ? 12 : 7) * scale;
      const tickColor = ft <= 0 ? COLORS.cyan : COLORS.primary;

      strokeBackedLine(tapeLeftX, y, tapeLeftX + tickLen, y, tickColor, isMajor ? 1.8 : 1.2);

      if (isMajor) {
        applyShadow(4, 1);
        ctx.fillStyle = tickColor;
        ctx.fillText(String(ft), tapeLeftX + tickLen + 5 * scale, y);
      }
    }

    ctx.restore();

    // Crisp left vertical rail border + top/bottom caps
    strokeBackedLine(tapeLeftX, topY, tapeLeftX, bottomY, accent, 1.8);
    strokeBackedLine(tapeLeftX, topY, tapeLeftX + 10 * scale, topY, accent, 1.8);
    strokeBackedLine(tapeLeftX, bottomY, tapeLeftX + 10 * scale, bottomY, accent, 1.8);

    // Center digital readout pointer box
    const boxW = 68 * scale;
    const boxH = 30 * scale;
    const ptrW = 9 * scale;
    const bx = tapeLeftX + ptrW;
    const by = cy - boxH * 0.5;

    clearShadow();
    ctx.beginPath();
    ctx.moveTo(bx + boxW, by);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx, cy - 6 * scale);
    ctx.lineTo(tapeLeftX + 1, cy);
    ctx.lineTo(bx, cy + 6 * scale);
    ctx.lineTo(bx, by + boxH);
    ctx.lineTo(bx + boxW, by + boxH);
    ctx.closePath();
    ctx.fillStyle = terrainWarning ? COLORS.amberBg : COLORS.panelBgStrong;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    applyShadow(3, 1);
    setFont(16 * scale, '700');
    ctx.fillStyle = terrainWarning ? COLORS.amber : COLORS.whiteTint;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(altFeet)), bx + 7 * scale, cy + 0.5);

    // Compact AGL ground-clearance readout underneath the altitude tape
    const aglY = bottomY + 8 * scale;
    const aglW = tapeW + 8 * scale;
    const aglH = 24 * scale;
    const lowAgl = !isGrounded && aglMeters < 22;
    const aglColor = terrainWarning || lowAgl ? COLORS.amber : COLORS.cyan;

    drawPanel(tapeLeftX, aglY, aglW, aglH, {
      fill: terrainWarning ? COLORS.amberBg : COLORS.panelBgStrong,
      stroke: aglColor,
      radius: 4,
      lineWidth: 1.3,
    });

    applyShadow(3, 1);
    setFont(11 * scale, '700');
    ctx.fillStyle = aglColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const aglVal = Math.max(0, Math.round(aglMeters));
    ctx.fillText(isGrounded ? `AGL ${aglVal}m · GND` : `AGL ${aglVal}m`, tapeLeftX + 6 * scale, aglY + aglH * 0.5 + 0.5);
  }

  // ---------------------------------------------------------------------------
  // 4. Top-Center Heading Tape + Next-Ring Bearing Carrot
  // ---------------------------------------------------------------------------
  function drawHeadingTape(cx, scale, headingDeg, nextRing, pos) {
    const stripW = clamp(width * 0.29, 240, 380);
    const stripH = 38 * scale;
    const topY = 16 * scale;
    const leftX = cx - stripW * 0.5;
    const pxPerDeg = stripW / 92; // ~92° visible span

    drawPanel(leftX, topY, stripW, stripH, {
      fill: COLORS.panelBg,
      stroke: COLORS.primaryDim,
      radius: 5,
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(leftX + 2, topY, stripW - 4, stripH);
    ctx.clip();

    const halfSpanSteps = Math.ceil(((stripW * 0.5) / pxPerDeg) / 5) + 1;
    const minOffset = -halfSpanSteps * 5;
    const maxOffset = halfSpanSteps * 5;
    const baseDeg = Math.floor(headingDeg / 5) * 5;

    setFont(11 * scale, '700');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    for (let d = baseDeg + minOffset; d <= baseDeg + maxOffset; d += 5) {
      const diff = angleDiffDeg(d, headingDeg);
      const x = cx + diff * pxPerDeg;
      if (x < leftX - 10 || x > leftX + stripW + 10) continue;

      const normD = normHeading(d);
      const isCardinal = COMPASS_POINTS[normD] !== undefined;
      const isTen = normD % 10 === 0;
      const isThirty = normD % 30 === 0;
      const tickH = (isCardinal ? 11 : isTen ? 8 : 5) * scale;

      strokeBackedLine(
        x,
        topY + stripH - tickH,
        x,
        topY + stripH,
        isCardinal ? COLORS.cyan : COLORS.primary,
        isCardinal ? 1.8 : 1.2,
      );

      if (isCardinal) {
        applyShadow(3, 1);
        ctx.fillStyle = COLORS.cyan;
        ctx.fillText(COMPASS_POINTS[normD], x, topY + 6 * scale);
      } else if (isThirty) {
        applyShadow(3, 1);
        ctx.fillStyle = COLORS.primary;
        ctx.fillText(String(normD / 10).padStart(2, '0'), x, topY + 6 * scale);
      }
    }

    // Golden bearing carrot pointing toward next uncollected ring
    if (nextRing) {
      const dx = nextRing.x - pos.x;
      const dz = nextRing.z - pos.z;
      const bearingDeg = normHeading(Math.atan2(dx, -dz) * RAD2DEG);
      const rel = angleDiffDeg(bearingDeg, headingDeg);
      const rawX = cx + rel * pxPerDeg;
      const clampedX = clamp(rawX, leftX + 10 * scale, leftX + stripW - 10 * scale);
      const isClamped = Math.abs(rawX - clampedX) > 1;

      applyShadow(4, 1);
      ctx.fillStyle = COLORS.gold;
      if (!isClamped) {
        // Upward golden carrot right along bottom rail
        ctx.beginPath();
        ctx.moveTo(clampedX, topY + stripH - 13 * scale);
        ctx.lineTo(clampedX - 6 * scale, topY + stripH - 3 * scale);
        ctx.lineTo(clampedX + 6 * scale, topY + stripH - 3 * scale);
        ctx.closePath();
        ctx.fill();
      } else {
        // Side chevron indicator when ring is outside the 90° tape FOV
        const dir = rel > 0 ? 1 : -1;
        const edgeY = topY + stripH * 0.5;
        ctx.beginPath();
        ctx.moveTo(clampedX + dir * 5 * scale, edgeY);
        ctx.lineTo(clampedX - dir * 4 * scale, edgeY - 5.5 * scale);
        ctx.lineTo(clampedX - dir * 4 * scale, edgeY + 5.5 * scale);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();

    // Center heading lubber triangle + crisp HDG digital box underneath
    const boxW = 86 * scale;
    const boxH = 22 * scale;
    const boxY = topY + stripH + 4 * scale;

    applyShadow(3, 1);
    ctx.fillStyle = COLORS.primary;
    ctx.beginPath();
    ctx.moveTo(cx, topY + stripH - 2);
    ctx.lineTo(cx - 5 * scale, boxY);
    ctx.lineTo(cx + 5 * scale, boxY);
    ctx.closePath();
    ctx.fill();

    drawPanel(cx - boxW * 0.5, boxY, boxW, boxH, {
      fill: COLORS.panelBgStrong,
      stroke: COLORS.primary,
      radius: 4,
      lineWidth: 1.5,
    });

    applyShadow(3, 1);
    setFont(12.5 * scale, '700');
    ctx.fillStyle = COLORS.whiteTint;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`HDG ${pad3(headingDeg)}°`, cx, boxY + boxH * 0.5 + 0.5);

    return boxY + boxH;
  }

  // ---------------------------------------------------------------------------
  // 5. Top-Right Circular Mini Radar & Ring Score Panel
  // ---------------------------------------------------------------------------
  function drawMiniRadarAndScore(scale, telemetry, ringState, nextRing, animTime) {
    const minDim = Math.min(width, height);
    const radarR = clamp(minDim * 0.098, 54, 84);
    const margin = 18 * scale;
    const rx = width - margin - radarR;
    const ry = 18 * scale + radarR;
    const radarRangeMeters = 1500;
    const radarScale = (radarR - 6 * scale) / radarRangeMeters;
    const headingRad = normHeading(telemetry.headingDeg) * DEG2RAD;
    const pos = telemetry.position;

    // Circular radar bezel & background
    clearShadow();
    ctx.beginPath();
    ctx.arc(rx, ry, radarR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2, 18, 14, 0.68)';
    ctx.fill();
    ctx.strokeStyle = COLORS.primaryDim;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner range rings (33% and 66%) + faint crosshairs
    ctx.strokeStyle = COLORS.primaryFaint;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx, ry, radarR * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, ry, radarR * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rx - radarR, ry);
    ctx.lineTo(rx + radarR, ry);
    ctx.moveTo(rx, ry - radarR);
    ctx.lineTo(rx, ry + radarR);
    ctx.stroke();

    // Clipped heading-up world projection
    ctx.save();
    ctx.beginPath();
    ctx.arc(rx, ry, radarR - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(-headingRad);

    // Emerald island silhouettes from ISLANDS
    for (let i = 0; i < ISLANDS.length; i++) {
      const isl = ISLANDS[i];
      const ix = (isl.x - pos.x) * radarScale;
      const iz = (isl.z - pos.z) * radarScale;
      const radX = Math.max(3, isl.radiusX * radarScale);
      const radZ = Math.max(3, isl.radiusZ * radarScale);

      ctx.beginPath();
      if (typeof ctx.ellipse === 'function') {
        ctx.ellipse(ix, iz, radX, radZ, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(ix, iz, (radX + radZ) * 0.5, 0, Math.PI * 2);
      }
      ctx.fillStyle = COLORS.islandFill;
      ctx.fill();
      ctx.strokeStyle = COLORS.islandStroke;
      ctx.lineWidth = 1;
      ctx.stroke();

      if (isl.hasSnow) {
        ctx.beginPath();
        ctx.arc(ix, iz, Math.min(radX, radZ) * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.snowFill;
        ctx.fill();
      }
    }

    // Crisp Runway strip from RUNWAY
    const rwyX = (RUNWAY.centerX - pos.x) * radarScale;
    const rwyZ = (RUNWAY.centerZ - pos.z) * radarScale;
    const rwyW = Math.max(3.2, RUNWAY.width * radarScale);
    const rwyL = Math.max(12, RUNWAY.length * radarScale);
    ctx.fillStyle = COLORS.whiteTint;
    ctx.fillRect(rwyX - rwyW * 0.5, rwyZ - rwyL * 0.5, rwyW, rwyL);
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 1;
    ctx.strokeRect(rwyX - rwyW * 0.5, rwyZ - rwyL * 0.5, rwyW, rwyL);

    // Uncollected rings as golden dots
    const rings = Array.isArray(ringState.rings) ? ringState.rings : [];
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (!r || r.collected) continue;
      if (nextRing && r.id === nextRing.id) continue;
      const rxPos = (r.x - pos.x) * radarScale;
      const rzPos = (r.z - pos.z) * radarScale;
      const dist = Math.hypot(rxPos, rzPos);
      if (dist <= radarR - 5) {
        ctx.beginPath();
        ctx.arc(rxPos, rzPos, 2.8 * scale, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.gold;
        ctx.fill();
      }
    }

    ctx.restore(); // End world rotation
    ctx.restore(); // End radar clip

    // Pulsing bright gold diamond for the nearest/next ring (clamped to rim if out of range)
    if (nextRing) {
      const dx = nextRing.x - pos.x;
      const dz = nextRing.z - pos.z;
      const cosH = Math.cos(headingRad);
      const sinH = Math.sin(headingRad);
      const localRight = dx * cosH + dz * sinH;
      const localFwd = dx * sinH - dz * cosH;

      let px = localRight * radarScale;
      let py = -localFwd * radarScale;
      const d = Math.hypot(px, py);
      const maxR = radarR - 7 * scale;
      if (d > maxR && d > 0.001) {
        px = (px / d) * maxR;
        py = (py / d) * maxR;
      }

      const pulse = 0.72 + 0.28 * Math.sin(animTime * 6.5);
      const dia = (4.8 + 1.4 * pulse) * scale;

      ctx.save();
      ctx.translate(rx + px, ry + py);
      applyShadow(6, 0);
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.moveTo(0, -dia);
      ctx.lineTo(dia, 0);
      ctx.lineTo(0, dia);
      ctx.lineTo(-dia, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 210, 63, ${0.4 + 0.5 * pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, dia + 3.5 * pulse * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Rotating compass North marker on radar bezel (kept upright)
    const northAng = -Math.PI / 2 - headingRad;
    const nx = rx + Math.cos(northAng) * (radarR - 10 * scale);
    const ny = ry + Math.sin(northAng) * (radarR - 10 * scale);
    clearShadow();
    ctx.beginPath();
    ctx.arc(nx, ny, 7.5 * scale, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.panelBgStrong;
    ctx.fill();
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    setFont(9.5 * scale, '800');
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);

    // Fixed center aircraft chevron (pointing up = nose direction)
    applyShadow(4, 1);
    ctx.fillStyle = COLORS.primary;
    ctx.beginPath();
    ctx.moveTo(rx, ry - 7 * scale);
    ctx.lineTo(rx - 5.5 * scale, ry + 5.5 * scale);
    ctx.lineTo(rx, ry + 2.5 * scale);
    ctx.lineTo(rx + 5.5 * scale, ry + 5.5 * scale);
    ctx.closePath();
    ctx.fill();

    // Subtle range caption on bottom inside of radar
    setFont(9 * scale, '600');
    ctx.fillStyle = COLORS.primaryDim;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('1.5KM', rx, ry + radarR - 4 * scale);

    // --- Ring Score Panel directly below the Mini Radar ---
    const panelW = Math.max(radarR * 2 + 8 * scale, 152 * scale);
    const panelX = width - margin - panelW;
    const panelY = ry + radarR + 10 * scale;
    const hasNext = Boolean(nextRing);
    const panelH = (hasNext ? 76 : 54) * scale;

    drawPanel(panelX, panelY, panelW, panelH, {
      fill: COLORS.panelBgStrong,
      stroke: COLORS.goldDim,
      radius: 6,
      lineWidth: 1.4,
    });

    // RINGS X / N
    applyShadow(3, 1);
    setFont(12 * scale, '700');
    ctx.fillStyle = COLORS.gold;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('RINGS', panelX + 10 * scale, panelY + 9 * scale);

    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.whiteTint;
    ctx.fillText(
      `${ringState.collectedCount} / ${ringState.totalCount}`,
      panelX + panelW - 10 * scale,
      panelY + 9 * scale,
    );

    // SCORE 0000
    setFont(12 * scale, '700');
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'left';
    ctx.fillText('SCORE', panelX + 10 * scale, panelY + 29 * scale);

    setFont(14 * scale, '800');
    ctx.fillStyle = COLORS.gold;
    ctx.textAlign = 'right';
    ctx.fillText(padScore(ringState.score), panelX + panelW - 10 * scale, panelY + 28 * scale);

    // Next Ring Distance & Elevation Delta
    if (nextRing) {
      const distM = Math.round(Math.hypot(
        nextRing.x - pos.x,
        (nextRing.y ?? pos.y) - pos.y,
        nextRing.z - pos.z,
      ));
      const altDelta = Math.round((nextRing.y ?? pos.y) - pos.y);
      const altTag = altDelta > 6 ? `▲+${altDelta}m` : altDelta < -6 ? `▼${altDelta}m` : 'LEVEL';

      clearShadow();
      ctx.strokeStyle = COLORS.primaryFaint;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(panelX + 8 * scale, panelY + 50 * scale);
      ctx.lineTo(panelX + panelW - 8 * scale, panelY + 50 * scale);
      ctx.stroke();

      applyShadow(3, 1);
      setFont(10.5 * scale, '600');
      ctx.fillStyle = COLORS.gold;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`NEXT ${distM}m`, panelX + 10 * scale, panelY + 56 * scale);

      ctx.fillStyle = COLORS.primary;
      ctx.textAlign = 'right';
      ctx.fillText(altTag, panelX + panelW - 10 * scale, panelY + 56 * scale);
    }

    return { panelX, panelY, panelW, panelH };
  }

  // ---------------------------------------------------------------------------
  // 6. Bottom-Left Throttle Gauge (0% – 100%)
  // ---------------------------------------------------------------------------
  function drawThrottleGauge(scale, throttle) {
    const margin = 18 * scale;
    const panelW = 114 * scale;
    const panelH = 152 * scale;
    const px = margin;
    const py = height - margin - panelH;
    const pct = Math.round(clamp(throttle, 0, 1) * 100);
    const regime = getThrottleRegime(throttle);

    drawPanel(px, py, panelW, panelH, {
      fill: COLORS.panelBgStrong,
      stroke: COLORS.primaryDim,
      radius: 6,
      lineWidth: 1.4,
    });

    // Header
    applyShadow(3, 1);
    setFont(10.5 * scale, '700');
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('THROTTLE', px + 10 * scale, py + 8 * scale);

    // Vertical throttle track
    const barX = px + 14 * scale;
    const barY = py + 28 * scale;
    const barW = 20 * scale;
    const barH = 108 * scale;

    clearShadow();
    drawRoundedRectPath(barX, barY, barW, barH, 3);
    ctx.fillStyle = 'rgba(0, 12, 10, 0.72)';
    ctx.fill();
    ctx.strokeStyle = COLORS.primaryDim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing throttle fill
    const fillH = clamp(throttle, 0, 1) * (barH - 4);
    if (fillH > 0.5) {
      let fillStyle = regime.color;
      if (typeof ctx.createLinearGradient === 'function') {
        const grad = ctx.createLinearGradient(barX, barY + barH, barX, barY);
        grad.addColorStop(0, COLORS.cyan);
        grad.addColorStop(0.55, COLORS.primary);
        grad.addColorStop(0.85, COLORS.gold);
        grad.addColorStop(1, COLORS.amber);
        fillStyle = grad;
      }

      ctx.save();
      ctx.shadowColor = regime.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = fillStyle;
      ctx.fillRect(barX + 2, barY + barH - 2 - fillH, barW - 4, fillH);
      ctx.restore();
    }

    // Tick marks at 25 / 50 / 75 / 100%
    const ticks = [0.25, 0.5, 0.75, 1.0];
    clearShadow();
    for (let i = 0; i < ticks.length; i++) {
      const ty = barY + barH - ticks[i] * barH;
      ctx.beginPath();
      ctx.moveTo(barX + barW, ty);
      ctx.lineTo(barX + barW + (ticks[i] === 0.5 || ticks[i] === 1 ? 6 : 4) * scale, ty);
      ctx.strokeStyle = COLORS.primaryDim;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Active throttle pointer triangle
    const leverY = barY + barH - clamp(throttle, 0, 1) * barH;
    ctx.fillStyle = regime.color;
    ctx.beginPath();
    ctx.moveTo(barX - 1, leverY);
    ctx.lineTo(barX - 7 * scale, leverY - 4 * scale);
    ctx.lineTo(barX - 7 * scale, leverY + 4 * scale);
    ctx.closePath();
    ctx.fill();

    // Bold numeric percentage & regime tag on the right side of the bar
    const textX = barX + barW + 12 * scale;
    applyShadow(3, 1);
    setFont(20 * scale, '800');
    ctx.fillStyle = COLORS.whiteTint;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${pct}%`, textX, barY + 18 * scale);

    setFont(11.5 * scale, '800');
    ctx.fillStyle = regime.color;
    ctx.fillText(regime.label, textX, barY + 48 * scale);

    setFont(9 * scale, '600');
    ctx.fillStyle = COLORS.primaryDim;
    ctx.fillText('SHIFT +', textX, barY + 76 * scale);
    ctx.fillText('CTRL  -', textX, barY + 90 * scale);

    return { rightX: px + panelW, topY: py };
  }

  // ---------------------------------------------------------------------------
  // 7. Top-Left Compact Flight Badge
  // ---------------------------------------------------------------------------
  function drawTopLeftBadge(scale, telemetry, uiState) {
    const x = 18 * scale;
    const y = 16 * scale;
    const w = 228 * scale;
    const h = 58 * scale;

    drawPanel(x, y, w, h, {
      fill: COLORS.panelBgStrong,
      stroke: COLORS.primaryDim,
      radius: 6,
      lineWidth: 1.3,
    });

    // Title row with crisp vector aircraft icon
    const iconX = x + 15 * scale;
    const iconY = y + 14.5 * scale;
    clearShadow();
    ctx.fillStyle = COLORS.primary;
    ctx.beginPath();
    ctx.moveTo(iconX + 6 * scale, iconY);
    ctx.lineTo(iconX - 4 * scale, iconY - 4.5 * scale);
    ctx.lineTo(iconX - 2 * scale, iconY);
    ctx.lineTo(iconX - 4 * scale, iconY + 4.5 * scale);
    ctx.closePath();
    ctx.fill();

    applyShadow(3, 1);
    setFont(13 * scale, '800');
    ctx.fillStyle = COLORS.primary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('SKYVOYAGER', x + 26 * scale, y + 8 * scale);

    const camLabel = String(telemetry.cameraMode || 'CHASE').toUpperCase();
    setFont(10.5 * scale, '700');
    ctx.fillStyle = COLORS.cyan;
    ctx.textAlign = 'right';
    ctx.fillText(`CAM: ${camLabel}`, x + w - 10 * scale, y + 10 * scale);

    // Divider
    clearShadow();
    ctx.strokeStyle = COLORS.primaryFaint;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 9 * scale, y + 30 * scale);
    ctx.lineTo(x + w - 9 * scale, y + 30 * scale);
    ctx.stroke();

    // G-LOAD & AUDIO status
    const gVal = Number.isFinite(telemetry.gLoad) ? telemetry.gLoad : 1.0;
    const highG = gVal > 3.5 || gVal < -0.5;
    applyShadow(3, 1);
    setFont(10.5 * scale, '700');
    ctx.textAlign = 'left';
    ctx.fillStyle = highG ? COLORS.amber : COLORS.whiteTint;
    ctx.fillText(`G-LOAD: ${gVal.toFixed(1)}G`, x + 10 * scale, y + 37 * scale);

    const muted = Boolean(uiState.muted);
    ctx.textAlign = 'right';
    ctx.fillStyle = muted ? COLORS.amber : COLORS.primary;
    ctx.fillText(muted ? 'AUDIO: MUTED' : 'AUDIO: ON', x + w - 10 * scale, y + 37 * scale);
  }

  // ---------------------------------------------------------------------------
  // 8. Warnings, Prompts, Score Flash, Course Complete & Keybinds
  // ---------------------------------------------------------------------------
  function drawWarningsAndBanners(cx, headingBottomY, horizonMeta, scale, telemetry, ringState, uiState, animTime) {
    const flashOn = Math.sin(animTime * 11) > -0.15;
    let alertY = headingBottomY + 12 * scale;

    // Prominent flashing red STALL warning
    const showStall = Boolean(telemetry.isStalling && !telemetry.crashed);
    if (showStall) {
      const bw = 216 * scale;
      const bh = 34 * scale;
      const sx = cx - bw * 0.5;
      drawPanel(sx, alertY, bw, bh, {
        fill: flashOn ? COLORS.redBg : 'rgba(60, 8, 12, 0.45)',
        stroke: flashOn ? COLORS.red : 'rgba(255, 77, 79, 0.5)',
        radius: 5,
        lineWidth: flashOn ? 2.2 : 1.5,
      });

      const stallColor = flashOn ? COLORS.red : 'rgba(255, 77, 79, 0.65)';
      // Crisp vector warning triangles flanking STALL
      clearShadow();
      ctx.strokeStyle = stallColor;
      ctx.lineWidth = 1.6;
      const triY = alertY + bh * 0.5;
      for (const side of [-1, 1]) {
        const tx = cx + side * 66 * scale;
        ctx.beginPath();
        ctx.moveTo(tx, triY - 7 * scale);
        ctx.lineTo(tx - 6.5 * scale, triY + 5.5 * scale);
        ctx.lineTo(tx + 6.5 * scale, triY + 5.5 * scale);
        ctx.closePath();
        ctx.stroke();
      }

      applyShadow(6, 1);
      setFont(16 * scale, '800');
      ctx.fillStyle = stallColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STALL', cx, alertY + bh * 0.5 + 0.5);
      alertY += bh + 8 * scale;
    }

    // Flashing amber PULL UP · TERRAIN warning
    const showTerrain = Boolean(telemetry.terrainWarning && !telemetry.crashed && !telemetry.isGrounded);
    if (showTerrain) {
      const bw = 250 * scale;
      const bh = 30 * scale;
      drawPanel(cx - bw * 0.5, alertY, bw, bh, {
        fill: flashOn ? COLORS.amberBg : 'rgba(52, 32, 4, 0.42)',
        stroke: COLORS.amber,
        radius: 5,
        lineWidth: flashOn ? 2 : 1.2,
      });
      applyShadow(4, 1);
      setFont(13.5 * scale, '800');
      ctx.fillStyle = flashOn ? COLORS.amber : 'rgba(255, 176, 32, 0.72)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▲ PULL UP · TERRAIN ▲', cx, alertY + bh * 0.5 + 0.5);
      alertY += bh + 8 * scale;
    }

    // Brief golden Ring Cleared flash banner
    const flashTimer = Number(uiState.scoreFlashTimer) || 0;
    if (flashTimer > 0 && !telemetry.crashed) {
      const alpha = clamp(flashTimer / 0.6, 0, 1);
      const label = uiState.lastRingLabel ? ` · ${String(uiState.lastRingLabel).toUpperCase()}` : '';
      const text = `+100 RING CLEARED!${label}`;
      ctx.save();
      ctx.globalAlpha = alpha;
      setFont(13.5 * scale, '800');
      const tw = ctx.measureText ? ctx.measureText(text).width : text.length * 8.5 * scale;
      const bw = Math.max(210 * scale, tw + 28 * scale);
      const bh = 30 * scale;
      drawPanel(cx - bw * 0.5, alertY, bw, bh, {
        fill: 'rgba(48, 36, 4, 0.80)',
        stroke: COLORS.gold,
        radius: 6,
        lineWidth: 1.8,
      });
      applyShadow(5, 1);
      ctx.fillStyle = COLORS.gold;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, alertY + bh * 0.5 + 0.5);
      ctx.restore();
      alertY += bh + 8 * scale;
    }

    // Course Complete celebration banner
    if (ringState.totalCount > 0 && ringState.collectedCount >= ringState.totalCount && !telemetry.crashed) {
      const bw = Math.min(width - 40, 440 * scale);
      const bh = 48 * scale;
      drawPanel(cx - bw * 0.5, alertY, bw, bh, {
        fill: 'rgba(20, 38, 22, 0.86)',
        stroke: COLORS.gold,
        radius: 7,
        lineWidth: 2,
      });
      applyShadow(5, 1);
      setFont(14 * scale, '800');
      ctx.fillStyle = COLORS.gold;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(
        `COURSE COMPLETE · ${ringState.collectedCount}/${ringState.totalCount} RINGS · SCORE ${ringState.score}`,
        cx,
        alertY + 9 * scale,
      );
      setFont(10.5 * scale, '600');
      ctx.fillStyle = COLORS.primary;
      ctx.fillText('FREE FLIGHT ACTIVE  ·  PRESS [R] TO RESTART ON RUNWAY', cx, alertY + 29 * scale);
    }

    // Contextual Runway Takeoff Prompt
    if (telemetry.isGrounded && !telemetry.crashed && telemetry.throttle < 0.35) {
      const promptText = 'ON RUNWAY · HOLD [SHIFT] FOR THRUST, [S] TO PULL UP';
      setFont(12.5 * scale, '700');
      const tw = ctx.measureText ? ctx.measureText(promptText).width : promptText.length * 7.8 * scale;
      const bw = Math.min(width - 40, tw + 28 * scale);
      const bh = 30 * scale;
      const py = Math.min(height - 76 * scale, height * 0.5 + horizonMeta.halfH + 22 * scale);

      drawPanel(cx - bw * 0.5, py, bw, bh, {
        fill: COLORS.panelBgStrong,
        stroke: COLORS.cyan,
        radius: 6,
        lineWidth: 1.5,
      });
      applyShadow(4, 1);
      ctx.fillStyle = COLORS.cyan;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(promptText, cx, py + bh * 0.5 + 0.5);
    }

    return showStall;
  }

  function drawKeybindLegend(scale, uiState, throttleRightX) {
    if (uiState.showHelp === false) return;

    const lineFull = '[W/S] Pitch  [A/D] Roll  [Q/E] Yaw  [Shift/Ctrl] Throttle  [C] Camera  [R] Runway  [B] Air Start  [M] Mute';
    const margin = 16 * scale;
    const minLeft = throttleRightX + 14 * scale;
    const availW = width - minLeft - margin;

    setFont(10.5 * scale, '600');
    const measuredW = ctx.measureText ? ctx.measureText(lineFull).width : lineFull.length * 6.4 * scale;

    if (measuredW + 24 * scale <= availW) {
      const bw = measuredW + 24 * scale;
      const bh = 26 * scale;
      // Prefer centered unless that collides with throttle gauge
      const bx = Math.max(minLeft, (width - bw) * 0.5);
      const by = height - margin - bh;

      drawPanel(bx, by, bw, bh, {
        fill: 'rgba(3, 18, 14, 0.62)',
        stroke: COLORS.primaryFaint,
        radius: 5,
        lineWidth: 1.1,
      });

      applyShadow(3, 1);
      ctx.fillStyle = COLORS.whiteTint;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lineFull, bx + bw * 0.5, by + bh * 0.5 + 0.5);
    } else {
      // Compact 2-line fallback on narrower viewports
      const l1 = '[W/S] Pitch  [A/D] Roll  [Q/E] Yaw  [Shift/Ctrl] Throttle';
      const l2 = '[C] Camera  [R] Runway  [B] Air Start  [M] Mute';
      const bw = Math.max(200, Math.min(availW, width - minLeft - margin));
      const bh = 38 * scale;
      const bx = minLeft;
      const by = height - margin - bh;

      drawPanel(bx, by, bw, bh, {
        fill: 'rgba(3, 18, 14, 0.66)',
        stroke: COLORS.primaryFaint,
        radius: 5,
        lineWidth: 1.1,
      });

      applyShadow(3, 1);
      setFont(9.5 * scale, '600');
      ctx.fillStyle = COLORS.whiteTint;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(l1, bx + bw * 0.5, by + bh * 0.30);
      ctx.fillText(l2, bx + bw * 0.5, by + bh * 0.72);
    }
  }

  // ---------------------------------------------------------------------------
  // 9. Dramatic Crash Overlay
  // ---------------------------------------------------------------------------
  function drawCrashOverlay(cx, cy, scale, telemetry, ringState) {
    // Subtle dark crimson vignette
    clearShadow();
    ctx.fillStyle = 'rgba(20, 4, 6, 0.44)';
    ctx.fillRect(0, 0, width, height);

    const cardW = Math.min(width - 40, 480 * scale);
    const cardH = 152 * scale;
    const x = cx - cardW * 0.5;
    const y = cy - cardH * 0.5;

    drawPanel(x, y, cardW, cardH, {
      fill: 'rgba(18, 5, 8, 0.88)',
      stroke: COLORS.red,
      radius: 8,
      lineWidth: 2.2,
    });

    // Inner technical border
    drawPanel(x + 6, y + 6, cardW - 12, cardH - 12, {
      fill: 'transparent',
      stroke: 'rgba(255, 77, 79, 0.38)',
      radius: 5,
      lineWidth: 1,
    });

    const isWater = telemetry.crashType === 'water';
    const title = isWater ? 'WATER DITCHING' : 'TERRAIN IMPACT';

    applyShadow(6, 2);
    setFont(26 * scale, '800');
    ctx.fillStyle = COLORS.red;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(title, cx, y + 22 * scale);

    setFont(12.5 * scale, '700');
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(
      `RINGS CLEARED: ${ringState.collectedCount} / ${ringState.totalCount}   ·   SCORE: ${ringState.score}`,
      cx,
      y + 66 * scale,
    );

    // Action prompt bar
    const btnY = y + 98 * scale;
    const btnW = cardW - 44 * scale;
    const btnH = 32 * scale;
    drawPanel(cx - btnW * 0.5, btnY, btnW, btnH, {
      fill: 'rgba(52, 245, 163, 0.12)',
      stroke: COLORS.primary,
      radius: 5,
      lineWidth: 1.4,
    });

    applyShadow(4, 1);
    setFont(12 * scale, '700');
    ctx.fillStyle = COLORS.primary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PRESS [R] TO RESPAWN ON RUNWAY  ·  [B] AIR START', cx, btnY + btnH * 0.5 + 0.5);
  }

  // ---------------------------------------------------------------------------
  // Main Render Entry Point
  // ---------------------------------------------------------------------------
  function render(rawTelemetry = {}, rawRingState = {}, rawUiState = {}) {
    const telemetry = {
      pitchDeg: Number.isFinite(rawTelemetry.pitchDeg) ? rawTelemetry.pitchDeg : 0,
      rollDeg: Number.isFinite(rawTelemetry.rollDeg) ? rawTelemetry.rollDeg : 0,
      headingDeg: normHeading(rawTelemetry.headingDeg),
      airspeedKnots: Number.isFinite(rawTelemetry.airspeedKnots) ? rawTelemetry.airspeedKnots : 0,
      altitudeFeet: Number.isFinite(rawTelemetry.altitudeFeet) ? rawTelemetry.altitudeFeet : 0,
      aglMeters: Number.isFinite(rawTelemetry.aglMeters) ? rawTelemetry.aglMeters : 0,
      throttle: clamp(Number.isFinite(rawTelemetry.throttle) ? rawTelemetry.throttle : 0, 0, 1),
      isStalling: Boolean(rawTelemetry.isStalling),
      isGrounded: Boolean(rawTelemetry.isGrounded),
      onRunway: Boolean(rawTelemetry.onRunway),
      crashed: Boolean(rawTelemetry.crashed),
      crashType: rawTelemetry.crashType || 'terrain',
      cameraMode: rawTelemetry.cameraMode || 'chase',
      terrainWarning: Boolean(rawTelemetry.terrainWarning),
      position: {
        x: Number.isFinite(rawTelemetry.position?.x) ? rawTelemetry.position.x : 0,
        y: Number.isFinite(rawTelemetry.position?.y) ? rawTelemetry.position.y : 0,
        z: Number.isFinite(rawTelemetry.position?.z) ? rawTelemetry.position.z : 0,
      },
      gLoad: Number.isFinite(rawTelemetry.gLoad) ? rawTelemetry.gLoad : 1.0,
    };

    const ringsArr = Array.isArray(rawRingState.rings) ? rawRingState.rings : [];
    const ringState = {
      collectedCount: Number.isFinite(rawRingState.collectedCount) ? rawRingState.collectedCount : 0,
      totalCount: Number.isFinite(rawRingState.totalCount) ? rawRingState.totalCount : ringsArr.length,
      score: Number.isFinite(rawRingState.score) ? rawRingState.score : 0,
      nextRing: rawRingState.nextRing || null,
      rings: ringsArr,
    };

    const uiState = {
      muted: Boolean(rawUiState.muted),
      showHelp: rawUiState.showHelp !== undefined ? Boolean(rawUiState.showHelp) : true,
      scoreFlashTimer: Number.isFinite(rawUiState.scoreFlashTimer) ? rawUiState.scoreFlashTimer : 0,
      lastRingLabel: rawUiState.lastRingLabel || '',
      elapsedSeconds: Number.isFinite(rawUiState.elapsedSeconds) ? rawUiState.elapsedSeconds : 0,
    };

    const animTime = uiState.elapsedSeconds > 0
      ? uiState.elapsedSeconds
      : (typeof performance !== 'undefined' ? performance.now() * 0.001 : Date.now() * 0.001);

    // Always update telemetry metrics snapshot even if headless/no-ctx
    metrics.width = width;
    metrics.height = height;
    metrics.lastPitchDeg = telemetry.pitchDeg;
    metrics.lastRollDeg = telemetry.rollDeg;
    metrics.lastKnots = telemetry.airspeedKnots;
    metrics.lastAltFeet = telemetry.altitudeFeet;
    metrics.lastThrottlePct = Math.round(telemetry.throttle * 100);
    metrics.stallShown = Boolean(telemetry.isStalling && !telemetry.crashed);
    metrics.crashedShown = Boolean(telemetry.crashed);
    metrics.ringCount = ringState.collectedCount;
    metrics.score = ringState.score;

    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.5;
    const scale = clamp(Math.min(width, height) / 820, 0.72, 1.32);
    const nextRing = findNextRing(ringState, telemetry.position);

    // Center Artificial Horizon
    const horizonMeta = drawArtificialHorizon(
      cx,
      cy,
      scale,
      telemetry.pitchDeg,
      telemetry.rollDeg,
      telemetry.isStalling,
    );

    // Side Tapes positioned symmetrically outside the horizon aperture
    const tapeOffset = clamp(Math.max(horizonMeta.halfW + 46 * scale, width * 0.22), 162, 305);
    const tapeH = clamp(height * 0.44, 200, 336);

    drawAirspeedTape(cx - tapeOffset, cy, tapeH, scale, telemetry.airspeedKnots, telemetry.isStalling);
    drawAltitudeTape(
      cx + tapeOffset,
      cy,
      tapeH,
      scale,
      telemetry.altitudeFeet,
      telemetry.aglMeters,
      telemetry.terrainWarning,
      telemetry.isGrounded,
    );

    // Top-Center Heading Strip
    const headingBottomY = drawHeadingTape(cx, scale, telemetry.headingDeg, nextRing, telemetry.position);

    // Top-Left Flight Badge
    drawTopLeftBadge(scale, telemetry, uiState);

    // Top-Right Mini Radar & Ring Score Panel
    drawMiniRadarAndScore(scale, telemetry, ringState, nextRing, animTime);

    // Bottom-Left Throttle Gauge
    const throttleMeta = drawThrottleGauge(scale, telemetry.throttle);

    // Warnings, Contextual Prompts & Celebration Banners
    drawWarningsAndBanners(
      cx,
      headingBottomY,
      horizonMeta,
      scale,
      telemetry,
      ringState,
      uiState,
      animTime,
    );

    // Bottom Keybind Legend
    drawKeybindLegend(scale, uiState, throttleMeta.rightX);

    // Crash Overlay (topmost when crashed)
    if (telemetry.crashed) {
      drawCrashOverlay(cx, cy, scale, telemetry, ringState);
    }

    clearShadow();
  }

  function getLastMetrics() {
    return { ...metrics };
  }

  return {
    resize,
    render,
    getLastMetrics,
  };
}
