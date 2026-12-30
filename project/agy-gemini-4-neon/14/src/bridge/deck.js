import * as THREE from 'three';
import { BRIDGE_CONFIG } from '../config.js';

/**
 * Builds the tapered octagonal Art Deco streetlamp post geometry (origin at sidewalk top y = 0).
 */
function _deck_createLampPostGeometry() {
  const profile = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.24, 0.34),
    new THREE.Vector2(0.185, 0.42),
    new THREE.Vector2(0.175, 0.86),
    new THREE.Vector2(0.13, 0.96),
    new THREE.Vector2(0.105, 2.2),
    new THREE.Vector2(0.088, 3.6),
    new THREE.Vector2(0.072, 5.18),
    new THREE.Vector2(0.118, 5.3),
    new THREE.Vector2(0.108, 5.48),
    new THREE.Vector2(0.048, 5.62),
    new THREE.Vector2(0.001, 5.72),
  ];
  const geom = new THREE.LatheGeometry(profile, 8);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds the cantilevered Art Deco luminaire bracket arm & hood extending in +X from post axis.
 * Origin sits at sidewalk top (y = 0) so West-side posts use rotY = 0 and East-side use rotY = PI.
 */
function _deck_createLampArmGeometry() {
  const outer = new THREE.Shape();
  outer.moveTo(0.0, 4.64);
  outer.lineTo(0.15, 4.64);
  outer.lineTo(0.76, 5.2);
  outer.lineTo(1.72, 5.2);
  outer.lineTo(1.72, 5.3);
  outer.lineTo(1.44, 5.46);
  outer.lineTo(0.62, 5.46);
  outer.lineTo(0.0, 5.32);
  outer.closePath();

  // Art Deco triangular knee-brace cutout
  const hole = new THREE.Path();
  hole.moveTo(0.13, 5.2);
  hole.lineTo(0.5, 5.2);
  hole.lineTo(0.13, 4.86);
  hole.closePath();
  outer.holes.push(hole);

  const depth = 0.16;
  const geom = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
    curveSegments: 4,
  });
  geom.translate(0, 0, -depth * 0.5);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds the faceted Art Deco teardrop lantern globe geometry (centered vertically at y = 0).
 */
