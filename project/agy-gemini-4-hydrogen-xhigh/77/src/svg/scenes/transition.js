import { el, setAttrs, FONT_SERIF } from '../defs.js';

/**
 * Unified envelope-flap & stamp-perforation gate transition across the entire film.
 * Lands cleanly on every strong-beat boundary (progress === 1.0 at exact downbeat).
 */
export function createTransitionOverlay() {
  const root = el('g', { id: 'unified-transition', visibility: 'hidden' });

  // Left and right interlocking envelope flaps with subtle airmail stripes
  const leftFlap = el('g');
  leftFlap.appendChild(
    el('polygon', {
      points: '-60,-40 1040,-40 1180,540 1040,1120 -60,1120',
      fill: '#F5EFE2',
      stroke: '#2C2A29',
      'stroke-width': '4',
    })
  );
  // Airmail border stripe on left flap
  for (let i = 0; i < 12; i++) {
    leftFlap.appendChild(
      el('rect', {
        x: '24',
        y: String(30 + i * 90),
        width: '14',
        height: '46',
        fill: i % 2 === 0 ? '#D13B2B' : '#245B9E',
        rx: '2',
      })
    );
  }

  const rightFlap = el('g');
  rightFlap.appendChild(
    el('polygon', {
      points: '880,-40 1980,-40 1980,1120 880,1120 740,540',
      fill: '#EDE4D1',
      stroke: '#2C2A29',
      'stroke-width': '4',
    })
  );
  for (let i = 0; i < 12; i++) {
    rightFlap.appendChild(
      el('rect', {
        x: '1882',
        y: String(30 + i * 90),
        width: '14',
        height: '46',
        fill: i % 2 === 0 ? '#245B9E' : '#D13B2B',
        rx: '2',
      })
    );
  }

  // Center postage wax seal & beat stamp mark
  const centerSeal = el('g', { transform: 'translate(960, 540)' }, [
    el('circle', { r: '62', fill: '#B8332A', stroke: '#FCE7B2', 'stroke-width': '4' }),
    el('circle', { r: '48', fill: 'none', stroke: '#FCE7B2', 'stroke-width': '2', 'stroke-dasharray': '5 3' }),
    el('path', {
      d: 'M -24,-10 L 0,8 L 24,-10 M -24,-10 H 24 V 18 H -24 Z',
      fill: 'none',
      stroke: '#FFF7E4',
      'stroke-width': '3.5',
      'stroke-linejoin': 'round',
    }),
    el('text', {
      x: '0',
      y: '36',
      'text-anchor': 'middle',
      fill: '#FCE7B2',
      'font-family': FONT_SERIF,
      'font-size': '13',
      'font-weight': '700',
    }, ['POST']),
  ]);

  root.append(leftFlap, rightFlap, centerSeal);

  function update(transition) {
    if (!transition || transition.progress <= 0.002) {
      setAttrs(root, { visibility: 'hidden' });
      return;
    }
    setAttrs(root, { visibility: 'visible' });
    const p = transition.progress; // 0 -> 1 -> 0
    const leftX = -1180 * (1 - p);
    const rightX = 1180 * (1 - p);
    setAttrs(leftFlap, { transform: `translate(${leftX.toFixed(1)}, 0)` });
    setAttrs(rightFlap, { transform: `translate(${rightX.toFixed(1)}, 0)` });
    const sealScale = 0.4 + 0.65 * p;
    setAttrs(centerSeal, {
      opacity: Math.max(0, (p - 0.35) / 0.65).toFixed(2),
      transform: `translate(960, 540) scale(${sealScale.toFixed(2)})`,
    });
  }

  return { root, update };
}
