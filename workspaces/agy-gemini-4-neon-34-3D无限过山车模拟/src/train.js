import * as THREE from 'three';
import { TRACK_GAUGE, RAIL_RADIUS } from './track.js';

const TRAIN_HALF_GAUGE = TRACK_GAUGE * 0.5;
const TRAIN_ROAD_WHEEL_RADIUS = 0.12;
const TRAIN_UPSTOP_WHEEL_RADIUS = 0.082;
const TRAIN_GUIDE_WHEEL_RADIUS = 0.072;
const TRAIN_HITCH_Y = 0.34;
const TRAIN_HITCH_Z = 1.15;

/**
 * Shared PBR material palette for the 4-car Sunset Hypercoaster train.
 */
function trainCreateMaterials() {
  return {
    crimsonBody: new THREE.MeshStandardMaterial({
      color: 0xc81e3b,
      emissive: 0x26080f,
      metalness: 0.72,
      roughness: 0.24,
    }),
    crimsonDark: new THREE.MeshStandardMaterial({
      color: 0x7c1125,
      emissive: 0x160409,
      metalness: 0.62,
      roughness: 0.34,
    }),
    pearlSilver: new THREE.MeshStandardMaterial({
      color: 0xe6ecf5,
      emissive: 0x141620,
      metalness: 0.78,
      roughness: 0.22,
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0x2c1d09,
      metalness: 0.88,
      roughness: 0.19,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xf6f9fe,
      emissive: 0x1d1c22,
      metalness: 0.96,
      roughness: 0.09,
    }),
    brushedSteel: new THREE.MeshStandardMaterial({
      color: 0xcbd5e4,
      metalness: 0.86,
      roughness: 0.22,
    }),
    gunmetal: new THREE.MeshStandardMaterial({
      color: 0x2b3242,
      metalness: 0.78,
      roughness: 0.34,
    }),
    carbonFloor: new THREE.MeshStandardMaterial({
      color: 0x1b1f2a,
      metalness: 0.25,
      roughness: 0.76,
    }),
    rubberGrip: new THREE.MeshStandardMaterial({
      color: 0x181b24,
      metalness: 0.06,
      roughness: 0.88,
    }),
    lapPad: new THREE.MeshStandardMaterial({
      color: 0x232733,
      emissive: 0x101119,
      metalness: 0.1,
      roughness: 0.82,
    }),
    seatLeather: new THREE.MeshStandardMaterial({
      color: 0x1e2230,
      metalness: 0.12,
      roughness: 0.66,
    }),
    seatBolster: new THREE.MeshStandardMaterial({
      color: 0x9f1832,
      metalness: 0.28,
      roughness: 0.56,
    }),
    safetyOrange: new THREE.MeshStandardMaterial({
      color: 0xff6b1a,
      emissive: 0xff5200,
      emissiveIntensity: 0.65,
      metalness: 0.35,
      roughness: 0.32,
    }),
    lockGreenLed: new THREE.MeshStandardMaterial({
      color: 0x34f59d,
      emissive: 0x10e880,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    }),
    amberGlow: new THREE.MeshStandardMaterial({
      color: 0xffc65c,
      emissive: 0xff941a,
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.2,
    }),
    headlightLed: new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xfff3d1,
      emissiveIntensity: 2.3,
      roughness: 0.15,
    }),
    taillightLed: new THREE.MeshStandardMaterial({
      color: 0xff3b52,
      emissive: 0xff1e38,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
    roadWheelTread: new THREE.MeshStandardMaterial({
      color: 0xe39e25,
      metalness: 0.18,
      roughness: 0.42,
    }),
    auxWheelTread: new THREE.MeshStandardMaterial({
      color: 0xcf3a36,
      metalness: 0.2,
      roughness: 0.44,
    }),
    wheelHub: new THREE.MeshStandardMaterial({
      color: 0xdce4f0,
      metalness: 0.85,
      roughness: 0.22,
    }),
  };
}

/**
 * Evaluates the sculpted lead nose cross-section parameters at normalized station t in [0, 1]
 * from cockpit cowl (t = 0, z = -0.92) to aerodynamic nose tip (t = 1, z = -1.85).
 */
function trainEvalNoseSection(t) {
  const z = -0.92 - 0.93 * t;
  const halfW = 0.67 * (1.0 - 0.36 * Math.pow(t, 1.32));
  const yBot = 0.30 + 0.10 * t * t;
  const yChine = 0.36 + 0.09 * Math.pow(t, 1.2);
  const yBelt = 0.59 - 0.08 * Math.pow(t, 1.15);
  const yFender = 0.72 - 0.17 * Math.pow(t, 1.12);
  const yCrown = 0.76 - 0.20 * Math.pow(t, 1.08);
  return { z, halfW, yBot, yChine, yBelt, yFender, yCrown };
}

/**
 * Generates a smooth, outward-wound sculpted aerodynamic nose cowling BufferGeometry
 * extending from z = -0.92 forward to z = -1.85.
 */