function _deck_createLampGlobeGeometry() {
  const profile = [
    new THREE.Vector2(0.001, -0.25),
    new THREE.Vector2(0.125, -0.19),
    new THREE.Vector2(0.215, -0.04),
    new THREE.Vector2(0.23, 0.09),
    new THREE.Vector2(0.175, 0.2),
    new THREE.Vector2(0.001, 0.23),
  ];
  const geom = new THREE.LatheGeometry(profile, 10);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Composes an axis-aligned box instance matrix centered at (x, y, z) with dimensions (sx, sy, sz).
 */
function _deck_composeBoxMatrix(x, y, z, sx, sy, sz, outMatrix) {
  outMatrix.makeScale(sx, sy, sz);
  outMatrix.setPosition(x, y, z);
  return outMatrix;
}

/**
 * Composes a strictly right-handed structural beam matrix connecting point A to point B
 * with cross-section (sx, sy) perpendicular to the beam axis and length |B - A| along local Z.
 */
function _deck_composeBeamMatrix(ax, ay, az, bx, by, bz, sx, sy, outMatrix, scratch) {
  const { dir, upRef, right, up, forward } = scratch;
  dir.set(bx - ax, by - ay, bz - az);
  const len = dir.length();
  if (len < 1e-5) {
    outMatrix.identity();
    return outMatrix;
  }
  dir.multiplyScalar(1 / len);

  if (Math.abs(dir.y) > 0.98) {
    upRef.set(0, 0, 1);
  } else {
    upRef.set(0, 1, 0);
  }

  right.crossVectors(upRef, dir).normalize();
  up.crossVectors(dir, right).normalize();
  forward.copy(dir);

  right.multiplyScalar(sx);
  up.multiplyScalar(sy);
  forward.multiplyScalar(len);

  outMatrix.makeBasis(right, up, forward);
  outMatrix.setPosition((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  return outMatrix;
}

/**
 * Creates a populated InstancedMesh from an array of Matrix4 transforms with accurate bounds
 * and frustum-culling disabled so wide-span bridge elements never pop out at oblique angles.
 */
function _deck_createInstancedMesh(geometry, material, matrices, castShadow, receiveShadow, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  mesh.name = name;
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Builds the procedural Golden Gate Bridge roadway deck, sidewalks, guardrails,
 * Art Deco streetlamps, underside steel stiffening truss, and approach viaducts.
 *
 * @param {ReturnType<import('./materials.js').createBridgeMaterials>} materials
 */
export function createBridgeDeck(materials) {
  const group = new THREE.Group();
  group.name = 'GoldenGateDeck';

  const {
    HALF_MAIN_SPAN,
    PYLON_Z,
    APPROACH_END_Z,
    DECK_Y,
    DECK_WIDTH,
    ROAD_WIDTH,
    TRUSS_DEPTH,
    SUSPENDER_SPACING,
    PIER_BOTTOM_Y,
  } = BRIDGE_CONFIG;

  const totalLength = APPROACH_END_Z * 2; // 1360 (-680 .. +680)
  const suspensionLength = PYLON_Z * 2; // 984 (-492 .. +492)
  const halfRoad = ROAD_WIDTH * 0.5; // 5.6
  const halfDeck = DECK_WIDTH * 0.5; // 7.2
  const sidewalkWidth = halfDeck - halfRoad; // 1.6
  const sidewalkCenterX = halfRoad + sidewalkWidth * 0.5; // 6.4
  const sidewalkTopY = DECK_Y + 0.16; // 33.66
  const fasciaX = halfDeck + 0.15; // 7.35
  const outerRailX = 7.25;
  const innerBarrierX = halfRoad + 0.1; // 5.70 (strictly on sidewalk side of roadway edge)
  const trussX = 7.3;
  const lowerChordY = DECK_Y - TRUSS_DEPTH; // 29.30
  const upperChordY = DECK_Y - 0.35; // 33.15

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const scratch = {
    dir: new THREE.Vector3(),
    upRef: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    forward: new THREE.Vector3(),
  };

  // Helper to push a new Matrix4 box transform
  const pushBox = (list, x, y, z, sx, sy, sz) => {
    list.push(_deck_composeBoxMatrix(x, y, z, sx, sy, sz, new THREE.Matrix4()));
  };

  // Helper to push a new Matrix4 beam transform between endpoints
  const pushBeam = (list, ax, ay, az, bx, by, bz, sx, sy) => {
    list.push(_deck_composeBeamMatrix(ax, ay, az, bx, by, bz, sx, sy, new THREE.Matrix4(), scratch));
  };

  // =========================================================================
  // 1. 6-LANE ASPHALT ROADWAY, STRUCTURAL DECK SOFFIT, MEDIAN & SIDEWALKS
  // =========================================================================

  // Top asphalt surface strictly at y = DECK_Y (33.5), single-sided facing +Y
  const roadGeom = new THREE.PlaneGeometry(ROAD_WIDTH, totalLength);
  const roadMesh = new THREE.Mesh(roadGeom, materials.asphalt);
  roadMesh.name = 'AsphaltRoadway';
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set(0, DECK_Y, 0);
  roadMesh.receiveShadow = true;
  roadMesh.castShadow = false;
  group.add(roadMesh);

  // Solid underside dark-steel deck plate (0.26 units below road surface to prevent any aerial Z-fighting)
  const soffitGeom = new THREE.BoxGeometry(DECK_WIDTH - 0.12, 0.18, totalLength);
  const soffitMesh = new THREE.Mesh(soffitGeom, materials.darkSteel);
  soffitMesh.name = 'DeckUndersideSoffit';
  soffitMesh.position.set(0, DECK_Y - 0.35, 0);
  soffitMesh.castShadow = true;
  soffitMesh.receiveShadow = true;
  group.add(soffitMesh);

  // Stepped low central movable median barrier ("Road Zipper": width 0.28, height 0.42)
  // and inner raised pedestrian curb lips along both roadway edges
  const concreteDeckMatrices = [];
  pushBox(concreteDeckMatrices, 0, DECK_Y + 0.15, 0, 0.28, 0.3, totalLength);
  pushBox(concreteDeckMatrices, 0, DECK_Y + 0.36, 0, 0.17, 0.12, totalLength);
  for (const side of [-1, 1]) {
    // Low inner safety curb lip between traffic shoulder and sidewalk
    pushBox(concreteDeckMatrices, side * innerBarrierX, sidewalkTopY + 0.1, 0, 0.18, 0.2, totalLength);
  }
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.concrete,
      concreteDeckMatrices,
      true,
      true,
      'DeckMedianAndCurbs'
    )
  );

  // Elevated pedestrian sidewalks (|x| = 5.6 .. 7.2, top strictly at DECK_Y + 0.16)
  // Extending down to DECK_Y - 0.38 cleanly seals the cavity between road surface and deck soffit
  const sidewalkHeight = 0.54;
  const sidewalkCenterY = sidewalkTopY - sidewalkHeight * 0.5;
  const sidewalkMatrices = [];
  for (const side of [-1, 1]) {
    pushBox(sidewalkMatrices, side * sidewalkCenterX, sidewalkCenterY, 0, sidewalkWidth, sidewalkHeight, totalLength);
  }
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.sidewalk,
      sidewalkMatrices,
      true,
      true,
      'PedestrianSidewalks'
    )
  );

  // Continuous longitudinal steel fascia plate girders, outer horizontal rails, inner safety rails,
  // upper/lower stiffening truss chords, longitudinal underside floor stringers & approach plate girders
  const continuousOrangeMatrices = [];
  const continuousTrimMatrices = [];

  for (const side of [-1, 1]) {
    // Outer edge steel plate fascia girder spanning DECK_Y - 0.60 .. DECK_Y + 0.45
    pushBox(continuousOrangeMatrices, side * fasciaX, DECK_Y - 0.075, 0, 0.24, 1.05, totalLength);
    // Crisp protruding top fascia girder flange strip catching raking sunset highlights
    pushBox(continuousTrimMatrices, side * (fasciaX + 0.02), DECK_Y + 0.45, 0, 0.38, 0.1, totalLength);

    // Outer Art Deco guardrail continuous horizontal rails (x = ±7.25, top at sidewalkTopY + 1.25 = 34.91)
    pushBox(continuousTrimMatrices, side * outerRailX, sidewalkTopY + 1.2, 0, 0.18, 0.1, totalLength);
    pushBox(continuousOrangeMatrices, side * outerRailX, sidewalkTopY + 1.02, 0, 0.12, 0.06, totalLength);
    pushBox(continuousOrangeMatrices, side * outerRailX, sidewalkTopY + 0.39, 0, 0.14, 0.08, totalLength);

    // Subtle inner roadway/pedestrian steel safety barrier beam (x = ±5.70)
    pushBox(continuousOrangeMatrices, side * innerBarrierX, sidewalkTopY + 0.46, 0, 0.12, 0.22, totalLength);

    // Continuous stiffening truss lower & upper chords across suspension spans (-PYLON_Z .. +PYLON_Z)
    pushBox(continuousOrangeMatrices, side * trussX, lowerChordY, 0, 0.52, 0.44, suspensionLength);
    pushBox(continuousOrangeMatrices, side * trussX, upperChordY, 0, 0.54, 0.38, suspensionLength);
  }

  // Four continuous longitudinal underside steel floor stringers supporting the 6-lane deck
  for (const sx of [-4.2, -1.4, 1.4, 4.2]) {
    pushBox(continuousOrangeMatrices, sx, DECK_Y - 0.62, 0, 0.22, 0.44, totalLength);
  }

  // Approach viaduct twin longitudinal steel plate girders (|z| = PYLON_Z .. APPROACH_END_Z)
  const approachSpanLen = APPROACH_END_Z - PYLON_Z; // 188
  const approachMidZ = (PYLON_Z + APPROACH_END_Z) * 0.5; // 586
  const approachGirderBottomY = DECK_Y - 2.6; // 30.9
  const approachGirderHeight = 2.25;
  const approachGirderCenterY = approachGirderBottomY + approachGirderHeight * 0.5;
  for (const zSign of [-1, 1]) {
    for (const side of [-1, 1]) {
      pushBox(
        continuousOrangeMatrices,
        side * 6.8,
        approachGirderCenterY,
        zSign * approachMidZ,
        0.48,
        approachGirderHeight,
        approachSpanLen
      );
      // Lower flange trim along approach viaduct girders
      pushBox(
        continuousTrimMatrices,
        side * 6.8,
        approachGirderBottomY,
        zSign * approachMidZ,
        0.64,
        0.16,
        approachSpanLen
      );
    }
  }

  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.orangeSteel,
      continuousOrangeMatrices,
      true,
      true,
      'DeckLongitudinalSteelGirders'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.orangeTrim,
      continuousTrimMatrices,
      true,
      true,
      'DeckLongitudinalTrimRails'
    )
  );

  // =========================================================================
  // 2. ICONIC INTERNATIONAL ORANGE ART DECO RAILING BALUSTERS & POSTS
  // =========================================================================
  const balusterMatrices = [];
  const majorPostMatrices = [];

  const balusterSpacing = 1.6; // 5 balusters per 8-unit suspender bay
  const balusterHeight = 0.8; // Spans cleanly from bottom rail above fascia flange up to top handrail
  const balusterCenterY = sidewalkTopY + 0.8;
  const majorPostHeight = 0.98;
  const majorPostCenterY = sidewalkTopY + 0.83;

  // Keep balusters clear of solid main tower legs (z = ±320) and concrete end pylons (z = ±492)
  const isRailingClear = (z) => {
    const az = Math.abs(z);
    if (Math.abs(az - HALF_MAIN_SPAN) < 4.8) return false;
    if (Math.abs(az - PYLON_Z) < 4.8) return false;
    return true;
  };

  const halfSteps = Math.floor((APPROACH_END_Z - 1.6) / balusterSpacing);
  for (let i = -halfSteps; i <= halfSteps; i++) {
    const z = i * balusterSpacing;
    if (!isRailingClear(z)) continue;

    const isMajorPost = i % 5 === 0; // Every 8.0 units, aligned with suspender stations
    for (const side of [-1, 1]) {
      if (isMajorPost) {
        pushBox(majorPostMatrices, side * outerRailX, majorPostCenterY, z, 0.22, majorPostHeight, 0.24);
      } else {
        pushBox(balusterMatrices, side * outerRailX, balusterCenterY, z, 0.06, balusterHeight, 0.06);
      }
    }
  }

  // Inner pedestrian safety barrier stanchions every 4.0 units
  for (let z = -APPROACH_END_Z + 4; z <= APPROACH_END_Z - 4; z += 4.0) {
    if (!isRailingClear(z)) continue;
    for (const side of [-1, 1]) {
      pushBox(balusterMatrices, side * innerBarrierX, sidewalkTopY + 0.32, z, 0.09, 0.44, 0.09);
    }
  }

  const railingPosts = balusterMatrices.length + majorPostMatrices.length;

  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.orangeSteel,
      balusterMatrices,
      false,
      true,
      'RailingBalusters'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.orangeTrim,
      majorPostMatrices,
      true,
      true,
      'RailingMajorArtDecoPosts'
    )
  );

  // =========================================================================
  // 3. ICONIC GOLDEN GATE ART DECO STREETLAMPS (3 InstancedMeshes TOTAL)
  // =========================================================================
  const lampPostMatrices = [];
  const lampArmMatrices = [];
  const lampGlobeMatrices = [];

  const lampX = 6.75;
  const lampSpacing = 24;
  const lanternInwardOffset = 1.47; // Matches center of luminaire hood on _deck_createLampArmGeometry
  const lanternWorldY = sidewalkTopY + 5.0; // Directly beneath luminaire hood (y = 5.20 local)

  const dummyObj = new THREE.Object3D();
  const maxLampK = Math.floor((APPROACH_END_Z - 8) / lampSpacing); // 28 -> z = -672 .. +672

  for (let k = -maxLampK; k <= maxLampK; k++) {
    const z = k * lampSpacing;
    const az = Math.abs(z);
    // Skip right inside tower legs (| |z| - 320 | < 9) and concrete end pylons
    if (Math.abs(az - HALF_MAIN_SPAN) < 9) continue;
    if (Math.abs(az - PYLON_Z) < 6) continue;

    for (const side of [-1, 1]) {
      // 1. Tapered Art Deco post
      dummyObj.position.set(side * lampX, sidewalkTopY, z);
      dummyObj.rotation.set(0, side < 0 ? 0 : Math.PI, 0);
      dummyObj.scale.set(1, 1, 1);
      dummyObj.updateMatrix();
      lampPostMatrices.push(dummyObj.matrix.clone());

      // 2. Cantilevered Art Deco arm extending inward toward traffic lanes
      lampArmMatrices.push(dummyObj.matrix.clone());

      // 3. Glowing Art Deco teardrop lantern globe
      dummyObj.position.set(side * (lampX - lanternInwardOffset), lanternWorldY, z);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.updateMatrix();
      lampGlobeMatrices.push(dummyObj.matrix.clone());
    }
  }

  const lampCount = lampPostMatrices.length;

  const lampPostGeom = _deck_createLampPostGeometry();
  const lampArmGeom = _deck_createLampArmGeometry();
  const lampGlobeGeom = _deck_createLampGlobeGeometry();

  group.add(
    _deck_createInstancedMesh(
      lampPostGeom,
      materials.orangeSteel,
      lampPostMatrices,
      true,
      true,
      'ArtDecoLampPosts'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      lampArmGeom,
      materials.orangeTrim,
      lampArmMatrices,
      true,
      true,
      'ArtDecoLampArms'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      lampGlobeGeom,
      materials.lanternEmissive,
      lampGlobeMatrices,
      false,
      false,
      'ArtDecoLampGlobes'
    )
  );

  // Curated warm non-shadow PointLights spanning the suspension roadway to cast golden
  // dusk/night illumination pools across the asphalt, railings, and tower portals
  const lampLights = [];
  const lightStationsZ = [-400, -240, -80, 80, 240, 400];
  for (let i = 0; i < lightStationsZ.length; i++) {
    const pt = new THREE.PointLight(0xffaa4c, 0, 145, 1.25);
    pt.position.set(0, DECK_Y + 6.0, lightStationsZ[i]);
    pt.castShadow = false;
    group.add(pt);
    lampLights.push(pt);
  }

  // =========================================================================
  // 4. UNDERSIDE STEEL STIFFENING TRUSS (AUTHENTIC WARREN TRUSS WITH VERTICALS)
  // =========================================================================
  const trussOrangeMatrices = [];
  const trussDarkMatrices = [];

  const trussVerticalSpan = upperChordY - lowerChordY; // 3.85
  const trussMidY = (upperChordY + lowerChordY) * 0.5; // 31.225
  const maxBayK = Math.floor(PYLON_Z / SUSPENDER_SPACING); // 61 (z = ±488)

  // Vertical truss posts, upper transverse floor beams, lower transverse struts & sway knee-braces
  // aligned strictly with every 8.0-unit suspender station (-488 .. +488)
  for (let k = -maxBayK; k <= maxBayK; k++) {
    const z = k * SUSPENDER_SPACING;

    // Left & right vertical steel truss posts (x = ±7.3)
    for (const side of [-1, 1]) {
      pushBox(trussOrangeMatrices, side * trussX, trussMidY, z, 0.32, trussVerticalSpan, 0.32);
    }

    // Upper transverse steel plate floor beam spanning x = -7.3 .. +7.3
    pushBox(trussOrangeMatrices, 0, DECK_Y - 0.72, z, trussX * 2, 0.62, 0.28);

    // Lower transverse steel tie strut spanning x = -7.3 .. +7.3
    pushBox(trussDarkMatrices, 0, lowerChordY, z, trussX * 2, 0.28, 0.26);

    // Transverse sway-frame knee braces every 16 units (gives monumental structural depth from below)
    if (k % 2 === 0) {
      for (const side of [-1, 1]) {
        pushBeam(
          trussOrangeMatrices,
          side * trussX,
          lowerChordY + 0.12,
          z,
          side * 4.2,
          DECK_Y - 0.82,
          z,
          0.18,
          0.2
        );
      }
    }
  }

  // Alternating diagonal steel Warren truss struts along both left & right faces
  // plus underside horizontal lateral wind X-bracing in every 8.0-unit bay
  for (let k = -maxBayK; k < maxBayK; k++) {
    const z0 = k * SUSPENDER_SPACING;
    const z1 = (k + 1) * SUSPENDER_SPACING;
    const zMid = (z0 + z1) * 0.5;

    // Mirror-symmetric alternating Warren truss zigzag centered cleanly about mid-span (z = 0)
    const bayIdxFromCenter = Math.floor(Math.abs(zMid) / SUSPENDER_SPACING);
    const riseTowardOuter = bayIdxFromCenter % 2 === 0;
    const startsLow = zMid >= 0 ? riseTowardOuter : !riseTowardOuter;
    const yA = startsLow ? lowerChordY : upperChordY;
    const yB = startsLow ? upperChordY : lowerChordY;

    for (const side of [-1, 1]) {
      pushBeam(trussOrangeMatrices, side * trussX, yA, z0, side * trussX, yB, z1, 0.24, 0.28);
    }

    // Underside horizontal lateral wind X-bracing (stacked cleanly in Y to eliminate center overlap flicker)
    pushBeam(trussDarkMatrices, -trussX, lowerChordY + 0.065, z0, trussX, lowerChordY + 0.065, z1, 0.18, 0.12);
    pushBeam(trussDarkMatrices, trussX, lowerChordY - 0.065, z0, -trussX, lowerChordY - 0.065, z1, 0.18, 0.12);
  }

  // End transition half-bay diagonals & end vertical posts tying cleanly into the Art Deco pylons (z = ±492)
  for (const zSign of [-1, 1]) {
    const zInner = zSign * maxBayK * SUSPENDER_SPACING; // ±488
    const zEnd = zSign * PYLON_Z; // ±492
    for (const side of [-1, 1]) {
      pushBox(trussOrangeMatrices, side * trussX, trussMidY, zEnd, 0.34, trussVerticalSpan, 0.34);
      pushBeam(trussOrangeMatrices, side * trussX, lowerChordY, zInner, side * trussX, upperChordY, zEnd, 0.24, 0.28);
    }
    pushBox(trussOrangeMatrices, 0, DECK_Y - 0.72, zEnd, trussX * 2, 0.62, 0.3);
    pushBox(trussDarkMatrices, 0, lowerChordY, zEnd, trussX * 2, 0.26, 0.26);
  }

  // Approach viaduct underside steel cross-diaphragms & bottom lateral struts (|z| = 504 .. 672)
  for (const zSign of [-1, 1]) {
    for (let az = PYLON_Z + 12; az <= APPROACH_END_Z - 8; az += 12) {
      const z = zSign * az;
      pushBox(trussOrangeMatrices, 0, DECK_Y - 0.72, z, 13.6, 0.56, 0.26);
      pushBox(trussDarkMatrices, 0, approachGirderBottomY + 0.18, z, 13.4, 0.24, 0.24);
    }
  }

  // =========================================================================
  // 5. NORTH & SOUTH APPROACH VIADUCT SUPPORT PIERS & HEADLAND ABUTMENTS
  // =========================================================================
  const approachSteelMatrices = [];
  const approachTrimMatrices = [];
  const approachConcreteMatrices = [];
  const approachWetConcreteMatrices = [];

  // Approach bents positioned cleanly around concrete pylon (492) & anchorage housing (536)
  // extending deeply down to PIER_BOTTOM_Y (-10) so the bridge never floats above headland terrain
  const bentSpecs = [
    { az: 514, pedestalTopY: 8.5 },
    { az: 562, pedestalTopY: 10.5 },
    { az: 592, pedestalTopY: 13.5 },
    { az: 622, pedestalTopY: 16.5 },
    { az: 652, pedestalTopY: 19.5 },
  ];

  const colX = 6.35;
  const capBeamTopY = approachGirderBottomY; // 30.9
  const capBeamHeight = 1.15;
  const capBeamCenterY = capBeamTopY - capBeamHeight * 0.5;
  const colTopY = capBeamTopY - capBeamHeight; // 29.75

  for (const zSign of [-1, 1]) {
    for (let i = 0; i < bentSpecs.length; i++) {
      const { az, pedestalTopY } = bentSpecs[i];
      const z = zSign * az;

      // Wet coastal concrete footing from PIER_BOTTOM_Y (-10) up to y = 3.5
      const wetHeight = 3.5 - PIER_BOTTOM_Y;
      const wetCenterY = PIER_BOTTOM_Y + wetHeight * 0.5;
      pushBox(approachWetConcreteMatrices, 0, wetCenterY, z, 15.8, wetHeight, 3.2);

      // Upper concrete pier tie wall spanning strictly between twin column pedestals
      const upperPedHeight = Math.max(2.0, pedestalTopY - 3.5);
      const upperPedCenterY = 3.5 + upperPedHeight * 0.5;
      const tieWallHeight = Math.min(3.2, upperPedHeight);
      pushBox(approachConcreteMatrices, 0, 3.5 + tieWallHeight * 0.5, z, 10.3, tieWallHeight, 2.1);
      for (const side of [-1, 1]) {
        pushBox(approachConcreteMatrices, side * colX, upperPedCenterY, z, 2.4, upperPedHeight, 2.6);
      }

      // Twin International Orange steel approach bent columns
      const colHeight = colTopY - pedestalTopY;
      const colCenterY = pedestalTopY + colHeight * 0.5;
      for (const side of [-1, 1]) {
        pushBox(approachSteelMatrices, side * colX, colCenterY, z, 1.25, colHeight, 1.45);
        // Column base anchor shoe plate
        pushBox(approachTrimMatrices, side * colX, pedestalTopY + 0.25, z, 1.75, 0.5, 1.85);
      }

      // Heavy Art Deco steel portal cap beam supporting the twin approach girders
      pushBox(approachTrimMatrices, 0, capBeamCenterY, z, 14.8, capBeamHeight, 1.75);

      // Portal horizontal mid-strut & X-bracing between the twin steel columns (offset in Z to avoid overlap)
      if (colHeight > 11.5) {
        const midY = pedestalTopY + colHeight * 0.52;
        pushBox(approachSteelMatrices, 0, midY, z, colX * 2, 0.82, 0.85);
        // Upper X-brace panel
        pushBeam(approachSteelMatrices, -colX, midY, z + 0.12, colX, colTopY - 0.1, z + 0.12, 0.22, 0.36);
        pushBeam(approachSteelMatrices, colX, midY, z - 0.12, -colX, colTopY - 0.1, z - 0.12, 0.22, 0.36);
        // Lower X-brace panel
        pushBeam(approachSteelMatrices, -colX, pedestalTopY + 0.5, z + 0.12, colX, midY, z + 0.12, 0.22, 0.36);
        pushBeam(approachSteelMatrices, colX, pedestalTopY + 0.5, z - 0.12, -colX, midY, z - 0.12, 0.22, 0.36);
      } else {
        // Single X-brace portal bay on higher-terrain inland bents
        pushBeam(approachSteelMatrices, -colX, pedestalTopY + 0.5, z + 0.12, colX, colTopY - 0.1, z + 0.12, 0.22, 0.36);
        pushBeam(approachSteelMatrices, colX, pedestalTopY + 0.5, z - 0.12, -colX, colTopY - 0.1, z - 0.12, 0.22, 0.36);
      }
    }

    // Solid concrete headland abutment anchoring approach ends cleanly beneath deck soffit into Marin & Presidio bluffs
    const abutZ = zSign * (APPROACH_END_Z - 2.5);
    const abutTopY = DECK_Y - 0.42; // Stops strictly below underside soffit (zero Z-fighting with roadway)
    const abutHeight = abutTopY - PIER_BOTTOM_Y;
    pushBox(approachConcreteMatrices, 0, PIER_BOTTOM_Y + abutHeight * 0.5, abutZ, 16.4, abutHeight, 5.2);
    // Flanking Art Deco concrete abutment wing-walls cleanly outside fascia girders
    for (const side of [-1, 1]) {
      pushBox(approachConcreteMatrices, side * 8.15, DECK_Y + 0.65, abutZ, 1.0, 2.6, 5.4);
    }
  }

  // Record exact instanced stiffening truss member count for automated verification
  const trussInstances = trussOrangeMatrices.length + trussDarkMatrices.length;

  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.orangeSteel,
      trussOrangeMatrices,
      true,
      true,
      'StiffeningTrussOrangeSteel'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.darkSteel,
      trussDarkMatrices,
      false,
      true,
      'StiffeningTrussDarkBracing'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.orangeSteel,
      approachSteelMatrices,
      true,
      true,
      'ApproachViaductSteelBents'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.orangeTrim,
      approachTrimMatrices,
      true,
      true,
      'ApproachViaductSteelCaps'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.concrete,
      approachConcreteMatrices,
      true,
      true,
      'ApproachViaductConcretePiers'
    )
  );
  group.add(
    _deck_createInstancedMesh(
      unitBox,
      materials.concreteWet,
      approachWetConcreteMatrices,
      false,
      true,
      'ApproachViaductWetFootings'
    )
  );

  const stats = {
    trussInstances,
    railingPosts,
    lampCount,
  };

  /**
   * Dynamically modulates Art Deco streetlamp lantern glow and roadway warm light pools
   * according to the active lighting preset intensity (sunset / morning / night).
   */
  function update(dt, elapsed, bridgeLightsIntensity) {
    const intensity = typeof bridgeLightsIntensity === 'number' ? bridgeLightsIntensity : 0.65;

    // Smoothly drive iconic golden streetlamp necklace emissive intensity
    if (materials.lanternEmissive) {
      materials.lanternEmissive.emissiveIntensity = 0.15 + intensity * 2.4;
    }

    // Drive warm golden roadway point light pools (dim in morning, warm dusk glow, radiant at night)
    const poolIntensity = Math.max(0, (intensity - 0.12) * 11.5);
    for (let i = 0; i < lampLights.length; i++) {
      lampLights[i].intensity = poolIntensity;
    }
  }

  // Initialize default sunset lighting appearance immediately
  update(0, 0, 0.65);

  return {
    group,
    lampLights,
    stats,
    update,
  };
}
