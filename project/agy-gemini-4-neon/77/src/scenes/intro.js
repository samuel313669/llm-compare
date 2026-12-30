/**
 * Prologue — 片头：一封信 (0.0s – 5.0s, 2.5 bars @ 120 BPM)
 *
 * 0.0–1.4s: Blank warm sketchbook canvas; typewriter prompt 1:「画一只骑自行车的鹈鹕。」
 * 1.1–2.7s: Naive sketch pelican & bike draw themselves stroke-by-stroke (circles, straight frame, crooked beak).
 * 2.5–3.8s: A stamped envelope with folded-over recipient flutters down from above into the front basket.
 * 4.0s (Bar 3 exact downbeat!): Prompt 2 lands:「把这封信送到画风的尽头。」Pelican pedals off cleanly!
 */

import {
  f,
  clamp,
  lerp,
  smoothstep,
  easeOutBack,
  easeOutBounce,
  evalRideProfile,
  typeText,
} from '../core/math.js';
import { renderEvolvingLetter, renderOrigamiDove } from '../core/motifs.js';
import { drawNaivePelican } from './pelicans.js';

export function renderIntro(ctx) {
  const { u, localBeat } = ctx;

  // Typewriter prompt 1 [0.15 .. 1.35]
  const p1Str = '画一只骑自行车的鹈鹕。';
  const p1Shown = typeText(p1Str, (u - 0.12) / 1.15);
  const cursor1On = u < 1.55 && Math.floor(u * 8) % 2 === 0;

  // Stroke-by-stroke pelican drawing [1.05 .. 2.65]
  const drawProg = smoothstep(1.05, 2.65, u);

  // Zero-slip riding kinematics: stationary until exact downbeat u = 4.0, then pedals forward!
  const ride = evalRideProfile(u, [
    [0, 0],
    [3.92, 0],
    [4.12, 1.0],
    [5.0, 1.35],
  ]);
  const wheelR = 40 * 1.35; // visual scale = 1.35
  const distX = ride.distance(wheelR, 1.15);
  const bikeX = 920 + distX;
  const bikeY = 678;

  // Letter fluttering down from above into basket [2.55 .. 3.72]
  const letterFallP = clamp((u - 2.55) / 1.12);
  const letterLanded = u >= 3.68;
  const fallX = bikeX + 73 * 1.35 + Math.sin(letterFallP * Math.PI * 3) * (1 - letterFallP) * 90;
  const fallY = lerp(-80, bikeY - 48 * 1.35, letterFallP * letterFallP * (2 - letterFallP));
  const fallRot = Math.sin(letterFallP * Math.PI * 3.5) * 24 * (1 - letterFallP) + 8 * letterFallP;

  // Basket spring bounce right when letter lands at u = 3.68
  const basketImpact = u >= 3.68 && u < 4.15 ? Math.sin((u - 3.68) * 24) * Math.exp(-(u - 3.68) * 9) * 10 : 0;

  // Second prompt lands boldly right on strong downbeat u = 4.0!
  const p2Prog = clamp((u - 3.98) / 0.24);
  const p2Scale = p2Prog > 0 ? easeOutBack(p2Prog, 1.8) : 0;

  // Ground sketchbook ink baseline draws itself with the bike
  const groundLen = smoothstep(1.0, 2.2, u) * 1620;

  // Subtle origami dove peeking in at u > 4.2 to hint the overarching journey Easter egg
  const doveOp = smoothstep(4.15, 4.75, u);

  return `
    <!-- Clean Blank Sketchbook Canvas -->
    <rect width="1920" height="1080" fill="#FAF8F2"/>
    <rect width="1920" height="1080" fill="url(#pat-paper-fiber)"/>

    <!-- Subtle faint sketchbook registration corners -->
    <g stroke="#D4CBB8" stroke-width="1.8" fill="none" opacity="0.65">
      <path d="M58,92 L58,58 L92,58 M1828,58 L1862,58 L1862,92 M58,988 L58,1022 L92,1022 M1828,1022 L1862,1022 L1862,988"/>
    </g>

    <!-- Sketchbook Prompt Input Bar (Top) -->
    <g transform="translate(960,188)">
      <rect x="-420" y="-44" width="840" height="84" rx="14" fill="#FFFFFF" stroke="#DDD5C5" stroke-width="2" filter="url(#f-card-shadow)" opacity="${f(smoothstep(0.0, 0.25, u))}"/>
      <circle cx="-382" cy="-2" r="8" fill="#D95B38" opacity="${f(smoothstep(0.0, 0.25, u))}"/>
      <text x="-354" y="10" fill="#23201E" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="36" letter-spacing="2">
        ${p1Shown}${cursor1On ? '｜' : ''}
      </text>
    </g>

    <!-- Minimalist Ink Ground Line -->
    <line x1="${f(960 - groundLen * 0.5)}" y1="734" x2="${f(960 + groundLen * 0.5)}" y2="734"
      stroke="#23201E" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>
    <!-- Subtle wheel track dashes behind bike once moving -->
    ${
      distX > 8
        ? `<line x1="830" y1="734" x2="${f(bikeX - 88)}" y2="734" stroke="#D95B38" stroke-width="3" stroke-dasharray="14 10" opacity="0.7"/>`
        : ''
    }

    <!-- The Naive Sketch Pelican Drawing Itself & Setting Off -->
    ${drawNaivePelican({
      x: bikeX,
      y: bikeY,
      scale: 1.35,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      drawProg,
      showLetter: letterLanded,
      letterBounce: basketImpact,
      worldNum: 0,
    })}

    <!-- Falling Letter Before Landing in Basket -->
    ${
      !letterLanded && letterFallP > 0
        ? `<g>
             <!-- Gentle floating air-curl trail -->
             <path d="M${f(fallX - 35)},${f(fallY - 60)} Q${f(fallX - 75)},${f(fallY - 20)} ${f(fallX - 18)},${f(fallY - 8)}"
               fill="none" stroke="#C8BFA8" stroke-width="2" stroke-dasharray="6 6" opacity="0.7"/>
             ${renderEvolvingLetter({
               x: fallX,
               y: fallY,
               scale: 0.62,
               rot: fallRot,
               worldNum: 0,
               stroke: '#23201E',
               strokeWidth: 2.6,
             })}
           </g>`
        : ''
    }

    <!-- Sparkle puff on basket impact -->
    ${
      u >= 3.68 && u < 4.1
        ? `<g transform="translate(${f(bikeX + 98)},${f(bikeY - 68)})" opacity="${f(1 - (u - 3.68) / 0.42)}" stroke="#D95B38" stroke-width="2.6" stroke-linecap="round">
             <line x1="-28" y1="-16" x2="-44" y2="-28"/>
             <line x1="28" y1="-16" x2="44" y2="-28"/>
             <line x1="0" y1="-26" x2="0" y2="-46"/>
           </g>`
        : ''
    }

    <!-- Strong-Beat Mission Line 2 at u = 4.0s! -->
    ${
      p2Prog > 0
        ? `<g transform="translate(960,886) scale(${f(p2Scale)})">
             <rect x="-410" y="-44" width="820" height="84" rx="8" fill="#23201E"/>
             <text x="0" y="13" text-anchor="middle" fill="#FAF8F2" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="38" letter-spacing="4">
               「把这封信送到画风的尽头。」
             </text>
           </g>`
        : ''
    }

    <!-- Creative Expansion #1: Origami Courier Dove taking wing ahead -->
    ${
      doveOp > 0.01
        ? `<g opacity="${f(doveOp)}">${renderOrigamiDove({
            x: 1460 + (u - 4.15) * 380,
            y: 440 - (u - 4.15) * 60,
            scale: 1.05,
            beat: localBeat,
            fill: '#FAF8F2',
            accent: '#D95B38',
            stroke: '#23201E',
          })}</g>`
        : ''
    }
  `;
}
