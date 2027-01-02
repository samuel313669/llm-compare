import * as THREE from 'three';
import { BRIDGE_CONFIG, getCableY, isSuspenderClear } from '../config.js';

/**
 * Computes the exact analytical slope dy/dz of the Golden Gate Bridge main suspension cable
 * at longitudinal coordinate z, matching getCableY(z) without finite-difference jitter.
 *
 * @param {number} z Longitudinal bridge coordinate
 * @returns {number} Local derivative dy/dz
 */
function _cable_getCableSlope(z) {
  const az = Math.abs(z);
  const sign = z === 0 ? 0 : Math.sign(z);
  const {
    HALF_MAIN_SPAN,
    PYLON_Z,
    ANCHORAGE_Z,
    TOWER_TOP_Y,
    CABLE_MID_Y,
    PYLON_CABLE_Y,
    ANCHORAGE_Y,
    SIDE_SPAN_SAG,
  } = BRIDGE_CONFIG;

  if (az < HALF_MAIN_SPAN) {
    const u = az / HALF_MAIN_SPAN;
    const k = 1.15;
    const dParabolaDu = 2 * u;
    const dCatenaryDu = (k * Math.sinh(k * u)) / (Math.cosh(k) - 1);
    const dCurveDu = 0.82 * dParabolaDu + 0.18 * dCatenaryDu;
    const dyDaz = ((TOWER_TOP_Y - CABLE_MID_Y) / HALF_MAIN_SPAN) * dCurveDu;
    return sign * dyDaz;
  }

  if (az < PYLON_Z) {
    const spanLen = PYLON_Z - HALF_MAIN_SPAN;
    const t = (az - HALF_MAIN_SPAN) / spanLen;
    const dyDt = PYLON_CABLE_Y - TOWER_TOP_Y - SIDE_SPAN_SAG * 4 * (1 - 2 * t);
    return sign * (dyDt / spanLen);
  }

  if (az <= ANCHORAGE_Z) {
    const dyDaz = (ANCHORAGE_Y - PYLON_CABLE_Y) / (ANCHORAGE_Z - PYLON_Z);
    return sign * dyDaz;
  }

  return 0;
}

/**
 * Samples getCableY(z) in the YZ plane (x = 0) across [zStart, zEnd] and returns
 * a smooth, overshoot-free Three.js Curve (LineCurve3 for straight backstays,
 * centripetal CatmullRomCurve3 for parabolic/catenary spans).
 *
 * @param {number} zStart Start longitudinal coordinate
 * @param {number} zEnd End longitudinal coordinate
 * @param {number} sampleCount Number of intervals to sample
 * @param {boolean} isLinear True for straight tensioned backstay spans
 * @returns {THREE.Curve<THREE.Vector3>}
 */
