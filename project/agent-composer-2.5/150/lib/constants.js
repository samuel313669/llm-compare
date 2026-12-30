export const WORLD_W = 12.0;
export const WORLD_H = 8.0;
export const RES = 0.08;
export const GW = Math.round(WORLD_W / RES);
export const GH = Math.round(WORLD_H / RES);
export const GSIZE = GW * GH;

export const ROBOT_R = 0.175;
export const BRUSH_R = 0.165;
export const INFLATE_HARD_R = 0.215;
export const INFLATE_SOFT_R = 0.36;

export const L_FREE = -0.45;
export const L_OCC = 0.95;
export const L_MIN = -4.2;
export const L_MAX = 4.2;

export const STATES = [
  "WALL FOLLOW",
  "FRONTIER",
  "ZIGZAG",
  "REPLAN",
  "RETURNING",
  "CHARGING",
  "DONE",
];

export function buildCircleOffsets(radiusM) {
  const cr = Math.ceil(radiusM / RES);
  const list = [];
  for (let dy = -cr; dy <= cr; dy++) {
    for (let dx = -cr; dx <= cr; dx++) {
      const d = Math.hypot(dx * RES, dy * RES);
      if (d <= radiusM + 1e-6) list.push({ dx, dy, d });
    }
  }
  return list;
}

export const HARD_OFFSETS = buildCircleOffsets(INFLATE_HARD_R);
export const SOFT_OFFSETS = buildCircleOffsets(INFLATE_SOFT_R);

export function worldToGrid(wx, wy) {
  const gx = Math.floor(wx / RES);
  const gy = Math.floor(wy / RES);
  return [
    Math.max(0, Math.min(GW - 1, gx)),
    Math.max(0, Math.min(GH - 1, gy)),
  ];
}

export function gridToWorld(gx, gy) {
  return { x: (gx + 0.5) * RES, y: (gy + 0.5) * RES };
}

export function logOddsToProb(L) {
  return 1 - 1 / (1 + Math.exp(L));
}