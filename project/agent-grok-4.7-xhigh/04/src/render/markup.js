import {
  CASE,
  DATE_WINDOW,
  POWER_RESERVE,
  TOURBILLON,
  VIEW,
} from '../core/constants.js';
import { featureCenter, hourMarkers, minuteTicks, polarToCartesian } from '../core/geometry.js';
import { layoutGearTrain, spokePath } from '../core/gears.js';
import { hairspringPath, TOURBILLON_LAYOUT } from '../core/tourbillon.js';

function n(value) {
  return Number(value).toFixed(2);
}

function markerRect(marker) {
  const dx = marker.outer.x - marker.inner.x;
  const dy = marker.outer.y - marker.inner.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const half = marker.index % 3 === 0 ? 3.3 : 2.4;
  const a = { x: marker.inner.x + px * half, y: marker.inner.y + py * half };
  const b = { x: marker.outer.x + px * half, y: marker.outer.y + py * half };
  const c = { x: marker.outer.x - px * half, y: marker.outer.y - py * half };
  const d = { x: marker.inner.x - px * half, y: marker.inner.y - py * half };
  return `M${n(a.x)},${n(a.y)} L${n(b.x)},${n(b.y)} L${n(c.x)},${n(c.y)} L${n(d.x)},${n(d.y)} Z`;
}

function defsMarkup() {
  return `
    <defs>
      <radialGradient id="case-metal" cx="32%" cy="28%" r="78%">
        <stop offset="0%" stop-color="var(--case-hi)"/>
        <stop offset="46%" stop-color="var(--case-mid)"/>
        <stop offset="100%" stop-color="var(--case-lo)"/>
      </radialGradient>
      <linearGradient id="bezel-metal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="var(--case-hi)"/>
        <stop offset="50%" stop-color="var(--bezel)"/>
        <stop offset="100%" stop-color="var(--case-lo)"/>
      </linearGradient>
      <radialGradient id="dial-face" cx="50%" cy="42%" r="68%">
        <stop offset="0%" stop-color="var(--bridge-hi)"/>
        <stop offset="58%" stop-color="var(--dial)"/>
        <stop offset="100%" stop-color="var(--dial-deep)"/>
      </radialGradient>
      <linearGradient id="hand-metal" gradientUnits="userSpaceOnUse" x1="${VIEW.cx - 18}" y1="${VIEW.cy - 160}" x2="${VIEW.cx + 18}" y2="${VIEW.cy + 40}">
        <stop offset="0%" stop-color="var(--hand)"/>
        <stop offset="48%" stop-color="var(--hand-shade)"/>
        <stop offset="100%" stop-color="var(--hand)"/>
      </linearGradient>
      <linearGradient id="gear-metal" gradientUnits="userSpaceOnUse" x1="0" y1="-30" x2="0" y2="30">
        <stop offset="0%" stop-color="var(--gear)"/>
        <stop offset="100%" stop-color="var(--gear-deep)"/>
      </linearGradient>
      <linearGradient id="crystal-glare" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="rgba(255,255,255,0.42)"/>
        <stop offset="38%" stop-color="rgba(255,255,255,0.08)"/>
        <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
      </linearGradient>
      <radialGradient id="crystal-dome" cx="50%" cy="38%" r="70%">
        <stop offset="0%" stop-color="var(--crystal)"/>
        <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
      </radialGradient>
      <filter id="lume-glow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="1.6" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
      <filter id="case-shadow" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000" flood-opacity="0.45"/>
      </filter>
      <pattern id="perlage" width="10" height="10" patternUnits="userSpaceOnUse">
        <circle cx="5" cy="5" r="3.4" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="0.6"/>
      </pattern>
      <clipPath id="dial-clip">
        <circle cx="${VIEW.cx}" cy="${VIEW.cy}" r="${CASE.dial}"/>
      </clipPath>
    </defs>
  `;
}

