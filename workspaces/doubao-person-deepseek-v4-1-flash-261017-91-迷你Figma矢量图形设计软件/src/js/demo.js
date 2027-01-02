/* =========================================================================
 * MiniFigma · demo — built-in showcase poster (fully editable model nodes)
 * ========================================================================= */
function demoTextIn(text, cx, cy, props = {}) {
  const n = makeText(text, 0, 0, props);
  n.x = round(cx - n.w / 2, 2);
  n.y = round(cy - n.h / 2, 2);
  return n;
}
function buildDemoDoc() {
  doc = { nodes: [] };
  reindex();

  const f = makeFrame(0, 0, 960, 680, {
    name: '开屏海报 · 曲线之间',
    fill: solid('#f4efe7'),
    shadow: { enabled: true, x: 0, y: 26, blur: 64, color: '#000000', opacity: 0.5 }
  });
  const C = f.children;

  /* ---------- subtle backdrop accents ---------- */
  C.push(makeEllipse(636, 14, 420, 420, {
    name: '装饰 · 背景细环', fill: null, locked: true,
    stroke: { color: '#e6decf', width: 1.5, style: 'solid' }
  }));
  C.push(makeEllipse(-130, 450, 360, 360, {
    name: '装饰 · 左下光晕', fill: solid('#ece4d4', 0.55), locked: true
  }));

  /* ---------- header row ---------- */
  C.push(makeRect(56, 50, 220, 38, {
    name: '渐变徽章', radius: 19, fill: linear([{ color: '#6c5ce7' }, { color: '#ff6b9a' }], 0),
    shadow: { enabled: true, x: 0, y: 9, blur: 20, color: '#6c5ce7', opacity: 0.34 }
  }));
  C.push(demoTextIn('DESIGN WEEK · 2026', 166, 69.5, {
    name: '徽章文字', fontSize: 12.5, fontWeight: 800, letterSpacing: 1.4, fill: solid('#ffffff')
  }));
  C.push(makeEllipse(294, 65, 7, 7, { name: '装饰 · 圆点', fill: solid('#ff6b5e') }));
  C.push(makeText('MINI FIGMA / VOL.01', 310, 60, {
    name: '期刊号', fontSize: 12, fontWeight: 700, letterSpacing: 2.1, fill: solid('#8a7f72')
  }));

  /* ---------- headline block ---------- */
  C.push(makeStar(500, 108, 28, 28, {
    name: '装饰 · 四角星', points: 4, innerRatio: 0.2, rotation: 12, fill: solid('#ffb35c')
  }));
  C.push(makeText('曲线之间', 50, 122, {
    name: '主标题 · 曲线之间', fontSize: 94, fontWeight: 800, lineHeight: 1.08,
    letterSpacing: -1.5, fill: solid('#16171c')
  }));
  C.push(makeText('自有天地', 50, 231, {
    name: '主标题 · 自有天地', fontSize: 94, fontWeight: 800, lineHeight: 1.08,
    letterSpacing: -1.5, fill: linear([{ color: '#6c5ce7' }, { color: '#ff6b9a' }, { color: '#ff9f43' }], 8)
  }));
  C.push(makeText('VECTOR PLAYGROUND — FORM, MOTION & FEELING', 58, 356, {
    name: '英文副标题', fontSize: 13.5, fontWeight: 700, letterSpacing: 2.0, fill: solid('#7c7062')
  }));
  C.push(makeText('在无限画布上，用钢笔与曲率勾勒灵感。', 58, 384, {
    name: '中文说明', fontSize: 17, fontWeight: 500, fill: solid('#7c7062')
  }));
  C.push(makeLine(58, 430, 148, 430, {
    name: '装饰 · 短横线', stroke: { color: '#16171c', width: 3.5, style: 'solid' }
  }));
  C.push(makeEllipse(164, 426.5, 7, 7, { name: '装饰 · 彩点 1', fill: solid('#6c5ce7') }));
  C.push(makeEllipse(179, 426.5, 7, 7, { name: '装饰 · 彩点 2', fill: solid('#ff6b9a') }));
  C.push(makeEllipse(194, 426.5, 7, 7, { name: '装饰 · 彩点 3', fill: solid('#ffb35c') }));
  C.push(makeText('SCROLL  ·  ZOOM  ·  CREATE', 58, 464, {
    name: '底部提示', fontSize: 11, fontWeight: 700, letterSpacing: 2.4, fill: solid('#b3a797')
  }));

  /* ---------- hero composition ---------- */
  C.push(makeEllipse(596, 64, 296, 296, {
    name: '渐变主圆', fill: linear([{ color: '#6c5ce7' }, { color: '#ff6b9a' }, { color: '#ffb35c' }], 135),
    shadow: { enabled: true, x: 0, y: 26, blur: 44, color: '#6c5ce7', opacity: 0.36 }
  }));
  C.push(makeEllipse(666, 134, 156, 156, {
    name: '装饰 · 白色内环', fill: null, opacity: 0.42,
    stroke: { color: '#ffffff', width: 10, style: 'solid' }
  }));
  C.push(makeEllipse(642, 106, 30, 30, {
    name: '装饰 · 高光', fill: solid('#ffffff', 0.32)
  }));
  C.push(makeStar(838, 54, 46, 46, {
    name: '装饰 · 渐变星芒', points: 4, innerRatio: 0.2, rotation: 12,
    fill: linear([{ color: '#fffdf5' }, { color: '#ffe2a6' }], 135),
    shadow: { enabled: true, x: 0, y: 8, blur: 14, color: '#16171c', opacity: 0.18 }
  }));
  C.push(makeRect(548, 66, 92, 28, {
    name: '标签 · PEN TOOL', radius: 14, fill: solid('#ffffff'),
    shadow: { enabled: true, x: 0, y: 8, blur: 18, color: '#16171c', opacity: 0.16 }
  }));
  C.push(demoTextIn('PEN TOOL', 594, 80.5, {
    name: '标签文字', fontSize: 10.5, fontWeight: 800, letterSpacing: 1.5, fill: solid('#16171c')
  }));

  /* dark Bézier card (group) */
  const darkChildren = [
    makeRect(0, 0, 196, 236, {
      name: '卡片底', radius: 26, fill: solid('#171923'),
      shadow: { enabled: true, x: 0, y: 22, blur: 38, color: '#121218', opacity: 0.42 }
    }),
    makeEllipse(146, 24, 26, 26, { name: '卡片光点', fill: linear([{ color: '#ff6b9a' }, { color: '#ffb35c' }], 135) }),
    makeText('01', 19, 14, {
      name: '序号', fontSize: 54, fontWeight: 800, letterSpacing: -1,
      fill: linear([{ color: '#ffb35c' }, { color: '#ff6b9a' }], 135)
    }),
    makeLine(22, 108, 66, 108, { name: '卡片短线', stroke: { color: '#ffb35c', width: 3, style: 'solid' } }),
    makeText('BÉZIER', 20, 120, { name: '卡片标题', fontSize: 23, fontWeight: 800, letterSpacing: 1.8, fill: solid('#ffffff') }),
    makeText('CURVES', 20, 151, { name: '卡片副标', fontSize: 13, fontWeight: 600, letterSpacing: 3.2, fill: solid('#ffb35c') }),
    makeText('钢笔 · 节点 · 曲率', 20, 196, { name: '卡片说明', fontSize: 13, fontWeight: 500, fill: solid('#a7aebc') })
  ];
  C.push(makeGroup(darkChildren, { name: '暗色卡片 · Bézier', x: 556, y: 262, w: 196, h: 236, rotation: -6 }));

  /* white typography card (group) */
  const whiteChildren = [
    makeRect(0, 0, 172, 122, {
      name: '卡片底', radius: 22, fill: solid('#ffffff'),
      shadow: { enabled: true, x: 0, y: 18, blur: 32, color: '#16171c', opacity: 0.22 }
    }),
    makeEllipse(16, 16, 34, 34, { name: '徽标圆', fill: linear([{ color: '#6c5ce7' }, { color: '#ff6b9a' }], 135) }),
    makeText('Aa', 60, 8, { name: '字体展示', fontSize: 42, fontWeight: 800, fill: solid('#16171c') }),
    makeText('Fluid Type', 18, 67, { name: '卡片标签', fontSize: 12.5, fontWeight: 700, letterSpacing: 0.6, fill: solid('#7c7062') }),
    makeRect(18, 92, 84, 6, { name: '进度条 1', radius: 3, fill: solid('#e9e2d6') }),
    makeRect(110, 92, 34, 6, { name: '进度条 2', radius: 3, fill: linear([{ color: '#6c5ce7' }, { color: '#ff6b9a' }], 0) })
  ];
  C.push(makeGroup(whiteChildren, { name: '白色卡片 · Typography', x: 762, y: 292, w: 172, h: 122, rotation: 8 }));

  C.push(makeEllipse(782, 468, 16, 16, { name: '装饰 · 紫色圆点', fill: solid('#6c5ce7') }));
  C.push(makeEllipse(526, 498, 10, 10, { name: '装饰 · 橙色圆点', fill: solid('#ffb35c') }));

  /* ---------- bezier waves ---------- */
  C.push(makePathNode([
    { x: 0, y: 556, outX: 130, outY: 506 },
    { x: 340, y: 548, inX: 210, inY: 512, outX: 470, outY: 582 },
    { x: 660, y: 566, inX: 530, inY: 538, outX: 770, outY: 592 },
    { x: 960, y: 530, inX: 820, inY: 530 },
    { x: 960, y: 680 },
    { x: 0, y: 680 }
  ], true, {
    name: '波浪 · 渐变底浪',
    fill: linear([{ color: '#14152b' }, { color: '#2a2a72' }, { color: '#6a3aa8' }], 20),
    stroke: null
  }));

  C.push(makePathNode([
    { x: 0, y: 544, outX: 130, outY: 494 },
    { x: 340, y: 536, inX: 210, inY: 500, outX: 470, outY: 570 },
    { x: 660, y: 554, inX: 530, inY: 526, outX: 770, outY: 580 },
    { x: 960, y: 518, inX: 820, inY: 518 }
  ], false, {
    name: '波浪 · 贝塞尔曲线',
    fill: null, stroke: { color: '#ff6b5e', width: 5, style: 'solid' },
    shadow: { enabled: true, x: 0, y: 4, blur: 10, color: '#ff6b5e', opacity: 0.25 }
  }));

  /* ---------- footer on the wave ---------- */
  C.push(makeText('INFINITE CANVAS · PEN BEZIER · SMART GUIDES', 56, 631, {
    name: '页脚英文', fontSize: 12.5, fontWeight: 700, letterSpacing: 1.9, fill: solid('#ffffff'), opacity: 0.94
  }));
  const footR = makeText('双击波浪曲线 · 编辑贝塞尔节点', 0, 630, {
    name: '页脚中文', fontSize: 12.5, fontWeight: 600, fill: solid('#ffffff'), opacity: 0.8
  });
  footR.x = round(904 - footR.w, 2);
  C.push(footR);

  doc.nodes.push(f);
  reindex();
  return doc;
}