function trainCreateNoseLoftGeometry() {
  const stations = 12;
  const ringPts = 16;

  const positions = [];
  const indices = [];

  const getRingPoints = (t) => {
    const s = trainEvalNoseSection(t);
    const w = s.halfW;
    const midFlank = s.yChine + 0.46 * (s.yBelt - s.yChine);
    const shoulderY = s.yFender + 0.58 * (s.yCrown - s.yFender);
    // CCW in XY plane when viewed from +Z -> outward normals with (a, b, d) & (b, c, d)
    return [
      [0.0, s.yBot],
      [0.58 * w, s.yBot],
      [0.86 * w, s.yChine],
      [1.0 * w, midFlank],
      [0.97 * w, s.yBelt],
      [0.86 * w, s.yFender],
      [0.60 * w, shoulderY],
      [0.26 * w, s.yCrown - 0.008],
      [0.0, s.yCrown],
      [-0.26 * w, s.yCrown - 0.008],
      [-0.60 * w, shoulderY],
      [-0.86 * w, s.yFender],
      [-0.97 * w, s.yBelt],
      [-1.0 * w, midFlank],
      [-0.86 * w, s.yChine],
      [-0.58 * w, s.yBot],
    ];
  };

  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const sec = trainEvalNoseSection(t);
    const ring = getRingPoints(t);
    for (let j = 0; j < ringPts; j++) {
      positions.push(ring[j][0], ring[j][1], sec.z);
    }
  }

  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < ringPts; j++) {
      const jNext = (j + 1) % ringPts;
      const a = i * ringPts + j;
      const b = (i + 1) * ringPts + j;
      const c = (i + 1) * ringPts + jNext;
      const d = i * ringPts + jNext;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Front bullet nose cap (facing -Z)
  const frontSec = trainEvalNoseSection(1.0);
  const frontCenterIdx = positions.length / 3;
  positions.push(0, (frontSec.yBot + frontSec.yCrown) * 0.5, frontSec.z - 0.045);
  const frontRingStart = stations * ringPts;
  for (let j = 0; j < ringPts; j++) {
    const jNext = (j + 1) % ringPts;
    indices.push(frontCenterIdx, frontRingStart + jNext, frontRingStart + j);
  }

  // Rear cowl bulkhead cap (facing +Z)
  const rearSec = trainEvalNoseSection(0.0);
  const rearCenterIdx = positions.length / 3;
  positions.push(0, (rearSec.yBot + rearSec.yCrown) * 0.5, rearSec.z);
  for (let j = 0; j < ringPts; j++) {
    const jNext = (j + 1) % ringPts;
    indices.push(rearCenterIdx, j, jNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Shared reusable primitive geometries across all 4 cars and 8 wheel bogies.
 */
function trainCreateSharedGeometries() {
  return {
    roadWheelTire: new THREE.CylinderGeometry(
      TRAIN_ROAD_WHEEL_RADIUS,
      TRAIN_ROAD_WHEEL_RADIUS,
      0.09,
      14
    ),
    roadWheelHub: new THREE.CylinderGeometry(
      TRAIN_ROAD_WHEEL_RADIUS * 0.56,
      TRAIN_ROAD_WHEEL_RADIUS * 0.56,
      0.102,
      10
    ),
    roadWheelSpoke: new THREE.BoxGeometry(0.112, TRAIN_ROAD_WHEEL_RADIUS * 1.4, 0.022),
    upstopTire: new THREE.CylinderGeometry(
      TRAIN_UPSTOP_WHEEL_RADIUS,
      TRAIN_UPSTOP_WHEEL_RADIUS,
      0.075,
      12
    ),
    upstopHub: new THREE.CylinderGeometry(
      TRAIN_UPSTOP_WHEEL_RADIUS * 0.52,
      TRAIN_UPSTOP_WHEEL_RADIUS * 0.52,
      0.086,
      8
    ),
    upstopSpoke: new THREE.BoxGeometry(0.094, TRAIN_UPSTOP_WHEEL_RADIUS * 1.35, 0.018),
    guideTire: new THREE.CylinderGeometry(
      TRAIN_GUIDE_WHEEL_RADIUS,
      TRAIN_GUIDE_WHEEL_RADIUS,
      0.068,
      12
    ),
    guideHub: new THREE.CylinderGeometry(
      TRAIN_GUIDE_WHEEL_RADIUS * 0.52,
      TRAIN_GUIDE_WHEEL_RADIUS * 0.52,
      0.078,
      8
    ),
    guideSpoke: new THREE.BoxGeometry(TRAIN_GUIDE_WHEEL_RADIUS * 1.35, 0.084, 0.018),
    bogieCrossBeam: new THREE.BoxGeometry(TRACK_GAUGE + 0.16, 0.085, 0.18),
    bogieSidePlate: new THREE.BoxGeometry(0.055, 0.46, 0.24),
    bogieDamper: new THREE.CylinderGeometry(0.042, 0.046, 0.14, 8),
    hitchSocket: new THREE.CylinderGeometry(0.065, 0.072, 0.12, 10),
    seatCushion: new THREE.BoxGeometry(0.46, 0.11, 0.48),
    seatBack: new THREE.BoxGeometry(0.46, 0.62, 0.11),
    seatSideWing: new THREE.BoxGeometry(0.075, 0.48, 0.22),
    seatHeadrest: new THREE.BoxGeometry(0.32, 0.20, 0.11),
    seatShoulderStripe: new THREE.BoxGeometry(0.40, 0.045, 0.122),
  };
}

/**
 * Builds one spinning coaster wheel with visible spoke/bolt marker so rotation is crisp.
 * For axis === 'x', cylinder axis aligns with local X (road & up-stop wheels).
 * For axis === 'y', cylinder axis aligns with local Y (side guide wheels).
 */
function trainCreateWheelAssembly(tireGeo, hubGeo, spokeGeo, treadMat, hubMat, boltMat, axis, radius, spinSign) {
  const pivot = new THREE.Group();
  pivot.userData = { axis, radius, spinSign };

  const tire = new THREE.Mesh(tireGeo, treadMat);
  if (axis === 'x') {
    tire.rotation.z = Math.PI * 0.5;
  }
  pivot.add(tire);
  return pivot;
}

/**
 * Builds a complete dual-rail hypercoaster wheel bogie at local Z = zOffset.
 * Left & right assemblies sit at x = ±TRACK_GAUGE * 0.5 (±0.62m):
 * - Road wheels resting directly on rail top (y = +RAIL_RADIUS + 0.12)
 * - Up-stop wheels gripping directly below rail (y = -RAIL_RADIUS - 0.082)
 * - Side guide wheels hugging rail outer flanks (x = ±(halfG + RAIL_RADIUS + 0.072), y = 0)
 */
function trainCreateWheelBogie(zOffset, mats, geos, wheelsOut) {
  const bogie = new THREE.Group();
  bogie.name = `WheelBogie_${zOffset < 0 ? 'Front' : 'Rear'}`;
  bogie.position.set(0, 0, zOffset);

  // Transverse structural axle bolster bridging left & right wheel carriers above the lift chain
  const crossBeam = new THREE.Mesh(geos.bogieCrossBeam, mats.gunmetal);
  crossBeam.position.set(0, RAIL_RADIUS + 0.145, 0);
  crossBeam.castShadow = true;
  bogie.add(crossBeam);

  for (const side of [-1, 1]) {
    const railX = side * TRAIN_HALF_GAUGE;

    // Outer forged C-bracket yoke holding road, up-stop, and side guide spindles
    const sidePlate = new THREE.Mesh(geos.bogieSidePlate, mats.gunmetal);
    sidePlate.position.set(railX + side * 0.12, 0.02, 0);
    sidePlate.castShadow = true;
    bogie.add(sidePlate);

    // Suspension damper pillar linking bogie beam up to chassis underbody
    const damper = new THREE.Mesh(geos.bogieDamper, mats.brushedSteel);
    damper.position.set(railX * 0.82, RAIL_RADIUS + 0.22, 0);
    bogie.add(damper);

    // 1. Main Road Wheel resting cleanly on rail top (+RAIL_RADIUS + 0.12)
    const roadWheel = trainCreateWheelAssembly(
      geos.roadWheelTire,
      geos.roadWheelHub,
      geos.roadWheelSpoke,
      mats.roadWheelTread,
      mats.wheelHub,
      mats.gunmetal,
      'x',
      TRAIN_ROAD_WHEEL_RADIUS,
      -1
    );
    roadWheel.position.set(railX, RAIL_RADIUS + TRAIN_ROAD_WHEEL_RADIUS, 0);
    bogie.add(roadWheel);
    wheelsOut.push(roadWheel);

    // 2. Up-Stop Wheel gripping cleanly beneath the tubular rail
    const upstopWheel = trainCreateWheelAssembly(
      geos.upstopTire,
      geos.upstopHub,
      geos.upstopSpoke,
      mats.auxWheelTread,
      mats.wheelHub,
      mats.gunmetal,
      'x',
      TRAIN_UPSTOP_WHEEL_RADIUS,
      1
    );
    upstopWheel.position.set(railX, -RAIL_RADIUS - TRAIN_UPSTOP_WHEEL_RADIUS, 0);
    bogie.add(upstopWheel);
    wheelsOut.push(upstopWheel);

    // 3. Outer Side-Guide Wheel gripping the outside flank of the tubular rail
    const guideWheel = trainCreateWheelAssembly(
      geos.guideTire,
      geos.guideHub,
      geos.guideSpoke,
      mats.auxWheelTread,
      mats.wheelHub,
      mats.gunmetal,
      'y',
      TRAIN_GUIDE_WHEEL_RADIUS,
      side
    );
    guideWheel.position.set(railX + side * (RAIL_RADIUS + TRAIN_GUIDE_WHEEL_RADIUS), 0, 0);
    bogie.add(guideWheel);
    wheelsOut.push(guideWheel);
  }

  return bogie;
}

/**
 * Builds one ergonomic hypercoaster bucket seat + headrest centered at (xPos, 0, zPos).
 * Seat backrest reclines cleanly behind z = +0.18 so the FP eye at z = -0.14 stays unobstructed.
 */
function trainCreateBucketSeat(xPos, zPos, mats, geos) {
  const seat = new THREE.Group();
  seat.position.set(xPos, 0, zPos);

  // Contoured lower cushion
  const cushion = new THREE.Mesh(geos.seatCushion, mats.seatLeather);
  cushion.position.set(0, 0.51, -0.18);
  cushion.rotation.x = 0.08;
  cushion.castShadow = true;
  seat.add(cushion);

  // Reclined contoured backrest
  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0.85, 0.11);
  backGroup.rotation.x = -0.20;

  const backMain = new THREE.Mesh(geos.seatBack, mats.seatLeather);
  backMain.castShadow = true;
  backGroup.add(backMain);

  // Crimson lateral rib bolsters for high-G banked turns
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(geos.seatSideWing, mats.seatBolster);
    wing.position.set(s * 0.22, -0.02, -0.06);
    wing.rotation.y = -s * 0.26;
    backGroup.add(wing);
  }

  // Gold-accented shoulder stripe
  const stripe = new THREE.Mesh(geos.seatShoulderStripe, mats.goldTrim);
  stripe.position.set(0, 0.21, -0.004);
  backGroup.add(stripe);

  // Padded sculpted headrest
  const headrest = new THREE.Mesh(geos.seatHeadrest, mats.seatLeather);
  headrest.position.set(0, 0.42, -0.01);
  headrest.castShadow = true;
  backGroup.add(headrest);

  seat.add(backGroup);
  return seat;
}

/**
 * Builds authentic twin hypercoaster T-bar / clamshell safety restraint lap bars
 * with padded matte-charcoal horizontal lap cushions (y ≈ 0.88, z ≈ -0.58)
 * and a high-visibility sunset-orange safety buckle indicator.
 */
function trainCreateSafetyLapBar(mats, isLeadCar = false) {
  const lapGroup = new THREE.Group();
  lapGroup.name = isLeadCar ? 'SafetyLapBar' : 'CoachSafetyLapBar';

  // Central hydraulic restraint tower rising between the two seats
  const centerColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.046, 0.56, 10),
    mats.gunmetal
  );
  centerColumn.position.set(0, 0.64, -0.66);
  centerColumn.rotation.x = 0.34;
  centerColumn.castShadow = true;
  lapGroup.add(centerColumn);

  // Outer curved support arms connecting side bolsters to the lap bar ends
  for (const side of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.59, 0.56, -0.72),
      new THREE.Vector3(side * 0.56, 0.78, -0.64),
      new THREE.Vector3(side * 0.50, 0.88, -0.58),
    ]);
    const armMesh = new THREE.Mesh(
      new THREE.TubeGeometry(armCurve, 12, 0.021, 8, false),
      mats.gunmetal
    );
    armMesh.castShadow = true;
    lapGroup.add(armMesh);

    // Padded matte-charcoal clamshell lap bar pad spanning across each seat
    const padGeo = new THREE.CapsuleGeometry(0.044, 0.32, 6, 12);
    const pad = new THREE.Mesh(padGeo, mats.lapPad);
    pad.rotation.z = Math.PI * 0.5;
    pad.position.set(side * 0.30, 0.88, -0.58);
    pad.castShadow = true;
    lapGroup.add(pad);

    // Ergonomic forward-swept rider grip loop on the lap bar (visible at very bottom of FP frame!)
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.16, 0.88, -0.59),
      new THREE.Vector3(side * 0.19, 0.945, -0.68),
      new THREE.Vector3(side * 0.41, 0.945, -0.68),
      new THREE.Vector3(side * 0.44, 0.88, -0.59),
    ]);
    const handleMesh = new THREE.Mesh(
      new THREE.TubeGeometry(handleCurve, 16, 0.017, 8, false),
      mats.rubberGrip
    );
    lapGroup.add(handleMesh);

    // Metallic hinge collar at center junction
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.030, 0.030, 0.06, 10),
      mats.brushedSteel
    );
    collar.rotation.z = Math.PI * 0.5;
    collar.position.set(side * 0.075, 0.88, -0.58);
    lapGroup.add(collar);
  }

  // Bright Sunset-Orange Safety Buckle Indicator Housing + Locked Status LED (tilted toward rider)
  const buckleGroup = new THREE.Group();
  buckleGroup.position.set(0, 0.908, -0.615);
  buckleGroup.rotation.x = 0.30;

  const buckleHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.072, 0.095),
    mats.safetyOrange
  );
  buckleHousing.castShadow = true;
  buckleGroup.add(buckleHousing);

  const buckleLatch = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.022, 0.032),
    mats.chrome
  );
  buckleLatch.position.set(0, 0.042, -0.012);
  buckleGroup.add(buckleLatch);

  const lockLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.014, 0.018),
    mats.lockGreenLed
  );
  lockLed.position.set(0, 0.039, 0.022);
  buckleGroup.add(lockLed);

  lapGroup.add(buckleGroup);

  return lapGroup;
}

