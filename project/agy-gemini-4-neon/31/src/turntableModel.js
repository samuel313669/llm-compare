import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DIMENSIONS, RPM_MODES, VINYL_EDITIONS, getTonearmYawForProgress } from './config.js';

const _RIG_TAU = Math.PI * 2;
const _RIG_STYLUS_LOCAL_Y = -0.066;
const _RIG_STYLUS_LOCAL_Z = DIMENSIONS.tonearm.effectiveLength; // 2.39
const _RIG_HEADSHELL_OFFSET_YAW = -0.355; // -20.34° authentic audiophile offset angle

// Right-hand-rule pitch angles around +X for local +Z forward tonearm:
// y' = y*cos(rx) - z*sin(rx) => negative rx LIFTS headshell, positive rx LOWERS stylus onto vinyl.
const _RIG_PLAY_PITCH = Math.asin(
  (DIMENSIONS.tonearm.pivotY - DIMENSIONS.vinyl.topY + _RIG_STYLUS_LOCAL_Y) / _RIG_STYLUS_LOCAL_Z
); // ≈ +0.02595 rad -> stylus world y = 1.1120 exactly
const _RIG_LIFT_PITCH = -0.105; // clears vinyl & armrest by ~0.31 units
const _RIG_SEEK_LIFT_PITCH = -0.068; // swift groove-hop clearance
const _RIG_REST_PITCH = -0.012; // rests gently in armrest cradle

// Curated PBR overrides ensuring dramatic butterfly reflections & tactile materiality per edition
const _RIG_EDITION_VISUALS = {
  'classic-black': {
    vinylColor: 0x0d0d10,
    emissiveColor: 0x000000,
    emissiveIntensity: 0.0,
    sheenColor: 0x3b332b,
    roughness: 0.68,
    metalness: 0.08,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    anisotropy: 0.94,
    transmission: 0.0,
    opacity: 1.0,
    transparent: false,
    ior: 1.54,
    thickness: 0.08,
    attenuationColor: 0x0d0d10,
    attenuationDistance: 1.0,
    envMapIntensity: 1.85,
  },
  'translucent-amber': {
    vinylColor: 0xb84c0a,
    emissiveColor: 0x4c1702,
    emissiveIntensity: 0.36,
    sheenColor: 0xffc66e,
    roughness: 0.48,
    metalness: 0.05,
    clearcoat: 0.98,
    clearcoatRoughness: 0.08,
    anisotropy: 0.94,
    transmission: 0.0,
    opacity: 0.62,
    transparent: true,
    ior: 1.52,
    thickness: 0.12,
    attenuationColor: 0x9c3e08,
    attenuationDistance: 0.22,
    envMapIntensity: 1.85,
  },
  'cream-ivory': {
    vinylColor: 0xd8cab0,
    emissiveColor: 0x000000,
    emissiveIntensity: 0.0,
    sheenColor: 0xfff6e5,
    roughness: 0.60,
    metalness: 0.04,
    clearcoat: 0.86,
    clearcoatRoughness: 0.14,
    anisotropy: 0.92,
    normalScale: 0.65,
    transmission: 0.0,
    opacity: 1.0,
    transparent: false,
    ior: 1.50,
    thickness: 0.08,
    attenuationColor: 0xd8cab0,
    attenuationDistance: 1.0,
    envMapIntensity: 1.48,
  },
};

function _rigClamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function _rigLerp(a, b, t) {
  return a + (b - a) * t;
}

function _rigDamp(current, target, lambda, dt) {
  if (dt <= 0) return current;
  return _rigLerp(current, target, 1 - Math.exp(-lambda * dt));
}

