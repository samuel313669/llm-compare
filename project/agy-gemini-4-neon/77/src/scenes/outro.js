/**
 * Epilogue — 片尾：送达 (137.0s – 149.0s, 6 bars = 12.0s @ 120 BPM)
 *
 * Bar 1 (0.0–2.0s): Pelican rides out of the 22nd world back onto the blank warm sketchbook canvas,
 *                   transforming back into the charming naive line-art pelican from the Intro!
 * Bar 2–3 (2.0–6.0s): Camera pushes warmly in on the journey-weathered envelope covered in ALL 22
 *                     authentic postmark stamps; one by one all 22 stamps illuminate in musical cascade,
 *                     linked by a crimson-gold Journey Constellation Line forming a soaring pelican map
 *                     (Creative Expansion #2!).
 * Bar 4 (6.0–8.0s): Pelican halts cleanly at center facing the camera and extends the envelope forward;
 *                   the folded recipient corner unfolds open revealing: 「你」!
 * Bar 5 (8.0–10.0s): Letter paper unfolds gracefully revealing: 「一只鹈鹕，二十二种画法。」
 *                    with celebratory tokens fluttering from all 22 worlds!
 * Bar 6 (10.0–12.0s): ALL 22 stylized pelicans ride in from around the canvas keeping their authentic
 *                     styles, crowding warmly behind the delivery pelican into a grand 23-pelican
 *                     group photo (Origami Dove lands on handlebar!) — on final beat ALL BELLS RING!
 */

import {
  f,
  clamp,
  lerp,
  smoothstep,
  easeOutBack,
  easeOutCubic,
  easeInOutCubic,
  evalRideProfile,
  starPoints,
  hash1,
} from '../core/math.js';
import { renderStamp } from '../core/stamps.js';
import { renderOrigamiDove } from '../core/motifs.js';
import { drawNaivePelican, drawWorldPelicanForGroup } from './pelicans.js';

// 22 Postmark Coordinates arranged on the wide zoomed-in envelope forming a soaring Pelican Constellation!
const STAMP_MAP_COORDS = [
  [-415, -185], [-330, -215], [-240, -195], [-155, -220], [-60, -190], [35, -215],
  [135, -188], [235, -210], [335, -175], [420, -110], [435, -10], [390, 95],
  [300, 175], [195, 195], [90, 175], [-15, 200], [-125, 180], [-230, 200],
  [-335, 172], [-420, 105], [-435, -5], [-365, -92],
];

// 22 Stylized Pelican Group Photo Arc Slots (Surrounding the central Naive Delivery Pelican!)
const GROUP_SLOTS = [
  // Back upper row (10 pelicans)
  { num: 1, x: 185, y: 470, s: 0.56, fromX: -160, fromY: 420 },
  { num: 2, x: 345, y: 445, s: 0.56, fromX: -120, fromY: 280 },
  { num: 3, x: 510, y: 425, s: 0.56, fromX: 120, fromY: 160 },
  { num: 4, x: 675, y: 430, s: 0.54, fromX: 480, fromY: 140 },
  { num: 5, x: 830, y: 455, s: 0.58, fromX: 740, fromY: 150 },
  { num: 9, x: 1090, y: 430, s: 0.56, fromX: 1180, fromY: 150 },
  { num: 10, x: 1250, y: 425, s: 0.56, fromX: 1440, fromY: 140 },
  { num: 11, x: 1415, y: 435, s: 0.56, fromX: 1740, fromY: 180 },
  { num: 12, x: 1580, y: 455, s: 0.56, fromX: 2040, fromY: 290 },
  { num: 13, x: 1740, y: 485, s: 0.56, fromX: 2090, fromY: 430 },
  // Mid flanking rows (12 pelicans — 6 left, 6 right)
  { num: 6, x: 160, y: 710, s: 0.62, fromX: -180, fromY: 710 },
  { num: 7, x: 310, y: 720, s: 0.58, fromX: -160, fromY: 760 },
  { num: 8, x: 465, y: 705, s: 0.6, fromX: -140, fromY: 820 },
  { num: 14, x: 615, y: 695, s: 0.6, fromX: -120, fromY: 900 },
  { num: 15, x: 240, y: 925, s: 0.66, fromX: -180, fromY: 980 },
  { num: 16, x: 445, y: 930, s: 0.66, fromX: -140, fromY: 1040 },
  { num: 17, x: 1305, y: 695, s: 0.6, fromX: 2060, fromY: 900 },
  { num: 18, x: 1455, y: 705, s: 0.6, fromX: 2080, fromY: 820 },
  { num: 19, x: 1615, y: 725, s: 0.62, fromX: 2100, fromY: 740 },
  { num: 20, x: 1765, y: 710, s: 0.6, fromX: 2120, fromY: 680 },
  { num: 21, x: 1475, y: 930, s: 0.66, fromX: 2080, fromY: 1040 },
  { num: 22, x: 1685, y: 925, s: 0.66, fromX: 2120, fromY: 980 },
];

