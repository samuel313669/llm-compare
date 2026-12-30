import { el, setAttrs, FONT_MONO, FONT_SANS, buildPinwheel } from './defs.js';

/**
 * Helper to build wheel spokes that rotate around (cx, cy).
 */
function createSpokedWheel(cx, cy, r, spokeCount, stroke, strokeWidth, fill = 'none', rimExtras = []) {
  const g = el('g', { transform: `translate(${cx}, ${cy})` });
  g.appendChild(el('circle', { r, fill, stroke, 'stroke-width': strokeWidth }));
  const rotor = el('g');
  for (let i = 0; i < spokeCount; i++) {
    const a = (i * Math.PI * 2) / spokeCount;
    rotor.appendChild(
      el('line', {
        x1: '0',
        y1: '0',
        x2: (Math.cos(a) * (r - 2)).toFixed(1),
        y2: (Math.sin(a) * (r - 2)).toFixed(1),
        stroke,
        'stroke-width': Math.max(1, strokeWidth * 0.45),
        opacity: '0.85',
      })
    );
  }
  for (const extra of rimExtras) {
    rotor.appendChild(extra);
  }
  rotor.appendChild(el('circle', { r: Math.max(2.5, strokeWidth * 0.9), fill: stroke }));
  g.appendChild(rotor);
  return { group: g, rotor };
}

/**
 * Standard pedal crank + alternating legs helper for side-view bikes.
 */
function updatePedalCrank(pedalRotor, legL, legR, hipX, hipY, crankX, crankY, crankR, pedalAngle) {
  if (pedalRotor) {
    setAttrs(pedalRotor, { transform: `translate(${crankX}, ${crankY}) rotate(${(pedalAngle * 180) / Math.PI})` });
  }
  const px1 = crankX + Math.cos(pedalAngle) * crankR;
  const py1 = crankY + Math.sin(pedalAngle) * crankR;
  const px2 = crankX + Math.cos(pedalAngle + Math.PI) * crankR;
  const py2 = crankY + Math.sin(pedalAngle + Math.PI) * crankR;
  const kx1 = (hipX + px1) * 0.5 + 8;
  const ky1 = (hipY + py1) * 0.5 - 6;
  const kx2 = (hipX + px2) * 0.5 + 8;
  const ky2 = (hipY + py2) * 0.5 - 6;
  if (legL) setAttrs(legL, { d: `M ${hipX},${hipY} Q ${kx1.toFixed(1)},${ky1.toFixed(1)} ${px1.toFixed(1)},${py1.toFixed(1)}` });
  if (legR) setAttrs(legR, { d: `M ${hipX},${hipY} Q ${kx2.toFixed(1)},${ky2.toFixed(1)} ${px2.toFixed(1)},${py2.toFixed(1)}` });
}

/**
 * Naive sketch pelican for Intro & Outro:
 * Two clean circles for wheels, straight frame lines, oval body, slightly crooked beak!
 * Supports progressive stroke-reveal `drawProgress` in [0, 1].
 */
export function createNaivePelican() {
  const root = el('g');

  // Group of lines that can reveal progressively in Intro
  const strokeParts = [];
  const addStroke = (node, len = 260) => {
    node.dataset.len = String(len);
    strokeParts.push(node);
    return node;
  };

  // Wheels (two clean circles at (-48, 0) and (48, 0), r = 28)
  const wRear = el('g', { transform: 'translate(-48, 0)' });
  const wRearCircle = addStroke(el('circle', { r: '28', fill: 'none', stroke: '#22242A', 'stroke-width': '3.2' }), 176);
  const wRearRotor = el('g');
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    wRearRotor.appendChild(
      addStroke(
        el('line', {
          x1: '0', y1: '0',
          x2: (Math.cos(a) * 26).toFixed(1),
          y2: (Math.sin(a) * 26).toFixed(1),
          stroke: '#22242A', 'stroke-width': '1.3', opacity: '0.55',
        }),
        28
      )
    );
  }
  wRear.appendChild(wRearCircle);
  wRear.appendChild(wRearRotor);

  const wFront = el('g', { transform: 'translate(48, 0)' });
  const wFrontCircle = addStroke(el('circle', { r: '28', fill: 'none', stroke: '#22242A', 'stroke-width': '3.2' }), 176);
  const wFrontRotor = el('g');
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    wFrontRotor.appendChild(
      addStroke(
        el('line', {
          x1: '0', y1: '0',
          x2: (Math.cos(a) * 26).toFixed(1),
          y2: (Math.sin(a) * 26).toFixed(1),
          stroke: '#22242A', 'stroke-width': '1.3', opacity: '0.55',
        }),
        28
      )
    );
  }
  wFront.appendChild(wFrontCircle);
  wFront.appendChild(wFrontRotor);

  // Straight-line frame
  const frame = addStroke(
    el('path', {
      d: 'M -48,0 L -14,-34 L 26,-34 L 48,0 M -14,-34 L -4,0 L 26,-34 M -14,-34 L -17,-44 M -24,-44 H -10 M 26,-34 L 22,-54 L 34,-56',
      fill: 'none', stroke: '#22242A', 'stroke-width': '3.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }),
    310
  );

  // Front basket (simple wire trapezoid)
  const basket = addStroke(
    el('path', {
      d: 'M 30,-48 H 58 L 54,-28 H 33 Z',
      fill: '#FAF6EE', fillOpacity: '0.7', stroke: '#22242A', 'stroke-width': '2.4', 'stroke-linejoin': 'round',
    }),
    120
  );

  // Tiny naive bell on handlebar
  const bellGroup = el('g', { transform: 'translate(28, -58)' });
  bellGroup.appendChild(el('path', { d: 'M -6,0 A 6,5 0 0 1 6,0 Z', fill: '#E2A03F', stroke: '#22242A', 'stroke-width': '1.8' }));
  const bellWave = el('path', { d: 'M 8,-7 Q 13,-4 10,1', fill: 'none', stroke: '#E2A03F', 'stroke-width': '2', opacity: '0' });
  bellGroup.appendChild(bellWave);

  // Pinwheel Easter egg on basket stem
  const pw = buildPinwheel(['#D9534F', '#F0AD4E', '#5CB85C', '#428BCA']);
  setAttrs(pw.root, { transform: 'translate(32, -62) scale(0.75)' });

  // Pedal & legs
  const legR = addStroke(el('path', { d: 'M -12,-46 Q -2,-24 -4,-8', fill: 'none', stroke: '#D97B29', 'stroke-width': '3.2', 'stroke-linecap': 'round' }), 65);
  const legL = addStroke(el('path', { d: 'M -12,-46 Q -2,-24 -4,8', fill: 'none', stroke: '#E6933A', 'stroke-width': '3.2', 'stroke-linecap': 'round' }), 65);
  const pedalRotor = el('g', { transform: 'translate(-4, 0)' }, [
    el('line', { x1: '-9', y1: '0', x2: '9', y2: '0', stroke: '#22242A', 'stroke-width': '2.4' }),
    el('circle', { cx: '-9', cy: '0', r: '2.5', fill: '#22242A' }),
    el('circle', { cx: '9', cy: '0', r: '2.5', fill: '#22242A' }),
  ]);

  // Oval body + naive curved neck + slightly crooked beak ("喙画得有点歪")
  const bodyGroup = el('g');
  const ovalBody = addStroke(
    el('ellipse', {
      cx: '-14', cy: '-66', rx: '27', ry: '17',
      transform: 'rotate(-16 -14 -66)',
      fill: '#FFFDF8', stroke: '#22242A', 'stroke-width': '3',
    }),
    145
  );
  const wingLine = addStroke(
    el('path', { d: 'M -28,-66 Q -12,-58 0,-68', fill: 'none', stroke: '#22242A', 'stroke-width': '2.2', 'stroke-linecap': 'round' }),
    45
  );
  const neckAndHead = addStroke(
    el('path', {
      d: 'M 4,-74 C 12,-92 8,-105 16,-110 C 23,-114 31,-108 28,-100 C 24,-91 18,-80 12,-66',
      fill: '#FFFDF8', stroke: '#22242A', 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }),
    130
  );
  const eye = el('circle', { cx: '21', cy: '-105', r: '2.4', fill: '#22242A' });
  // Intentionally slightly wonky/crooked beak!
  const beak = addStroke(
    el('path', {
      d: 'M 28,-106 L 64,-97 C 60,-84 40,-81 26,-96 Z',
      fill: '#F7B752', stroke: '#22242A', 'stroke-width': '2.8', 'stroke-linejoin': 'round',
    }),
    110
  );
  const beakSmile = addStroke(
    el('path', { d: 'M 28,-102 Q 46,-95 62,-97', fill: 'none', stroke: '#22242A', 'stroke-width': '1.8' }),
    40
  );
  const wingArm = addStroke(
    el('path', { d: 'M -2,-66 Q 12,-60 24,-55', fill: 'none', stroke: '#22242A', 'stroke-width': '2.8', 'stroke-linecap': 'round' }),
    40
  );

  bodyGroup.append(ovalBody, wingLine, neckAndHead, eye, beak, beakSmile, wingArm);

  // Basket letter slot
  const letterInBasket = el('g', { transform: 'translate(44, -44) rotate(8)', opacity: '1' }, [
    el('rect', { x: '-14', y: '-10', width: '28', height: '20', rx: '2', fill: '#FFF9EC', stroke: '#22242A', 'stroke-width': '2' }),
    el('path', { d: 'M -14,-10 L 0,1 L 14,-10', fill: 'none', stroke: '#22242A', 'stroke-width': '1.6' }),
    el('rect', { x: '6', y: '-7', width: '5', height: '6', fill: '#D9534F' }),
  ]);

  root.append(wRear, wFront, legR, frame, pw.root, basket, letterInBasket, pedalRotor, legL, bellGroup, bodyGroup);

  function update({
    pedalAngle = 0,
    wheelAngle = 0,
    drawProgress = 1,
    showLetter = true,
    showPinwheel = true,
    bellActive = 0,
    pinwheelAngle = 0,
    bobY = 0,
  } = {}) {
    const degW = (wheelAngle * 180) / Math.PI;
    setAttrs(wRearRotor, { transform: `rotate(${degW.toFixed(2)})` });
    setAttrs(wFrontRotor, { transform: `rotate(${degW.toFixed(2)})` });
    updatePedalCrank(pedalRotor, legL, legR, -12, -46, -4, 0, 9, pedalAngle);
    setAttrs(bodyGroup, { transform: `translate(0, ${bobY.toFixed(2)})` });
    setAttrs(letterInBasket, { opacity: showLetter ? '1' : '0' });
    setAttrs(pw.root, { opacity: showPinwheel ? '1' : '0' });
    setAttrs(pw.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });

    if (bellActive > 0) {
      setAttrs(bellGroup, { transform: `translate(28, -58) rotate(${(Math.sin(bellActive * 35) * 9).toFixed(1)})` });
      setAttrs(bellWave, { opacity: String(Math.min(1, bellActive).toFixed(2)) });
    } else {
      setAttrs(bellGroup, { transform: 'translate(28, -58)' });
      setAttrs(bellWave, { opacity: '0' });
    }

    if (drawProgress < 1) {
      const n = strokeParts.length;
      strokeParts.forEach((node, idx) => {
        const len = Number(node.dataset.len || 120);
        const start = (idx / n) * 0.72;
        const span = 0.28;
        const p = Math.max(0, Math.min(1, (drawProgress - start) / span));
        setAttrs(node, {
          'stroke-dasharray': String(len),
          'stroke-dashoffset': (len * (1 - p)).toFixed(1),
          opacity: p > 0.01 ? '1' : '0',
        });
      });
      setAttrs(eye, { opacity: drawProgress > 0.85 ? '1' : '0' });
      setAttrs(pedalRotor, { opacity: drawProgress > 0.6 ? '1' : '0' });
      setAttrs(bellGroup, { opacity: drawProgress > 0.8 ? '1' : '0' });
    } else {
      for (const node of strokeParts) {
        node.removeAttribute('stroke-dasharray');
        node.removeAttribute('stroke-dashoffset');
        node.setAttribute('opacity', '1');
      }
      setAttrs(eye, { opacity: '1' });
      setAttrs(pedalRotor, { opacity: '1' });
      setAttrs(bellGroup, { opacity: '1' });
    }
  }

  return { root, update, pinwheelRotor: pw.rotor };
}

