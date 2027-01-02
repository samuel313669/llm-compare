import * as THREE from 'three';
import { BRIDGE_CONFIG } from '../config.js';

/**
 * Rescales UV coordinates on ExtrudeGeometry so procedural painted-steel and
 * concrete maps tile at realistic architectural scale without micro-stretching.
 */
function _tower_rescaleUVs(geometry, uScale, vScale) {
  const uv = geometry.attributes.uv;
  if (!uv) return geometry;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
  return geometry;
}

/**
 * Enables shadow casting and receiving uniformly on structural meshes.
 */
function _tower_setShadows(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * Builds an authentic Golden Gate Art Deco cellular/fluted tower leg cross-section
 * as a 2D CCW polygon in (x, z_plan), symmetric in both axes so all 4 tower legs
 * share identical geometries without negative scaling.
 */
function _tower_createFlutedLegGeometry(hx, hz, height) {
  const q1 = [
    [hx, hz * 0.22],
    [hx * 0.85, hz * 0.22],
    [hx * 0.85, hz * 0.42],
    [hx * 0.96, hz * 0.42],
    [hx * 0.96, hz * 0.68],
    [hx * 0.72, hz * 0.68],
    [hx * 0.72, hz * 0.86],
    [hx * 0.40, hz * 0.86],
    [hx * 0.40, hz],
  ];

  const pts = [];
  // Right-upper quadrant (+X, +Y)
  for (let i = 0; i < q1.length; i++) {
    pts.push([q1[i][0], q1[i][1]]);
  }
  // Left-upper quadrant (-X, +Y)
  for (let i = q1.length - 1; i >= 0; i--) {
    pts.push([-q1[i][0], q1[i][1]]);
  }
  // Left-lower quadrant (-X, -Y)
  for (let i = 0; i < q1.length; i++) {
    pts.push([-q1[i][0], -q1[i][1]]);
  }
  // Right-lower quadrant (+X, -Y)
  for (let i = q1.length - 1; i >= 0; i--) {
    pts.push([q1[i][0], -q1[i][1]]);
  }

  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });

  // Map extruded +Z depth onto vertical +Y (y ∈ [0, height])
  geo.rotateX(-Math.PI / 2);
  _tower_rescaleUVs(geo, 0.14, 0.08);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a chamfered cutwater pier cross-section aligned with East-West strait tides,
 * extruded vertically from y = 0 to y = height.
 */
function _tower_createCutwaterGeometry(rx, rz, chamfer, height) {
  const sx = rx - chamfer;
  const tipZ = rz * 0.42;

  const shape = new THREE.Shape();
  shape.moveTo(rx, -tipZ);
  shape.lineTo(rx, tipZ);
  shape.lineTo(sx, rz);
  shape.lineTo(-sx, rz);
  shape.lineTo(-rx, tipZ);
  shape.lineTo(-rx, -tipZ);
  shape.lineTo(-sx, -rz);
  shape.lineTo(sx, -rz);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  _tower_rescaleUVs(geo, 0.06, 0.06);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an elongated stadium / chamfered-oval loop for the South Tower's iconic
 * marine ship-protection fender ring.
 */
function _tower_appendStadiumPath(path, rx, rz, straightHalfX, segs = 16, clockwise = false) {
  const endRx = Math.max(0.5, rx - straightHalfX);
  const pts = [];

  // Right semi-ellipse (+X end): -PI/2 -> +PI/2
  for (let i = 0; i <= segs; i++) {
    const a = -Math.PI * 0.5 + (Math.PI * i) / segs;
    pts.push([straightHalfX + Math.cos(a) * endRx, Math.sin(a) * rz]);
  }
  // Left semi-ellipse (-X end): +PI/2 -> +3*PI/2
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI * 0.5 + (Math.PI * i) / segs;
    pts.push([-straightHalfX + Math.cos(a) * endRx, Math.sin(a) * rz]);
  }

  if (clockwise) {
    pts.reverse();
  }

  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    path.lineTo(pts[i][0], pts[i][1]);
  }
  path.closePath();
}

/**
 * Builds a genuinely hollow stadium-oval concrete fender ring extruded vertically [0, height].
 */
function _tower_createFenderRingGeometry(outerRx, outerRz, innerRx, innerRz, straightHalfX, height) {
  const outer = new THREE.Shape();
  _tower_appendStadiumPath(outer, outerRx, outerRz, straightHalfX, 18, false);

  const hole = new THREE.Path();
  _tower_appendStadiumPath(hole, innerRx, innerRz, straightHalfX * 0.92, 18, true);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: height,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  _tower_rescaleUVs(geo, 0.05, 0.08);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the arched Art Deco cable saddle housing at each tower summit with a genuine
 * hollow cable tunnel centered at y = 0.95 (radius 0.62 > MAIN_CABLE_RADIUS 0.52).
 */
function _tower_createSaddleHoodGeometry(depthZ) {
  const outerR = 1.06;
  const innerR = 0.62;
  const wallH = 1.10;
  const tunnelCenterY = 0.95;

  // Counter-clockwise outer arch contour with clockwise inner semicircular cable tunnel
  const s = new THREE.Shape();
  s.moveTo(outerR, 0);
  s.lineTo(outerR, wallH);
  s.absarc(0, wallH, outerR, 0, Math.PI, false);
  s.lineTo(-outerR, 0);
  s.lineTo(-innerR, 0);
  s.lineTo(-innerR, tunnelCenterY);
  s.absarc(0, tunnelCenterY, innerR, Math.PI, 0, true);
  s.lineTo(innerR, 0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: depthZ,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 18,
  });
  geo.translate(0, 0, -depthZ * 0.5);
  _tower_rescaleUVs(geo, 0.25, 0.25);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the monumental Art Deco concrete under-deck arch spanning between the
 * flanking concrete end pylon bases at z = ±PYLON_Z.
 */
function _tower_createUnderDeckArchGeometry(halfSpanX, baseY, topY, archHalfW, archSpringY, archCrownY, depthZ) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfSpanX, baseY);
  shape.lineTo(-archHalfW, baseY);
  shape.lineTo(-archHalfW, archSpringY);

  // Smooth elliptical archway opening from left spring (-archHalfW) to right spring (+archHalfW)
  const archSegs = 22;
  const archRise = archCrownY - archSpringY;
  for (let i = 1; i <= archSegs; i++) {
    const t = i / archSegs;
    const angle = Math.PI * (1 - t); // PI -> 0
    const ax = Math.cos(angle) * archHalfW;
    const ay = archSpringY + Math.sin(angle) * archRise;
    shape.lineTo(ax, ay);
  }

  shape.lineTo(archHalfW, baseY);
  shape.lineTo(halfSpanX, baseY);
  shape.lineTo(halfSpanX, topY);
  shape.lineTo(-halfSpanX, topY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depthZ * 0.5);
  _tower_rescaleUVs(geo, 0.05, 0.05);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Batches an array of box transform descriptors `{ pos, scale, rot }` into one lean InstancedMesh.
 */