/**
 * Builds the protective curved tubular chrome/gunmetal Front Cockpit Grab Handrail
 * at z ≈ -0.92, y ≈ 0.96 with twin rubberized black grip sleeves and angled side stanchions.
 */
function trainCreateCockpitHandrail(mats, name = 'CockpitHandrail', barHeight = 0.96) {
  const railGroup = new THREE.Group();
  railGroup.name = name;

  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.62, 0.67, -0.84),
    new THREE.Vector3(-0.58, barHeight - 0.05, -0.90),
    new THREE.Vector3(-0.46, barHeight, -0.92),
    new THREE.Vector3(0.0, barHeight + 0.012, -0.935),
    new THREE.Vector3(0.46, barHeight, -0.92),
    new THREE.Vector3(0.58, barHeight - 0.05, -0.90),
    new THREE.Vector3(0.62, 0.67, -0.84),
  ]);

  const railMesh = new THREE.Mesh(
    new THREE.TubeGeometry(railCurve, 36, 0.023, 12, false),
    mats.chrome
  );
  railMesh.castShadow = true;
  railGroup.add(railMesh);

  // Sleek center support stanchion anchoring handrail into the front cowl dash
  const centerStanchion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.020, barHeight - 0.72, 10),
    mats.gunmetal
  );
  centerStanchion.position.set(0, (barHeight + 0.72) * 0.5, -0.945);
  centerStanchion.rotation.x = 0.14;
  railGroup.add(centerStanchion);

  // Two rubberized matte-black grip sleeves with gold end-ferrules right in front of both riders
  for (const side of [-1, 1]) {
    const gripGroup = new THREE.Group();
    gripGroup.position.set(side * 0.28, barHeight + 0.008, -0.928);
    gripGroup.rotation.y = -side * 0.038;

    const gripSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.27, 12),
      mats.rubberGrip
    );
    gripSleeve.rotation.z = Math.PI * 0.5;
    gripSleeve.castShadow = true;
    gripGroup.add(gripSleeve);

    for (const endSign of [-1, 1]) {
      const ferrule = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0335, 0.0335, 0.022, 12),
        mats.goldTrim
      );
      ferrule.rotation.z = Math.PI * 0.5;
      ferrule.position.x = endSign * 0.142;
      gripGroup.add(ferrule);
    }

    railGroup.add(gripGroup);

    // Flanged base mounting collar where side stanchion enters the cowling
    const mountCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.042, 0.045, 10),
      mats.gunmetal
    );
    mountCollar.position.set(side * 0.62, 0.69, -0.845);
    railGroup.add(mountCollar);
  }

  return railGroup;
}

