import {
  el, setAttrs, FONT_SANS, FONT_SERIF, FONT_MONO,
  buildPostmark, buildOrigamiStar,
} from '../defs.js';
import { createStyledPelican } from '../pelicans.js';
import {
  clamp, lerp, easeOutCubic, easeInOutCubic,
  createRng,
} from '../../timeline.js';

/**
 * 4.19 像素艺术 (Pixel Art)
 * 16-bit side-scrolling platformer game screen! Parallax pixel sky/hills, brick platforms, pit gap,
 * monster steals pixel mail item -> pelican leaps pit, squishes monster flat, bumps brick catching mail,
 * pops 「1UP」 & increments LIVES x3 -> x4!
 */
export function createWorld19() {
  const root = el('g', { 'shape-rendering': 'crispEdges' });

  // Classic 16-bit sky blue
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#3C74FC' }));

  // Parallax pixel clouds & hills
  const bgLayer = el('g');
  for (let i = 0; i < 4; i++) {
    const cx = 220 + i * 520;
    const cy = 190 + (i % 2) * 55;
    bgLayer.appendChild(el('rect', { x: cx, y: cy, width: '150', height: '42', fill: '#FFFFFF' }));
    bgLayer.appendChild(el('rect', { x: cx + 30, y: cy - 30, width: '90', height: '30', fill: '#FFFFFF' }));
    bgLayer.appendChild(el('polygon', { points: `${cx - 120},820 ${cx + 90},580 ${cx + 300},820`, fill: '#22A84D' }));
  }
  root.appendChild(bgLayer);

  // Foreground platformer ground with a PIT GAP between x=640 and x=830!
  const worldScroll = el('g');
  const buildGround = (gx, gw) => {
    worldScroll.appendChild(el('rect', { x: gx, y: '820', width: gw, height: '40', fill: '#4AE36B', stroke: '#123D1B', 'stroke-width': '4' }));
    worldScroll.appendChild(el('rect', { x: gx, y: '860', width: gw, height: '220', fill: '#A85226' }));
  };
  buildGround(0, 640);
  buildGround(830, 1450);

  // Brick blocks & spinning coins overhead!
  const bricks = el('g', { transform: 'translate(1060, 560)' }, [
    el('rect', { x: '0', y: '0', width: '72', height: '72', fill: '#D96B27', stroke: '#111111', 'stroke-width': '6' }),
    el('rect', { x: '72', y: '0', width: '72', height: '72', fill: '#FFD700', stroke: '#111111', 'stroke-width': '6' }), // ? block!
    el('text', { x: '108', y: '50', 'text-anchor': 'middle', fill: '#111111', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '44' }, ['?']),
    el('rect', { x: '144', y: '0', width: '72', height: '72', fill: '#D96B27', stroke: '#111111', 'stroke-width': '6' }),
  ]);
  worldScroll.appendChild(bricks);

  // Proactive Expansion #1: Hidden pixel origami star floating above brick block
  const hiddenStar = buildOrigamiStar('#FFD700', '#111111');
  setAttrs(hiddenStar, { transform: 'translate(1168, 495) scale(0.95)' });
  worldScroll.appendChild(hiddenStar);

  // Pixel monster snatching the golden mail item!
  const monster = el('g', { transform: 'translate(920, 820)' }, [
    el('rect', { x: '-30', y: '-54', width: '60', height: '42', fill: '#A832A8', stroke: '#111111', 'stroke-width': '5' }),
    el('rect', { x: '-18', y: '-42', width: '10', height: '12', fill: '#FFFFFF' }),
    el('rect', { x: '8', y: '-42', width: '10', height: '12', fill: '#FFFFFF' }),
    el('rect', { x: '-22', y: '-12', width: '14', height: '12', fill: '#111111' }),
    el('rect', { x: '8', y: '-12', width: '14', height: '12', fill: '#111111' }),
  ]);
  const pixelMailItem = el('g', { transform: 'translate(920, 745)' }, [
    el('rect', { x: '-28', y: '-20', width: '56', height: '40', fill: '#FFD700', stroke: '#111111', 'stroke-width': '4' }),
    el('rect', { x: '-16', y: '-8', width: '32', height: '8', fill: '#FFFFFF' }),
  ]);
  worldScroll.append(monster, pixelMailItem);

  // 1UP Popup text
  const oneUp = el('text', {
    x: '1168', y: '510', 'text-anchor': 'middle', fill: '#4AE36B', stroke: '#111111', 'stroke-width': '8', 'paint-order': 'stroke',
    'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '56', opacity: '0',
  }, ['1UP!']);
  worldScroll.appendChild(oneUp);

  // Pixel Pelican Sprite!
  const pelican = createStyledPelican(18);
  const pelWrap = el('g', { transform: 'translate(220, 820) scale(1.85)' }, [pelican.root]);
  worldScroll.appendChild(pelWrap);

  root.appendChild(worldScroll);

  // Stage Clear Postmark overlay
  const stageClear = el('g', { transform: 'translate(1480, 260) scale(0)', opacity: '0' }, [buildPostmark(18, 2.2)]);
  root.appendChild(stageClear);

  // 16-bit Top Arcade HUD + Title Card
  const livesTxt = el('text', { x: '1790', y: '92', 'text-anchor': 'end', fill: '#4AE36B', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '34' }, ['LIVES x3']);
  const scoreTxt = el('text', { x: '1380', y: '92', 'text-anchor': 'end', fill: '#FFD700', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '34' }, ['SCORE 01900']);
  root.append(
    el('rect', { x: '0', y: '0', width: '1920', height: '132', fill: '#121226', opacity: '0.88' }),
    el('text', { x: '68', y: '74', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '34' }, ['19 像素艺术 // PIXEL ART']),
    el('text', { x: '68', y: '108', fill: '#4AE36B', 'font-family': FONT_MONO, 'font-size': '18' }, ['WORLD 19-1 // 16-BIT EDITION']),
    scoreTxt,
    livesTxt
  );

  function update(localT) {
    // Scroll world gently
    const scrollX = clamp(localT * 45, 0, 240);
    setAttrs(bgLayer, { transform: `translate(${(-scrollX * 0.4).toFixed(0)}, 0)` });
    setAttrs(worldScroll, { transform: `translate(${(-scrollX).toFixed(0)}, 0)` });

    // Pelican jumps pit (1.2..2.2), stomps monster at x=960 (2.5), bounces up to bump ?-block at x=1168 (3.2)!
    const px = lerp(220, 1740, clamp(localT / 5.8, 0, 1));
    let jumpY = 0;
    if (localT >= 1.1 && localT < 2.2) {
      jumpY = Math.sin(((localT - 1.1) / 1.1) * Math.PI) * 190; // pit jump!
    } else if (localT >= 2.25 && localT < 3.65) {
      // Stomp bounce -> high bump into ?-block!
      jumpY = Math.sin(((localT - 2.25) / 1.4) * Math.PI) * 235;
    }

    setAttrs(pelWrap, { transform: `translate(${px.toFixed(0)}, ${(820 - jumpY).toFixed(0)}) scale(1.85)` });
    pelican.update({ pedalAngle: localT * Math.PI * 2.5, pinwheelAngle: localT * 10 });

    // Monster runs away then squishes flat at localT >= 2.5!
    const squished = localT >= 2.5;
    const mx = squished ? 975 : lerp(740, 975, clamp(localT / 2.5, 0, 1));
    setAttrs(monster, {
      transform: `translate(${mx.toFixed(0)}, 820) scale(1, ${squished ? '0.25' : '1'})`,
    });

    // Pixel mail item bounces high when monster is stomped & returns into pelican's hands at 3.35s!
    if (localT < 2.5) {
      setAttrs(pixelMailItem, { opacity: '1', transform: `translate(${mx.toFixed(0)}, 745)` });
    } else if (localT < 3.45) {
      const bp = (localT - 2.5) / 0.95;
      const bx = lerp(975, px, bp);
      const by = 745 - Math.sin(bp * Math.PI) * 260;
      setAttrs(pixelMailItem, { opacity: '1', transform: `translate(${bx.toFixed(0)}, ${by.toFixed(0)})` });
    } else {
      setAttrs(pixelMailItem, { opacity: '0' });
    }

    // Brick bump + 1UP + LIVES x3 -> x4!
    const bumpY = localT >= 3.05 && localT < 3.3 ? -Math.sin(((localT - 3.05) / 0.25) * Math.PI) * 28 : 0;
    setAttrs(bricks, { transform: `translate(1060, ${(560 + bumpY).toFixed(0)})` });

    const got1Up = localT >= 3.2;
    setAttrs(oneUp, {
      opacity: got1Up ? clamp(1 - (localT - 4.4) / 0.5, 0, 1).toFixed(2) : '0',
      transform: `translate(0, ${(-clamp((localT - 3.2) * 80, 0, 90)).toFixed(0)})`,
    });
    livesTxt.textContent = got1Up ? 'LIVES x4' : 'LIVES x3';
    scoreTxt.textContent = got1Up ? 'SCORE 02900' : 'SCORE 01900';

    if (localT >= 3.6 && localT < 5.7) {
      const sp = easeOutCubic(clamp((localT - 3.6) / 0.3, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 5.3) / 0.4, 0, 1)));
      setAttrs(stageClear, { opacity: sp.toFixed(2), transform: `translate(1520, 320) scale(${Math.max(0.01, sp * 2.2).toFixed(2)})` });
    } else {
      setAttrs(stageClear, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.20 赛博朋克 (Cyberpunk)
 * Rain-slicked neon night street! Camera swoops down from skyscrapers to wet asphalt where
 * neon puddle reflections occupy the ENTIRE lower half! Patrol drone stops it with red 「地址不存在」,
 * huge billboard switches to live camera feed of the pelican itself -> drone flips green 「已授权」!
 */
export function createWorld20() {
  const root = el('g');

  // Night megacity sky & wet asphalt puddle half (y > 590)!
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#070512' }));
  root.appendChild(el('rect', { x: '0', y: '590', width: '1920', height: '490', fill: '#0A0D1C' }));

  // Camera swoop container (swoops down from high altitude into street level during Bar 1)
  const streetWorld = el('g');

  // Skyline megabuildings + elevated monorail viaduct
  const blds = [
    [60, 120, 220, 470, '#13162D', '#00F0FF'],
    [310, 40, 260, 550, '#1A1130', '#FF1E8A'],
    [1360, 70, 250, 520, '#141732', '#FF1E8A'],
    [1640, 140, 240, 450, '#101428', '#00F0FF'],
  ];
  for (const [bx, by, bw, bh, bf, neon] of blds) {
    streetWorld.appendChild(el('rect', { x: bx, y: by, width: bw, height: bh, fill: bf, stroke: neon, 'stroke-width': '2.5' }));
    // Mirrored neon building puddle reflection in bottom half!
    streetWorld.appendChild(el('rect', { x: bx, y: 600, width: bw, height: bh * 0.65, fill: neon, opacity: '0.12' }));
  }

  // Giant Overhead Holographic Billboard (center-upper frame)
  const holoBoard = el('g', { transform: 'translate(960, 250)' }, [
    el('rect', { x: '-276', y: '-141', width: '552', height: '282', rx: '14', fill: 'none', stroke: '#00F0FF', 'stroke-width': '10', opacity: '0.24' }),
    el('rect', { x: '-270', y: '-135', width: '540', height: '270', rx: '12', fill: '#09182C', fillOpacity: '0.92', stroke: '#00F0FF', 'stroke-width': '4' }),
  ]);
  const holoAdNormal = el('g', {}, [
    el('text', { x: '0', y: '-15', 'text-anchor': 'middle', fill: '#FF1E8A', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '52' }, ['NEO-POST']),
    el('text', { x: '0', y: '48', 'text-anchor': 'middle', fill: '#00F0FF', 'font-family': FONT_MONO, 'font-size': '26' }, ['SECTOR 20 // RAIN']),
  ]);
  const holoLiveFeed = el('g', { opacity: '0' }, [
    el('rect', { x: '-250', y: '-115', width: '500', height: '230', fill: '#0C253D' }),
    el('text', { x: '-230', y: '-84', fill: '#42FF75', 'font-family': FONT_MONO, 'font-size': '18', 'font-weight': '700' }, ['LIVE CAM // 实时画面']),
    el('circle', { cx: '-40', cy: '15', r: '62', fill: '#140E2A', stroke: '#00F0FF', 'stroke-width': '4' }),
    el('polygon', { points: '-30,-4 24,4 16,24 -34,14', fill: '#00F0FF' }),
    el('polygon', { points: '20,-10 155,15 110,55 16,35', fill: '#FF1E8A', stroke: '#00F0FF', 'stroke-width': '3' }),
  ]);
  holoBoard.append(holoAdNormal, holoLiveFeed);
  streetWorld.appendChild(holoBoard);

  // Sidewalk pedestrians looking up when billboard switches!
  const pedLeft = el('g', { transform: 'translate(430, 610)' }, [
    el('rect', { x: '-16', y: '-60', width: '32', height: '60', fill: '#1E2440', stroke: '#00F0FF', 'stroke-width': '2' }),
    el('circle', { cx: '0', cy: '-76', r: '14', fill: '#2B3359', stroke: '#00F0FF', 'stroke-width': '2' }),
  ]);
  const pedRight = el('g', { transform: 'translate(1490, 610)' }, [
    el('rect', { x: '-16', y: '-60', width: '32', height: '60', fill: '#281B3E', stroke: '#FF1E8A', 'stroke-width': '2' }),
    el('circle', { cx: '0', cy: '-76', r: '14', fill: '#3A2658', stroke: '#FF1E8A', 'stroke-width': '2' }),
  ]);
  streetWorld.append(pedLeft, pedRight);

  const hiddenStar = buildOrigamiStar('#00F0FF', '#FF1E8A');
  setAttrs(hiddenStar, { transform: 'translate(1210, 125) scale(0.85)' });
  streetWorld.appendChild(hiddenStar);

  const pelReflect = createStyledPelican(19);
  const pelReflectWrap = el('g', { transform: 'translate(960, 880) scale(1.1, -0.75)', opacity: '0.38' }, [pelReflect.root]);
  streetWorld.appendChild(pelReflectWrap);

  const pelican = createStyledPelican(19);
  const pelWrap = el('g', { transform: 'translate(960, 640) scale(0.65)' }, [pelican.root]);
  streetWorld.appendChild(pelWrap);

  // Patrol Drone intercepting & scanning envelope: 「地址不存在」 -> 「已授权」
  const drone = el('g', { transform: 'translate(1320, 440)', opacity: '0' }, [
    el('ellipse', { cx: '0', cy: '0', rx: '48', ry: '18', fill: '#1C2238', stroke: '#00F0FF', 'stroke-width': '3' }),
    el('circle', { id: 'w20-eye', cx: '0', cy: '4', r: '11', fill: '#FF2A55' }),
    el('polygon', { id: 'w20-beam', points: '-12,18 12,18 -140,210 60,210', fill: '#FF2A55', opacity: '0.22' }),
    el('rect', { x: '-160', y: '-74', width: '320', height: '50', rx: '6', fill: '#0A0818', stroke: '#FF2A55', 'stroke-width': '3' }),
    el('text', { x: '0', y: '-41', 'text-anchor': 'middle', fill: '#FF2A55', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '26' }, ['地址不存在']),
  ]);
  const droneEye = drone.children[1];
  const droneBeam = drone.children[2];
  const droneBox = drone.children[3];
  const droneTxt = drone.children[4];
  streetWorld.appendChild(drone);

  // Glowing QR code stamp popup
  const qrPopup = el('g', { transform: 'translate(1620, 820) scale(0)', opacity: '0' }, [buildPostmark(19, 1.55)]);
  streetWorld.appendChild(qrPopup);

  // Diagonal rain streaks across street
  const rainLayer = el('g', { opacity: '0.38' });
  const rRng = createRng(2020);
  const rainDrops = [];
  for (let i = 0; i < 42; i++) {
    const rx = rRng() * 1920;
    const ry = rRng() * 1080;
    const line = el('line', { x1: rx.toFixed(0), y1: ry.toFixed(0), x2: (rx - 14).toFixed(0), y2: (ry + 48).toFixed(0), stroke: '#8CEEFF', 'stroke-width': '2' });
    rainLayer.appendChild(line);
    rainDrops.push({ node: line, x: rx, y: ry });
  }
  streetWorld.appendChild(rainLayer);

  root.appendChild(streetWorld);

  // Title Card: Cyber HUD Glitch Tag
  root.appendChild(
    el('g', { transform: 'translate(56, 52)' }, [
      el('polygon', { points: '0,0 430,0 410,82 0,82', fill: '#0A0618', fillOpacity: '0.9', stroke: '#00F0FF', 'stroke-width': '3' }),
      el('text', { x: '26', y: '52', fill: '#FF1E8A', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '26' }, ['20']),
      el('text', { x: '76', y: '43', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '30' }, ['赛博朋克']),
      el('text', { x: '76', y: '69', fill: '#00F0FF', 'font-family': FONT_MONO, 'font-size': '15', 'letter-spacing': '1.5' }, ['CYBERPUNK']),
    ])
  );

  function update(localT) {
    // Camera swoops smoothly down from elevated skyline into street level (0..1.0s)
    const swoop = easeOutCubic(clamp(localT / 1.0, 0, 1));
    setAttrs(streetWorld, { transform: `translate(0, ${lerp(-140, 0, swoop).toFixed(1)})` });

    // Rain animation
    for (const d of rainDrops) {
      const y = (d.y + localT * 1100) % 1080;
      const x = (d.x - localT * 320 + 3840) % 1920;
      setAttrs(d.node, { x1: x.toFixed(0), y1: y.toFixed(0), x2: (x - 14).toFixed(0), y2: (y + 48).toFixed(0) });
    }

    // Pelican rides from distant vanishing point toward camera, pauses during scan (2.0..3.9), then exits!
    let d;
    if (localT < 2.0) {
      d = easeOutCubic(localT / 2.0) * 0.48;
    } else if (localT < 3.9) {
      d = 0.48;
    } else {
      d = 0.48 + easeInOutCubic((localT - 3.9) / 2.1) * 0.52;
    }
    const py = lerp(585, 760, d);
    const sc = lerp(0.55, 1.85, d);
    const pelX = lerp(960, 740, d);
    const ped = (localT < 2.0 ? localT : localT < 3.9 ? 2.0 : localT - 1.9) * Math.PI * 2;
    setAttrs(pelWrap, { transform: `translate(${pelX.toFixed(1)}, ${py.toFixed(1)}) scale(${sc.toFixed(2)})` });
    pelican.update({ pedalAngle: ped, wheelAngle: ped * 2, pinwheelAngle: localT * 10 });

    // Puddle reflection right below pelican!
    setAttrs(pelReflectWrap, {
      transform: `translate(${pelX.toFixed(1)}, ${(py + 120 * sc).toFixed(1)}) scale(${sc.toFixed(2)}, ${(-sc * 0.68).toFixed(2)})`,
    });
    pelReflect.update({ pedalAngle: ped, wheelAngle: ped * 2 });

    // Drone swoops in (1.7..4.6s); giant billboard cuts to live pelican feed at localT >= 2.95 -> flips green 「已授权」!
    const droneIn = easeOutCubic(clamp((localT - 1.7) / 0.4, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 4.3) / 0.4, 0, 1)));
    setAttrs(drone, { opacity: droneIn.toFixed(2), transform: `translate(${lerp(1360, 1180, droneIn).toFixed(1)}, 420)` });
    const authorized = localT >= 3.3;
    setAttrs(holoAdNormal, { opacity: localT >= 2.85 ? '0' : '1' });
    setAttrs(holoLiveFeed, { opacity: localT >= 2.85 ? '1' : '0' });
    setAttrs(droneEye, { fill: authorized ? '#42FF75' : '#FF2A55' });
    setAttrs(droneBeam, { fill: authorized ? '#42FF75' : '#FF2A55' });
    setAttrs(droneBox, { stroke: authorized ? '#42FF75' : '#FF2A55' });
    setAttrs(droneTxt, { fill: authorized ? '#42FF75' : '#FF2A55' });
    droneTxt.textContent = authorized ? '已授权 // GRANTED' : '地址不存在';

    if (localT >= 3.4 && localT < 5.5) {
      const qp = easeOutCubic(clamp((localT - 3.4) / 0.3, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 5.1) / 0.4, 0, 1)));
      setAttrs(qrPopup, { opacity: qp.toFixed(2), transform: `translate(1620, 820) scale(${Math.max(0.01, qp).toFixed(2)})` });
    } else {
      setAttrs(qrPopup, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.21 蒸汽波 (Vaporwave)
 * Retro 90s OS desktop with overlapping windows! Pelican rides along perspective pink-cyan grid toward horizon;
 * mouse drags LETTER.DOC into Recycle Bin -> pelican rides OUT of window onto desktop & pulls it back!
 * During highlight, frame stutters/loops 3-4 times on half-beats like a skipping tape, bust nodding in sync!
 */
export function createWorld21() {
  const root = el('g');

  // Retro 90s Teal-Purple Vaporwave Desktop Backdrop
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#008080' }));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#4A1863', opacity: '0.45' }));

  // Stutter-capable desktop wrapper (repeats half-beat tape skip during 2.7..4.3s!)
  const tapeScene = el('g');

  // Desktop Recycle Bin Icon (bottom-left!)
  const recycleBin = el('g', { transform: 'translate(185, 810)' }, [
    el('polygon', { points: '-36,-42 36,-42 28,46 -28,46', fill: '#D4D0C8', stroke: '#111111', 'stroke-width': '4' }),
    el('rect', { x: '-42', y: '-54', width: '84', height: '14', fill: '#A0A0A0', stroke: '#111111', 'stroke-width': '3' }),
    el('text', { x: '0', y: '82', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-size': '24', 'font-weight': '700' }, ['回收站']),
  ]);
  tapeScene.appendChild(recycleBin);

  // Main Vaporwave Viewport Window (center)
  const mainWin = el('g', { transform: 'translate(340, 125)' }, [
    el('rect', { x: '0', y: '0', width: '1160', height: '770', fill: '#C0C0C0', stroke: '#FFFFFF', 'stroke-width': '4' }),
    el('rect', { x: '6', y: '6', width: '1148', height: '42', fill: '#000080' }),
    el('text', { x: '22', y: '35', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '22' }, ['[21] 蒸汽波 // VAPORWAVE.EXE']),
    // Sunset gradient sky inside window
    el('rect', { x: '12', y: '56', width: '1136', height: '380', fill: '#FF71CE' }),
    el('rect', { x: '12', y: '230', width: '1136', height: '206', fill: '#B967FF' }),
    el('circle', { cx: '580', cy: '350', r: '130', fill: '#FFFB96' }),
    el('rect', { x: '440', y: '360', width: '280', height: '10', fill: '#B967FF' }),
    el('rect', { x: '440', y: '385', width: '280', height: '14', fill: '#B967FF' }),
    // Perspective grid floor inside window!
    el('rect', { x: '12', y: '436', width: '1136', height: '322', fill: '#190C36' }),
  ]);
  const winClip = el('clipPath', { id: 'w21-win-clip' }, [
    el('rect', { x: '12', y: '56', width: '1136', height: '702' }),
  ]);
  mainWin.appendChild(winClip);
  const winGrid = el('g', { 'clip-path': 'url(#w21-win-clip)' });
  for (let i = -6; i <= 6; i++) {
    winGrid.appendChild(el('line', { x1: 580 + i * 24, y1: '436', x2: 580 + i * 165, y2: '758', stroke: '#01CDFE', 'stroke-width': '2' }));
  }
  for (let r = 0; r < 6; r++) {
    const ry = 452 + r * r * 11;
    winGrid.appendChild(el('line', { x1: '12', y1: ry, x2: '1148', y2: ry, stroke: '#FF71CE', 'stroke-width': '2' }));
  }
  // Low-poly palm tree inside window
  winGrid.appendChild(el('polygon', { points: '170,580 184,380 198,580', fill: '#05FFA1' }));
  winGrid.appendChild(el('polygon', { points: '184,380 110,360 155,405', fill: '#05FFA1' }));
  winGrid.appendChild(el('polygon', { points: '184,380 260,365 210,410', fill: '#05FFA1' }));
  mainWin.appendChild(winGrid);
  tapeScene.appendChild(mainWin);

  // Pop-up Classical Marble Bust Window (right) that nods stutteringly on tape skip!
  const bustWin = el('g', { transform: 'translate(1410, 210)', opacity: '0' }, [
    el('rect', { x: '0', y: '0', width: '430', height: '480', fill: '#C0C0C0', stroke: '#FFFFFF', 'stroke-width': '4', filter: 'url(#f-soft-shadow)' }),
    el('rect', { x: '6', y: '6', width: '418', height: '38', fill: '#800080' }),
    el('text', { x: '18', y: '32', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-size': '18' }, ['HELIOS_BUST.BMP']),
    el('rect', { x: '14', y: '52', width: '402', height: '414', fill: '#01CDFE' }),
  ]);
  const bustHead = el('g', { transform: 'translate(215, 310)' }, [
    el('polygon', { points: '-65,110 -45,-10 45,-10 65,110', fill: '#EFEBF2', stroke: '#8F8499', 'stroke-width': '3' }),
    el('ellipse', { cx: '0', cy: '-65', rx: '54', ry: '68', fill: '#F7F5FA', stroke: '#8F8499', 'stroke-width': '3' }),
    el('ellipse', { cx: '-18', cy: '-72', rx: '10', ry: '6', fill: '#DCD4E3' }),
    el('ellipse', { cx: '18', cy: '-72', rx: '10', ry: '6', fill: '#DCD4E3' }),
  ]);
  bustWin.appendChild(bustHead);
  tapeScene.appendChild(bustWin);

  // Proactive Expansion #1: Hidden vaporwave cyan origami star on retro taskbar/desktop
  const hiddenStar = buildOrigamiStar('#05FFA1', '#190C36');
  setAttrs(hiddenStar, { transform: 'translate(168, 220) scale(0.85)' });
  tapeScene.appendChild(hiddenStar);

  // Marble/Wireframe Pelican (rides out of window onto desktop into Recycle Bin & back!)
  const pelican = createStyledPelican(20);
  const pelWrap = el('g', { transform: 'translate(920, 720) scale(1.25)' }, [pelican.root]);
  tapeScene.appendChild(pelWrap);

  // Desktop File Icon LETTER.DOC dragged into Recycle Bin by cursor!
  const fileIcon = el('g', { transform: 'translate(240, 480)' }, [
    el('rect', { x: '-32', y: '-38', width: '64', height: '76', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '3' }),
    el('path', { d: 'M -20,-12 H 20 M -20,4 H 20 M -20,20 H 10', stroke: '#000080', 'stroke-width': '4' }),
    el('text', { x: '0', y: '58', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-size': '15', 'font-weight': '700' }, ['LETTER.DOC']),
  ]);
  const osCursor = el('polygon', { points: '0,0 0,34 10,25 18,40 24,36 16,22 28,20', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '2.5' });
  tapeScene.append(fileIcon, osCursor);

  // Retro Dialog Stamp 「邮件已发送」 popping up on recovery!
  const sentDialog = el('g', { transform: 'translate(960, 480) scale(0)', opacity: '0' }, [buildPostmark(20, 2.3)]);
  tapeScene.appendChild(sentDialog);

  root.appendChild(tapeScene);

  // Retro Taskbar at very bottom (with Start button & world name)
  root.appendChild(
    el('g', { transform: 'translate(0, 1020)' }, [
      el('rect', { width: '1920', height: '60', fill: '#C0C0C0', stroke: '#FFFFFF', 'stroke-width': '2' }),
      el('rect', { x: '12', y: '10', width: '140', height: '40', fill: '#DFDFDF', stroke: '#111111', 'stroke-width': '2' }),
      el('text', { x: '82', y: '37', 'text-anchor': 'middle', fill: '#111111', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '20' }, ['开始']),
    ])
  );

  function update(localT) {
    // Tape-skip / record-stutter effect during highlight (2.7 .. 4.3s: repeats 0.5s beat loop 3 times!)
    let effT = localT;
    let skipPulse = 0;
    if (localT >= 2.7 && localT < 4.2) {
      effT = 2.7 + ((localT - 2.7) % 0.48); // loops the same 0.48s snippet 3+ times!
      skipPulse = Math.sin(((localT - 2.7) % 0.48) * 14) * 10;
    }

    // Pop-up Bust Window slides in & nods stutteringly on skip!
    const bustOp = easeOutCubic(clamp((localT - 0.8) / 0.4, 0, 1));
    setAttrs(bustWin, { opacity: bustOp.toFixed(2) });
    setAttrs(bustHead, { transform: `translate(215, ${(310 + skipPulse).toFixed(1)}) rotate(${(skipPulse * 0.5).toFixed(1)})` });

    // File icon dragged into Recycle Bin (0.9..2.1s), rescued back out by pelican (2.7..4.5s)!
    if (effT < 2.1) {
      const dp = easeInOutCubic(clamp((effT - 0.8) / 1.2, 0, 1));
      const fx = lerp(240, 185, dp);
      const fy = lerp(460, 790, dp);
      setAttrs(fileIcon, { transform: `translate(${fx.toFixed(1)}, ${fy.toFixed(1)})`, opacity: '1' });
      setAttrs(osCursor, { transform: `translate(${(fx + 6).toFixed(1)}, ${(fy + 6).toFixed(1)})`, opacity: '1' });
    } else if (effT < 4.2) {
      setAttrs(fileIcon, { transform: 'translate(185, 790)', opacity: effT < 2.8 ? '0.6' : '1' });
      setAttrs(osCursor, { opacity: '0' });
    } else {
      const rec = easeOutCubic(clamp((localT - 4.2) / 0.7, 0, 1));
      setAttrs(fileIcon, { transform: `translate(${lerp(185, 620, rec).toFixed(1)}, ${lerp(790, 620, rec).toFixed(1)})`, opacity: '1' });
      setAttrs(osCursor, { opacity: '0' });
    }

    // Pelican rides toward horizon inside window -> leaps OUT of window to Recycle Bin -> returns!
    let px, py, sc;
    if (effT < 1.9) {
      const p = effT / 1.9;
      px = lerp(740, 920, p);
      py = lerp(800, 620, p);
      sc = lerp(1.5, 0.95, p);
    } else if (effT < 3.6) {
      const p = clamp((effT - 1.9) / 1.1, 0, 1);
      px = lerp(920, 260, p);
      py = lerp(620, 810, p);
      sc = lerp(0.95, 1.45, p);
    } else {
      const p = clamp((localT - 3.6) / 2.2, 0, 1);
      px = lerp(260, 1340, p);
      py = lerp(810, 740, p);
      sc = 1.45;
    }

    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) scale(${sc.toFixed(2)})` });
    pelican.update({ wheelAngle: effT * 7, pinwheelAngle: effT * 8 });

    if (localT >= 4.2 && localT < 5.75) {
      const sp = easeOutCubic(clamp((localT - 4.2) / 0.25, 0, 1));
      setAttrs(sentDialog, { opacity: sp.toFixed(2), transform: `translate(960, 460) scale(${Math.max(0.01, sp * 2.1).toFixed(2)})` });
    } else {
      setAttrs(sentDialog, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.22 故障艺术 (Glitch Art)
 * Malfunctioning video player chrome tearing into RGB strips & macroblocks!
 * Envelope text scrambles into mojibake, player freezes solid with modal 「信件无法投递」 ->
 * Glitch pelican bursts OUT of the error modal, restoring every address character one by one!
 */
export function createWorld22() {
  const root = el('g');

  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#08080D' }));

  // Horizontal glitch tear blocks (seeded deterministic rectangles shifted in update)
  const tearGroup = el('g');
  const rng = createRng(2222);
  const slices = [];
  for (let i = 0; i < 18; i++) {
    const col = i % 3 === 0 ? '#FF0055' : i % 3 === 1 ? '#00FFCC' : '#3B28CC';
    const rect = el('rect', {
      x: (rng() * 1400).toFixed(0),
      y: (120 + i * 48).toFixed(0),
      width: (180 + rng() * 520).toFixed(0),
      height: (10 + rng() * 24).toFixed(0),
      fill: col,
      opacity: '0.28',
    });
    tearGroup.appendChild(rect);
    slices.push({ node: rect, baseX: rng() * 1400, seed: i });
  }
  root.appendChild(tearGroup);

  // Corrupted Video Player Frame Chrome
  root.appendChild(el('rect', { x: '60', y: '50', width: '1800', height: '900', fill: 'none', stroke: '#00FFCC', 'stroke-width': '4' }));
  root.appendChild(el('rect', { x: '60', y: '955', width: '1800', height: '70', fill: '#141422', stroke: '#FF0055', 'stroke-width': '3' }));
  // Broken red scrub bar
  root.appendChild(el('rect', { x: '110', y: '982', width: '1420', height: '14', fill: '#2B2B44' }));
  root.appendChild(el('rect', { x: '110', y: '982', width: '680', height: '14', fill: '#FF0055' }));
  root.appendChild(el('text', { x: '1790', y: '1000', 'text-anchor': 'end', fill: '#FF0055', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '26' }, ['ERR:--:--']));

  // Proactive Expansion #1: Hidden RGB glitch origami star in upper corner
  const hiddenStar = buildOrigamiStar('#00FFCC', '#FF0055');
  setAttrs(hiddenStar, { transform: 'translate(1790, 120) scale(0.95)' });
  root.appendChild(hiddenStar);

  // Scrambling Address Envelope Display (top-center)
  const envCard = el('g', { transform: 'translate(960, 270)' }, [
    el('rect', { x: '-280', y: '-95', width: '560', height: '190', fill: '#12121E', stroke: '#00FFCC', 'stroke-width': '4' }),
    el('text', { x: '-245', y: '-42', fill: '#FF0055', 'font-family': FONT_MONO, 'font-size': '20', 'font-weight': '700' }, ['PACKET // DESTINATION:']),
  ]);
  const addrDisplay = el('text', {
    x: '0', y: '25', 'text-anchor': 'middle', fill: '#FFFFFF',
    'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '44', 'letter-spacing': '4',
  }, ['█▓▒░#@?!']);
  envCard.appendChild(addrDisplay);
  root.appendChild(envCard);

  // Faux System Error Modal: 「信件无法投递」
  const errModal = el('g', { transform: 'translate(960, 560)', opacity: '0' }, [
    el('rect', { x: '-310', y: '-120', width: '620', height: '240', fill: '#190A1E', stroke: '#FF0055', 'stroke-width': '6' }),
    el('rect', { x: '-310', y: '-120', width: '620', height: '48', fill: '#FF0055' }),
    el('text', { x: '-285', y: '-88', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '22' }, ['FATAL_DELIVERY_ERR // 0x22']),
    el('text', { x: '0', y: '28', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '48' }, ['信件无法投递']),
  ]);
  root.appendChild(errModal);

  // Glitch Pelican bursting straight OUT of the error modal!
  const pelican = createStyledPelican(21);
  const pelWrap = el('g', { transform: 'translate(260, 740) scale(1.65)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Chromatic Error Stamp Postmark
  const errStamp = el('g', { transform: 'translate(1540, 680) scale(0)', opacity: '0' }, [buildPostmark(21, 1.65)]);
  root.appendChild(errStamp);

  // Title Card: Glitching RGB-split video player header
  root.appendChild(
    el('g', { transform: 'translate(88, 76)' }, [
      el('rect', { x: '-4', y: '-2', width: '420', height: '84', fill: 'none', stroke: '#FF0055', 'stroke-width': '3' }),
      el('rect', { x: '4', y: '2', width: '420', height: '84', fill: '#0A0A12', stroke: '#00FFCC', 'stroke-width': '3' }),
      el('text', { x: '26', y: '53', fill: '#00FFCC', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '26' }, ['22']),
      el('text', { x: '76', y: '44', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '31' }, ['故障艺术']),
      el('text', { x: '76', y: '70', fill: '#FF0055', 'font-family': FONT_MONO, 'font-size': '15', 'font-weight': '700' }, ['GLITCH ART']),
    ])
  );

  // Scanline overlay
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-scanlines)', opacity: '0.45' }));

  const targetAddr = '画风的尽头·收';
  const garblePool = '█▓▒░#@$%&*?!';

  function update(localT) {
    // Freeze screen between 2.1..3.1s when error box locks up!
    const frozen = localT >= 2.1 && localT < 3.1;
    const tEff = frozen ? 2.1 : localT;

    // Stepped tear slice shifts
    const step = Math.floor(tEff * 12);
    for (const s of slices) {
      const dx = Math.sin(step * 7 + s.seed * 13) * 180;
      setAttrs(s.node, { x: clamp(s.baseX + dx, 60, 1400).toFixed(0) });
    }

    // Error modal appears 1.9..3.6s, then gets burst apart as pelican rides out of it!
    const showErr = localT >= 1.9 && localT < 3.9;
    const burst = localT >= 3.1 ? easeOutCubic(clamp((localT - 3.1) / 0.7, 0, 1)) : 0;
    setAttrs(errModal, {
      opacity: showErr ? (1 - burst).toFixed(2) : '0',
      transform: `translate(960, 560) scale(${(1 + burst * 0.45).toFixed(2)})`,
    });

    // Pelican skips frames in fragments, enters error box, bursts out right!
    let px;
    if (localT < 2.1) {
      const chop = Math.floor((localT / 2.1) * 10) / 10;
      px = lerp(240, 860, chop);
    } else if (localT < 3.1) {
      px = 860;
    } else {
      const chop = Math.floor(((localT - 3.1) / 2.9) * 14) / 14;
      px = lerp(960, 1740, chop);
    }
    const py = 740 + (Math.sin(tEff * 22) > 0.6 ? -18 : 0);
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(0)}, ${py.toFixed(0)}) scale(1.65)` });
    pelican.update({ t: tEff, pinwheelAngle: tEff * 10 });

    // Address garbled characters snap back into place one by one after pelican bursts out (3.3..5.2s)!
    const restoredCount = localT < 3.3 ? 0 : Math.min(targetAddr.length, Math.floor(((localT - 3.3) / 1.8) * (targetAddr.length + 1)));
    let str = '';
    for (let i = 0; i < targetAddr.length; i++) {
      if (i < restoredCount) {
        str += targetAddr[i];
      } else {
        str += garblePool[(step + i * 3) % garblePool.length];
      }
    }
    addrDisplay.textContent = str;
    setAttrs(addrDisplay, { fill: restoredCount === targetAddr.length ? '#42FF75' : '#FFFFFF' });

    if (localT >= 4.0) {
      const sp = easeOutCubic(clamp((localT - 4.0) / 0.3, 0, 1));
      setAttrs(errStamp, { opacity: sp.toFixed(2), transform: `translate(1540, 680) scale(${Math.max(0.01, sp * 1.65).toFixed(2)})` });
    } else {
      setAttrs(errStamp, { opacity: '0' });
    }
  }

  return { root, update };
}
