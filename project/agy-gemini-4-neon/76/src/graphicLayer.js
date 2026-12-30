/**
 * 3D-2D 严格共投的 SVG 建筑测绘、版图纹样与动态推理字形层
 * 所有矢量元素在初始化时创建并复用，每帧按真实摄像机矩阵把三维模型锚点投影到屏幕空间，
 * 确保平面线条、剖面刻度、精度分屏标尺与推理动态字形与三维模型严丝合缝。
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, INFERENCE_SEEDS } from './config.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

export function createGraphicLayer(svgRoot) {
  svgRoot.innerHTML = '';

  const defs = el('defs', {}, svgRoot);
  // 细微发光渐变用于跨缝线与推理流径
  const gradGoldEmerald = el('linearGradient', { id: 'grad-signal', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, defs);
  el('stop', { offset: '0%', 'stop-color': '#76e649', 'stop-opacity': '0.9' }, gradGoldEmerald);
  el('stop', { offset: '50%', 'stop-color': '#ecefe9', 'stop-opacity': '0.95' }, gradGoldEmerald);
  el('stop', { offset: '100%', 'stop-color': '#d9a25f', 'stop-opacity': '0.9' }, gradGoldEmerald);

  // ------------------------------------------------------------------
  // 0. 瑞士海报微细四角对位十字准星（贯穿全片统一画幅语言）
  // ------------------------------------------------------------------
  const gFrame = el('g', { class: 'svg-layer-frame', opacity: '0.45' }, svgRoot);
  const cornerMarks = [];
  for (let i = 0; i < 4; i++) {
    const g = el('g', {}, gFrame);
    const h = el('line', { stroke: '#ecefe9', 'stroke-width': '1' }, g);
    const v = el('line', { stroke: '#ecefe9', 'stroke-width': '1' }, g);
    cornerMarks.push({ g, h, v });
  }
  // 剖切面激活时的屏幕顶部建筑刻度提示线
  const clipGuideLine = el('line', {
    stroke: '#f5cfa0',
    'stroke-width': '1',
    'stroke-dasharray': '4 6',
    opacity: '0',
  }, gFrame);

  // ------------------------------------------------------------------
  // 1. B200 封装投影测绘框 + 分层标高线 + 双晶粒接缝轴线（第 1 / 3 / 8 章）
  // ------------------------------------------------------------------
  const gPackage = el('g', { class: 'svg-layer-package', opacity: '0' }, svgRoot);
  const pkgPoly = el('polygon', {
    fill: 'none',
    stroke: 'rgba(236, 239, 233, 0.34)',
    'stroke-width': '1',
    'stroke-dasharray': '6 5',
  }, gPackage);

  // 四角 L 型精准投影拐角点
  const pkgCornerDots = Array.from({ length: 4 }, () =>
    el('circle', { r: '2.6', fill: '#d9a25f' }, gPackage),
  );

  // 双晶粒 NV-HBI 接缝光轴
  const seamAxisLine = el('line', {
    stroke: 'url(#grad-signal)',
    'stroke-width': '1.6',
    'stroke-dasharray': '3 4',
  }, gPackage);
  const seamTicks = Array.from({ length: 5 }, () =>
    el('line', { stroke: '#76e649', 'stroke-width': '1', opacity: '0.75' }, gPackage),
  );

  // 五层拆解标高测绘引线（仅在拆解展开时随层高实时伸展，仅放简洁结构名，绝无参数数字）
  const LAYER_NAMES = ['钛金加强框', '双生晶粒 · 显存塔', '硅中介层 · 硅桥', '有机封装基板'];
  const layerCallouts = LAYER_NAMES.map((label) => {
    const g = el('g', { opacity: '0' }, gPackage);
    const dot = el('circle', { r: '2.4', fill: '#ecefe9' }, g);
    const line = el('line', { stroke: 'rgba(236,239,233,0.45)', 'stroke-width': '0.9' }, g);
    const txt = el('text', {
      fill: 'rgba(236,239,233,0.78)',
      'font-size': '11',
      'letter-spacing': '0.16em',
      'font-family': '"Noto Sans CJK SC", sans-serif',
    }, g);
    txt.textContent = label;
    return { g, dot, line, txt };
  });

  // ------------------------------------------------------------------
  // 2. 第 2 章尺度坠入：同心微米级测绘准星与 GPC/SM 几何环
  // ------------------------------------------------------------------
  const gSwarm = el('g', { class: 'svg-layer-swarm', opacity: '0' }, svgRoot);
  const swarmRings = [
    el('circle', { fill: 'none', stroke: 'rgba(118, 230, 73, 0.42)', 'stroke-width': '1', 'stroke-dasharray': '2 6' }, gSwarm),
    el('circle', { fill: 'none', stroke: 'rgba(217, 162, 95, 0.36)', 'stroke-width': '0.9' }, gSwarm),
    el('rect', { fill: 'none', stroke: 'rgba(236, 239, 233, 0.32)', 'stroke-width': '0.9' }, gSwarm),
  ];
  const swarmCrossH = el('line', { stroke: 'rgba(236, 239, 233, 0.28)', 'stroke-width': '0.8' }, gSwarm);
  const swarmCrossV = el('line', { stroke: 'rgba(236, 239, 233, 0.28)', 'stroke-width': '0.8' }, gSwarm);

  // ------------------------------------------------------------------
  // 3. 第 3 章数据潮汐矢量导引（HBM <-> 晶粒）
  // ------------------------------------------------------------------
  const gFlow = el('g', { class: 'svg-layer-flow', opacity: '0' }, svgRoot);
  const flowLeftLine = el('path', { fill: 'none', stroke: '#76e649', 'stroke-width': '1.2' }, gFlow);
  const flowRightLine = el('path', { fill: 'none', stroke: '#76e649', 'stroke-width': '1.2' }, gFlow);
  const flowStateBadge = el('text', {
    fill: '#ecefe9',
    'font-size': '12',
    'letter-spacing': '0.28em',
    'text-anchor': 'middle',
    'font-family': '"Noto Sans CJK SC", sans-serif',
  }, gFlow);

  // ------------------------------------------------------------------
  // 4. 第 4 章精度版画与微缩放分屏标尺
  // ------------------------------------------------------------------
  const gPrecision = el('g', { class: 'svg-layer-precision', opacity: '0' }, svgRoot);
  const precSplitLine = el('line', {
    stroke: 'rgba(236, 239, 233, 0.85)',
    'stroke-width': '1.2',
  }, gPrecision);
  const precHandle = el('circle', {
    r: '14',
    fill: 'rgba(7, 9, 11, 0.72)',
    stroke: '#76e649',
    'stroke-width': '1.4',
  }, gPrecision);
  const precHandleArrows = el('text', {
    fill: '#ecefe9',
    'font-size': '11',
    'text-anchor': 'middle',
    'dominant-baseline': 'central',
  }, gPrecision);
  precHandleArrows.textContent = '◂ ▸';

  const precLeftTag = el('text', {
    fill: 'rgba(236, 239, 233, 0.78)',
    'font-size': '11',
    'letter-spacing': '0.22em',
    'text-anchor': 'end',
    'font-family': '"Noto Sans CJK SC", sans-serif',
  }, gPrecision);
  precLeftTag.textContent = '全局粗阶';

  const precRightTag = el('text', {
    fill: '#a6ff68',
    'font-size': '11',
    'letter-spacing': '0.22em',
    'text-anchor': 'start',
    'font-family': '"Noto Sans CJK SC", sans-serif',
  }, gPrecision);
  precRightTag.textContent = '分块微缩放';

  const precStageMark = el('text', {
    fill: 'rgba(236, 239, 233, 0.88)',
    'font-size': '12',
    'letter-spacing': '0.32em',
    'text-anchor': 'middle',
    'font-family': '"Noto Sans CJK SC", sans-serif',
  }, gPrecision);

  // ------------------------------------------------------------------
  // 5. 第 5 章动态推理字形与层间流径（输入句拆成词元穿行三维光塔并重组为输出句）
  // ------------------------------------------------------------------
  const gInfer = el('g', { class: 'svg-layer-infer', opacity: '0' }, svgRoot);
  const MAX_TOKENS = 8;
  const inferPaths = [];
  const inTokenEls = [];
  const outTokenEls = [];
  for (let i = 0; i < MAX_TOKENS; i++) {
    inferPaths.push(
      el('path', {
        fill: 'none',
        stroke: i % 2 === 0 ? 'rgba(118, 230, 73, 0.55)' : 'rgba(217, 162, 95, 0.55)',
        'stroke-width': '1.05',
      }, gInfer),
    );
    inTokenEls.push(
      el('text', {
        fill: '#f5cfa0',
        stroke: 'rgba(7, 9, 11, 0.92)',
        'stroke-width': '5',
        'paint-order': 'stroke',
        'font-size': '25',
        'font-weight': '600',
        'text-anchor': 'middle',
        'font-family': '"Noto Serif CJK SC", serif',
      }, gInfer),
    );
    outTokenEls.push(
      el('text', {
        fill: '#c8ff96',
        stroke: 'rgba(7, 9, 11, 0.92)',
        'stroke-width': '6',
        'paint-order': 'stroke',
        'font-size': '30',
        'font-weight': '600',
        'text-anchor': 'middle',
        'font-family': '"Noto Serif CJK SC", serif',
      }, gInfer),
    );
  }

  // ------------------------------------------------------------------
  // 6. 第 6 / 7 章建筑立面投影框（HGX / GB200 / NVL72 电力与液冷标注）
  // ------------------------------------------------------------------
  const gMacro = el('g', { class: 'svg-layer-macro', opacity: '0' }, svgRoot);
  const macroBox = el('polygon', {
    fill: 'none',
    stroke: 'rgba(217, 162, 95, 0.4)',
    'stroke-width': '1',
    'stroke-dasharray': '8 6',
  }, gMacro);

  const makeTag = (text, color) => {
    const g = el('g', { opacity: '0' }, gMacro);
    const dot = el('circle', { r: '3', fill: color }, g);
    const line = el('line', { stroke: color, 'stroke-width': '1', opacity: '0.75' }, g);
    const label = el('text', {
      fill: color,
      'font-size': '11',
      'letter-spacing': '0.2em',
      'font-family': '"Noto Sans CJK SC", sans-serif',
    }, g);
    label.textContent = text;
    return { g, dot, line, label };
  };
  const tagPower = makeTag('电力母排注入', '#f6d5a3');
  const tagCoolant = makeTag('液冷携热循环', '#8ee6ff');
  const tagBackplane = makeTag('铜缆背板互联', '#a6ff68');

  // 临时投影向量
  const _v = new THREE.Vector3();

  function project(worldVec, camera, w, h) {
    _v.copy(worldVec).project(camera);
    return {
      x: (_v.x * 0.5 + 0.5) * w,
      y: (-_v.y * 0.5 + 0.5) * h,
      visible: _v.z < 1.0 && _v.z > -1.0,
    };
  }

  function setSize(w, h) {
    svgRoot.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const margin = Math.max(22, Math.min(36, w * 0.022));
    const arm = 10;
    const coords = [
      [margin, margin, 1, 1],
      [w - margin, margin, -1, 1],
      [w - margin, h - margin, -1, -1],
      [margin, h - margin, 1, -1],
    ];
    cornerMarks.forEach(({ h: hl, v: vl }, i) => {
      const [cx, cy, dx, dy] = coords[i];
      hl.setAttribute('x1', cx);
      hl.setAttribute('y1', cy);
      hl.setAttribute('x2', cx + dx * arm);
      hl.setAttribute('y2', cy);
      vl.setAttribute('x1', cx);
      vl.setAttribute('y1', cy);
      vl.setAttribute('x2', cx);
      vl.setAttribute('y2', cy + dy * arm);
    });
  }

  function update({ width, height, camera, progress, time, report, user, anchors }) {
    const p = clamp(progress, 0, 1);

    // 0) 剖切线屏幕提示
    if (user.clipEnabled) {
      const cx = lerp(width * 0.12, width * 0.88, clamp(user.clipNormalized, 0, 1));
      clipGuideLine.setAttribute('x1', cx);
      clipGuideLine.setAttribute('y1', 28);
      clipGuideLine.setAttribute('x2', cx);
      clipGuideLine.setAttribute('y2', height - 28);
      clipGuideLine.setAttribute('opacity', '0.32');
    } else {
      clipGuideLine.setAttribute('opacity', '0');
    }

    // 1) B200 封装投影测绘框 & 分层引线 & 双晶粒接缝轴线（Ch 1 / Ch 3 / Ch 8）
    const pkgVis =
      (1.0 - smoothstep(0.145, 0.175, p)) +
      smoothstep(0.28, 0.31, p) * (1.0 - smoothstep(0.39, 0.415, p)) * 0.65 +
      smoothstep(0.96, 0.995, p) * 0.72;
    gPackage.setAttribute('opacity', String(clamp(pkgVis, 0, 1).toFixed(3)));

    if (pkgVis > 0.01 && anchors.b200) {
      const projCorners = anchors.b200.corners.map((c) => project(c, camera, width, height));
      pkgPoly.setAttribute('points', projCorners.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '));
      projCorners.forEach((pt, i) => {
        pkgCornerDots[i].setAttribute('cx', pt.x.toFixed(1));
        pkgCornerDots[i].setAttribute('cy', pt.y.toFixed(1));
      });

      // 双晶粒 NV-HBI 接缝光轴投影
      const sTop = project(anchors.b200.seamTop, camera, width, height);
      const sBot = project(anchors.b200.seamBottom, camera, width, height);
      const seamVis = smoothstep(0.06, 0.11, p) * (1.0 - smoothstep(0.145, 0.17, p)) + smoothstep(0.965, 1.0, p) * 0.45;
      seamAxisLine.setAttribute('opacity', String(clamp(seamVis, 0, 1).toFixed(3)));
      seamAxisLine.setAttribute('x1', sTop.x.toFixed(1));
      seamAxisLine.setAttribute('y1', sTop.y.toFixed(1));
      seamAxisLine.setAttribute('x2', sBot.x.toFixed(1));
      seamAxisLine.setAttribute('y2', sBot.y.toFixed(1));
      seamAxisLine.setAttribute('stroke-dashoffset', String((-time * 24).toFixed(1)));

      const dx = sBot.x - sTop.x;
      const dy = sBot.y - sTop.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = (-dy / len) * 9;
      const ny = (dx / len) * 9;
      seamTicks.forEach((tk, i) => {
        const u = (i + 1) / (seamTicks.length + 1);
        const mx = lerp(sTop.x, sBot.x, u);
        const my = lerp(sTop.y, sBot.y, u);
        tk.setAttribute('opacity', String((seamVis * 0.8).toFixed(3)));
        tk.setAttribute('x1', (mx - nx).toFixed(1));
        tk.setAttribute('y1', (my - ny).toFixed(1));
        tk.setAttribute('x2', (mx + nx).toFixed(1));
        tk.setAttribute('y2', (my + ny).toFixed(1));
      });

      // 分层拆解引线（仅在拆解度 > 0.18 时清晰显现）
      const exAlpha = smoothstep(0.18, 0.45, report.explode) * (1.0 - smoothstep(0.12, 0.15, p));
      layerCallouts.forEach((c, i) => {
        c.g.setAttribute('opacity', String(clamp(exAlpha, 0, 1).toFixed(3)));
        if (exAlpha > 0.01) {
          const pt = project(anchors.b200.layers[i], camera, width, height);
          const tx = Math.min(width - 135, pt.x + 54);
          c.dot.setAttribute('cx', pt.x.toFixed(1));
          c.dot.setAttribute('cy', pt.y.toFixed(1));
          c.line.setAttribute('x1', pt.x.toFixed(1));
          c.line.setAttribute('y1', pt.y.toFixed(1));
          c.line.setAttribute('x2', tx.toFixed(1));
          c.line.setAttribute('y2', pt.y.toFixed(1));
          c.txt.setAttribute('x', (tx + 8).toFixed(1));
          c.txt.setAttribute('y', (pt.y + 4).toFixed(1));
        }
      });
    }

    // 2) 第 2 章尺度坠入测绘同心环
    const swarmAlpha = smoothstep(0.145, 0.18, p) * (1.0 - smoothstep(0.255, 0.278, p));
    gSwarm.setAttribute('opacity', String(swarmAlpha.toFixed(3)));
    if (swarmAlpha > 0.01 && anchors.b200) {
      const sc = project(anchors.b200.swarmCenter, camera, width, height);
      const localZ = clamp((p - 0.145) / 0.12, 0, 1);
      const r1 = lerp(68, 210, localZ) * (height / 900);
      const r2 = lerp(42, 138, localZ) * (height / 900);
      const boxS = r2 * 1.38;
      swarmRings[0].setAttribute('cx', sc.x.toFixed(1));
      swarmRings[0].setAttribute('cy', sc.y.toFixed(1));
      swarmRings[0].setAttribute('r', r1.toFixed(1));
      swarmRings[1].setAttribute('cx', sc.x.toFixed(1));
      swarmRings[1].setAttribute('cy', sc.y.toFixed(1));
      swarmRings[1].setAttribute('r', r2.toFixed(1));
      swarmRings[2].setAttribute('x', (sc.x - boxS * 0.5).toFixed(1));
      swarmRings[2].setAttribute('y', (sc.y - boxS * 0.5).toFixed(1));
      swarmRings[2].setAttribute('width', boxS.toFixed(1));
      swarmRings[2].setAttribute('height', boxS.toFixed(1));

      swarmCrossH.setAttribute('x1', (sc.x - r1 - 24).toFixed(1));
      swarmCrossH.setAttribute('y1', sc.y.toFixed(1));
      swarmCrossH.setAttribute('x2', (sc.x + r1 + 24).toFixed(1));
      swarmCrossH.setAttribute('y2', sc.y.toFixed(1));
      swarmCrossV.setAttribute('x1', sc.x.toFixed(1));
      swarmCrossV.setAttribute('y1', (sc.y - r1 - 24).toFixed(1));
      swarmCrossV.setAttribute('x2', sc.x.toFixed(1));
      swarmCrossV.setAttribute('y2', (sc.y + r1 + 24).toFixed(1));
    }

    // 3) 第 3 章数据流动方向导引与饥渴/满载诗意状态印记
    const flowAlpha = smoothstep(0.278, 0.305, p) * (1.0 - smoothstep(0.388, 0.408, p));
    gFlow.setAttribute('opacity', String(flowAlpha.toFixed(3)));
    if (flowAlpha > 0.01 && anchors.b200) {
      const hl = project(anchors.b200.hbmLeft, camera, width, height);
      const dl = project(anchors.b200.dieLeftCenter, camera, width, height);
      const hr = project(anchors.b200.hbmRight, camera, width, height);
      const dr = project(anchors.b200.dieRightCenter, camera, width, height);

      flowLeftLine.setAttribute('d', `M ${hl.x.toFixed(1)} ${hl.y.toFixed(1)} Q ${((hl.x + dl.x) * 0.5).toFixed(1)} ${(Math.min(hl.y, dl.y) - 36).toFixed(1)} ${dl.x.toFixed(1)} ${dl.y.toFixed(1)}`);
      flowRightLine.setAttribute('d', `M ${hr.x.toFixed(1)} ${hr.y.toFixed(1)} Q ${((hr.x + dr.x) * 0.5).toFixed(1)} ${(Math.min(hr.y, dr.y) - 36).toFixed(1)} ${dr.x.toFixed(1)} ${dr.y.toFixed(1)}`);

      const sat = report.saturation;
      const strokeColor = sat > 0.45 ? '#76e649' : 'rgba(170, 188, 198, 0.45)';
      flowLeftLine.setAttribute('stroke', strokeColor);
      flowRightLine.setAttribute('stroke', strokeColor);
      flowLeftLine.setAttribute('stroke-dasharray', sat > 0.45 ? '10 6' : '3 10');
      flowRightLine.setAttribute('stroke-dasharray', sat > 0.45 ? '10 6' : '3 10');
      flowLeftLine.setAttribute('stroke-dashoffset', String((-time * (sat > 0.45 ? 46 : 10)).toFixed(1)));
      flowRightLine.setAttribute('stroke-dashoffset', String((-time * (sat > 0.45 ? 46 : 10)).toFixed(1)));

      flowStateBadge.setAttribute('x', (width * 0.5).toFixed(1));
      flowStateBadge.setAttribute('y', (height * 0.14).toFixed(1));
      flowStateBadge.setAttribute('fill', sat > 0.45 ? '#a6ff68' : 'rgba(206, 218, 224, 0.65)');
      flowStateBadge.textContent = sat > 0.45 ? '满 载 涌 流' : '供 给 空 等';
    }

    // 4) 第 4 章精度阶梯印记与分屏对比标尺
    const precAlpha =
      report.quantAmount > 0.04 || (p >= 0.405 && p <= 0.542)
        ? clamp(Math.max(report.quantAmount * 1.4, smoothstep(0.405, 0.425, p) * (1.0 - smoothstep(0.53, 0.545, p))), 0, 1)
        : 0;
    gPrecision.setAttribute('opacity', String(precAlpha.toFixed(3)));
    if (precAlpha > 0.01) {
      precStageMark.setAttribute('x', (width * 0.5).toFixed(1));
      precStageMark.setAttribute('y', (height * 0.12).toFixed(1));
      if (report.splitEnabled > 0.5) {
        precStageMark.textContent = '全 局 粗 阶  ·  块 级 微 缩 放 对 照';
      } else if (report.microScaleRevive > 0.45) {
        precStageMark.textContent = '分 块 共 享 缩 放 因 子  ·  细 节 重 现';
      } else if (report.quantAmount > 0.72) {
        precStageMark.textContent = '极 低 位 宽  ·  四 色 版 画';
      } else if (report.quantAmount > 0.28) {
        precStageMark.textContent = '色 阶 断 层  ·  网 点 抖 动';
      } else {
        precStageMark.textContent = '全 精 度 硅 像';
      }

      const showSplit = report.splitEnabled > 0.5;
      const sx = report.splitX * width;
      precSplitLine.setAttribute('opacity', showSplit ? '1' : '0');
      precHandle.setAttribute('opacity', showSplit ? '1' : '0');
      precHandleArrows.setAttribute('opacity', showSplit ? '1' : '0');
      precLeftTag.setAttribute('opacity', showSplit ? '1' : '0');
      precRightTag.setAttribute('opacity', showSplit ? '1' : '0');

      if (showSplit) {
        precSplitLine.setAttribute('x1', sx.toFixed(1));
        precSplitLine.setAttribute('y1', '68');
        precSplitLine.setAttribute('x2', sx.toFixed(1));
        precSplitLine.setAttribute('y2', (height - 96).toFixed(1));
        precHandle.setAttribute('cx', sx.toFixed(1));
        precHandle.setAttribute('cy', (height * 0.5).toFixed(1));
        precHandleArrows.setAttribute('x', sx.toFixed(1));
        precHandleArrows.setAttribute('y', (height * 0.5).toFixed(1));
        precLeftTag.setAttribute('x', (sx - 20).toFixed(1));
        precLeftTag.setAttribute('y', (height * 0.5 - 24).toFixed(1));
        precRightTag.setAttribute('x', (sx + 20).toFixed(1));
        precRightTag.setAttribute('y', (height * 0.5 - 24).toFixed(1));
      }
    }

    // 5) 第 5 章动态字形推理：输入词元沿曲线飞入三维 Transformer 塔，顶冠生成输出诗句
    const inferAlpha = smoothstep(0.555, 0.585, p) * (1.0 - smoothstep(0.668, 0.686, p));
    gInfer.setAttribute('opacity', String(inferAlpha.toFixed(3)));
    if (inferAlpha > 0.01 && anchors.b200) {
      const seed = INFERENCE_SEEDS[user.inferenceSeed % INFERENCE_SEEDS.length] || INFERENCE_SEEDS[0];
      const tBase = project(anchors.b200.tensorBase, camera, width, height);
      const tCrown = project(anchors.b200.tensorCrown, camera, width, height);
      const infP = report.inferProgress;

      const inStartY = Math.min(height * 0.82, Math.max(height * 0.68, tBase.y + 84));
      const outEndY = Math.max(height * 0.13, Math.min(height * 0.22, tCrown.y - 26));
      const charGap = Math.max(36, Math.min(54, width * 0.036));
      const centerX = clamp(lerp(width * 0.54, tBase.x, 0.45), width * 0.36, width * 0.68);

      for (let i = 0; i < MAX_TOKENS; i++) {
        const inChar = seed.tokens[i] || '';
        const outChar = seed.outTokens[i] || '';

        const inEl = inTokenEls[i];
        const outEl = outTokenEls[i];
        const pathEl = inferPaths[i];

        if (inChar) {
          const offset = (i - (seed.tokens.length - 1) * 0.5) * charGap;
          const x0 = centerX + offset;
          const y0 = inStartY;

          // 随推理推进，输入字形拆散并弧线汇入三维光塔基底（保持字距不重叠）
          const enterT = smoothstep(0.06 + i * 0.035, 0.58 + i * 0.035, infP);
          const curX = lerp(x0, centerX + offset * 0.72, enterT);
          const curY = lerp(y0, Math.min(y0 - 34, tBase.y + 24), enterT);
          const curOp = lerp(0.96, 0.45, smoothstep(0.68, 1.0, enterT)) * inferAlpha;

          inEl.textContent = inChar;
          inEl.setAttribute('x', curX.toFixed(1));
          inEl.setAttribute('y', curY.toFixed(1));
          inEl.setAttribute('opacity', curOp.toFixed(3));

          // 连线路径：从输入词元经过三维光塔腰部直达输出字形
          const outOffset = (i - (seed.outTokens.length - 1) * 0.5) * charGap;
          const xEnd = centerX + outOffset;
          const ctrlX = lerp(tBase.x, tCrown.x, 0.5) + Math.sin(i * 1.4 + time * 1.5) * 62;
          const ctrlY = lerp(tBase.y, tCrown.y, 0.5);
          pathEl.setAttribute(
            'd',
            `M ${curX.toFixed(1)} ${(curY - 18).toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${xEnd.toFixed(1)} ${(outEndY + 20).toFixed(1)}`,
          );
          pathEl.setAttribute('opacity', String((smoothstep(0.08, 0.42, infP) * 0.72).toFixed(3)));
          pathEl.setAttribute('stroke-dasharray', '6 6');
          pathEl.setAttribute('stroke-dashoffset', String((-time * 36 - i * 8).toFixed(1)));
        } else {
          inEl.textContent = '';
          pathEl.setAttribute('opacity', '0');
        }

        if (outChar) {
          const outOffset = (i - (seed.outTokens.length - 1) * 0.5) * charGap;
          const xEnd = centerX + outOffset;
          // 输出句自三维光塔顶端逐字凝结升起（保持横向清晰字距，绝不叠字）
          const emergeT = smoothstep(0.18 + i * 0.036, 0.44 + i * 0.036, infP);
          const ox = lerp(centerX + outOffset * 0.72, xEnd, emergeT);
          const oy = lerp(outEndY + 46, outEndY, emergeT);
          outEl.textContent = outChar;
          outEl.setAttribute('x', ox.toFixed(1));
          outEl.setAttribute('y', oy.toFixed(1));
          outEl.setAttribute('opacity', (emergeT * inferAlpha).toFixed(3));
        } else {
          outEl.textContent = '';
        }
      }
    }

    // 6) 第 6 / 7 章建筑立面投影与电力/液冷实景标注
    const macroAlpha = smoothstep(0.70, 0.73, p) * (1.0 - smoothstep(0.915, 0.94, p));
    gMacro.setAttribute('opacity', String(macroAlpha.toFixed(3)));
    if (macroAlpha > 0.01) {
      if (p < 0.805 && anchors.hgxGb200) {
        const pts = anchors.hgxGb200.trayCorners.map((c) => project(c, camera, width, height));
        macroBox.setAttribute('points', pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '));
        macroBox.setAttribute('opacity', '0.52');
        tagPower.g.setAttribute('opacity', '0');
        tagCoolant.g.setAttribute('opacity', '0');
        tagBackplane.g.setAttribute('opacity', '0');
      } else if (anchors.nvl72) {
        const rPts = [
          anchors.nvl72.rackTopLeft,
          anchors.nvl72.rackTopRight,
          anchors.nvl72.rackBotRight,
          anchors.nvl72.rackBotLeft,
        ].map((c) => project(c, camera, width, height));
        macroBox.setAttribute('points', rPts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '));
        const rackTagsAlpha = smoothstep(0.815, 0.84, p) * (1.0 - smoothstep(0.895, 0.918, p));
        macroBox.setAttribute('opacity', String((rackTagsAlpha * 0.45).toFixed(3)));

        const placeTag = (tag, worldPt, dx) => {
          const pt = project(worldPt, camera, width, height);
          const vis = pt.visible && pt.x > 60 && pt.x < width - 160 && pt.y > 60 && pt.y < height - 80;
          tag.g.setAttribute('opacity', vis ? rackTagsAlpha.toFixed(3) : '0');
          if (vis) {
            const x2 = pt.x + dx;
            tag.dot.setAttribute('cx', pt.x.toFixed(1));
            tag.dot.setAttribute('cy', pt.y.toFixed(1));
            tag.line.setAttribute('x1', pt.x.toFixed(1));
            tag.line.setAttribute('y1', pt.y.toFixed(1));
            tag.line.setAttribute('x2', x2.toFixed(1));
            tag.line.setAttribute('y2', pt.y.toFixed(1));
            tag.label.setAttribute('x', (dx > 0 ? x2 + 8 : x2 - 8).toFixed(1));
            tag.label.setAttribute('y', (pt.y + 4).toFixed(1));
            tag.label.setAttribute('text-anchor', dx > 0 ? 'start' : 'end');
          }
        };
        placeTag(tagPower, anchors.nvl72.powerBus, -44);
        placeTag(tagCoolant, anchors.nvl72.coolantManifold, 44);
        placeTag(tagBackplane, anchors.nvl72.backplaneCenter, 42);
      }
    }
  }

  return { setSize, update };
}