/**
 * Builds the Prominent Curved Chrome Front Bumper (`name: 'FrontBumper'`) wrapped around
 * the front nose at z ≈ -1.88, y ≈ 0.56 with gold trim, upper guard arc & glowing amber strip.
 * Precisely positioned to remain unmistakably visible above the hood from the FP camera!
 */
function trainCreateFrontBumper(mats) {
  const bumper = new THREE.Group();
  bumper.name = 'FrontBumper';

  // 1. Primary Heavy Curved Chrome Wrap-Around Bumper Beam (y = 0.56, z = -1.93 at apex)
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.57, 0.555, -1.62),
    new THREE.Vector3(-0.43, 0.56, -1.84),
    new THREE.Vector3(-0.22, 0.565, -1.915),
    new THREE.Vector3(0.0, 0.568, -1.94),
    new THREE.Vector3(0.22, 0.565, -1.915),
    new THREE.Vector3(0.43, 0.56, -1.84),
    new THREE.Vector3(0.57, 0.555, -1.62),
  ]);
  const mainTube = new THREE.Mesh(
    new THREE.TubeGeometry(mainCurve, 34, 0.052, 14, false),
    mats.chrome
  );
  mainTube.scale.set(1.0, 0.85, 1.0);
  mainTube.position.y = 0.56 * (1.0 - 0.85);
  mainTube.castShadow = true;
  bumper.add(mainTube);

  // 2. Upper Curved Chrome Aero Bull-Bar Guard Rail (y = 0.655, prominently visible in FP view!)
  const upperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.47, 0.605, -1.73),
    new THREE.Vector3(-0.31, 0.652, -1.875),
    new THREE.Vector3(0.0, 0.668, -1.925),
    new THREE.Vector3(0.31, 0.652, -1.875),
    new THREE.Vector3(0.47, 0.605, -1.73),
  ]);
  const upperTube = new THREE.Mesh(
    new THREE.TubeGeometry(upperCurve, 28, 0.022, 10, false),
    mats.chrome
  );
  upperTube.castShadow = true;
  bumper.add(upperTube);

  // 3. Glowing Warm-Amber LED Accent Strip tucked along the curved bumper crest
  const glowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.52, 0.598, -1.68),
    new THREE.Vector3(-0.38, 0.604, -1.86),
    new THREE.Vector3(0.0, 0.612, -1.95),
    new THREE.Vector3(0.38, 0.604, -1.86),
    new THREE.Vector3(0.52, 0.598, -1.68),
  ]);
  const glowStrip = new THREE.Mesh(
    new THREE.TubeGeometry(glowCurve, 28, 0.015, 8, false),
    mats.amberGlow
  );
  bumper.add(glowStrip);

  // 4. Twin Vertical Chrome & Gold Bumperette Overriders + End Caps
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.13, 10),
      mats.chrome
    );
    post.position.set(side * 0.25, 0.605, -1.905);
    bumper.add(post);

    const goldRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.031, 0.031, 0.028, 10),
      mats.goldTrim
    );
    goldRing.position.set(side * 0.25, 0.625, -1.905);
    bumper.add(goldRing);

    const endCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 10, 8),
      mats.goldTrim
    );
    endCap.position.set(side * 0.57, 0.555, -1.62);
    bumper.add(endCap);
  }

  // 5. Sleek Lower Dark-Carbon Aero Splitter Lip beneath the bumper (theta PI/2..3PI/2 faces -Z)
  const splitter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.50, 0.045, 16, 1, false, Math.PI * 0.5, Math.PI),
    mats.gunmetal
  );
  splitter.scale.set(1.0, 1.0, 0.62);
  splitter.position.set(0, 0.43, -1.62);
  bumper.add(splitter);

  return bumper;
}

