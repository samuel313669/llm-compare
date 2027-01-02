/**
 * Stage 1: Map Presets Generator
 *
 * Provides:
 * - 'default': Central nest, 3 abundant green food piles at varied locations,
 *              and natural rock formations offering interesting routing dynamics.
 * - 'maze':    "迷宫寻食" preset with structured stone corridors, dual-route passages,
 *              and abundant food treasures waiting to be discovered.
 */

function paintRockSegment(world, x0, y0, x1, y1, thickness) {
  world.applyBrushStroke('wall', x0, y0, x1, y1, thickness);
}

function paintOrganicRockCluster(world, blobs) {
  for (let i = 0; i < blobs.length; i++) {
    const [x, y, r] = blobs[i];
    world.paintObstacle(x, y, r);
  }
}

function loadDefaultMap(world) {
  world.clearAll();
  const w = world.width;
  const h = world.height;

  // Central nest
  world.setNest(Math.round(w * 0.5), Math.round(h * 0.5), 16);

  // 3 distinct lush food piles at varied directions & distances
  // 1) Upper-left rich meadow cluster (medium distance)
  const f1x = Math.round(w * 0.17);
  const f1y = Math.round(h * 0.23);
  world.paintFood(f1x, f1y, 20, world.maxFoodPerCell);
  world.paintFood(f1x + 12, f1y + 8, 13, world.maxFoodPerCell);

  // 2) Upper-right elevated bounty (closer/faster discovery -> early highway!)
  const f2x = Math.round(w * 0.81);
  const f2y = Math.round(h * 0.27);
  world.paintFood(f2x, f2y, 18, world.maxFoodPerCell);
  world.paintFood(f2x - 10, f2y + 9, 12, world.maxFoodPerCell);

  // 3) Lower-center-right abundant garden (partially shielded by rock ridge)
  const f3x = Math.round(w * 0.66);
  const f3y = Math.round(h * 0.81);
  world.paintFood(f3x, f3y, 21, world.maxFoodPerCell);
  world.paintFood(f3x - 13, f3y - 6, 13, world.maxFoodPerCell);

  // Initial natural rock formations (interesting partial barriers without sealing paths)
  // Rock ridge between nest and upper-left pile (encourages curved detour)
  paintOrganicRockCluster(world, [
    [w * 0.34, h * 0.34, 9],
    [w * 0.36, h * 0.38, 10],
    [w * 0.33, h * 0.42, 8],
  ]);

  // Curved slate outcrop south-east of nest (splits route toward lower food pile)
  paintOrganicRockCluster(world, [
    [w * 0.54, h * 0.67, 8],
    [w * 0.58, h * 0.65, 9],
    [w * 0.62, h * 0.66, 8],
  ]);

  // Small stone boulder west-southwest (creates intriguing terrain contour)
  paintOrganicRockCluster(world, [
    [w * 0.26, h * 0.69, 9],
    [w * 0.30, h * 0.72, 11],
    [w * 0.34, h * 0.70, 7],
  ]);

  // Subtle eastern pillar between upper-right food and center
  paintOrganicRockCluster(world, [
    [w * 0.69, h * 0.42, 7],
    [w * 0.72, h * 0.45, 8],
  ]);

  world.initialFood = world.totalFood;
  return {
    id: 'default',
    name: '经典三堆觅食',
    foodClusters: [
      { x: f1x, y: f1y },
      { x: f2x, y: f2y },
      { x: f3x, y: f3y },
    ],
  };
}

function loadMazeMap(world) {
  world.clearAll();
  const w = world.width;
  const h = world.height;

  // Place nest in left-center sanctuary chamber
  const nestX = Math.round(w * 0.14);
  const nestY = Math.round(h * 0.50);
  world.setNest(nestX, nestY, 15);

  const wallT = 6;

  // Outer frame margin walls (keeps maze corridors crisp)
  paintRockSegment(world, 6, 6, w - 7, 6, 4);
  paintRockSegment(world, 6, h - 7, w - 7, h - 7, 4);
  paintRockSegment(world, 6, 6, 6, h - 7, 4);
  paintRockSegment(world, w - 7, 6, w - 7, h - 7, 4);

  // Vertical baffle 1 (x = 0.30 w): Wide upper & lower corridor gates
  const x1 = Math.round(w * 0.30);
  paintRockSegment(world, x1, 10, x1, Math.round(h * 0.12), wallT);
  paintRockSegment(world, x1, Math.round(h * 0.34), x1, Math.round(h * 0.66), wallT);
  paintRockSegment(world, x1, Math.round(h * 0.88), x1, h - 10, wallT);

  // Vertical baffle 2 (x = 0.52 w): Center gate creating an unmistakable S-curve maze
  const x2 = Math.round(w * 0.52);
  paintRockSegment(world, x2, 10, x2, Math.round(h * 0.37), wallT);
  paintRockSegment(world, x2, Math.round(h * 0.63), x2, h - 10, wallT);

  // Horizontal guide spurs inside middle zone (guide flow toward center gate rather than trapping)
  paintRockSegment(world, Math.round(w * 0.37), Math.round(h * 0.26), Math.round(w * 0.45), Math.round(h * 0.26), wallT - 1);
  paintRockSegment(world, Math.round(w * 0.37), Math.round(h * 0.74), Math.round(w * 0.45), Math.round(h * 0.74), wallT - 1);

  // Vertical baffle 3 (x = 0.72 w): Upper and lower gates into the far treasure chamber
  const x3 = Math.round(w * 0.72);
  paintRockSegment(world, x3, Math.round(h * 0.28), x3, Math.round(h * 0.72), wallT);

  // Food treasures:
  // Main rich treasure in far right chamber
  const t1x = Math.round(w * 0.86);
  const t1y = Math.round(h * 0.50);
  world.paintFood(t1x, t1y, 24, world.maxFoodPerCell);

  // Secondary closer caches in upper-mid & lower-mid chambers so ants establish cascading trails
  const t2x = Math.round(w * 0.43);
  const t2y = Math.round(h * 0.13);
  world.paintFood(t2x, t2y, 13, world.maxFoodPerCell);

  const t3x = Math.round(w * 0.62);
  const t3y = Math.round(h * 0.80);
  world.paintFood(t3x, t3y, 16, world.maxFoodPerCell);

  world.initialFood = world.totalFood;
  return {
    id: 'maze',
    name: '迷宫寻食',
    foodClusters: [
      { x: t1x, y: t1y },
      { x: t2x, y: t2y },
      { x: t3x, y: t3y },
    ],
  };
}

const MAP_PRESETS = {
  default: loadDefaultMap,
  maze: loadMazeMap,
};

function loadMapPreset(world, presetId = 'default') {
  const loader = MAP_PRESETS[presetId] || loadDefaultMap;
  return loader(world);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    loadDefaultMap,
    loadMazeMap,
    loadMapPreset,
    MAP_PRESETS,
  };
}