function _rigEaseInOutCubic(t) {
  const x = _rigClamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function _rigEaseOutCubic(t) {
  const x = _rigClamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function _rigEaseInOutSine(t) {
  const x = _rigClamp(t, 0, 1);
  return -(Math.cos(Math.PI * x) - 1) * 0.5;
}

function _rigResolveEditionSpec(editionId) {
  const base = VINYL_EDITIONS.find((e) => e.id === editionId) || VINYL_EDITIONS[0];
  const tuned = _RIG_EDITION_VISUALS[base.id] || _RIG_EDITION_VISUALS['classic-black'];
  return { ...base, ...tuned };
}

function _rigSetShadows(obj, cast = true, receive = true) {
  obj.castShadow = cast;
  obj.receiveShadow = receive;
  return obj;
}

function _rigTagInteractive(mesh, controlId, tooltip, list) {
  mesh.userData = { controlId, tooltip };
  if (list) list.push(mesh);
  return mesh;
}

/**
 * Museum-grade procedural 3D audiophile vinyl turntable rig with physically linked
 * S-shaped tonearm kinematics, anisotropic butterfly vinyl grooves, strobe platter,
 * and interactive hardware controls.
 */
export class TurntableRig {
  constructor(textureFactory, callbacks = {}) {
    this.textureFactory = textureFactory;
    this.callbacks = callbacks || {};

    this.root = new THREE.Group();
    this.root.name = 'TurntableRigRoot';
    this.interactiveMeshes = [];

    // Core hardware & playback state
    this.isPowered = false;
    this.rpm = 33;
    this.volume = 0.72;
    this.editionId = VINYL_EDITIONS[0].id;
    this._customLabelOverride = null;
    this._hoveredControl = null;

    // Platter rotational dynamics
    this.platterAngle = 0;
    this.angularVelocity = 0;
    this.targetAngularVelocity = 0;

    // Tonearm kinematics state machine
    this.armState = 'parked';
    this._armYaw = DIMENSIONS.tonearm.restYaw;
    this._armPitch = _RIG_REST_PITCH;
    this._playbackProgress = 0;
    this._targetProgress = 0;
    this._phaseElapsed = 0;
    this._phaseDuration = 0.3;
    this._phaseStartYaw = this._armYaw;
    this._phaseTargetYaw = this._armYaw;
    this._phaseStartPitch = this._armPitch;
    this._phaseTargetPitch = this._armPitch;
    this._pendingSeekProgress = null;
    this._playWobblePhase = 0;

    // Tactile vinyl swap animation state
    this._swapAnim = {
      active: false,
      elapsed: 0,
      duration: 0.40,
      swapped: false,
      nextEditionId: this.editionId,
      nextCustomOverride: undefined,
    };

    // Label texture caches & hover material maps
    this._labelTextureCache = new Map();
    this._customLabelTexture = null;
    this._hoverMaterials = {
      power: [],
      rpm: [],
      volume: [],
      vinyl: [],
    };
    this._hoverIntensity = {
      power: 0,
      rpm: 0,
      volume: 0,
      vinyl: 0,
    };
    this._controlAnchors = {};
    this._tempVec3 = new THREE.Vector3();

    // Shared PBR material palette
    this._createSharedMaterials();

    // Assemble all 7 hardware sub-assemblies
    this._buildTabletop();
    this._buildIsolationFeet();
    this._buildPlinthAndDeck();
    this._buildPlatterAndStrobe();
    this._buildVinylRecord();
    this._buildTonearmAssembly();
    this._buildHardwareControls();

    // Apply initial hardware positions cleanly (no animation on init)
    this._applyVinylEditionImmediate(this.editionId, null);
    this._syncTonearmTransform();
    this._syncControlsImmediate();
    this.root.updateMatrixWorld(true);
  }

  _createSharedMaterials() {
    this._mats = {
      chrome: new THREE.MeshStandardMaterial({
        color: 0xf2f0ec,
        metalness: 0.96,
        roughness: 0.08,
        envMapIntensity: 1.35,
      }),
      mirrorChrome: new THREE.MeshStandardMaterial({
        color: 0xf7f5f2,
        metalness: 0.98,
        roughness: 0.055,
        envMapIntensity: 1.45,
      }),
      brushedAluminum: new THREE.MeshStandardMaterial({
        color: 0xd6d1c8,
        metalness: 0.86,
        roughness: 0.26,
        envMapIntensity: 1.15,
      }),
      antiqueBrass: new THREE.MeshStandardMaterial({
        color: 0xc8a15a,
        metalness: 0.88,
        roughness: 0.24,
        envMapIntensity: 1.2,
      }),
      champagneBrass: new THREE.MeshStandardMaterial({
        color: 0xd8b878,
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25,
      }),
      goldCartridge: new THREE.MeshStandardMaterial({
        color: 0xd29c4a,
        metalness: 0.88,
        roughness: 0.23,
        envMapIntensity: 1.25,
      }),
      gunmetal: new THREE.MeshStandardMaterial({
        color: 0x2a2624,
        metalness: 0.72,
        roughness: 0.36,
        envMapIntensity: 1.0,
      }),
      anodizedBlack: new THREE.MeshStandardMaterial({
        color: 0x1b1817,
        metalness: 0.56,
        roughness: 0.40,
        envMapIntensity: 0.9,
      }),
      matteRubber: new THREE.MeshStandardMaterial({
        color: 0x161516,
        metalness: 0.04,
        roughness: 0.88,
        envMapIntensity: 0.35,
      }),
      hitProxy: new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    };
  }

  // =========================================================================
  // 1. Studio Tabletop Surface
  // =========================================================================
  _buildTabletop() {
    const tableMaps = this.textureFactory.createTabletopMaps();
    const tableMat = new THREE.MeshStandardMaterial({
      map: tableMaps.map,
      roughnessMap: tableMaps.roughnessMap,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.55,
    });

    const tableGeo = new THREE.CylinderGeometry(9.5, 9.5, 0.14, 72);
    const tabletop = new THREE.Mesh(tableGeo, tableMat);
    tabletop.name = 'StudioTabletop';
    tabletop.position.set(0, -0.15, 0); // top flush at y = -0.08 so isolation feet have proud hi-fi stance
    tabletop.receiveShadow = true;
    tabletop.castShadow = false;
    this.tabletop = tabletop;
    this.root.add(tabletop);
  }

  // =========================================================================
  // 2. 4x Metal Vibration Isolation Feet
  // =========================================================================
  _buildIsolationFeet() {
    this.feetGroup = new THREE.Group();
    this.feetGroup.name = 'IsolationFeet';

    const padGeo = new THREE.CylinderGeometry(0.278, 0.268, 0.056, 36);
    const bodyGeo = new THREE.CylinderGeometry(0.244, 0.282, 0.174, 40);
    const grooveGeo = new THREE.TorusGeometry(0.265, 0.008, 10, 40);
    const damperGeo = new THREE.CylinderGeometry(0.222, 0.234, 0.042, 36);
    const collarGeo = new THREE.CylinderGeometry(0.252, 0.234, 0.048, 36);

    const coords = [
      [-2.02, -1.48],
      [2.02, -1.48],
      [-2.02, 1.48],
      [2.02, 1.48],
    ];

    for (let i = 0; i < coords.length; i++) {
      const [fx, fz] = coords[i];
      const foot = new THREE.Group();
      foot.position.set(fx, -0.08, fz);

      // Matte black Sorbothane rubber bottom pad (y = -0.08 .. -0.024)
      const pad = _rigSetShadows(new THREE.Mesh(padGeo, this._mats.matteRubber), true, true);
      pad.position.y = 0.028;
      foot.add(pad);

      // Tapered brushed champagne-brass cylinder (y = -0.024 .. 0.150)
      const body = _rigSetShadows(new THREE.Mesh(bodyGeo, this._mats.champagneBrass), true, true);
      body.position.y = 0.056 + 0.174 * 0.5;
      foot.add(body);

      // Fine lathe-turned dark relief groove around foot waist
      const groove = new THREE.Mesh(grooveGeo, this._mats.gunmetal);
      groove.rotation.x = Math.PI * 0.5;
      groove.position.y = 0.143;
      foot.add(groove);

      // Dark elastomer damping ring (y = 0.150 .. 0.192)
      const damper = _rigSetShadows(new THREE.Mesh(damperGeo, this._mats.matteRubber), true, true);
      damper.position.y = 0.230 + 0.021;
      foot.add(damper);

      // Upper polished chrome mounting collar (y = 0.192 .. 0.240)
      const collar = _rigSetShadows(new THREE.Mesh(collarGeo, this._mats.chrome), true, true);
      collar.position.y = 0.272 + 0.024;
      foot.add(collar);

      this.feetGroup.add(foot);
    }

    this.root.add(this.feetGroup);
  }

  // =========================================================================
  // 3. Warm Walnut Wood Plinth, Recessed Sub-Deck & Rear Audiophile Jacks
  // =========================================================================
  _buildPlinthAndDeck() {
    const { plinth, deckPlateY, controls } = DIMENSIONS;
    this.plinthGroup = new THREE.Group();
    this.plinthGroup.name = 'WalnutPlinthGroup';

    const walnutMaps = this.textureFactory.createWalnutWoodMaps();
    const walnutMat = new THREE.MeshPhysicalMaterial({
      map: walnutMaps.map,
      bumpMap: walnutMaps.bumpMap,
      bumpScale: 0.016,
      roughnessMap: walnutMaps.roughnessMap,
      roughness: 0.52,
      metalness: 0.03,
      clearcoat: 0.36,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.9,
    });

    // Main warm walnut cabinet
    const cabinetGeo = new RoundedBoxGeometry(
      plinth.width,
      plinth.height,
      plinth.depth,
      5,
      plinth.bevelRadius
    );
    const cabinet = _rigSetShadows(new THREE.Mesh(cabinetGeo, walnutMat), true, true);
    cabinet.name = 'WalnutCabinet';
    cabinet.position.y = plinth.bottomY + plinth.height * 0.5;
    this.plinthGroup.add(cabinet);

    // Subtle brushed antique-brass perimeter inlay belt along lower cabinet wall
    const beltGeo = new RoundedBoxGeometry(
      plinth.width + 0.014,
      0.024,
      plinth.depth + 0.014,
      4,
      plinth.bevelRadius + 0.004
    );
    const belt = _rigSetShadows(new THREE.Mesh(beltGeo, this._mats.antiqueBrass), false, true);
    belt.position.y = plinth.bottomY + 0.125;
    this.plinthGroup.add(belt);

    // Recessed dark satin anodized aluminum/bronze top sub-deck plate (4.40 x 3.30 x 0.018)
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x1e1916,
      roughness: 0.42,
      metalness: 0.62,
      envMapIntensity: 0.85,
    });
    const deckGeo = new THREE.BoxGeometry(4.40, 0.018, 3.30);
    const deckPlate = _rigSetShadows(new THREE.Mesh(deckGeo, deckMat), false, true);
    deckPlate.name = 'RecessedSubDeck';
    deckPlate.position.y = deckPlateY; // bottom 0.839, top 0.857
    this.plinthGroup.add(deckPlate);

    // Chamfered brushed antique-brass trim frame surrounding top sub-deck (4.44 x 3.34 centerline)
    const frameW = 4.44;
    const frameD = 3.34;
    const railThick = 0.044;
    const railH = 0.023;
    const railY = deckPlateY + 0.0025; // top at 0.862, proud of deck plate by 5mm

    const frontBackRailGeo = new RoundedBoxGeometry(frameW + railThick, railH, railThick, 2, 0.006);
    const leftRightRailGeo = new RoundedBoxGeometry(railThick, railH, frameD - railThick * 0.6, 2, 0.006);

    const railFront = _rigSetShadows(new THREE.Mesh(frontBackRailGeo, this._mats.antiqueBrass), true, true);
    railFront.position.set(0, railY, frameD * 0.5);
    const railBack = _rigSetShadows(new THREE.Mesh(frontBackRailGeo, this._mats.antiqueBrass), true, true);
    railBack.position.set(0, railY, -frameD * 0.5);
    const railLeft = _rigSetShadows(new THREE.Mesh(leftRightRailGeo, this._mats.antiqueBrass), true, true);
    railLeft.position.set(-frameW * 0.5, railY, 0);
    const railRight = _rigSetShadows(new THREE.Mesh(leftRightRailGeo, this._mats.antiqueBrass), true, true);
    railRight.position.set(frameW * 0.5, railY, 0);

    this.plinthGroup.add(railFront, railBack, railLeft, railRight);

    // Vintage brushed brass Brand Nameplate mounted on front-right deck
    const brandTex = this.textureFactory.createDeckLegendTexture('brand');
    const brandTopMat = new THREE.MeshStandardMaterial({
      map: brandTex,
      roughness: 0.30,
      metalness: 0.78,
      envMapIntensity: 1.1,
    });
    const brandSideMat = this._mats.antiqueBrass;
    // Aspect ratio 512:160 = 3.2:1 -> 0.448 x 0.140 fits neatly inside z < 1.65
    const brandGeo = new THREE.BoxGeometry(0.448, 0.008, 0.140);
    const brandMesh = _rigSetShadows(
      new THREE.Mesh(brandGeo, [
        brandSideMat,
        brandSideMat,
        brandTopMat,
        brandSideMat,
        brandSideMat,
        brandSideMat,
      ]),
      true,
      true
    );
    brandMesh.position.set(controls.brandPlate.x, 0.861, controls.brandPlate.z - 0.015);
    this.plinthGroup.add(brandMesh);

    // Rear stainless-steel dust-cover hinge brackets (2x at z = -1.78, x = ±1.42)
    this._buildRearHardware(plinth);

    this.root.add(this.plinthGroup);
  }

  _buildRearHardware(plinth) {
    const hingeXs = [-1.42, 1.42];
    const basePlateGeo = new RoundedBoxGeometry(0.28, 0.12, 0.045, 2, 0.008);
    const flangeGeo = new RoundedBoxGeometry(0.20, 0.14, 0.036, 2, 0.006);
    const pinGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.24, 16);
    const screwGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12);

    for (let i = 0; i < hingeXs.length; i++) {
      const hinge = new THREE.Group();
      hinge.position.set(hingeXs[i], plinth.topY - 0.06, -1.78);

      const base = _rigSetShadows(new THREE.Mesh(basePlateGeo, this._mats.brushedAluminum), true, true);
      base.position.set(0, -0.02, -0.068);
      hinge.add(base);

      const flange = _rigSetShadows(new THREE.Mesh(flangeGeo, this._mats.brushedAluminum), true, true);
      flange.position.set(0, 0.07, -0.022);
      hinge.add(flange);

      const pin = _rigSetShadows(new THREE.Mesh(pinGeo, this._mats.chrome), true, true);
      pin.rotation.z = Math.PI * 0.5;
      pin.position.set(0, 0.125, -0.022);
      hinge.add(pin);

      for (let s = -1; s <= 1; s += 2) {
        const screw = new THREE.Mesh(screwGeo, this._mats.chrome);
        screw.rotation.x = Math.PI * 0.5;
        screw.position.set(s * 0.095, -0.02, -0.092);
        hinge.add(screw);
      }

      this.plinthGroup.add(hinge);
    }

    // Rear recessed audiophile RCA Phono output terminal panel & Ground lug
    const rearZ = -plinth.depth * 0.5 - 0.004;
    const panelY = plinth.bottomY + plinth.height * 0.48;
    const terminalGroup = new THREE.Group();
    terminalGroup.position.set(-0.36, panelY, rearZ);

    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.22, 0.018, 2, 0.004), this._mats.anodizedBlack);
    terminalGroup.add(plate);

    const rcaSpecs = [
      { x: -0.24, ringColor: 0xeae5db }, // Left channel (White)
      { x: -0.02, ringColor: 0xb92c24 }, // Right channel (Red)
    ];

    const rcaRingGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.022, 24);
    const rcaBarrelGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.058, 24);
    const rcaBoreGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.062, 16);

    for (let i = 0; i < rcaSpecs.length; i++) {
      const spec = rcaSpecs[i];
      const jack = new THREE.Group();
      jack.position.set(spec.x, 0, -0.01);

      const insulatorMat = new THREE.MeshStandardMaterial({
        color: spec.ringColor,
        roughness: 0.35,
        metalness: 0.05,
      });
      const ring = new THREE.Mesh(rcaRingGeo, insulatorMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.z = -0.01;
      jack.add(ring);

      const barrel = new THREE.Mesh(rcaBarrelGeo, this._mats.goldCartridge);
      barrel.rotation.x = Math.PI * 0.5;
      barrel.position.z = -0.034;
      jack.add(barrel);

      const bore = new THREE.Mesh(rcaBoreGeo, this._mats.matteRubber);
      bore.rotation.x = Math.PI * 0.5;
      bore.position.z = -0.035;
      jack.add(bore);

      terminalGroup.add(jack);
    }

    // Knurled brass GND thumbscrew lug
    const gndStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.048, 16), this._mats.antiqueBrass);
    gndStem.rotation.x = Math.PI * 0.5;
    gndStem.position.set(0.24, 0, -0.026);
    const gndCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.028, 18), this._mats.champagneBrass);
    gndCap.rotation.x = Math.PI * 0.5;
    gndCap.position.set(0.24, 0, -0.052);
    terminalGroup.add(gndStem, gndCap);

    // Recessed IEC AC power inlet on rear right
    const acSocket = new THREE.Group();
    acSocket.position.set(0.86, 0, 0);
    const acFrame = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.21, 0.022, 2, 0.005), this._mats.anodizedBlack);
    const acWell = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.016), this._mats.matteRubber);
    acWell.position.z = -0.008;
    acSocket.add(acFrame, acWell);

    const prongGeo = new THREE.BoxGeometry(0.014, 0.042, 0.036);
    const prongPositions = [
      [-0.055, -0.022],
      [0.055, -0.022],
      [0.0, 0.026],
    ];
    for (let i = 0; i < prongPositions.length; i++) {
      const p = new THREE.Mesh(prongGeo, this._mats.brushedAluminum);
      p.position.set(prongPositions[i][0], prongPositions[i][1], -0.012);
      acSocket.add(p);
    }
    terminalGroup.add(acSocket);

    this.plinthGroup.add(terminalGroup);
  }

  // =========================================================================
  // 4. Brushed Aluminum Platter, Strobe Dots, Spindle & Neon Strobe Pilot Lamp
  // =========================================================================
  _buildPlatterAndStrobe() {
    const { platter, vinyl, controls } = DIMENSIONS;

    this.platterAssembly = new THREE.Group();
    this.platterAssembly.name = 'PlatterAssembly';
    this.platterAssembly.position.set(platter.centerX, 0, platter.centerZ);

    // Stationary under-platter motor well housing on recessed sub-deck (closes sightline under gap)
    const wellGeo = new THREE.CylinderGeometry(1.36, 1.44, 0.020, 64);
    const wellMesh = new THREE.Mesh(wellGeo, this._mats.anodizedBlack);
    wellMesh.position.y = 0.866;
    wellMesh.receiveShadow = true;
    this.platterAssembly.add(wellMesh);

    // Rotating platter group (clockwise viewed from above: rotation.y -= omega * dt)
    this.platterGroup = new THREE.Group();
    this.platterGroup.name = 'RotatingPlatter';

    // Under-platter dark cast sub-skirt (y = 0.870 .. 0.896)
    const subSkirtGeo = new THREE.CylinderGeometry(1.462, 1.488, 0.026, 96);
    const subSkirt = _rigSetShadows(new THREE.Mesh(subSkirtGeo, this._mats.gunmetal), true, true);
    subSkirt.position.y = platter.bottomY + 0.013;
    this.platterGroup.add(subSkirt);

    // Beveled Strobe Rim (open cylinder mapped with 4 rows of metallic strobe dots)
    const strobeTex = this.textureFactory.createStrobeStripMap();
    const strobeRimMat = new THREE.MeshStandardMaterial({
      map: strobeTex,
      metalness: 0.72,
      roughness: 0.24,
      envMapIntensity: 1.2,
      color: 0xffffff,
    });
    const strobeRimGeo = new THREE.CylinderGeometry(1.445, 1.495, 0.168, 96, 1, true);
    const strobeRim = _rigSetShadows(new THREE.Mesh(strobeRimGeo, strobeRimMat), true, true);
    strobeRim.name = 'StrobeDotRim';
    strobeRim.position.y = platter.bottomY + 0.084; // y = 0.870 .. 1.038
    this.platterGroup.add(strobeRim);

    // Machined brushed aluminum top plate (y = 1.036 .. 1.060)
    const alumMaps = this.textureFactory.createBrushedAluminumMaps();
    const alumTopMat = new THREE.MeshStandardMaterial({
      map: alumMaps.map,
      bumpMap: alumMaps.bumpMap,
      bumpScale: 0.004,
      roughnessMap: alumMaps.roughnessMap,
      metalness: 0.84,
      roughness: 0.28,
      envMapIntensity: 1.2,
    });
    const alumPlateGeo = new THREE.CylinderGeometry(1.450, 1.450, 0.024, 96);
    const alumPlate = _rigSetShadows(
      new THREE.Mesh(alumPlateGeo, [this._mats.brushedAluminum, alumTopMat, this._mats.gunmetal]),
      true,
      true
    );
    alumPlate.position.y = platter.topY - 0.012; // top = 1.060
    this.platterGroup.add(alumPlate);

    // Subtle machined chrome chamfer bezel lip at top edge of platter
    const rimChamferGeo = new THREE.TorusGeometry(1.442, 0.009, 12, 96);
    const rimChamfer = new THREE.Mesh(rimChamferGeo, this._mats.chrome);
    rimChamfer.rotation.x = Math.PI * 0.5;
    rimChamfer.position.y = platter.topY - 0.003;
    this.platterGroup.add(rimChamfer);

    // Matte charcoal anti-resonance rubber platter mat (y = 1.060 .. 1.088)
    const rubberMaps = this.textureFactory.createRubberMatMaps();
    const rubberTopMat = new THREE.MeshStandardMaterial({
      map: rubberMaps.map,
      bumpMap: rubberMaps.bumpMap,
      bumpScale: 0.012,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.35,
    });
    const matGeo = new THREE.CylinderGeometry(platter.matRadius, platter.matRadius + 0.008, platter.matHeight, 96);
    const rubberMatMesh = _rigSetShadows(
      new THREE.Mesh(matGeo, [this._mats.matteRubber, rubberTopMat, this._mats.matteRubber]),
      false,
      true
    );
    rubberMatMesh.name = 'RubberPlatterMat';
    rubberMatMesh.position.y = platter.topY + platter.matHeight * 0.5; // top = 1.088
    this.platterGroup.add(rubberMatMesh);

    this.platterAssembly.add(this.platterGroup);

    // Stationary Tapered Polished Chrome Center Spindle rising to y = 1.26
    const spindleGroup = new THREE.Group();
    spindleGroup.name = 'CenterSpindle';

    const colletMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.056, 0.026, 24),
      this._mats.brushedAluminum
    );
    colletMesh.position.y = platter.matTopY + 0.004;
    spindleGroup.add(colletMesh);

    const shaftH = 0.148;
    const shaftMesh = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(vinyl.spindleRadius, vinyl.spindleRadius, shaftH, 32), this._mats.mirrorChrome),
      true,
      true
    );
    shaftMesh.position.y = platter.topY + shaftH * 0.5 + 0.012; // top at 1.220
    spindleGroup.add(shaftMesh);

    const tipCone = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.012, vinyl.spindleRadius, 0.032, 32), this._mats.mirrorChrome),
      true,
      true
    );
    tipCone.position.y = 1.220 + 0.016; // top at 1.252
    spindleGroup.add(tipCone);

    const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.012, 20, 14), this._mats.mirrorChrome);
    tipCap.position.y = vinyl.spindleTopY - 0.012; // apex exact at 1.260
    spindleGroup.add(tipCap);

    this.platterAssembly.add(spindleGroup);
    this.root.add(this.platterAssembly);

    // Stationary Warm Neon Amber Strobe Pilot Lamp Housing angled toward platter center
    this._buildStrobePilotLamp(controls.strobeLamp, platter);
  }

  _buildStrobePilotLamp(strobePos, platter) {
    const strobeGroup = new THREE.Group();
    strobeGroup.name = 'StrobePilotLamp';
    strobeGroup.position.set(strobePos.x, 0.858, strobePos.z);

    // Face local +Z directly toward the platter center
    const yawToPlatter = Math.atan2(platter.centerX - strobePos.x, platter.centerZ - strobePos.z);
    strobeGroup.rotation.y = yawToPlatter;

    // Brushed brass base escutcheon ring (radius 0.095 leaves ~0.04 air gap to platter rim)
    const baseRing = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, 0.026, 28), this._mats.antiqueBrass),
      true,
      true
    );
    baseRing.position.y = 0.013;
    strobeGroup.add(baseRing);

    // Gunmetal angled shroud tower
    const tower = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.132, 24), this._mats.gunmetal),
      true,
      true
    );
    tower.position.set(0, 0.086, -0.012);
    strobeGroup.add(tower);

    // Beveled top metallic cap & slight visor overhanging the neon lens
    const cap = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 0.026, 24), this._mats.champagneBrass),
      true,
      true
    );
    cap.position.set(0, 0.160, -0.010);
    strobeGroup.add(cap);

    const visor = _rigSetShadows(
      new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.022, 0.092, 2, 0.005), this._mats.gunmetal),
      true,
      true
    );
    visor.position.set(0, 0.145, 0.026);
    visor.rotation.x = 0.16;
    strobeGroup.add(visor);

    // Warm glowing neon-orange prism lens
    this._strobeLensMat = new THREE.MeshStandardMaterial({
      color: 0xff9440,
      emissive: new THREE.Color(0xff6614),
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.05,
    });
    const lens = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.072, 0.044, 2, 0.012), this._strobeLensMat);
    lens.position.set(0, 0.096, 0.046);
    strobeGroup.add(lens);

    // Real warm amber PointLight illuminating the spinning metallic strobe dots
    this.strobeLight = new THREE.PointLight(0xff6b1a, 0.0, 1.8, 2.0);
    this.strobeLight.position.set(0, 0.102, 0.092);
    strobeGroup.add(this.strobeLight);

    this._controlAnchors.strobe = strobeGroup;
    this.root.add(strobeGroup);
  }

  // =========================================================================
  // 5. Swappable 3D Vinyl Record with Circular Anisotropic Butterfly Shimmer
  // =========================================================================
  _buildVinylRecord() {
    const { vinyl } = DIMENSIONS;
    const grooveMaps = this.textureFactory.createVinylGrooveMaps();

    this.vinylSwapGroup = new THREE.Group();
    this.vinylSwapGroup.name = 'VinylSwapGroup';

    this.vinylGroup = new THREE.Group();
    this.vinylGroup.name = 'VinylRecordGroup';

    // Top grooved vinyl surface with computed tangents for circular anisotropic butterfly wings!
    const topGeo = new THREE.CircleGeometry(vinyl.radius, 128);
    topGeo.rotateX(-Math.PI * 0.5);
    topGeo.computeTangents();

    this._vinylTopMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d0d10,
      normalMap: grooveMaps.normalMap,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: grooveMaps.roughnessMap,
      roughness: 0.24,
      metalness: 0.08,
      anisotropy: 0.94,
      anisotropyMap: grooveMaps.anisotropyMap,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
      sheen: 0.22,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0x3b332b),
      transmission: 0.0,
      thickness: 0.08,
      ior: 1.54,
      attenuationColor: new THREE.Color(0x0d0d10),
      attenuationDistance: 1.0,
      transparent: false,
      opacity: 1.0,
      envMapIntensity: 1.85,
    });

    const topDisc = _rigSetShadows(new THREE.Mesh(topGeo, this._vinylTopMat), false, true);
    topDisc.name = 'VinylGrooveSurface';
    topDisc.position.y = vinyl.topY;
    _rigTagInteractive(topDisc, 'vinyl', '点击唱片沟槽 · 移针跳转进度', this.interactiveMeshes);
    this.vinylDiscMesh = topDisc;
    this.vinylGroup.add(topDisc);

    // Outer 180g vinyl cylindrical rim & polished top edge bevel
    this._vinylRimMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d0d10,
      roughness: 0.22,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
      transparent: false,
      opacity: 1.0,
      envMapIntensity: 1.35,
    });

    const edgeGeo = new THREE.CylinderGeometry(vinyl.radius, vinyl.radius, vinyl.thickness, 128, 1, true);
    const edgeMesh = _rigSetShadows(new THREE.Mesh(edgeGeo, this._vinylRimMat), true, true);
    edgeMesh.position.y = vinyl.bottomY + vinyl.thickness * 0.5;
    this.vinylGroup.add(edgeMesh);

    const lipGeo = new THREE.TorusGeometry(vinyl.radius - 0.005, 0.007, 10, 128);
    lipGeo.rotateX(Math.PI * 0.5);
    const lipMesh = new THREE.Mesh(lipGeo, this._vinylRimMat);
    lipMesh.position.y = vinyl.topY - 0.005;
    this.vinylGroup.add(lipMesh);

    // Bottom vinyl face (matches rim transparency so dark ribbed rubber mat glows through amber wax)
    const bottomGeo = new THREE.CircleGeometry(vinyl.radius, 96);
    bottomGeo.rotateX(Math.PI * 0.5);
    this._vinylBottomMat = new THREE.MeshStandardMaterial({
      color: 0x0d0d10,
      roughness: 0.35,
      metalness: 0.05,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
    });
    const bottomDisc = new THREE.Mesh(bottomGeo, this._vinylBottomMat);
    bottomDisc.position.y = vinyl.bottomY;
    this.vinylGroup.add(bottomDisc);

    // Central vintage uncoated paper label
    const labelGeo = new THREE.CircleGeometry(vinyl.labelRadius, 72);
    labelGeo.rotateX(-Math.PI * 0.5);
    this._labelMat = new THREE.MeshStandardMaterial({
      map: this._getEditionLabelTexture(this.editionId),
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.42,
    });
    const labelMesh = _rigSetShadows(new THREE.Mesh(labelGeo, this._labelMat), false, true);
    labelMesh.name = 'VinylCenterLabel';
    labelMesh.position.y = vinyl.topY + 0.0022;
    this.vinylGroup.add(labelMesh);

    // Tiny dark center spindle hole press ring
    const holeRingGeo = new THREE.RingGeometry(vinyl.spindleRadius, 0.052, 32);
    holeRingGeo.rotateX(-Math.PI * 0.5);
    const holeRing = new THREE.Mesh(holeRingGeo, this._mats.matteRubber);
    holeRing.position.y = vinyl.topY + 0.0028;
    this.vinylGroup.add(holeRing);

    this._hoverMaterials.vinyl.push(this._vinylRimMat);

    this.vinylSwapGroup.add(this.vinylGroup);
    this.platterGroup.add(this.vinylSwapGroup);

    // Anchor on playable groove (front-left of platter, clear of label & tonearm) for easy targeting
    const vinylAnchor = new THREE.Object3D();
    vinylAnchor.position.set(
      DIMENSIONS.platter.centerX - 0.54,
      vinyl.topY,
      DIMENSIONS.platter.centerZ + 0.68
    );
    this.root.add(vinylAnchor);
    this._controlAnchors.vinyl = vinylAnchor;
  }

  _getEditionLabelTexture(editionId) {
    if (!this._labelTextureCache.has(editionId)) {
      const tex = this.textureFactory.createRecordLabelTexture(editionId, null);
      this._labelTextureCache.set(editionId, tex);
    }
    return this._labelTextureCache.get(editionId);
  }

  _applyVinylEditionImmediate(editionId, customOverride) {
    const spec = _rigResolveEditionSpec(editionId);
    this.editionId = spec.id;

    const topMat = this._vinylTopMat;
    const prevTransparent = topMat.transparent;
    const prevTransmissive = topMat.transmission > 0;

    topMat.color.setHex(spec.vinylColor);
    topMat.emissive.setHex(spec.emissiveColor || 0x000000);
    topMat.emissiveIntensity = spec.emissiveIntensity || 0.0;
    topMat.sheenColor.setHex(spec.sheenColor);
    topMat.roughness = spec.roughness;
    topMat.metalness = spec.metalness;
    topMat.clearcoat = spec.clearcoat;
    topMat.clearcoatRoughness = spec.clearcoatRoughness;
    topMat.anisotropy = spec.anisotropy;
    const ns = spec.normalScale || 0.48;
    topMat.normalScale.set(ns, ns);
    topMat.transmission = spec.transmission;
    topMat.thickness = spec.thickness;
    topMat.ior = spec.ior;
    topMat.attenuationColor.setHex(spec.attenuationColor);
    topMat.attenuationDistance = spec.attenuationDistance;
    topMat.transparent = spec.transparent;
    topMat.opacity = spec.opacity;
    topMat.envMapIntensity = spec.envMapIntensity;
    if (prevTransparent !== topMat.transparent || prevTransmissive !== (topMat.transmission > 0)) {
      topMat.needsUpdate = true;
    }

    const rimMat = this._vinylRimMat;
    const prevRimTrans = rimMat.transparent;
    rimMat.color.setHex(spec.vinylColor);
    rimMat.transparent = spec.transparent;
    rimMat.opacity = spec.transparent ? 0.82 : 1.0;
    if (prevRimTrans !== rimMat.transparent) rimMat.needsUpdate = true;

    const botMat = this._vinylBottomMat;
    const prevBotTrans = botMat.transparent;
    botMat.color.setHex(spec.vinylColor);
    botMat.transparent = spec.transparent;
    botMat.opacity = spec.transparent ? 0.24 : 1.0;
    botMat.depthWrite = !spec.transparent;
    if (prevBotTrans !== botMat.transparent) botMat.needsUpdate = true;

    if (customOverride !== undefined) {
      this._customLabelOverride = customOverride;
    }
    this.updateRecordLabel(this._customLabelOverride);
  }

  // =========================================================================
  // 6. Linked Mechanical S-Shaped Tonearm, Gimbal, Lifter & Armrest Cradle
  // =========================================================================
  _buildTonearmAssembly() {
    const { tonearm } = DIMENSIONS;
    this.tonearmAssembly = new THREE.Group();
    this.tonearmAssembly.name = 'TonearmAssembly';

    // --- Stationary Tonearm Mounting Base at (pivotX, 0.858, pivotZ) ---
    const baseGroup = new THREE.Group();
    baseGroup.position.set(tonearm.pivotX, 0.858, tonearm.pivotZ);

    // Stepped circular brushed-aluminum plinth mount (radius = 0.43)
    const outerMount = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.422, 0.436, 0.032, 48), this._mats.brushedAluminum),
      true,
      true
    );
    outerMount.position.y = 0.016;
    baseGroup.add(outerMount);

    // 4 tiny chrome mounting bolts around perimeter
    const boltGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 12);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const bolt = new THREE.Mesh(boltGeo, this._mats.chrome);
      bolt.position.set(Math.cos(ang) * 0.365, 0.036, Math.sin(ang) * 0.365);
      baseGroup.add(bolt);
    }

    // Black anodized VTA height-adjust locking ring
    const vtaRing = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.345, 0.068, 40), this._mats.anodizedBlack),
      true,
      true
    );
    vtaRing.position.y = 0.032 + 0.034;
    baseGroup.add(vtaRing);

    // Subtle brass calibration collar ring
    const brassRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.300, 0.305, 0.018, 36),
      this._mats.antiqueBrass
    );
    brassRing.position.y = 0.106;
    baseGroup.add(brassRing);

    // Chrome pivot turret pillar rising to tonearm.pivotY (1.24 -> local 0.382)
    const turretH = tonearm.pivotY - 0.858 - 0.135; // ~0.247
    const turret = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, turretH, 32), this._mats.chrome),
      true,
      true
    );
    turret.position.y = 0.112 + turretH * 0.5;
    baseGroup.add(turret);

    // Knurled brass & black Anti-Skate Dial beside turret
    const antiSkateGroup = new THREE.Group();
    antiSkateGroup.position.set(0.245, 0.116, 0.155);
    const asBase = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.042, 24), this._mats.anodizedBlack);
    const asKnob = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.058, 24), this._mats.champagneBrass),
      true,
      true
    );
    asKnob.position.y = 0.046;
    const asDot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.040), this._mats.anodizedBlack);
    asDot.position.set(0, 0.076, 0.018);
    antiSkateGroup.add(asBase, asKnob, asDot);
    baseGroup.add(antiSkateGroup);

    // Curved black hydraulic Cueing Lifter Arch & Chrome Cueing Lever
    // Spans beneath the arm tube at radius 0.54 across playing & parked sweep (-0.98 .. +0.10 rad)
    const lifterArcRadius = 0.54;
    const arcPts = [];
    for (let i = 0; i <= 18; i++) {
      const a = _rigLerp(0.10, -0.98, i / 18);
      arcPts.push(new THREE.Vector3(Math.sin(a) * lifterArcRadius, 0, Math.cos(a) * lifterArcRadius));
    }
    const arcCurve = new THREE.CatmullRomCurve3(arcPts);
    this._cueLifterGroup = new THREE.Group();
    this._cueLifterGroup.position.y = 0.340; // animated smoothly with arm pitch

    const lifterArch = _rigSetShadows(
      new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 28, 0.018, 10, false), this._mats.matteRubber),
      true,
      true
    );
    this._cueLifterGroup.add(lifterArch);

    const lifterStem = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.25, 16), this._mats.chrome),
      true,
      true
    );
    lifterStem.position.set(-0.22, -0.125, 0.49);
    this._cueLifterGroup.add(lifterStem);
    baseGroup.add(this._cueLifterGroup);

    // Stationary cueing cylinder collar & chrome cueing lever sticking right
    const cueWell = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.14, 18), this._mats.anodizedBlack);
    cueWell.position.set(-0.22, 0.105, 0.49);
    baseGroup.add(cueWell);

    this._cueLeverPivot = new THREE.Group();
    this._cueLeverPivot.position.set(0.275, 0.132, 0.255);
    const cueRod = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.21, 12), this._mats.chrome),
      true,
      true
    );
    cueRod.rotation.z = -Math.PI * 0.5;
    cueRod.position.x = 0.105;
    const cueTip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), this._mats.anodizedBlack);
    cueTip.position.x = 0.21;
    this._cueLeverPivot.add(cueRod, cueTip);
    baseGroup.add(this._cueLeverPivot);

    this.tonearmAssembly.add(baseGroup);

    // --- Rotating Tonearm Yaw Group at (pivotX, pivotY, pivotZ) ---
    this.tonearmYawGroup = new THREE.Group();
    this.tonearmYawGroup.name = 'TonearmYawGroup';
    this.tonearmYawGroup.position.set(tonearm.pivotX, tonearm.pivotY, tonearm.pivotZ);

    // Polished chrome gimbal yoke & outer bearing ring
    const gimbalBase = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.126, 0.048, 32), this._mats.chrome),
      true,
      true
    );
    gimbalBase.position.y = -0.095;
    this.tonearmYawGroup.add(gimbalBase);

    const gimbalRing = _rigSetShadows(
      new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.020, 14, 36), this._mats.chrome),
      true,
      true
    );
    gimbalRing.rotation.y = Math.PI * 0.5;
    this.tonearmYawGroup.add(gimbalRing);

    // Vertical gimbal pillar arms & knurled pivot cap screws
    const yokeArmGeo = new THREE.BoxGeometry(0.026, 0.18, 0.046);
    for (let side = -1; side <= 1; side += 2) {
      const arm = _rigSetShadows(new THREE.Mesh(yokeArmGeo, this._mats.brushedAluminum), true, true);
      arm.position.set(side * 0.128, -0.01, 0);
      this.tonearmYawGroup.add(arm);

      const capScrew = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.032, 18),
        this._mats.champagneBrass
      );
      capScrew.rotation.z = Math.PI * 0.5;
      capScrew.position.set(side * 0.146, 0, 0);
      this.tonearmYawGroup.add(capScrew);
    }

    const topCapScrew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.026, 20),
      this._mats.champagneBrass
    );
    topCapScrew.position.y = 0.142;
    this.tonearmYawGroup.add(topCapScrew);

    // --- Pitching Tonearm Tube, Counterweight & Headshell Group ---
    this.tonearmPitchGroup = new THREE.Group();
    this.tonearmPitchGroup.name = 'TonearmPitchGroup';

    // Inner bearing drum
    const innerHub = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.16, 20), this._mats.anodizedBlack),
      true,
      true
    );
    innerHub.rotation.z = Math.PI * 0.5;
    this.tonearmPitchGroup.add(innerHub);

    // Rear Counterweight Stub (z = -0.06 .. -0.56)
    const rearStub = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.52, 20), this._mats.chrome),
      true,
      true
    );
    rearStub.rotation.x = Math.PI * 0.5;
    rearStub.position.set(0, 0, -0.31);
    this.tonearmPitchGroup.add(rearStub);

    // Heavy machined Counterweight Cylinder at z = -0.37
    const cwBody = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.228, 36), this._mats.brushedAluminum),
      true,
      true
    );
    cwBody.rotation.x = Math.PI * 0.5;
    cwBody.position.set(0, 0, -0.375);
    this.tonearmPitchGroup.add(cwBody);

    // Subtle champagne-brass knurled relief bands on counterweight
    const cwBandGeo = new THREE.TorusGeometry(0.142, 0.006, 10, 36);
    for (let k = -1; k <= 1; k += 2) {
      const band = new THREE.Mesh(cwBandGeo, this._mats.antiqueBrass);
      band.position.set(0, 0, -0.375 + k * 0.072);
      this.tonearmPitchGroup.add(band);
    }

    // Matte-black front tracking-force dial collar
    const forceDial = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.144, 0.048, 32), this._mats.anodizedBlack),
      true,
      true
    );
    forceDial.rotation.x = Math.PI * 0.5;
    forceDial.position.set(0, 0, -0.242);
    this.tonearmPitchGroup.add(forceDial);

    // Rear counterweight end bevel cap
    const cwEndCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.138, 0.022, 32),
      this._mats.chrome
    );
    cwEndCap.rotation.x = Math.PI * 0.5;
    cwEndCap.position.set(0, 0, -0.498);
    this.tonearmPitchGroup.add(cwEndCap);

    // --- Graceful S-Shaped Mirror-Polished Chrome Arm Tube ---
    // Ends at bayonet collar (0.1304, -0.018, 2.0384) aligned cleanly with -20.34° offset headshell!
    const headshellLen = 0.375;
    const collarX = -headshellLen * Math.sin(_RIG_HEADSHELL_OFFSET_YAW); // +0.1304
    const collarZ = _RIG_STYLUS_LOCAL_Z - headshellLen * Math.cos(_RIG_HEADSHELL_OFFSET_YAW); // +2.0384
    const collarY = -0.018;

    const sCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.0, 0.0),
      new THREE.Vector3(0.0, 0.0, 0.44),
      new THREE.Vector3(0.110, -0.004, 1.02),
      new THREE.Vector3(0.205, -0.009, 1.50),
      new THREE.Vector3(0.190, -0.014, 1.845),
      new THREE.Vector3(collarX, collarY, collarZ),
    ]);
    this._sArmCurve = sCurve;

    const tubeGeo = new THREE.TubeGeometry(sCurve, 64, 0.022, 18, false);
    const armTube = _rigSetShadows(new THREE.Mesh(tubeGeo, this._mats.mirrorChrome), true, true);
    armTube.name = 'SShapedTonearmTube';
    this.tonearmPitchGroup.add(armTube);

    // --- Angled Headshell, Finger Lift, Audiophile Cartridge & Diamond Stylus ---
    // Centered at (0, 0, 2.39) and rotated around Y by -20.34°, so local (0, -0.066, 0)
    // maps to EXACT tonearmPitchGroup local (0, -0.066, 2.39) regardless of offset yaw!
    const headshellGroup = new THREE.Group();
    headshellGroup.name = 'HeadshellCartridgeGroup';
    headshellGroup.position.set(0, 0, _RIG_STYLUS_LOCAL_Z);
    headshellGroup.rotation.y = _RIG_HEADSHELL_OFFSET_YAW;

    // Knurled chrome bayonet locking collar at z = -0.375
    const bayonetCollar = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.064, 20), this._mats.chrome),
      true,
      true
    );
    bayonetCollar.rotation.x = Math.PI * 0.5;
    bayonetCollar.position.set(0, collarY, -headshellLen);
    headshellGroup.add(bayonetCollar);

    const bayonetRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.018, 16),
      this._mats.antiqueBrass
    );
    bayonetRing.rotation.x = Math.PI * 0.5;
    bayonetRing.position.set(0, collarY, -headshellLen + 0.018);
    headshellGroup.add(bayonetRing);

    // Tapered headshell neck stem
    const hsNeck = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.110, 16), this._mats.anodizedBlack),
      true,
      true
    );
    hsNeck.rotation.x = Math.PI * 0.5;
    hsNeck.position.set(0, -0.015, -0.295);
    headshellGroup.add(hsNeck);

    // Slotted black anodized headshell top body
    const hsBody = _rigSetShadows(
      new THREE.Mesh(new RoundedBoxGeometry(0.118, 0.016, 0.345, 2, 0.004), this._mats.anodizedBlack),
      true,
      true
    );
    hsBody.position.set(0, -0.009, -0.072);
    headshellGroup.add(hsBody);

    // Front sculpted nose bevel & side skirts
    const hsNose = _rigSetShadows(
      new THREE.Mesh(new RoundedBoxGeometry(0.104, 0.014, 0.048, 2, 0.004), this._mats.gunmetal),
      true,
      true
    );
    hsNose.position.set(0, -0.013, 0.104);
    hsNose.rotation.x = 0.24;
    headshellGroup.add(hsNose);

    for (let side = -1; side <= 1; side += 2) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.022, 0.28), this._mats.anodizedBlack);
      skirt.position.set(side * 0.056, -0.018, -0.068);
      headshellGroup.add(skirt);

      // Tiny chrome mounting screws on top of headshell
      const hsScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.008, 12), this._mats.chrome);
      hsScrew.position.set(side * 0.028, 0.002, -0.045);
      headshellGroup.add(hsScrew);
    }

    // Arched polished chrome finger-lift handle protruding to the right (+X)
    const liftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.054, -0.010, -0.028),
      new THREE.Vector3(0.112, -0.005, 0.018),
      new THREE.Vector3(0.156, 0.014, 0.078),
      new THREE.Vector3(0.172, 0.032, 0.122),
    ]);
    const fingerLift = _rigSetShadows(
      new THREE.Mesh(new THREE.TubeGeometry(liftCurve, 20, 0.0068, 10, false), this._mats.mirrorChrome),
      true,
      true
    );
    headshellGroup.add(fingerLift);

    // Warm brushed-gold/copper audiophile moving-magnet cartridge block
    const cartFlange = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.009, 0.165), this._mats.brushedAluminum);
    cartFlange.position.set(0, -0.020, -0.062);
    headshellGroup.add(cartFlange);

    const cartBody = _rigSetShadows(
      new THREE.Mesh(new RoundedBoxGeometry(0.076, 0.031, 0.156, 2, 0.004), this._mats.goldCartridge),
      true,
      true
    );
    cartBody.position.set(0, -0.038, -0.066);
    headshellGroup.add(cartBody);

    // 4 tiny color-coded audiophile lead wires (red, green, white, blue) behind cartridge
    const leadColors = [0xd63930, 0x2f8f4e, 0xeae6dc, 0x2c68b8];
    for (let w = 0; w < 4; w++) {
      const lx = (w - 1.5) * 0.015;
      const ly = w % 2 === 0 ? -0.030 : -0.042;
      const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lx, ly, -0.142),
        new THREE.Vector3(lx * 1.15, ly - 0.006, -0.205),
        new THREE.Vector3(lx * 0.65, -0.020, -0.258),
      ]);
      const wireMat = new THREE.MeshStandardMaterial({
        color: leadColors[w],
        roughness: 0.45,
        metalness: 0.1,
      });
      headshellGroup.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 10, 0.0032, 6, false), wireMat));
    }

    // Stylus carrier grip nose
    const stylusGrip = _rigSetShadows(
      new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.022, 0.056, 2, 0.004), this._mats.anodizedBlack),
      true,
      true
    );
    stylusGrip.position.set(0, -0.045, 0.016);
    headshellGroup.add(stylusGrip);

    // Fine tilted silver cantilever rod
    const cantilever = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0022, 0.0022, 0.032, 8),
      this._mats.mirrorChrome
    );
    cantilever.position.set(0, -0.0555, -0.014);
    cantilever.rotation.x = Math.PI * 0.39;
    headshellGroup.add(cantilever);

    // Pinpoint diamond stylus tip with apex at EXACT local (0, -0.066, 0)
    const diamondMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffe0aa),
      emissiveIntensity: 0.25,
      metalness: 0.35,
      roughness: 0.05,
    });
    const stylusCone = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.009, 8), diamondMat);
    stylusCone.rotation.x = Math.PI; // point straight downward (-Y)
    stylusCone.position.set(0, _RIG_STYLUS_LOCAL_Y + 0.0045, 0); // apex = -0.0660 exact!
    headshellGroup.add(stylusCone);

    this.tonearmPitchGroup.add(headshellGroup);

    // Exact stylus world-position tracker marker at (0, -0.066, 2.39)
    this.stylusTipMarker = new THREE.Object3D();
    this.stylusTipMarker.name = 'StylusTipMarker';
    this.stylusTipMarker.position.set(0, _RIG_STYLUS_LOCAL_Y, _RIG_STYLUS_LOCAL_Z);
    this.tonearmPitchGroup.add(this.stylusTipMarker);

    this.tonearmYawGroup.add(this.tonearmPitchGroup);
    this.tonearmAssembly.add(this.tonearmYawGroup);

    // --- Stationary Armrest Cradle positioned precisely to hug the parked S-tube ---
    this._buildArmrestCradle(tonearm, sCurve);

    this._controlAnchors.tonearm = this.tonearmYawGroup;
    this.root.add(this.tonearmAssembly);
  }

  _buildArmrestCradle(tonearm, sCurve) {
    // Evaluate exact world position of the parked S-arm tube around z_local ≈ 1.48
    // so the U-shaped rubberized cradle hugs the tube with millimeter accuracy.
    const restSample = sCurve.getPoint(0.73); // local ~(0.204, -0.009, 1.49)
    const restEuler = new THREE.Euler(_RIG_REST_PITCH, tonearm.restYaw, 0, 'YXZ');
    const restWorld = restSample.clone().applyEuler(restEuler);
    restWorld.x += tonearm.pivotX;
    restWorld.y += tonearm.pivotY;
    restWorld.z += tonearm.pivotZ;

    const deckTopY = 0.858;
    const postGroup = new THREE.Group();
    postGroup.name = 'TonearmArmrest';
    postGroup.position.set(tonearm.armrestX, deckTopY, tonearm.armrestZ);

    // Deck mounting flange & vertical brushed-metal armrest post at (armrestX, 0.858, armrestZ)
    const flange = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.022, 24), this._mats.brushedAluminum),
      true,
      true
    );
    flange.position.y = 0.011;
    postGroup.add(flange);

    const cradleRelX = restWorld.x - tonearm.armrestX;
    const cradleRelY = restWorld.y - deckTopY - 0.022; // underside of arm tube (tube r = 0.022)
    const cradleRelZ = restWorld.z - tonearm.armrestZ;

    const postH = Math.max(0.18, cradleRelY - 0.045);
    const post = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, postH, 20), this._mats.brushedAluminum),
      true,
      true
    );
    post.position.y = 0.022 + postH * 0.5;
    postGroup.add(post);

    // Sleek machined horizontal offset arm linking post to exact parked S-tube cradle position
    const shoulderY = 0.022 + postH - 0.012;
    const armHorizDist = Math.hypot(cradleRelX, cradleRelZ);
    if (armHorizDist > 0.01) {
      const bridge = _rigSetShadows(
        new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.032, armHorizDist + 0.036, 2, 0.006), this._mats.brushedAluminum),
        true,
        true
      );
      bridge.position.set(cradleRelX * 0.5, shoulderY, cradleRelZ * 0.5);
      bridge.rotation.y = Math.atan2(cradleRelX, cradleRelZ);
      postGroup.add(bridge);
    }

    // U-shaped black rubberized tonearm cradle + tiny retaining clip latch
    const cradleGroup = new THREE.Group();
    cradleGroup.position.set(cradleRelX, cradleRelY, cradleRelZ);
    cradleGroup.rotation.y = tonearm.restYaw;

    const cradleStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.024, Math.max(0.02, cradleRelY - shoulderY + 0.01), 16),
      this._mats.anodizedBlack
    );
    cradleStem.position.y = -(cradleRelY - shoulderY) * 0.5;
    cradleGroup.add(cradleStem);

    const uBase = _rigSetShadows(
      new THREE.Mesh(new RoundedBoxGeometry(0.088, 0.022, 0.072, 2, 0.006), this._mats.matteRubber),
      true,
      true
    );
    uBase.position.y = -0.008;
    cradleGroup.add(uBase);

    const wallGeo = new RoundedBoxGeometry(0.020, 0.056, 0.068, 2, 0.005);
    const leftWall = _rigSetShadows(new THREE.Mesh(wallGeo, this._mats.matteRubber), true, true);
    leftWall.position.set(-0.036, 0.022, 0);
    const rightWall = _rigSetShadows(new THREE.Mesh(wallGeo, this._mats.matteRubber), true, true);
    rightWall.position.set(0.036, 0.022, 0);
    cradleGroup.add(leftWall, rightWall);

    // Tiny articulated chrome/black locking clip latch on outer cheek
    const clipLatch = new THREE.Mesh(
      new RoundedBoxGeometry(0.018, 0.044, 0.022, 2, 0.004),
      this._mats.chrome
    );
    clipLatch.position.set(0.044, 0.054, 0);
    clipLatch.rotation.z = -0.35;
    cradleGroup.add(clipLatch);

    postGroup.add(cradleGroup);
    this.tonearmAssembly.add(postGroup);
  }

  // =========================================================================
  // 7. Physical Interactive 3D Hardware Controls (Power, RPM, Volume)
  // =========================================================================
  _buildHardwareControls() {
    const { controls } = DIMENSIONS;
    this.controlsGroup = new THREE.Group();
    this.controlsGroup.name = 'HardwareControlsGroup';

    this._buildPowerSwitch(controls.powerSwitch);
    this._buildRpmSwitch(controls.rpmSwitch);
    this._buildVolumeKnob(controls.volumeKnob);

    this.root.add(this.controlsGroup);
  }

  _buildPowerSwitch(pos) {
    const group = new THREE.Group();
    group.name = 'PowerToggleSwitch';
    group.position.set(pos.x, 0.858, pos.z);

    const plateTex = this.textureFactory.createDeckLegendTexture('powerPlate');
    const plateTopMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.36,
      metalness: 0.58,
      envMapIntensity: 0.95,
    });
    const plate = _rigSetShadows(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.006, 0.28),
        [
          this._mats.antiqueBrass,
          this._mats.antiqueBrass,
          plateTopMat,
          this._mats.anodizedBlack,
          this._mats.antiqueBrass,
          this._mats.antiqueBrass,
        ]
      ),
      true,
      true
    );
    plate.position.y = 0.003;
    _rigTagInteractive(plate, 'power', '电源 / 播放拨杆 · 点击落针播放或归位', this.interactiveMeshes);
    group.add(plate);

    // Switch hex bushing & threaded collar (aligned with aperture at canvas y=0.54 -> local z=+0.011)
    const switchZ = 0.011;
    const leverMat = this._mats.chrome.clone();
    this._hoverMaterials.power.push(leverMat);

    const hexNut = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.016, 6), leverMat),
      true,
      true
    );
    hexNut.position.set(0, 0.014, switchZ);
    group.add(hexNut);

    const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.028, 20), leverMat);
    bushing.position.set(0, 0.030, switchZ);
    group.add(bushing);

    // Pivoting polished metallic toggle bat handle (+0.46 OFF / -0.46 ON)
    this.powerLeverPivot = new THREE.Group();
    this.powerLeverPivot.position.set(0, 0.040, switchZ);

    const batShaft = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.011, 0.142, 18), leverMat),
      true,
      true
    );
    batShaft.position.y = 0.071;
    const batTip = _rigSetShadows(new THREE.Mesh(new THREE.SphereGeometry(0.020, 16, 14), leverMat), true, true);
    batTip.position.y = 0.142;

    _rigTagInteractive(batShaft, 'power', '电源 / 播放拨杆 · 点击落针播放或归位', this.interactiveMeshes);
    _rigTagInteractive(batTip, 'power', '电源 / 播放拨杆 · 点击落针播放或归位', this.interactiveMeshes);
    this.powerLeverPivot.add(batShaft, batTip);
    group.add(this.powerLeverPivot);

    // Warm Amber Jewel Power Pilot LED right behind the power switch
    const ledBezel = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.018, 20), this._mats.antiqueBrass),
      true,
      true
    );
    ledBezel.position.set(0, 0.009, -0.195);
    group.add(ledBezel);

    this._powerLedMat = new THREE.MeshStandardMaterial({
      color: 0xffb85c,
      emissive: new THREE.Color(0xffa638),
      emissiveIntensity: 0.12,
      roughness: 0.15,
      metalness: 0.08,
    });
    const powerLed = new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 14), this._powerLedMat);
    powerLed.scale.set(1, 0.72, 1);
    powerLed.position.set(0, 0.018, -0.195);
    group.add(powerLed);

    // Invisible generous hit proxy so clicking the toggle switch is effortless
    const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.36), this._mats.hitProxy);
    hitProxy.position.set(0, 0.10, 0);
    _rigTagInteractive(hitProxy, 'power', '电源 / 播放拨杆 · 点击落针播放或归位', this.interactiveMeshes);
    group.add(hitProxy);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.10, switchZ);
    group.add(anchor);
    this._controlAnchors.power = anchor;

    this.controlsGroup.add(group);
  }

  _buildRpmSwitch(pos) {
    const group = new THREE.Group();
    group.name = 'RpmSelectorSwitch';
    group.position.set(pos.x, 0.858, pos.z);

    const plateTex = this.textureFactory.createDeckLegendTexture('rpmPlate');
    const plateTopMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.36,
      metalness: 0.58,
      envMapIntensity: 0.95,
    });
    const plate = _rigSetShadows(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.006, 0.26),
        [
          this._mats.antiqueBrass,
          this._mats.antiqueBrass,
          plateTopMat,
          this._mats.anodizedBlack,
          this._mats.antiqueBrass,
          this._mats.antiqueBrass,
        ]
      ),
      true,
      true
    );
    plate.position.y = 0.003;
    _rigTagInteractive(plate, 'rpm', '33⅓ / 45 RPM 转速开关 · 点击切换转速与音调', this.interactiveMeshes);
    group.add(plate);

    const switchZ = 0.010;
    const leverMat = this._mats.chrome.clone();
    this._hoverMaterials.rpm.push(leverMat);

    const hexNut = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.015, 6), leverMat),
      true,
      true
    );
    hexNut.position.set(0, 0.013, switchZ);
    group.add(hexNut);

    const bushing = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.029, 0.024, 20), leverMat);
    bushing.position.set(0, 0.027, switchZ);
    group.add(bushing);

    // Pivoting speed selector toggle (-0.42 for 33⅓ RPM, +0.42 for 45 RPM)
    this.rpmLeverPivot = new THREE.Group();
    this.rpmLeverPivot.position.set(0, 0.036, switchZ);

    const batShaft = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.010, 0.128, 18), leverMat),
      true,
      true
    );
    batShaft.position.y = 0.064;
    const batTip = _rigSetShadows(new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 14), leverMat), true, true);
    batTip.position.y = 0.128;

    _rigTagInteractive(batShaft, 'rpm', '33⅓ / 45 RPM 转速开关 · 点击切换转速与音调', this.interactiveMeshes);
    _rigTagInteractive(batTip, 'rpm', '33⅓ / 45 RPM 转速开关 · 点击切换转速与音调', this.interactiveMeshes);
    this.rpmLeverPivot.add(batShaft, batTip);
    group.add(this.rpmLeverPivot);

    // Dual tiny jewel LEDs for 33⅓ RPM (upper) and 45 RPM (lower)
    const ledBezelGeo = new THREE.CylinderGeometry(0.016, 0.020, 0.010, 14);
    const ledDomeGeo = new THREE.SphereGeometry(0.013, 14, 10);

    this._rpm33LedMat = new THREE.MeshStandardMaterial({
      color: 0xffcc70,
      emissive: new THREE.Color(0xffae3a),
      emissiveIntensity: 1.2,
      roughness: 0.18,
      metalness: 0.05,
    });
    const bezel33 = new THREE.Mesh(ledBezelGeo, this._mats.antiqueBrass);
    bezel33.position.set(0.066, 0.008, -0.044);
    const led33 = new THREE.Mesh(ledDomeGeo, this._rpm33LedMat);
    led33.scale.set(1, 0.7, 1);
    led33.position.set(0.066, 0.013, -0.044);
    group.add(bezel33, led33);

    this._rpm45LedMat = new THREE.MeshStandardMaterial({
      color: 0xff8c42,
      emissive: new THREE.Color(0xff6b1a),
      emissiveIntensity: 0.08,
      roughness: 0.18,
      metalness: 0.05,
    });
    const bezel45 = new THREE.Mesh(ledBezelGeo, this._mats.antiqueBrass);
    bezel45.position.set(0.066, 0.008, 0.078);
    const led45 = new THREE.Mesh(ledDomeGeo, this._rpm45LedMat);
    led45.scale.set(1, 0.7, 1);
    led45.position.set(0.066, 0.013, 0.078);
    group.add(bezel45, led45);

    // Invisible generous hit proxy
    const hitProxy = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.34), this._mats.hitProxy);
    hitProxy.position.set(0, 0.10, 0);
    _rigTagInteractive(hitProxy, 'rpm', '33⅓ / 45 RPM 转速开关 · 点击切换转速与音调', this.interactiveMeshes);
    group.add(hitProxy);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0.095, switchZ);
    group.add(anchor);
    this._controlAnchors.rpm = anchor;

    this.controlsGroup.add(group);
  }

  _buildVolumeKnob(spec) {
    const group = new THREE.Group();
    group.name = 'VolumePotentiometer';
    group.position.set(spec.x, 0.858, spec.z);

    // Engraved transparent dial scale plate around knob
    const scaleTex = this.textureFactory.createDeckLegendTexture('volumeScale');
    const scaleMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      transparent: true,
      alphaTest: 0.02,
      depthWrite: false,
      roughness: 0.42,
      metalness: 0.35,
    });
    const scalePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), scaleMat);
    scalePlane.rotation.x = -Math.PI * 0.5;
    scalePlane.position.y = 0.0018;
    group.add(scalePlane);

    // Stationary dark anodized lower collar skirt
    const baseSkirt = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(spec.radius + 0.008, spec.radius + 0.018, 0.022, 40), this._mats.anodizedBlack),
      true,
      true
    );
    baseSkirt.position.y = 0.011;
    group.add(baseSkirt);

    // Rotating Machined Champagne-Brass / Aluminum Potentiometer Knob
    this.volumeKnobPivot = new THREE.Group();
    this.volumeKnobPivot.name = 'VolumeKnobPivot';

    const knobBodyMat = this._mats.champagneBrass.clone();
    this._hoverMaterials.volume.push(knobBodyMat);

    const bodyH = spec.height - 0.042; // 0.148
    const knobBody = _rigSetShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(spec.radius - 0.012, spec.radius, bodyH, 48), knobBodyMat),
      true,
      true
    );
    knobBody.position.y = 0.022 + bodyH * 0.5;
    _rigTagInteractive(knobBody, 'volume', '音量旋转电位器 · 上下拖拽或滚轮调节音量', this.interactiveMeshes);
    this.volumeKnobPivot.add(knobBody);

    // 28 crisp machined vertical knurled grip ribs around knob perimeter
    const ribGeo = new THREE.BoxGeometry(0.010, bodyH - 0.016, 0.012);
    const ribCount = 28;
    const ribRadius = spec.radius - 0.005;
    for (let i = 0; i < ribCount; i++) {
      const ang = (i / ribCount) * _RIG_TAU;
      const rib = new THREE.Mesh(ribGeo, knobBodyMat);
      rib.position.set(Math.sin(ang) * ribRadius, 0.022 + bodyH * 0.5, Math.cos(ang) * ribRadius);
      rib.rotation.y = ang;
      this.volumeKnobPivot.add(rib);
    }

    // Beveled machined top cap
    const topCap = _rigSetShadows(
      new THREE.Mesh(
        new THREE.CylinderGeometry(spec.radius - 0.036, spec.radius - 0.012, 0.022, 48),
        this._mats.brushedAluminum
      ),
      true,
      true
    );
    topCap.position.y = 0.022 + bodyH + 0.011; // top = 0.192
    _rigTagInteractive(topCap, 'volume', '音量旋转电位器 · 上下拖拽或滚轮调节音量', this.interactiveMeshes);
    this.volumeKnobPivot.add(topCap);

    // Bright radial index marker bar pointing along -Z (12 o'clock at rotation.y = 0)
    // MIN (vol=0) = +135° (7:30 o'clock), MAX (vol=1) = -135° (4:30 o'clock) -> Clockwise increases volume!
    this._volumeIndexMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: new THREE.Color(0xffc86b),
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.15,
    });
    const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.009, 0.102), this._volumeIndexMat);
    topMarker.position.set(0, spec.height + 0.003, -0.098);
    const sideMarker = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.088, 0.012), this._volumeIndexMat);
    sideMarker.position.set(0, 0.128, -(spec.radius - 0.002));
    this.volumeKnobPivot.add(topMarker, sideMarker);

    group.add(this.volumeKnobPivot);

    // Generous hit proxy cylinder for easy drag/wheel/click interaction
    const hitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.radius + 0.055, spec.radius + 0.055, spec.height + 0.06, 24),
      this._mats.hitProxy
    );
    hitProxy.position.y = (spec.height + 0.06) * 0.5;
    _rigTagInteractive(hitProxy, 'volume', '音量旋转电位器 · 上下拖拽或滚轮调节音量', this.interactiveMeshes);
    group.add(hitProxy);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, spec.height * 0.65, 0);
    group.add(anchor);
    this._controlAnchors.volume = anchor;

    this.controlsGroup.add(group);
  }

  // =========================================================================
  // Tonearm State Machine Transitions & Public Control API
  // =========================================================================
  _beginPhase(nextState, duration, targetYaw, targetPitch) {
    this.armState = nextState;
    this._phaseElapsed = 0;
    this._phaseDuration = Math.max(0.01, duration);
    this._phaseStartYaw = this._armYaw;
    this._phaseTargetYaw = targetYaw;
    this._phaseStartPitch = this._armPitch;
    this._phaseTargetPitch = targetPitch;
  }

  _getVolumeTargetAngle() {
    return (1 - 2 * this.volume) * (Math.PI * 0.75); // +135° at 0 -> -135° at 1 (clockwise)
  }

  _syncTonearmTransform() {
    this.tonearmYawGroup.rotation.y = this._armYaw;
    this.tonearmPitchGroup.rotation.x = this._armPitch;

    // Synchronize hydraulic cueing lifter arch height & cueing lever angle with arm lift
    const liftNorm = _rigClamp(
      (_RIG_PLAY_PITCH - this._armPitch) / (_RIG_PLAY_PITCH - _RIG_LIFT_PITCH),
      0,
      1
    );
    if (this._cueLifterGroup) {
      this._cueLifterGroup.position.y = _rigLerp(0.312, 0.396, liftNorm);
    }
    if (this._cueLeverPivot) {
      this._cueLeverPivot.rotation.z = _rigLerp(-0.22, 0.34, liftNorm);
    }
  }

  _syncControlsImmediate() {
    this.powerLeverPivot.rotation.x = this.isPowered ? -0.46 : 0.46;
    this.rpmLeverPivot.rotation.x = this.rpm === 45 ? 0.42 : -0.42;
    this.volumeKnobPivot.rotation.y = this._getVolumeTargetAngle();
  }

  requestPlay(startProgress = 0) {
    const clamped = _rigClamp(Number(startProgress) || 0, 0, 1);
    this.isPowered = true;
    this.targetAngularVelocity = (RPM_MODES[this.rpm] || RPM_MODES[33]).radPerSec;
    this._targetProgress = clamped;
    this._playbackProgress = clamped;
    this._pendingSeekProgress = null;

    const targetYaw = getTonearmYawForProgress(clamped);

    if (this.armState === 'playing') {
      if (Math.abs(targetYaw - this._armYaw) > 0.04) {
        this.requestSeek(clamped);
      }
      return;
    }

    if (
      this.armState === 'parked' ||
      this.armState === 'lowering_to_rest' ||
      this.armState === 'lifting_from_vinyl'
    ) {
      const pitchDist = Math.abs(_RIG_LIFT_PITCH - this._armPitch);
      const liftDur = _rigClamp(0.28 * (pitchDist / Math.abs(_RIG_LIFT_PITCH - _RIG_REST_PITCH)), 0.10, 0.28);
      this._beginPhase('lifting_from_rest', liftDur, this._armYaw, _RIG_LIFT_PITCH);
      return;
    }

    if (
      this.armState === 'returning_to_rest' ||
      this.armState === 'swinging_to_vinyl' ||
      this.armState === 'seeking_swing'
    ) {
      const yawDist = Math.abs(targetYaw - this._armYaw);
      const swingDur = _rigClamp(0.24 + yawDist * 0.58, 0.24, 0.58);
      this._beginPhase('swinging_to_vinyl', swingDur, targetYaw, _RIG_LIFT_PITCH);
      return;
    }

    if (this.armState === 'lifting_from_rest' || this.armState === 'seeking_lift') {
      // Keep lifting and automatically swing to updated target progress
      return;
    }

    if (this.armState === 'lowering_to_vinyl') {
      if (Math.abs(targetYaw - this._armYaw) > 0.025) {
        this._beginPhase('lifting_from_rest', 0.16, this._armYaw, _RIG_LIFT_PITCH);
      }
    }
  }

  requestPause() {
    this.isPowered = false;
    this.targetAngularVelocity = 0;
    this._pendingSeekProgress = null;

    if (
      this.armState === 'parked' ||
      this.armState === 'lifting_from_vinyl' ||
      this.armState === 'returning_to_rest' ||
      this.armState === 'lowering_to_rest'
    ) {
      return;
    }

    if (this.armState === 'playing') {
      if (typeof this.callbacks.onStylusLifted === 'function') {
        this.callbacks.onStylusLifted('pause');
      }
      this._beginPhase('lifting_from_vinyl', 0.24, this._armYaw, _RIG_LIFT_PITCH);
      return;
    }

    if (this.armState === 'lowering_to_vinyl') {
      const pitchDist = Math.abs(_RIG_LIFT_PITCH - this._armPitch);
      const liftDur = _rigClamp(0.24 * (pitchDist / Math.abs(_RIG_LIFT_PITCH - _RIG_PLAY_PITCH)), 0.08, 0.24);
      this._beginPhase('lifting_from_vinyl', liftDur, this._armYaw, _RIG_LIFT_PITCH);
      return;
    }

    // Already lifted (lifting_from_rest, swinging_to_vinyl, seeking_lift, seeking_swing)
    const yawDist = Math.abs(DIMENSIONS.tonearm.restYaw - this._armYaw);
    const returnDur = _rigClamp(0.20 + yawDist * 0.58, 0.20, 0.54);
    this._beginPhase('returning_to_rest', returnDur, DIMENSIONS.tonearm.restYaw, _RIG_LIFT_PITCH);
  }

  requestSeek(progress01) {
    const clamped = _rigClamp(Number(progress01) || 0, 0, 1);

    // If parked or returning, smoothly initiate playback at the requested groove
    if (
      this.armState === 'parked' ||
      this.armState === 'lifting_from_vinyl' ||
      this.armState === 'returning_to_rest' ||
      this.armState === 'lowering_to_rest'
    ) {
      this.requestPlay(clamped);
      return;
    }

    this._targetProgress = clamped;
    this._playbackProgress = clamped;
    this._pendingSeekProgress = clamped;
    const targetYaw = getTonearmYawForProgress(clamped);

    if (this.armState === 'playing') {
      if (typeof this.callbacks.onStylusLifted === 'function') {
        this.callbacks.onStylusLifted('seek');
      }
      this._beginPhase('seeking_lift', 0.16, this._armYaw, _RIG_SEEK_LIFT_PITCH);
      return;
    }

    if (this.armState === 'lowering_to_vinyl') {
      this._beginPhase('seeking_lift', 0.14, this._armYaw, _RIG_SEEK_LIFT_PITCH);
      return;
    }

    if (this.armState === 'swinging_to_vinyl' || this.armState === 'seeking_swing') {
      const yawDist = Math.abs(targetYaw - this._armYaw);
      const swingDur = _rigClamp(0.18 + yawDist * 0.52, 0.18, 0.48);
      this._beginPhase(this.armState, swingDur, targetYaw, this._phaseTargetPitch);
    }
  }

  setPlaybackProgress(progress01) {
    const clamped = _rigClamp(Number(progress01) || 0, 0, 1);
    this._playbackProgress = clamped;
    if (this.armState === 'playing') {
      this._targetProgress = clamped;
    }
  }

  setRpm(rpm) {
    const normalized = Number(rpm) === 45 ? 45 : 33;
    this.rpm = normalized;
    if (this.isPowered) {
      this.targetAngularVelocity = RPM_MODES[normalized].radPerSec;
    }
  }

  setVolume(vol) {
    this.volume = _rigClamp(Number.isFinite(vol) ? vol : this.volume, 0, 1);
  }

  setVinylEdition(editionId, customLabelOverride = undefined) {
    const spec = _rigResolveEditionSpec(editionId);
    const sameEdition = spec.id === this.editionId && !this._swapAnim.active;

    if (sameEdition) {
      if (customLabelOverride !== undefined) {
        this._customLabelOverride = customLabelOverride;
        this.updateRecordLabel(this._customLabelOverride);
      }
      return;
    }

    // Update exposed editionId immediately and kick off tactile lift-swap-drop animation
    this.editionId = spec.id;
    this._swapAnim.active = true;
    this._swapAnim.elapsed = 0;
    this._swapAnim.duration = 0.40;
    this._swapAnim.swapped = false;
    this._swapAnim.nextEditionId = spec.id;
    this._swapAnim.nextCustomOverride = customLabelOverride;
  }

  updateRecordLabel(customOverride = null) {
    this._customLabelOverride = customOverride || null;

    if (!this._customLabelOverride) {
      if (this._customLabelTexture) {
        this._customLabelTexture.dispose();
        this._customLabelTexture = null;
      }
      this._labelMat.map = this._getEditionLabelTexture(this.editionId);
      this._labelMat.needsUpdate = true;
      return;
    }

    const freshTex = this.textureFactory.createRecordLabelTexture(this.editionId, this._customLabelOverride);
    if (this._customLabelTexture) {
      this._customLabelTexture.dispose();
    }
    this._customLabelTexture = freshTex;
    this._labelMat.map = freshTex;
    this._labelMat.needsUpdate = true;
  }

  setHoveredControl(controlId) {
    if (
      controlId === 'power' ||
      controlId === 'rpm' ||
      controlId === 'volume' ||
      controlId === 'vinyl'
    ) {
      this._hoveredControl = controlId;
    } else {
      this._hoveredControl = null;
    }
  }

  // =========================================================================
  // Frame Update Loop (Platter Inertia, Tonearm State Machine, LEDs, Swap)
  // =========================================================================
  update(dt, audioLevel = 0) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.12) : 0;
    const safeAudio = Number.isFinite(audioLevel) ? _rigClamp(audioLevel, 0, 1) : 0;

    // 1. Platter rotational inertia (direct-drive torque spin-up & heavy aluminum coast-down)
    const accelRate = this.isPowered ? 4.6 : 1.95;
    this.angularVelocity = _rigDamp(this.angularVelocity, this.targetAngularVelocity, accelRate, safeDt);
    if (!this.isPowered && this.angularVelocity < 0.0015) {
      this.angularVelocity = 0;
    }

    if (this.angularVelocity > 0 && safeDt > 0) {
      const deltaAngle = this.angularVelocity * safeDt;
      this.platterGroup.rotation.y -= deltaAngle; // Clockwise viewed from above
      this.platterAngle = (this.platterAngle + deltaAngle) % _RIG_TAU;
    }

    // 2. Tonearm state machine & smooth kinematics
    this._updateTonearmKinematics(safeDt);

    // 3. Vinyl swap tactile lift-and-drop animation
    this._updateVinylSwap(safeDt);

    // 4. Physical 3D hardware controls animation (levers, rotary knob, LEDs, strobe lamp)
    this._updateHardwareControls(safeDt, safeAudio);

    // 5. Subtle emissive hover feedback on active 3D physical control
    this._updateHoverGlow(safeDt);
  }

  _updateTonearmKinematics(dt) {
    if (this.armState === 'parked') {
      this._armYaw = _rigDamp(this._armYaw, DIMENSIONS.tonearm.restYaw, 10, dt);
      this._armPitch = _rigDamp(this._armPitch, _RIG_REST_PITCH, 10, dt);
      this._syncTonearmTransform();
      return;
    }

    if (this.armState === 'playing') {
      const grooveYaw = getTonearmYawForProgress(this._playbackProgress);
      this._playWobblePhase += dt * (this.angularVelocity > 0 ? this.angularVelocity : 3.5);
      const microSway = Math.sin(this._playWobblePhase) * 0.00022;
      this._armYaw = _rigDamp(this._armYaw, grooveYaw + microSway, 11, dt);
      this._armPitch = _rigDamp(this._armPitch, _RIG_PLAY_PITCH, 14, dt);
      this._syncTonearmTransform();
      return;
    }

    // Timed kinematic transitions
    this._phaseElapsed += dt;
    const rawT = _rigClamp(this._phaseElapsed / this._phaseDuration, 0, 1);

    if (this.armState === 'lifting_from_rest') {
      const e = _rigEaseOutCubic(rawT);
      this._armPitch = _rigLerp(this._phaseStartPitch, this._phaseTargetPitch, e);
      if (rawT >= 1) {
        const targetYaw = getTonearmYawForProgress(this._targetProgress);
        const yawDist = Math.abs(targetYaw - this._armYaw);
        const swingDur = _rigClamp(0.28 + yawDist * 0.50, 0.30, 0.56);
        this._beginPhase('swinging_to_vinyl', swingDur, targetYaw, _RIG_LIFT_PITCH);
      }
    } else if (this.armState === 'swinging_to_vinyl') {
      const e = _rigEaseInOutCubic(rawT);
      this._armYaw = _rigLerp(this._phaseStartYaw, this._phaseTargetYaw, e);
      this._armPitch = _rigLerp(this._phaseStartPitch, this._phaseTargetPitch, _rigEaseOutCubic(rawT));
      if (rawT >= 1) {
        this._beginPhase('lowering_to_vinyl', 0.30, this._armYaw, _RIG_PLAY_PITCH);
      }
    } else if (this.armState === 'lowering_to_vinyl') {
      const e = _rigEaseInOutSine(rawT);
      this._armPitch = _rigLerp(this._phaseStartPitch, this._phaseTargetPitch, e);
      if (rawT >= 1) {
        this._armPitch = _RIG_PLAY_PITCH;
        this.armState = 'playing';
        const landedProgress =
          this._pendingSeekProgress !== null ? this._pendingSeekProgress : this._targetProgress;
        this._pendingSeekProgress = null;
        this._syncTonearmTransform();
        if (typeof this.callbacks.onStylusLanded === 'function') {
          this.callbacks.onStylusLanded(landedProgress);
        }
        return;
      }
    } else if (this.armState === 'seeking_lift') {
      const e = _rigEaseOutCubic(rawT);
      this._armPitch = _rigLerp(this._phaseStartPitch, this._phaseTargetPitch, e);
      if (rawT >= 1) {
        const targetYaw = getTonearmYawForProgress(this._targetProgress);
        const yawDist = Math.abs(targetYaw - this._armYaw);
        const swingDur = _rigClamp(0.18 + yawDist * 0.52, 0.18, 0.42);
        this._beginPhase('seeking_swing', swingDur, targetYaw, _RIG_SEEK_LIFT_PITCH);
      }
    } else if (this.armState === 'seeking_swing') {
      const e = _rigEaseInOutCubic(rawT);
      this._armYaw = _rigLerp(this._phaseStartYaw, this._phaseTargetYaw, e);
      if (rawT >= 1) {
        this._beginPhase('lowering_to_vinyl', 0.22, this._armYaw, _RIG_PLAY_PITCH);
      }
    } else if (this.armState === 'lifting_from_vinyl') {
      const e = _rigEaseOutCubic(rawT);
      this._armPitch = _rigLerp(this._phaseStartPitch, this._phaseTargetPitch, e);
      if (rawT >= 1) {
        const yawDist = Math.abs(DIMENSIONS.tonearm.restYaw - this._armYaw);
        const returnDur = _rigClamp(0.24 + yawDist * 0.50, 0.26, 0.54);
        this._beginPhase('returning_to_rest', returnDur, DIMENSIONS.tonearm.restYaw, _RIG_LIFT_PITCH);
      }
    } else if (this.armState === 'returning_to_rest') {
      const e = _rigEaseInOutCubic(rawT);
      this._armYaw = _rigLerp(this._phaseStartYaw, this._phaseTargetYaw, e);
      this._armPitch = _rigLerp(this._phaseStartPitch, this._phaseTargetPitch, _rigEaseOutCubic(rawT));
      if (rawT >= 1) {
        this._beginPhase('lowering_to_rest', 0.24, DIMENSIONS.tonearm.restYaw, _RIG_REST_PITCH);
      }
    } else if (this.armState === 'lowering_to_rest') {
      const e = _rigEaseInOutSine(rawT);
      this._armPitch = _rigLerp(this._phaseStartPitch, this._phaseTargetPitch, e);
      if (rawT >= 1) {
        this._armYaw = DIMENSIONS.tonearm.restYaw;
        this._armPitch = _RIG_REST_PITCH;
        this.armState = 'parked';
        this._syncTonearmTransform();
        if (typeof this.callbacks.onParked === 'function') {
          this.callbacks.onParked();
        }
        return;
      }
    }

    this._syncTonearmTransform();
  }

  _updateVinylSwap(dt) {
    if (!this._swapAnim.active) return;

    this._swapAnim.elapsed += dt;
    const t = _rigClamp(this._swapAnim.elapsed / this._swapAnim.duration, 0, 1);
    const swapPoint = 0.36;

    if (t < swapPoint) {
      const u = _rigEaseOutCubic(t / swapPoint);
      this.vinylSwapGroup.position.y = u * 0.30;
      this.vinylSwapGroup.rotation.z = u * 0.042;
    } else {
      if (!this._swapAnim.swapped) {
        this._swapAnim.swapped = true;
        this._applyVinylEditionImmediate(
          this._swapAnim.nextEditionId,
          this._swapAnim.nextCustomOverride
        );
      }
      const d = _rigEaseOutCubic((t - swapPoint) / (1 - swapPoint));
      this.vinylSwapGroup.position.y = (1 - d) * 0.30;
      this.vinylSwapGroup.rotation.z = (1 - d) * 0.042;
    }

    if (t >= 1) {
      this._swapAnim.active = false;
      this.vinylSwapGroup.position.y = 0;
      this.vinylSwapGroup.rotation.z = 0;
    }
  }

  _updateHardwareControls(dt, audioLevel) {
    // Power toggle lever (-0.46 ON, +0.46 OFF)
    const powerTargetX = this.isPowered ? -0.46 : 0.46;
    this.powerLeverPivot.rotation.x = _rigDamp(this.powerLeverPivot.rotation.x, powerTargetX, 16, dt);

    // 33⅓ / 45 RPM toggle lever (-0.42 = 33⅓, +0.42 = 45)
    const rpmTargetX = this.rpm === 45 ? 0.42 : -0.42;
    this.rpmLeverPivot.rotation.x = _rigDamp(this.rpmLeverPivot.rotation.x, rpmTargetX, 16, dt);

    // Rotary volume potentiometer knob (+135° MIN .. -135° MAX)
    const volTargetY = this._getVolumeTargetAngle();
    this.volumeKnobPivot.rotation.y = _rigDamp(this.volumeKnobPivot.rotation.y, volTargetY, 18, dt);

    // Warm Amber Jewel Power LED (breathes organically with audioLevel while active)
    const powerGlowTarget = this.isPowered ? 2.1 + audioLevel * 1.15 : 0.10;
    this._powerLedMat.emissiveIntensity = _rigDamp(
      this._powerLedMat.emissiveIntensity,
      powerGlowTarget,
      12,
      dt
    );

    // Speed Indicator LEDs
    const activeFactor = this.isPowered ? 1.0 : 0.42;
    const led33Target = (this.rpm === 33 ? 2.2 : 0.06) * activeFactor;
    const led45Target = (this.rpm === 45 ? 2.2 : 0.06) * activeFactor;
    this._rpm33LedMat.emissiveIntensity = _rigDamp(this._rpm33LedMat.emissiveIntensity, led33Target, 14, dt);
    this._rpm45LedMat.emissiveIntensity = _rigDamp(this._rpm45LedMat.emissiveIntensity, led45Target, 14, dt);

    // Neon Amber Strobe Pilot Lamp & PointLight casting warm orange glow on rotating strobe dots
    const spinNorm = _rigClamp(this.angularVelocity / RPM_MODES[33].radPerSec, 0, 1.35);
    const strobeActive = this.isPowered || spinNorm > 0.05;
    const strobeLensTarget = strobeActive ? 1.95 + Math.min(spinNorm, 1) * 1.05 + audioLevel * 0.25 : 0.22;
    const strobeLightTarget = strobeActive ? 0.85 + Math.min(spinNorm, 1) * 1.45 + audioLevel * 0.20 : 0.0;

    this._strobeLensMat.emissiveIntensity = _rigDamp(
      this._strobeLensMat.emissiveIntensity,
      strobeLensTarget,
      10,
      dt
    );
    this.strobeLight.intensity = _rigDamp(this.strobeLight.intensity, strobeLightTarget, 10, dt);
  }

  _updateHoverGlow(dt) {
    const keys = ['power', 'rpm', 'volume', 'vinyl'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const target = this._hoveredControl === k ? 1 : 0;
      const cur = _rigDamp(this._hoverIntensity[k], target, 14, dt);
      this._hoverIntensity[k] = cur;

      const mats = this._hoverMaterials[k];
      for (let m = 0; m < mats.length; m++) {
        if (k === 'vinyl') {
          mats[m].emissive.setRGB(cur * 0.18, cur * 0.11, cur * 0.04);
          mats[m].emissiveIntensity = cur > 0.005 ? 1.0 : 0.0;
        } else {
          mats[m].emissive.setRGB(cur * 0.36, cur * 0.23, cur * 0.07);
          mats[m].emissiveIntensity = cur > 0.005 ? 1.0 : 0.0;
        }
      }
    }

    // Subtle luminance lift on volume index line when hovered
    if (this._volumeIndexMat) {
      const targetIdx = 0.45 + this._hoverIntensity.volume * 0.85;
      this._volumeIndexMat.emissiveIntensity = targetIdx;
    }
  }

  // =========================================================================
  // Diagnostic & Spatial Query Helpers
  // =========================================================================
  getStylusWorldPosition() {
    this.root.updateMatrixWorld(true);
    return this.stylusTipMarker.getWorldPosition(new THREE.Vector3());
  }

  getControlWorldPosition(controlId) {
    this.root.updateMatrixWorld(true);
    if (controlId === 'stylus') {
      return this.getStylusWorldPosition();
    }
    if (controlId === 'platter') {
      return new THREE.Vector3(
        DIMENSIONS.platter.centerX,
        DIMENSIONS.vinyl.topY,
        DIMENSIONS.platter.centerZ
      );
    }
    const anchor = this._controlAnchors[controlId];
    if (anchor) {
      return anchor.getWorldPosition(new THREE.Vector3());
    }
    return new THREE.Vector3(0, DIMENSIONS.vinyl.topY, 0);
  }

  getKinematicsState() {
    this.root.updateMatrixWorld(true);
    this.stylusTipMarker.getWorldPosition(this._tempVec3);
    const sx = this._tempVec3.x;
    const sy = this._tempVec3.y;
    const sz = this._tempVec3.z;
    const stylusRadiusFromSpindle = Math.hypot(
      sx - DIMENSIONS.platter.centerX,
      sz - DIMENSIONS.platter.centerZ
    );

    return {
      armState: this.armState,
      armYaw: this._armYaw,
      armPitch: this._armPitch,
      platterAngularVelocity: this.angularVelocity,
      targetAngularVelocity: this.targetAngularVelocity,
      platterAngle: this.platterAngle,
      platterRotationY: this.platterGroup.rotation.y,
      rpm: this.rpm,
      volume: this.volume,
      editionId: this.editionId,
      stylusWorldPos: [sx, sy, sz],
      stylusRadiusFromSpindle,
      isPowered: this.isPowered,
    };
  }

  dispose() {
    const disposedGeos = new Set();
    const disposedMats = new Set();

    this.root.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < list.length; i++) {
          const mat = list[i];
          if (mat && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose();
          }
        }
      }
    });

    if (this._customLabelTexture) {
      this._customLabelTexture.dispose();
      this._customLabelTexture = null;
    }
    for (const tex of this._labelTextureCache.values()) {
      if (tex && typeof tex.dispose === 'function') {
        tex.dispose();
      }
    }
    this._labelTextureCache.clear();
    this.interactiveMeshes.length = 0;
  }
}