/**
 * Adds shared rear/mid chassis floor, sculpted side bolsters, gold pinstripes,
 * and rear hitch receiver common to Lead and Trailing cars.
 */
function trainBuildSharedCoachHull(carGroup, mats, geos, options) {
  const {
    zFront,
    zRear,
    isLead,
    isLastCar,
    bodyMat,
    accentMat,
  } = options;
  const length = zRear - zFront;
  const zMid = (zFront + zRear) * 0.5;

  // Main structural chassis floor pan (y = 0.29..0.45)
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(1.30, 0.16, length),
    mats.crimsonDark
  );
  floor.position.set(0, 0.37, zMid);
  floor.castShadow = true;
  floor.receiveShadow = true;
  carGroup.add(floor);

  // Non-slip dark carbon cockpit footwell mat
  const footMat = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.02, length - 0.14),
    mats.carbonFloor
  );
  footMat.position.set(0, 0.455, zMid);
  footMat.receiveShadow = true;
  carGroup.add(footMat);

  // Curved left & right side bolsters (x ≈ ±0.65) with lowered boarding waist & flared rear haunches
  for (const side of [-1, 1]) {
    // Lower sleek aero side skirt
    const lowerBolster = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.30, length),
      bodyMat
    );
    lowerBolster.position.set(side * 0.645, 0.54, zMid);
    lowerBolster.castShadow = true;
    lowerBolster.receiveShadow = true;
    carGroup.add(lowerBolster);

    // Sculpted upper rounded bolster cap rail
    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, length, 10),
      accentMat
    );
    topCap.rotation.x = Math.PI * 0.5;
    topCap.position.set(side * 0.645, 0.695, zMid);
    topCap.castShadow = true;
    carGroup.add(topCap);

    // Flared rear headrest cowling haunch
    const rearHaunch = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.24, 0.72),
      bodyMat
    );
    rearHaunch.position.set(side * 0.64, 0.77, zRear - 0.38);
    rearHaunch.castShadow = true;
    carGroup.add(rearHaunch);

    // Champagne-gold side beltline speed stripe
    const sideStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.044, length + 0.02),
      mats.goldTrim
    );
    sideStripe.position.set(side * 0.702, 0.57, zMid);
    carGroup.add(sideStripe);

    // Sleek tubular side grab rail along outer cockpit waist
    if (!isLead) {
      const sideGrab = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.78, 8),
        mats.brushedSteel
      );
      sideGrab.rotation.x = Math.PI * 0.5;
      sideGrab.position.set(side * 0.645, 0.78, -0.22);
      carGroup.add(sideGrab);
    }
  }

  // Rear deck fairing behind the bucket seats
  const rearDeck = new THREE.Mesh(
    new THREE.BoxGeometry(1.26, 0.38, 0.56),
    bodyMat
  );
  rearDeck.position.set(0, 0.65, zRear - 0.29);
  rearDeck.castShadow = true;
  rearDeck.receiveShadow = true;
  carGroup.add(rearDeck);

  // Sleek pearl-silver / gold rear trim bridge across back deck
  const rearTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.055, 0.26),
    isLead ? mats.goldTrim : mats.pearlSilver
  );
  rearTrim.position.set(0, 0.855, zRear - 0.20);
  carGroup.add(rearTrim);

  // Rear coupler hitch receiver socket at local (0, 0.34, +1.15)
  if (!isLastCar) {
    const rearSocket = new THREE.Mesh(geos.hitchSocket, mats.gunmetal);
    rearSocket.rotation.x = Math.PI * 0.5;
    rearSocket.position.set(0, TRAIN_HITCH_Y, TRAIN_HITCH_Z);
    carGroup.add(rearSocket);
  }

  // Front coupler hitch receiver socket at local (0, 0.34, -1.15) for trailing cars
  if (!isLead) {
    const frontSocket = new THREE.Mesh(geos.hitchSocket, mats.gunmetal);
    frontSocket.rotation.x = Math.PI * 0.5;
    frontSocket.position.set(0, TRAIN_HITCH_Y, -TRAIN_HITCH_Z);
    carGroup.add(frontSocket);
  }
}

