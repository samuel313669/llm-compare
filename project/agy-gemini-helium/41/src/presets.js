(function attachFourierPresets(globalObj) {
  'use strict';

  const EPS = 1e-6;
  const TAU = Math.PI * 2;

  function point(x, y) {
    return { x, y };
  }

  function pointsClose(a, b, eps = EPS) {
    return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
  }

  function sampleCubicBezier(p0, p1, p2, p3, steps) {
    const count = Math.max(1, Math.round(steps));
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const w0 = mt2 * mt;
      const w1 = 3 * mt2 * t;
      const w2 = 3 * mt * t2;
      const w3 = t2 * t;
      pts.push({
        x: w0 * p0.x + w1 * p1.x + w2 * p2.x + w3 * p3.x,
        y: w0 * p0.y + w1 * p1.y + w2 * p2.y + w3 * p3.y,
      });
    }
    return pts;
  }

  function sampleQuadraticBezier(p0, p1, p2, steps) {
    const count = Math.max(1, Math.round(steps));
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const mt = 1 - t;
      const w0 = mt * mt;
      const w1 = 2 * mt * t;
      const w2 = t * t;
      pts.push({
        x: w0 * p0.x + w1 * p1.x + w2 * p2.x,
        y: w0 * p0.y + w1 * p1.y + w2 * p2.y,
      });
    }
    return pts;
  }

  function sampleLine(p0, p1, steps) {
    const count = Math.max(1, Math.round(steps));
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      pts.push({
        x: p0.x + (p1.x - p0.x) * t,
        y: p0.y + (p1.y - p0.y) * t,
      });
    }
    return pts;
  }

  function appendSegment(out, pts) {
    if (!pts || pts.length === 0) return out;
    let startIndex = 0;
    if (out.length > 0 && pointsClose(out[out.length - 1], pts[0])) {
      startIndex = 1;
    }
    for (let i = startIndex; i < pts.length; i++) {
      out.push({ x: pts[i].x, y: pts[i].y });
    }
    return out;
  }

  function closeContour(out) {
    while (out.length > 1 && pointsClose(out[out.length - 1], out[0])) {
      out.pop();
    }
    return out;
  }

  function samplePolygon(vertices, stepsPerEdge) {
    const out = [];
    const n = vertices.length;
    if (n === 0) return out;
    for (let i = 0; i < n; i++) {
      const a = vertices[i];
      const b = vertices[(i + 1) % n];
      appendSegment(out, sampleLine(a, b, stepsPerEdge));
    }
    return closeContour(out);
  }

  function sampleEllipseArc(cx, cy, rx, ry, rotation, startAngle, endAngle, steps) {
    const count = Math.max(1, Math.round(steps));
    const cosR = Math.cos(rotation);
    const sinR = Math.sin(rotation);
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const t = startAngle + ((endAngle - startAngle) * i) / count;
      const lx = rx * Math.cos(t);
      const ly = ry * Math.sin(t);
      pts.push({
        x: cx + lx * cosR - ly * sinR,
        y: cy + lx * sinR + ly * cosR,
      });
    }
    return pts;
  }

  /**
   * Classic parametric heart curve oriented right-side up in Canvas (+Y down):
   * top twin lobes at negative y, pointed bottom tip at positive y.
   */
  function generateHeart() {
    const count = 240;
    const scale = 8;
    const pts = [];
    for (let i = 0; i < count; i++) {
      const t = (i / count) * TAU;
      const sinT = Math.sin(t);
      const x = scale * 16 * sinT * sinT * sinT;
      const y = -scale * (
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      );
      pts.push({ x, y });
    }
    return pts;
  }

  /**
   * Crisp regular five-pointed star (exact pentagram chord ratio)
   * with its single apex pointing straight up at angle -pi/2.
   */
  function generateStar() {
    const outerRadius = 135;
    const innerRadius = outerRadius * (Math.sin(Math.PI / 10) / Math.sin((3 * Math.PI) / 10));
    const vertices = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      vertices.push({
        x: r * Math.cos(angle),
        y: r * Math.sin(angle),
      });
    }
    return samplePolygon(vertices, 24);
  }

  /**
   * Single continuous non-self-intersecting eighth note outline (+Y down).
   * The vertical stem right edge meets the tilted notehead at its exact tangent
   * point, and the left edge intersects the upper ellipse arc analytically.
   */
  function generateNote() {
    const cx = -36;
    const cy = 104;
    const rx = 48;
    const ry = 33;
    const tilt = -0.40; // Counter-clockwise tilt lifts the right side in +Y down coordinates

    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const a = rx * cosT;
    const b = ry * sinT;
    const xAmp = Math.hypot(a, b);
    const alpha = Math.atan2(b, a);
    const tRight = -alpha;

    const evalEllipse = (t) => {
      const lx = rx * Math.cos(t);
      const ly = ry * Math.sin(t);
      return {
        x: cx + lx * cosT - ly * sinT,
        y: cy + lx * sinT + ly * cosT,
      };
    };

    const rightTangent = evalEllipse(tRight);
    const stemRight = rightTangent.x;
    const stemWidth = 17;
    const stemLeft = stemRight - stemWidth;
    const stemTop = -148;
    const capRadius = 3;

    const ratio = Math.max(-1, Math.min(1, (stemLeft - cx) / xAmp));
    const delta = Math.acos(ratio);
    const tTopLeft = tRight - delta + TAU;
    const leftJoin = evalEllipse(tTopLeft);

    const out = [];

    // Rounded top cap across stem top (clockwise)
    appendSegment(out, sampleQuadraticBezier(
      point(stemLeft, stemTop + capRadius),
      point(stemLeft, stemTop),
      point(stemLeft + capRadius, stemTop),
      6
    ));
    appendSegment(out, sampleLine(
      point(stemLeft + capRadius, stemTop),
      point(stemRight - 1.5, stemTop),
      6
    ));
    appendSegment(out, sampleQuadraticBezier(
      point(stemRight - 1.5, stemTop),
      point(stemRight, stemTop),
      point(stemRight, stemTop + 3.5),
      5
    ));

    // Sweeping outer edge of the eighth-note flag (strictly to the right of stemRight)
    const flagOuterMid = point(stemRight + 86, -14);
    const flagTip = point(stemRight + 46, 54);
    appendSegment(out, sampleCubicBezier(
      point(stemRight, stemTop + 3.5),
      point(stemRight + 10, -110),
      point(stemRight + 92, -84),
      flagOuterMid,
      36
    ));
    appendSegment(out, sampleCubicBezier(
      flagOuterMid,
      point(stemRight + 82, 16),
      point(stemRight + 64, 40),
      flagTip,
      20
    ));

    // Sweeping inner return edge of the flag back to the stem right side
    const flagInnerMid = point(stemRight + 60, -32);
    const flagJoin = point(stemRight, -94);
    appendSegment(out, sampleCubicBezier(
      flagTip,
      point(stemRight + 60, 26),
      point(stemRight + 66, -4),
      flagInnerMid,
      20
    ));
    appendSegment(out, sampleCubicBezier(
      flagInnerMid,
      point(stemRight + 53, -64),
      point(stemRight + 28, -80),
      flagJoin,
      26
    ));

    // Stem right edge straight down to exact notehead tangent
    appendSegment(out, sampleLine(flagJoin, rightTangent, 34));

    // Tilted oval notehead around bottom -> left -> top-left to exact stem left join
    appendSegment(out, sampleEllipseArc(cx, cy, rx, ry, tilt, tRight, tTopLeft, 88));

    // Stem left edge straight back up to top-left cap start
    appendSegment(out, sampleLine(leftJoin, point(stemLeft, stemTop + capRadius), 42));

    return closeContour(out);
  }

  /**
   * Single continuous non-self-intersecting calligraphic Greek pi outline (+Y down).
   * Traced clockwise around the drooping left serif, slightly arched crossbar,
   * curled right foot, inner arch gap, and slightly flared left foot.
   */
  function generatePi() {
    const out = [];

    const leftSerifStart = point(-126, -42);

    // Drooping left serif curving up into the horizontal top crossbar
    appendSegment(out, sampleCubicBezier(
      leftSerifStart,
      point(-118, -86),
      point(-90, -104),
      point(-44, -104),
      20
    ));

    // Gently sweeping top edge of crossbar
    appendSegment(out, sampleCubicBezier(
      point(-44, -104),
      point(16, -104),
      point(72, -105),
      point(120, -106),
      24
    ));

    // Crisp rounded right tip cap
    appendSegment(out, sampleCubicBezier(
      point(120, -106),
      point(132, -106),
      point(132, -74),
      point(118, -74),
      12
    ));

    // Underside of right overhang
    appendSegment(out, sampleLine(point(118, -74), point(62, -74), 12));

    // Right leg outer edge descending and flaring gracefully outward
    appendSegment(out, sampleCubicBezier(
      point(62, -74),
      point(56, -38),
      point(54, 18),
      point(62, 62),
      22
    ));

    // Right foot curled tip sweeping outward, up, and under
    appendSegment(out, sampleCubicBezier(
      point(62, 62),
      point(66, 86),
      point(78, 92),
      point(92, 82),
      14
    ));
    appendSegment(out, sampleCubicBezier(
      point(92, 82),
      point(102, 74),
      point(112, 84),
      point(102, 98),
      12
    ));
    appendSegment(out, sampleCubicBezier(
      point(102, 98),
      point(88, 120),
      point(48, 122),
      point(34, 96),
      16
    ));

    // Right leg inner edge ascending back to crossbar underside
    appendSegment(out, sampleCubicBezier(
      point(34, 96),
      point(24, 72),
      point(24, 0),
      point(28, -74),
      24
    ));

    // Underside of crossbar between both legs
    appendSegment(out, sampleLine(point(28, -74), point(-24, -74), 12));

    // Left leg inner edge bowing gently left as it descends
    appendSegment(out, sampleCubicBezier(
      point(-24, -74),
      point(-28, -10),
      point(-36, 52),
      point(-48, 96),
      24
    ));

    // Rounded left leg foot
    appendSegment(out, sampleCubicBezier(
      point(-48, 96),
      point(-56, 118),
      point(-88, 118),
      point(-88, 92),
      16
    ));

    // Left leg outer edge ascending cleanly back to overhang underside
    appendSegment(out, sampleCubicBezier(
      point(-88, 92),
      point(-88, 66),
      point(-64, 16),
      point(-56, -74),
      24
    ));

    // Left overhang underside curving down into the drooping left serif tip
    appendSegment(out, sampleCubicBezier(
      point(-56, -74),
      point(-82, -74),
      point(-96, -68),
      point(-106, -42),
      16
    ));
    appendSegment(out, sampleCubicBezier(
      point(-106, -42),
      point(-110, -30),
      point(-128, -30),
      leftSerifStart,
      10
    ));

    return closeContour(out);
  }

  /**
   * Classic horizontal Bernoulli lemniscate (symmetric figure-8).
   */
  function generateInfinity() {
    const count = 220;
    const a = 148;
    const pts = [];
    for (let i = 0; i < count; i++) {
      const t = (i / count) * TAU;
      const sinT = Math.sin(t);
      const cosT = Math.cos(t);
      const denom = 1 + sinT * sinT;
      pts.push({
        x: (a * cosT) / denom,
        y: (a * sinT * cosT) / denom,
      });
    }
    return pts;
  }

  const PRESET_LIST = [
    { id: 'heart', label: '爱心', subtitle: 'Heart Curve', defaultHarmonics: 48, description: '心形参数曲线' },
    { id: 'star', label: '五角星', subtitle: 'Pentagram Star', defaultHarmonics: 60, description: '锐角正五角星' },
    { id: 'note', label: '音符', subtitle: 'Eighth Note', defaultHarmonics: 80, description: '八分音符轮廓' },
    { id: 'pi', label: 'π 符号', subtitle: 'Greek Pi', defaultHarmonics: 85, description: '经典数学常数 π' },
    { id: 'infinity', label: '∞ 无穷', subtitle: 'Lemniscate', defaultHarmonics: 36, description: '伯努利双纽线' },
  ];

  const GENERATORS = {
    heart: generateHeart,
    star: generateStar,
    note: generateNote,
    pi: generatePi,
    infinity: generateInfinity,
  };

  const PRESET_MAP = Object.create(null);
  for (let i = 0; i < PRESET_LIST.length; i++) {
    PRESET_MAP[PRESET_LIST[i].id] = PRESET_LIST[i];
  }

  function get(id) {
    const meta = PRESET_MAP[id];
    const generator = GENERATORS[id];
    if (!meta || !generator) return null;
    return {
      id: meta.id,
      label: meta.label,
      subtitle: meta.subtitle,
      defaultHarmonics: meta.defaultHarmonics,
      description: meta.description,
      points: generator(),
    };
  }

  function getDefault() {
    return get('heart');
  }

  globalObj.FourierPresets = {
    list: PRESET_LIST.map((item) => ({ ...item })),
    generators: { ...GENERATORS },
    generateHeart,
    generateStar,
    generateNote,
    generatePi,
    generateInfinity,
    get,
    getDefault,
  };
})(globalThis);
