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
 * 4.1 红黑拼贴风 (Red-Black Collage)
 * Diagonal constructivist poster, strictly Red / Black / Off-White, split inset panels,
 * cutout crowd signs, flying characters forming 「急件·鹈鹕」, giant red stamp slam!
 */
export function createWorld01() {
  const root = el('g');

  // Off-white poster background + subtle paper grain
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#F4EFE6' }));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-paper-grain)' }));

  // Tilted poster world container (-11 deg)
  const poster = el('g', { transform: 'translate(960, 540) rotate(-11) translate(-960, -540)' });

  // Radial starburst wedges in red & black
  const burst = el('g', { transform: 'translate(1320, 320)', opacity: '0.92' });
  for (let i = 0; i < 16; i++) {
    const a1 = (i * Math.PI) / 8;
    const a2 = a1 + Math.PI / 16;
    const r = 1400;
    burst.appendChild(
      el('polygon', {
        points: `0,0 ${(Math.cos(a1) * r).toFixed(0)},${(Math.sin(a1) * r).toFixed(0)} ${(Math.cos(a2) * r).toFixed(0)},${(Math.sin(a2) * r).toFixed(0)}`,
        fill: i % 2 === 0 ? '#D92323' : '#111111',
        opacity: i % 2 === 0 ? '0.16' : '0.07',
      })
    );
  }
  poster.appendChild(burst);

  // Torn-edge red and black rooftop silhouettes
  poster.appendChild(
    el('polygon', {
      points: '-200,820 120,660 280,710 460,540 620,620 820,480 1050,600 1240,460 1460,590 1720,440 2120,650 2120,1300 -200,1300',
      fill: '#141414',
    })
  );
  // Jagged torn white/red diagonal road strip
  poster.appendChild(
    el('polygon', {
      points: '-220,890 2160,720 2160,850 -220,1040',
      fill: '#D92323',
    })
  );
  poster.appendChild(
    el('polygon', {
      points: '-220,908 2160,740 2160,762 -220,930',
      fill: '#FFFDF8',
    })
  );

  // Collage cutout crowd holding blank/patterned picket signs along the lower strip
  const crowd = el('g');
  const rng = createRng(101);
  for (let i = 0; i < 9; i++) {
    const cx = 240 + i * 195 + (rng() - 0.5) * 30;
    const cy = 965 - i * 12;
    const person = el('g', { transform: `translate(${cx.toFixed(0)}, ${cy.toFixed(0)})` });
    person.appendChild(el('polygon', { points: '-24,90 -16,0 18,0 26,90', fill: i % 2 === 0 ? '#111111' : '#D92323' }));
    person.appendChild(el('circle', { cx: '0', cy: '-18', r: '15', fill: '#111111' }));
    // Signboard
    person.appendChild(el('line', { x1: '18', y1: '10', x2: '26', y2: '-68', stroke: '#FFFDF8', 'stroke-width': '5' }));
    person.appendChild(el('rect', { x: '-4', y: '-105', width: '58', height: '38', fill: '#FFFDF8', stroke: '#111111', 'stroke-width': '4' }));
    person.appendChild(el('rect', { x: '4', y: '-97', width: '42', height: '8', fill: '#D92323' }));
    crowd.appendChild(person);
  }
  poster.appendChild(crowd);

  // Proactive Expansion #1: Hidden red-black origami star tucked on rooftop
  const hiddenStar = buildOrigamiStar('#D92323', '#FFFDF8');
  setAttrs(hiddenStar, { transform: 'translate(1456, 466) rotate(15) scale(0.95)' });
  poster.appendChild(hiddenStar);

  // Pelican riding diagonally up from bottom-left to top-right
  const pelican = createStyledPelican(0);
  const pelWrap = el('g', { transform: 'translate(300, 820) scale(1.65)' }, [pelican.root]);
  poster.appendChild(pelWrap);

  // Diagonal Split-Panel Close-up Frame ("几块斜切的分格轮流给出近景和远景")
  const splitPanel = el('g', { opacity: '0' }, [
    el('polygon', { points: '1260,80 1850,40 1790,460 1200,490', fill: '#FFFDF8', stroke: '#111111', 'stroke-width': '10' }),
    el('polygon', { points: '1275,95 1830,58 1775,442 1220,472', fill: '#D92323' }),
    // Bold close-up wheel + beak geometric cutout inside inset panel
    el('circle', { cx: '1460', cy: '320', r: '125', fill: '#111111', stroke: '#FFFDF8', 'stroke-width': '8' }),
    el('circle', { cx: '1460', cy: '320', r: '42', fill: '#D92323' }),
    el('polygon', { points: '1500,145 1785,205 1720,275 1480,235', fill: '#111111', stroke: '#FFFDF8', 'stroke-width': '6' }),
  ]);
  poster.appendChild(splitPanel);

  // Flying cutout characters forming 「急件·鹈鹕」
  const chars = ['急', '件', '·', '鹈', '鹕'];
  const charStarts = [
    [-250, -140, -45],
    [2050, -100, 62],
    [960, -220, -90],
    [-200, 1200, 48],
    [2100, 1180, -52],
  ];
  const charNodes = [];
  for (let i = 0; i < chars.length; i++) {
    const cg = el('g', { opacity: '0' });
    cg.appendChild(el('rect', { x: '-44', y: '-50', width: '88', height: '94', fill: i % 2 === 0 ? '#111111' : '#D92323', stroke: '#FFFDF8', 'stroke-width': '4' }));
    cg.appendChild(el('text', {
      x: '0', y: '18', 'text-anchor': 'middle', fill: '#FFFDF8',
      'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '58',
    }, [chars[i]]));
    poster.appendChild(cg);
    charNodes.push(cg);
  }

  // Hero Collage Letter + Giant Stamp slamming down from off-screen!
  const collageLetter = el('g', { transform: 'translate(960, 560) scale(0)', opacity: '0' }, [
    el('rect', { x: '-160', y: '-105', width: '320', height: '210', fill: '#FFFDF8', stroke: '#111111', 'stroke-width': '8' }),
    el('polygon', { points: '-160,-105 0,10 160,-105', fill: 'none', stroke: '#111111', 'stroke-width': '6' }),
    el('rect', { x: '-130', y: '25', width: '140', height: '22', fill: '#111111' }),
    el('rect', { x: '-130', y: '58', width: '95', height: '14', fill: '#D92323' }),
  ]);
  const stampOnLetter = el('g', { transform: 'translate(75, -10) rotate(-14)', opacity: '0' }, [buildPostmark(0, 1.45)]);
  collageLetter.appendChild(stampOnLetter);

  const giantStamp = el('g', { transform: 'translate(1035, -300)', opacity: '0' }, [
    el('rect', { x: '-58', y: '-220', width: '116', height: '180', fill: '#111111', stroke: '#FFFDF8', 'stroke-width': '5' }),
    el('rect', { x: '-72', y: '-40', width: '144', height: '82', fill: '#D92323', stroke: '#111111', 'stroke-width': '6' }),
  ]);
  poster.append(collageLetter, giantStamp);

  root.appendChild(poster);

  // Title Card: Ransomed/Collage headline block top-left
  const titleCard = el('g', { transform: 'translate(68, 56) rotate(-3)' }, [
    el('rect', { x: '0', y: '0', width: '480', height: '104', fill: '#111111', stroke: '#FFFDF8', 'stroke-width': '5' }),
    el('rect', { x: '12', y: '10', width: '74', height: '84', fill: '#D92323' }),
    el('text', { x: '49', y: '68', 'text-anchor': 'middle', fill: '#FFFDF8', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '44' }, ['01']),
    el('text', { x: '106', y: '52', fill: '#FFFDF8', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '34', 'letter-spacing': '2' }, ['红黑拼贴风']),
    el('text', { x: '106', y: '86', fill: '#FF5B5B', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '20', 'letter-spacing': '1.5' }, ['RED-BLACK COLLAGE']),
  ]);
  root.appendChild(titleCard);

  const speedKeys = [
    [0.0, 1.35],
    [1.9, 1.2],
    [2.2, 0.15],
    [3.8, 0.15],
    [4.2, 1.5],
    [6.0, 1.7],
  ];

  function update(localT, beat) {
    const kin = evalCycleKinematics(localT, speedKeys);
    const px = 220 + kin.dist * 330;
    const py = 855 - kin.dist * 24;
    const wheelAng = (kin.dist * 330) / (29 * 1.65);

    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) scale(1.65)` });
    pelican.update({
      pedalAngle: kin.pedalAngle,
      wheelAngle: wheelAng,
      t: localT,
      beat,
      pinwheelAngle: kin.dist * 12,
    });

    // Crowd cheering bounce on beat
    const crowdBounce = Math.abs(Math.sin(beat * Math.PI)) * -14;
    setAttrs(crowd, { transform: `translate(0, ${crowdBounce.toFixed(1)})` });

    // Alternating diagonal inset panel in Bar 1 & Bar 3
    const showInset = (localT > 0.7 && localT < 2.1) || (localT > 4.3 && localT < 5.7);
    setAttrs(splitPanel, { opacity: showInset ? '1' : '0' });

    // Bar 2 (2.0..4.0s): Flying characters assemble 「急件·鹈鹕」 & giant stamp slams on letter!
    if (localT >= 1.9) {
      const flyP = easeOutCubic(clamp((localT - 1.9) / 0.85, 0, 1));
      for (let i = 0; i < charNodes.length; i++) {
        const [sx, sy, sr] = charStarts[i];
        const tx = 640 + i * 110;
        const ty = 170;
        const x = lerp(sx, tx, flyP);
        const y = lerp(sy, ty, flyP);
        const r = lerp(sr, (i % 2 === 0 ? -4 : 4), flyP);
        setAttrs(charNodes[i], {
          opacity: Math.min(1, flyP * 2).toFixed(2),
          transform: `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${r.toFixed(1)})`,
        });
      }

      const mailP = easeOutCubic(clamp((localT - 2.1) / 0.4, 0, 1));
      const mailOut = easeInOutCubic(clamp((localT - 4.1) / 0.45, 0, 1));
      const mailScale = (0.3 + 0.72 * mailP) * (1 - 0.85 * mailOut);
      setAttrs(collageLetter, {
        opacity: (mailP * (1 - mailOut)).toFixed(2),
        transform: `translate(720, ${(420 - mailOut * 100).toFixed(1)}) scale(${Math.max(0.01, mailScale).toFixed(2)})`,
      });

      // Giant stamp slams down right at localT = 3.1s (beat 6.2)!
      const slamDown = easeOutCubic(clamp((localT - 2.85) / 0.25, 0, 1));
      const slamUp = easeOutCubic(clamp((localT - 3.35) / 0.45, 0, 1));
      if (localT >= 2.75 && localT < 4.1) {
        const sy = lerp(-360, 320, slamDown) - slamUp * 780;
        setAttrs(giantStamp, {
          opacity: (1 - slamUp).toFixed(2),
          transform: `translate(795, ${sy.toFixed(1)})`,
        });
      } else {
        setAttrs(giantStamp, { opacity: '0' });
      }
      setAttrs(stampOnLetter, { opacity: localT >= 3.08 ? '1' : '0' });
    } else {
      charNodes.forEach((n) => setAttrs(n, { opacity: '0' }));
      setAttrs(collageLetter, { opacity: '0' });
      setAttrs(giantStamp, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.2 星际列车风 (Interstellar Railway)
 * Deep starry void, star-chart UI lines, multi-layer parallax stars, glowing track,
 * warm-lit train cars, conductor punching a star-shaped hole & inserting 「终点站：下一种画法」!
 */
export function createWorld02() {
  const root = el('g');

  // Deep space backdrop
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#060918' }));
  root.appendChild(el('circle', { cx: '1480', cy: '250', r: '420', fill: 'url(#grad-glow-nebula)' }));

  // 3 Parallax star layers
  const rng = createRng(202);
  const starLayerFar = el('g');
  const starLayerMid = el('g');
  for (let i = 0; i < 95; i++) {
    const sx = rng() * 2400;
    const sy = rng() * 980;
    const r = 1 + rng() * 2.2;
    const target = i % 2 === 0 ? starLayerFar : starLayerMid;
    target.appendChild(el('circle', { cx: sx.toFixed(1), cy: sy.toFixed(1), r: r.toFixed(1), fill: i % 5 === 0 ? '#F5C451' : '#DCE8FF', opacity: (0.4 + rng() * 0.6).toFixed(2) }));
  }
  root.append(starLayerFar, starLayerMid);

  // Ringed planet + constellation chart lines
  const planet = el('g', { transform: 'translate(1480, 260)' }, [
    el('circle', { r: '88', fill: '#1D2B64', stroke: '#F5C451', 'stroke-width': '2' }),
    el('ellipse', { rx: '155', ry: '34', transform: 'rotate(-16)', fill: 'none', stroke: '#F5C451', 'stroke-width': '2.2', opacity: '0.8' }),
    el('path', { d: 'M -520,80 L -410,-30 L -290,40 L -180,-70', fill: 'none', stroke: '#7EE8FA', 'stroke-width': '1.2', 'stroke-dasharray': '5 5', opacity: '0.55' }),
  ]);
  root.appendChild(planet);

  // Celestial Star-Chart Navigation HUD Frame
  root.appendChild(el('rect', { x: '36', y: '32', width: '1848', height: '1016', fill: 'none', stroke: '#F5C451', 'stroke-width': '1.5', opacity: '0.5' }));
  root.appendChild(el('circle', { cx: '960', cy: '540', r: '470', fill: 'none', stroke: '#7EE8FA', 'stroke-width': '1', 'stroke-dasharray': '10 10', opacity: '0.25' }));

  // Proactive Expansion #1: Hidden golden origami star tucked into constellation chart!
  const hiddenStar = buildOrigamiStar('#F5C451', '#060918');
  setAttrs(hiddenStar, { transform: 'translate(1070, 228) scale(0.85)' });
  root.appendChild(hiddenStar);

  // Glowing stellar railway track crossing horizontally
  root.appendChild(el('line', { x1: '0', y1: '520', x2: '1920', y2: '520', stroke: '#7EE8FA', 'stroke-width': '14', opacity: '0.26' }));
  root.appendChild(el('line', { x1: '0', y1: '520', x2: '1920', y2: '520', stroke: '#FFF7D6', 'stroke-width': '3' }));
  root.appendChild(el('line', { x1: '0', y1: '816', x2: '1920', y2: '816', stroke: '#F5C451', 'stroke-width': '3', opacity: '0.8' }));

  // Interstellar Train with warm glowing carriage windows + conductor vestibule!
  const train = el('g', { transform: 'translate(-200, 355)' });
  const passFaces = [];
  for (let c = 0; c < 3; c++) {
    const cx = c * 365;
    train.appendChild(el('rect', { x: cx, y: '0', width: '345', height: '150', rx: '14', fill: '#12193A', stroke: '#F5C451', 'stroke-width': '3' }));
    train.appendChild(el('line', { x1: cx + 10, y1: '18', x2: cx + 335, y2: '18', stroke: '#F5C451', 'stroke-width': '2' }));
    for (let w = 0; w < 4; w++) {
      const wx = cx + 28 + w * 78;
      train.appendChild(el('rect', { x: wx, y: '42', width: '54', height: '58', rx: '6', fill: '#FFD875', stroke: '#F5C451', 'stroke-width': '2' }));
      const pFace = el('circle', { cx: wx + 27, cy: '86', r: '12', fill: '#2B1F16', opacity: '0' });
      train.appendChild(pFace);
      passFaces.push(pFace);
    }
  }
  train.appendChild(el('polygon', { points: '1095,0 1235,68 1235,150 1095,150', fill: '#192556', stroke: '#F5C451', 'stroke-width': '3' }));
  train.appendChild(el('circle', { cx: '1210', cy: '106', r: '28', fill: 'url(#grad-glow-gold)' }));
  train.appendChild(el('circle', { cx: '1210', cy: '106', r: '14', fill: '#FFF7D6' }));

  // Conductor leaning out of rear vestibule with ticket puncher
  const conductor = el('g', { transform: 'translate(760, 120)', opacity: '0' }, [
    el('rect', { x: '-18', y: '-10', width: '36', height: '50', rx: '6', fill: '#213575', stroke: '#F5C451', 'stroke-width': '2' }),
    el('circle', { cx: '0', cy: '-24', r: '15', fill: '#FFE2B8', stroke: '#F5C451', 'stroke-width': '2' }),
    el('rect', { x: '-16', y: '-40', width: '32', height: '10', fill: '#0A102B', stroke: '#F5C451', 'stroke-width': '1.5' }),
    // Puncher arm extending down toward pelican's letter
    el('path', { d: 'M 10,12 L 48,76', stroke: '#F5C451', 'stroke-width': '6', 'stroke-linecap': 'round' }),
    el('polygon', { points: '42,72 60,72 54,94 38,88', fill: '#F5C451' }),
  ]);
  train.appendChild(conductor);
  root.appendChild(train);

  // Stardust trail behind pelican wheel
  const stardust = el('g');
  const dustDots = [];
  for (let i = 0; i < 14; i++) {
    const d = el('circle', { cx: '0', cy: '0', r: (3 + (i % 3) * 1.5).toFixed(1), fill: i % 2 === 0 ? '#FFF2B2' : '#7EE8FA', opacity: '0' });
    stardust.appendChild(d);
    dustDots.push(d);
  }
  root.appendChild(stardust);

  // Pelican riding on lower glowing star track
  const pelican = createStyledPelican(1);
  const pelWrap = el('g', { transform: 'translate(220, 767) scale(1.65)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Hero Star-Chart Envelope + Punched Star Hole + Ticket 「终点站：下一种画法」
  const heroTicketWrap = el('g', { transform: 'translate(960, 620) scale(0)', opacity: '0' }, [
    el('rect', { x: '-185', y: '-110', width: '370', height: '220', rx: '10', fill: '#0F183B', stroke: '#F5C451', 'stroke-width': '4' }),
    el('path', { d: 'M -185,-110 L 0,15 L 185,-110', fill: 'none', stroke: '#F5C451', 'stroke-width': '2.5' }),
  ]);
  const punchedStarMark = el('g', { transform: 'translate(105, -28)', opacity: '0' }, [buildPostmark(1, 1.2)]);
  const slippedTicket = el('g', { transform: 'translate(-20, -140)', opacity: '0' }, [
    el('rect', { x: '-145', y: '-42', width: '290', height: '84', rx: '8', fill: '#FFF4CE', stroke: '#F5C451', 'stroke-width': '3' }),
    el('text', { x: '0', y: '-8', 'text-anchor': 'middle', fill: '#12193A', 'font-family': FONT_MONO, 'font-size': '14', 'font-weight': '700' }, ['GALAXY EXPRESS TICKET']),
    el('text', { x: '0', y: '22', 'text-anchor': 'middle', fill: '#B8332A', 'font-family': FONT_SANS, 'font-size': '21', 'font-weight': '900' }, ['终点站：下一种画法']),
  ]);
  heroTicketWrap.append(slippedTicket, punchedStarMark);
  root.appendChild(heroTicketWrap);

  // Title Card: Celestial Brass Station Placard
  root.appendChild(
    el('g', { transform: 'translate(76, 62)' }, [
      el('rect', { x: '0', y: '0', width: '490', height: '88', rx: '6', fill: '#0D1433', fillOpacity: '0.88', stroke: '#F5C451', 'stroke-width': '2.5' }),
      el('circle', { cx: '44', cy: '44', r: '24', fill: 'none', stroke: '#7EE8FA', 'stroke-width': '2' }),
      el('text', { x: '44', y: '52', 'text-anchor': 'middle', fill: '#F5C451', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '24' }, ['02']),
      el('text', { x: '86', y: '44', fill: '#FFF9DF', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '32', 'letter-spacing': '2' }, ['星际列车风']),
      el('text', { x: '86', y: '72', fill: '#7EE8FA', 'font-family': FONT_MONO, 'font-size': '17', 'letter-spacing': '1.5' }, ['INTERSTELLAR RAILWAY']),
    ])
  );

  const speedKeys = [
    [0.0, 1.55],
    [2.0, 1.2],
    [4.0, 1.2],
    [6.0, 1.75],
  ];

  function update(localT, beat) {
    const kin = evalCycleKinematics(localT, speedKeys);
    // Multi-layer parallax stars
    setAttrs(starLayerFar, { transform: `translate(${(-(localT * 28) % 450).toFixed(1)}, 0)` });
    setAttrs(starLayerMid, { transform: `translate(${(-(localT * 68) % 450).toFixed(1)}, 0)` });

    // Train glides across at steady speed; pelican catches up and paces alongside in Bar 2!
    const trainX = -260 + localT * 145;
    setAttrs(train, { transform: `translate(${trainX.toFixed(1)}, 355)` });

    const px = 210 + kin.dist * 215;
    const wheelAng = (kin.dist * 215) / (30 * 1.65);
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, 767) scale(1.65)` });
    pelican.update({ pedalAngle: kin.pedalAngle, wheelAngle: wheelAng, pinwheelAngle: kin.dist * 12 });

    // Stardust trail behind rear wheel
    for (let i = 0; i < dustDots.length; i++) {
      const lag = (i + 1) * 26;
      const dx = px - 70 - lag;
      const dy = 786 + Math.sin(localT * 8 + i) * 14;
      setAttrs(dustDots[i], {
        cx: dx.toFixed(1),
        cy: dy.toFixed(1),
        opacity: Math.max(0, 0.85 - i * 0.055).toFixed(2),
      });
    }

    // Bar 2 (2.0..4.0s): Passengers lean into windows, conductor punches star hole & slips ticket
    const watchP = easeOutCubic(clamp((localT - 1.8) / 0.6, 0, 1));
    passFaces.forEach((f, idx) => {
      const show = localT > 1.7 + (idx % 4) * 0.12 && localT < 4.9;
      setAttrs(f, { opacity: show ? watchP.toFixed(2) : '0' });
    });
    const condP = clamp((localT - 2.1) / 0.35, 0, 1) * (1 - clamp((localT - 4.0) / 0.4, 0, 1));
    setAttrs(conductor, { opacity: condP.toFixed(2) });

    if (localT >= 2.2 && localT < 4.7) {
      const showIn = easeOutCubic(clamp((localT - 2.2) / 0.35, 0, 1));
      const hideOut = easeInOutCubic(clamp((localT - 4.2) / 0.45, 0, 1));
      const sc = (0.28 + 0.56 * showIn) * (1 - 0.85 * hideOut);
      setAttrs(heroTicketWrap, {
        opacity: (showIn * (1 - hideOut)).toFixed(2),
        transform: `translate(1480, 720) scale(${Math.max(0.01, sc).toFixed(2)})`,
      });
      setAttrs(punchedStarMark, { opacity: localT >= 2.9 ? '1' : '0' });
      const tkP = easeOutCubic(clamp((localT - 3.25) / 0.45, 0, 1));
      setAttrs(slippedTicket, {
        opacity: tkP.toFixed(2),
        transform: `translate(-20, ${(-140 + tkP * 90).toFixed(1)})`,
      });
    } else {
      setAttrs(heroTicketWrap, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.3 奇幻冒险金饰风 (Fantasy Adventure)
 * Ornate gold filigree border & corner elements; Bar 1 high overhead meadow/castle vista;
 * Bar 2 cliff checkpoint knight kneels at seal; Bar 3 pelican deploys glider wing over lake with bird V-formation!
 */
export function createWorld03() {
  const root = el('g');

  // Bright fantasy sky, distant white castle spires, emerald hills & lake
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#79CCF2' }));
  root.appendChild(el('ellipse', { cx: '1460', cy: '720', rx: '640', ry: '220', fill: '#3AB2C5' })); // Fantasy lake

  // Distant fantasy castle on hilltop
  root.appendChild(
    el('g', { transform: 'translate(1320, 210)' }, [
      el('path', { d: 'M -180,260 Q 0,80 180,260 Z', fill: '#8CC96B' }),
      el('rect', { x: '-70', y: '80', width: '140', height: '110', fill: '#F7F3E9', stroke: '#4A5D75', 'stroke-width': '3' }),
      el('rect', { x: '-85', y: '40', width: '32', height: '140', fill: '#F7F3E9', stroke: '#4A5D75', 'stroke-width': '3' }),
      el('polygon', { points: '-92,40 -69,-10 -46,40', fill: '#D94848' }),
      el('rect', { x: '53', y: '40', width: '32', height: '140', fill: '#F7F3E9', stroke: '#4A5D75', 'stroke-width': '3' }),
      el('polygon', { points: '46,40 69,-10 92,40', fill: '#D94848' }),
      el('rect', { x: '-22', y: '20', width: '44', height: '130', fill: '#F7F3E9', stroke: '#4A5D75', 'stroke-width': '3' }),
      el('polygon', { points: '-28,20 0,-42 28,20', fill: '#3A7BD5' }),
    ])
  );

  // Foreground emerald plateau + cliff edge at x=980!
  const cliffGround = el('path', {
    d: 'M 0,480 Q 320,560 560,640 Q 790,690 980,715 L 940,1080 L 0,1080 Z',
    fill: '#5EB657', stroke: '#2F6E32', 'stroke-width': '5',
  });
  const windingTrail = el('path', {
    d: 'M 70,515 Q 340,595 540,665 T 960,715',
    fill: 'none', stroke: '#EBD39C', 'stroke-width': '38', 'stroke-linecap': 'round',
  });
  root.append(cliffGround, windingTrail);

  // Proactive Expansion #1: Hidden gold origami star tucked near castle spire/meadow
  const hiddenStar = buildOrigamiStar('#FFE270', '#8E5908');
  setAttrs(hiddenStar, { transform: 'translate(1320, 152) scale(0.8)' });
  root.appendChild(hiddenStar);

  // Checkpoint Knight at cliff edge (x = 890, y = 708)
  const knight = el('g', { transform: 'translate(890, 708)' });
  const kBody = el('g', {}, [
    el('rect', { x: '-20', y: '-88', width: '40', height: '54', rx: '6', fill: '#CBD5E1', stroke: '#334155', 'stroke-width': '3' }),
    el('rect', { x: '-16', y: '-124', width: '32', height: '34', rx: '8', fill: '#E2E8F0', stroke: '#334155', 'stroke-width': '3' }),
    el('path', { d: 'M -6,-132 Q 10,-152 24,-138', fill: 'none', stroke: '#D94848', 'stroke-width': '8', 'stroke-linecap': 'round' }),
    el('line', { x1: '-10', y1: '-34', x2: '-12', y2: '0', stroke: '#475569', 'stroke-width': '9' }),
    el('line', { x1: '10', y1: '-34', x2: '12', y2: '0', stroke: '#475569', 'stroke-width': '9' }),
  ]);
  const lance = el('line', { x1: '-26', y1: '-20', x2: '-26', y2: '-165', stroke: '#E0A82E', 'stroke-width': '6', 'stroke-linecap': 'round' });
  knight.append(kBody, lance);
  root.appendChild(knight);

  // Pelican (starts small on winding overhead trail, grows as it nears cliff, then glides out!)
  const pelican = createStyledPelican(2);
  const pelWrap = el('g', { transform: 'translate(140, 520) scale(0.7)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Escorting V-formation of birds when gliding over the lake (Bar 3)
  const birdsGroup = el('g', { opacity: '0' });
  const birdNodes = [];
  for (let i = 0; i < 5; i++) {
    const b = el('path', { d: 'M -16,4 Q -6,-10 0,0 Q 6,-10 16,4', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '3.5', 'stroke-linecap': 'round' });
    birdsGroup.appendChild(b);
    birdNodes.push(b);
  }
  root.appendChild(birdsGroup);

  // Parchment pass letter + embossed gold wax seal
  const passScroll = el('g', { transform: 'translate(780, 480) scale(0)', opacity: '0' }, [
    el('rect', { x: '-140', y: '-85', width: '280', height: '170', rx: '8', fill: '#FDF3D7', stroke: '#9E6814', 'stroke-width': '4' }),
    el('line', { x1: '-100', y1: '-35', x2: '100', y2: '-35', stroke: '#B8893D', 'stroke-width': '3' }),
    el('line', { x1: '-100', y1: '0', x2: '60', y2: '0', stroke: '#B8893D', 'stroke-width': '3' }),
  ]);
  const waxSeal = el('g', { transform: 'translate(75, 30)', opacity: '0' }, [buildPostmark(2, 1.1)]);
  passScroll.appendChild(waxSeal);
  root.appendChild(passScroll);

  // Ornate Gold Filigree Border & 4 Corner Elemental Emblems
  const goldBorder = el('g', {}, [
    el('rect', { x: '24', y: '24', width: '1872', height: '1032', rx: '18', fill: 'none', stroke: '#E0A82E', 'stroke-width': '10' }),
    el('rect', { x: '42', y: '42', width: '1836', height: '996', rx: '10', fill: 'none', stroke: '#FFF0AD', 'stroke-width': '2.5' }),
  ]);
  const elemBadges = [
    [54, 54, '#FF6B4A', 'M 0,-14 Q 10,0 0,14 Q -10,0 0,-14'],
    [1866, 54, '#4AB8FF', 'M 0,-14 L 10,4 A 10,10 0 1 1 -10,4 Z'],
    [54, 1026, '#5CD669', 'M -12,10 Q 0,-16 14,-10 Q 8,14 -12,10'],
    [1866, 1026, '#FFD24A', 'M -14,0 H 14 M 0,-14 V 14'],
  ];
  for (const [bx, by, col, d] of elemBadges) {
    goldBorder.appendChild(el('circle', { cx: bx, cy: by, r: '26', fill: '#2B2214', stroke: '#E0A82E', 'stroke-width': '4' }));
    goldBorder.appendChild(el('path', { d, fill: col, stroke: col, 'stroke-width': '2', transform: `translate(${bx}, ${by})` }));
  }
  root.appendChild(goldBorder);

  // Title Card: Gold-trimmed Heraldic Ribbon
  root.appendChild(
    el('g', { transform: 'translate(960, 74)' }, [
      el('path', { d: 'M -290,-32 H 290 L 265,0 L 290,32 H -290 L -265,0 Z', fill: '#2B2214', stroke: '#E0A82E', 'stroke-width': '4' }),
      el('text', { x: '0', y: '-1', 'text-anchor': 'middle', fill: '#FFF5CC', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '28', 'letter-spacing': '2' }, ['03 奇幻冒险金饰风']),
      el('text', { x: '0', y: '22', 'text-anchor': 'middle', fill: '#E0A82E', 'font-family': FONT_MONO, 'font-size': '14', 'letter-spacing': '2' }, ['FANTASY ADVENTURE']),
    ])
  );

  function update(localT, beat) {
    let px, py, sc, gliderOpen = 0, pedalAng = localT * Math.PI * 2, wheelAng = localT * 6;

    if (localT < 2.2) {
      // Bar 1: High vista along winding path toward cliff
      const p = easeInOutCubic(localT / 2.2);
      px = lerp(130, 730, p);
      py = lerp(520, 690, p) + Math.sin(p * Math.PI) * 28;
      sc = lerp(0.65, 1.35, p);
    } else if (localT < 4.0) {
      // Bar 2: Halted at cliff checkpoint, presenting letter
      px = 730;
      py = 690;
      sc = 1.35;
      pedalAng = 0;
      wheelAng = 0;
    } else {
      // Bar 3: Launches off cliff edge and glides across sunlit lake!
      const p = easeOutCubic((localT - 4.0) / 2.0);
      px = lerp(730, 1680, p);
      py = lerp(690, 420, p) + Math.sin(p * Math.PI) * 55;
      sc = lerp(1.35, 1.05, p);
      gliderOpen = 1;
    }

    setAttrs(pelWrap, {
      transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${gliderOpen ? '-10' : '0'}) scale(${sc.toFixed(2)})`,
    });
    pelican.update({ pedalAngle: pedalAng, wheelAngle: wheelAng, gliderOpen, t: localT, pinwheelAngle: localT * 8 });

    // Knight blocks path with lowered lance in Bar 1, drops to one knee at localT >= 3.1s!
    const kneelP = easeOutCubic(clamp((localT - 3.1) / 0.45, 0, 1));
    setAttrs(kBody, { transform: `translate(0, ${(kneelP * 26).toFixed(1)})` });
    setAttrs(lance, { transform: `rotate(${(-kneelP * 68).toFixed(1)} -26 -20)` });

    // Pass scroll & gold wax seal in Bar 2
    if (localT >= 2.2 && localT < 4.2) {
      const showP = easeOutCubic(clamp((localT - 2.2) / 0.3, 0, 1));
      const hideP = easeInOutCubic(clamp((localT - 3.85) / 0.35, 0, 1));
      const s = showP * (1 - hideP);
      setAttrs(passScroll, { opacity: s.toFixed(2), transform: `translate(780, 480) scale(${Math.max(0.01, s).toFixed(2)})` });
      setAttrs(waxSeal, { opacity: localT >= 2.9 ? '1' : '0' });
    } else {
      setAttrs(passScroll, { opacity: '0' });
    }

    // Escort birds flying in V-formation during Bar 3 glide
    if (localT >= 4.1) {
      setAttrs(birdsGroup, { opacity: clamp((localT - 4.1) / 0.4, 0, 1).toFixed(2) });
      birdNodes.forEach((b, idx) => {
        const bx = px - 120 - idx * 45;
        const by = py - 85 + (idx % 2 === 0 ? -1 : 1) * (idx + 1) * 24 + Math.sin(beat * Math.PI * 2 + idx) * 6;
        setAttrs(b, { transform: `translate(${bx.toFixed(1)}, ${by.toFixed(1)})` });
      });
    } else {
      setAttrs(birdsGroup, { opacity: '0' });
    }
  }

  return { root, update };
}

/**
 * 4.4 清爽蓝白校园风 (Bright Campus)
 * Front slightly-overhead perspective looking at white academy gate!
 * Pelican with floating halo rides straight TOWARD camera!
 */
export function createWorld04() {
  const root = el('g');

  // Sunny sky-blue & crisp white academy background
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#E8F4FF' }));
  root.appendChild(el('rect', { x: '0', y: '0', width: '1920', height: '560', fill: '#BEE3FF' }));
  // White fluffy geometric clouds
  root.appendChild(el('ellipse', { cx: '340', cy: '190', rx: '180', ry: '55', fill: '#FFFFFF', opacity: '0.85' }));
  root.appendChild(el('ellipse', { cx: '1520', cy: '150', rx: '210', ry: '60', fill: '#FFFFFF', opacity: '0.85' }));

  // Elevated skybridge & monorail train gliding horizontally!
  root.appendChild(el('rect', { x: '0', y: '290', width: '1920', height: '32', fill: '#FFFFFF', stroke: '#92C7F7', 'stroke-width': '3' }));
  const monorail = el('g', { transform: 'translate(-400, 244)' }, [
    el('rect', { x: '0', y: '0', width: '480', height: '42', rx: '18', fill: '#FFFFFF', stroke: '#2F88FF', 'stroke-width': '3' }),
    el('rect', { x: '26', y: '10', width: '420', height: '14', rx: '6', fill: '#7AC4FF' }),
  ]);
  root.appendChild(monorail);

  // Clean white academy buildings left & right
  root.appendChild(el('rect', { x: '140', y: '230', width: '420', height: '420', rx: '10', fill: '#FFFFFF', stroke: '#B6D9F7', 'stroke-width': '3' }));
  root.appendChild(el('rect', { x: '1360', y: '230', width: '420', height: '420', rx: '10', fill: '#FFFFFF', stroke: '#B6D9F7', 'stroke-width': '3' }));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      root.appendChild(el('rect', { x: 185 + c * 92, y: 270 + r * 96, width: '64', height: '62', rx: '6', fill: '#D9EEFF' }));
      root.appendChild(el('rect', { x: 1405 + c * 92, y: 270 + r * 96, width: '64', height: '62', rx: '6', fill: '#D9EEFF' }));
    }
  }

  // Perspective courtyard road converging toward school gate at (960, 520)
  root.appendChild(el('polygon', { points: '760,540 1160,540 1760,1080 160,1080', fill: '#F7FAFF' }));
  root.appendChild(el('line', { x1: '960', y1: '540', x2: '960', y2: '1080', stroke: '#B8DCF8', 'stroke-width': '4', 'stroke-dasharray': '22 18' }));

  // School gate pillars at (740, 540) and (1180, 540)
  root.appendChild(el('rect', { x: '680', y: '410', width: '64', height: '145', rx: '6', fill: '#FFFFFF', stroke: '#2F88FF', 'stroke-width': '3' }));
  root.appendChild(el('rect', { x: '1176', y: '410', width: '64', height: '145', rx: '6', fill: '#FFFFFF', stroke: '#2F88FF', 'stroke-width': '3' }));
  root.appendChild(el('rect', { x: '650', y: '370', width: '620', height: '48', rx: '12', fill: '#2F88FF' }));
  root.appendChild(el('text', { x: '960', y: '402', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-size': '22', 'font-weight': '800', 'letter-spacing': '4' }, ['KIVOTOS ACADEMY // 校门']));

  // Proactive Expansion #1: Hidden sky-blue origami star on gate top
  const hiddenStar = buildOrigamiStar('#FFD166', '#2F88FF');
  setAttrs(hiddenStar, { transform: 'translate(1208, 392) scale(0.8)' });
  root.appendChild(hiddenStar);

  // Duty student at gate holding stop paddle + students raising phones!
  const dutyStudent = el('g', { transform: 'translate(815, 635)' }, [
    el('rect', { x: '-18', y: '-55', width: '36', height: '55', rx: '8', fill: '#2A4E85' }),
    el('circle', { cx: '0', cy: '-72', r: '18', fill: '#FFE7D6', stroke: '#2A4E85', 'stroke-width': '2.5' }),
    el('rect', { x: '20', y: '-95', width: '34', height: '34', rx: '17', fill: '#FF6B6B', stroke: '#FFFFFF', 'stroke-width': '3' }),
    el('text', { x: '37', y: '-72', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-size': '15', 'font-weight': '900' }, ['停']),
  ]);
  root.appendChild(dutyStudent);

  // Crowd of students popping out of gate raising phones
  const phoneCrowd = el('g', { opacity: '0' });
  for (let i = 0; i < 6; i++) {
    const sx = 630 + i * 130 + (i >= 3 ? 60 : -60);
    const sy = 620 + (i % 2) * 28;
    const st = el('g', { transform: `translate(${sx}, ${sy})` }, [
      el('rect', { x: '-14', y: '-44', width: '28', height: '44', rx: '6', fill: i % 2 === 0 ? '#5AA9FF' : '#FF8DA1' }),
      el('circle', { cx: '0', cy: '-58', r: '14', fill: '#FFE7D6' }),
      // Smartphone raised + camera flash glow!
      el('rect', { x: '12', y: '-78', width: '14', height: '22', rx: '3', fill: '#1E293B', stroke: '#FFFFFF', 'stroke-width': '2' }),
      el('circle', { cx: '19', cy: '-72', r: '10', fill: '#FFFFFF', opacity: '0.65' }),
    ]);
    phoneCrowd.appendChild(st);
  }
  root.appendChild(phoneCrowd);

  // Pelican approaching straight forward toward camera!
  const pelican = createStyledPelican(3);
  const pelWrap = el('g', { transform: 'translate(960, 560) scale(0.45)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Visitor pass envelope card
  const passMail = el('g', { transform: 'translate(960, 480) scale(0)', opacity: '0' }, [
    el('rect', { x: '-144', y: '-82', width: '300', height: '180', rx: '16', fill: '#1E3A5F', opacity: '0.2' }),
    el('rect', { x: '-150', y: '-90', width: '300', height: '180', rx: '16', fill: '#FFFFFF', stroke: '#2F88FF', 'stroke-width': '4' }),
    el('path', { d: 'M -150,-90 L 0,10 L 150,-90', fill: 'none', stroke: '#8CC9FF', 'stroke-width': '3' }),
  ]);
  const visitorStamp = el('g', { transform: 'translate(78, 22)', opacity: '0' }, [buildPostmark(3, 1.25)]);
  passMail.appendChild(visitorStamp);
  root.appendChild(passMail);

  // Rounded Semi-transparent Toast Notification at top-right: 「鹈鹕骑车来送信了」
  const toast = el('g', { transform: 'translate(1360, 72)', opacity: '0' }, [
    el('rect', { x: '4', y: '6', width: '490', height: '94', rx: '24', fill: '#1E3A5F', opacity: '0.18' }),
    el('rect', { x: '0', y: '0', width: '490', height: '94', rx: '24', fill: '#FFFFFF', fillOpacity: '0.9', stroke: '#7CC0FF', 'stroke-width': '2.5' }),
    el('circle', { cx: '48', cy: '47', r: '24', fill: '#2F88FF' }),
    el('text', { x: '48', y: '55', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-size': '22', 'font-weight': '900' }, ['!']),
    el('text', { x: '90', y: '41', fill: '#1C6CD6', 'font-family': FONT_MONO, 'font-size': '15', 'font-weight': '700' }, ['MOMOTALK // 新消息']),
    el('text', { x: '90', y: '72', fill: '#1E3A5F', 'font-family': FONT_SANS, 'font-size': '25', 'font-weight': '900' }, ['鹈鹕骑车来送信了']),
  ]);
  root.appendChild(toast);

  // Title Card: Frosted rounded campus UI badge top-left
  root.appendChild(
    el('g', { transform: 'translate(64, 62)' }, [
      el('rect', { x: '0', y: '0', width: '460', height: '86', rx: '22', fill: '#FFFFFF', fillOpacity: '0.88', stroke: '#7CC0FF', 'stroke-width': '2.5' }),
      el('rect', { x: '16', y: '16', width: '54', height: '54', rx: '14', fill: '#2F88FF' }),
      el('text', { x: '43', y: '52', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '24' }, ['04']),
      el('text', { x: '88', y: '44', fill: '#1E3A5F', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '30' }, ['清爽蓝白校园风']),
      el('text', { x: '88', y: '70', fill: '#2F88FF', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '15', 'letter-spacing': '1.2' }, ['BRIGHT CAMPUS']),
    ])
  );

  function update(localT, beat) {
    // Monorail gliding peacefully overhead
    setAttrs(monorail, { transform: `translate(${(-400 + localT * 420).toFixed(1)}, 244)` });

    // Pelican approaches along Z depth toward camera!
    let depth;
    if (localT < 2.0) {
      depth = easeOutCubic(localT / 2.0) * 0.42;
    } else if (localT < 3.9) {
      depth = 0.42;
    } else {
      depth = 0.42 + easeInOutCubic((localT - 3.9) / 2.1) * 0.58;
    }
    const py = lerp(575, 920, depth);
    const sc = lerp(0.55, 2.35, depth);
    const pedal = (localT < 2.0 ? localT : localT < 3.9 ? 2.0 : localT - 1.9) * Math.PI * 2;
    setAttrs(pelWrap, { transform: `translate(960, ${py.toFixed(1)}) scale(${sc.toFixed(3)})` });
    pelican.update({ pedalAngle: pedal, t: localT, pinwheelAngle: pedal * 2 });

    // Duty student steps aside when cleared
    const passCleared = easeOutCubic(clamp((localT - 3.2) / 0.45, 0, 1));
    setAttrs(dutyStudent, { transform: `translate(${(815 - passCleared * 110).toFixed(1)}, 635)` });

    // Visitor stamp card in Bar 2
    if (localT >= 2.05 && localT < 4.1) {
      const p = easeOutCubic(clamp((localT - 2.05) / 0.3, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 3.75) / 0.35, 0, 1)));
      setAttrs(passMail, { opacity: p.toFixed(2), transform: `translate(1560, 430) scale(${Math.max(0.01, p * 0.92).toFixed(2)})` });
      setAttrs(visitorStamp, { opacity: localT >= 2.85 ? '1' : '0' });
    } else {
      setAttrs(passMail, { opacity: '0' });
    }

    // Students raise phones + toast notification pops in Bar 2/3!
    const snapP = easeOutCubic(clamp((localT - 3.6) / 0.45, 0, 1));
    setAttrs(phoneCrowd, { opacity: snapP.toFixed(2), transform: `translate(0, ${(Math.sin(beat * Math.PI * 2) * -4 * snapP).toFixed(1)})` });
    setAttrs(toast, {
      opacity: snapP.toFixed(2),
      transform: `translate(${(1420 - snapP * 60).toFixed(1)}, 72)`,
    });
  }

  return { root, update };
}

/**
 * 4.5 Galgame 美术风 (Galgame Art)
 * Visual novel interface: drifting sakura campus slope, pelican half-body portrait (立绘),
 * heroine portrait appearing opposite, typewriter dialogue, cursor auto-selecting 「不是，借过」,
 * heroine puffing cheeks!
 */
export function createWorld05() {
  const root = el('g');

  // Panning romantic sakura-blossom slope background
  const bg = el('g');
  bg.appendChild(el('rect', { width: '2400', height: '1080', fill: '#FFEAF2' }));
  bg.appendChild(el('polygon', { points: '0,620 2400,480 2400,1080 0,1080', fill: '#F7D2E0' }));
  bg.appendChild(el('polygon', { points: '0,680 2400,560 2400,1080 0,1080', fill: '#D9C2CE' }));
  // Soft cherry blossom tree canopies
  for (let i = 0; i < 6; i++) {
    bg.appendChild(el('circle', { cx: 220 + i * 400, cy: 230 + (i % 2) * 40, r: '185', fill: i % 2 === 0 ? '#FFB5CE' : '#FFCBE0', opacity: '0.78' }));
  }
  root.appendChild(bg);

  // Drifting sakura petals
  const rng = createRng(505);
  const petals = [];
  const petalLayer = el('g');
  for (let i = 0; i < 24; i++) {
    const p = el('ellipse', {
      cx: '0', cy: '0', rx: '9', ry: '5',
      fill: i % 2 === 0 ? '#FF90B8' : '#FFD4E5',
    });
    petalLayer.appendChild(p);
    petals.push({ node: p, x0: rng() * 1920, y0: rng() * 900, spd: 80 + rng() * 90, rot: rng() * 360 });
  }
  root.appendChild(petalLayer);

  // Proactive Expansion #1: Hidden pastel sakura origami star on tree branch
  const hiddenStar = buildOrigamiStar('#FF7BA9', '#6E4B63');
  setAttrs(hiddenStar, { transform: 'translate(1680, 260) scale(0.85)' });
  root.appendChild(hiddenStar);

  // Left Character Portrait: Pelican (立绘) scaled generously!
  const pelican = createStyledPelican(4);
  const pelWrap = el('g', { transform: 'translate(470, 820) scale(3.15)' }, [pelican.root]);
  root.appendChild(pelWrap);

  // Right Character Portrait: Heroine (女主角立绘) with swappable normal vs puffed-cheeks expression!
  const heroine = el('g', { transform: 'translate(1520, 820)', opacity: '0' });
  heroine.appendChild(el('path', { d: 'M -120,0 C -115,-220 -70,-280 0,-280 C 70,-280 115,-220 120,0 Z', fill: '#3A4670', stroke: '#232B47', 'stroke-width': '4' }));
  heroine.appendChild(el('polygon', { points: '-62,-260 0,-180 62,-260', fill: '#FFFFFF' }));
  heroine.appendChild(el('polygon', { points: '-26,-195 26,-195 0,-150', fill: '#FF5C93' }));
  // Hair & Face
  heroine.appendChild(el('ellipse', { cx: '0', cy: '-385', rx: '96', ry: '108', fill: '#4A3248' }));
  heroine.appendChild(el('ellipse', { cx: '0', cy: '-372', rx: '74', ry: '84', fill: '#FFE7DE', stroke: '#6E4B63', 'stroke-width': '3' }));
  // Hair bangs
  heroine.appendChild(el('path', { d: 'M -82,-390 Q -40,-455 0,-425 Q 40,-455 82,-390 Q 45,-415 0,-395 Q -45,-415 -82,-390 Z', fill: '#5B3D58' }));
  // Normal polite face
  const faceNormal = el('g', {}, [
    el('ellipse', { cx: '-28', cy: '-368', rx: '10', ry: '14', fill: '#3E2B4A' }),
    el('ellipse', { cx: '28', cy: '-368', rx: '10', ry: '14', fill: '#3E2B4A' }),
    el('circle', { cx: '-25', cy: '-374', r: '4', fill: '#FFFFFF' }),
    el('circle', { cx: '31', cy: '-374', r: '4', fill: '#FFFFFF' }),
    el('path', { d: 'M -10,-330 Q 0,-322 10,-330', fill: 'none', stroke: '#C9687E', 'stroke-width': '3.5', 'stroke-linecap': 'round' }),
  ]);
  // Puffed cheeks expression ("鼓起脸颊")!
  const facePout = el('g', { opacity: '0' }, [
    el('path', { d: 'M -40,-372 L -16,-364', stroke: '#3E2B4A', 'stroke-width': '5', 'stroke-linecap': 'round' }),
    el('path', { d: 'M 40,-372 L 16,-364', stroke: '#3E2B4A', 'stroke-width': '5', 'stroke-linecap': 'round' }),
    el('circle', { cx: '-46', cy: '-336', r: '18', fill: '#FF9AB8', opacity: '0.75' }),
    el('circle', { cx: '46', cy: '-336', r: '18', fill: '#FF9AB8', opacity: '0.75' }),
    el('ellipse', { cx: '0', cy: '-326', rx: '6', ry: '4', fill: '#C9687E' }),
    el('path', { d: 'M 72,-445 L 84,-465 M 86,-430 L 104,-440', stroke: '#FF5C93', 'stroke-width': '4', 'stroke-linecap': 'round' }),
  ]);
  heroine.append(faceNormal, facePout);
  root.appendChild(heroine);

  // Two VN choice buttons appearing center screen
  const choices = el('g', { transform: 'translate(960, 420)', opacity: '0' }, [
    el('rect', { x: '-230', y: '-70', width: '460', height: '60', rx: '30', fill: '#FFFFFF', fillOpacity: '0.94', stroke: '#FF7BA9', 'stroke-width': '3.5' }),
    el('text', { x: '0', y: '-31', 'text-anchor': 'middle', fill: '#6E4B63', 'font-family': FONT_SANS, 'font-size': '26', 'font-weight': '700' }, ['是的']),
    el('rect', { id: 'w05-opt2-bg', x: '-230', y: '14', width: '460', height: '60', rx: '30', fill: '#FFFFFF', fillOpacity: '0.94', stroke: '#FF7BA9', 'stroke-width': '3.5' }),
    el('text', { x: '0', y: '53', 'text-anchor': 'middle', fill: '#6E4B63', 'font-family': FONT_SANS, 'font-size': '26', 'font-weight': '700' }, ['不是，借过']),
  ]);
  const opt2Bg = choices.children[2];
  const opt2Text = choices.children[3];

  // Auto-moving pointer cursor
  const vnCursor = el('polygon', { points: '0,0 0,32 10,24 18,38 24,35 16,21 27,19', fill: '#FFFFFF', stroke: '#3A2E4D', 'stroke-width': '2.5', opacity: '0' });
  root.append(choices, vnCursor);

  // Semi-transparent VN Dialogue Box & Nameplate at bottom
  const dlgBox = el('g', { transform: 'translate(180, 745)' }, [
    el('rect', { x: '0', y: '-48', width: '220', height: '50', rx: '12', fill: '#FF7BA9' }),
    el('text', { x: '110', y: '-14', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-size': '26', 'font-weight': '900' }, ['学姐']),
    el('rect', { x: '0', y: '0', width: '1560', height: '240', rx: '22', fill: '#FFFFFF', fillOpacity: '0.88', stroke: '#FF9EC1', 'stroke-width': '4' }),
  ]);
  const dlgStr = '……那个，这封信是给我的吗？';
  const dlgText = el('text', {
    x: '64', y: '92', fill: '#4A3248',
    'font-family': FONT_SERIF, 'font-size': '38', 'font-weight': '700', 'letter-spacing': '2',
  });
  // Sakura heart seal postmark tucked onto dialogue corner / letter preview!
  const sakuraSeal = el('g', { transform: 'translate(1430, 120)', opacity: '0' }, [
    el('rect', { x: '-80', y: '-52', width: '160', height: '104', rx: '8', fill: '#FFF7FA', stroke: '#FF7BA9', 'stroke-width': '3' }),
    buildPostmark(4, 1.05),
  ]);
  dlgBox.append(dlgText, sakuraSeal);
  root.appendChild(dlgBox);

  // Title Card: Delicate VN Chapter Title
  root.appendChild(
    el('g', { transform: 'translate(64, 54)' }, [
      el('rect', { x: '0', y: '0', width: '440', height: '82', rx: '41', fill: '#FFFFFF', fillOpacity: '0.85', stroke: '#FF7BA9', 'stroke-width': '2.5' }),
      el('text', { x: '34', y: '50', fill: '#FF5C93', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '24' }, ['05']),
      el('text', { x: '82', y: '41', fill: '#4A3248', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '27' }, ['Galgame 美术风']),
      el('text', { x: '82', y: '67', fill: '#D95989', 'font-family': FONT_MONO, 'font-size': '15', 'letter-spacing': '1.2' }, ['GALGAME ART']),
    ])
  );

  function update(localT) {
    // Slow panning background
    setAttrs(bg, { transform: `translate(${(-localT * 55).toFixed(1)}, 0)` });

    // Drifting sakura petals
    for (const p of petals) {
      const px = (p.x0 - localT * p.spd) % 1980;
      const py = (p.y0 + localT * p.spd * 0.65) % 920;
      setAttrs(p.node, {
        transform: `translate(${(px < -40 ? px + 1980 : px).toFixed(1)}, ${py.toFixed(1)}) rotate(${(p.rot + localT * 90).toFixed(1)})`,
      });
    }

    // Pelican portrait gentle bobbing (riding conveyed through subtle portrait lift!)
    const activeRide = localT < 1.8 || localT >= 4.2;
    pelican.update({
      pedalAngle: activeRide ? localT * Math.PI * 2 : 1.8 * Math.PI * 2,
      pinwheelAngle: localT * 7,
    });

    // Bar 2: Heroine slides in, text types out, choices appear, cursor picks 「不是，借过」!
    const hEnter = easeOutCubic(clamp((localT - 1.2) / 0.6, 0, 1));
    setAttrs(heroine, {
      opacity: hEnter.toFixed(2),
      transform: `translate(${(1620 - hEnter * 120).toFixed(1)}, 820)`,
    });

    const typeCount = Math.floor(clamp((localT - 1.6) / 1.1, 0, 1) * dlgStr.length);
    dlgText.textContent = localT >= 4.0 ? '「……唔！路过而已还那么神气！」' : dlgStr.slice(0, typeCount);

    const showChoice = localT >= 2.6 && localT < 4.1;
    setAttrs(choices, { opacity: showChoice ? '1' : '0' });

    if (showChoice) {
      const curMove = easeInOutCubic(clamp((localT - 2.8) / 0.65, 0, 1));
      const cx = lerp(1240, 1080, curMove);
      const cy = lerp(310, 466, curMove);
      setAttrs(vnCursor, { opacity: '1', transform: `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})` });
      const selected = localT >= 3.55;
      setAttrs(opt2Bg, { fill: selected ? '#FF7BA9' : '#FFFFFF' });
      setAttrs(opt2Text, { fill: selected ? '#FFFFFF' : '#6E4B63' });
    } else {
      setAttrs(vnCursor, { opacity: '0' });
    }

    const pout = localT >= 3.85;
    setAttrs(faceNormal, { opacity: pout ? '0' : '1' });
    setAttrs(facePout, { opacity: pout ? '1' : '0' });
    setAttrs(sakuraSeal, { opacity: localT >= 4.1 ? '1' : '0' });
  }

  return { root, update };
}

/**
 * 4.6 萌系 Q 版 (Chibi)
 * Isometric tilted top-down candy town map! 2-head-tall chibi pelican wiggling on tiny bike!
 * Dango resident bites the cookie-looking envelope, chased in a loop around the pastry shop!
 */
export function createWorld06() {
  const root = el('g');

  // Candy pastel map backdrop
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: '#FFF4E6' }));

  // Isometric panning map layer
  const mapLayer = el('g');
  // Winding cobblestone candy street
  mapLayer.appendChild(
    el('path', {
      d: 'M -200,720 Q 320,560 720,660 T 1420,560 T 2200,680',
      fill: 'none', stroke: '#FFD4B8', 'stroke-width': '160', 'stroke-linecap': 'round',
    })
  );
  mapLayer.appendChild(
    el('path', {
      d: 'M -200,720 Q 320,560 720,660 T 1420,560 T 2200,680',
      fill: 'none', stroke: '#FFF9F2', 'stroke-width': '12', 'stroke-dasharray': '22 24',
    })
  );

  // Marshmallow clouds & rounded pastel houses
  const houses = [
    [280, 290, '#FFB5C2', '#FFF0F3'],
    [1520, 260, '#9BE0D6', '#F0FFFC'],
    [1760, 790, '#FFD670', '#FFF9E6'],
  ];
  for (const [hx, hy, roof, wall] of houses) {
    mapLayer.appendChild(el('ellipse', { cx: hx, cy: hy + 80, rx: '125', ry: '34', fill: '#E8D5C4', opacity: '0.5' }));
    mapLayer.appendChild(el('rect', { x: hx - 95, y: hy - 20, width: '190', height: '110', rx: '34', fill: wall, stroke: '#5C3228', 'stroke-width': '5' }));
    mapLayer.appendChild(el('path', { d: `M ${hx - 115},${hy - 5} Q ${hx},${hy - 125} ${hx + 115},${hy - 5} Z`, fill: roof, stroke: '#5C3228', 'stroke-width': '5' }));
    mapLayer.appendChild(el('rect', { x: hx - 22, y: hy + 28, width: '44', height: '62', rx: '22', fill: '#8C5343' }));
  }

  // Hero Centerpiece: Striped Candy Pastry Shop ("甜点店") at (960, 480)
  const pastryShop = el('g', { transform: 'translate(960, 460)' }, [
    el('ellipse', { cx: '0', cy: '115', rx: '190', ry: '55', fill: '#E6CCB8', opacity: '0.55' }),
    el('rect', { x: '-145', y: '-55', width: '290', height: '165', rx: '38', fill: '#FFFDF8', stroke: '#5C3228', 'stroke-width': '6' }),
    // Striped candy awning
    el('path', { d: 'M -165,-35 L 165,-35 L 150,15 L -150,15 Z', fill: '#FF7096', stroke: '#5C3228', 'stroke-width': '5' }),
    el('path', { d: 'M -110,-35 H -55 V 15 H -110 Z M 0,-35 H 55 V 15 H 0 Z', fill: '#FFF5F8' }),
    // Giant frosting cupcake sign on roof!
    el('circle', { cx: '0', cy: '-95', r: '46', fill: '#FFD166', stroke: '#5C3228', 'stroke-width': '5' }),
    el('circle', { cx: '0', cy: '-145', r: '14', fill: '#FF477E', stroke: '#5C3228', 'stroke-width': '4' }),
    el('text', { x: '0', y: '-88', 'text-anchor': 'middle', fill: '#5C3228', 'font-family': FONT_SANS, 'font-size': '22', 'font-weight': '900' }, ['甜点']),
  ]);
  mapLayer.appendChild(pastryShop);

  // Proactive Expansion #1: Hidden candy origami star perched on pastry shop roof!
  const hiddenStar = buildOrigamiStar('#FFD166', '#5C3228');
  setAttrs(hiddenStar, { transform: 'translate(1078, 386) scale(0.85)' });
  mapLayer.appendChild(hiddenStar);

  // Dango townsfolk strolling + Dango culprit who bites the cookie-letter!
  const dangoCulprit = el('g', { transform: 'translate(760, 620)' }, [
    el('ellipse', { cx: '0', cy: '24', rx: '28', ry: '10', fill: '#D9C0AC', opacity: '0.6' }),
    el('ellipse', { cx: '0', cy: '0', rx: '30', ry: '26', fill: '#FFDFEB', stroke: '#5C3228', 'stroke-width': '4' }),
    el('circle', { cx: '-10', cy: '-4', r: '3.5', fill: '#5C3228' }),
    el('circle', { cx: '10', cy: '-4', r: '3.5', fill: '#5C3228' }),
    el('ellipse', { cx: '0', cy: '4', rx: '5', ry: '4', fill: '#FF7096' }),
  ]);
  const chompBubble = el('g', { transform: 'translate(0, -52)', opacity: '0' }, [
    el('rect', { x: '-42', y: '-24', width: '84', height: '38', rx: '19', fill: '#FFFFFF', stroke: '#5C3228', 'stroke-width': '3' }),
    el('text', { x: '0', y: '3', 'text-anchor': 'middle', fill: '#FF477E', 'font-family': FONT_SANS, 'font-size': '20', 'font-weight': '900' }, ['啊呜!']),
  ]);
  dangoCulprit.appendChild(chompBubble);
  mapLayer.appendChild(dangoCulprit);

  // Bitten cookie-shaped envelope with round bite cutout + candy sticker postmark!
  const bittenEnvelope = el('g', { transform: 'translate(960, 260) scale(0)', opacity: '0' }, [
    // Envelope path with a neat round tooth-bite notch out of the top-right corner!
    el('path', {
      d: 'M -135,-85 H 90 A 34,34 0 0 0 135,-40 V 85 H -135 Z',
      fill: '#FFE5B4', stroke: '#5C3228', 'stroke-width': '5', 'stroke-linejoin': 'round',
    }),
    el('path', { d: 'M -135,-85 L 0,12 L 105,-62', fill: 'none', stroke: '#5C3228', 'stroke-width': '4' }),
  ]);
  const candyStamp = el('g', { transform: 'translate(-60, 35) rotate(-10)', opacity: '0' }, [buildPostmark(5, 1.15)]);
  bittenEnvelope.appendChild(candyStamp);

  // 2-Head-Tall Chibi Pelican riding & chasing around the pastry shop!
  const pelican = createStyledPelican(5);
  const pelWrap = el('g', { transform: 'translate(220, 680) scale(1.75)' }, [pelican.root]);
  mapLayer.appendChild(pelWrap);

  root.append(mapLayer, bittenEnvelope);

  // Title Card: Candy Ribbon Banner
  root.appendChild(
    el('g', { transform: 'translate(64, 54)' }, [
      el('rect', { x: '0', y: '0', width: '400', height: '86', rx: '43', fill: '#FF7096', stroke: '#5C3228', 'stroke-width': '5' }),
      el('text', { x: '44', y: '53', fill: '#FFFDF8', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '26' }, ['06']),
      el('text', { x: '96', y: '44', fill: '#FFFDF8', 'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '31' }, ['萌系 Q 版']),
      el('text', { x: '96', y: '70', fill: '#FFE270', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '16', 'letter-spacing': '2' }, ['CHIBI']),
    ])
  );

  function update(localT) {
    // Gentle isometric map pan
    const panX = -localT * 45;
    setAttrs(mapLayer, { transform: `translate(${panX.toFixed(1)}, 0)` });

    let px, py, dx, dy, showSweat = false, showChomp = false;
    if (localT < 2.1) {
      const p = localT / 2.1;
      px = lerp(260, 690, p);
      py = 690 + Math.sin(p * Math.PI * 2) * 28;
      dx = 770;
      dy = 640;
    } else if (localT < 4.3) {
      // Bar 2: Dango chomps the cookie-letter & both loop around the pastry shop!
      const p = (localT - 2.1) / 2.2;
      const angD = Math.PI * 0.75 + p * Math.PI * 2;
      const angP = angD - 0.55;
      dx = 960 + Math.cos(angD) * 255;
      dy = 520 + Math.sin(angD) * 145;
      px = 960 + Math.cos(angP) * 265;
      py = 520 + Math.sin(angP) * 155;
      showSweat = true;
      showChomp = localT < 3.0;
    } else {
      const p = (localT - 4.3) / 1.7;
      px = lerp(960, 1780, p);
      py = 630 + Math.sin(p * Math.PI) * 30;
      dx = 1120;
      dy = 610;
    }

    setAttrs(dangoCulprit, { transform: `translate(${dx.toFixed(1)}, ${dy.toFixed(1)})` });
    setAttrs(chompBubble, { opacity: showChomp ? '1' : '0' });
    setAttrs(pelWrap, { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)}) scale(1.75)` });
    pelican.update({
      pedalAngle: localT * Math.PI * 2.4,
      wheelAngle: localT * 9,
      showSweat,
      pinwheelAngle: localT * 10,
    });

    // Bitten envelope showcase in Bar 2–3
    if (localT >= 2.6 && localT < 4.9) {
      const p = easeOutCubic(clamp((localT - 2.6) / 0.35, 0, 1)) * (1 - easeInOutCubic(clamp((localT - 4.45) / 0.45, 0, 1)));
      setAttrs(bittenEnvelope, {
        opacity: p.toFixed(2),
        transform: `translate(960, 230) scale(${Math.max(0.01, p * 0.95).toFixed(2)})`,
      });
      setAttrs(candyStamp, { opacity: localT >= 3.85 ? '1' : '0' });
    } else {
      setAttrs(bittenEnvelope, { opacity: '0' });
    }
  }

  return { root, update };
}