/**
 * Builds the Lead Nose Car (`cars[0]`, name `'CoasterLeadCar'`).
 */
function trainCreateLeadCar(isLastCar, mats, geos, wheelsOut) {
  const car = new THREE.Group();
  car.name = 'CoasterLeadCar';

  // Main cockpit floor, bolsters & rear fairing (z = -0.94 to +1.18)
  trainBuildSharedCoachHull(car, mats, geos, {
    zFront: -0.94,
    zRear: 1.18,
    isLead: true,
    isLastCar,
    bodyMat: mats.crimsonBody,
    accentMat: mats.crimsonBody,
  });

  // Sculpted tapered aerodynamic nose cowling (z = -0.92 forward to z = -1.85)
  const noseGeo = trainCreateNoseLoftGeometry();
  const noseMesh = new THREE.Mesh(noseGeo, mats.crimsonBody);
  noseMesh.name = 'LeadNoseCowling';
  noseMesh.castShadow = true;
  noseMesh.receiveShadow = true;
  car.add(noseMesh);

  // Twin Champagne-Gold aerodynamic racing stripes conforming smoothly to the sculpted hood
  for (const side of [-1, 1]) {
    const stripePts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const s = trainEvalNoseSection(t);
      stripePts.push(new THREE.Vector3(side * (0.14 * (1 - 0.25 * t)), s.yCrown + 0.008, s.z));
    }
    const stripeCurve = new THREE.CatmullRomCurve3(stripePts);
    const stripeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(stripeCurve, 18, 0.015, 6, false),
      mats.goldTrim
    );
    car.add(stripeMesh);
  }

  // Sculpted cockpit dash cowl & subtle illuminated sunset emblem (tilted cleanly toward rider)
  const dashGroup = new THREE.Group();
  dashGroup.position.set(0, 0.72, -0.90);
  dashGroup.rotation.x = 0.34;

  const dashPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.13, 0.24),
    mats.gunmetal
  );
  dashGroup.add(dashPanel);

  const dashTrimArc = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.022, 0.055),
    mats.goldTrim
  );
  dashTrimArc.position.set(0, 0.072, -0.05);
  dashGroup.add(dashTrimArc);

  const emblemHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.060, 0.022, 12),
    mats.goldTrim
  );
  emblemHousing.position.set(0, 0.072, 0.032);
  dashGroup.add(emblemHousing);

  const emblemCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.026, 12),
    mats.amberGlow
  );
  emblemCore.position.set(0, 0.074, 0.032);
  dashGroup.add(emblemCore);

  car.add(dashGroup);

  // Twin Warm-White LED Front Headlights recessed cleanly into the tapered nose cheeks
  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.36, 0.555, -1.70);
    hlGroup.rotation.y = -side * 0.26;
    hlGroup.rotation.x = 0.12;

    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.078, 0.085),
      mats.gunmetal
    );
    const lens = new THREE.Mesh(
      new THREE.BoxGeometry(0.145, 0.048, 0.032),
      mats.headlightLed
    );
    lens.position.z = -0.035;
    hlGroup.add(bezel, lens);
    car.add(hlGroup);
  }

  // Prominent Curved Chrome Front Bumper (`FrontBumper`)
  const frontBumper = trainCreateFrontBumper(mats);
  car.add(frontBumper);

  // Protective Front Cockpit Grab Handrail (`CockpitHandrail`)
  const cockpitHandrail = trainCreateCockpitHandrail(mats, 'CockpitHandrail', 0.96);
  car.add(cockpitHandrail);

  // Twin Safety Restraint Lap Bars (`SafetyLapBar`)
  const safetyLapBar = trainCreateSafetyLapBar(mats, true);
  car.add(safetyLapBar);

  // Dual Ergonomic Bucket Seats + Headrests (`x = ±0.30, z = +0.15`)
  car.add(trainCreateBucketSeat(-0.30, 0.15, mats, geos));
  car.add(trainCreateBucketSeat(0.30, 0.15, mats, geos));

  // Front & Rear Rail-Hugging Wheel Bogies (`z = ±0.85`)
  car.add(trainCreateWheelBogie(-0.85, mats, geos, wheelsOut));
  car.add(trainCreateWheelBogie(0.85, mats, geos, wheelsOut));

  return car;
}

/**
 * Builds one streamlined open-air Trailing Hypercoaster Coach (`cars[1..3]`, length ≈ 2.34m).
 */