/**
 * Creates a genuinely structurally-unique pelican + bicycle for each of the 22 worlds (0..21).
 */
export function createStyledPelican(worldIndex, opts = {}) {
  const root = el('g');
  let pinwheel = null;

  switch (worldIndex) {
    // 0: 4.1 红黑拼贴风 — Razor-sharp black cutout silhouette + stark crimson planes + stepped stop-motion
    case 0: {
      const wR = createSpokedWheel(-52, 0, 29, 5, '#111111', 5, '#FFFDF8', [
        el('polygon', { points: '-8,-8 10,-4 4,10 -10,6', fill: '#D92323' }),
      ]);
      const wF = createSpokedWheel(52, 0, 29, 5, '#111111', 5, '#FFFDF8', [
        el('polygon', { points: '-8,-8 10,-4 4,10 -10,6', fill: '#D92323' }),
      ]);
      const frame = el('polygon', {
        points: '-52,0 -18,-38 30,-38 52,0 24,-34 -6,0 -20,-34',
        fill: 'none', stroke: '#111111', 'stroke-width': '6', 'stroke-linejoin': 'miter',
      });
      const redAccent = el('polygon', { points: '-14,-38 28,-38 14,-14 -4,-14', fill: '#D92323' });
      const legL = el('path', { d: '', fill: 'none', stroke: '#D92323', 'stroke-width': '6' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#111111', 'stroke-width': '6' });
      const pedalRotor = el('g', {}, [el('rect', { x: '-11', y: '-3', width: '22', height: '6', fill: '#111111' })]);
      const body = el('g', {}, [
        // Angular collage cutout body
        el('polygon', { points: '-42,-58 -8,-84 22,-76 16,-48 -32,-46', fill: '#111111' }),
        el('polygon', { points: '-30,-62 12,-76 2,-52', fill: '#D92323' }), // crimson highlight shard
        el('polygon', { points: '8,-74 16,-116 32,-112 22,-70', fill: '#111111' }), // angular neck
        el('polygon', { points: '24,-114 78,-100 66,-86 24,-96', fill: '#D92323', stroke: '#111111', 'stroke-width': '3' }), // sharp beak
        el('polygon', { points: '20,-108 26,-108 24,-102', fill: '#FFFDF8' }), // sharp eye cutout
        el('polygon', { points: '34,-50 62,-54 58,-30 34,-30', fill: '#FFFDF8', stroke: '#111111', 'stroke-width': '3' }), // collage basket
      ]);
      pinwheel = buildPinwheel(['#D92323', '#111111', '#FFFDF8', '#D92323']);
      setAttrs(pinwheel.root, { transform: 'translate(32, -62) scale(0.75)' });
      root.append(wR.group, wF.group, redAccent, legR, frame, pedalRotor, legL, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, t = 0, pinwheelAngle = 0 }) {
          // Stepped stop-motion pose quantization (6 fps look)
          const stepT = Math.floor(t * 6) / 6;
          const stepBob = Math.sin(stepT * 12) * 3;
          setAttrs(body, { transform: `translate(0, ${stepBob.toFixed(1)}) rotate(${(Math.sin(stepT * 8) * 2).toFixed(1)})` });
          setAttrs(wR.rotor, { transform: `rotate(${((wheelAngle * 180) / Math.PI).toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${((wheelAngle * 180) / Math.PI).toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -52, -4, 0, 10, pedalAngle);
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 1: 4.2 星际列车风 — Dark void silhouette + luminous 1.5px gold contours + orbital ring wheels
    case 1: {
      const makeOrbWheel = (cx) => {
        const g = el('g', { transform: `translate(${cx}, 0)` });
        g.appendChild(el('circle', { r: '30', fill: '#080D24', fillOpacity: '0.65', stroke: '#F5C451', 'stroke-width': '2' }));
        g.appendChild(el('circle', { r: '23', fill: 'none', stroke: '#7EE8FA', 'stroke-width': '1', 'stroke-dasharray': '6 4' }));
        const rot = el('g');
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          rot.appendChild(el('circle', { cx: (Math.cos(a) * 26).toFixed(1), cy: (Math.sin(a) * 26).toFixed(1), r: '2.5', fill: '#FFF2B2' }));
          rot.appendChild(el('line', { x1: '0', y1: '0', x2: (Math.cos(a) * 22).toFixed(1), y2: (Math.sin(a) * 22).toFixed(1), stroke: '#F5C451', 'stroke-width': '1' }));
        }
        g.appendChild(rot);
        return { g, rot };
      };
      const wR = makeOrbWheel(-50);
      const wF = makeOrbWheel(50);
      const frame = el('path', {
        d: 'M -50,0 L -14,-36 L 28,-36 L 50,0 M -14,-36 L -2,0 L 28,-36 L 24,-56 L 38,-58',
        fill: 'none', stroke: '#F5C451', 'stroke-width': '2.2',
      });
      const legL = el('path', { d: '', fill: 'none', stroke: '#F5C451', 'stroke-width': '2' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#7EE8FA', 'stroke-width': '2' });
      const pedalRotor = el('g', {}, [el('line', { x1: '-9', y1: '0', x2: '9', y2: '0', stroke: '#F5C451', 'stroke-width': '2' })]);
      const body = el('g', {}, [
        el('path', {
          d: 'M -40,-58 C -20,-84 12,-84 20,-54 C 12,-42 -26,-44 -40,-58 Z',
          fill: '#0A102B', stroke: '#F5C451', 'stroke-width': '2',
        }),
        el('path', {
          d: 'M 10,-68 C 16,-92 14,-112 24,-114 C 34,-116 36,-102 28,-94 L 74,-92 C 62,-78 38,-78 24,-92',
          fill: '#0A102B', stroke: '#F5C451', 'stroke-width': '2', 'stroke-linejoin': 'round',
        }),
        el('circle', { cx: '26', cy: '-106', r: '2.5', fill: '#FFF2B2' }),
        el('path', { d: 'M -28,-64 L 6,-62', stroke: '#7EE8FA', 'stroke-width': '1.2', 'stroke-dasharray': '3 2' }),
      ]);
      pinwheel = buildPinwheel(['#F5C451', '#7EE8FA', '#FFF2B2', '#6B7BFF']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -64) scale(0.7)' });
      root.append(wR.g, wF.g, legR, frame, pedalRotor, legL, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rot, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rot, { transform: `rotate(${deg.toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -48, -2, 0, 9, pedalAngle);
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 2: 4.3 奇幻冒险金饰风 — Bright cel-shaded + adventurer cloak + handlebar lantern + deployable glider!
    case 2: {
      const wR = createSpokedWheel(-46, 0, 27, 6, '#4D2C16', 3.2, 'none');
      const wF = createSpokedWheel(46, 0, 27, 6, '#4D2C16', 3.2, 'none');
      const frame = el('path', {
        d: 'M -46,0 L -14,-32 L 24,-32 L 46,0 M -14,-32 L -4,0 L 24,-32 L 22,-54 L 34,-54',
        fill: 'none', stroke: '#D4942A', 'stroke-width': '4', 'stroke-linecap': 'round',
      });
      const lantern = el('g', { transform: 'translate(38, -46)' }, [
        el('line', { x1: '0', y1: '-6', x2: '0', y2: '2', stroke: '#4D2C16', 'stroke-width': '2' }),
        el('rect', { x: '-5', y: '2', width: '10', height: '13', rx: '2', fill: '#FFE270', stroke: '#8E5908', 'stroke-width': '2' }),
      ]);
      const cloak = el('path', {
        d: 'M 4,-74 L -48,-62 L -38,-44 L 8,-58 Z',
        fill: '#C93838', stroke: '#5C1818', 'stroke-width': '2.4', 'stroke-linejoin': 'round',
      });
      const glider = el('g', { opacity: '0' }, [
        el('path', { d: 'M -30,-105 L 40,-122 L 56,-98 L -18,-86 Z', fill: '#FFF2CC', stroke: '#9E6814', 'stroke-width': '3' }),
        el('path', { d: 'M 6,-110 L 6,-42 M -16,-96 L 26,-36', stroke: '#7A4E12', 'stroke-width': '2' }),
      ]);
      const legL = el('path', { d: '', fill: 'none', stroke: '#E88B2B', 'stroke-width': '4', 'stroke-linecap': 'round' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#C26C19', 'stroke-width': '4', 'stroke-linecap': 'round' });
      const pedalRotor = el('g', {}, [el('line', { x1: '-8', y1: '0', x2: '8', y2: '0', stroke: '#4D2C16', 'stroke-width': '2.5' })]);
      const body = el('g', {}, [
        el('ellipse', { cx: '-12', cy: '-62', rx: '25', ry: '16', fill: '#FFFFFF', stroke: '#2F3640', 'stroke-width': '2.6' }),
        el('path', { d: 'M 6,-68 C 12,-90 12,-104 20,-108 C 28,-112 34,-104 28,-94 C 22,-84 18,-72 14,-60 Z', fill: '#FFFFFF', stroke: '#2F3640', 'stroke-width': '2.6' }),
        el('path', { d: 'M 28,-102 L 66,-94 C 58,-82 38,-80 26,-92 Z', fill: '#FFB340', stroke: '#2F3640', 'stroke-width': '2.5' }),
        el('circle', { cx: '22', cy: '-102', r: '2.5', fill: '#1C222B' }),
        el('path', { d: 'M -22,-65 Q -4,-54 12,-66', fill: '#E4EDF5', stroke: '#2F3640', 'stroke-width': '2' }),
      ]);
      pinwheel = buildPinwheel(['#FFE270', '#C93838', '#4ECDC4', '#FFFFFF']);
      setAttrs(pinwheel.root, { transform: 'translate(28, -60) scale(0.7)' });
      root.append(glider, wR.group, wF.group, legR, cloak, frame, lantern, pedalRotor, legL, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, gliderOpen = 0, t = 0, pinwheelAngle = 0 }) {
          setAttrs(wR.rotor, { transform: `rotate(${((wheelAngle * 180) / Math.PI).toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${((wheelAngle * 180) / Math.PI).toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -46, -4, 0, 8, pedalAngle);
          const wave = Math.sin(t * 14) * 5;
          setAttrs(cloak, { d: `M 4,-74 L -50,${(-64 + wave).toFixed(1)} L -40,${(-44 + wave * 0.7).toFixed(1)} L 8,-58 Z` });
          setAttrs(lantern, { transform: `translate(38, -46) rotate(${(Math.sin(t * 9) * 12).toFixed(1)})` });
          setAttrs(glider, { opacity: String(gliderOpen) });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 3: 4.4 清爽蓝白校园风 — Front-3/4 camera-facing approach + glowing pale-blue halo!
    case 3: {
      const halo = el('ellipse', {
        cx: '0', cy: '-128', rx: '24', ry: '6.5',
        fill: 'none', stroke: '#8ED4FF', 'stroke-width': '5.5',
      });
      const frontWheel = el('ellipse', { cx: '0', cy: '0', rx: '10', ry: '34', fill: 'none', stroke: '#1E3A5F', 'stroke-width': '5' });
      const rearShadowWheel = el('ellipse', { cx: '-8', cy: '-16', rx: '7', ry: '22', fill: 'none', stroke: '#6082A8', 'stroke-width': '3', opacity: '0.6' });
      const forkAndBars = el('path', {
        d: 'M -8,0 L 0,-46 L 8,0 M -26,-52 L 0,-46 L 26,-52',
        fill: 'none', stroke: '#2F88FF', 'stroke-width': '4.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      });
      const basket = el('rect', { x: '-16', y: '-46', width: '32', height: '20', rx: '6', fill: '#FFFFFF', stroke: '#2F88FF', 'stroke-width': '2.5' });
      const legL = el('path', { d: '', fill: 'none', stroke: '#FF9F43', 'stroke-width': '4.5', 'stroke-linecap': 'round' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#FF9F43', 'stroke-width': '4.5', 'stroke-linecap': 'round' });
      const body = el('g', {}, [
        el('ellipse', { cx: '0', cy: '-66', rx: '24', ry: '22', fill: '#FFFFFF', stroke: '#1E3A5F', 'stroke-width': '2.8' }),
        el('path', { d: 'M -20,-68 C -28,-62 -28,-50 -16,-50', fill: '#EBF6FF', stroke: '#1E3A5F', 'stroke-width': '2.4' }),
        el('path', { d: 'M 20,-68 C 28,-62 28,-50 16,-50', fill: '#EBF6FF', stroke: '#1E3A5F', 'stroke-width': '2.4' }),
        // Neck & front-facing tilted head
        el('ellipse', { cx: '0', cy: '-100', rx: '14', ry: '15', fill: '#FFFFFF', stroke: '#1E3A5F', 'stroke-width': '2.8' }),
        el('circle', { cx: '-6', cy: '-103', r: '2.5', fill: '#1E3A5F' }),
        el('circle', { cx: '6', cy: '-103', r: '2.5', fill: '#1E3A5F' }),
        // Front foreshortened beak pointing forward-down!
        el('path', { d: 'M -7,-98 L 7,-98 L 10,-72 C 4,-66 -4,-66 -10,-72 Z', fill: '#FFB347', stroke: '#1E3A5F', 'stroke-width': '2.5', 'stroke-linejoin': 'round' }),
        // Sky-blue school ribbon tie
        el('polygon', { points: '-6,-84 6,-84 9,-72 0,-75 -9,-72', fill: '#2F88FF' }),
      ]);
      pinwheel = buildPinwheel(['#2F88FF', '#FFFFFF', '#7FD1FF', '#FF9F43']);
      setAttrs(pinwheel.root, { transform: 'translate(22, -62) scale(0.7)' });
      root.append(rearShadowWheel, frontWheel, legL, legR, forkAndBars, basket, pinwheel.root, body, halo);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, t = 0, pinwheelAngle = 0 }) {
          const pY1 = -12 + Math.sin(pedalAngle) * 7;
          const pY2 = -12 + Math.sin(pedalAngle + Math.PI) * 7;
          setAttrs(legL, { d: `M -10,-48 Q -15,-30 -10,${pY1.toFixed(1)}` });
          setAttrs(legR, { d: `M 10,-48 Q 15,-30 10,${pY2.toFixed(1)}` });
          const haloY = -128 + Math.sin(t * 4) * 3;
          setAttrs(halo, { cy: haloY.toFixed(1) });
          setAttrs(body, { transform: `translate(0, ${(Math.sin(pedalAngle * 2) * 2).toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 4: 4.5 Galgame 美术风 — Half-body VN portrait ("立绘") with glossy feather highlights!
    case 4: {
      const card = el('g');
      // Subtle handlebars peeking at lower rim
      card.appendChild(el('path', { d: 'M -46,6 H 46 M 0,6 V 24', stroke: '#D67C9B', 'stroke-width': '5', 'stroke-linecap': 'round' }));
      card.appendChild(el('rect', { x: '-22', y: '-6', width: '44', height: '24', rx: '4', fill: '#FFF7FA', stroke: '#D67C9B', 'stroke-width': '2' }));
      const sprite = el('g');
      // Torso & sailor collar coat
      sprite.appendChild(el('path', {
        d: 'M -44,10 C -40,-44 -26,-56 0,-56 C 26,-56 40,-44 44,10 Z',
        fill: '#FFFFFF', stroke: '#6E4B63', 'stroke-width': '2.6',
      }));
      sprite.appendChild(el('path', {
        d: 'M -34,-34 L 0,-18 L 34,-34 L 24,-54 H -24 Z',
        fill: '#3F4E7A', stroke: '#2A3352', 'stroke-width': '2',
      }));
      sprite.appendChild(el('path', { d: 'M -12,-34 L 0,-20 L 12,-34 L 0,-30 Z', fill: '#FF7BA9' })); // sakura ribbon
      // Glossy neck & head with VN hair-feather tufts
      sprite.appendChild(el('path', {
        d: 'M -18,-50 C -22,-84 -20,-116 0,-120 C 20,-124 26,-102 22,-78 C 18,-60 16,-50 18,-48 Z',
        fill: '#FFFDFE', stroke: '#6E4B63', 'stroke-width': '2.6',
      }));
      // Anime glossy feather highlights
      sprite.appendChild(el('path', { d: 'M -10,-112 Q 2,-120 12,-108', fill: 'none', stroke: '#FFD4E6', 'stroke-width': '4', 'stroke-linecap': 'round' }));
      sprite.appendChild(el('path', { d: 'M -22,-106 L -34,-98 L -20,-94', fill: '#FFFDFE', stroke: '#6E4B63', 'stroke-width': '2' }));
      // Large expressive VN eyes with highlights
      sprite.appendChild(el('ellipse', { cx: '6', cy: '-96', rx: '5.5', ry: '7', fill: '#3A2E4D' }));
      sprite.appendChild(el('circle', { cx: '8', cy: '-99', r: '2.2', fill: '#FFFFFF' }));
      sprite.appendChild(el('circle', { cx: '4', cy: '-93', r: '1.2', fill: '#FFB5D4' }));
      sprite.appendChild(el('ellipse', { cx: '-4', cy: '-86', rx: '6', ry: '3', fill: '#FFA8C8', opacity: '0.55' })); // blush
      // Cute sleek VN beak
      sprite.appendChild(el('path', {
        d: 'M 18,-100 L 58,-90 C 52,-76 28,-74 16,-88 Z',
        fill: '#FFBE6B', stroke: '#6E4B63', 'stroke-width': '2.4', 'stroke-linejoin': 'round',
      }));
      pinwheel = buildPinwheel(['#FF7BA9', '#FFE0EC', '#8FD3FF', '#FFF9C4']);
      setAttrs(pinwheel.root, { transform: 'translate(-34, -8) scale(0.75)' });
      root.append(sprite, card, pinwheel.root);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, pinwheelAngle = 0 }) {
          // Riding expressed purely via gentle portrait breathing/bobbing!
          const bob = Math.sin(pedalAngle * 2) * 3.5;
          setAttrs(sprite, { transform: `translate(0, ${bob.toFixed(2)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 5: 4.6 萌系 Q 版 — 2-head-tall chibi! Giant head, tiny bike, legs too short so it wiggles side-to-side!
    case 5: {
      const wR = createSpokedWheel(-28, 4, 17, 4, '#6B4236', 3.5, '#FFF5EB');
      const wF = createSpokedWheel(28, 4, 17, 4, '#6B4236', 3.5, '#FFF5EB');
      const frame = el('path', {
        d: 'M -28,4 L -10,-16 L 16,-16 L 28,4 M -10,-16 L 0,4 L 16,-16 L 14,-30 L 24,-30',
        fill: 'none', stroke: '#FF7096', 'stroke-width': '4.5', 'stroke-linecap': 'round',
      });
      const stubbyLegs = el('g', {}, [
        // Dangling stubby legs that can't reach the pedals!
        el('path', { d: 'M -10,-22 L -14,-10', stroke: '#FF9E44', 'stroke-width': '4.5', 'stroke-linecap': 'round' }),
        el('path', { d: 'M -2,-22 L 2,-10', stroke: '#FF9E44', 'stroke-width': '4.5', 'stroke-linecap': 'round' }),
      ]);
      const body = el('g', {}, [
        el('ellipse', { cx: '-6', cy: '-34', rx: '19', ry: '15', fill: '#FFFFFF', stroke: '#5C3228', 'stroke-width': '3' }),
        // GIANT 2-head-tall Chibi Head!
        el('circle', { cx: '2', cy: '-68', r: '31', fill: '#FFFFFF', stroke: '#5C3228', 'stroke-width': '3.2' }),
        el('circle', { cx: '-4', cy: '-72', r: '5', fill: '#40221C' }),
        el('circle', { cx: '-2', cy: '-74', r: '1.8', fill: '#FFFFFF' }),
        el('circle', { cx: '16', cy: '-72', r: '5', fill: '#40221C' }),
        el('circle', { cx: '18', cy: '-74', r: '1.8', fill: '#FFFFFF' }),
        el('ellipse', { cx: '-11', cy: '-62', rx: '5.5', ry: '3.2', fill: '#FFA8BD' }),
        el('ellipse', { cx: '21', cy: '-62', rx: '5.5', ry: '3.2', fill: '#FFA8BD' }),
        // Plump candy beak
        el('path', { d: 'M 10,-68 L 44,-60 C 40,-44 16,-44 8,-58 Z', fill: '#FFC247', stroke: '#5C3228', 'stroke-width': '3', 'stroke-linejoin': 'round' }),
      ]);
      const sweatdrop = el('path', {
        d: 'M -24,-96 C -29,-84 -19,-84 -24,-96 Z',
        fill: '#74D3FF', stroke: '#2F79B0', 'stroke-width': '1.6', opacity: '0',
      });
      pinwheel = buildPinwheel(['#FF7096', '#FFD166', '#83E8BA', '#74D3FF']);
      setAttrs(pinwheel.root, { transform: 'translate(22, -38) scale(0.65)' });
      root.append(wR.group, wF.group, frame, stubbyLegs, pinwheel.root, body, sweatdrop);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, showSweat = false, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          // Left-right wiggling on the saddle ("在车座上左右扭着骑")
          const wiggle = Math.sin(pedalAngle) * 11;
          setAttrs(body, { transform: `rotate(${wiggle.toFixed(1)} -6 -24)` });
          setAttrs(stubbyLegs, { transform: `rotate(${(-wiggle * 0.7).toFixed(1)} -6 -22)` });
          setAttrs(sweatdrop, { opacity: showSweat ? '1' : '0' });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 6: 4.7 偶像音游风 — Front-facing idol stage uniform + headset mic riding along rhythm highway!
    case 6: {
      const wheel = el('ellipse', { cx: '0', cy: '2', rx: '9', ry: '32', fill: '#1B0D36', stroke: '#00F6FF', 'stroke-width': '4.5' });
      const forks = el('path', { d: 'M -24,-46 L 0,-40 L 24,-46 M -6,0 L 0,-40 L 6,0', fill: 'none', stroke: '#FF3E9D', 'stroke-width': '4.5', 'stroke-linecap': 'round' });
      const legL = el('path', { d: '', fill: 'none', stroke: '#FFD700', 'stroke-width': '5', 'stroke-linecap': 'round' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#FFD700', 'stroke-width': '5', 'stroke-linecap': 'round' });
      const body = el('g', {}, [
        // Stage jacket + bow tie
        el('path', { d: 'M -24,-44 L -18,-80 H 18 L 24,-44 Z', fill: '#FF2D95', stroke: '#FFE600', 'stroke-width': '2.5' }),
        el('polygon', { points: '-8,-78 8,-78 0,-66', fill: '#00F6FF' }),
        el('circle', { cx: '0', cy: '-98', r: '15', fill: '#FFFFFF', stroke: '#19082E', 'stroke-width': '2.5' }),
        // Idol star hairclip + headset mic
        el('polygon', { points: '-14,-114 -10,-108 -4,-108 -9,-104 -7,-98 -14,-102 -20,-98 -18,-104 -23,-108 -17,-108', fill: '#FFE600' }),
        el('path', { d: 'M 15,-100 C 20,-94 16,-84 6,-84', fill: 'none', stroke: '#00F6FF', 'stroke-width': '2.5' }),
        el('circle', { cx: '-5', cy: '-100', r: '2.5', fill: '#19082E' }),
        el('circle', { cx: '5', cy: '-100', r: '2.5', fill: '#19082E' }),
        el('path', { d: 'M -7,-94 L 7,-94 L 9,-72 C 4,-66 -4,-66 -9,-72 Z', fill: '#FFB800', stroke: '#19082E', 'stroke-width': '2.2' }),
      ]);
      pinwheel = buildPinwheel(['#FF2D95', '#00F6FF', '#FFE600', '#FFFFFF']);
      setAttrs(pinwheel.root, { transform: 'translate(24, -56) scale(0.7)' });
      root.append(wheel, legL, legR, forks, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, pinwheelAngle = 0 }) {
          const y1 = -6 + Math.sin(pedalAngle) * 10;
          const y2 = -6 + Math.sin(pedalAngle + Math.PI) * 10;
          setAttrs(legL, { d: `M -10,-46 Q -18,-26 -11,${y1.toFixed(1)}` });
          setAttrs(legR, { d: `M 10,-46 Q 18,-26 11,${y2.toFixed(1)}` });
          const pump = Math.abs(Math.sin(pedalAngle)) * -6;
          setAttrs(body, { transform: `translate(0, ${pump.toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 7: 4.8 1930 年代黑白橡皮管卡通 — Pie-cut eyes, white gloves, rubber hose limbs, beat squash & stretch!
    case 7: {
      const squashGroup = el('g');
      const wR = createSpokedWheel(-48, 0, 28, 4, '#111111', 6, '#F2F2F2');
      const wF = createSpokedWheel(48, 0, 28, 4, '#111111', 6, '#F2F2F2');
      const frame = el('path', {
        d: 'M -48,0 Q -26,-34 -12,-34 Q 8,-36 28,-34 Q 42,-20 48,0 M -12,-34 Q -6,-16 -4,0 Q 10,-16 28,-34 L 22,-54 Q 28,-58 36,-54',
        fill: 'none', stroke: '#111111', 'stroke-width': '5', 'stroke-linecap': 'round',
      });
      const legL = el('path', { d: '', fill: 'none', stroke: '#111111', 'stroke-width': '5.5', 'stroke-linecap': 'round' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#111111', 'stroke-width': '5.5', 'stroke-linecap': 'round' });
      const pedalRotor = el('g', {}, [el('circle', { cx: '-8', cy: '0', r: '4', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '2' })]);
      const body = el('g', {}, [
        el('ellipse', { cx: '-12', cy: '-62', rx: '26', ry: '19', fill: '#111111' }),
        el('ellipse', { cx: '-8', cy: '-64', rx: '16', ry: '12', fill: '#FFFFFF' }),
        // Bendy noodle neck + rounded head
        el('path', { d: 'M 4,-72 Q 16,-94 18,-108', fill: 'none', stroke: '#111111', 'stroke-width': '13', 'stroke-linecap': 'round' }),
        el('circle', { cx: '20', cy: '-108', r: '15', fill: '#111111' }),
        el('circle', { cx: '22', cy: '-109', r: '10', fill: '#FFFFFF' }),
        // Pie-cut eye!
        el('path', { d: 'M 25,-111 L 29,-114 A 5,5 0 1 1 25,-106 Z', fill: '#111111' }),
        // Rubber hose beak
        el('path', { d: 'M 28,-108 Q 52,-104 68,-98 Q 56,-82 28,-94 Z', fill: '#D4D4D4', stroke: '#111111', 'stroke-width': '3' }),
        // White cartoon glove gripping handlebar
        el('path', { d: 'M 0,-64 Q 16,-56 26,-54', fill: 'none', stroke: '#111111', 'stroke-width': '4.5' }),
        el('ellipse', { cx: '29', cy: '-54', rx: '8', ry: '6', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '2.5' }),
      ]);
      pinwheel = buildPinwheel(['#FFFFFF', '#999999', '#111111', '#E5E5E5']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -64) scale(0.7)' });
      squashGroup.append(wR.group, wF.group, legR, frame, pedalRotor, legL, pinwheel.root, body);
      root.appendChild(squashGroup);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, beat = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -46, -4, 0, 9, pedalAngle);
          // Classic rubber-hose beat bounce squash-and-stretch (around ground y=28)!
          const bounce = Math.abs(Math.sin(beat * Math.PI));
          const sy = 0.88 + bounce * 0.20;
          const sx = 1 / Math.sqrt(sy);
          setAttrs(squashGroup, { transform: `translate(0, 28) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) translate(0, -28)` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 8: 4.9 现代数码动画 — Detailed anime cel + golden backlit rim highlights + dynamic leap!
    case 8: {
      const wR = createSpokedWheel(-50, 0, 28, 8, '#1B2538', 3, 'none');
      const wF = createSpokedWheel(50, 0, 28, 8, '#1B2538', 3, 'none');
      const frame = el('path', {
        d: 'M -50,0 L -14,-36 L 28,-36 L 50,0 M -14,-36 L -2,0 L 28,-36 L 24,-58 L 36,-60',
        fill: 'none', stroke: '#2B4C7E', 'stroke-width': '3.5', 'stroke-linecap': 'round',
      });
      // Backlit rim light on frame
      const frameRim = el('path', {
        d: 'M -14,-37 L 28,-37 L 50,-1',
        fill: 'none', stroke: '#FFE19C', 'stroke-width': '1.6', opacity: '0.9',
      });
      const legL = el('path', { d: '', fill: 'none', stroke: '#E07A22', 'stroke-width': '3.8', 'stroke-linecap': 'round' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#FFB463', 'stroke-width': '3.8', 'stroke-linecap': 'round' });
      const pedalRotor = el('g', {}, [el('line', { x1: '-8', y1: '0', x2: '8', y2: '0', stroke: '#1B2538', 'stroke-width': '2.4' })]);
      const body = el('g', {}, [
        el('ellipse', { cx: '-14', cy: '-66', rx: '28', ry: '17', fill: '#EBF4FF', stroke: '#1D2940', 'stroke-width': '2.2' }),
        // Warm golden backlit upper rim along feathers
        el('path', { d: 'M -40,-68 C -24,-84 0,-84 14,-74', fill: 'none', stroke: '#FFE8AD', 'stroke-width': '3.5', 'stroke-linecap': 'round' }),
        el('path', {
          d: 'M 6,-72 C 14,-94 12,-112 22,-116 C 32,-118 35,-106 27,-94 L 16,-62 Z',
          fill: '#F2F7FF', stroke: '#1D2940', 'stroke-width': '2.2',
        }),
        el('path', { d: 'M 28,-108 L 72,-98 C 64,-82 38,-80 26,-96 Z', fill: '#F9AE42', stroke: '#1D2940', 'stroke-width': '2.2' }),
        el('path', { d: 'M 28,-108 L 72,-98', stroke: '#FFF0BD', 'stroke-width': '2' }),
        el('circle', { cx: '24', cy: '-107', r: '2.3', fill: '#1D2940' }),
        el('path', { d: 'M -28,-66 Q -6,-56 12,-68', fill: '#CFE0F5', stroke: '#1D2940', 'stroke-width': '1.6' }),
      ]);
      pinwheel = buildPinwheel(['#FF9E44', '#FFF2CC', '#5CA8FF', '#FFFFFF']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -66) scale(0.7)' });
      root.append(wR.group, wF.group, legR, frame, frameRim, pedalRotor, legL, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, jumpBodyOffset = 0, pinwheelAngle = 0 }) {
          setAttrs(wR.rotor, { transform: `rotate(${((wheelAngle * 180) / Math.PI).toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${((wheelAngle * 180) / Math.PI).toFixed(1)})` });
          const lift = Math.max(0, jumpBodyOffset);
          if (lift > 10) {
            // Athletic mid-air tucked jump pose!
            setAttrs(pedalRotor, { opacity: '0' });
            const hy = -48 - lift;
            setAttrs(legL, { d: `M -12,${hy.toFixed(1)} Q 14,${(hy + 4).toFixed(1)} -4,${(hy + 22).toFixed(1)}` });
            setAttrs(legR, { d: `M -6,${hy.toFixed(1)} Q 18,${(hy + 8).toFixed(1)} 2,${(hy + 24).toFixed(1)}` });
          } else {
            setAttrs(pedalRotor, { opacity: '1' });
            updatePedalCrank(pedalRotor, legL, legR, -12, -48 - lift, -2, 0, 8.5, pedalAngle);
          }
          setAttrs(body, { transform: `translate(0, ${(-lift).toFixed(1)}) rotate(${(-lift * 0.14).toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 9: 4.10 复古神秘学印刷风 — Sepia halftone print + slight CMYK/ink misregistration!
    case 9: {
      const ghost = el('g', { transform: 'translate(4, -3)', opacity: '0.45' });
      const main = el('g');
      const buildPrintShape = (target, stroke, fill, dotFill) => {
        const w1 = createSpokedWheel(-46, 0, 26, 6, stroke, 3, 'none');
        const w2 = createSpokedWheel(46, 0, 26, 6, stroke, 3, 'none');
        target.append(w1.group, w2.group);
        target.appendChild(el('path', {
          d: 'M -46,0 L -14,-32 L 26,-32 L 46,0 M -14,-32 L -4,0 L 26,-32 L 22,-52 L 32,-52',
          fill: 'none', stroke, 'stroke-width': '3',
        }));
        target.appendChild(el('ellipse', { cx: '-12', cy: '-60', rx: '25', ry: '16', fill, stroke, 'stroke-width': '2.4' }));
        if (dotFill) {
          target.appendChild(el('ellipse', { cx: '-12', cy: '-60', rx: '23', ry: '14', fill: dotFill }));
        }
        target.appendChild(el('path', { d: 'M 6,-66 C 14,-88 12,-104 22,-108 C 28,-110 32,-102 26,-92 L 16,-60 Z', fill, stroke, 'stroke-width': '2.4' }));
        target.appendChild(el('path', { d: 'M 27,-103 L 66,-95 C 58,-81 36,-79 25,-93 Z', fill: dotFill || fill, stroke, 'stroke-width': '2.4' }));
        return { w1, w2 };
      };
      buildPrintShape(ghost, '#B24B2E', 'none', null);
      const { w1: wR, w2: wF } = buildPrintShape(main, '#2A1D12', '#EEDCB9', 'url(#pat-halftone-sepia)');
      main.appendChild(el('circle', { cx: '21', cy: '-103', r: '2.2', fill: '#2A1D12' }));
      pinwheel = buildPinwheel(['#8D3B24', '#D6B88C', '#2A1D12', '#F4E5C8']);
      setAttrs(pinwheel.root, { transform: 'translate(32, -62) scale(0.7)' });
      root.append(ghost, main, pinwheel.root);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 10: 4.11 工业机能风 — Modular armor + equipment tag bike + toggleable helmet/visor/reflective strips!
    case 10: {
      const wR = createSpokedWheel(-50, 0, 29, 5, '#191C20', 6, '#3B4249');
      const wF = createSpokedWheel(50, 0, 29, 5, '#191C20', 6, '#3B4249');
      const frame = el('g', {}, [
        el('path', { d: 'M -50,0 L -16,-36 L 28,-36 L 50,0 M -16,-36 L -4,0 L 28,-36 L 24,-58 L 38,-60', fill: 'none', stroke: '#F5B800', 'stroke-width': '5.5' }),
        el('rect', { x: '-16', y: '-38', width: '36', height: '10', fill: '#2B3036', stroke: '#F5B800', 'stroke-width': '1.5' }),
        el('text', { x: '2', y: '-30', 'text-anchor': 'middle', fill: '#F5B800', 'font-family': FONT_MONO, 'font-size': '7.5', 'font-weight': '700' }, ['UNIT-77']),
      ]);
      const legL = el('path', { d: '', fill: 'none', stroke: '#545D66', 'stroke-width': '5' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#3B4249', 'stroke-width': '5' });
      const pedalRotor = el('g', {}, [el('rect', { x: '-10', y: '-3', width: '20', height: '6', fill: '#F5B800' })]);
      const body = el('g', {}, [
        el('polygon', { points: '-38,-66 -20,-84 18,-80 24,-52 -28,-48', fill: '#6D767F', stroke: '#191C20', 'stroke-width': '2.8' }),
        el('polygon', { points: '-24,-74 10,-72 6,-56 -20,-58', fill: '#2B3036', stroke: '#F5B800', 'stroke-width': '1.5' }),
        el('polygon', { points: '8,-74 14,-114 30,-112 22,-68', fill: '#A8B2BC', stroke: '#191C20', 'stroke-width': '2.5' }),
        el('polygon', { points: '28,-108 72,-96 62,-82 26,-92', fill: '#F5B800', stroke: '#191C20', 'stroke-width': '2.5' }),
        el('circle', { cx: '23', cy: '-105', r: '2.5', fill: '#191C20' }),
      ]);
      // Protective gear added by robotic arms in Bar 2!
      const safetyGear = el('g', { opacity: '0' }, [
        // Yellow industrial helmet
        el('path', { d: 'M 8,-109 C 8,-128 36,-128 36,-109 Z', fill: '#F5B800', stroke: '#191C20', 'stroke-width': '2.5' }),
        // Glowing cyan visor goggles
        el('rect', { x: '16', y: '-110', width: '16', height: '8', rx: '2', fill: '#00F0FF', stroke: '#191C20', 'stroke-width': '1.8' }),
        // Hi-vis reflective stripe on vest
        el('polygon', { points: '-18,-68 8,-66 6,-60 -20,-62', fill: '#A6FF00' }),
      ]);
      pinwheel = buildPinwheel(['#F5B800', '#2B3036', '#A6FF00', '#D0D7DE']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -66) scale(0.7)' });
      root.append(wR.group, wF.group, legR, frame, pedalRotor, legL, pinwheel.root, body, safetyGear);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, gearOn = false, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -10, -50, -4, 0, 9, pedalAngle);
          setAttrs(safetyGear, { opacity: gearOn ? '1' : '0' });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 11: 4.12 蓝图工程绘图 — Pure white/cyan orthographic CAD wireframe + part callout tags!
    case 11: {
      const wR = createSpokedWheel(-50, 0, 29, 8, '#FFFFFF', 2, 'none');
      const wF = createSpokedWheel(50, 0, 29, 8, '#FFFFFF', 2, 'none');
      // Centerline crosshairs
      root.appendChild(el('path', { d: 'M -86,0 H 86 M -50,-36 V 36 M 50,-36 V 36', stroke: '#7CD3FF', 'stroke-width': '1', 'stroke-dasharray': '8 4' }));
      const frame = el('path', {
        d: 'M -50,0 L -14,-36 L 28,-36 L 50,0 M -14,-36 L -2,0 L 28,-36 L 24,-58 L 38,-60',
        fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2.4',
      });
      const legL = el('path', { d: '', fill: 'none', stroke: '#7CD3FF', 'stroke-width': '2', 'stroke-dasharray': '4 2' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2' });
      const pedalRotor = el('g', {}, [el('line', { x1: '-9', y1: '0', x2: '9', y2: '0', stroke: '#FFFFFF', 'stroke-width': '2' })]);
      const body = el('g', {}, [
        el('ellipse', { cx: '-12', cy: '-66', rx: '27', ry: '17', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2.4' }),
        el('ellipse', { cx: '-12', cy: '-66', rx: '18', ry: '10', fill: 'none', stroke: '#7CD3FF', 'stroke-width': '1.1', 'stroke-dasharray': '3 3' }),
        el('path', { d: 'M 8,-72 C 16,-94 12,-112 22,-116 C 32,-118 35,-106 27,-94 L 16,-62', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2.4' }),
        el('path', { d: 'M 28,-108 L 72,-98 C 64,-82 38,-80 26,-96 Z', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '2.2' }),
        el('circle', { cx: '23', cy: '-107', r: '3', fill: 'none', stroke: '#7CD3FF', 'stroke-width': '1.5' }),
        // CAD Part callout leaders
        el('line', { x1: '-14', y1: '-80', x2: '-36', y2: '-104', stroke: '#7CD3FF', 'stroke-width': '1.2' }),
        el('text', { x: '-62', y: '-108', fill: '#7CD3FF', 'font-family': FONT_MONO, 'font-size': '10' }, ['[P-01]']),
        el('line', { x1: '52', y1: '-94', x2: '78', y2: '-116', stroke: '#7CD3FF', 'stroke-width': '1.2' }),
        el('text', { x: '80', y: '-114', fill: '#7CD3FF', 'font-family': FONT_MONO, 'font-size': '10' }, ['[BEAK]']),
      ]);
      pinwheel = buildPinwheel(['#7CD3FF', '#FFFFFF', '#0C3B78', '#7CD3FF']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -66) scale(0.7)' });
      root.append(wR.group, wF.group, legR, frame, pedalRotor, legL, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -48, -2, 0, 9, pedalAngle);
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 12: 4.13 水墨国风 — Calligraphic sumi-e brushstrokes, feibai dry-brush wingtip, single-stroke ensō wheels!
    case 12: {
      const inkGroup = el('g');
      const mkEnso = (cx) => {
        const g = el('g', { transform: `translate(${cx}, 0)` });
        const rot = el('g');
        rot.appendChild(el('path', {
          d: 'M -24,0 A 24,24 0 1 1 23,6 C 21,17 8,24 -4,23',
          fill: 'none', stroke: '#1E1D1B', 'stroke-width': '4.2', 'stroke-linecap': 'round', opacity: '0.88',
        }));
        rot.appendChild(el('circle', { r: '3', fill: '#1E1D1B' }));
        g.appendChild(rot);
        return { g, rot };
      };
      const wR = mkEnso(-44);
      const wF = mkEnso(44);
      inkGroup.append(wR.g, wF.g);
      inkGroup.appendChild(el('path', {
        d: 'M -44,0 Q -22,-28 -10,-32 L 24,-30 L 44,0 M -10,-32 L -2,0 M 24,-30 L 20,-50 L 32,-52',
        fill: 'none', stroke: '#3A3834', 'stroke-width': '3.5', 'stroke-linecap': 'round',
      }));
      // Wash body + dry brush wingtip (飞白)
      inkGroup.appendChild(el('path', {
        d: 'M -36,-56 C -16,-78 12,-76 16,-56 C 4,-44 -24,-46 -36,-56 Z',
        fill: '#5C5852', opacity: '0.35',
      }));
      inkGroup.appendChild(el('path', {
        d: 'M -38,-56 C -16,-76 4,-74 14,-66 M -34,-62 C -24,-65 -14,-64 -6,-59 M -40,-54 L -50,-48 M -38,-50 L -48,-43',
        fill: 'none', stroke: '#1B1A18', 'stroke-width': '4.5', 'stroke-linecap': 'round',
      }));
      inkGroup.appendChild(el('path', {
        d: 'M 8,-68 C 16,-92 14,-108 24,-110 C 30,-112 32,-102 24,-92',
        fill: 'none', stroke: '#1B1A18', 'stroke-width': '6', 'stroke-linecap': 'round',
      }));
      inkGroup.appendChild(el('path', {
        d: 'M 28,-104 L 64,-96 C 54,-84 36,-82 26,-94',
        fill: '#C48A3B', fillOpacity: '0.55', stroke: '#1B1A18', 'stroke-width': '2.8', 'stroke-linecap': 'round',
      }));
      inkGroup.appendChild(el('circle', { cx: '22', cy: '-104', r: '2.2', fill: '#111111' }));
      pinwheel = buildPinwheel(['#B93429', '#3A3834', '#EFE9D8', '#8C7A5B']);
      setAttrs(pinwheel.root, { transform: 'translate(32, -58) scale(0.65)' });
      root.append(inkGroup, pinwheel.root);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rot, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rot, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 13: 4.14 浮世绘 — Woodblock blue-focused print facing LEFT ("沿海边驿道从右向左骑")!
    case 13: {
      const inner = el('g', { transform: 'scale(-1, 1)' }); // Facing LEFT along coastal road!
      const wR = createSpokedWheel(-46, 0, 26, 6, '#1B2D48', 4, 'none');
      const wF = createSpokedWheel(46, 0, 26, 6, '#1B2D48', 4, 'none');
      const frame = el('path', {
        d: 'M -46,0 L -14,-32 L 26,-32 L 46,0 M -14,-32 L -4,0 L 26,-32 L 22,-52 L 32,-54',
        fill: 'none', stroke: '#224F8F', 'stroke-width': '4.5', 'stroke-linejoin': 'round',
      });
      const legL = el('path', { d: '', fill: 'none', stroke: '#1B2D48', 'stroke-width': '4' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#2C6CB5', 'stroke-width': '4' });
      const pedalRotor = el('g', {}, [el('line', { x1: '-8', y1: '0', x2: '8', y2: '0', stroke: '#1B2D48', 'stroke-width': '2.5' })]);
      const body = el('g', {}, [
        // Prussian-blue woodblock pelican
        el('ellipse', { cx: '-12', cy: '-60', rx: '26', ry: '17', fill: '#3A79B8', stroke: '#182436', 'stroke-width': '3' }),
        el('path', { d: 'M -28,-62 C -12,-50 8,-52 14,-66', fill: '#7CB3DF', stroke: '#182436', 'stroke-width': '2.4' }),
        el('path', { d: 'M 6,-68 C 14,-90 12,-108 22,-112 C 30,-114 34,-104 26,-94 L 16,-60 Z', fill: '#E8DFC5', stroke: '#182436', 'stroke-width': '2.8' }),
        el('path', { d: 'M 28,-105 L 68,-96 C 60,-82 36,-82 26,-94 Z', fill: '#D99341', stroke: '#182436', 'stroke-width': '2.8' }),
        el('circle', { cx: '22', cy: '-104', r: '2.4', fill: '#182436' }),
      ]);
      pinwheel = buildPinwheel(['#1E4C8A', '#D14828', '#F5E4C2', '#7CB3DF']);
      setAttrs(pinwheel.root, { transform: 'translate(32, -62) scale(0.7)' });
      inner.append(wR.group, wF.group, legR, frame, pedalRotor, legL, pinwheel.root, body);
      root.appendChild(inner);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -46, -4, 0, 8, pedalAngle);
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 14: 4.15 剪纸艺术 — Crisp white paper cutout with scissor-cut notches & blank back when flipped!
    case 14: {
      const flipGroup = el('g');
      const frontSide = el('g');
      const backSide = el('g', { opacity: '0' });

      const buildPaperCutShape = (target, isBlankBack) => {
        const w1 = createSpokedWheel(-48, 0, 27, 6, '#FFFDF9', 4, 'none');
        const w2 = createSpokedWheel(48, 0, 27, 6, '#FFFDF9', 4, 'none');
        target.append(w1.group, w2.group);
        target.appendChild(el('path', {
          d: 'M -48,0 L -14,-34 L 26,-34 L 48,0 M -14,-34 L -4,0 L 26,-34 L 22,-54 L 34,-54',
          fill: 'none', stroke: '#FFFDF9', 'stroke-width': '5', 'stroke-linejoin': 'miter',
        }));
        target.appendChild(el('path', {
          d: 'M -40,-58 L -30,-74 L -16,-78 L 2,-74 L 10,-96 L 16,-114 L 28,-112 L 32,-102 L 68,-94 L 56,-82 L 30,-88 L 16,-56 L -4,-44 L -28,-46 Z',
          fill: isBlankBack ? '#EAE5DA' : '#FFFDF9',
          stroke: '#B6A894',
          'stroke-width': '2',
        }));
        if (!isBlankBack) {
          target.appendChild(el('circle', { cx: '22', cy: '-106', r: '3', fill: '#1F3A52' }));
          target.appendChild(el('path', { d: 'M -24,-62 Q -6,-56 6,-66 Q -6,-72 -24,-62 Z', fill: '#1F3A52', opacity: '0.85' }));
        }
        return { w1, w2 };
      };
      const fW = buildPaperCutShape(frontSide, false);
      const bW = buildPaperCutShape(backSide, true);
      pinwheel = buildPinwheel(['#FFFDF9', '#E05A47', '#F5C451', '#78C2AD']);
      setAttrs(pinwheel.root, { transform: 'translate(32, -62) scale(0.7)' });
      flipGroup.append(frontSide, backSide, pinwheel.root);
      root.appendChild(flipGroup);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ wheelAngle = 0, flipAngle = 0, pinwheelAngle = 0 }) {
          const sx = Math.cos(flipAngle);
          const showBack = sx < 0;
          setAttrs(frontSide, { opacity: showBack ? '0' : '1' });
          setAttrs(backSide, { opacity: showBack ? '1' : '0' });
          setAttrs(flipGroup, { transform: `scale(${(Math.abs(sx) < 0.04 ? 0.04 : sx).toFixed(3)}, 1)` });
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(fW.w1.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(fW.w2.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(bW.w1.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(bW.w2.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 15: 4.16 印象派 — Built entirely out of short layered impasto oil brushstrokes!
    case 15: {
      const dab = (cx, cy, rx, ry, rot, fill, opacity = 0.88) =>
        el('ellipse', { cx, cy, rx, ry, fill, opacity, transform: `rotate(${rot} ${cx} ${cy})` });

      const wR = el('g', { transform: 'translate(-46, 0)' });
      const wF = el('g', { transform: 'translate(46, 0)' });
      const wRRot = el('g');
      const wFRot = el('g');
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        const x = (Math.cos(a) * 25).toFixed(1);
        const y = (Math.sin(a) * 25).toFixed(1);
        const col = i % 2 === 0 ? '#3E658C' : '#F2C96D';
        wRRot.appendChild(dab(x, y, 7, 3, (a * 180) / Math.PI + 90, col, 0.85));
        wFRot.appendChild(dab(x, y, 7, 3, (a * 180) / Math.PI + 90, col, 0.85));
      }
      wR.appendChild(wRRot);
      wF.appendChild(wFRot);

      const dabs = el('g');
      const frameDabs = [
        [-30, -14, 14, 4, -45, '#5982A8'], [-14, -32, 16, 4, 0, '#729EC2'], [12, -32, 16, 4, 5, '#E2B85E'],
        [36, -16, 15, 4, 48, '#5982A8'], [-8, -16, 14, 4, 70, '#4C6F91'], [26, -46, 14, 4, -80, '#85A7C4'],
      ];
      for (const [x, y, rx, ry, r, c] of frameDabs) dabs.appendChild(dab(x, y, rx, ry, r, c));

      const bodyDabs = [
        [-28, -58, 12, 6, -18, '#A9CCE3'], [-14, -66, 15, 7, -8, '#FFF7DF'], [0, -64, 14, 7, 8, '#FFEAA7'],
        [-16, -54, 14, 6, 12, '#7FB3D5'], [-4, -56, 13, 6, -10, '#F9E79F'], [10, -76, 10, 5, -75, '#FFF7DF'],
        [14, -92, 10, 5, -80, '#EAECEE'], [20, -104, 11, 7, -15, '#FFFDF5'], [21, -104, 3, 3, 0, '#2C3E50'],
        [36, -98, 12, 5, 14, '#F5B041'], [52, -94, 12, 4.5, 16, '#F8C471'], [42, -90, 11, 4, 8, '#EB984E'],
      ];
      for (const [x, y, rx, ry, r, c] of bodyDabs) dabs.appendChild(dab(x, y, rx, ry, r, c));
      pinwheel = buildPinwheel(['#F5B041', '#A9CCE3', '#FFF7DF', '#7FB3D5']);
      setAttrs(pinwheel.root, { transform: 'translate(32, -62) scale(0.7)' });
      root.append(wR, wF, dabs, pinwheel.root);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ wheelAngle = 0, t = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wRRot, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wFRot, { transform: `rotate(${deg.toFixed(1)})` });
          const op = 0.78 + 0.22 * Math.sin(t * 7);
          setAttrs(dabs, { opacity: op.toFixed(2) });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 16: 4.17 波普艺术 — Thick black ink outlines, bold primary fills & Ben-Day halftone dots!
    case 16: {
      const pal = opts.palette || { body: '#FFFFFF', beak: '#FFDC00', accent: '#0099FF', wheel: '#FF2A55', dots: 'url(#pat-halftone-red)' };
      const wR = createSpokedWheel(-48, 0, 28, 5, '#111111', 5.5, pal.wheel);
      const wF = createSpokedWheel(48, 0, 28, 5, '#111111', 5.5, pal.wheel);
      const frame = el('path', {
        d: 'M -48,0 L -14,-34 L 26,-34 L 48,0 M -14,-34 L -4,0 L 26,-34 L 22,-56 L 34,-56',
        fill: 'none', stroke: '#111111', 'stroke-width': '6', 'stroke-linejoin': 'round',
      });
      const legL = el('path', { d: '', fill: 'none', stroke: pal.beak, 'stroke-width': '5' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#111111', 'stroke-width': '5' });
      const pedalRotor = el('g', {}, [el('rect', { x: '-9', y: '-3', width: '18', height: '6', fill: '#111111' })]);
      const body = el('g', {}, [
        el('ellipse', { cx: '-14', cy: '-64', rx: '27', ry: '18', fill: pal.body, stroke: '#111111', 'stroke-width': '5' }),
        el('ellipse', { cx: '-14', cy: '-60', rx: '22', ry: '12', fill: pal.dots }),
        el('path', { d: 'M 6,-72 C 14,-94 12,-112 22,-116 C 30,-118 35,-106 27,-94 L 16,-60 Z', fill: pal.body, stroke: '#111111', 'stroke-width': '5' }),
        el('path', { d: 'M 28,-108 L 70,-98 C 62,-82 36,-80 26,-96 Z', fill: pal.beak, stroke: '#111111', 'stroke-width': '5' }),
        el('circle', { cx: '22', cy: '-107', r: '3.2', fill: '#111111' }),
        el('ellipse', { cx: '-16', cy: '-64', rx: '14', ry: '7', fill: pal.accent, stroke: '#111111', 'stroke-width': '3' }),
      ]);
      pinwheel = buildPinwheel(['#FFDC00', '#FF2A55', '#0099FF', '#FFFFFF']);
      setAttrs(pinwheel.root, { transform: 'translate(32, -62) scale(0.7)' });
      root.append(wR.group, wF.group, legR, frame, pedalRotor, legL, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -48, -4, 0, 9, pedalAngle);
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 17: 4.18 街头涂鸦 — Neon spray-paint outlines, splatter specks & paint drips!
    case 17: {
      const spray = el('g');
      const wR = createSpokedWheel(-48, 0, 28, 5, '#42FF75', 4.5, 'none');
      const wF = createSpokedWheel(48, 0, 28, 5, '#00E5FF', 4.5, 'none');
      spray.append(wR.group, wF.group);
      spray.appendChild(el('path', {
        d: 'M -48,0 L -14,-34 L 26,-34 L 48,0 M -14,-34 L -4,0 L 26,-34 L 22,-56 L 34,-56',
        fill: 'none', stroke: '#FF38A5', 'stroke-width': '5', 'stroke-linecap': 'round',
      }));
      spray.appendChild(el('ellipse', { cx: '-14', cy: '-64', rx: '27', ry: '17', fill: '#F8FF52', stroke: '#111111', 'stroke-width': '3.5' }));
      spray.appendChild(el('path', { d: 'M 6,-72 C 14,-94 12,-112 22,-116 C 32,-118 35,-106 27,-94 L 16,-60 Z', fill: '#00E5FF', stroke: '#111111', 'stroke-width': '3.5' }));
      spray.appendChild(el('path', { d: 'M 28,-108 L 70,-98 C 62,-82 36,-80 26,-96 Z', fill: '#FF38A5', stroke: '#111111', 'stroke-width': '3.5' }));
      spray.appendChild(el('circle', { cx: '22', cy: '-107', r: '3', fill: '#111111' }));
      const drips = [
        [-32, -48, -32, -32, '#F8FF52'], [44, -90, 44, -76, '#FF38A5'], [10, -48, 10, -34, '#00E5FF'],
      ];
      for (const [x1, y1, x2, y2, col] of drips) {
        spray.appendChild(el('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': '3.5', 'stroke-linecap': 'round' }));
      }
      // Overspray splatter dots around silhouette
      for (const [sx, sy, sc] of [[-46, -68, '#F8FF52'], [4, -96, '#00E5FF'], [64, -84, '#FF38A5'], [-24, -88, '#42FF75']]) {
        spray.appendChild(el('circle', { cx: sx, cy: sy, r: '2.6', fill: sc }));
      }
      const can = el('g', { transform: 'translate(16, -64) rotate(-25)' }, [
        el('rect', { x: '-5', y: '-12', width: '10', height: '18', rx: '2', fill: '#42FF75', stroke: '#111111', 'stroke-width': '2' }),
        el('rect', { x: '-2', y: '-16', width: '4', height: '4', fill: '#FFFFFF' }),
      ]);
      pinwheel = buildPinwheel(['#42FF75', '#FF38A5', '#00E5FF', '#F8FF52']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -64) scale(0.7)' });
      root.append(spray, can, pinwheel.root);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 18: 4.19 像素艺术 — Crisp 16-bit pixel-grid sprite (<rect> blocks) with discrete 2-frame choppy pedal toggle!
    case 18: {
      const sprite = el('g', { 'shape-rendering': 'crispEdges' });
      const px = 6;
      const drawRects = (parent, rects) => {
        for (const [gx, gy, gw, gh, fill] of rects) {
          parent.appendChild(el('rect', { x: gx * px, y: gy * px, width: gw * px, height: gh * px, fill }));
        }
      };
      drawRects(sprite, [
        [-10, -4, 5, 5, '#1B1B2F'], [-9, -3, 3, 3, '#E0E0E0'],
        [5, -4, 5, 5, '#1B1B2F'], [6, -3, 3, 3, '#E0E0E0'],
        [-7, -5, 4, 1, '#FF3B3B'], [-3, -7, 8, 1, '#FF3B3B'], [4, -9, 2, 5, '#FF3B3B'], [4, -10, 3, 1, '#FFD700'],
        [-6, -12, 8, 4, '#FFFFFF'], [-5, -13, 6, 1, '#FFFFFF'], [-5, -10, 6, 2, '#B8D4E8'],
        [1, -18, 3, 6, '#FFFFFF'], [1, -19, 4, 2, '#FFFFFF'],
        [3, -18, 1, 1, '#111111'],
        [5, -18, 6, 2, '#FFA500'], [5, -16, 4, 1, '#E67300'],
      ]);
      const frameA = el('g');
      const frameB = el('g', { opacity: '0' });
      drawRects(frameA, [[-2, -8, 2, 5, '#FFA500'], [-8, -2, 1, 1, '#111'], [7, -2, 1, 1, '#111']]);
      drawRects(frameB, [[0, -8, 2, 3, '#FFA500'], [-9, -1, 1, 1, '#111'], [6, -1, 1, 1, '#111']]);
      pinwheel = buildPinwheel(['#4AE36B', '#FFD700', '#FF3B3B', '#00E5FF']);
      setAttrs(pinwheel.root, { transform: 'translate(38, -68) scale(0.65)' });
      sprite.append(frameA, frameB);
      root.append(sprite, pinwheel.root);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, pinwheelAngle = 0 }) {
          const isB = Math.sin(pedalAngle) >= 0;
          setAttrs(frameA, { opacity: isB ? '0' : '1' });
          setAttrs(frameB, { opacity: isB ? '1' : '0' });
          setAttrs(sprite, { transform: `translate(0, ${isB ? '-4' : '0'})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${(Math.floor((pinwheelAngle * 180) / Math.PI / 45) * 45).toFixed(1)})` });
        },
      };
    }

    // 19: 4.20 赛博朋克 — Glowing neon edge trace, glowing visor goggles, glowing light-wheel rims!
    case 19: {
      const makeNeonWheel = (cx) => {
        const g = el('g', { transform: `translate(${cx}, 0)` });
        g.appendChild(el('circle', { r: '31', fill: 'none', stroke: '#00F0FF', 'stroke-width': '7', opacity: '0.28' }));
        g.appendChild(el('circle', { r: '29', fill: '#090617', stroke: '#00F0FF', 'stroke-width': '3.5' }));
        g.appendChild(el('circle', { r: '21', fill: 'none', stroke: '#FF1E8A', 'stroke-width': '2' }));
        const rot = el('g');
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3;
          rot.appendChild(el('line', { x1: '0', y1: '0', x2: (Math.cos(a) * 20).toFixed(1), y2: (Math.sin(a) * 20).toFixed(1), stroke: '#00F0FF', 'stroke-width': '2.5' }));
        }
        g.appendChild(rot);
        return { g, rot };
      };
      const wR = makeNeonWheel(-50);
      const wF = makeNeonWheel(50);
      const frame = el('path', {
        d: 'M -50,0 L -16,-36 L 28,-36 L 50,0 M -16,-36 L -2,0 L 28,-36 L 24,-58 L 38,-60',
        fill: 'none', stroke: '#FF1E8A', 'stroke-width': '4', 'stroke-linecap': 'round',
      });
      const legL = el('path', { d: '', fill: 'none', stroke: '#00F0FF', 'stroke-width': '3.5' });
      const legR = el('path', { d: '', fill: 'none', stroke: '#FF1E8A', 'stroke-width': '3.5' });
      const pedalRotor = el('g', {}, [el('line', { x1: '-8', y1: '0', x2: '8', y2: '0', stroke: '#00F0FF', 'stroke-width': '2.5' })]);
      const body = el('g', {}, [
        el('path', { d: 'M -40,-58 C -20,-84 14,-82 22,-54 C 8,-44 -28,-46 -40,-58 Z', fill: '#140E2A', stroke: '#00F0FF', 'stroke-width': '2.6' }),
        el('path', { d: 'M 8,-70 C 16,-94 12,-112 22,-116 C 32,-118 35,-106 27,-94 L 16,-60 Z', fill: '#140E2A', stroke: '#00F0FF', 'stroke-width': '2.6' }),
        // Glowing visor goggles!
        el('polygon', { points: '14,-111 32,-107 30,-99 14,-103', fill: '#00F0FF' }),
        el('path', { d: 'M 28,-105 L 72,-96 C 64,-82 38,-80 26,-94 Z', fill: '#1E113A', stroke: '#FF1E8A', 'stroke-width': '2.6' }),
      ]);
      pinwheel = buildPinwheel(['#00F0FF', '#FF1E8A', '#FFE600', '#7B2CBF']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -64) scale(0.7)' });
      root.append(wR.g, wF.g, legR, frame, pedalRotor, legL, pinwheel.root, body);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ pedalAngle = 0, wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rot, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rot, { transform: `rotate(${deg.toFixed(1)})` });
          updatePedalCrank(pedalRotor, legL, legR, -12, -48, -2, 0, 8.5, pedalAngle);
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 20: 4.21 蒸汽波 — White Greco-Roman marble sculpted pelican + glowing wireframe neon cycle!
    case 20: {
      const wR = createSpokedWheel(-48, 0, 28, 8, '#05FFA1', 2.4, 'none');
      const wF = createSpokedWheel(48, 0, 28, 8, '#05FFA1', 2.4, 'none');
      const frame = el('path', {
        d: 'M -48,0 L -14,-34 L 28,-34 L 48,0 M -14,-34 L -2,0 L 28,-34 L 24,-56 L 36,-58',
        fill: 'none', stroke: '#FF71CE', 'stroke-width': '3',
      });
      const marbleBody = el('g', {}, [
        // Sculpted marble facets
        el('polygon', { points: '-38,-60 -12,-82 22,-74 16,-48 -28,-48', fill: '#EAE6EC', stroke: '#B6A8C4', 'stroke-width': '1.6' }),
        el('polygon', { points: '-28,-64 10,-74 -4,-52', fill: '#FFFFFF' }),
        el('polygon', { points: '-12,-54 16,-48 22,-74', fill: '#C9BBD4' }),
        el('polygon', { points: '8,-72 14,-114 30,-112 22,-66', fill: '#F4F1F6', stroke: '#B6A8C4', 'stroke-width': '1.6' }),
        // Blank marble statue eyes (no pupils!)
        el('ellipse', { cx: '22', cy: '-106', rx: '3.5', ry: '2.2', fill: '#DCD4E3' }),
        el('polygon', { points: '28,-108 70,-97 60,-84 26,-94', fill: '#DED6E6', stroke: '#9F91B0', 'stroke-width': '1.8' }),
      ]);
      pinwheel = buildPinwheel(['#FF71CE', '#01CDFE', '#05FFA1', '#B967FF']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -64) scale(0.7)' });
      root.append(wR.group, wF.group, frame, pinwheel.root, marbleBody);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ wheelAngle = 0, pinwheelAngle = 0 }) {
          const deg = (wheelAngle * 180) / Math.PI;
          setAttrs(wR.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(wF.rotor, { transform: `rotate(${deg.toFixed(1)})` });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }

    // 21: 4.22 故障艺术 — Shifted R / G / B chromatic split layers + pixel slice tearing!
    case 21:
    default: {
      const makeChannel = (stroke, fill, dx, dy) => {
        const g = el('g', { transform: `translate(${dx}, ${dy})`, opacity: '0.85' });
        g.appendChild(el('circle', { cx: '-48', cy: '0', r: '27', fill: 'none', stroke, 'stroke-width': '4' }));
        g.appendChild(el('circle', { cx: '48', cy: '0', r: '27', fill: 'none', stroke, 'stroke-width': '4' }));
        g.appendChild(el('path', { d: 'M -48,0 L -14,-34 L 26,-34 L 48,0 M -14,-34 L -2,0 L 26,-34 L 24,-56', fill: 'none', stroke, 'stroke-width': '3.5' }));
        g.appendChild(el('rect', { x: '-38', y: '-80', width: '56', height: '28', fill }));
        g.appendChild(el('rect', { x: '8', y: '-114', width: '20', height: '38', fill }));
        g.appendChild(el('polygon', { points: '28,-108 72,-98 60,-84 26,-92', fill }));
        return g;
      };
      const chR = makeChannel('#FF0055', '#FF0055', -7, -2);
      const chC = makeChannel('#00FFCC', '#00FFCC', 7, 2);
      const chW = makeChannel('#FFFFFF', '#FFFFFF', 0, 0);
      const sliceBar = el('rect', { x: '-56', y: '-70', width: '124', height: '10', fill: '#00FFCC', opacity: '0.7' });
      pinwheel = buildPinwheel(['#FF0055', '#00FFCC', '#FFFFFF', '#FFE600']);
      setAttrs(pinwheel.root, { transform: 'translate(34, -64) scale(0.7)' });
      root.append(chR, chC, chW, sliceBar, pinwheel.root);
      return {
        root,
        pinwheelRotor: pinwheel.rotor,
        update({ t = 0, pinwheelAngle = 0 }) {
          const jitter = Math.sin(t * 28) > 0.4 ? 10 : 3;
          setAttrs(chR, { transform: `translate(${(-jitter).toFixed(1)}, -2)` });
          setAttrs(chC, { transform: `translate(${jitter.toFixed(1)}, 2)` });
          setAttrs(sliceBar, {
            y: (-98 + ((Math.floor(t * 14) * 19) % 80)).toFixed(0),
            x: (-64 + ((Math.floor(t * 21) * 17) % 28)).toFixed(0),
          });
          setAttrs(pinwheel.rotor, { transform: `rotate(${((pinwheelAngle * 180) / Math.PI).toFixed(1)})` });
        },
      };
    }
  }
}