function caseMarkup() {
  const { cx, cy } = VIEW;
  return `
    <g id="case" filter="url(#case-shadow)">
      <rect x="${cx + CASE.outer - 8}" y="${cy - 16}" width="22" height="32" rx="4" fill="url(#case-metal)" id="crown"/>
      <g id="crown-flutes" transform="translate(${cx + CASE.outer + 4} ${cy})">
        <rect x="-3" y="-12" width="6" height="24" rx="1.5" fill="var(--case-lo)"/>
      </g>
      <path d="M${cx - 78},${cy - CASE.outer + 18} C${cx - 70},${cy - CASE.outer - 28} ${cx - 28},${cy - CASE.outer - 34} ${cx - 18},${cy - CASE.outer + 6}" fill="url(#case-metal)"/>
      <path d="M${cx + 78},${cy - CASE.outer + 18} C${cx + 70},${cy - CASE.outer - 28} ${cx + 28},${cy - CASE.outer - 34} ${cx + 18},${cy - CASE.outer + 6}" fill="url(#case-metal)"/>
      <path d="M${cx - 78},${cy + CASE.outer - 18} C${cx - 70},${cy + CASE.outer + 28} ${cx - 28},${cy + CASE.outer + 34} ${cx - 18},${cy + CASE.outer - 6}" fill="url(#case-metal)"/>
      <path d="M${cx + 78},${cy + CASE.outer - 18} C${cx + 70},${cy + CASE.outer + 28} ${cx + 28},${cy + CASE.outer + 34} ${cx + 18},${cy + CASE.outer - 6}" fill="url(#case-metal)"/>
      <circle cx="${cx}" cy="${cy}" r="${CASE.outer}" fill="url(#case-metal)"/>
      <circle cx="${cx}" cy="${cy}" r="${CASE.bezelOuter}" fill="url(#bezel-metal)"/>
      <circle cx="${cx}" cy="${cy}" r="${CASE.bezelInner}" fill="var(--dial-deep)"/>
      <circle cx="${cx}" cy="${cy}" r="${CASE.bezelOuter - 3}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1.2"/>
    </g>
  `;
}

function movementMarkup() {
  const gears = layoutGearTrain();
  const gearNodes = gears.map((gear) => `
    <g class="gear" id="${gear.id}" data-teeth="${gear.teeth}" transform="translate(${n(gear.x)} ${n(gear.y)}) rotate(${n(gear.baseRotationDeg)})">
      <path d="${gear.path}" fill="url(#gear-metal)" stroke="var(--gear-deep)" stroke-width="0.4"/>
      <path d="${spokePath(gear.module * 3.2, gear.rootRadius * 0.72, 5, gear.module * 0.55)}" fill="var(--gear-deep)" opacity="0.85"/>
      <circle r="${n(gear.module * 2.5)}" fill="var(--plate)"/>
      <circle r="2.3" class="jewel" fill="var(--jewel)"/>
    </g>
  `).join('');

  return `
    <g id="movement" clip-path="url(#dial-clip)">
      <circle cx="${VIEW.cx}" cy="${VIEW.cy}" r="${CASE.dial}" fill="url(#dial-face)"/>
      <circle cx="${VIEW.cx}" cy="${VIEW.cy}" r="${CASE.dial}" fill="url(#perlage)"/>
      <path d="M${VIEW.cx - 150},${VIEW.cy - 40} C${VIEW.cx - 40},${VIEW.cy - 120} ${VIEW.cx + 70},${VIEW.cy - 90} ${VIEW.cx + 150},${VIEW.cy - 20} L${VIEW.cx + 130},${VIEW.cy + 30} C${VIEW.cx + 20},${VIEW.cy - 20} ${VIEW.cx - 60},${VIEW.cy - 10} ${VIEW.cx - 140},${VIEW.cy + 20} Z" fill="var(--bridge)" opacity="0.88"/>
      <path d="M${VIEW.cx - 40},${VIEW.cy + 20} C${VIEW.cx + 10},${VIEW.cy + 70} ${VIEW.cx + 80},${VIEW.cy + 40} ${VIEW.cx + 120},${VIEW.cy + 90}" fill="none" stroke="var(--bridge-hi)" stroke-width="18" stroke-linecap="round" opacity="0.55"/>
      ${gearNodes}
    </g>
  `;
}