function trainCreateTrailingCar(carIndex, isLastCar, mats, geos, wheelsOut) {
  const car = new THREE.Group();
  car.name = `CoasterCar${carIndex}`;

  // Main coach hull (z = -1.16 to +1.18 -> length = 2.34m -> ~0.81m gap at CAR_SPACING = 3.15m)
  trainBuildSharedCoachHull(car, mats, geos, {
    zFront: -1.16,
    zRear: 1.18,
    isLead: false,
    isLastCar,
    bodyMat: mats.crimsonBody,
    accentMat: mats.pearlSilver,
  });

  // Streamlined pearl-silver & crimson front mini-cowl with brushed chrome lip
  const frontCowl = new THREE.Mesh(
    new THREE.BoxGeometry(1.28, 0.34, 0.30),
    mats.crimsonBody
  );
  frontCowl.position.set(0, 0.56, -1.01);
  frontCowl.castShadow = true;
  car.add(frontCowl);

  const frontCowlTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 0.075, 0.28),
    mats.pearlSilver
  );
  frontCowlTop.position.set(0, 0.74, -0.99);
  frontCowlTop.rotation.x = 0.16;
  car.add(frontCowlTop);

  const frontLip = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.04, 0.05),
    mats.chrome
  );
  frontLip.position.set(0, 0.62, -1.165);
  car.add(frontLip);

  // Protective passenger grab handrail across each coach dash
  car.add(trainCreateCockpitHandrail(mats, `CoachHandrail${carIndex}`, 0.92));

  // Twin safety restraint lap bars
  car.add(trainCreateSafetyLapBar(mats, false));

  // Dual ergonomic bucket seats + headrests
  car.add(trainCreateBucketSeat(-0.30, 0.15, mats, geos));
  car.add(trainCreateBucketSeat(0.30, 0.15, mats, geos));

  // Final car aerodynamic rear tail-light glow strip & diffuser
  if (isLastCar) {
    const tailHousing = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.13, 0.10),
      mats.gunmetal
    );
    tailHousing.position.set(0, 0.72, 1.17);
    car.add(tailHousing);

    const tailGlowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.058, 0.045),
      mats.taillightLed
    );
    tailGlowStrip.name = 'RearTailLightStrip';
    tailGlowStrip.position.set(0, 0.72, 1.215);
    car.add(tailGlowStrip);

    // Sleek integrated rear deck aero lip spoiler
    const rearSpoiler = new THREE.Mesh(
      new THREE.BoxGeometry(1.26, 0.042, 0.18),
      mats.goldTrim
    );
    rearSpoiler.position.set(0, 0.89, 1.12);
    rearSpoiler.rotation.x = -0.22;
    car.add(rearSpoiler);

    // Lower rear diffuser fins
    for (const finX of [-0.36, -0.12, 0.12, 0.36]) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.14, 0.12),
        mats.gunmetal
      );
      fin.position.set(finX, 0.38, 1.17);
      car.add(fin);
    }
  }

  // Front & Rear Rail-Hugging Wheel Bogies (`z = ±0.82`)
  car.add(trainCreateWheelBogie(-0.82, mats, geos, wheelsOut));
  car.add(trainCreateWheelBogie(0.82, mats, geos, wheelsOut));

  return car;
}

/**
 * Builds one articulated steel coupler hitch bar linking two adjacent cars.
 * Oriented along local Z; dynamically aligned & stretched each frame in `updateFromPhysics`.
 */
function trainCreateCoupler(index, mats) {
  const coupler = new THREE.Group();
  coupler.name = `TrainCoupler${index}`;

  // Central telescoping forged-steel drawbar (unit length 1.0 along Z)
  const shaftGeo = new THREE.CylinderGeometry(0.046, 0.046, 1.0, 10);
  shaftGeo.rotateX(Math.PI * 0.5);
  const shaft = new THREE.Mesh(shaftGeo, mats.brushedSteel);
  shaft.castShadow = true;
  coupler.add(shaft);

  // Center shock-absorber damper sleeve with champagne-gold retaining collars
  const sleeveGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.28, 12);
  sleeveGeo.rotateX(Math.PI * 0.5);
  const sleeve = new THREE.Mesh(sleeveGeo, mats.gunmetal);
  coupler.add(sleeve);

  for (const zRing of [-0.145, 0.145]) {
    const ringGeo = new THREE.CylinderGeometry(0.074, 0.074, 0.028, 12);
    ringGeo.rotateX(Math.PI * 0.5);
    const ring = new THREE.Mesh(ringGeo, mats.goldTrim);
    ring.position.z = zRing;
    coupler.add(ring);
  }

  // Twin flexible dark pneumatic restraint umbilical hoses flanking the steel drawbar
  const hoseGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.0, 6);
  hoseGeo.rotateX(Math.PI * 0.5);
  const hoseLeft = new THREE.Mesh(hoseGeo, mats.rubberGrip);
  hoseLeft.position.set(-0.095, -0.02, 0);
  const hoseRight = new THREE.Mesh(hoseGeo, mats.rubberGrip);
  hoseRight.position.set(0.095, -0.02, 0);
  coupler.add(hoseLeft, hoseRight);

  // Articulated spherical universal-joint balls seated cleanly in both car hitch sockets
  const jointGeo = new THREE.SphereGeometry(0.064, 10, 8);
  const jointA = new THREE.Mesh(jointGeo, mats.gunmetal);
  const jointB = new THREE.Mesh(jointGeo, mats.gunmetal);
  coupler.add(jointA, jointB);

  coupler.userData = {
    shaft,
    hoseLeft,
    hoseRight,
    jointA,
    jointB,
  };

  return coupler;
}

/**
 * Builds the complete articulated 4-car Sunset Hypercoaster train (1 Lead Nose Car + 3 Trailing Cars)
 * with dynamic rail-aligned bogies, spinning wheels, articulated couplers, and first-person cockpit anchors.
 */