export function renderOutro(ctx) {
  const { u, localBeat } = ctx;

  // Bar 1 (0..2s): Pelican rides smoothly from left edge onto center of blank sketchbook canvas & stops!
  const ride = evalRideProfile(u, [
    [0, 1.15],
    [1.35, 1.15],
    [1.78, 0.0],
    [12.0, 0.0],
  ]);
  const wheelR = 40 * 1.25;
  const dist = ride.distance(wheelR, 1.15);
  const arriveX = Math.min(960, 290 + dist);

  // Phases:
  // Phase 1 (0.0 .. 1.95): Arrival onto blank sketchbook canvas
  // Phase 2 (1.95 .. 6.2): Zoomed-in Journey Envelope showcasing all 22 authentic stamps lighting up sequentially!
  // Phase 3 (6.2 .. 8.2): Pelican facing camera extending letter -> Folded recipient corner unfolds revealing 「你」!
  // Phase 4 (8.2 .. 10.1): Letter paper unfolds gracefully: 「一只鹈鹕，二十二种画法。」 + 22-world confetti tokens!
  // Phase 5 (10.0 .. 12.0): All 22 stylized pelicans ride in around it -> Final beat (u >= 11.4) ALL 23 BELLS RING!

  const showStampMap = u >= 1.95 && u < 6.45;
  const stampMapAlpha = smoothstep(1.95, 2.35, u) * (1 - smoothstep(5.95, 6.45, u));

  const facingFront = u >= 6.15;
  const unfoldCorner = smoothstep(6.75, 7.65, u); // reveals 「你」
  const letterOpen = smoothstep(8.1, 8.85, u); // opens letter paper 「一只鹈鹕，二十二种画法。」
  const groupIn = smoothstep(9.85, 11.15, u); // all 22 pelicans ride into group photo!
  const bellChorus = u >= 11.42;
  const bellWave = bellChorus ? clamp((u - 11.42) / 0.55) : 0;

  // Celebratory micro-tokens from the 22 worlds (sakura petals, pixel coins, golden stars, ink leaves, cyan sparks)
  let celebrationTokens = '';
  if (u >= 8.2) {
    const tkAlpha = smoothstep(8.2, 8.75, u);
    for (let i = 0; i < 28; i++) {
      const tx = 140 + hash1(i * 17.3) * 1640;
      const ty = ((hash1(i * 9.7) * 900 + (u - 8.2) * (65 + hash1(i * 4.1) * 55)) % 1080);
      const rot = (u * 80 + i * 47) % 360;
      const kind = i % 4;
      if (kind === 0) {
        // Sakura petal
        celebrationTokens += `<ellipse cx="${f(tx)}" cy="${f(ty)}" rx="10" ry="5.5" fill="#FF9EB8" opacity="${f(0.72 * tkAlpha)}" transform="rotate(${f(rot)} ${f(tx)} ${f(ty)})"/>`;
      } else if (kind === 1) {
        // Starlight gold star
        celebrationTokens += `<polygon points="${starPoints(tx, ty, 9, 4, 5, rot)}" fill="#E5B952" opacity="${f(0.8 * tkAlpha)}"/>`;
      } else if (kind === 2) {
        // Pixel gold coin
        celebrationTokens += `<rect x="${f(tx - 6)}" y="${f(ty - 8)}" width="12" height="16" fill="#F8D830" stroke="#23201E" stroke-width="1.5" opacity="${f(0.75 * tkAlpha)}" shape-rendering="crispEdges"/>`;
      } else {
        // Cyber cyan diamond
        celebrationTokens += `<polygon points="${f(tx)},${f(ty - 8)} ${f(tx + 7)},${f(ty)} ${f(tx)},${f(ty + 8)} ${f(tx - 7)},${f(ty)}" fill="#2AA8FF" opacity="${f(0.68 * tkAlpha)}"/>`;
      }
    }
  }

  // Constellation polyline connecting lit stamps on the envelope map (Creative Expansion #2!)
  const litCount = clamp((u - 2.35) / 3.15) * 22;
  let routePoints = '';
  for (let i = 0; i < Math.floor(litCount); i++) {
    routePoints += `${STAMP_MAP_COORDS[i][0]},${STAMP_MAP_COORDS[i][1]} `;
  }

  return `
    <!-- Return to the Opening Blank Warm-White Sketchbook Canvas -->
    <rect width="1920" height="1080" fill="#FAF8F2"/>
    <rect width="1920" height="1080" fill="url(#pat-paper-fiber)"/>

    <!-- Subtle Sketchbook Registration Corners Matching Intro -->
    <g stroke="#D4CBB8" stroke-width="1.8" fill="none" opacity="0.65">
      <path d="M58,92 L58,58 L92,58 M1828,58 L1862,58 L1862,92 M58,988 L58,1022 L92,1022 M1828,1022 L1862,1022 L1862,988"/>
    </g>

    <!-- Celebratory 22-World Tokens Gently Drifting -->
    ${celebrationTokens}

    <!-- Sketchbook Ground Line (Subtle during group portrait) -->
    <line x1="160" y1="795" x2="1760" y2="795" stroke="#23201E" stroke-width="2.4" opacity="${f(facingFront ? 0.25 : 0.5)}"/>

    <!-- PHASE 5 (u >= 9.85): ALL 22 STYLIZED PELICANS RIDING IN FOR THE GRAND FAMILY PHOTO! -->
    ${
      groupIn > 0.01
        ? `<g>
             ${GROUP_SLOTS.map((slot, idx) => {
               const stagger = clamp((u - 9.85 - idx * 0.032) / 0.82);
               const ease = easeOutCubic(stagger);
               const gx = lerp(slot.fromX, slot.x, ease);
               const gy = lerp(slot.fromY, slot.y, ease);
               const ped = (1 - ease) * 14 + idx * 0.7;
               return `<g opacity="${f(smoothstep(0, 0.15, stagger))}">
                 ${drawWorldPelicanForGroup(slot.num, {
                   x: gx,
                   y: gy,
                   scale: slot.s,
                   pedalRad: ped,
                   wheelRad: ped * 1.15,
                 })}
                 ${
                   bellChorus
                     ? `<circle cx="${f(gx + 16)}" cy="${f(gy - 52)}" r="${f(10 + bellWave * 42)}" fill="none" stroke="#E5B952" stroke-width="3" opacity="${f(1 - bellWave)}"/>`
                     : ''
                 }
               </g>`;
             }).join('')}
           </g>`
        : ''
    }

    <!-- CENTRAL DELIVERY PELICAN (Naive Sketch Style — Arrives Side-View -> Stops Front-Facing Center!) -->
    <g opacity="${f(showStampMap ? 1 - stampMapAlpha * 0.85 : 1)}">
      ${drawNaivePelican({
        x: facingFront ? 960 : arriveX,
        y: facingFront ? (groupIn > 0 ? lerp(730, 815, groupIn) : 730) : 735,
        scale: facingFront ? (groupIn > 0 ? lerp(1.5, 1.24, groupIn) : 1.5) : 1.25,
        pedalRad: ride.pedalRad,
        wheelRad: ride.wheelRad(1.15),
        drawProg: 1,
        showLetter: !facingFront,
        facingFront,
        worldNum: 23,
      })}
      <!-- Origami Courier Dove Finally Landing on the Delivery Pelican's Handlebar! -->
      ${
        facingFront
          ? renderOrigamiDove({
              x: lerp(1520, 902, easeOutCubic(clamp((u - 9.2) / 1.2))),
              y: lerp(220, groupIn > 0 ? 752 : 675, easeOutCubic(clamp((u - 9.2) / 1.2))),
              scale: 0.75,
              beat: bellChorus ? 0 : localBeat,
              fill: '#FAF8F2',
              accent: '#D95B38',
              stroke: '#23201E',
            })
          : ''
      }
    </g>

    <!-- PHASE 2 (Bar 2–3): ZOOMED-IN ENVELOPE WITH ALL 22 AUTHENTIC POSTMARK STAMPS LIGHTING UP! -->
    ${
      showStampMap
        ? `<g transform="translate(960,540) scale(${f(lerp(0.84, 1.04, smoothstep(1.95, 2.8, u)))})" opacity="${f(stampMapAlpha)}">
             <!-- Weathered Journey Envelope (with W6 Circular Bite Mark, W2 Star Hole, W13 Ink Note & W15 Fox Paw!) -->
             <path d="M-540,-310 L465,-310 A65,65 0 0,0 540,-235 L540,310 L-540,310 Z"
               fill="url(#g-env-paper)" stroke="#23201E" stroke-width="5" filter="url(#f-card-shadow)"/>
             <path d="M-536,-306 L0,28 L465,-306" fill="none" stroke="#C8BC9F" stroke-width="3.5"/>
             <!-- W2 Star Punch Hole -->
             <polygon points="${starPoints(-468, -238, 28, 12, 5)}" fill="#FAF8F2" stroke="#D9A844" stroke-width="3"/>
             <!-- Folded Recipient Corner (Still Hidden Until Bar 4!) -->
             <polygon points="-140,18 140,18 140,126 -70,126" fill="#EFE4CE" stroke="#23201E" stroke-width="3"/>
             <polygon points="-140,18 -70,126 -140,126" fill="#DFD1B4" stroke="#23201E" stroke-width="2.4"/>
             <text x="0" y="-26" text-anchor="middle" fill="#8C7E6A" font-family="'Noto Serif CJK SC',serif" font-size="22" letter-spacing="4">二十二界邮戳旅程图</text>

             <!-- Creative Expansion #2: Crimson-Gold Constellation Route Connecting All 22 Lit Stamps! -->
             ${
               routePoints
                 ? `<polyline points="${routePoints}" fill="none" stroke="#D95B38" stroke-width="3.5" stroke-dasharray="10 7" opacity="0.72"/>`
                 : ''
             }

             <!-- ALL 22 Authentic Postmark Stamps Lighting Up One-by-One! -->
             ${STAMP_MAP_COORDS.map(([sx, sy], idx) => {
               const num = idx + 1;
               const lit = clamp(litCount - idx);
               const sc = lerp(0.76, 0.96, easeOutBack(lit, 1.5));
               const rot = ((idx % 5) - 2) * 5;
               return renderStamp(num, {
                 x: sx,
                 y: sy,
                 scale: sc,
                 rot,
                 opacity: lerp(0.24, 1.0, lit),
                 glow: lit > 0.65,
               });
             }).join('')}
           </g>`
        : ''
    }

    <!-- PHASE 3 (Bar 4, u ∈ [6.2 .. 8.3]): HANDING THE LETTER TO THE VIEWER — RECIPIENT UNFOLDS TO 「你」! -->
    ${
      u >= 6.2 && u < 8.45
        ? `<g transform="translate(960,725) scale(${f(lerp(0.84, 1.08, smoothstep(6.2, 6.8, u)))})" opacity="${f(smoothstep(6.2, 6.5, u) * (1 - smoothstep(8.15, 8.45, u)))}">
             <path d="M-240,-145 L200,-145 A32,32 0 0,0 240,-105 L240,145 L-240,145 Z"
               fill="url(#g-env-paper)" stroke="#23201E" stroke-width="4.5" filter="url(#f-card-shadow)"/>
             <path d="M-236,-142 L0,12 L200,-142" fill="none" stroke="#C8BC9F" stroke-width="2.6"/>
             <!-- Mini cluster of journey stamps around edges -->
             ${renderStamp(1, { x: -172, y: -82, scale: 0.44, rot: -10 })}
             ${renderStamp(3, { x: 155, y: 84, scale: 0.44, rot: 12 })}
             ${renderStamp(13, { x: -168, y: 84, scale: 0.44, rot: -5 })}
             ${renderStamp(20, { x: 162, y: -74, scale: 0.4, rot: 8 })}
             <!-- Recipient Line Label -->
             <text x="0" y="-22" text-anchor="middle" fill="#8C7E6A" font-family="'Noto Serif CJK SC',serif" font-size="22" letter-spacing="4">收件人</text>
             <!-- THE REVEAL: 「你」! -->
             <text x="0" y="76" text-anchor="middle" fill="#D93B3B" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="96" opacity="${f(smoothstep(0.3, 0.85, unfoldCorner))}">你</text>
             <!-- Unfolding Triangular Paper Flap peeling away to reveal 「你」 -->
             <g transform="translate(0,48) scale(${f(1 - unfoldCorner)},1)" opacity="${f(1 - unfoldCorner * 0.9)}">
               <polygon points="-96,-54 96,-54 96,54 -48,54" fill="#EFE4CE" stroke="#23201E" stroke-width="2.8"/>
               <polygon points="-96,-54 -48,54 -96,54" fill="#D9CBB0" stroke="#23201E" stroke-width="2.2"/>
             </g>
           </g>`
        : ''
    }

    <!-- PHASE 4 & 5 (u >= 8.1): UNFOLDED LETTER PAPER READING 「一只鹈鹕，二十二种画法。」 -->
    ${
      letterOpen > 0.02
        ? `<g transform="translate(960,${f(lerp(335, 168, easeInOutCubic(groupIn)))}) scale(${f(lerp(1.0, 0.78, groupIn))})" opacity="${f(letterOpen)}">
             <!-- Delicate Unfolded Letter Sheet -->
             <rect x="-470" y="${f(-110 * letterOpen)}" width="940" height="${f(220 * letterOpen)}" rx="8"
               fill="#FFFDF8" stroke="#23201E" stroke-width="3.5" filter="url(#f-card-shadow)"/>
             <line x1="-450" y1="0" x2="450" y2="0" stroke="#E5DAC3" stroke-width="1.8" stroke-dasharray="10 8"/>
             <!-- Inner red decorative stationery rule -->
             <rect x="-446" y="${f(-90 * letterOpen)}" width="892" height="${f(180 * letterOpen)}" fill="none" stroke="#D95B38" stroke-width="1.4" opacity="0.55"/>
             <text x="0" y="18" text-anchor="middle" fill="#23201E" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="58" letter-spacing="6" opacity="${f(smoothstep(0.35, 0.9, letterOpen))}">
               一只鹈鹕，二十二种画法。
             </text>
             <text x="0" y="64" text-anchor="middle" fill="#8C7E6A" font-family="'DejaVu Serif',serif" font-style="italic" font-size="20" letter-spacing="4" opacity="${f(smoothstep(0.55, 1.0, letterOpen))}">
               ONE PELICAN · TWENTY-TWO WAYS TO DRAW IT
             </text>
           </g>`
        : ''
    }

    <!-- FINAL BEAT (u >= 11.42): ALL 23 BICYCLE BELLS RING IN JOYFUL CHORUS! -->
    ${
      bellChorus
        ? `<g pointer-events="none">
             <circle cx="960" cy="770" r="${f(60 + bellWave * 420)}" fill="none" stroke="#D95B38" stroke-width="6" opacity="${f((1 - bellWave) * 0.85)}"/>
             <circle cx="960" cy="770" r="${f(30 + bellWave * 290)}" fill="none" stroke="#E5B952" stroke-width="4.5" opacity="${f((1 - bellWave) * 0.9)}"/>
             <g transform="translate(960,1012)" opacity="${f(smoothstep(11.42, 11.68, u))}">
               <rect x="-240" y="-28" width="480" height="52" rx="26" fill="rgba(35,32,30,0.88)"/>
               <text x="0" y="8" text-anchor="middle" fill="#FAF8F2" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="24" letter-spacing="4">♪ 叮铃铃——送达完毕 ♪</text>
             </g>
           </g>`
        : ''
    }
  `;
}
