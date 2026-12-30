import { el, setAttrs, FONT_SERIF, FONT_SANS, FONT_MONO, buildPostmark, buildOrigamiStar } from '../defs.js';
import { createNaivePelican, createStyledPelican } from '../pelicans.js';
import { WORLDS, clamp, easeOutCubic, easeInOutCubic, evalCycleKinematics } from '../../timeline.js';

/**
 * Finale: 片尾：送达 (t = 137.0 .. 149.0s, 6 bars = 24 beats at 120 BPM)
 */
export function createOutroScene() {
  const root = el('g');

  // Return to blank warm textured canvas
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#grad-canvas-warm)' }));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-paper-grain)' }));
  root.appendChild(el('line', { x1: '120', y1: '860', x2: '1800', y2: '860', stroke: '#9E9381', 'stroke-width': '2.5', 'stroke-dasharray': '12 8', opacity: '0.7' }));

  // Proactive expansion #1 constellation: 22 origami stars from all worlds forming an arc behind the portrait
  const starArc = el('g', { opacity: '0' });
  const starNodes = [];
  for (let i = 0; i < 22; i++) {
    const frac = i / 21;
    const ang = Math.PI + frac * Math.PI;
    const sx = 960 + Math.cos(ang) * 760;
    const sy = 560 + Math.sin(ang) * 410;
    const st = buildOrigamiStar(WORLDS[i].accent, '#22242A');
    setAttrs(st, { transform: `translate(${sx.toFixed(1)}, ${sy.toFixed(1)}) scale(0.85)` });
    starNodes.push({ node: st, sx, sy });
    starArc.appendChild(st);
  }
  root.appendChild(starArc);

  // 22 Styled Pelicans group portrait (staggered 2-row crowd behind center naive pelican)
  const crowdGroup = el('g', { opacity: '1' });
  const crowdMembers = [];
  for (let i = 0; i < 22; i++) {
    const p = createStyledPelican(i);
    // Row 1 (back row: 12 pelicans), Row 2 (mid row: 10 pelicans)
    const isBack = i < 12;
    const rowIdx = isBack ? i : i - 12;
    const rowCount = isBack ? 12 : 10;
    const spacing = isBack ? 142 : 162;
    const targetX = 960 + (rowIdx - (rowCount - 1) / 2) * spacing;
    const targetY = isBack ? 672 + (rowIdx % 2) * 14 : 762 + (rowIdx % 2) * 14;
    const enterFromLeft = targetX < 960;
    const startX = enterFromLeft ? -180 - (11 - rowIdx) * 90 : 2100 + rowIdx * 90;
    const scale = isBack ? 0.72 : 0.84;

    const wrap = el('g', { opacity: '0', transform: `translate(${startX}, ${targetY}) scale(${scale})` });
    if (i === 11) {
      wrap.appendChild(el('rect', { x: '-96', y: '-140', width: '192', height: '182', rx: '10', fill: '#0C3B78', stroke: '#7CD3FF', 'stroke-width': '2.5', opacity: '0.92' }));
    } else if (i === 14) {
      wrap.appendChild(el('circle', { cx: '0', cy: '-52', r: '92', fill: '#1F3A52', stroke: '#C8A97E', 'stroke-width': '3', opacity: '0.9' }));
    }
    wrap.appendChild(p.root);
    // Tiny bell chime halo above each pelican for the final beat chord!
    const chime = el('g', { opacity: '0', transform: `translate(22, -134)` }, [
      el('path', { d: 'M -12,-6 Q 0,-22 12,-6', fill: 'none', stroke: WORLDS[i].accent, 'stroke-width': '3', 'stroke-linecap': 'round' }),
      el('path', { d: 'M -20,-14 Q 0,-36 20,-14', fill: 'none', stroke: '#F0AD4E', 'stroke-width': '2.5', 'stroke-linecap': 'round' }),
    ]);
    wrap.appendChild(chime);
    crowdGroup.appendChild(wrap);
    crowdMembers.push({ pel: p, wrap, chime, targetX, targetY, startX, scale, idx: i });
  }
  root.appendChild(crowdGroup);

  // Center naive messenger pelican
  const centerPel = createNaivePelican();
  const centerWrap = el('g', { transform: 'translate(220, 816) scale(1.6)' }, [centerPel.root]);
  const centerChime = el('g', { opacity: '0', transform: 'translate(28, -126)' }, [
    el('path', { d: 'M -18,-8 Q 0,-28 18,-8', fill: 'none', stroke: '#E2A03F', 'stroke-width': '3.5', 'stroke-linecap': 'round' }),
    el('path', { d: 'M -28,-18 Q 0,-46 28,-18', fill: 'none', stroke: '#D9534F', 'stroke-width': '2.5', 'stroke-linecap': 'round' }),
  ]);
  centerWrap.appendChild(centerChime);
  root.appendChild(centerWrap);

  // Close-up Hero Envelope showing all 22 postmarks + unfolding recipient "你" + unfolding letter sheet!
  const heroMail = el('g', { transform: 'translate(960, 480) scale(0.25)', opacity: '0' });

  // Letter sheet sliding upward out of the envelope!
  const letterSheet = el('g', { transform: 'translate(0, 0)', opacity: '0' }, [
    el('rect', { x: '-310', y: '-180', width: '620', height: '240', rx: '8', fill: '#FFFDF9', stroke: '#2B2824', 'stroke-width': '3' }),
    el('line', { x1: '-260', y1: '-40', x2: '260', y2: '-40', stroke: '#E5DDD0', 'stroke-width': '2' }),
    el('text', {
      x: '0', y: '-82',
      'text-anchor': 'middle',
      fill: '#232428',
      'font-family': FONT_SERIF,
      'font-weight': '900',
      'font-size': '38',
      'letter-spacing': '2',
    }, ['一只鹈鹕，二十二种画法。']),
  ]);

  // Envelope body (680 x 430 centered at 0,0)
  const envBody = el('g', {}, [
    el('rect', { x: '-330', y: '-203', width: '680', height: '430', rx: '12', fill: '#1C1B18', opacity: '0.18' }),
    el('rect', { x: '-340', y: '-215', width: '680', height: '430', rx: '10', fill: '#FBF6EA', stroke: '#2C2824', 'stroke-width': '4' }),
    // Airmail stripes border
    el('rect', { x: '-328', y: '-203', width: '656', height: '406', rx: '6', fill: 'none', stroke: '#D13B2B', 'stroke-width': '2', 'stroke-dasharray': '18 14' }),
    // Route connection dotted map line connecting postmarks
    el('path', {
      d: 'M -250,-115 Q -100,-160 30,-115 T 250,-90 Q 260,30 120,105 T -220,120',
      fill: 'none', stroke: '#C2B49E', 'stroke-width': '2', 'stroke-dasharray': '6 6',
    }),
  ]);

  // 22 Postmarks mapped cleanly around the envelope face (leaving center band for recipient!)
  const pmCoords = [
    [-265, -150], [-190, -155], [-115, -150], [-40, -155], [35, -150], [110, -155], [185, -150], [260, -145],
    [-270, -70], [-200, -75], [200, -70], [270, -68],
    [-270, 15], [-195, 22], [195, 20], [268, 18],
    [-260, 118], [-165, 130], [-65, 135], [55, 135], [160, 130], [255, 120],
  ];
  const pmWraps = [];
  for (let i = 0; i < 22; i++) {
    const [px, py] = pmCoords[i];
    const rot = ((i % 5) - 2) * 5;
    const pmG = el('g', { transform: `translate(${px}, ${py}) rotate(${rot}) scale(0.68)` });
    const glowRing = el('circle', { r: '50', fill: WORLDS[i].accent, opacity: '0' });
    pmG.appendChild(glowRing);
    pmG.appendChild(buildPostmark(i, 1));
    envBody.appendChild(pmG);
    pmWraps.push({ pmG, glowRing, px, py, rot });
  }

  // Recipient box in center-lower region: folded crease vs unfolded revealing 「你」!
  const recipBox = el('g', { transform: 'translate(0, 20)' }, [
    el('rect', { x: '-128', y: '-54', width: '256', height: '108', rx: '6', fill: '#FFFDF8', stroke: '#8C7E6A', 'stroke-width': '2' }),
    el('text', { x: '-104', y: '-22', fill: '#7D7264', 'font-family': FONT_MONO, 'font-size': '17' }, ['TO / 收件人：']),
    el('text', {
      x: '14', y: '34', 'text-anchor': 'middle',
      fill: '#B8332A', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '56',
    }, ['你']),
  ]);
  const recipFoldMask = el('polygon', {
    points: '-130,-56 130,-56 130,56 -130,56',
    fill: '#EAE0CC', stroke: '#2C2824', 'stroke-width': '2.5',
  });
  envBody.append(recipBox, recipFoldMask);

  heroMail.append(letterSheet, envBody);
  root.appendChild(heroMail);

  // Subtle corner finale stamp card at the very end
  const finaleTag = el('g', { opacity: '0', transform: 'translate(960, 995)' }, [
    el('rect', { x: '-270', y: '-30', width: '540', height: '54', rx: '27', fill: '#22242A', opacity: '0.9' }),
    el('text', {
      x: '0', y: '5', 'text-anchor': 'middle', fill: '#FAF5EA',
      'font-family': FONT_SANS, 'font-size': '22', 'font-weight': '700', 'letter-spacing': '2',
    }, ['送达 · 一只鹈鹕，二十二种画法']),
  ]);
  root.appendChild(finaleTag);

  const centerSpeeds = [
    [0.0, 1.4],
    [1.8, 1.2],
    [2.1, 0],
    [12.0, 0],
  ];

  function update(localT, beat) {
    // 1. Center naive pelican rides into canvas center (0..2.1s)
    const cKin = evalCycleKinematics(localT, centerSpeeds);
    const cx = clamp(240 + cKin.dist * 310, 240, 960);
    const wheelAng = (cx - 240) / (28 * 1.6);
    const finalBell = localT >= 11.0;
    const bellWaveVal = finalBell ? Math.max(0.2, 1 - (localT - 11.0) * 0.6) : 0;

    // Pull center pelican smoothly down into foreground portrait spot as crowd gathers
    const pullP = easeInOutCubic(clamp((localT - 7.8) / 1.4, 0, 1));
    const cy = 816 + pullP * 48;
    const cScale = 1.6 - pullP * 0.35;
    setAttrs(centerWrap, { transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) scale(${cScale.toFixed(3)})` });
    centerPel.update({
      pedalAngle: cKin.pedalAngle,
      wheelAngle: wheelAng,
      showLetter: localT < 2.2,
      showPinwheel: true,
      pinwheelAngle: localT * 3.5,
      bellActive: bellWaveVal,
    });
    setAttrs(centerChime, { opacity: finalBell ? '1' : '0' });

    // 2. Hero envelope close-up + 22 postmarks lighting up (2.0 .. 8.8s) -> moves nicely above portrait!
    if (localT >= 1.8) {
      const zoomIn = easeOutCubic(clamp((localT - 1.8) / 0.7, 0, 1));
      const shrinkOut = easeInOutCubic(clamp((localT - 7.8) / 1.2, 0, 1));
      const mailScale = 0.25 + zoomIn * 0.85 - shrinkOut * 0.45;
      const mailY = 660 - zoomIn * 170 - shrinkOut * 215;
      setAttrs(heroMail, {
        opacity: zoomIn.toFixed(2),
        transform: `translate(960, ${mailY.toFixed(1)}) scale(${mailScale.toFixed(3)})`,
      });

      // Illuminate 22 postmarks one by one along beats 4..10 (2.0 .. 5.0s)
      for (let i = 0; i < 22; i++) {
        const litTime = 2.2 + i * 0.11;
        const litP = clamp((localT - litTime) / 0.25, 0, 1);
        const pulse = localT >= litTime ? 0.55 + 0.35 * Math.sin((localT - litTime) * 6) : 0;
        setAttrs(pmWraps[i].glowRing, { opacity: (litP * pulse).toFixed(2) });
        const sc = 0.68 + litP * 0.1 * Math.sin(litP * Math.PI);
        setAttrs(pmWraps[i].pmG, { transform: `translate(${pmWraps[i].px}, ${pmWraps[i].py}) rotate(${pmWraps[i].rot}) scale(${sc.toFixed(3)})` });
      }

      // Recipient flap unfolds revealing 「你」 (5.0 .. 5.8s)
      const unfoldP = easeOutCubic(clamp((localT - 5.0) / 0.7, 0, 1));
      setAttrs(recipFoldMask, {
        transform: `scale(1, ${Math.max(0.01, 1 - unfoldP).toFixed(3)})`,
        opacity: (1 - unfoldP).toFixed(2),
      });

      // Letter sheet slides upward displaying 「一只鹈鹕，二十二种画法。」 (5.8 .. 6.8s)
      const sheetP = easeOutCubic(clamp((localT - 5.8) / 0.9, 0, 1));
      setAttrs(letterSheet, {
        opacity: sheetP.toFixed(2),
        transform: `translate(0, ${(-sheetP * 195).toFixed(1)})`,
      });
    } else {
      setAttrs(heroMail, { opacity: '0' });
    }

    // 3. 22 Styled pelicans ride in from all edges into the family portrait (8.2 .. 11.0s)
    for (const m of crowdMembers) {
      const stagger = (m.idx % 11) * 0.08;
      const enterP = easeOutCubic(clamp((localT - 8.2 - stagger) / 1.9, 0, 1));
      if (enterP <= 0) {
        setAttrs(m.wrap, { opacity: '0' });
      } else {
        const x = m.startX + (m.targetX - m.startX) * enterP;
        const moving = enterP < 0.995;
        const ped = enterP * Math.PI * 6;
        const distPx = Math.abs(x - m.startX);
        setAttrs(m.wrap, {
          opacity: Math.min(1, enterP * 3).toFixed(2),
          transform: `translate(${x.toFixed(1)}, ${m.targetY.toFixed(1)}) scale(${m.scale})`,
        });
        m.pel.update({
          pedalAngle: ped,
          wheelAngle: distPx / 28,
          t: localT,
          beat,
          pinwheelAngle: moving ? localT * 10 : localT * 2.5,
          gearOn: true,
        });
        setAttrs(m.chime, {
          opacity: finalBell ? Math.max(0.25, 0.7 + 0.3 * Math.sin(localT * 24 + m.idx)).toFixed(2) : '0',
        });
      }
    }

    // 4. Constellation of 22 origami stars + final title badge
    const starP = easeOutCubic(clamp((localT - 9.2) / 1.4, 0, 1));
    setAttrs(starArc, { opacity: starP.toFixed(2) });
    for (let i = 0; i < starNodes.length; i++) {
      const rot = (localT * 30 + i * 16) % 360;
      const bob = Math.sin(localT * 3 + i) * 6;
      setAttrs(starNodes[i].node, {
        transform: `translate(${starNodes[i].sx.toFixed(1)}, ${(starNodes[i].sy + bob).toFixed(1)}) rotate(${rot.toFixed(1)}) scale(0.85)`,
      });
    }

    setAttrs(finaleTag, {
      opacity: easeOutCubic(clamp((localT - 10.6) / 0.5, 0, 1)).toFixed(2),
    });
  }

  return { root, update };
}