export function buildCoasterTrain(carCount = 4) {
  const count = Math.max(1, Math.floor(carCount));
  const group = new THREE.Group();
  group.name = 'CoasterTrain';

  const mats = trainCreateMaterials();
  const geos = trainCreateSharedGeometries();

  const cars = [];
  const couplers = [];
  const wheels = [];

  // 1. Lead Nose Car (`cars[0]`)
  const leadCar = trainCreateLeadCar(count === 1, mats, geos, wheels);
  cars.push(leadCar);
  group.add(leadCar);

  // 2. Trailing Hypercoaster Coaches (`cars[1..carCount-1]`)
  for (let k = 1; k < count; k++) {
    const trailingCar = trainCreateTrailingCar(k, k === count - 1, mats, geos, wheels);
    cars.push(trailingCar);
    group.add(trailingCar);
  }

  // 3. Articulated Steel Coupler Hitch Bars (`couplers[0..carCount-2]`)
  for (let k = 0; k < count - 1; k++) {
    const coupler = trainCreateCoupler(k, mats);
    couplers.push(coupler);
    group.add(coupler);
  }

  // Exact First-Person Eye Anchor & Look Offset in Car 0 local space:
  // Upper ~72% shows horizon & track ahead; lower ~28% frames lap bar, handrail, hood & chrome front bumper!
  const frontEyeLocalPos = new THREE.Vector3(0, 1.38, 0.04);
  const frontLookLocalOffset = new THREE.Vector3(0, 1.00, -6.0);

  // Pre-allocated scratch math objects for zero-GC per-frame updates
  const _negT = new THREE.Vector3();
  const _basisMat = new THREE.Matrix4();
  const _couplerMat = new THREE.Matrix4();
  const _hitchRearLocal = new THREE.Vector3(0, TRAIN_HITCH_Y, TRAIN_HITCH_Z);
  const _hitchFrontLocal = new THREE.Vector3(0, TRAIN_HITCH_Y, -TRAIN_HITCH_Z);
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _upAvg = new THREE.Vector3();
  const _xAxis = new THREE.Vector3();
  const _yAxis = new THREE.Vector3();
  const _fallbackUp = new THREE.Vector3(0, 1, 0);
  const _fallbackAlt = new THREE.Vector3(1, 0, 0);

  /**
   * Synchronizes every car transform, articulated coupler link, wheel spin angle,
   * and subtle accent lighting from the coaster physics state.
   */
  function updateFromPhysics(physics, timeSec = 0) {
    if (!physics || !Array.isArray(physics.cars)) return;

    const activeCars = Math.min(cars.length, physics.cars.length);

    // 1. Align every car precisely to the dual-rail orthonormal track frame (right, normal, -tangent)
    for (let k = 0; k < activeCars; k++) {
      const carState = physics.cars[k];
      const carObj = cars[k];
      if (!carState || !carObj) continue;

      const pos = carState.pos || carState.position;
      if (pos) {
        carObj.position.copy(pos);
      }
      _negT.copy(carState.tangent).negate();
      _basisMat.makeBasis(carState.right, carState.normal, _negT);
      carObj.quaternion.setFromRotationMatrix(_basisMat);
    }

    // 2. Dynamically stretch & orient articulated couplers between adjacent hitch sockets
    const activeCouplers = Math.min(couplers.length, activeCars - 1);
    for (let k = 0; k < activeCouplers; k++) {
      const carA = cars[k];
      const carB = cars[k + 1];
      const stateA = physics.cars[k];
      const stateB = physics.cars[k + 1];
      const coupler = couplers[k];

      _pA.copy(_hitchRearLocal).applyQuaternion(carA.quaternion).add(carA.position);
      _pB.copy(_hitchFrontLocal).applyQuaternion(carB.quaternion).add(carB.position);

      _dir.subVectors(_pB, _pA);
      const dist = _dir.length();
      if (dist > 1e-4) {
        _dir.multiplyScalar(1.0 / dist);
        _mid.addVectors(_pA, _pB).multiplyScalar(0.5);

        // Twist-free coupler frame derived from adjacent cars' track normals (safe through 360° loop!)
        _upAvg.addVectors(stateA.normal, stateB.normal);
        if (_upAvg.lengthSq() < 1e-5) {
          _upAvg.copy(_fallbackUp);
        } else {
          _upAvg.normalize();
        }

        _xAxis.crossVectors(_upAvg, _dir);
        if (_xAxis.lengthSq() < 1e-5) {
          _xAxis.crossVectors(_fallbackAlt, _dir);
        }
        _xAxis.normalize();
        _yAxis.crossVectors(_dir, _xAxis).normalize();

        _couplerMat.makeBasis(_xAxis, _yAxis, _dir);
        coupler.position.copy(_mid);
        coupler.quaternion.setFromRotationMatrix(_couplerMat);

        const parts = coupler.userData;
        parts.shaft.scale.set(1, 1, dist);
        parts.hoseLeft.scale.set(1, 1, dist);
        parts.hoseRight.scale.set(1, 1, dist);
        parts.jointA.position.z = -dist * 0.5;
        parts.jointB.position.z = dist * 0.5;
      }
    }

    // 3. Spin all road, up-stop, and side-guide wheels accurately from total traveled arc length
    const distTraveled = typeof physics.totalDistance === 'number' ? physics.totalDistance : 0;
    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      const { axis, radius, spinSign } = w.userData;
      const angle = (distTraveled / radius) * spinSign;
      if (axis === 'x') {
        w.rotation.x = angle;
      } else {
        w.rotation.y = angle;
      }
    }

    // 4. Subtle alive shimmer on bumper amber accent strip & safety lock indicator
    if (typeof timeSec === 'number') {
      mats.amberGlow.emissiveIntensity = 1.75 + 0.18 * Math.sin(timeSec * 3.2);
      mats.taillightLed.emissiveIntensity = 1.9 + 0.16 * Math.sin(timeSec * 4.5);
    }
  }

  return {
    group,
    cars,
    couplers,
    wheels,
    frontEyeLocalPos,
    frontLookLocalOffset,
    updateFromPhysics,
  };
}
