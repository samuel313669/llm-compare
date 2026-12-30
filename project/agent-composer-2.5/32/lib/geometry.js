var TrafficLab = globalThis.TrafficLab;

TrafficLab.geom = {
  dirs: ['S', 'W', 'N', 'E'],
  dirVec: {
    N: { x: 0, y: 1 },
    E: { x: -1, y: 0 },
    S: { x: 0, y: -1 },
    W: { x: 1, y: 0 },
  },
  unitTowardIX(approach) {
    const d = TrafficLab.geom.dirVec[approach];
    const len = Math.hypot(d.x, d.y) || 1;
    return { x: d.x / len, y: d.y / len };
  },
  leftOf(d) {
    return { N: 'W', W: 'S', S: 'E', E: 'N' }[d];
  },
  rightOf(d) {
    return { N: 'E', E: 'S', S: 'W', W: 'N' }[d];
  },
  opposite(d) {
    return { N: 'S', S: 'N', E: 'W', W: 'E' }[d];
  },
  movementExitDir(approach, movement) {
    if (movement === 'straight') return TrafficLab.geom.opposite(approach);
    if (movement === 'left') return TrafficLab.geom.leftOf(approach);
    return TrafficLab.geom.rightOf(approach);
  },
  laneIndex(movement) {
    return { right: 0, straight: 1, left: 2 }[movement];
  },
  approachOffset(approach, laneIdx) {
    const half = (3 * TrafficLab.CONST.LANE_W) / 2 - TrafficLab.CONST.LANE_W / 2;
    const t = laneIdx * TrafficLab.CONST.LANE_W - half;
    const v = TrafficLab.geom.unitTowardIX(approach);
    const nx = -v.y;
    const ny = v.x;
    const base =
      approach === 'S'
        ? { x: 0, y: TrafficLab.CONST.IX_HALF + TrafficLab.CONST.ROAD_LEN }
        : approach === 'N'
          ? { x: 0, y: -(TrafficLab.CONST.IX_HALF + TrafficLab.CONST.ROAD_LEN) }
          : approach === 'E'
            ? { x: TrafficLab.CONST.IX_HALF + TrafficLab.CONST.ROAD_LEN, y: 0 }
            : { x: -(TrafficLab.CONST.IX_HALF + TrafficLab.CONST.ROAD_LEN), y: 0 };
    return { x: base.x + nx * t, y: base.y + ny * t };
  },
  laneHeading(approach) {
    const v = TrafficLab.geom.unitTowardIX(approach);
    return Math.atan2(v.y, v.x);
  },
  stopLineS() {
    return TrafficLab.CONST.ROAD_LEN - 14;
  },
  bezierQuadratic(p0, p1, p2, t) {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  },
  bezierTangent(p0, p1, p2, t) {
    const u = 1 - t;
    return {
      x: 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
      y: 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
    };
  },
  dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  },
  buildLanePath(approach, movement) {
    const laneIdx = TrafficLab.geom.laneIndex(movement);
    const outer = TrafficLab.geom.approachOffset(approach, laneIdx);
    const v = TrafficLab.geom.unitTowardIX(approach);
    const approachLen = TrafficLab.CONST.ROAD_LEN;
    const stopS = TrafficLab.geom.stopLineS();
    const p0 = { x: outer.x + v.x * stopS, y: outer.y + v.y * stopS };
    const exitDir = TrafficLab.geom.movementExitDir(approach, movement);
    const exitOuter = TrafficLab.geom.approachOffset(exitDir, laneIdx);
    const ev = TrafficLab.geom.unitTowardIX(exitDir);
    const p2 = {
      x: exitOuter.x + ev.x * (TrafficLab.CONST.ROAD_LEN - 24),
      y: exitOuter.y + ev.y * (TrafficLab.CONST.ROAD_LEN - 24),
    };
    const midApproach = { x: p0.x + v.x * TrafficLab.CONST.IX_HALF * 0.55, y: p0.y + v.y * TrafficLab.CONST.IX_HALF * 0.55 };
    const midExit = { x: p2.x - ev.x * TrafficLab.CONST.IX_HALF * 0.55, y: p2.y - ev.y * TrafficLab.CONST.IX_HALF * 0.55 };
    const p1 = { x: (midApproach.x + midExit.x) / 2, y: (midApproach.y + midExit.y) / 2 };
    const curveLen =
      Math.hypot(midApproach.x - p0.x, midApproach.y - p0.y) +
      Math.hypot(p2.x - midExit.x, p2.y - midExit.y) +
      Math.hypot(midExit.x - midApproach.x, midExit.y - midApproach.y) * 0.5;
    const totalLen = approachLen + curveLen;
    return {
      approach,
      movement,
      outer,
      start: outer,
      stopS,
      approachLen,
      bezier: { p0, p1, p2 },
      curveLen,
      totalLen,
      exitDir,
    };
  },
  pointOnPath(path, s) {
    const v = TrafficLab.geom.unitTowardIX(path.approach);
    if (s <= path.approachLen) {
      return {
        x: path.outer.x + v.x * s,
        y: path.outer.y + v.y * s,
        inCurve: false,
      };
    }
    const u = Math.min(1, (s - path.approachLen) / path.curveLen);
    const p = TrafficLab.geom.bezierQuadratic(path.bezier.p0, path.bezier.p1, path.bezier.p2, u);
    return { ...p, inCurve: true, curveT: u };
  },
  headingOnPath(path, s) {
    const v = TrafficLab.geom.unitTowardIX(path.approach);
    if (s < path.approachLen - 0.5) return Math.atan2(v.y, v.x);
    if (s <= path.approachLen) return Math.atan2(v.y, v.x);
    const u = Math.min(1, (s - path.approachLen) / path.curveLen);
    const tg = TrafficLab.geom.bezierTangent(path.bezier.p0, path.bezier.p1, path.bezier.p2, u);
    return Math.atan2(tg.y, tg.x);
  },
  allPaths() {
    const out = [];
    for (const d of TrafficLab.geom.dirs) {
      for (const m of ['right', 'straight', 'left']) {
        out.push(TrafficLab.geom.buildLanePath(d, m));
      }
    }
    return out;
  },
  signalCornerPositions() {
    return {
      S: { x: TrafficLab.CONST.IX_HALF + 36, y: TrafficLab.CONST.IX_HALF + 28 },
      N: { x: -(TrafficLab.CONST.IX_HALF + 36), y: -(TrafficLab.CONST.IX_HALF + 28) },
      E: { x: TrafficLab.CONST.IX_HALF + 28, y: -(TrafficLab.CONST.IX_HALF + 36) },
      W: { x: -(TrafficLab.CONST.IX_HALF + 28), y: TrafficLab.CONST.IX_HALF + 36 },
    };
  },
};