function tourbillonMarkup() {
  const origin = featureCenter(TOURBILLON.distance, TOURBILLON.watchDeg);
  const layout = TOURBILLON_LAYOUT;
  const escape = layout.escape;
  const balance = layout.balance;
  const pallet = layout.pallet;
  return `
    <g id="tourbillon" transform="translate(${n(origin.x)} ${n(origin.y)}) scale(1.16)">
      <circle r="${TOURBILLON.plateRadius}" fill="var(--plate)" stroke="var(--case-mid)" stroke-width="1.4"/>
      <circle r="${TOURBILLON.cageRadius + 1.5}" fill="none" stroke="var(--tick)" stroke-width="0.6" opacity="0.5"/>
      <g id="tourbillon-cage">
        <circle r="${TOURBILLON.cageRadius}" fill="none" stroke="var(--gear)" stroke-width="2.6"/>
        <circle r="${TOURBILLON.cageRadius - 4.5}" fill="none" stroke="var(--gear-deep)" stroke-width="0.7" opacity="0.8"/>
        ${[0, 120, 240].map((deg) => `<rect x="-2.1" y="${-TOURBILLON.cageRadius + 1}" width="4.2" height="16" rx="1.2" fill="var(--gear)" transform="rotate(${deg})"/>`).join('')}
        <circle r="3.4" fill="var(--case-hi)" stroke="var(--gear-deep)" stroke-width="0.6"/>
        <circle r="1.7" fill="var(--jewel)"/>
        <g id="escape-wheel" transform="translate(${escape.x} ${escape.y})">
          <path d="${escapeWheelPath(escape)}" fill="var(--gear)" stroke="var(--gear-deep)" stroke-width="0.45"/>
          <circle r="${escape.hub}" fill="var(--jewel)"/>
        </g>
        <g id="pallet-fork" transform="translate(${pallet.x} ${pallet.y})">
          <path d="M0,0 L${pallet.entry.x},${pallet.entry.y} M0,0 L${pallet.exit.x},${pallet.exit.y} M0,0 L8.5,0" stroke="var(--gear)" stroke-width="1.7" fill="none" stroke-linecap="round"/>
          <circle cx="${pallet.entry.x}" cy="${pallet.entry.y}" r="${pallet.jewelRadius}" fill="var(--jewel)"/>
          <circle cx="${pallet.exit.x}" cy="${pallet.exit.y}" r="${pallet.jewelRadius}" fill="var(--jewel)"/>
          <circle r="1.6" fill="var(--case-hi)"/>
        </g>
        <g id="balance-wheel" transform="translate(${balance.x} ${balance.y})">
          <g id="hairspring">
            <path d="${hairspringPath()}" fill="none" stroke="var(--case-hi)" stroke-width="1.05"/>
          </g>
          <circle r="${balance.rim}" fill="none" stroke="var(--gear)" stroke-width="2.4"/>
          <circle r="${balance.rim - 2.4}" fill="none" stroke="var(--gear-deep)" stroke-width="0.6"/>
          <path d="M${-balance.rim + 1.5},0 H${balance.rim - 1.5} M0,${-balance.rim + 1.5} V${balance.rim - 1.5}" stroke="var(--gear)" stroke-width="1.5"/>
          ${[45, 135, 225, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return `<circle cx="${n(Math.cos(rad) * (balance.rim - 0.2))}" cy="${n(Math.sin(rad) * (balance.rim - 0.2))}" r="1.35" fill="var(--case-hi)"/>`;
          }).join('')}
          <circle r="${balance.hub}" fill="var(--jewel)"/>
        </g>
      </g>
    </g>
  `;
}

