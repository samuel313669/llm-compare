import { el, setAttrs, FONT_MONO, FONT_SERIF } from '../defs.js';
import { createNaivePelican } from '../pelicans.js';
import { clamp, easeInOutCubic, easeOutCubic, evalCycleKinematics } from '../../timeline.js';

/**
 * Prologue: 片头：一封信 (t = 0.0 .. 5.0s, 2.5 bars = 10 beats at 120 BPM)
 */
export function createIntroScene() {
  const root = el('g');

  // Blank textured paper canvas + faint artist margin guide
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#grad-canvas-warm)' }));
  root.appendChild(el('rect', { width: '1920', height: '1080', fill: 'url(#pat-paper-grain)' }));
  root.appendChild(
    el('rect', {
      x: '76', y: '56', width: '1768', height: '968', rx: '4',
      fill: 'none', stroke: '#D6CCBA', 'stroke-width': '2', 'stroke-dasharray': '10 8',
    })
  );

  // Subtle ground pencil line that fades in as pelican starts riding
  const groundLine = el('line', {
    x1: '140', y1: '816', x2: '1780', y2: '816',
    stroke: '#8D8272', 'stroke-width': '2.5', 'stroke-dasharray': '14 8', opacity: '0',
  });
  root.appendChild(groundLine);

  // First typed instruction prompt: 「画一只骑自行车的鹈鹕。」
  const promptText1 = '画一只骑自行车的鹈鹕。';
  const line1 = el('text', {
    x: '210', y: '205',
    fill: '#232428',
    'font-family': FONT_MONO,
    'font-size': '44',
    'font-weight': '600',
    'letter-spacing': '2',
  });
  const cursor = el('rect', { x: '210', y: '165', width: '22', height: '48', fill: '#D9534F' });

  // Second bold beat-drop line: 「把这封信送到画风的尽头。」
  const line2 = el('text', {
    x: '210', y: '292',
    fill: '#B8332A',
    'font-family': FONT_SERIF,
    'font-size': '52',
    'font-weight': '900',
    'letter-spacing': '3',
    opacity: '0',
  }, ['把这封信送到画风的尽头。']);

  // Naive sketch pelican (scaled 1.75x so wheel radius 28*1.75 = 49px -> resting on y=816 when centered at y=767)
  const pelican = createNaivePelican();
  const pelicanWrap = el('g', { transform: 'translate(840, 767) scale(1.75)' }, [pelican.root]);

  // Falling envelope with stamp & folded recipient corner (hiding recipient!)
  const fallingLetter = el('g', { transform: 'translate(920, -100)' }, [
    el('rect', { x: '-56', y: '-38', width: '112', height: '76', rx: '4', fill: '#FFFDF7', stroke: '#22242A', 'stroke-width': '3' }),
    el('path', { d: 'M -56,-38 L 0,4 L 56,-38', fill: 'none', stroke: '#22242A', 'stroke-width': '2.4' }),
    // Postage stamp top-right
    el('rect', { x: '26', y: '-30', width: '22', height: '26', fill: '#D9534F', stroke: '#22242A', 'stroke-width': '1.6' }),
    el('circle', { cx: '37', cy: '-17', r: '6', fill: '#FFF5E1' }),
    // Folded-over flap hiding the recipient line ("收件人一栏被折住，看不清写的是谁")
    el('polygon', { points: '-42,6 18,6 18,28 -42,28', fill: '#E8DEC8', stroke: '#22242A', 'stroke-width': '2' }),
    el('polygon', { points: '-42,6 18,6 4,-8 -28,-8', fill: '#F7EFE0', stroke: '#22242A', 'stroke-width': '2' }),
    el('line', { x1: '-32', y1: '18', x2: '8', y2: '18', stroke: '#8C8070', 'stroke-width': '2', 'stroke-dasharray': '4 3' }),
  ]);

  // Distant world horizon shimmer emerging at right when departing
  const horizonGate = el('g', { opacity: '0' }, [
    el('rect', { x: '1640', y: '180', width: '220', height: '690', rx: '12', fill: '#D92323', opacity: '0.16' }),
    el('path', { d: 'M 1520,816 L 1850,740', stroke: '#D92323', 'stroke-width': '4', 'stroke-dasharray': '12 8' }),
  ]);

  root.append(horizonGate, line1, cursor, line2, pelicanWrap, fallingLetter);

  // Cycling starts on Beat 8 (t = 4.0s)
  const speedKeys = [
    [0.0, 0],
    [4.0, 0],
    [4.25, 1.35],
    [5.0, 1.65],
  ];

  function update(localT, beat) {
    // 1. Typewriter prompt 1 (0.0 .. 1.5s)
    const typeP = clamp(localT / 1.45, 0, 1);
    const charCount = Math.floor(typeP * promptText1.length);
    line1.textContent = promptText1.slice(0, charCount);
    const cursorBlink = localT < 2.2 ? (Math.floor(beat * 2) % 2 === 0 ? '1' : '0.2') : '0';
    setAttrs(cursor, {
      x: String(214 + charCount * 46),
      opacity: cursorBlink,
    });

    // 2. Naive pelican line-by-line drawing (0.95 .. 2.55s)
    const drawProgress = clamp((localT - 0.95) / 1.6, 0, 1);

    // 3. Letter drifts down into front basket (2.5 .. 3.75s)
    let showBasketLetter = false;
    if (localT >= 2.4 && localT < 3.78) {
      const lp = clamp((localT - 2.4) / 1.35, 0, 1);
      const ey = -80 + easeInOutCubic(lp) * (692 + 80);
      const swayX = 918 + Math.sin(lp * Math.PI * 3) * 34 * (1 - lp);
      const tilt = Math.sin(lp * Math.PI * 2.5) * 18 * (1 - lp) + 8 * lp;
      const sc = 1 - 0.56 * lp;
      setAttrs(fallingLetter, {
        opacity: '1',
        transform: `translate(${swayX.toFixed(1)}, ${ey.toFixed(1)}) rotate(${tilt.toFixed(1)}) scale(${sc.toFixed(2)})`,
      });
    } else if (localT >= 3.78) {
      setAttrs(fallingLetter, { opacity: '0' });
      showBasketLetter = true;
    } else {
      setAttrs(fallingLetter, { opacity: '0' });
    }

    // 4. Second line hits squarely on Beat 8 (t = 4.0s)
    if (localT >= 4.0) {
      const p2 = easeOutCubic(clamp((localT - 4.0) / 0.25, 0, 1));
      setAttrs(line2, {
        opacity: p2.toFixed(2),
        transform: `translate(0, ${((1 - p2) * 16).toFixed(1)})`,
      });
      setAttrs(groundLine, { opacity: Math.min(0.85, (localT - 4.0) * 1.4).toFixed(2) });
      setAttrs(horizonGate, { opacity: Math.min(1, (localT - 4.1) * 1.3).toFixed(2) });
    } else {
      setAttrs(line2, { opacity: '0' });
      setAttrs(groundLine, { opacity: '0' });
      setAttrs(horizonGate, { opacity: '0' });
    }

    // 5. Rolling kinematics (no wheel slip! wheelRadius = 28 * 1.75 = 49px)
    const kin = evalCycleKinematics(localT, speedKeys);
    const travelPx = kin.dist * 310;
    const pelX = 840 + travelPx;
    const wheelAngle = travelPx / 49;
    const bellActive = localT >= 4.0 && localT <= 4.7 ? 1 - (localT - 4.0) / 0.7 : 0;

    setAttrs(pelicanWrap, { transform: `translate(${pelX.toFixed(1)}, 767) scale(1.75)` });
    pelican.update({
      drawProgress,
      showLetter: showBasketLetter,
      showPinwheel: drawProgress > 0.75,
      pedalAngle: kin.pedalAngle,
      wheelAngle,
      pinwheelAngle: kin.dist * 12,
      bellActive,
      bobY: kin.speed > 0 ? Math.sin(kin.pedalAngle * 2) * 2.5 : 0,
    });
  }

  return { root, update };
}
