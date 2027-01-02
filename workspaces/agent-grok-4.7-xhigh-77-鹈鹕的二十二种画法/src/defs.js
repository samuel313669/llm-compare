import { el } from "./util.js";

export function buildDefs() {
  const defs = el("defs");
  defs.innerHTML = `
    <filter id="paper" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/>
      <feBlend in="SourceGraphic" mode="multiply"/>
    </filter>
    <filter id="ink" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="8"/>
    </filter>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="4" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="1.2"/>
    </filter>
    <filter id="grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="11" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.18 0"/>
    </filter>
    <filter id="spray">
      <feTurbulence type="turbulence" baseFrequency="0.7" numOctaves="2" seed="4" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3"/>
    </filter>
    <pattern id="halftone" width="8" height="8" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.3" fill="#111"/>
    </pattern>
    <pattern id="halftone-red" width="7" height="7" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.4" fill="#c1121f"/>
    </pattern>
    <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="1" fill="rgba(255,255,255,0.08)"/>
    </pattern>
    <pattern id="grid-blue" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="rgba(180,220,255,0.28)" stroke-width="1"/>
    </pattern>
    <pattern id="brick" width="48" height="24" patternUnits="userSpaceOnUse">
      <rect width="48" height="24" fill="#6b3a2a"/>
      <path d="M0 12H48M24 0V12M0 12V24M48 12V24" stroke="#3d2118" stroke-width="2"/>
    </pattern>
    <pattern id="wood" width="18" height="18" patternUnits="userSpaceOnUse">
      <rect width="18" height="18" fill="#e8d7b0"/>
      <path d="M0 4C6 2 12 6 18 3" fill="none" stroke="#d2bc8a" stroke-width="1"/>
    </pattern>
    <linearGradient id="sky-campus" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#eaf6ff"/>
    </linearGradient>
    <linearGradient id="sky-fantasy" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6ec6ff"/><stop offset="1" stop-color="#d9f3c8"/>
    </linearGradient>
    <linearGradient id="vapor-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff9ad5"/><stop offset="0.5" stop-color="#b48cff"/><stop offset="1" stop-color="#6ef0ff"/>
    </linearGradient>
    <linearGradient id="neon" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff2bd6"/><stop offset="1" stop-color="#2de2ff"/>
    </linearGradient>
    <radialGradient id="sunspot" cx="50%" cy="40%" r="50%">
      <stop offset="0" stop-color="#fff6c8" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#fff6c8" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="iris"><circle id="iris-c" cx="960" cy="540" r="1400"/></clipPath>
  `;
  return defs;
}
