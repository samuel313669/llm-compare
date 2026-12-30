import {
  el, setAttrs, FONT_SANS, FONT_SERIF, FONT_MONO,
  buildPostmark, buildOrigamiStar,
} from '../defs.js';
import { createStyledPelican } from '../pelicans.js';
import {
  clamp, lerp, easeOutCubic, easeInOutCubic,
  evalCycleKinematics, createRng,
} from '../../timeline.js';

/**
 * 4.7 偶像音游风 (Idol Rhythm Game)
 * Front deep-perspective note highway extending from glowing idol concert stage to judgment line.
 * Every pedal hits PERFECT (combo climbs), idol announces address turning penlights into a path,
 * final note MISS while pelican rides nonchalantly!
 */
export function createWorld07() {
  const root = el('g');

  // Concert arena backdrop
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#120726' }));
  // Sweeping spotlights from stage truss
  const spots = el('g', { opacity: '0.32' }, [
    el('polygon', { points: '520,0 740,650 380,650', fill: '#FF3E9D' }),
    el('polygon', { points: '960,0 1160,650 760,650', fill: '#00F6FF' }),
    el('polygon', { points: '1400,0 1560,650 1180,650', fill: '#FFE600' }),
  ]);
  root.appendChild(spots);

  // Stage platform & central Idol silhouette/sprite!
  root.appendChild(el('ellipse', { cx: '960', cy: '410', rx: '480', ry: '72', fill: '#2B1354', stroke: '#00F6FF', 'stroke-width': '4' }));
  const idol = el('g', { transform: 'translate(960, 390)' }, [
    // Flowing concert dress
    el('polygon', { points: '-38,0 -18,-90 18,-90 38,0', fill: '#FF3E9D', stroke: '#FFE600', 'stroke-width': '3' }),
    el('circle', { cx: '0', cy: '-114', r: '22', fill: '#FFE8DC', stroke: '#19082E', 'stroke-width': '2.5' }),
    el('path', { d: 'M -24,-120 Q 0,-152 24,-120 L 28,-90 L -28,-90 Z', fill: '#FFB5D8' }),
    // Microphone held up!
    el('line', { x1: '18', y1: '-72', x2: '34', y2: '-102', stroke: '#E0E0E0', 'stroke-width': '4' }),
    el('circle', { cx: '36', cy: '-106', r: '7', fill: '#00F6FF', stroke: '#FFFFFF', 'stroke-width': '2' }),
  ]);
  const idolSpeech = el('g', { transform: 'translate(1030, 220)', opacity: '0' }, [
    el('rect', { x: '0', y: '-34', width: '280', height: '56', rx: '14', fill: '#1B0D36', stroke: '#FFE600', 'stroke-width': '2.5' }),
    el('text', { x: '140', y: '2', 'text-anchor': 'middle', fill: '#FFE600', 'font-family': FONT_SANS, 'font-size': '22', 'font-weight': '900' }, ['「前方直行送达！」']),
  ]);
  root.append(idol, idolSpeech);

  // Sea of glowing penlights flanking the note highway (flipping synchronously to gold/cyan path!)
  const penlights = [];
  const penGroup = el('g');
  const rng = createRng(707);
  for (let side = 0; side < 2; side++) {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 7; col++) {
        const y = 450 + row * 125;
        const laneEdge = lerp(180, 560, row / 4);
        const px = side === 0
          ? 960 - laneEdge - 80 - col * 72 + (rng() - 0.5) * 20
          : 960 + laneEdge + 80 + col * 72 + (rng() - 0.5) * 20;
        const isPathCol = col < 2;
        const stick = el('line', {
          x1: px.toFixed(0), y1: (y + 18).toFixed(0),
          x2: (px + (side === 0 ? 10 : -10)).toFixed(0), y2: (y - 18).toFixed(0),
          stroke: (row + col) % 2 === 0 ? '#FF3E9D' : '#9B5DE5',
          'stroke-width': '8', 'stroke-linecap': 'round',
        });
        penGroup.appendChild(stick);
        penlights.push({ node: stick, px, y, side, isPathCol, idx: row * 7 + col });
      }
    }
  }
  root.appendChild(penGroup);

  // Proactive Expansion #1: Hidden neon origami star glowing on stage truss
  const hiddenStar = buildOrigamiStar('#FFE600', '#FF3E9D');
  setAttrs(hiddenStar, { transform: 'translate(540, 295) scale(0.85)' });
  root.appendChild(hiddenStar);

  // 4-Lane Perspective Note Highway + Judgment Line!
  root.appendChild(el('polygon', { points: '780,410 1140,410 1540,1080 380,1080', fill: '#1A0B36', fillOpacity: '0.92', stroke: '#00F6FF', 'stroke-width': '4' }));
  for (let l = 1; l < 4; l++) {
    const tx = lerp(780, 1140, l / 4);
    const bx = lerp(380, 1540, l / 4);
    root.appendChild(el('line', { x1: tx, y1: '410', x2: bx, y2: '1080', stroke: '#7B3FE4', 'stroke-width': '2' }));
  }
  // Judgment bar near bottom
  root.appendChild(el('line', { x1: '435', y1: '910', x2: '1485', y2: '910', stroke: '#FFE600', 'stroke-width': '16', opacity: '0.3' }));
  root.appendChild(el('line', { x1: '435', y1: '910', x2: '1485', y2: '910', stroke: '#FFE600', 'stroke-width': '7' }));

  // Falling rhythm notes
  const notes = [];
  const noteLayer = el('g');
  const noteBeats = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  for (let i = 0; i < noteBeats.length; i++) {
    const lane = i === 10 ? 3 : (i % 2 === 0 ? 1 : 2);
    const n = el('ellipse', { cx: '960', cy: '410', rx: '40', ry: '12', fill: i === 10 ? '#FF3B3B' : '#00F6FF', stroke: '#FFFFFF', 'stroke-width': '3', opacity: '0' });
    noteLayer.appendChild(n);
    notes.push({ node: n, targetBeat: noteBeats[i], lane, isMiss: i === 10 });
  }
  root.appendChild(noteLayer);

  // Pelican in idol stage uniform riding forward along center highway toward judgment line!
  const pelican = createStyledPelican(6);
  const pelWrap = el('g', { transform: 'translate(960, 890) scale(1.75)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // PERFECT / MISS Judgment popup + PERFECT star stamp on letter!
  const judgeText = el('text', {
    x: '960', y: '700', 'text-anchor': 'middle',
    fill: '#FFE600', stroke: '#120726', 'stroke-width': '8', 'paint-order': 'stroke',
    'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '64', opacity: '0',
  }, ['PERFECT!']);

  const starBadgeMail = el('g', { transform: 'translate(1480, 560) scale(0)', opacity: '0' }, [
    el('rect', { x: '-130', y: '-80', width: '260', height: '160', rx: '14', fill: '#1B0D36', stroke: '#00F6FF', 'stroke-width': '4' }),
    buildPostmark(6, 1.3),
  ]);
  root.append(judgeText, starBadgeMail);

  // Game HUD: Score & Combo Counter + Title Card
  const comboVal = el('text', { x: '1750', y: '190', 'text-anchor': 'end', fill: '#FFE600', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '78' }, ['012']);
  const scoreVal = el('text', { x: '1750', y: '110', 'text-anchor': 'end', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '34' }, ['SCORE 042,800']);
  root.append(
    scoreVal,
    comboVal,
    el('text', { x: '1750', y: '225', 'text-anchor': 'end', fill: '#00F6FF', 'font-family': FONT_SANS, 'font-size': '22', 'font-weight': '800' }, ['COMBO']),
    el('g', { transform: 'translate(56, 52)' }, [
      el('rect', { x: '0', y: '0', width: '440', height: '84', rx: '14', fill: '#19082E', fillOpacity: '0.9', stroke: '#FF3E9D', 'stroke-width': '3' }),
      el('text', { x: '26', y: '53', fill: '#FFE600', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '26' }, ['07']),
      el('text', { x: '76', y: '43', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '29' }, ['偶像音游风']),
      el('text', { x: '76', y: '69', fill: '#00F6FF', 'font-family': FONT_MONO, 'font-size': '15', 'letter-spacing': '1.4' }, ['IDOL RHYTHM GAME']),
    ])
  );

  function update(localT, beat) {
    // Spotlight sway synced to beat
    setAttrs(spots, { transform: `rotate(${(Math.sin(beat * Math.PI * 0.5) * 8).toFixed(1)} 960 0)` });

    // Pelican pedal pump strictly on beat
    const zoom = 1.45 + (localT / 6) * 0.55;
    setAttrs(pelWrap, { transform: `translate(960, 895) scale(${zoom.toFixed(2)})` });
    pelican.update({ pedalAngle: beat * Math.PI, pinwheelAngle: localT * 10 });

    // Falling notes along 3D perspective lanes
    let currentCombo = 12;
    let lastHitAge = 99;
    let isLastMiss = false;

    for (const n of notes) {
      const dt = n.targetBeat - beat; // reaches judgment line at dt=0
      if (beat >= n.targetBeat) {
        if (!n.isMiss) {
          currentCombo++;
        } else {
          currentCombo = 0;
        }
        const age = beat - n.targetBeat;
        if (age < lastHitAge) {
          lastHitAge = age;
          isLastMiss = n.isMiss;
        }
      }
      if (dt > -0.25 && dt < 2.2) {
        const prog = 1 - dt / 2.2;
        const y = lerp(410, 910, prog * prog);
        const topX = lerp(780, 1140, (n.lane + 0.5) / 4);
        const botX = lerp(380, 1540, (n.lane + 0.5) / 4);
        const x = lerp(topX, botX, prog * prog);
        const rx = lerp(24, 62, prog);
        setAttrs(n.node, {
          cx: x.toFixed(1), cy: y.toFixed(1), rx: rx.toFixed(1), ry: (rx * 0.28).toFixed(1),
          opacity: dt < 0 ? Math.max(0, 1 + dt * 4).toFixed(2) : '1',
        });
      } else {
        setAttrs(n.node, { opacity: '0' });
      }
    }

    comboVal.textContent = String(currentCombo).padStart(3, '0');
    scoreVal.textContent = `SCORE ${(42800 + Math.floor(beat * 4800)).toLocaleString('en-US')}`;

    if (lastHitAge < 0.75) {
      const fade = 1 - lastHitAge / 0.75;
      judgeText.textContent = isLastMiss ? 'MISS' : 'PERFECT!';
      setAttrs(judgeText, {
        fill: isLastMiss ? '#FF3B3B' : '#FFE600',
        opacity: fade.toFixed(2),
        transform: `translate(0, ${(-lastHitAge * 40).toFixed(1)})`,
      });
    } else {
      setAttrs(judgeText, { opacity: '0' });
    }

    // Bar 2: Idol speaks address, penlights unify into glowing golden-cyan runway!
    const unified = localT >= 2.6;
    setAttrs(idolSpeech, { opacity: localT >= 2.2 && localT < 4.4 ? '1' : '0' });
    for (const p of penlights) {
      const wave = Math.sin(beat * Math.PI * 2 + p.idx * 0.3) * 8;
      const col = unified ? (p.isPathCol ? '#00F6FF' : '#FFE600') : (p.idx % 2 === 0 ? '#FF3E9D' : '#9B5DE5');
      setAttrs(p.node, { stroke: col, transform: `rotate(${wave.toFixed(1)} ${p.px} ${p.y + 18})` });
    }

    // PERFECT rating stamp badge on letter
    if (localT >= 2.8 && localT < 5.2) {
      const p = easeOutCubic(clamp((localT - 2.8) / 0.3, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 4.8) / 0.4, 0, 1)));
      setAttrs(starBadgeMail, { opacity: p.toFixed(2), transform: `translate(1480, 560) scale(${Math.max(0.01, p).toFixed(2)})` });
    } else {
      setAttrs(starBadgeMail, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.8 1930 年代黑白橡皮管卡通 (Rubber Hose Cartoon)
 * 4:3 Academy aspect monochrome frame inside black pillars, film grain/scratches,
 * iris open/close mask, dancing houses/trees, rival postman cat catapulted by mailbag,
 * silent-film intertitle card 「好家伙！」!
 */
export function createWorld08() {
  const root = el('g');

  // Outer cinema matte black surround
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#0C0C0C' }));

  // Strict 4:3 Academy rect clip + circular iris clip inside!
  const academyRectClip = el('clipPath', { id: 'w08-rect-clip' }, [
    el('rect', { x: '240', y: '0', width: '1440', height: '1080' }),
  ]);
  const screenClip = el('clipPath', { id: 'w08-academy-clip' });
  const irisCircle = el('circle', { cx: '960', cy: '540', r: '920' });
  screenClip.appendChild(irisCircle);
  root.append(academyRectClip, screenClip);

  const outer43 = el('g', { 'clip-path': 'url(#w08-rect-clip)' });
  const stage43 = el('g', { 'clip-path': 'url(#w08-academy-clip)' });
  stage43.appendChild(el('rect', { x: '240', y: '0', width: '1440', height: '1080', fill: '#DCDCDC' }));

  // Scrolling rubber-hose town street (buildings, swaying lamps, smiling bouncy trees)
  const scrollTown = el('g');
  for (let i = 0; i < 6; i++) {
    const bx = 260 + i * 380;
    const h = el('g', { transform: `translate(${bx}, 790)` });
    // Swaying cartoon building
    h.appendChild(el('rect', { x: '-90', y: '-270', width: '180', height: '270', rx: '14', fill: '#EAEAEA', stroke: '#111111', 'stroke-width': '6' }));
    h.appendChild(el('polygon', { points: '-110,-270 0,-360 110,-270', fill: '#222222', stroke: '#111111', 'stroke-width': '6' }));
    // Pie-cut smiling cartoon windows
    h.appendChild(el('circle', { cx: '-36', cy: '-180', r: '22', fill: '#111111' }));
    h.appendChild(el('circle', { cx: '36', cy: '-180', r: '22', fill: '#111111' }));
    h.appendChild(el('path', { d: 'M -34,-120 Q 0,-90 34,-120', fill: 'none', stroke: '#111111', 'stroke-width': '6', 'stroke-linecap': 'round' }));
    // Dancing streetlamp
    h.appendChild(el('path', { d: 'M 145,0 Q 165,-130 145,-250', fill: 'none', stroke: '#111111', 'stroke-width': '8' }));
    h.appendChild(el('circle', { cx: '145', cy: '-268', r: '22', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '5' }));
    scrollTown.appendChild(h);
  }
  // Ground strip
  scrollTown.appendChild(el('rect', { x: '0', y: '790', width: '2800', height: '290', fill: '#6E6E6E', stroke: '#111111', 'stroke-width': '6' }));
  stage43.appendChild(scrollTown);

  // Proactive Expansion #1: Hidden monochrome origami star hanging on streetlamp
  const hiddenStar = buildOrigamiStar('#FFFFFF', '#111111');
  setAttrs(hiddenStar, { transform: 'translate(1320, 290) scale(0.85)' });
  stage43.appendChild(hiddenStar);

  // Rival Rubber-Hose Postman Cat lugging an oversized mailbag!
  const cat = el('g', { transform: 'translate(540, 790)' }, [
    el('ellipse', { cx: '0', cy: '-72', rx: '32', ry: '42', fill: '#111111' }),
    el('ellipse', { cx: '0', cy: '-66', rx: '18', ry: '26', fill: '#FFFFFF' }),
    // Cat head + pointy ears + pie-cut eyes
    el('circle', { cx: '4', cy: '-132', r: '28', fill: '#111111' }),
    el('polygon', { points: '-18,-150 -24,-182 0,-156', fill: '#111111' }),
    el('polygon', { points: '8,-156 28,-182 26,-150', fill: '#111111' }),
    el('ellipse', { cx: '8', cy: '-128', rx: '20', ry: '16', fill: '#FFFFFF' }),
    el('path', { d: 'M 2,-136 L 6,-139 A 5,5 0 1 1 2,-131 Z', fill: '#111111' }),
    el('path', { d: 'M 18,-136 L 22,-139 A 5,5 0 1 1 18,-131 Z', fill: '#111111' }),
    // Oversized mailbag!
    el('ellipse', { cx: '-42', cy: '-92', rx: '34', ry: '46', fill: '#C8C8C8', stroke: '#111111', 'stroke-width': '5' }),
    el('text', { x: '-42', y: '-86', 'text-anchor': 'middle', fill: '#111111', 'font-family': FONT_SERIF, 'font-size': '18', 'font-weight': '900' }, ['MAIL']),
  ]);
  stage43.appendChild(cat);

  // Flying scattered envelopes when cat gets catapulted!
  const scattered = el('g', { opacity: '0' });
  const envRng = createRng(808);
  const envList = [];
  for (let i = 0; i < 18; i++) {
    const e = el('rect', { x: '-22', y: '-14', width: '44', height: '28', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '3' });
    scattered.appendChild(e);
    envList.push({ node: e, x0: 700 + envRng() * 600, y0: 150 + envRng() * 480, r0: envRng() * 360 });
  }
  stage43.appendChild(scattered);

  // Rubber-Hose Pelican!
  const pelican = createStyledPelican(7);
  const pelWrap = el('g', { transform: 'translate(760, 745) scale(1.6)' }, [pelican.root]);
  stage43.appendChild(pelWrap);

  // Silent-Film Intertitle Card: 「好家伙！」 (with decorative Art Deco border)
  const intertitle = el('g', { opacity: '0' }, [
    el('rect', { x: '240', y: '0', width: '1440', height: '1080', fill: '#121212' }),
    el('rect', { x: '340', y: '110', width: '1240', height: '860', fill: 'none', stroke: '#F0F0F0', 'stroke-width': '8' }),
    el('rect', { x: '364', y: '134', width: '1192', height: '812', fill: 'none', stroke: '#B0B0B0', 'stroke-width': '3' }),
    el('text', {
      x: '960', y: '560', 'text-anchor': 'middle', fill: '#FFFFFF',
      'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '110', 'letter-spacing': '12',
    }, ['「好家伙！」']),
    el('g', { transform: 'translate(960, 750)' }, [buildPostmark(7, 1.35)]),
  ]);
  stage43.appendChild(intertitle);

  // Film scratches & subtle flicker overlay inside 4:3 frame
  const scratches = el('g', { opacity: '0.28' }, [
    el('line', { x1: '420', y1: '0', x2: '422', y2: '1080', stroke: '#111111', 'stroke-width': '2' }),
    el('line', { x1: '1380', y1: '0', x2: '1378', y2: '1080', stroke: '#FFFFFF', 'stroke-width': '1.5' }),
  ]);
  stage43.appendChild(scratches);

  // Title Card: 1930s Silent Film Art Deco Header inside 4:3 frame
  stage43.appendChild(
    el('g', { transform: 'translate(290, 56)' }, [
      el('rect', { x: '0', y: '0', width: '530', height: '84', fill: '#141414', stroke: '#F4F4F4', 'stroke-width': '4' }),
      el('rect', { x: '8', y: '8', width: '514', height: '68', fill: 'none', stroke: '#CCCCCC', 'stroke-width': '1.5' }),
      el('text', { x: '26', y: '52', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '25' }, ['08']),
      el('text', { x: '76', y: '41', fill: '#FFFFFF', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '26' }, ['1930 年代黑白橡皮管卡通']),
      el('text', { x: '76', y: '66', fill: '#CFCFCF', 'font-family': FONT_MONO, 'font-size': '14', 'letter-spacing': '1.2' }, ['RUBBER HOSE CARTOON']),
    ])
  );

  outer43.appendChild(stage43);
  root.appendChild(outer43);
  root.appendChild(el('rect', { x: '0', y: '0', width: '240', height: '1080', fill: '#0C0C0C' }));
  root.appendChild(el('rect', { x: '1680', y: '0', width: '240', height: '1080', fill: '#0C0C0C' }));

  function update(localT, beat) {
    // Circular iris opening & closing ("开场和收尾用圆形遮罩开合")
    let irisR = 960;
    if (localT < 0.45) {
      irisR = easeOutCubic(localT / 0.45) * 960;
    } else if (localT > 5.55) {
      irisR = easeOutCubic((6.0 - localT) / 0.45) * 960;
    }
    setAttrs(irisCircle, { r: Math.max(2, irisR).toFixed(1) });

    // Gate weave / vintage projector jitter + deterministic scratch flicker
    const jitX = Math.sin(localT * 43) * 2.5;
    const jitY = Math.cos(localT * 37) * 2.5;
    setAttrs(stage43, { transform: `translate(${jitX.toFixed(1)}, ${jitY.toFixed(1)})` });
    setAttrs(scratches, { transform: `translate(${(Math.sin(localT * 50) * 180).toFixed(0)}, 0)` });

    // Background street bounces & sways in 120 BPM sync!
    const bounceY = Math.abs(Math.sin(beat * Math.PI)) * -18;
    const scrollX = -((localT * 180) % 760);
    setAttrs(scrollTown, { transform: `translate(${scrollX.toFixed(1)}, ${bounceY.toFixed(1)})` });

    // Bar 1–2: Cat & pelican jostle side-by-side; at localT=2.3 cat gets catapulted upward!
    let catX = 620 + Math.sin(localT * 7) * 70;
    let catY = 790;
    let catRot = 0;
    if (localT >= 2.3) {
      const flyP = clamp((localT - 2.3) / 0.9, 0, 1);
      catX = 720 - flyP * 320;
      catY = 790 - Math.sin(flyP * Math.PI) * 750 - flyP * 280;
      catRot = flyP * 540;
    }
    setAttrs(cat, { transform: `translate(${catX.toFixed(1)}, ${catY.toFixed(1)}) rotate(${catRot.toFixed(1)})` });

    // Intertitle card flashes 「好家伙！」 at localT = 2.9 .. 3.7s!
    const showInter = localT >= 2.9 && localT < 3.75;
    setAttrs(intertitle, { opacity: showInter ? '1' : '0' });

    // Scattered letters rain down at localT = 2.5..5.0s; pelican leaps to catch its letter!
    const scatOp = localT >= 2.4 && localT < 5.0 ? 1 : 0;
    setAttrs(scattered, { opacity: String(scatOp) });
    if (scatOp) {
      envList.forEach((e, idx) => {
        const ey = e.y0 + ((localT - 2.4) * 140) % 450;
        const ex = e.x0 + Math.sin(localT * 5 + idx) * 28;
        setAttrs(e.node, { transform: `translate(${ex.toFixed(1)}, ${ey.toFixed(1)}) rotate(${(e.r0 + localT * 120).toFixed(1)})` });
      });
    }

    const pelJump = localT >= 3.75 && localT < 4.5 ? Math.sin(((localT - 3.75) / 0.75) * Math.PI) * 180 : 0;
    const pelX = localT < 2.2 ? lerp(420, 860, localT / 2.2) : lerp(860, 1420, (localT - 2.2) / 3.8);
    setAttrs(pelWrap, { transform: `translate(${pelX.toFixed(1)}, ${(745 - pelJump).toFixed(1)}) scale(1.6)` });
    pelican.update({
      pedalAngle: localT * Math.PI * 2,
      wheelAngle: localT * 8,
      beat,
      pinwheelAngle: localT * 10,
    });
  }

  return { root, update };
}

/**
 * 4.9 现代数码动画 (Modern Digital Anime) — THE EMOTIONAL CLIMAX!
 * 2.39:1 widescreen letterbox, low-angle backlit sky & towering cumulonimbus clouds,
 * railway crossing gates lowering, commuter train tearing past, wind lifting letter into glowing sunbeams,
 * pelican leaping mid-air to catch it & landing smoothly!
 */
export function createWorld09() {
  const root = el('g');

  // Radiant cobalt-to-golden-horizon anime sky gradient
  const skyGrad = el('linearGradient', { id: 'w09-sky', x1: '0', y1: '0', x2: '0', y2: '1' }, [
    el('stop', { offset: '0%', 'stop-color': '#1854A6' }),
    el('stop', { offset: '55%', 'stop-color': '#559EEB' }),
    el('stop', { offset: '100%', 'stop-color': '#FFD8A8' }),
  ]);
  root.appendChild(el('defs', {}, [skyGrad]));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#w09-sky)' }));

  // Towering sunlit cumulonimbus clouds
  root.appendChild(
    el('g', {}, [
      el('circle', { cx: '1220', cy: '480', r: '230', fill: '#FFFFFF' }),
      el('circle', { cx: '1420', cy: '530', r: '200', fill: '#FFF4E6' }),
      el('circle', { cx: '1030', cy: '570', r: '190', fill: '#EBF5FF' }),
      el('circle', { cx: '1260', cy: '320', r: '140', fill: '#FFFFFF' }),
      el('circle', { cx: '1260', cy: '640', r: '250', fill: '#B5CDE8', opacity: '0.65' }),
    ])
  );

  // Backlit golden sun & hexagonal lens flare!
  const sunFlare = el('g', {}, [
    el('circle', { cx: '1290', cy: '380', r: '160', fill: 'url(#grad-glow-sun)' }),
    el('circle', { cx: '1290', cy: '380', r: '62', fill: '#FFFDF5' }),
    el('polygon', { points: '960,490 990,508 990,542 960,560 930,542 930,508', fill: '#FFE6A8', opacity: '0.32' }),
    el('polygon', { points: '740,580 780,602 780,648 740,670 700,648 700,602', fill: '#FFD1E0', opacity: '0.24' }),
  ]);
  root.appendChild(sunFlare);

  // Power lines sweeping dramatically across the low-angle sky
  root.appendChild(el('path', { d: 'M 0,210 Q 960,310 1920,180 M 0,260 Q 960,360 1920,235', fill: 'none', stroke: '#1D2940', 'stroke-width': '3', opacity: '0.75' }));

  // Low-angle ground asphalt & railway crossing road
  root.appendChild(el('rect', { x: '0', y: '815', width: '1920', height: '265', fill: '#222836' }));
  root.appendChild(el('rect', { x: '0', y: '790', width: '1920', height: '28', fill: '#414C66' }));

  // Railway crossing signal post + lowering barrier arm!
  const crossPost = el('g', { transform: 'translate(560, 815)' }, [
    el('rect', { x: '-12', y: '-350', width: '24', height: '350', fill: '#E8ECF2', stroke: '#1D2940', 'stroke-width': '3' }),
    el('polygon', { points: '-52,-320 52,-250 40,-234 -64,-304', fill: '#FFD200', stroke: '#1D2940', 'stroke-width': '2.5' }),
    el('polygon', { points: '52,-320 -52,-250 -40,-234 64,-304', fill: '#FFD200', stroke: '#1D2940', 'stroke-width': '2.5' }),
  ]);
  const lampL = el('circle', { cx: '532', cy: '590', r: '14', fill: '#FF3B3B' });
  const lampR = el('circle', { cx: '588', cy: '590', r: '14', fill: '#4D1414' });
  const barrierArm = el('g', { transform: 'translate(572, 705) rotate(-75)' }, [
    el('rect', { x: '0', y: '-9', width: '560', height: '18', rx: '4', fill: '#FFD200', stroke: '#1D2940', 'stroke-width': '2.5' }),
    el('rect', { x: '80', y: '-9', width: '60', height: '18', fill: '#1D2940' }),
    el('rect', { x: '220', y: '-9', width: '60', height: '18', fill: '#1D2940' }),
    el('rect', { x: '360', y: '-9', width: '60', height: '18', fill: '#1D2940' }),
  ]);
  root.append(crossPost, lampL, lampR, barrierArm);

  // Proactive Expansion #1: Hidden golden origami star glinting on railway power line!
  const hiddenStar = buildOrigamiStar('#FFF2B2', '#1D2940');
  setAttrs(hiddenStar, { transform: 'translate(1480, 224) scale(0.8)' });
  root.appendChild(hiddenStar);

  // Pelican waiting at crossing & soaring mid-air to catch the wind-tossed letter!
  const pelican = createStyledPelican(8);
  const pelWrap = el('g', { transform: 'translate(740, 795) scale(1.75)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Wind-tossed letter fluttering in dazzling backlight + station stamp
  const flyingLetter = el('g', { transform: 'translate(815, 710)', opacity: '0' }, [
    el('rect', { x: '-44', y: '-28', width: '88', height: '56', rx: '4', fill: '#FFFDF9', stroke: '#2159A8', 'stroke-width': '3' }),
    el('path', { d: 'M -44,-28 L 0,4 L 44,-28', fill: 'none', stroke: '#2159A8', 'stroke-width': '2.5' }),
  ]);
  const stationSealPopup = el('g', { transform: 'translate(1490, 620) scale(0)', opacity: '0' }, [
    el('rect', { x: '-130', y: '-80', width: '260', height: '160', rx: '8', fill: '#FFFDF7', stroke: '#2159A8', 'stroke-width': '4' }),
    buildPostmark(8, 1.4),
  ]);
  root.append(flyingLetter, stationSealPopup);

  // Foreground Commuter Express Train tearing horizontally across the tracks!
  const commuterTrain = el('g', { transform: 'translate(-2200, 495)' });
  for (let c = 0; c < 4; c++) {
    const cx = c * 620;
    commuterTrain.appendChild(el('rect', { x: cx, y: '0', width: '600', height: '310', fill: '#DCE6F2', stroke: '#1B2538', 'stroke-width': '4' }));
    commuterTrain.appendChild(el('rect', { x: cx, y: '175', width: '600', height: '42', fill: '#2B6CD4' }));
    for (let w = 0; w < 4; w++) {
      commuterTrain.appendChild(el('rect', { x: cx + 45 + w * 135, y: '52', width: '100', height: '95', rx: '10', fill: '#2A4066' }));
    }
  }
  root.appendChild(commuterTrain);

  // Cinematic 2.39:1 Black Letterbox Bars top & bottom!
  root.appendChild(el('rect', { x: '0', y: '0', width: '1920', height: '132', fill: '#05070C' }));
  root.appendChild(el('rect', { x: '0', y: '948', width: '1920', height: '132', fill: '#05070C' }));

  // Title Card: Clean anime cinema title inside upper-left safe frame
  root.appendChild(
    el('g', { transform: 'translate(76, 175)' }, [
      el('text', { x: '0', y: '0', fill: '#FFFFFF', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '34', 'letter-spacing': '3' }, ['09  现代数码动画']),
      el('text', { x: '2', y: '28', fill: '#FFE2B5', 'font-family': FONT_MONO, 'font-size': '16', 'letter-spacing': '2' }, ['MODERN DIGITAL ANIME // CLIMAX']),
    ])
  );

  function update(localT, beat) {
    // Crossing lights alternate on 8th-notes before & during train passage
    const flash = Math.floor(beat * 2) % 2 === 0;
    const crossingActive = localT >= 0.4 && localT < 3.6;
    setAttrs(lampL, { fill: crossingActive && flash ? '#FF3B3B' : '#4D1414' });
    setAttrs(lampR, { fill: crossingActive && !flash ? '#FF3B3B' : '#4D1414' });

    // Barrier lowers cleanly by localT=1.2, rises again after localT=3.5
    let barDeg = -75;
    if (localT < 1.2) {
      barDeg = lerp(-75, 0, easeOutCubic(localT / 1.2));
    } else if (localT < 3.6) {
      barDeg = 0;
    } else {
      barDeg = lerp(0, -75, easeOutCubic(clamp((localT - 3.6) / 0.8, 0, 1)));
    }
    setAttrs(barrierArm, { transform: `translate(572, 705) rotate(${barDeg.toFixed(1)})` });

    // Train blasts across foreground during localT = 1.6 .. 3.2s!
    const trainP = clamp((localT - 1.55) / 1.75, 0, 1);
    const tx = lerp(-2600, 2200, trainP);
    setAttrs(commuterTrain, { transform: `translate(${tx.toFixed(1)}, 495)` });

    // Pelican brakes to stop (0..1.3 -> wait 1.3..3.3 -> leaps up 3.3..4.35 -> rides off 4.35..6.0!)
    let px = 760, jumpLift = 0, pedal = 0, wheel = 0;
    if (localT < 1.3) {
      const p = easeOutCubic(localT / 1.3);
      px = lerp(240, 760, p);
      pedal = p * Math.PI * 2;
      wheel = (px - 240) / 45;
    } else if (localT < 3.3) {
      px = 760;
      pedal = Math.PI * 2;
      wheel = (760 - 240) / 45;
    } else if (localT < 4.35) {
      px = lerp(760, 960, (localT - 3.3) / 1.05);
      jumpLift = Math.sin(((localT - 3.3) / 1.05) * Math.PI) * 195;
      pedal = Math.PI * 2;
      wheel = (px - 240) / 45;
    } else {
      const p = (localT - 4.35) / 1.65;
      px = lerp(960, 1680, easeInOutCubic(p));
      pedal = Math.PI * 2 + p * Math.PI * 3;
      wheel = (px - 240) / 45;
    }

    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, 795) scale(1.75)` });
    pelican.update({
      pedalAngle: pedal,
      wheelAngle: wheel,
      jumpBodyOffset: jumpLift,
      pinwheelAngle: localT * 10,
    });

    // Wind sucks letter high into glowing clouds during train passage (localT = 2.0 .. 3.95s)!
    if (localT >= 2.0 && localT < 3.92) {
      const lp = (localT - 2.0) / 1.92;
      const lx = lerp(830, 980, lp) + Math.sin(lp * Math.PI * 3) * 38;
      const ly = 700 - Math.sin(lp * Math.PI * 0.85) * 360;
      const lrot = Math.sin(lp * Math.PI * 4) * 28;
      setAttrs(flyingLetter, { opacity: '1', transform: `translate(${lx.toFixed(1)}, ${ly.toFixed(1)}) rotate(${lrot.toFixed(1)})` });
    } else {
      setAttrs(flyingLetter, { opacity: '0' });
    }

    // Commemorative railway station seal
    if (localT >= 4.0 && localT < 5.6) {
      const sp = easeOutCubic(clamp((localT - 4.0) / 0.3, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 5.2) / 0.4, 0, 1)));
      setAttrs(stationSealPopup, { opacity: sp.toFixed(2), transform: `translate(1490, 620) scale(${Math.max(0.01, sp).toFixed(2)})` });
    } else {
      setAttrs(stationSealPopup, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.10 复古神秘学印刷风 (Retro Occult Print)
 * Top-down 20th-century broadsheet newspaper front page!
 * Lead type sets headline 「神秘信使穿越画风」, photo develops in tray,
 * astrologer in right column reaches out to stamp circular astrolabe!
 */
export function createWorld10() {
  const root = el('g');

  // Aged sepia newsprint sheet + fold creases
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#E7D7B9' }));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-newsprint)' }));
  root.appendChild(el('line', { x1: '0', y1: '540', x2: '1920', y2: '540', stroke: '#B39B73', 'stroke-width': '3', opacity: '0.5' }));

  // Newspaper Masthead & Column Dividers
  root.appendChild(el('rect', { x: '60', y: '44', width: '1800', height: '992', fill: 'none', stroke: '#2A1D12', 'stroke-width': '5' }));
  root.appendChild(el('line', { x1: '60', y1: '175', x2: '1860', y2: '175', stroke: '#2A1D12', 'stroke-width': '4' }));
  root.appendChild(el('line', { x1: '640', y1: '295', x2: '640', y2: '1000', stroke: '#2A1D12', 'stroke-width': '2.5' }));
  root.appendChild(el('line', { x1: '1280', y1: '295', x2: '1280', y2: '1000', stroke: '#2A1D12', 'stroke-width': '2.5' }));

  // Masthead Title Card
  root.appendChild(
    el('text', { x: '960', y: '115', 'text-anchor': 'middle', fill: '#2A1D12', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '56', 'letter-spacing': '6' }, ['10 · 复古神秘学印刷风 · THE OCCULT GAZETTE'])
  );
  root.appendChild(
    el('text', { x: '960', y: '154', 'text-anchor': 'middle', fill: '#7A2E1A', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '20', 'letter-spacing': '4' }, ['RETRO OCCULT PRINT // VOL. XXII // EXTRA EDITION'])
  );

  // Typesetting Headline: 「神秘信使穿越画风」 appearing character by character!
  const headlineFull = '神秘信使穿越画风';
  const headlineText = el('text', {
    x: '960', y: '256', 'text-anchor': 'middle',
    fill: '#1E140B', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '64', 'letter-spacing': '10',
  });
  root.appendChild(headlineText);

  // Simulated text columns left & right
  for (let col = 0; col < 2; col++) {
    const xBase = col === 0 ? 105 : 1325;
    for (let r = 0; r < 14; r++) {
      root.appendChild(el('rect', { x: xBase, y: 340 + r * 44, width: 460 - (r % 3) * 60, height: '14', fill: '#4A3623', opacity: '0.35' }));
    }
  }

  // Center Column: Developing Photo Tray Frame!
  root.appendChild(el('rect', { x: '680', y: '330', width: '560', height: '420', fill: '#D5C09B', stroke: '#2A1D12', 'stroke-width': '4' }));
  root.appendChild(el('rect', { x: '680', y: '330', width: '560', height: '420', fill: 'url(#pat-halftone-sepia)', opacity: '0.35' }));
  // Developing sepia portrait silhouette inside center photo frame
  const devPhoto = el('g', { transform: 'translate(960, 620)', opacity: '0.1' }, [
    el('circle', { cx: '-40', cy: '0', r: '42', fill: 'none', stroke: '#2A1D12', 'stroke-width': '5' }),
    el('circle', { cx: '45', cy: '0', r: '42', fill: 'none', stroke: '#2A1D12', 'stroke-width': '5' }),
    el('ellipse', { cx: '-10', cy: '-72', rx: '40', ry: '26', fill: '#3E2B19' }),
    el('path', { d: 'M 20,-85 L 25,-135 L 88,-120 L 30,-102 Z', fill: '#8D3B24' }),
  ]);
  root.appendChild(devPhoto);

  // Occult Astrolabe & Moon Phases Motif + Hidden Origami Star
  const astrolabeDecor = el('g', { transform: 'translate(330, 560)', opacity: '0.75' }, [
    el('circle', { r: '130', fill: 'none', stroke: '#7A2E1A', 'stroke-width': '3' }),
    el('circle', { r: '95', fill: 'none', stroke: '#2A1D12', 'stroke-width': '2', 'stroke-dasharray': '8 6' }),
    el('polygon', { points: '0,-130 32,-32 130,0 32,32 0,130 -32,32 -130,0 -32,-32', fill: 'none', stroke: '#7A2E1A', 'stroke-width': '2' }),
  ]);
  const hiddenStar = buildOrigamiStar('#8D3B24', '#F0DFBF');
  setAttrs(hiddenStar, { transform: 'translate(330, 560) scale(0.95)' });
  root.append(astrolabeDecor, hiddenStar);

  // Right Astrology Column: Astrologer Illustration reaching a hand out to stamp the letter!
  const astrologerCol = el('g', { transform: 'translate(1580, 620)' }, [
    el('rect', { x: '-220', y: '-220', width: '440', height: '380', fill: '#DECBA7', stroke: '#2A1D12', 'stroke-width': '4' }),
    el('polygon', { points: '-80,150 -40,-40 40,-40 80,150', fill: '#2A1D12' }),
    el('circle', { cx: '0', cy: '-82', r: '36', fill: '#EEDCB9', stroke: '#2A1D12', 'stroke-width': '3' }),
    el('polygon', { points: '-54,-105 0,-200 54,-105', fill: '#7A2E1A', stroke: '#2A1D12', 'stroke-width': '3' }),
  ]);
  const astroHand = el('g', { transform: 'translate(-120, -20)' }, [
    el('path', { d: 'M 0,0 L -150,40', stroke: '#2A1D12', 'stroke-width': '16', 'stroke-linecap': 'round' }),
    el('circle', { cx: '-160', cy: '44', r: '18', fill: '#EEDCB9', stroke: '#2A1D12', 'stroke-width': '3' }),
  ]);
  astrologerCol.appendChild(astroHand);
  root.appendChild(astrologerCol);

  // Pelican riding across the newspaper columns & rules!
  const pelican = createStyledPelican(9);
  const pelWrap = el('g', { transform: 'translate(140, 880) scale(1.65)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Occult envelope receiving the circular astrolabe stamp!
  const occultMail = el('g', { transform: 'translate(1280, 620) scale(0)', opacity: '0' }, [
    el('rect', { x: '-140', y: '-88', width: '280', height: '176', fill: '#F0DFBF', stroke: '#2A1D12', 'stroke-width': '4' }),
    el('path', { d: 'M -140,-88 L 0,10 L 140,-88', fill: 'none', stroke: '#2A1D12', 'stroke-width': '3' }),
  ]);
  const astroSeal = el('g', { transform: 'translate(68, 22)', opacity: '0' }, [buildPostmark(9, 1.2)]);
  occultMail.appendChild(astroSeal);
  root.appendChild(occultMail);

  function update(localT) {
    const chars = Math.floor(clamp((localT - 0.3) / 1.4, 0, 1) * headlineFull.length);
    headlineText.textContent = headlineFull.slice(0, chars);

    const devOp = easeInOutCubic(clamp((localT - 0.8) / 1.8, 0, 1));
    setAttrs(devPhoto, { opacity: devOp.toFixed(2) });

    const px = lerp(180, 1740, easeInOutCubic(localT / 6.0));
    const py = 910 - Math.sin((localT / 6.0) * Math.PI) * 30;
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) scale(1.65)` });
    pelican.update({ wheelAngle: (px - 180) / 42, pinwheelAngle: localT * 8 });

    const reach = easeOutCubic(clamp((localT - 2.3) / 0.65, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 3.9) / 0.5, 0, 1)));
    setAttrs(astroHand, { transform: `translate(${(-120 - reach * 110).toFixed(1)}, ${(-20 + reach * 45).toFixed(1)})` });

    if (localT >= 2.2 && localT < 4.7) {
      const sp = easeOutCubic(clamp((localT - 2.2) / 0.35, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 4.25) / 0.45, 0, 1)));
      setAttrs(occultMail, { opacity: sp.toFixed(2), transform: `translate(1280, 620) scale(${Math.max(0.01, sp).toFixed(2)})` });
      setAttrs(astroSeal, { opacity: localT >= 3.05 ? '1' : '0' });
    } else {
      setAttrs(occultMail, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.11 工业机能风 (Industrial Tech)
 */
export function createWorld11() {
  const root = el('g');

  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#222629' }));
  root.appendChild(el('polygon', { points: '0,440 1920,280 1920,1080 0,1080', fill: '#33383D' }));
  root.appendChild(el('rect', { x: '0', y: '210', width: '1920', height: '42', fill: '#5C3A28', stroke: '#191C20', 'stroke-width': '4' }));
  root.appendChild(el('rect', { x: '0', y: '258', width: '1920', height: '24', fill: '#6D767F' }));
  root.appendChild(el('polygon', { points: '-100,820 1960,520 1960,640 -100,960', fill: '#1C1E21', stroke: '#F5B800', 'stroke-width': '4' }));

  const gate = el('g', { transform: 'translate(920, 620)' }, [
    el('rect', { x: '-24', y: '-290', width: '48', height: '290', fill: '#4A5159', stroke: '#111111', 'stroke-width': '4' }),
    el('rect', { x: '180', y: '-320', width: '48', height: '320', fill: '#4A5159', stroke: '#111111', 'stroke-width': '4' }),
    el('rect', { x: '-40', y: '-330', width: '280', height: '46', fill: '#F5B800', stroke: '#111111', 'stroke-width': '4' }),
    el('text', { x: '100', y: '-300', 'text-anchor': 'middle', fill: '#111111', 'font-family': FONT_MONO, 'font-size': '20', 'font-weight': '900' }, ['CHECKPOINT // 01']),
  ]);
  const beaconLight = el('circle', { cx: '1020', cy: '266', r: '22', fill: '#FF3B3B' });
  root.append(gate, beaconLight);

  // Robotic arm + X-Ray Scanner Table showing the internal Pelican drawing inside the envelope!
  const scannerStation = el('g', { transform: 'translate(1320, 320)' }, [
    el('rect', { x: '-170', y: '-110', width: '340', height: '220', rx: '6', fill: '#141A20', stroke: '#F5B800', 'stroke-width': '4' }),
    el('text', { x: '-150', y: '-80', fill: '#F5B800', 'font-family': FONT_MONO, 'font-size': '15', 'font-weight': '700' }, ['X-RAY // SCANNER FEED']),
  ]);
  const xrayContent = el('g', { opacity: '0' }, [
    el('rect', { x: '-120', y: '-60', width: '240', height: '140', fill: '#0A2538', stroke: '#00F0FF', 'stroke-width': '2' }),
    // Glowing X-Ray silhouette of a pelican inside the letter!
    el('circle', { cx: '-34', cy: '36', r: '20', fill: 'none', stroke: '#00F0FF', 'stroke-width': '2.5' }),
    el('circle', { cx: '34', cy: '36', r: '20', fill: 'none', stroke: '#00F0FF', 'stroke-width': '2.5' }),
    el('ellipse', { cx: '-8', cy: '-10', rx: '22', ry: '13', fill: 'none', stroke: '#00F0FF', 'stroke-width': '2.5' }),
    el('path', { d: 'M 8,-16 L 16,-40 L 48,-32 L 18,-22', fill: 'none', stroke: '#00F0FF', 'stroke-width': '2.5' }),
  ]);
  const barcodeStamp = el('g', { transform: 'translate(92, 34)', opacity: '0' }, [buildPostmark(10, 0.95)]);
  scannerStation.append(xrayContent, barcodeStamp);
  root.appendChild(scannerStation);

  // Articulated Robotic Arm clamping letter & equipping helmet/goggles!
  const roboArm = el('g', { transform: 'translate(1060, 260)' }, [
    el('path', { d: 'M 0,0 L -60,120 L -100,260', fill: 'none', stroke: '#F5B800', 'stroke-width': '16', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    el('circle', { cx: '-60', cy: '120', r: '14', fill: '#191C20', stroke: '#F5B800', 'stroke-width': '4' }),
  ]);
  root.appendChild(roboArm);

  // Proactive Expansion #1: Hidden caution-yellow origami star on girder
  const hiddenStar = buildOrigamiStar('#F5B800', '#191C20');
  setAttrs(hiddenStar, { transform: 'translate(240, 232) scale(0.8)' });
  root.appendChild(hiddenStar);

  // Armored Industrial Pelican
  const pelican = createStyledPelican(10);
  const pelWrap = el('g', { transform: 'translate(320, 760) scale(1.6)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // CCTV Monitor HUD Overlay (reticle, timestamps, scanlines, Title Card)
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-scanlines)', opacity: '0.45' }));
  root.appendChild(
    el('g', {}, [
      el('path', { d: 'M 40,120 V 40 H 120 M 1800,40 H 1880 V 120 M 40,960 V 1040 H 120 M 1800,1040 H 1880 V 960', fill: 'none', stroke: '#F5B800', 'stroke-width': '4' }),
      el('rect', { x: '62', y: '58', width: '480', height: '84', fill: '#14171A', fillOpacity: '0.88', stroke: '#F5B800', 'stroke-width': '3' }),
      el('circle', { cx: '94', cy: '100', r: '10', fill: '#FF3B3B' }),
      el('text', { x: '118', y: '96', fill: '#F5B800', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '28' }, ['11 工业机能风']),
      el('text', { x: '118', y: '124', fill: '#D0D7DE', 'font-family': FONT_MONO, 'font-size': '15' }, ['INDUSTRIAL TECH // CAM-11 REC']),
    ])
  );

  function update(localT, beat) {
    // Pelican rides along diagonal lane, halts at gate (localT=1.8..3.8), then rolls away equipped!
    let pFrac;
    if (localT < 1.8) {
      pFrac = easeOutCubic(localT / 1.8) * 0.42;
    } else if (localT < 3.85) {
      pFrac = 0.42;
    } else {
      pFrac = 0.42 + easeInOutCubic((localT - 3.85) / 2.15) * 0.58;
    }
    const px = lerp(180, 1740, pFrac);
    const py = lerp(860, 620, pFrac);
    const pedal = (localT < 1.8 ? localT : localT < 3.85 ? 1.8 : localT - 2.05) * Math.PI * 2;
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(-9) scale(1.6)` });
    pelican.update({
      pedalAngle: pedal,
      wheelAngle: (px - 180) / 42,
      gearOn: localT >= 3.45,
      pinwheelAngle: localT * 9,
    });

    // Warning beacon red flashing -> solid green when cleared at localT >= 3.35!
    const cleared = localT >= 3.35;
    setAttrs(beaconLight, {
      fill: cleared ? '#42FF75' : (Math.floor(beat * 4) % 2 === 0 ? '#FF3B3B' : '#6B1818'),
    });

    // Robotic arm swings between scanner bed and pelican
    const armAngle = localT >= 2.0 && localT < 3.8 ? Math.sin((localT - 2.0) * 3.5) * 28 : 0;
    setAttrs(roboArm, { transform: `translate(1060, 260) rotate(${armAngle.toFixed(1)})` });

    // X-ray scan reveals internal pelican + thermal barcode 「已检」
    setAttrs(xrayContent, { opacity: localT >= 2.2 ? '1' : '0' });
    setAttrs(barcodeStamp, { opacity: localT >= 3.35 ? '1' : '0' });
  }

  return { root, update };
}

/**
 * 4.12 蓝图工程绘图 (Blueprint)
 * Orthographic CAD engineering sheet! Starts with Front/Top/Side 3-view projections,
 * then rides along baseline dimension axis! Compass & T-square slide in to measure & write BOM table:
 * last line reads 「鹈鹕，数量 1，材料：不详」 with a drawn '?'!
 */
export function createWorld12() {
  const root = el('g');

  // Prussian-blue grid paper
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#0C3B78' }));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-blueprint-grid)' }));
  root.appendChild(el('rect', { x: '44', y: '44', width: '1832', height: '992', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '3' }));
  root.appendChild(el('rect', { x: '56', y: '56', width: '1808', height: '968', fill: 'none', stroke: '#7CD3FF', 'stroke-width': '1' }));

  // Top-left Orthographic 3-View & Exploded Diagram Inset
  const threeViews = el('g', { transform: 'translate(130, 110)' }, [
    el('rect', { x: '0', y: '0', width: '610', height: '270', fill: '#092F61', fillOpacity: '0.6', stroke: '#7CD3FF', 'stroke-width': '2' }),
    el('text', { x: '18', y: '28', fill: '#7CD3FF', 'font-family': FONT_MONO, 'font-size': '15' }, ['ORTHOGRAPHIC 3-VIEW // TOP / FRONT / SIDE']),
    // Top view bike wireframe
    el('line', { x1: '50', y1: '100', x2: '180', y2: '100', stroke: '#FFFFFF', 'stroke-width': '2.5' }),
    el('ellipse', { cx: '115', cy: '100', rx: '35', ry: '14', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2' }),
    // Front view bike wireframe
    el('ellipse', { cx: '300', cy: '180', rx: '10', ry: '34', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2' }),
    el('circle', { cx: '300', cy: '115', r: '18', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2' }),
    // Exploded view parts
    el('circle', { cx: '490', cy: '160', r: '28', fill: 'none', stroke: '#7CD3FF', 'stroke-width': '2', 'stroke-dasharray': '5 4' }),
    el('path', { d: 'M 435,95 L 545,95 M 470,65 L 510,65', stroke: '#FFFFFF', 'stroke-width': '2' }),
  ]);
  root.appendChild(threeViews);

  // BOM Parts Table top-right ("零件表")
  const bomTable = el('g', { transform: 'translate(1280, 96)' }, [
    el('rect', { x: '0', y: '0', width: '540', height: '300', fill: '#082954', fillOpacity: '0.88', stroke: '#FFFFFF', 'stroke-width': '2.5' }),
    el('text', { x: '18', y: '34', fill: '#7CD3FF', 'font-family': FONT_MONO, 'font-size': '18', 'font-weight': '700' }, ['BILL OF MATERIALS // 零件表']),
    el('line', { x1: '0', y1: '50', x2: '540', y2: '50', stroke: '#FFFFFF', 'stroke-width': '2' }),
  ]);
  const bomRows = [
    '01  车架 (FRAME)        QTY 1   ALLOY',
    '02  链条 (CHAIN)        QTY 1   STEEL',
    '03  车铃 (BELL)         QTY 1   BRASS',
    '04  信件 (LETTER)       QTY 1   PAPER',
    '05  鹈鹕，数量 1，材料：不详',
  ];
  const bomTexts = [];
  for (let i = 0; i < bomRows.length; i++) {
    const t = el('text', {
      x: '20', y: 92 + i * 42,
      fill: i === 4 ? '#FFE270' : '#FFFFFF',
      'font-family': FONT_MONO, 'font-size': '19', 'font-weight': i === 4 ? '900' : '400', opacity: '0',
    }, [bomRows[i]]);
    bomTable.appendChild(t);
    bomTexts.push(t);
  }
  const bigQuestion = el('text', {
    x: '465', y: '275', fill: '#FFE270',
    'font-family': FONT_SERIF, 'font-size': '54', 'font-weight': '900', opacity: '0',
  }, ['?']);
  bomTable.appendChild(bigQuestion);
  root.appendChild(bomTable);

  // Baseline Dimension Axis where pelican rides + dynamic stretching dimension callout!
  root.appendChild(el('line', { x1: '100', y1: '775', x2: '1820', y2: '775', stroke: '#FFFFFF', 'stroke-width': '2.5' }));
  const dimSpanLine = el('line', { x1: '180', y1: '840', x2: '300', y2: '840', stroke: '#7CD3FF', 'stroke-width': '2' });
  const dimLabel = el('text', { x: '240', y: '868', 'text-anchor': 'middle', fill: '#7CD3FF', 'font-family': FONT_MONO, 'font-size': '18' }, ['L = 0000 mm']);
  root.append(dimSpanLine, dimLabel);

  // Proactive Expansion #1: Hidden cyan blueprint origami star in diagram margin
  const hiddenStar = buildOrigamiStar('none', '#7CD3FF');
  setAttrs(hiddenStar, { transform: 'translate(115, 920) scale(0.85)' });
  root.appendChild(hiddenStar);

  // Draftsman's Compass & Translucent Acrylic T-Square sliding into the sheet to measure!
  const tSquare = el('g', { transform: 'translate(860, -240)', opacity: '0' }, [
    el('rect', { x: '-160', y: '0', width: '320', height: '26', fill: '#7CD3FF', fillOpacity: '0.26', stroke: '#FFFFFF', 'stroke-width': '2.5' }),
    el('rect', { x: '-14', y: '26', width: '28', height: '420', fill: '#7CD3FF', fillOpacity: '0.18', stroke: '#7CD3FF', 'stroke-width': '2' }),
  ]);
  const compass = el('g', { transform: 'translate(1060, 420)', opacity: '0' }, [
    el('circle', { cx: '0', cy: '-90', r: '12', fill: '#7CD3FF' }),
    el('line', { x1: '0', y1: '-90', x2: '-42', y2: '60', stroke: '#FFE270', 'stroke-width': '6', 'stroke-linecap': 'round' }),
    el('line', { x1: '0', y1: '-90', x2: '42', y2: '60', stroke: '#FFE270', 'stroke-width': '6', 'stroke-linecap': 'round' }),
  ]);
  root.append(tSquare, compass);

  // Blueprint Wireframe Pelican
  const pelican = createStyledPelican(11);
  const pelWrap = el('g', { transform: 'translate(220, 728) scale(1.6)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Engineering Title Block bottom-right (with Title Card + Approval Stamp!)
  const titleBlock = el('g', { transform: 'translate(1280, 865)' }, [
    el('rect', { x: '0', y: '0', width: '560', height: '140', fill: '#092F61', stroke: '#FFFFFF', 'stroke-width': '3' }),
    el('line', { x1: '0', y1: '52', x2: '560', y2: '52', stroke: '#FFFFFF', 'stroke-width': '1.5' }),
    el('line', { x1: '360', y1: '52', x2: '360', y2: '140', stroke: '#FFFFFF', 'stroke-width': '1.5' }),
    el('text', { x: '20', y: '36', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '26' }, ['12 蓝图工程绘图 // BLUEPRINT']),
    el('text', { x: '20', y: '92', fill: '#7CD3FF', 'font-family': FONT_MONO, 'font-size': '16' }, ['DWG NO: PELICAN-22-B']),
    el('text', { x: '20', y: '122', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-size': '16' }, ['SCALE: 1:1 // UNIT: MM']),
  ]);
  const approveStamp = el('g', { transform: 'translate(460, 96)', opacity: '0' }, [buildPostmark(11, 0.95)]);
  titleBlock.appendChild(approveStamp);
  root.appendChild(titleBlock);

  const speedKeys = [
    [0.0, 1.4],
    [1.8, 1.1],
    [2.1, 0],
    [3.8, 0],
    [4.1, 1.6],
    [6.0, 1.7],
  ];

  function update(localT) {
    const kin = evalCycleKinematics(localT, speedKeys);
    const px = 220 + kin.dist * 340;
    const wheelAng = (kin.dist * 340) / (29 * 1.6);
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, 728) scale(1.6)` });
    pelican.update({ pedalAngle: kin.pedalAngle, wheelAngle: wheelAng, pinwheelAngle: kin.dist * 12 });

    // Dynamic stretching dimension line
    setAttrs(dimSpanLine, { x2: px.toFixed(1) });
    setAttrs(dimLabel, { x: ((180 + px) * 0.5).toFixed(1) });
    dimLabel.textContent = `L = ${Math.round((px - 180) * 2.5)} mm`;

    // Compass & T-square measure in Bar 2
    const mP = easeOutCubic(clamp((localT - 1.9) / 0.5, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 3.7) / 0.4, 0, 1)));
    setAttrs(tSquare, { opacity: mP.toFixed(2), transform: `translate(${(px - 40).toFixed(1)}, ${lerp(-240, 350, mP).toFixed(1)})` });
    setAttrs(compass, { opacity: mP.toFixed(2), transform: `translate(${(px + 30).toFixed(1)}, 540)` });

    // BOM rows populate one by one + '?' + Title-block approval seal!
    bomTexts.forEach((node, idx) => {
      setAttrs(node, { opacity: localT >= 2.1 + idx * 0.3 ? '1' : '0' });
    });
    setAttrs(bigQuestion, { opacity: localT >= 3.65 ? '1' : '0' });
    setAttrs(approveStamp, { opacity: localT >= 3.9 ? '1' : '0' });
  }

  return { root, update };
}