function _cable_createSpanCurve(zStart, zEnd, sampleCount, isLinear) {
  if (isLinear) {
    return new THREE.LineCurve3(
      new THREE.Vector3(0, getCableY(zStart), zStart),
      new THREE.Vector3(0, getCableY(zEnd), zEnd)
    );
  }

  const pts = [];
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const z = zStart + (zEnd - zStart) * t;
    pts.push(new THREE.Vector3(0, getCableY(z), z));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/**
 * Builds an authentic cast-steel collared cable band clamp geometry rotated around +Y
 * (the local cable axis), featuring beveled ends, stepped retaining shoulders,
 * twin suspender rope grooves, and a central bolted rib.
 *
 * @param {number} r Main cable radius
 * @returns {THREE.LatheGeometry}
 */
function _cable_createBandGeometry(r) {
  const profile = [
    new THREE.Vector2(r * 1.00, -0.64),
    new THREE.Vector2(r * 1.18, -0.60),
    new THREE.Vector2(r * 1.24, -0.52),
    new THREE.Vector2(r * 1.38, -0.46),
    new THREE.Vector2(r * 1.38, -0.34),
    new THREE.Vector2(r * 1.25, -0.30),
    new THREE.Vector2(r * 1.25, -0.14),
    new THREE.Vector2(r * 1.42, -0.09),
    new THREE.Vector2(r * 1.42, 0.09),
    new THREE.Vector2(r * 1.25, 0.14),
    new THREE.Vector2(r * 1.25, 0.30),
    new THREE.Vector2(r * 1.38, 0.34),
    new THREE.Vector2(r * 1.38, 0.46),
    new THREE.Vector2(r * 1.24, 0.52),
    new THREE.Vector2(r * 1.18, 0.60),
    new THREE.Vector2(r * 1.00, 0.64),
  ];

  const geo = new THREE.LatheGeometry(profile, 14);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the procedural Golden Gate Bridge suspension cable system:
 * - Left & right main suspension cables split cleanly at tower/pylon saddles (zero spline ringing)
 * - Smooth G1-continuous rounded saddle transition caps & anchorage entry collars
 * - GPU-instanced tilted cast-steel cable band clamps at every suspender station
 * - GPU-instanced twin vertical steel suspender ropes with exact deck-to-cable endpoints
 * - GPU-instanced deck edge girder suspender socket blocks
 *
 * @param {ReturnType<import('./materials.js').createBridgeMaterials>} materials
 * @returns {{
 *   group: THREE.Group,
 *   mainCables: THREE.Mesh[],
 *   suspenderMesh: THREE.InstancedMesh,
 *   cableBandsMesh: THREE.InstancedMesh,
 *   stats: { mainCableMeshes: number, suspenderCount: number, cableBandCount: number, stationCount: number, saddleCapCount: number }
 * }}
 */
export function createBridgeCables(materials) {
  const group = new THREE.Group();
  group.name = 'BridgeCables';

  const {
    HALF_MAIN_SPAN,
    PYLON_Z,
    ANCHORAGE_Z,
    DECK_Y,
    CABLE_X,
    TOWER_TOP_Y,
    PYLON_CABLE_Y,
    ANCHORAGE_Y,
    MAIN_CABLE_RADIUS,
    SUSPENDER_SPACING,
    SUSPENDER_RADIUS,
  } = BRIDGE_CONFIG;

  const sideXs = [-CABLE_X, CABLE_X];
  const sideLabels = ['West', 'East'];
  const radialSegments = 14;

  // ---------------------------------------------------------------------------
  // 1. Main Suspension Cables (5 clean segments per side, shared YZ geometries)
  // ---------------------------------------------------------------------------
  const spanSpecs = [
    {
      key: 'NorthBackstay',
      zStart: -ANCHORAGE_Z,
      zEnd: -PYLON_Z,
      segments: 12,
      isLinear: true,
    },
    {
      key: 'NorthSideSpan',
      zStart: -PYLON_Z,
      zEnd: -HALF_MAIN_SPAN,
      segments: 48,
      isLinear: false,
    },
    {
      key: 'MainSpan',
      zStart: -HALF_MAIN_SPAN,
      zEnd: HALF_MAIN_SPAN,
      segments: 128,
      isLinear: false,
    },
    {
      key: 'SouthSideSpan',
      zStart: HALF_MAIN_SPAN,
      zEnd: PYLON_Z,
      segments: 48,
      isLinear: false,
    },
    {
      key: 'SouthBackstay',
      zStart: PYLON_Z,
      zEnd: ANCHORAGE_Z,
      segments: 12,
      isLinear: true,
    },
  ];

  const mainCables = [];
  for (let s = 0; s < spanSpecs.length; s++) {
    const spec = spanSpecs[s];
    const curve = _cable_createSpanCurve(spec.zStart, spec.zEnd, spec.segments, spec.isLinear);
    const tubeGeo = new THREE.TubeGeometry(
      curve,
      spec.segments,
      MAIN_CABLE_RADIUS,
      radialSegments,
      false
    );

    for (let sideIdx = 0; sideIdx < sideXs.length; sideIdx++) {
      const mesh = new THREE.Mesh(tubeGeo, materials.orangeCable);
      mesh.position.x = sideXs[sideIdx];
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `MainCable_${sideLabels[sideIdx]}_${spec.key}`;
      group.add(mesh);
      mainCables.push(mesh);
    }
  }

  // Reusable transform temporaries
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3(1, 1, 1);
  const dummyMat = new THREE.Matrix4();
  const identityQuat = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);

  // ---------------------------------------------------------------------------
  // 2. Smooth Rounded Cable-Saddle Transition Caps & Pylon/Anchorage Collars
  //    A sphere of radius R centered at the exact junction of two tubes of radius R
  //    forms a mathematically G1-continuous (tangent-matched, zero-seam) rounded bend.
  // ---------------------------------------------------------------------------
  const saddleCapNodes = [];
  for (let sideIdx = 0; sideIdx < sideXs.length; sideIdx++) {
    const x = sideXs[sideIdx];
    // 4 Tower saddles (±CABLE_X, TOWER_TOP_Y, ±HALF_MAIN_SPAN)
    saddleCapNodes.push({ x, y: TOWER_TOP_Y, z: -HALF_MAIN_SPAN });
    saddleCapNodes.push({ x, y: TOWER_TOP_Y, z: HALF_MAIN_SPAN });
    // 4 Pylon saddles (±CABLE_X, PYLON_CABLE_Y, ±PYLON_Z)
    saddleCapNodes.push({ x, y: PYLON_CABLE_Y, z: -PYLON_Z });
    saddleCapNodes.push({ x, y: PYLON_CABLE_Y, z: PYLON_Z });
    // 4 Anchorage cable end caps (±CABLE_X, ANCHORAGE_Y, ±ANCHORAGE_Z)
    saddleCapNodes.push({ x, y: ANCHORAGE_Y, z: -ANCHORAGE_Z });
    saddleCapNodes.push({ x, y: ANCHORAGE_Y, z: ANCHORAGE_Z });
  }

  const saddleCapGeo = new THREE.SphereGeometry(MAIN_CABLE_RADIUS * 1.006, 20, 14);
  const saddleCapsMesh = new THREE.InstancedMesh(
    saddleCapGeo,
    materials.orangeCable,
    saddleCapNodes.length
  );
  saddleCapsMesh.name = 'CableSaddleTransitionCaps';
  saddleCapsMesh.castShadow = true;
  saddleCapsMesh.receiveShadow = true;

  for (let i = 0; i < saddleCapNodes.length; i++) {
    const node = saddleCapNodes[i];
    dummyPos.set(node.x, node.y, node.z);
    dummyScale.set(1, 1, 1);
    dummyMat.compose(dummyPos, identityQuat, dummyScale);
    saddleCapsMesh.setMatrixAt(i, dummyMat);
  }
  saddleCapsMesh.instanceMatrix.needsUpdate = true;
  if (typeof saddleCapsMesh.computeBoundingBox === 'function') saddleCapsMesh.computeBoundingBox();
  if (typeof saddleCapsMesh.computeBoundingSphere === 'function') {
    saddleCapsMesh.computeBoundingSphere();
  }
  group.add(saddleCapsMesh);

  // Cast-steel pylon saddle collar sleeves & concrete anchorage cable entry collars
  const pylonCollarGeo = new THREE.CylinderGeometry(
    MAIN_CABLE_RADIUS * 1.24,
    MAIN_CABLE_RADIUS * 1.24,
    1.6,
    14
  );
  const pylonCollarsMesh = new THREE.InstancedMesh(pylonCollarGeo, materials.orangeTrim, 4);
  pylonCollarsMesh.name = 'PylonSaddleCollars';
  pylonCollarsMesh.castShadow = true;
  pylonCollarsMesh.receiveShadow = true;

  const anchorCollarGeo = new THREE.CylinderGeometry(
    MAIN_CABLE_RADIUS * 1.36,
    MAIN_CABLE_RADIUS * 1.36,
    1.0,
    14
  );
  const anchorCollarsMesh = new THREE.InstancedMesh(anchorCollarGeo, materials.darkSteel, 4);
  anchorCollarsMesh.name = 'AnchorageEntryCollars';
  anchorCollarsMesh.castShadow = true;
  anchorCollarsMesh.receiveShadow = true;

  let collarIdx = 0;
  for (let sideIdx = 0; sideIdx < sideXs.length; sideIdx++) {
    const x = sideXs[sideIdx];
    for (let endSign = -1; endSign <= 1; endSign += 2) {
      // Pylon saddle collar aligned to mean incoming/outgoing cable tangent
      const zPylon = endSign * PYLON_Z;
      const slopeIn = _cable_getCableSlope(zPylon - endSign * 0.5);
      const slopeOut = _cable_getCableSlope(zPylon + endSign * 0.5);
      const avgPylonSlope = (slopeIn + slopeOut) * 0.5;
      const pylonAngle = Math.atan2(avgPylonSlope, 1);
      dummyPos.set(x, PYLON_CABLE_Y, zPylon);
      dummyQuat.setFromAxisAngle(xAxis, Math.PI * 0.5 - pylonAngle);
      dummyScale.set(1, 1, 1);
      dummyMat.compose(dummyPos, dummyQuat, dummyScale);
      pylonCollarsMesh.setMatrixAt(collarIdx, dummyMat);

      // Anchorage entry collar aligned along the straight backstay slope
      const zAnchor = endSign * ANCHORAGE_Z;
      const backstaySlope = _cable_getCableSlope(zAnchor - endSign * 0.5);
      const anchorAngle = Math.atan2(backstaySlope, 1);
      dummyPos.set(x, ANCHORAGE_Y, zAnchor);
      dummyQuat.setFromAxisAngle(xAxis, Math.PI * 0.5 - anchorAngle);
      dummyScale.set(1, 1, 1);
      dummyMat.compose(dummyPos, dummyQuat, dummyScale);
      anchorCollarsMesh.setMatrixAt(collarIdx, dummyMat);

      collarIdx++;
    }
  }
  pylonCollarsMesh.instanceMatrix.needsUpdate = true;
  if (typeof pylonCollarsMesh.computeBoundingBox === 'function') {
    pylonCollarsMesh.computeBoundingBox();
  }
  if (typeof pylonCollarsMesh.computeBoundingSphere === 'function') {
    pylonCollarsMesh.computeBoundingSphere();
  }
  group.add(pylonCollarsMesh);

  anchorCollarsMesh.instanceMatrix.needsUpdate = true;
  if (typeof anchorCollarsMesh.computeBoundingBox === 'function') {
    anchorCollarsMesh.computeBoundingBox();
  }
  if (typeof anchorCollarsMesh.computeBoundingSphere === 'function') {
    anchorCollarsMesh.computeBoundingSphere();
  }
  group.add(anchorCollarsMesh);

  // ---------------------------------------------------------------------------
  // 3. Suspender Station Sampling (aligned to 8.0-unit truss/tower grid)
  // ---------------------------------------------------------------------------
  const maxStationZ =
    Math.floor((PYLON_Z - 8) / SUSPENDER_SPACING) * SUSPENDER_SPACING;
  const stationZs = [];
  for (let z = -maxStationZ; z <= maxStationZ + 1e-6; z += SUSPENDER_SPACING) {
    const zClean = Math.round(z * 1000) / 1000;
    if (isSuspenderClear(zClean)) {
      stationZs.push(zClean);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Cast-Steel Cable Band Clamps (ONE InstancedMesh across both sides)
  // ---------------------------------------------------------------------------
  const totalBands = stationZs.length * sideXs.length;
  const bandGeo = _cable_createBandGeometry(MAIN_CABLE_RADIUS);
  const cableBandsMesh = new THREE.InstancedMesh(bandGeo, materials.orangeTrim, totalBands);
  cableBandsMesh.name = 'BridgeCableBands';
  cableBandsMesh.castShadow = true;
  cableBandsMesh.receiveShadow = true;

  let bandIdx = 0;
  for (let sideIdx = 0; sideIdx < sideXs.length; sideIdx++) {
    const x = sideXs[sideIdx];
    for (let i = 0; i < stationZs.length; i++) {
      const z = stationZs[i];
      const y = getCableY(z);
      const slope = _cable_getCableSlope(z);
      const slopeAngle = Math.atan2(slope, 1);

      // Rotate local +Y axis onto tangent (0, sin(slopeAngle), cos(slopeAngle))
      dummyPos.set(x, y, z);
      dummyQuat.setFromAxisAngle(xAxis, Math.PI * 0.5 - slopeAngle);
      dummyScale.set(1, 1, 1);
      dummyMat.compose(dummyPos, dummyQuat, dummyScale);
      cableBandsMesh.setMatrixAt(bandIdx++, dummyMat);
    }
  }
  cableBandsMesh.instanceMatrix.needsUpdate = true;
  if (typeof cableBandsMesh.computeBoundingBox === 'function') cableBandsMesh.computeBoundingBox();
  if (typeof cableBandsMesh.computeBoundingSphere === 'function') {
    cableBandsMesh.computeBoundingSphere();
  }
  group.add(cableBandsMesh);

  // ---------------------------------------------------------------------------
  // 5. Dense Vertical Twin Steel Suspender Ropes (ONE InstancedMesh)
  //    Every rope connects strictly from yBottom = DECK_Y + 0.35 up to getCableY(zRope).
  // ---------------------------------------------------------------------------
  const yBottom = DECK_Y + 0.35;
  const twinZOffsets = [-0.22, 0.22];
  const totalSuspenders = stationZs.length * sideXs.length * twinZOffsets.length;

  const suspenderGeo = new THREE.CylinderGeometry(
    SUSPENDER_RADIUS,
    SUSPENDER_RADIUS,
    1,
    6
  );
  const suspenderMesh = new THREE.InstancedMesh(
    suspenderGeo,
    materials.suspenderWire,
    totalSuspenders
  );
  suspenderMesh.name = 'BridgeSuspenderRopes';
  suspenderMesh.castShadow = false;
  suspenderMesh.receiveShadow = true;

  // Compact cast-steel deck socket blocks anchoring each twin suspender pair into the edge girder
  const socketGeo = new THREE.BoxGeometry(0.46, 0.56, 0.84);
  const socketBlocksMesh = new THREE.InstancedMesh(
    socketGeo,
    materials.darkSteel,
    totalBands
  );
  socketBlocksMesh.name = 'SuspenderDeckSockets';
  socketBlocksMesh.castShadow = false;
  socketBlocksMesh.receiveShadow = true;

  let ropeIdx = 0;
  let socketIdx = 0;
  for (let sideIdx = 0; sideIdx < sideXs.length; sideIdx++) {
    const x = sideXs[sideIdx];
    for (let i = 0; i < stationZs.length; i++) {
      const zStation = stationZs[i];

      // Twin closely spaced vertical steel ropes at this station
      for (let t = 0; t < twinZOffsets.length; t++) {
        const zRope = zStation + twinZOffsets[t];
        const yTop = getCableY(zRope);
        const length = yTop - yBottom;
        const yMid = (yTop + yBottom) * 0.5;

        dummyPos.set(x, yMid, zRope);
        dummyScale.set(1, length, 1);
        dummyMat.compose(dummyPos, identityQuat, dummyScale);
        suspenderMesh.setMatrixAt(ropeIdx++, dummyMat);
      }

      // Shared cast-steel deck edge girder socket block at station base
      dummyPos.set(x, yBottom + 0.14, zStation);
      dummyScale.set(1, 1, 1);
      dummyMat.compose(dummyPos, identityQuat, dummyScale);
      socketBlocksMesh.setMatrixAt(socketIdx++, dummyMat);
    }
  }

  suspenderMesh.instanceMatrix.needsUpdate = true;
  if (typeof suspenderMesh.computeBoundingBox === 'function') suspenderMesh.computeBoundingBox();
  if (typeof suspenderMesh.computeBoundingSphere === 'function') {
    suspenderMesh.computeBoundingSphere();
  }
  group.add(suspenderMesh);

  socketBlocksMesh.instanceMatrix.needsUpdate = true;
  if (typeof socketBlocksMesh.computeBoundingBox === 'function') {
    socketBlocksMesh.computeBoundingBox();
  }
  if (typeof socketBlocksMesh.computeBoundingSphere === 'function') {
    socketBlocksMesh.computeBoundingSphere();
  }
  group.add(socketBlocksMesh);

  const stats = {
    mainCableMeshes: mainCables.length,
    suspenderCount: suspenderMesh.count,
    cableBandCount: cableBandsMesh.count,
    stationCount: stationZs.length,
    saddleCapCount: 8,
  };

  return {
    group,
    mainCables,
    suspenderMesh,
    cableBandsMesh,
    stats,
  };
}
