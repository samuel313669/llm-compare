import { createRng } from '../timeline.js';

export const SVG_NS = 'http://www.w3.org/2000/svg';

export const FONT_SANS = "'Noto Sans CJK SC', 'WenQuanYi Zen Hei', 'DejaVu Sans', sans-serif";
export const FONT_SERIF = "'Noto Serif CJK SC', 'DejaVu Serif', serif";
export const FONT_MONO = "'Noto Sans Mono CJK SC', 'DejaVu Sans Mono', monospace";

export function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      node.setAttribute(k, String(v));
    }
  }
  for (const ch of children) {
    if (ch !== null && ch !== undefined) {
      if (typeof ch === 'string' || typeof ch === 'number') {
        node.appendChild(document.createTextNode(String(ch)));
      } else {
        node.appendChild(ch);
      }
    }
  }
  return node;
}

export function setAttrs(node, attrs) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      node.setAttribute(k, String(v));
    }
  }
  return node;
}

export function populateGlobalDefs(defs) {
  defs.replaceChildren();
  const rng = createRng(77120);

  // 1. Fast Pure-Vector Tiled Paper Grain & Fiber Pattern (renders <0.2ms even at 4K!)
  const paperPat = el('pattern', { id: 'pat-paper-grain', width: '160', height: '160', patternUnits: 'userSpaceOnUse' });
  for (let i = 0; i < 48; i++) {
    paperPat.appendChild(
      el('circle', {
        cx: (rng() * 160).toFixed(1),
        cy: (rng() * 160).toFixed(1),
        r: (0.6 + rng() * 1.1).toFixed(2),
        fill: i % 2 === 0 ? '#A89B82' : '#FFFFFF',
        opacity: (0.09 + rng() * 0.1).toFixed(2),
      })
    );
  }
  for (let i = 0; i < 8; i++) {
    const x = rng() * 140;
    const y = rng() * 140;
    paperPat.appendChild(
      el('path', {
        d: `M ${x.toFixed(1)},${y.toFixed(1)} q ${(rng() * 14 - 7).toFixed(1)},${(rng() * 8 - 4).toFixed(1)} ${(rng() * 18 - 9).toFixed(1)},${(rng() * 10 - 5).toFixed(1)}`,
        fill: 'none',
        stroke: '#9B8D74',
        'stroke-width': '0.8',
        opacity: '0.12',
      })
    );
  }
  defs.appendChild(paperPat);

  // 2. Aged Newsprint Stipple Pattern (W10)
  const newsPat = el('pattern', { id: 'pat-newsprint', width: '140', height: '140', patternUnits: 'userSpaceOnUse' });
  for (let i = 0; i < 55; i++) {
    newsPat.appendChild(
      el('circle', {
        cx: (rng() * 140).toFixed(1),
        cy: (rng() * 140).toFixed(1),
        r: (0.7 + rng() * 1.3).toFixed(2),
        fill: i % 3 === 0 ? '#5C4428' : '#9E825A',
        opacity: (0.12 + rng() * 0.14).toFixed(2),
      })
    );
  }
  defs.appendChild(newsPat);

  // 3. Soft Radial Glow Gradients (fast zero-blur glow replacement!)
  const radDefs = [
    ['grad-glow-gold', '#FFF6CC', '#F5C451', 0.85, 0],
    ['grad-glow-cyan', '#D9FBFF', '#00F0FF', 0.65, 0],
    ['grad-glow-nebula', '#2B3A8C', '#080D24', 0.5, 0],
    ['grad-glow-sun', '#FFFDF2', '#FFD8A8', 0.9, 0],
  ];
  for (const [id, c0, c1, op0, op1] of radDefs) {
    defs.appendChild(
      el('radialGradient', { id, cx: '50%', cy: '50%', r: '50%' }, [
        el('stop', { offset: '0%', 'stop-color': c0, 'stop-opacity': op0 }),
        el('stop', { offset: '60%', 'stop-color': c1, 'stop-opacity': (op0 * 0.4).toFixed(2) }),
        el('stop', { offset: '100%', 'stop-color': c1, 'stop-opacity': op1 }),
      ])
    );
  }

  // 4. Lightweight Drop Shadow Filter ONLY for static small cards if desired
  defs.appendChild(
    el('filter', { id: 'f-soft-shadow', x: '-12%', y: '-12%', width: '124%', height: '124%' }, [
      el('feDropShadow', { dx: '0', dy: '6', stdDeviation: '5', 'flood-color': '#000000', 'flood-opacity': '0.25' }),
    ])
  );

  // 5. Halftone Dot Patterns (W10, W17)
  const halftones = [
    ['pat-halftone-black', '#111111', 10, 2.3],
    ['pat-halftone-red', '#E51A36', 12, 3.0],
    ['pat-halftone-blue', '#0077E6', 12, 3.0],
    ['pat-halftone-yellow', '#FFD200', 12, 3.2],
    ['pat-halftone-sepia', '#5A412A', 9, 1.8],
  ];
  for (const [id, fill, step, r] of halftones) {
    defs.appendChild(
      el('pattern', { id, width: step, height: step, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(22)' }, [
        el('circle', { cx: step / 2, cy: step / 2, r, fill, opacity: '0.58' }),
      ])
    );
  }

  // 6. Scanlines Pattern (W11, W20, W22)
  defs.appendChild(
    el('pattern', { id: 'pat-scanlines', width: '4', height: '6', patternUnits: 'userSpaceOnUse' }, [
      el('rect', { x: '0', y: '0', width: '4', height: '2', fill: '#000000', opacity: '0.24' }),
    ])
  );

  // 7. Blueprint Fine Grid (W12)
  defs.appendChild(
    el('pattern', { id: 'pat-blueprint-grid', width: '80', height: '80', patternUnits: 'userSpaceOnUse' }, [
      el('path', {
        d: 'M 16 0 V 80 M 32 0 V 80 M 48 0 V 80 M 64 0 V 80 M 0 16 H 80 M 0 32 H 80 M 0 48 H 80 M 0 64 H 80',
        stroke: '#5AA4E8',
        'stroke-width': '0.6',
        opacity: '0.25',
      }),
      el('path', { d: 'M 80 0 H 0 V 80', fill: 'none', stroke: '#9ED2FF', 'stroke-width': '1.2', opacity: '0.42' }),
    ])
  );

  // 8. Woodblock Horizontal Woodgrain (W14)
  defs.appendChild(
    el('pattern', { id: 'pat-woodgrain', width: '240', height: '32', patternUnits: 'userSpaceOnUse' }, [
      el('path', {
        d: 'M0 6 Q 60 3, 120 7 T 240 6 M0 17 Q 80 20, 160 16 T 240 18 M0 27 Q 70 25, 140 28 T 240 26',
        fill: 'none',
        stroke: '#B59B70',
        'stroke-width': '0.9',
        opacity: '0.22',
      }),
    ])
  );

  // 9. Brick Wall Pattern (W18)
  defs.appendChild(
    el('pattern', { id: 'pat-brick', width: '96', height: '48', patternUnits: 'userSpaceOnUse' }, [
      el('rect', { width: '96', height: '48', fill: '#3B2823' }),
      el('rect', { x: '2', y: '2', width: '44', height: '20', rx: '2', fill: '#57372F' }),
      el('rect', { x: '50', y: '2', width: '44', height: '20', rx: '2', fill: '#4E3028' }),
      el('rect', { x: '-22', y: '26', width: '44', height: '20', rx: '2', fill: '#4B2E27' }),
      el('rect', { x: '26', y: '26', width: '44', height: '20', rx: '2', fill: '#5B3A31' }),
      el('rect', { x: '74', y: '26', width: '44', height: '20', rx: '2', fill: '#482D26' }),
    ])
  );

  // 10. Paper Canvas Background Gradient
  defs.appendChild(
    el('radialGradient', { id: 'grad-canvas-warm', cx: '50%', cy: '45%', r: '72%' }, [
      el('stop', { offset: '0%', 'stop-color': '#FCF9F2' }),
      el('stop', { offset: '100%', 'stop-color': '#EFE7D6' }),
    ])
  );
}

