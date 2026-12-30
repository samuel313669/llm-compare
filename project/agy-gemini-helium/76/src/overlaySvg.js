// Synchronized inline SVG art-direction layer: hairline registration crosshairs,
// persistent twin-die NV-HBI seam axis, architectural scale brackets, and precision curtain markers.

export function createOverlaySvg(container) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'art-svg-layer');
  svg.setAttribute('viewBox', '0 0 1000 1000');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const mk = (tag, attrs = {}) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };

  // Persistent wafer-alignment twin-die seam hairline tracking the physical B200 NV-HBI axis!
  const seamLine = mk('line', {
    x1: 500, y1: 0, x2: 500, y2: 1000,
    stroke: 'rgba(216, 163, 93, 0.30)',
    'stroke-width': 1,
    'stroke-dasharray': '6 10',
  });

  // Subtle projected seam bracket spanning actual projected Die A / Die B center seam
  const seamGlow = mk('line', {
    x1: 500, y1: 350, x2: 500, y2: 650,
    stroke: 'rgba(139, 224, 26, 0.42)',
    'stroke-width': 1.2,
  });

  // Corner fiducial wafer registration brackets (derived straight from B200 substrate corners)
  const cornerGroup = mk('g', { stroke: 'rgba(216, 163, 93, 0.28)', fill: 'none', 'stroke-width': 1.1 });
  const pad = 28;
  const len = 22;
  const corners = [
    `M ${pad} ${pad + len} L ${pad} ${pad} L ${pad + len} ${pad}`,
    `M ${1000 - pad - len} ${pad} L ${1000 - pad} ${pad} L ${1000 - pad} ${pad + len}`,
    `M ${pad} ${1000 - pad - len} L ${pad} ${1000 - pad} L ${pad + len} ${1000 - pad}`,
    `M ${1000 - pad - len} ${1000 - pad} L ${1000 - pad} ${1000 - pad} L ${1000 - pad} ${1000 - pad - len}`,
  ];
  for (const d of corners) cornerGroup.appendChild(mk('path', { d }));

  // Subtle Die A / Die B alignment ticks tracking real 3D projection
  const dieTickA = mk('circle', { cx: 400, cy: 500, r: 3.5, fill: 'none', stroke: 'rgba(94, 200, 232, 0.5)', 'stroke-width': 1.2 });
  const dieTickB = mk('circle', { cx: 600, cy: 500, r: 3.5, fill: 'none', stroke: 'rgba(216, 163, 93, 0.55)', 'stroke-width': 1.2 });

  // Precision plate hairline border frame (active during Ch. 04 quantization & microscaling!)
  const plateFrame = mk('rect', {
    x: 88, y: 118, width: 824, height: 764,
    fill: 'none',
    stroke: 'rgba(216, 163, 93, 0.46)',
    'stroke-width': 1,
    opacity: 0,
  });

  // Curtain indicator handle along the vertical microscale divider
  const curtainTick = mk('g', { opacity: 0 });
  curtainTick.appendChild(mk('line', {
    x1: 0, y1: 118, x2: 0, y2: 882,
    stroke: 'rgba(242, 198, 131, 0.65)',
    'stroke-width': 1.2,
  }));
  curtainTick.appendChild(mk('polygon', {
    points: '0,104 -6,116 6,116',
    fill: '#f2c683',
  }));
  curtainTick.appendChild(mk('polygon', {
    points: '0,896 -6,884 6,884',
    fill: '#f2c683',
  }));

  svg.append(seamLine, seamGlow, cornerGroup, dieTickA, dieTickB, plateFrame, curtainTick);
  container.appendChild(svg);

  return {
    update(info) {
      // Keep twin-die seam axis subtle & aligned with physical 3D projection where visible
      const showSeam = info.seamTop?.visible && info.seamBot?.visible && info.scroll < 0.72;
      if (showSeam) {
        const x1 = info.seamTop.x * 1000;
        const y1 = info.seamTop.y * 1000;
        const x2 = info.seamBot.x * 1000;
        const y2 = info.seamBot.y * 1000;
        seamGlow.setAttribute('x1', x1.toFixed(1));
        seamGlow.setAttribute('y1', y1.toFixed(1));
        seamGlow.setAttribute('x2', x2.toFixed(1));
        seamGlow.setAttribute('y2', y2.toFixed(1));
        seamGlow.setAttribute('opacity', String(info.scroll > 0.92 || info.scroll < 0.14 ? 0.55 : 0.25));

        const midX = (x1 + x2) * 0.5;
        seamLine.setAttribute('x1', midX.toFixed(1));
        seamLine.setAttribute('x2', midX.toFixed(1));
        seamLine.setAttribute('opacity', String(Math.max(0.08, 0.35 * (1 - info.quantMix))));
      } else {
        seamGlow.setAttribute('opacity', '0');
        seamLine.setAttribute('opacity', '0.14');
        seamLine.setAttribute('x1', '500');
        seamLine.setAttribute('x2', '500');
      }

      const showTicks = info.scroll < 0.15 || (info.scroll > 0.28 && info.scroll < 0.41);
      if (showTicks && info.dieA?.visible && info.dieB?.visible) {
        dieTickA.setAttribute('cx', (info.dieA.x * 1000).toFixed(1));
        dieTickA.setAttribute('cy', (info.dieA.y * 1000).toFixed(1));
        dieTickB.setAttribute('cx', (info.dieB.x * 1000).toFixed(1));
        dieTickB.setAttribute('cy', (info.dieB.y * 1000).toFixed(1));
        dieTickA.setAttribute('opacity', '0.65');
        dieTickB.setAttribute('opacity', '0.65');
      } else {
        dieTickA.setAttribute('opacity', '0');
        dieTickB.setAttribute('opacity', '0');
      }

      // Precision Exhibition Plate frame & microscale curtain handle
      plateFrame.setAttribute('opacity', (info.quantMix * 0.85).toFixed(3));
      const cVis = info.quantMix * info.microMix;
      curtainTick.setAttribute('opacity', cVis.toFixed(3));
      curtainTick.setAttribute('transform', `translate(${(info.curtainX * 1000).toFixed(1)} 0)`);
    },
  };
}