function escapeWheelPath(escape) {
  const teeth = escape.teeth;
  const points = [];
  for (let i = 0; i < teeth; i += 1) {
    const a0 = (Math.PI * 2 * i) / teeth;
    const a1 = a0 + Math.PI / teeth;
    const a2 = a0 + (Math.PI * 2) / teeth;
    points.push([Math.cos(a0) * escape.root, Math.sin(a0) * escape.root]);
    points.push([Math.cos(a1) * escape.tip, Math.sin(a1) * escape.tip]);
    points.push([Math.cos(a2) * escape.root, Math.sin(a2) * escape.root]);
  }
  return `M${points.map((p) => `${n(p[0])},${n(p[1])}`).join(' L')} Z`;
}

function complicationsMarkup() {
  const date = featureCenter(DATE_WINDOW.distance, DATE_WINDOW.watchDeg);
  const reserve = featureCenter(POWER_RESERVE.distance, POWER_RESERVE.watchDeg);
  const start = polarToCartesian(reserve.x, reserve.y, POWER_RESERVE.radius - 6, POWER_RESERVE.startWatchDeg);
  const end = polarToCartesian(
    reserve.x,
    reserve.y,
    POWER_RESERVE.radius - 6,
    POWER_RESERVE.startWatchDeg + POWER_RESERVE.sweepDeg,
  );
  return `
    <g id="date-window" transform="translate(${n(date.x)} ${n(date.y)})">
      <rect x="${-DATE_WINDOW.width / 2}" y="${-DATE_WINDOW.height / 2}" width="${DATE_WINDOW.width}" height="${DATE_WINDOW.height}" rx="2.2" fill="var(--date-bg)" stroke="var(--case-mid)" stroke-width="1.4"/>
      <text id="date-text" text-anchor="middle" dominant-baseline="central" font-size="13" font-family="Georgia, serif" fill="var(--date-fg)">20</text>
    </g>
    <g id="power-reserve" transform="translate(${n(reserve.x)} ${n(reserve.y)})">
      <circle r="${POWER_RESERVE.radius}" fill="var(--plate)" stroke="var(--tick)" stroke-width="1"/>
      <path d="M${n(start.x - reserve.x)},${n(start.y - reserve.y)} A${POWER_RESERVE.radius - 6},${POWER_RESERVE.radius - 6} 0 1 1 ${n(end.x - reserve.x)},${n(end.y - reserve.y)}" fill="none" stroke="var(--tick)" stroke-width="2.6" stroke-linecap="round"/>
      <text x="${n(start.x - reserve.x)}" y="${n(start.y - reserve.y + 8)}" text-anchor="middle" font-size="5.5" fill="var(--muted)">0</text>
      <text x="${n(end.x - reserve.x)}" y="${n(end.y - reserve.y + 8)}" text-anchor="middle" font-size="5.5" fill="var(--muted)">72</text>
      <text y="16" text-anchor="middle" font-size="6" fill="var(--muted)">RESERVE</text>
      <g id="power-reserve-hand">
        <path d="M-1.6,5 L0,-20 L1.6,5 Z" fill="url(#hand-metal)" stroke="var(--hand-shade)" stroke-width="0.4"/>
      </g>
      <circle r="2.2" fill="var(--jewel)"/>
    </g>
  `;
}

function markersMarkup() {
  const ticks = minuteTicks().map((tick) => `
    <line class="minute-tick${tick.major ? ' major' : ''}" x1="${n(tick.inner.x)}" y1="${n(tick.inner.y)}" x2="${n(tick.outer.x)}" y2="${n(tick.outer.y)}" stroke="var(--tick)" stroke-width="${tick.major ? 1.8 : 0.8}" stroke-linecap="round"/>
  `).join('');
  const markers = hourMarkers().map((marker) => `
    <path class="hour-marker lume" data-hour="${marker.index}" d="${markerRect(marker)}" fill="var(--marker)" stroke="var(--marker-edge)" stroke-width="0.6"/>
  `).join('');
  return `<g id="markers">${ticks}${markers}</g>`;
}