/**
 * Generates an unmistakable pure-SVG postmark centered around (0, 0) in ~[-44, 44] box.
 */
export function buildPostmark(worldIndex, scale = 1) {
  const g = el('g', { transform: scale !== 1 ? `scale(${scale})` : undefined });

  switch (worldIndex) {
    case 0: {
      g.appendChild(el('polygon', {
        points: '-36,-36 -24,-39 -12,-35 0,-39 12,-35 24,-39 36,-36 39,-24 35,-12 39,0 35,12 39,24 36,36 24,39 12,35 0,39 -12,35 -24,39 -36,36 -39,24 -35,12 -39,0 -35,-12 -39,-24',
        fill: '#141414',
        stroke: '#D92323',
        'stroke-width': '3.5',
      }));
      g.appendChild(el('rect', { x: '-27', y: '-27', width: '54', height: '54', fill: '#D92323' }));
      g.appendChild(el('text', {
        x: '0', y: '8',
        'text-anchor': 'middle',
        fill: '#FFFDF8',
        'font-family': FONT_SANS,
        'font-weight': '900',
        'font-size': '22',
        'letter-spacing': '2',
      }, ['急件']));
      break;
    }
    case 1: {
      g.appendChild(el('circle', { r: '36', fill: '#0F183B', stroke: '#F5C451', 'stroke-width': '2.5', 'stroke-dasharray': '4 3' }));
      g.appendChild(el('polygon', {
        points: '0,-27 7,-9 26,-9 11,3 17,22 0,11 -17,22 -11,3 -26,-9 -7,-9',
        fill: '#FFF9DF',
        stroke: '#F5C451',
        'stroke-width': '2.5',
      }));
      g.appendChild(el('circle', { cx: '0', cy: '0', r: '4', fill: '#F5C451' }));
      break;
    }
    case 2: {
      g.appendChild(el('path', {
        d: 'M -34,-12 C -40,-28 -18,-40 0,-36 C 20,-42 40,-24 35,-6 C 42,14 26,38 2,35 C -22,40 -40,22 -34,-12 Z',
        fill: '#C98A1B',
        stroke: '#FFE48F',
        'stroke-width': '2',
      }));
      g.appendChild(el('circle', { r: '24', fill: '#E5AB35', stroke: '#8E5908', 'stroke-width': '2' }));
      g.appendChild(el('path', {
        d: 'M -10,8 L -12,-6 L -4,0 L 0,-12 L 4,0 L 12,-6 L 10,8 Z',
        fill: '#FFF6D1',
        stroke: '#8E5908',
        'stroke-width': '1.5',
      }));
      break;
    }
    case 3: {
      g.appendChild(el('rect', {
        x: '-38', y: '-26', width: '76', height: '52', rx: '14',
        fill: '#E8F6FF', stroke: '#2F88FF', 'stroke-width': '3.5',
      }));
      g.appendChild(el('rect', {
        x: '-32', y: '-20', width: '64', height: '40', rx: '10',
        fill: 'none', stroke: '#7CC0FF', 'stroke-width': '1.5',
      }));
      g.appendChild(el('text', {
        x: '0', y: '7', 'text-anchor': 'middle', fill: '#1C6CD6',
        'font-family': FONT_SANS, 'font-weight': '800', 'font-size': '20',
      }, ['访客']));
      break;
    }
    case 4: {
      g.appendChild(el('path', {
        d: 'M 0,30 C -26,14 -38,-4 -30,-20 C -22,-34 -6,-30 0,-16 C 6,-30 22,-34 30,-20 C 38,-4 26,14 0,30 Z',
        fill: '#FF8BB5', stroke: '#FFF0F6', 'stroke-width': '3',
      }));
      for (let k = 0; k < 5; k++) {
        const ang = (k * 72 - 90) * (Math.PI / 180);
        const px = Math.cos(ang) * 9;
        const py = Math.sin(ang) * 9 - 2;
        g.appendChild(el('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: '5.5', fill: '#FFE2ED' }));
      }
      g.appendChild(el('circle', { cx: '0', cy: '-2', r: '3.2', fill: '#D93B72' }));
      break;
    }
    case 5: {
      g.appendChild(el('polygon', { points: '-42,-16 -24,-6 -24,6 -42,16 -36,0', fill: '#FF7EA5', stroke: '#5C3228', 'stroke-width': '2' }));
      g.appendChild(el('polygon', { points: '42,-16 24,-6 24,6 42,16 36,0', fill: '#FF7EA5', stroke: '#5C3228', 'stroke-width': '2' }));
      g.appendChild(el('rect', { x: '-25', y: '-18', width: '50', height: '36', rx: '16', fill: '#FFD166', stroke: '#5C3228', 'stroke-width': '2.5' }));
      g.appendChild(el('path', { d: 'M -12,-16 L -4,16 M 4,-16 L 12,16', stroke: '#FF6B9A', 'stroke-width': '5', 'stroke-linecap': 'round' }));
      break;
    }
    case 6: {
      g.appendChild(el('polygon', {
        points: '0,-38 10,-13 37,-12 16,6 23,33 0,18 -23,33 -16,6 -37,-12 -10,-13',
        fill: '#FF2D95', stroke: '#FFE600', 'stroke-width': '3',
      }));
      g.appendChild(el('rect', { x: '-36', y: '-9', width: '72', height: '18', rx: '5', fill: '#19082E', stroke: '#00F6FF', 'stroke-width': '1.5' }));
      g.appendChild(el('text', {
        x: '0', y: '4', 'text-anchor': 'middle', fill: '#FFE600',
        'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '11.5', 'letter-spacing': '0.8',
      }, ['PERFECT']));
      break;
    }
    case 7: {
      g.appendChild(el('rect', { x: '-38', y: '-28', width: '76', height: '56', fill: '#141414', stroke: '#F0F0F0', 'stroke-width': '2.5' }));
      g.appendChild(el('rect', { x: '-32', y: '-22', width: '64', height: '44', fill: 'none', stroke: '#D4D4D4', 'stroke-width': '1.5' }));
      g.appendChild(el('path', { d: 'M -32,-12 H -22 M 22,-12 H 32 M -32,12 H -22 M 22,12 H 32', stroke: '#FFFFFF', 'stroke-width': '2' }));
      g.appendChild(el('text', {
        x: '0', y: '5', 'text-anchor': 'middle', fill: '#FFFFFF',
        'font-family': FONT_SERIF, 'font-weight': '700', 'font-size': '15',
      }, ['好家伙!']));
      break;
    }
    case 8: {
      g.appendChild(el('circle', { r: '35', fill: '#FFFDF7', stroke: '#2159A8', 'stroke-width': '3.5' }));
      g.appendChild(el('circle', { r: '29', fill: 'none', stroke: '#2159A8', 'stroke-width': '1.2', 'stroke-dasharray': '3 2' }));
      g.appendChild(el('line', { x1: '-28', y1: '-6', x2: '28', y2: '-6', stroke: '#2159A8', 'stroke-width': '1.8' }));
      g.appendChild(el('line', { x1: '-28', y1: '10', x2: '28', y2: '10', stroke: '#2159A8', 'stroke-width': '1.8' }));
      g.appendChild(el('text', { x: '0', y: '-12', 'text-anchor': 'middle', fill: '#2159A8', 'font-family': FONT_SANS, 'font-weight': '700', 'font-size': '10.5' }, ['桜ヶ丘駅']));
      g.appendChild(el('text', { x: '0', y: '6', 'text-anchor': 'middle', fill: '#D95D24', 'font-family': FONT_MONO, 'font-weight': '700', 'font-size': '11' }, ['12.25']));
      g.appendChild(el('text', { x: '0', y: '23', 'text-anchor': 'middle', fill: '#2159A8', 'font-family': FONT_SANS, 'font-size': '9' }, ['記念']));
      break;
    }
    case 9: {
      g.appendChild(el('circle', { r: '35', fill: '#F0DFBF', stroke: '#7A2E1A', 'stroke-width': '2.5' }));
      g.appendChild(el('circle', { r: '25', fill: 'none', stroke: '#7A2E1A', 'stroke-width': '1.4' }));
      g.appendChild(el('circle', { cx: '6', cy: '-5', r: '12', fill: 'none', stroke: '#7A2E1A', 'stroke-width': '1.5' }));
      g.appendChild(el('polygon', { points: '0,-30 5,-6 28,0 5,6 0,30 -5,6 -28,0 -5,-6', fill: 'none', stroke: '#7A2E1A', 'stroke-width': '1.5' }));
      g.appendChild(el('circle', { cx: '0', cy: '0', r: '3.5', fill: '#7A2E1A' }));
      break;
    }
    case 10: {
      g.appendChild(el('rect', { x: '-38', y: '-25', width: '76', height: '50', rx: '3', fill: '#F5B800', stroke: '#191B1E', 'stroke-width': '2.5' }));
      g.appendChild(el('rect', { x: '-34', y: '-21', width: '68', height: '24', fill: '#FFFFFF' }));
      const bars = [-29, -24, -18, -14, -8, -1, 4, 11, 16, 22, 27];
      bars.forEach((bx, idx) => {
        g.appendChild(el('rect', { x: bx, y: '-18', width: idx % 3 === 0 ? '3.5' : '1.8', height: '18', fill: '#111111' }));
      });
      g.appendChild(el('text', {
        x: '0', y: '18', 'text-anchor': 'middle', fill: '#111111',
        'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '14',
      }, ['已检 // OK']));
      break;
    }
    case 11: {
      g.appendChild(el('rect', { x: '-38', y: '-24', width: '76', height: '48', fill: '#0E448A', stroke: '#FFFFFF', 'stroke-width': '2' }));
      g.appendChild(el('line', { x1: '-38', y1: '-6', x2: '38', y2: '-6', stroke: '#FFFFFF', 'stroke-width': '1.2' }));
      g.appendChild(el('line', { x1: '0', y1: '-6', x2: '0', y2: '24', stroke: '#FFFFFF', 'stroke-width': '1.2' }));
      g.appendChild(el('text', { x: '0', y: '-11', 'text-anchor': 'middle', fill: '#8CD5FF', 'font-family': FONT_MONO, 'font-size': '9.5' }, ['APPROVED']));
      g.appendChild(el('text', { x: '-19', y: '13', 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': FONT_SANS, 'font-size': '12' }, ['审核']));
      g.appendChild(el('path', { d: 'M 8,10 L 16,17 L 30,2', fill: 'none', stroke: '#7EF5B5', 'stroke-width': '2.5' }));
      break;
    }
    case 12: {
      g.appendChild(el('rect', { x: '-32', y: '-32', width: '64', height: '64', rx: '4', fill: '#F7F1DF', stroke: '#B93429', 'stroke-width': '4' }));
      g.appendChild(el('rect', { x: '-26', y: '-26', width: '52', height: '52', fill: 'none', stroke: '#B93429', 'stroke-width': '1.5' }));
      g.appendChild(el('text', { x: '11', y: '-4', 'text-anchor': 'middle', fill: '#B93429', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '20' }, ['驿']));
      g.appendChild(el('text', { x: '-11', y: '19', 'text-anchor': 'middle', fill: '#B93429', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '20' }, ['邮']));
      g.appendChild(el('text', { x: '-11', y: '-4', 'text-anchor': 'middle', fill: '#B93429', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '18' }, ['墨']));
      g.appendChild(el('text', { x: '11', y: '19', 'text-anchor': 'middle', fill: '#B93429', 'font-family': FONT_SERIF, 'font-weight': '900', 'font-size': '18' }, ['印']));
      break;
    }
    case 13: {
      g.appendChild(el('rect', { x: '-22', y: '-38', width: '44', height: '76', fill: '#F5E4C2', stroke: '#1E4C8A', 'stroke-width': '3' }));
      g.appendChild(el('rect', { x: '-17', y: '-33', width: '34', height: '66', fill: 'none', stroke: '#D14828', 'stroke-width': '1.5' }));
      g.appendChild(el('text', { x: '0', y: '-11', 'text-anchor': 'middle', fill: '#1B1B1B', 'font-family': FONT_SERIF, 'font-weight': '800', 'font-size': '16' }, ['東']));
      g.appendChild(el('text', { x: '0', y: '8', 'text-anchor': 'middle', fill: '#1B1B1B', 'font-family': FONT_SERIF, 'font-weight': '800', 'font-size': '16' }, ['海']));
      g.appendChild(el('text', { x: '0', y: '27', 'text-anchor': 'middle', fill: '#D14828', 'font-family': FONT_SERIF, 'font-weight': '800', 'font-size': '16' }, ['驛']));
      break;
    }
    case 14: {
      g.appendChild(el('circle', { r: '35', fill: '#D93B2B', stroke: '#FFF7EA', 'stroke-width': '2.5' }));
      for (let k = 0; k < 8; k++) {
        g.appendChild(el('ellipse', {
          cx: '0', cy: '-18', rx: '5.5', ry: '11',
          fill: '#FFF7EA', transform: `rotate(${k * 45})`,
        }));
      }
      g.appendChild(el('polygon', { points: '0,-10 9,0 0,10 -9,0', fill: '#D93B2B' }));
      break;
    }
    case 15: {
      g.appendChild(el('rect', { x: '-38', y: '-24', width: '76', height: '48', rx: '6', fill: '#F7F1E1', stroke: '#D4AC4A', 'stroke-width': '2' }));
      g.appendChild(el('path', {
        d: 'M -28,6 C -20,-18 -6,-14 -12,6 C -15,15 0,-12 6,-6 C 12,0 2,14 14,4 C 22,-4 25,8 30,2',
        fill: 'none', stroke: '#2B5B84', 'stroke-width': '4.5', 'stroke-linecap': 'round',
      }));
      g.appendChild(el('path', { d: 'M -24,14 Q 4,9 29,12', fill: 'none', stroke: '#E8883A', 'stroke-width': '3', 'stroke-linecap': 'round' }));
      break;
    }
    case 16: {
      g.appendChild(el('polygon', {
        points: '0,-38 11,-18 35,-28 24,-6 42,6 21,15 28,36 6,24 -10,39 -15,17 -38,20 -25,0 -40,-18 -14,-17',
        fill: '#FFDC00', stroke: '#111111', 'stroke-width': '3',
      }));
      g.appendChild(el('text', {
        x: '0', y: '8', 'text-anchor': 'middle', fill: '#E51A36', stroke: '#111111', 'stroke-width': '1',
        'font-family': FONT_SANS, 'font-weight': '900', 'font-size': '19', transform: 'rotate(-8)',
      }, ['POW!']));
      break;
    }
    case 17: {
      g.appendChild(el('rect', { x: '-38', y: '-26', width: '76', height: '52', rx: '4', fill: '#222222', stroke: '#42FF75', 'stroke-width': '2.5', 'stroke-dasharray': '10 4' }));
      g.appendChild(el('path', { d: 'M -20,10 L -14,-14 L -4,0 L 0,-18 L 4,0 L 14,-14 L 20,10 Z', fill: '#FF38A5' }));
      g.appendChild(el('circle', { cx: '-24', cy: '16', r: '3', fill: '#42FF75' }));
      g.appendChild(el('circle', { cx: '26', cy: '-15', r: '2.5', fill: '#00E5FF' }));
      g.appendChild(el('path', { d: 'M 14,10 V 22', stroke: '#FF38A5', 'stroke-width': '3', 'stroke-linecap': 'round' }));
      break;
    }
    case 18: {
      g.appendChild(el('rect', { x: '-40', y: '-24', width: '80', height: '48', fill: '#121226', stroke: '#4AE36B', 'stroke-width': '4', 'shape-rendering': 'crispEdges' }));
      g.appendChild(el('rect', { x: '-36', y: '-20', width: '72', height: '40', fill: 'none', stroke: '#FFD700', 'stroke-width': '2', 'shape-rendering': 'crispEdges' }));
      g.appendChild(el('text', { x: '0', y: '-3', 'text-anchor': 'middle', fill: '#FFD700', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '11.5' }, ['STAGE']));
      g.appendChild(el('text', { x: '0', y: '13', 'text-anchor': 'middle', fill: '#4AE36B', 'font-family': FONT_MONO, 'font-weight': '900', 'font-size': '11.5' }, ['CLEAR']));
      break;
    }
    case 19: {
      g.appendChild(el('rect', { x: '-34', y: '-34', width: '68', height: '68', rx: '4', fill: '#09091A', stroke: '#00F0FF', 'stroke-width': '2.5' }));
      const qr = [
        [-26, -26, 18, 18, '#00F0FF'], [8, -26, 18, 18, '#FF1E8A'], [-26, 8, 18, 18, '#00F0FF'],
        [-2, -4, 8, 8, '#FFE600'], [10, 8, 8, 8, '#00F0FF'], [20, 18, 6, 6, '#FF1E8A'],
        [-2, 16, 8, 8, '#00F0FF'], [12, -2, 6, 6, '#00F0FF'],
      ];
      for (const [qx, qy, qw, qh, qc] of qr) {
        g.appendChild(el('rect', { x: qx, y: qy, width: qw, height: qh, fill: qc }));
      }
      g.appendChild(el('rect', { x: '-21', y: '-21', width: '8', height: '8', fill: '#09091A' }));
      g.appendChild(el('rect', { x: '13', y: '-21', width: '8', height: '8', fill: '#09091A' }));
      g.appendChild(el('rect', { x: '-21', y: '13', width: '8', height: '8', fill: '#09091A' }));
      break;
    }
    case 20: {
      g.appendChild(el('rect', { x: '-40', y: '-24', width: '80', height: '48', fill: '#C0C0C0', stroke: '#FFFFFF', 'stroke-width': '2' }));
      g.appendChild(el('rect', { x: '-38', y: '-22', width: '76', height: '13', fill: '#000080' }));
      g.appendChild(el('text', { x: '-34', y: '-12', fill: '#FFFFFF', 'font-family': FONT_MONO, 'font-size': '8.5', 'font-weight': '700' }, ['MAIL.EXE']));
      g.appendChild(el('text', { x: '0', y: '6', 'text-anchor': 'middle', fill: '#111111', 'font-family': FONT_SANS, 'font-weight': '700', 'font-size': '11.5' }, ['邮件已发送']));
      g.appendChild(el('rect', { x: '-14', y: '11', width: '28', height: '10', fill: '#DFDFDF', stroke: '#333333', 'stroke-width': '1' }));
      g.appendChild(el('text', { x: '0', y: '19', 'text-anchor': 'middle', fill: '#111111', 'font-family': FONT_MONO, 'font-size': '7.5' }, ['OK']));
      break;
    }
    case 21:
    default: {
      g.appendChild(el('rect', { x: '-34', y: '-34', width: '68', height: '68', fill: '#121218' }));
      g.appendChild(el('polygon', { points: '-3,-28 29,26 -35,26', fill: 'none', stroke: '#FF0055', 'stroke-width': '3' }));
      g.appendChild(el('polygon', { points: '5,-24 37,30 -27,30', fill: 'none', stroke: '#00FFCC', 'stroke-width': '3' }));
      g.appendChild(el('polygon', { points: '0,-26 32,28 -32,28', fill: 'none', stroke: '#FFFFFF', 'stroke-width': '3' }));
      g.appendChild(el('rect', { x: '-2.5', y: '-8', width: '5', height: '18', fill: '#FFFFFF' }));
      g.appendChild(el('rect', { x: '-2.5', y: '15', width: '5', height: '5', fill: '#FF0055' }));
      break;
    }
  }
  return g;
}

export function buildPinwheel(colors = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4']) {
  const g = el('g');
  g.appendChild(el('line', { x1: '0', y1: '0', x2: '0', y2: '18', stroke: '#555555', 'stroke-width': '2' }));
  const rotor = el('g');
  for (let i = 0; i < 4; i++) {
    rotor.appendChild(
      el('path', {
        d: 'M 0,0 L 4,-14 L 13,-8 Z',
        fill: colors[i % colors.length],
        stroke: '#111111',
        'stroke-width': '0.9',
        transform: `rotate(${i * 90})`,
      })
    );
  }
  rotor.appendChild(el('circle', { r: '2.5', fill: '#FFFFFF', stroke: '#111111', 'stroke-width': '1' }));
  g.appendChild(rotor);
  return { root: g, rotor };
}

export function buildOrigamiStar(color = '#FFD166', stroke = '#111111') {
  return el('g', {}, [
    el('polygon', {
      points: '0,-16 4.5,-5 16,-5 6.5,2.5 10,14 0,7 -10,14 -6.5,2.5 -16,-5 -4.5,-5',
      fill: color,
      stroke,
      'stroke-width': '1.6',
      'stroke-linejoin': 'round',
    }),
    el('path', { d: 'M 0,-16 L 0,7 M -16,-5 L 6.5,2.5 M 16,-5 L -6.5,2.5', stroke, 'stroke-width': '0.9', opacity: '0.45' }),
  ]);
}