function _tower_createInstancedBoxes(unitBoxGeo, material, items, name, castShadow = true, receiveShadow = true) {
  const inst = new THREE.InstancedMesh(unitBoxGeo, material, items.length);
  inst.name = name;
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.pos[0], it.pos[1], it.pos[2]);
    dummy.scale.set(it.scale[0], it.scale[1], it.scale[2]);
    if (it.rot) {
      dummy.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
    } else {
      dummy.rotation.set(0, 0, 0);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

/**
 * Realistic FAA L-864 aviation obstruction beacon flash waveform (~32 flashes/min).
 * Returns [0, 1] pulse envelope with crisp warm swell, short peak hold, and smooth decay.
 */
function _tower_beaconEnvelope(elapsed, phaseOffset) {
  const period = 1.88;
  const u = (((elapsed / period) + phaseOffset) % 1 + 1) % 1;
  if (u < 0.14) {
    const t = u / 0.14;
    return t * t * (3 - 2 * t);
  }
  if (u < 0.36) {
    return 1.0;
  }
  if (u < 0.62) {
    const t = (u - 0.36) / 0.26;
    return 1.0 - t * t * (3 - 2 * t);
  }
  return 0.0;
}

/**
 * Builds the procedural Art Deco Golden Gate Bridge main towers, concrete piers,
 * South Tower ship-protection fender, concrete end pylons, cable anchorages,
 * summit aviation beacons, and nighttime architectural uplighting.
 *
 * @param {ReturnType<import('./materials.js').createBridgeMaterials>} materials
 */
export function createBridgeTowers(materials) {
  const {
    HALF_MAIN_SPAN,
    PYLON_Z,
    ANCHORAGE_Z,
    DECK_Y,
    TRUSS_DEPTH,
    CABLE_X,
    TOWER_TOP_Y,
    PIER_TOP_Y,
    PIER_BOTTOM_Y,
    PYLON_CABLE_Y,
    ANCHORAGE_Y,
  } = BRIDGE_CONFIG;

  const TRUSS_BOTTOM_Y = DECK_Y - TRUSS_DEPTH; // 29.3
  const group = new THREE.Group();
  group.name = 'GoldenGateTowers';

  // Shared unit primitives & reusable geometries (shared across North/South & Left/Right)
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

  // Per-tower beacon materials cloned from shared beaconEmissive for realistic slight phase offset
  const beaconMats = [
    materials.beaconEmissive.clone(),
    materials.beaconEmissive.clone(),
  ];

  // ---------------------------------------------------------------------------
  // 1. SHARED MAIN TOWER GEOMETRIES
  // ---------------------------------------------------------------------------
  // 5 Art Deco stepped leg tiers (Base pier-to-deck tier + 4 progressive above-deck setbacks).
  // Inner face stays >= 5.75 (clearing ROAD_WIDTH/2 = 5.60 cleanly); summit centers strictly at CABLE_X = 7.40.
  const tierSpecs = [
    { y0: 7.4,  y1: 35.4, xMid: 7.65, hx: 1.90, hz: 4.60 }, // Base tier (pier to lower deck collar)
    { y0: 35.4, y1: 56.2, xMid: 7.55, hx: 1.70, hz: 3.90 }, // Above-deck Tier 1
    { y0: 56.2, y1: 75.3, xMid: 7.50, hx: 1.55, hz: 3.25 }, // Above-deck Tier 2
    { y0: 75.3, y1: 93.1, xMid: 7.45, hx: 1.40, hz: 2.60 }, // Above-deck Tier 3
    { y0: 93.1, y1: 111.6, xMid: 7.40, hx: 1.25, hz: 2.00 }, // Above-deck Tier 4 (summit shaft)
  ];

  const tierGeos = tierSpecs.map((t) => ({
    shaft: _tower_createFlutedLegGeometry(t.hx, t.hz, t.y1 - t.y0),
    cornice: _tower_createFlutedLegGeometry(t.hx + 0.16, t.hz + 0.18, 0.54),
    subTrim: _tower_createFlutedLegGeometry(t.hx + 0.06, t.hz + 0.08, 0.28),
  }));

  // Steel pedestal shoe resting on top of the concrete pier (y = 6.5..7.55)
  const legBasePlateGeo = _tower_createFlutedLegGeometry(2.22, 5.02, 0.45);
  const legBasePlinthGeo = _tower_createFlutedLegGeometry(2.08, 4.82, 0.65);

  // Summit Art Deco crown + hollow arched cable saddle housing + finial mast + aviation beacon
  const crownLowerGeo = _tower_createFlutedLegGeometry(1.36, 2.15, 0.90);
  const crownUpperGeo = new THREE.BoxGeometry(2.42, 0.68, 3.85);
  const saddleBedGeo = new THREE.BoxGeometry(1.36, 0.46, 3.55);
  const saddleHoodGeo = _tower_createSaddleHoodGeometry(3.65);
  const finialBaseGeo = new THREE.BoxGeometry(0.95, 0.58, 1.45);
  const finialMastGeo = new THREE.CylinderGeometry(0.065, 0.145, 3.65, 8);
  const finialRingGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.16, 10);
  const beaconCollarGeo = new THREE.CylinderGeometry(0.24, 0.30, 0.24, 12);
  const beaconDomeGeo = new THREE.SphereGeometry(0.42, 16, 12);

  // 4 horizontal Art Deco portal cross-struts above the roadway deck (NO X-bracing above deck!)
  const upperStrutSpecs = [
    { y: 53.6,  h: 5.2, dZ: 4.6, spanX: 12.6, bays: 5, hasLights: true },
    { y: 73.0,  h: 4.6, dZ: 4.0, spanX: 12.8, bays: 5, hasLights: true },
    { y: 91.0,  h: 4.2, dZ: 3.4, spanX: 13.0, bays: 5, hasLights: true },
    { y: 107.6, h: 4.0, dZ: 2.9, spanX: 13.2, bays: 5, hasLights: false },
  ];

  const upperStrutGeos = upperStrutSpecs.map((s) => ({
    core: new THREE.BoxGeometry(s.spanX, s.h - 0.56, s.dZ - 0.46),
    flange: new THREE.BoxGeometry(s.spanX + 0.15, 0.52, s.dZ + 0.36),
    innerLedge: new THREE.BoxGeometry(s.spanX + 0.06, 0.28, s.dZ + 0.12),
    recessBack: new THREE.BoxGeometry(s.spanX - 1.4, s.h - 1.65, s.dZ - 0.14),
  }));

  // Below-deck structural girder (supports stiffening truss bottom at y = 29.3) + 2 horizontal struts
  const deckGirderY = 28.0; // spans y = 26.78..29.22 cleanly under truss bottom (29.3)
  const deckGirderCoreGeo = new THREE.BoxGeometry(12.6, 2.04, 4.4);
  const deckGirderFlangeGeo = new THREE.BoxGeometry(12.8, 0.36, 4.95);

  const lowerStrutYs = [11.15, 19.55];
  const lowerStrutCoreGeo = new THREE.BoxGeometry(12.6, 1.56, 4.4);
  const lowerStrutFlangeGeo = new THREE.BoxGeometry(12.8, 0.30, 4.85);

  // Main concrete pier geometries (shared between North & South towers)
  const pierWetH = 2.1 - PIER_BOTTOM_Y; // 12.1
  const pierWetGeo = _tower_createCutwaterGeometry(13.0, 6.8, 3.2, pierWetH);
  const pierDryGeo = _tower_createCutwaterGeometry(12.1, 6.2, 2.9, 2.75);
  const pierCapLipGeo = _tower_createCutwaterGeometry(12.4, 6.45, 3.0, 0.48);
  const pierTieWallGeo = new THREE.BoxGeometry(11.4, 1.25, 6.3);
  const pierPedestalLowGeo = new THREE.BoxGeometry(4.95, 0.92, 10.6);
  const pierPedestalTopGeo = new THREE.BoxGeometry(4.55, 0.85, 10.1);

  // Iconic South Tower hollow oval/stadium concrete marine ship-protection fender geometries
  const fenderWetH = 1.75 - PIER_BOTTOM_Y; // 11.75
  const fenderWetGeo = _tower_createFenderRingGeometry(19.6, 11.2, 15.8, 7.9, 8.2, fenderWetH);
  const fenderBumperGeo = _tower_createFenderRingGeometry(19.88, 11.46, 19.25, 10.85, 8.2, 0.82);
  const fenderDryGeo = _tower_createFenderRingGeometry(19.25, 10.88, 15.9, 8.0, 8.2, 2.20);
  const fenderCopingGeo = _tower_createFenderRingGeometry(19.55, 11.15, 15.65, 7.75, 8.2, 0.52);

  // ---------------------------------------------------------------------------
  // 2. BUILD NORTH (-320) & SOUTH (+320) MAIN TOWERS
  // ---------------------------------------------------------------------------
  const towers = [];
  const beacons = [];
  const towerLights = [];

  const towerDefs = [
    { id: 'north', name: 'NorthTower', z: -HALF_MAIN_SPAN, hasFender: false, phase: 0.0 },
    { id: 'south', name: 'SouthTower', z: +HALF_MAIN_SPAN, hasFender: true, phase: 0.22 },
  ];

  for (let tIdx = 0; tIdx < towerDefs.length; tIdx++) {
    const def = towerDefs[tIdx];
    const towerGroup = new THREE.Group();
    towerGroup.name = def.name;
    towerGroup.position.set(0, 0, def.z);
    towerGroup.userData = { id: def.id, z: def.z, hasFender: def.hasFender };

    // Collect repeating accent ribs, X-bracing, mullions, and floodlights into lean InstancedMeshes
    const orangeSteelBoxes = [];
    const orangeTrimBoxes = [];
    const darkSteelBoxes = [];
    const floodFixtureEmissives = [];
    const concreteAccentBoxes = [];

    // --- A. Concrete Pier & Pedestals ---
    const pierWet = _tower_setShadows(new THREE.Mesh(pierWetGeo, materials.concreteWet));
    pierWet.position.y = PIER_BOTTOM_Y;
    towerGroup.add(pierWet);

    const pierDry = _tower_setShadows(new THREE.Mesh(pierDryGeo, materials.concrete));
    pierDry.position.y = 2.08;
    towerGroup.add(pierDry);

    const pierLip = _tower_setShadows(new THREE.Mesh(pierCapLipGeo, materials.concrete));
    pierLip.position.y = 4.62;
    towerGroup.add(pierLip);

    const pierTie = _tower_setShadows(new THREE.Mesh(pierTieWallGeo, materials.concrete));
    pierTie.position.y = 5.42;
    towerGroup.add(pierTie);

    // Subtle vertical Art Deco concrete pilasters along the pier tie-wall
    for (let p = -2; p <= 2; p++) {
      for (const sz of [-1, 1]) {
        concreteAccentBoxes.push({
          pos: [p * 1.9, 5.42, sz * 3.22],
          scale: [0.42, 1.24, 0.24],
        });
      }
    }

    for (const side of [-1, 1]) {
      const pedLow = _tower_setShadows(new THREE.Mesh(pierPedestalLowGeo, materials.concrete));
      pedLow.position.set(side * 7.65, 5.26, 0);
      towerGroup.add(pedLow);

      const pedTop = _tower_setShadows(new THREE.Mesh(pierPedestalTopGeo, materials.concrete));
      pedTop.position.set(side * 7.65, 6.08, 0);
      towerGroup.add(pedTop);
    }

    // --- B. Iconic South Tower Marine Ship-Protection Fender ---
    if (def.hasFender) {
      const fenderGroup = new THREE.Group();
      fenderGroup.name = 'SouthMarineFender';

      const fWet = _tower_setShadows(new THREE.Mesh(fenderWetGeo, materials.concreteWet));
      fWet.position.y = PIER_BOTTOM_Y;
      fenderGroup.add(fWet);

      const fBumper = _tower_setShadows(new THREE.Mesh(fenderBumperGeo, materials.darkSteel));
      fBumper.position.y = 0.62;
      fenderGroup.add(fBumper);

      const fDry = _tower_setShadows(new THREE.Mesh(fenderDryGeo, materials.concrete));
      fDry.position.y = 1.72;
      fenderGroup.add(fDry);

      const fCoping = _tower_setShadows(new THREE.Mesh(fenderCopingGeo, materials.concrete));
      fCoping.position.y = 3.90;
      fenderGroup.add(fCoping);

      // Radial concrete tie-beams bracing fender wall back to the inner pier
      for (const bx of [-7.2, 0, 7.2]) {
        for (const sz of [-1, 1]) {
          concreteAccentBoxes.push({
            pos: [bx, 2.75, sz * 7.2],
            scale: [1.35, 1.9, 2.6],
          });
        }
      }
      for (const sx of [-1, 1]) {
        concreteAccentBoxes.push({
          pos: [sx * 14.0, 2.75, 0],
          scale: [4.6, 1.9, 2.2],
        });
      }
      // Subtle exterior marine buttress pilasters along the straight North/South fender flanks
      for (let i = -3; i <= 3; i++) {
        for (const sz of [-1, 1]) {
          concreteAccentBoxes.push({
            pos: [i * 2.5, 2.85, sz * 11.02],
            scale: [0.65, 2.35, 0.36],
          });
        }
      }

      towerGroup.add(fenderGroup);
    }

    // --- C. Left & Right Art Deco Stepped-Setback Tower Legs ---
    for (const side of [-1, 1]) {
      // Steel pedestal baseplate + anchor shoe at PIER_TOP_Y (6.5)
      const basePlate = _tower_setShadows(new THREE.Mesh(legBasePlateGeo, materials.darkSteel));
      basePlate.position.set(side * 7.65, PIER_TOP_Y, 0);
      towerGroup.add(basePlate);

      const basePlinth = _tower_setShadows(new THREE.Mesh(legBasePlinthGeo, materials.orangeTrim));
      basePlinth.position.set(side * 7.65, PIER_TOP_Y + 0.42, 0);
      towerGroup.add(basePlinth);

      // 5 Stepped Fluted Art Deco Shaft Tiers
      for (let k = 0; k < tierSpecs.length; k++) {
        const spec = tierSpecs[k];
        const geos = tierGeos[k];
        const legX = side * spec.xMid;

        const shaft = _tower_setShadows(new THREE.Mesh(geos.shaft, materials.orangeSteel));
        shaft.position.set(legX, spec.y0, 0);
        towerGroup.add(shaft);

        // Stepped Art Deco cornice cap at top of each tier
        const cornice = _tower_setShadows(new THREE.Mesh(geos.cornice, materials.orangeTrim));
        cornice.position.set(legX, spec.y1 - 0.48, 0);
        towerGroup.add(cornice);

        const subTrim = _tower_setShadows(new THREE.Mesh(geos.subTrim, materials.orangeTrim));
        subTrim.position.set(legX, spec.y1 - 0.86, 0);
        towerGroup.add(subTrim);

        // Crisp vertical Art Deco setback shoulder caps where this tier narrows into the next
        if (k < tierSpecs.length - 1) {
          const next = tierSpecs[k + 1];
          const shoulderZ = (spec.hz + next.hz) * 0.5;
          const shoulderDepth = Math.max(0.35, spec.hz - next.hz - 0.08);
          for (const sz of [-1, 1]) {
            orangeTrimBoxes.push({
              pos: [legX, spec.y1 + 0.24, sz * shoulderZ],
              scale: [spec.hx * 0.88, 0.48, shoulderDepth],
            });
          }
        }
      }

      // --- Summit Art Deco Crown, Curved Cable Saddle Housing & Aviation Beacon ---
      const summitX = side * CABLE_X;

      const crownLow = _tower_setShadows(new THREE.Mesh(crownLowerGeo, materials.orangeTrim));
      crownLow.position.set(summitX, 111.6, 0);
      towerGroup.add(crownLow);

      const crownUp = _tower_setShadows(new THREE.Mesh(crownUpperGeo, materials.orangeTrim));
      crownUp.position.set(summitX, 112.82, 0);
      towerGroup.add(crownUp);

      // Cast-steel saddle bed supporting main cable cleanly at y = TOWER_TOP_Y - CABLE_R (113.48)
      const saddleBed = _tower_setShadows(new THREE.Mesh(saddleBedGeo, materials.darkSteel));
      saddleBed.position.set(summitX, TOWER_TOP_Y - BRIDGE_CONFIG.MAIN_CABLE_RADIUS - 0.22, 0);
      towerGroup.add(saddleBed);

      // Hollow arched Art Deco saddle housing enveloping the main cable at y = 114.0
      const saddleHood = _tower_setShadows(new THREE.Mesh(saddleHoodGeo, materials.orangeTrim));
      saddleHood.position.set(summitX, TOWER_TOP_Y - 0.95, 0);
      towerGroup.add(saddleHood);

      // Decorative vertical Art Deco side ribs on the saddle cheek plates
      for (const sx of [-1, 1]) {
        for (const rz of [-1.25, 0, 1.25]) {
          orangeTrimBoxes.push({
            pos: [summitX + sx * 1.10, TOWER_TOP_Y - 0.35, rz],
            scale: [0.16, 1.15, 0.32],
          });
        }
      }

      // Finial Spire & Pulsing Red Aviation Warning Beacon
      const finialBase = _tower_setShadows(new THREE.Mesh(finialBaseGeo, materials.orangeTrim));
      finialBase.position.set(summitX, 115.32, 0);
      towerGroup.add(finialBase);

      const finialMast = _tower_setShadows(new THREE.Mesh(finialMastGeo, materials.darkSteel), true, false);
      finialMast.position.set(summitX, 117.35, 0);
      towerGroup.add(finialMast);

      const finialRing = _tower_setShadows(new THREE.Mesh(finialRingGeo, materials.orangeTrim), false, false);
      finialRing.position.set(summitX, 118.75, 0);
      towerGroup.add(finialRing);

      const beaconCollar = _tower_setShadows(new THREE.Mesh(beaconCollarGeo, materials.darkSteel), false, false);
      beaconCollar.position.set(summitX, 119.22, 0);
      towerGroup.add(beaconCollar);

      const beaconMesh = new THREE.Mesh(beaconDomeGeo, beaconMats[tIdx]);
      beaconMesh.name = `${def.id}_${side < 0 ? 'west' : 'east'}_beacon`;
      beaconMesh.position.set(summitX, 119.62, 0);
      beaconMesh.castShadow = false;
      beaconMesh.receiveShadow = false;
      beaconMesh.userData = {
        towerId: def.id,
        towerIndex: tIdx,
        phaseOffset: def.phase,
      };
      towerGroup.add(beaconMesh);
      beacons.push(beaconMesh);
    }

    // --- D. 4 Horizontal Art Deco Portal Cross-Struts Above Deck (NO X-Bracing!) ---
    for (let i = 0; i < upperStrutSpecs.length; i++) {
      const s = upperStrutSpecs[i];
      const g = upperStrutGeos[i];

      const core = _tower_setShadows(new THREE.Mesh(g.core, materials.orangeSteel));
      core.position.y = s.y;
      towerGroup.add(core);

      const topFlange = _tower_setShadows(new THREE.Mesh(g.flange, materials.orangeTrim));
      topFlange.position.y = s.y + s.h * 0.5 - 0.26;
      towerGroup.add(topFlange);

      const botFlange = _tower_setShadows(new THREE.Mesh(g.flange, materials.orangeTrim));
      botFlange.position.y = s.y - s.h * 0.5 + 0.26;
      towerGroup.add(botFlange);

      const topLedge = _tower_setShadows(new THREE.Mesh(g.innerLedge, materials.orangeTrim));
      topLedge.position.y = s.y + s.h * 0.5 - 0.64;
      towerGroup.add(topLedge);

      const botLedge = _tower_setShadows(new THREE.Mesh(g.innerLedge, materials.orangeTrim));
      botLedge.position.y = s.y - s.h * 0.5 + 0.64;
      towerGroup.add(botLedge);

      // Deep recessed Art Deco coffer shadow backing band
      const recess = _tower_setShadows(new THREE.Mesh(g.recessBack, materials.darkSteel), false, true);
      recess.position.y = s.y;
      towerGroup.add(recess);

      // Rhythmic Art Deco vertical coffer mullions + horizontal mid-bars + stepped corner knees
      const clearW = s.spanX - 1.5;
      const mullionH = s.h - 1.15;
      const faceZ = s.dZ * 0.5 - 0.02;

      for (let m = 0; m <= s.bays; m++) {
        const mx = -clearW * 0.5 + (clearW * m) / s.bays;
        const isEnd = m === 0 || m === s.bays;
        const mWidth = isEnd ? 0.52 : 0.36;
        for (const sz of [-1, 1]) {
          orangeTrimBoxes.push({
            pos: [mx, s.y, sz * faceZ],
            scale: [mWidth, mullionH, 0.34],
          });
        }
      }

      // Horizontal central Art Deco string-course bar bisecting the coffered bays
      for (const sz of [-1, 1]) {
        orangeSteelBoxes.push({
          pos: [0, s.y, sz * (faceZ - 0.06)],
          scale: [clearW, 0.34, 0.24],
        });
      }

      // Stepped Art Deco portal corner haunches underneath each strut end (flush & embedded in legs)
      for (const sx of [-1, 1]) {
        orangeTrimBoxes.push({
          pos: [sx * (s.spanX * 0.5 - 0.925), s.y - s.h * 0.5 - 0.38, 0],
          scale: [1.35, 0.78, s.dZ - 0.4],
        });
        orangeTrimBoxes.push({
          pos: [sx * (s.spanX * 0.5 - 0.675), s.y - s.h * 0.5 - 0.92, 0],
          scale: [0.85, 0.54, s.dZ - 0.8],
        });
      }

      // Architectural floodlight fixture bars mounted along top ledges of Struts 1, 2, 3
      if (s.hasLights) {
        const lightY = s.y + s.h * 0.5 + 0.14;
        for (const sz of [-1, 1]) {
          for (const fx of [-3.6, 0, 3.6]) {
            darkSteelBoxes.push({
              pos: [fx, lightY - 0.05, sz * (s.dZ * 0.5 + 0.08)],
              scale: [1.55, 0.18, 0.34],
            });
            floodFixtureEmissives.push({
              pos: [fx, lightY + 0.06, sz * (s.dZ * 0.5 + 0.08)],
              scale: [1.38, 0.10, 0.22],
            });
          }
        }
      }
    }

    // Roadway-level tower uplight fixture strips mounted on the leg setback collars (y = 35.6)
    for (const side of [-1, 1]) {
      for (const sz of [-1, 1]) {
        darkSteelBoxes.push({
          pos: [side * 7.55, 35.58, sz * 4.28],
          scale: [2.1, 0.22, 0.42],
        });
        floodFixtureEmissives.push({
          pos: [side * 7.55, 35.72, sz * 4.28],
          scale: [1.85, 0.12, 0.28],
        });
      }
    }

    // --- E. Below-Deck Portal Support Girder + 2 Struts + Authentic Industrial X-Bracing ---
    const deckGirder = _tower_setShadows(new THREE.Mesh(deckGirderCoreGeo, materials.orangeSteel));
    deckGirder.position.y = deckGirderY;
    towerGroup.add(deckGirder);

    const dgTop = _tower_setShadows(new THREE.Mesh(deckGirderFlangeGeo, materials.orangeTrim));
    dgTop.position.y = deckGirderY + 1.04;
    towerGroup.add(dgTop);

    const dgBot = _tower_setShadows(new THREE.Mesh(deckGirderFlangeGeo, materials.orangeTrim));
    dgBot.position.y = deckGirderY - 1.04;
    towerGroup.add(dgBot);

    // Web stiffeners along the deck-support portal girder
    for (let wx = -4.5; wx <= 4.5; wx += 1.8) {
      for (const sz of [-1, 1]) {
        orangeTrimBoxes.push({
          pos: [wx, deckGirderY, sz * 2.26],
          scale: [0.26, 1.92, 0.28],
        });
      }
    }

    for (let i = 0; i < lowerStrutYs.length; i++) {
      const ly = lowerStrutYs[i];
      const sCore = _tower_setShadows(new THREE.Mesh(lowerStrutCoreGeo, materials.orangeSteel));
      sCore.position.y = ly;
      towerGroup.add(sCore);

      const sTop = _tower_setShadows(new THREE.Mesh(lowerStrutFlangeGeo, materials.orangeTrim));
      sTop.position.y = ly + 0.80;
      towerGroup.add(sTop);

      const sBot = _tower_setShadows(new THREE.Mesh(lowerStrutFlangeGeo, materials.orangeTrim));
      sBot.position.y = ly - 0.80;
      towerGroup.add(sBot);
    }

    // Two X-Braced Industrial Bays below the roadway deck (front +Z and back -Z planes)
    const xBraceBays = [
      { y0: lowerStrutYs[0], y1: lowerStrutYs[1] }, // Bay 1: 11.15 -> 19.55
      { y0: lowerStrutYs[1], y1: deckGirderY - 0.2 }, // Bay 2: 19.55 -> 27.80
    ];
    const braceHalfSpanX = 5.78;
    const bracePlaneZ = 1.88;

    for (let b = 0; b < xBraceBays.length; b++) {
      const bay = xBraceBays[b];
      const dx = braceHalfSpanX * 2;
      const dy = bay.y1 - bay.y0;
      const diagLen = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const midY = (bay.y0 + bay.y1) * 0.5;

      for (const sz of [-1, 1]) {
        // Ascending diagonal (-X, y0) -> (+X, y1)
        orangeSteelBoxes.push({
          pos: [0, midY, sz * bracePlaneZ],
          scale: [diagLen, 0.56, 0.52],
          rot: [0, 0, angle],
        });
        // Descending diagonal (-X, y1) -> (+X, y0)
        orangeSteelBoxes.push({
          pos: [0, midY, sz * bracePlaneZ],
          scale: [diagLen, 0.56, 0.52],
          rot: [0, 0, -angle],
        });
        // Riveted steel gusset plate at X-brace crossing center
        darkSteelBoxes.push({
          pos: [0, midY, sz * bracePlaneZ],
          scale: [1.28, 1.05, 0.64],
        });
      }
      // Transverse steel tie connecting front and back X-brace intersections
      darkSteelBoxes.push({
        pos: [0, midY, 0],
        scale: [0.46, 0.46, bracePlaneZ * 2],
      });
    }

    // Short lower knee struts bracing Under-Deck Strut 1 cleanly into the concrete pier tie-wall
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        orangeSteelBoxes.push({
          pos: [sx * 4.825, 8.30, sz * 1.88],
          scale: [5.14, 0.50, 0.48],
          rot: [0, 0, sx * 1.159],
        });
      }
    }

    // Flush instanced structural detail batches onto this tower
    if (orangeSteelBoxes.length > 0) {
      towerGroup.add(_tower_createInstancedBoxes(unitBoxGeo, materials.orangeSteel, orangeSteelBoxes, `${def.id}_steelDetails`));
    }
    if (orangeTrimBoxes.length > 0) {
      towerGroup.add(_tower_createInstancedBoxes(unitBoxGeo, materials.orangeTrim, orangeTrimBoxes, `${def.id}_trimDetails`));
    }
    if (darkSteelBoxes.length > 0) {
      towerGroup.add(_tower_createInstancedBoxes(unitBoxGeo, materials.darkSteel, darkSteelBoxes, `${def.id}_darkDetails`));
    }
    if (concreteAccentBoxes.length > 0) {
      towerGroup.add(_tower_createInstancedBoxes(unitBoxGeo, materials.concrete, concreteAccentBoxes, `${def.id}_concreteDetails`));
    }
    if (floodFixtureEmissives.length > 0) {
      towerGroup.add(
        _tower_createInstancedBoxes(
          unitBoxGeo,
          materials.floodFixtureEmissive,
          floodFixtureEmissives,
          `${def.id}_floodFixtures`,
          false,
          false
        )
      );
    }

    // --- F. Nighttime Architectural Tower Illumination (2 warm PointLights per tower, 4 total) ---
    // South-facing lower-mid wash + North-facing mid-upper wash illuminate both fluted facades & portals
    const southWash = new THREE.PointLight(0xffad58, 88, 118, 1.35);
    southWash.position.set(0, 52.0, 14.5);
    southWash.castShadow = false;
    southWash.userData = { towerId: def.id, baseIntensity: 88 };
    towerGroup.add(southWash);
    towerLights.push(southWash);

    const northWash = new THREE.PointLight(0xffa44e, 94, 118, 1.35);
    northWash.position.set(0, 74.0, -14.5);
    northWash.castShadow = false;
    northWash.userData = { towerId: def.id, baseIntensity: 94 };
    towerGroup.add(northWash);
    towerLights.push(northWash);

    group.add(towerGroup);
    towers.push(towerGroup);
  }

  // ---------------------------------------------------------------------------
  // 3. NORTH & SOUTH ART DECO CONCRETE END PYLONS (z = ±PYLON_Z = ±492)
  // ---------------------------------------------------------------------------
  // Shared pylon geometries (reused symmetrically at z = -492 and z = +492)
  const pylonBaseY = -12.0;
  const pylonArchGeo = _tower_createUnderDeckArchGeometry(
    7.8,
    pylonBaseY,
    TRUSS_BOTTOM_Y - 0.08,
    6.0,
    12.5,
    24.4,
    8.2
  );
  const pylonArchCorniceGeo = new THREE.BoxGeometry(16.2, 0.85, 8.9);
  const pylonFootWetGeo = new THREE.BoxGeometry(5.8, 14.2, 9.8); // y = -12..+2.2
  const pylonLowerShaftGeo = new THREE.BoxGeometry(5.4, 27.1, 9.2); // y = 2.2..29.3
  const pylonDeckBlockGeo = new THREE.BoxGeometry(5.3, 4.15, 8.8); // y = 29.25..33.4

  // Towering outer Art Deco concrete pylon tiers (x = ±[8.05, 11.45] — clear of cable at 7.4 + 0.52 = 7.92!)
  const pylonOuterT1Geo = new THREE.BoxGeometry(3.4, 7.9, 8.4);  // y = 33.4..41.3
  const pylonOuterT2Geo = new THREE.BoxGeometry(2.85, 4.5, 6.7); // y = 41.3..45.8
  const pylonOuterT3Geo = new THREE.BoxGeometry(2.2, 3.0, 5.0);  // y = 45.8..48.8
  const pylonOuterFinGeo = new THREE.BoxGeometry(1.35, 1.4, 3.1); // y = 48.8..50.2

  // Overhead pedestrian sidewalk portal lintel & cable saddle slot at x = ±7.4, y = 39.2
  const pylonPortalLintelGeo = new THREE.BoxGeometry(2.25, 1.22, 7.4); // y = 37.46..38.68
  const pylonSaddleSteelGeo = new THREE.BoxGeometry(1.16, 0.44, 4.8);  // rests under cable at 39.2 - 0.52 = 38.68
  const pylonInnerCheekLowGeo = new THREE.BoxGeometry(0.84, 2.64, 6.8); // x = ±6.40, y = 38.66..41.30
  const pylonInnerCheekTopGeo = new THREE.BoxGeometry(0.76, 3.10, 5.1); // y = 41.30..44.40

  for (const dir of [-1, 1]) {
    const pylonGroup = new THREE.Group();
    pylonGroup.name = dir < 0 ? 'NorthEndPylon' : 'SouthEndPylon';
    pylonGroup.position.set(0, 0, dir * PYLON_Z);

    const pylonFlutes = [];

    // Under-deck Art Deco concrete arch spanning between pylon bases
    const archMesh = _tower_setShadows(new THREE.Mesh(pylonArchGeo, materials.concrete));
    pylonGroup.add(archMesh);

    const archCornice = _tower_setShadows(new THREE.Mesh(pylonArchCorniceGeo, materials.concrete));
    archCornice.position.y = TRUSS_BOTTOM_Y - 0.52;
    pylonGroup.add(archCornice);

    // Subtle Art Deco keystone & spandrel ribs above the concrete archway
    for (const sz of [-1, 1]) {
      pylonFlutes.push({ pos: [0, 25.4, sz * 4.22], scale: [1.25, 2.2, 0.36] });
      for (const rx of [-3.4, 3.4]) {
        pylonFlutes.push({ pos: [rx, 26.2, sz * 4.18], scale: [0.52, 4.4, 0.28] });
      }
    }

    for (const side of [-1, 1]) {
      const baseCenterX = side * (CABLE_X + 1.45); // ±8.85 (spans ±[6.15, 11.55])

      const footWet = _tower_setShadows(new THREE.Mesh(pylonFootWetGeo, materials.concreteWet));
      footWet.position.set(baseCenterX, pylonBaseY + 7.1, 0);
      pylonGroup.add(footWet);

      const lowerShaft = _tower_setShadows(new THREE.Mesh(pylonLowerShaftGeo, materials.concrete));
      lowerShaft.position.set(baseCenterX, 15.75, 0);
      pylonGroup.add(lowerShaft);

      const deckBlock = _tower_setShadows(new THREE.Mesh(pylonDeckBlockGeo, materials.concrete));
      deckBlock.position.set(baseCenterX, 31.32, 0);
      pylonGroup.add(deckBlock);

      // Towering outer Art Deco concrete pylon shaft (centered at ±9.75 -> x ∈ [8.05, 11.45])
      const outerX = side * 9.75;

      const t1 = _tower_setShadows(new THREE.Mesh(pylonOuterT1Geo, materials.concrete));
      t1.position.set(outerX, 37.35, 0);
      pylonGroup.add(t1);

      const t2 = _tower_setShadows(new THREE.Mesh(pylonOuterT2Geo, materials.concrete));
      t2.position.set(outerX, 43.55, 0);
      pylonGroup.add(t2);

      const t3 = _tower_setShadows(new THREE.Mesh(pylonOuterT3Geo, materials.concrete));
      t3.position.set(outerX, 47.30, 0);
      pylonGroup.add(t3);

      const crownFin = _tower_setShadows(new THREE.Mesh(pylonOuterFinGeo, materials.concrete));
      crownFin.position.set(outerX, 49.50, 0);
      pylonGroup.add(crownFin);

      // Horizontal setback trim bands on the outer pylon shaft
      pylonFlutes.push({ pos: [outerX, 41.25, 0], scale: [3.65, 0.46, 8.75] });
      pylonFlutes.push({ pos: [outerX, 45.75, 0], scale: [3.10, 0.42, 7.05] });
      pylonFlutes.push({ pos: [outerX, 48.75, 0], scale: [2.42, 0.36, 5.32] });

      // Vertical Art Deco concrete fluted ribs on outer, front, and back pylon faces
      for (const fz of [-2.8, -0.95, 0.95, 2.8]) {
        pylonFlutes.push({ pos: [outerX + side * 1.76, 21.5, fz], scale: [0.34, 38.5, 0.56] });
      }
      for (const sz of [-1, 1]) {
        pylonFlutes.push({ pos: [outerX, 22.0, sz * 4.35], scale: [1.35, 39.2, 0.42] });
        pylonFlutes.push({ pos: [outerX, 43.5, sz * 3.48], scale: [1.05, 4.5, 0.36] });
      }

      // Pedestrian sidewalk portal lintel (clears sidewalk y = 33.5..37.45) + cable saddle at (±7.4, 39.2)
      const lintel = _tower_setShadows(new THREE.Mesh(pylonPortalLintelGeo, materials.concrete));
      lintel.position.set(side * 7.12, 38.07, 0);
      pylonGroup.add(lintel);

      const saddle = _tower_setShadows(new THREE.Mesh(pylonSaddleSteelGeo, materials.darkSteel));
      saddle.position.set(side * CABLE_X, PYLON_CABLE_Y - BRIDGE_CONFIG.MAIN_CABLE_RADIUS - 0.22, 0);
      pylonGroup.add(saddle);

      // Inner concrete cheek framing the cable saddle slot (x = ±6.40, clear of roadway ±5.6 and cable ±6.88)
      const cheekLow = _tower_setShadows(new THREE.Mesh(pylonInnerCheekLowGeo, materials.concrete));
      cheekLow.position.set(side * 6.40, 39.98, 0);
      pylonGroup.add(cheekLow);

      const cheekTop = _tower_setShadows(new THREE.Mesh(pylonInnerCheekTopGeo, materials.concrete));
      cheekTop.position.set(side * 6.40, 42.85, 0);
      pylonGroup.add(cheekTop);

      pylonFlutes.push({ pos: [side * 6.40, 41.28, 0], scale: [1.02, 0.38, 7.05] });
      pylonFlutes.push({ pos: [side * 6.40, 44.38, 0], scale: [0.92, 0.34, 5.35] });
    }

    pylonGroup.add(
      _tower_createInstancedBoxes(unitBoxGeo, materials.concrete, pylonFlutes, `${pylonGroup.name}_flutes`)
    );

    group.add(pylonGroup);
  }

  // ---------------------------------------------------------------------------
  // 4. NORTH & SOUTH MASSIVE CONCRETE CABLE ANCHORAGES (z = ±ANCHORAGE_Z = ±536)
  // ---------------------------------------------------------------------------
  // Local coordinates: localZ = 0 is |z| = 536; localZ < 0 faces the bridge; localZ > 0 extends into headland.
  const anchFootWetGeo = new THREE.BoxGeometry(28.0, 16.0, 24.5);     // y = -14..+2 (±14.0)
  const anchLowerGeo = new THREE.BoxGeometry(27.4, 16.5, 24.0);       // y = 2..18.5 (±13.7)
  const anchUpperBaseGeo = new THREE.BoxGeometry(26.8, 10.7, 22.0);   // y = 18.5..29.2 (±13.4, clears deck truss!)
  const anchButtressLowGeo = new THREE.BoxGeometry(5.9, 6.2, 21.0);   // x = ±10.35 -> ±[7.40, 13.30] (outside DECK_WIDTH/2 = 7.2)
  const anchButtressTopGeo = new THREE.BoxGeometry(4.8, 2.9, 15.6);   // x = ±10.35 -> ±[7.95, 12.75] stepped Art Deco crown
  const anchCableHoodGeo = new THREE.BoxGeometry(3.2, 5.2, 4.2);      // sculpted front cable-entry buttress
  const anchCableSocketGeo = new THREE.BoxGeometry(1.75, 1.75, 2.2);  // dark-steel anchorage chamber collar

  const backstayPitch = Math.atan2(PYLON_CABLE_Y - ANCHORAGE_Y, ANCHORAGE_Z - PYLON_Z); // ~0.281 rad

  for (const dir of [-1, 1]) {
    const anchGroup = new THREE.Group();
    anchGroup.name = dir < 0 ? 'NorthAnchorage' : 'SouthAnchorage';
    anchGroup.position.set(0, 0, dir * ANCHORAGE_Z);
    // Rotate North anchorage 180° around Y so local -Z always faces the bridge
    if (dir < 0) {
      anchGroup.rotation.y = Math.PI;
    }

    const anchAccents = [];

    const footWet = _tower_setShadows(new THREE.Mesh(anchFootWetGeo, materials.concreteWet));
    footWet.position.set(0, -6.0, 10.2);
    anchGroup.add(footWet);

    const lowerBlock = _tower_setShadows(new THREE.Mesh(anchLowerGeo, materials.concrete));
    lowerBlock.position.set(0, 10.25, 10.2);
    anchGroup.add(lowerBlock);

    const upperBase = _tower_setShadows(new THREE.Mesh(anchUpperBaseGeo, materials.concrete));
    upperBase.position.set(0, 23.85, 10.0);
    anchGroup.add(upperBase);

    // Front stepped cornice band below roadway deck
    anchAccents.push({ pos: [0, 28.75, -1.2], scale: [26.2, 0.78, 0.85] });

    for (const side of [-1, 1]) {
      // Flanking stepped Art Deco concrete anchorage housings (clear of roadway & sidewalks ±7.2)
      const buttLow = _tower_setShadows(new THREE.Mesh(anchButtressLowGeo, materials.concrete));
      buttLow.position.set(side * 10.35, 32.25, 9.6);
      anchGroup.add(buttLow);

      const buttTop = _tower_setShadows(new THREE.Mesh(anchButtressTopGeo, materials.concrete));
      buttTop.position.set(side * 10.35, 36.75, 10.5);
      anchGroup.add(buttTop);

      // Stepped Art Deco parapet coping & side architectural pilasters
      anchAccents.push({ pos: [side * 10.35, 35.32, 9.6], scale: [6.22, 0.45, 21.4] });
      anchAccents.push({ pos: [side * 10.35, 38.22, 10.5], scale: [5.10, 0.42, 16.0] });
      for (let rz = 1.5; rz <= 18.0; rz += 4.1) {
        anchAccents.push({ pos: [side * 13.52, 22.5, rz], scale: [0.46, 25.0, 0.95] });
      }

      // Sculpted front concrete cable-entry hood + tilted steel eye-bar anchorage socket aligned to backstay
      const cableHood = _tower_setShadows(new THREE.Mesh(anchCableHoodGeo, materials.concrete));
      cableHood.position.set(side * CABLE_X, ANCHORAGE_Y + 0.10, -1.2);
      anchGroup.add(cableHood);

      const cableSocket = _tower_setShadows(new THREE.Mesh(anchCableSocketGeo, materials.darkSteel));
      cableSocket.position.set(side * CABLE_X, ANCHORAGE_Y + 0.68, -2.35);
      cableSocket.rotation.x = backstayPitch;
      anchGroup.add(cableSocket);
    }

    anchGroup.add(
      _tower_createInstancedBoxes(unitBoxGeo, materials.concrete, anchAccents, `${anchGroup.name}_accents`)
    );

    group.add(anchGroup);
  }

  // ---------------------------------------------------------------------------
  // 5. ANIMATION & DYNAMIC LIGHTING UPDATE
  // ---------------------------------------------------------------------------
  function update(_dt, elapsed, lightingFactor = 1.0) {
    const factor = Math.max(0, Number.isFinite(lightingFactor) ? lightingFactor : 1.0);

    // Smooth FAA aviation beacon pulsing on both North & South tower summits
    const beaconFloor = 0.35 + factor * 0.25;
    const beaconPeak = 2.6 + factor * 2.4;
    for (let i = 0; i < beaconMats.length; i++) {
      const pulse = _tower_beaconEnvelope(elapsed, towerDefs[i].phase);
      beaconMats[i].emissiveIntensity = beaconFloor + (beaconPeak - beaconFloor) * pulse;
    }
    materials.beaconEmissive.emissiveIntensity = beaconMats[0].emissiveIntensity;

    // Architectural tower uplights: cleanly dimmed in morning daylight, lush warm glow at sunset/night
    const uplightScale = factor <= 0.12 ? factor * 0.35 : factor;
    for (let i = 0; i < towerLights.length; i++) {
      const light = towerLights[i];
      light.intensity = light.userData.baseIntensity * uplightScale;
    }

    // Floodlight emitter strips scale harmoniously with nighttime illumination
    materials.floodFixtureEmissive.emissiveIntensity = 0.08 + uplightScale * 1.65;
  }

  return {
    group,
    towers,
    beacons,
    towerLights,
    update,
  };
}