function handsMarkup() {
  const { cx, cy } = VIEW;
  return `
    <g id="hands" transform="translate(${cx} ${cy})">
      <g id="hand-hour" class="lume">
        <path d="M-4.2,16 L-2.4,-78 L0,-92 L2.4,-78 L4.2,16 Z" fill="url(#hand-metal)" stroke="var(--hand-shade)" stroke-width="0.5"/>
        <path d="M-1.3,-20 L-1.1,-74 L1.1,-74 L1.3,-20 Z" fill="var(--lume)" opacity="0.0" class="lume-fill"/>
      </g>
      <g id="hand-minute" class="lume">
        <path d="M-3.1,18 L-1.7,-118 L0,-132 L1.7,-118 L3.1,18 Z" fill="url(#hand-metal)" stroke="var(--hand-shade)" stroke-width="0.45"/>
        <path d="M-1.05,-28 L-0.9,-112 L0.9,-112 L1.05,-28 Z" fill="var(--lume)" opacity="0.0" class="lume-fill"/>
      </g>
      <g id="hand-second">
        <path d="M-0.7,28 L0,-148 L0.7,28 Z" fill="var(--second)"/>
        <circle cy="22" r="3.1" fill="var(--second)"/>
      </g>
      <circle r="5.2" fill="var(--case-hi)" stroke="var(--case-lo)" stroke-width="1"/>
      <circle r="2.1" fill="var(--jewel)"/>
    </g>
  `;
}

function crystalMarkup() {
  return `
    <g id="crystal" pointer-events="none">
      <circle cx="${VIEW.cx}" cy="${VIEW.cy}" r="${CASE.bezelInner - 1}" fill="url(#crystal-dome)"/>
      <ellipse id="crystal-glare" cx="${VIEW.cx - 48}" cy="${VIEW.cy - 78}" rx="92" ry="46" fill="url(#crystal-glare)" transform="rotate(-28 ${VIEW.cx - 48} ${VIEW.cy - 78})"/>
      <circle cx="${VIEW.cx}" cy="${VIEW.cy}" r="${CASE.bezelInner - 1}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.4"/>
    </g>
  `;
}

export function buildWatchSvg() {
  return `
    <svg id="watch" viewBox="0 0 ${VIEW.size} ${VIEW.size}" role="img" aria-labelledby="watch-title watch-desc">
      <title id="watch-title">镂空陀飞轮机械腕表</title>
      <desc id="watch-desc">实时显示系统时间的高级镂空陀飞轮机芯模拟器</desc>
      ${defsMarkup()}
      ${caseMarkup()}
      ${movementMarkup()}
      ${tourbillonMarkup()}
      ${complicationsMarkup()}
      <circle id="lume-veil" cx="${VIEW.cx}" cy="${VIEW.cy}" r="${CASE.dial}" fill="#02040a" opacity="0" pointer-events="none"/>
      ${markersMarkup()}
      ${handsMarkup()}
      ${crystalMarkup()}
    </svg>
  `;
}

export function polarLayoutSnapshot() {
  return {
    ticks: minuteTicks(),
    markers: hourMarkers(),
    tourbillon: featureCenter(TOURBILLON.distance, TOURBILLON.watchDeg),
    date: featureCenter(DATE_WINDOW.distance, DATE_WINDOW.watchDeg),
    reserve: featureCenter(POWER_RESERVE.distance, POWER_RESERVE.watchDeg),
    gears: layoutGearTrain().map((gear) => ({
      id: gear.id,
      x: gear.x,
      y: gear.y,
      teeth: gear.teeth,
    })),
  };
}
