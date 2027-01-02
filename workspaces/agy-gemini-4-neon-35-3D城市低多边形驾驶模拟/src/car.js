import * as THREE from 'three';
import { CAR_CONFIG } from './config.js';

/**
 * PolyDrive City — Low-Poly Sports Car Visual Assembly
 *
 * Coordinate Convention (STRICT):
 *   - Local -Z: FRONT (nose, hood, splitter, front axle at z = -1.32, headlights at z ≈ -2.14)
 *   - Local +Z: REAR  (trunk, spoiler, diffuser, rear axle at z = +1.34, taillights at z ≈ +2.16)
 *   - Local +X: RIGHT, -X: LEFT, +Y: UP
 *   - Tires rest on y = 0 (wheel centers at y = CAR_CONFIG.WHEEL_RADIUS = 0.36)
 *   - Positive steerAngle turns front wheels toward -X (LEFT)
 *   - wheel.rotation.x = carState.wheelSpin (decreases when rolling forward along -Z)
 *   - chassisGroup.rotation.x = carState.pitch (+ lifts nose UP, - dips nose DOWN)
 *   - chassisGroup.rotation.z = carState.roll (- leans RIGHT on left turn, + leans LEFT on right turn)
 */

function _carClamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/**
 * Builds a closed, flat-shaded 8-vertex trapezoidal frustum BufferGeometry with
 * mathematically verified outward CCW winding.
 */
function _carCreateFrustumGeometry(bottom, top) {
  const bFL = [-bottom.hwF, bottom.y, bottom.zFront];
  const bFR = [bottom.hwF, bottom.y, bottom.zFront];
  const bRR = [bottom.hwR, bottom.y, bottom.zRear];
  const bRL = [-bottom.hwR, bottom.y, bottom.zRear];

  const tFL = [-top.hwF, top.y, top.zFront];
  const tFR = [top.hwF, top.y, top.zFront];
  const tRR = [top.hwR, top.y, top.zRear];
  const tRL = [-top.hwR, top.y, top.zRear];

  const positions = [];
  function pushQuad(a, b, c, d) {
    positions.push(
      a[0], a[1], a[2],
      b[0], b[1], b[2],
      c[0], c[1], c[2],
      a[0], a[1], a[2],
      c[0], c[1], c[2],
      d[0], d[1], d[2]
    );
  }

  // Top (+Y), Bottom (-Y), Front (-Z), Rear (+Z), Right (+X), Left (-X)
  pushQuad(tFL, tRL, tRR, tFR);
  pushQuad(bFL, bFR, bRR, bRL);
  pushQuad(bFL, tFL, tFR, bFR);
  pushQuad(bRL, bRR, tRR, tRL);
  pushQuad(bFR, tFR, tRR, bRR);
  pushQuad(bRL, tRL, tFL, bFL);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a thin solid quad slab extruded outward along the quad's CCW normal.
 * Points p0, p1, p2, p3 must be ordered CCW when viewed from the front/outward normal.
 */
function _carCreateQuadSlabGeometry(p0, p1, p2, p3, thickness) {
  const v0 = new THREE.Vector3(p0[0], p0[1], p0[2]);
  const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
  const v2 = new THREE.Vector3(p2[0], p2[1], p2[2]);
  const v3 = new THREE.Vector3(p3[0], p3[1], p3[2]);

  const e1 = new THREE.Vector3().subVectors(v1, v0);
  const e2 = new THREE.Vector3().subVectors(v2, v0);
  const normal = new THREE.Vector3().crossVectors(e1, e2).normalize();
  const off = normal.multiplyScalar(thickness);

  const f0 = v0.clone().add(off);
  const f1 = v1.clone().add(off);
  const f2 = v2.clone().add(off);
  const f3 = v3.clone().add(off);

  const positions = [];
  function pushQuad(a, b, c, d) {
    positions.push(
      a.x, a.y, a.z,
      b.x, b.y, b.z,
      c.x, c.y, c.z,
      a.x, a.y, a.z,
      c.x, c.y, c.z,
      d.x, d.y, d.z
    );
  }

  // Front face (+n), Back face (-n), and 4 perimeter edges
  pushQuad(f0, f1, f2, f3);
  pushQuad(v0, v3, v2, v1);
  pushQuad(v0, v1, f1, f0);
  pushQuad(v1, v2, f2, f1);
  pushQuad(v2, v3, f3, f2);
  pushQuad(v3, v0, f0, f3);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds an angled strut/pillar mesh connecting point A to point B with rectangular cross-section.
 */
function _carCreateBeamMesh(a, b, widthX, thicknessZ, material) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = dir.length();

  const geom = new THREE.BoxGeometry(widthX, len, thicknessZ);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the main sculpted wedge body shell from a 2D side silhouette with clean
 * polygonal front & rear wheel arch cutouts, then tapers nose/tail & upper shoulders.
 */
function _carCreateSculptedBodyGeometry() {
  // Side profile in (u = carZ, v = carY): -Z front, +Z rear, +Y up
  const profile = [
    // Front lower nose & bumper chin
    [-2.17, 0.28],
    [-1.82, 0.24],
    // Front wheel arch cutout (centered at z = -1.32, y = 0.36; radius ~0.41-0.45m)
    [-1.76, 0.24],
    [-1.75, 0.46],
    [-1.63, 0.64],
    [-1.48, 0.74],
    [-1.32, 0.765],
    [-1.16, 0.74],
    [-1.01, 0.64],
    [-0.89, 0.46],
    [-0.88, 0.24],
    // Side sill / rocker between axles
    [0.90, 0.24],
    // Rear wheel arch cutout (centered at z = +1.34, y = 0.36; radius ~0.41-0.45m)
    [0.91, 0.46],
    [1.03, 0.64],
    [1.18, 0.745],
    [1.34, 0.77],
    [1.50, 0.745],
    [1.65, 0.64],
    [1.77, 0.46],
    [1.78, 0.25],
    // Rear bumper underside & tail fascia
    [2.14, 0.36],
    [2.16, 0.72],
    [2.10, 0.84],
    // Rear deck & muscular rear haunches
    [1.86, 0.88],
    [1.34, 0.90],
    [0.78, 0.86],
    // Waistline / cowl / sloping sports hood
    [-0.74, 0.85],
    [-1.32, 0.82],
    [-1.82, 0.68],
    [-2.14, 0.54],
    [-2.18, 0.36],
  ];

  const shape = new THREE.Shape();
  shape.moveTo(profile[0][0], profile[0][1]);
  for (let i = 1; i < profile.length; i++) {
    shape.lineTo(profile[i][0], profile[i][1]);
  }
  shape.closePath();

  const bodyWidth = 1.90;
  let geom = new THREE.ExtrudeGeometry(shape, {
    depth: bodyWidth,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });

  // Center extrusion along local Z, then map shape (u=Z, v=Y, w=X) -> Three.js (X, Y, Z)
  geom.translate(0, 0, -bodyWidth * 0.5);
  geom.rotateY(-Math.PI / 2);

  // Subtle wedge nose taper, rear tail tuck, and upper shoulder tumblehome
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let scaleX = 1.0;

    // Taper nose ahead of front wheel arch
    if (z < -1.78) {
      const noseT = _carClamp((-1.78 - z) / 0.40, 0, 1);
      scaleX *= 1.0 - 0.11 * noseT;
    }

    // Gentle tail taper behind rear wheel arch
    if (z > 1.80) {
      const tailT = _carClamp((z - 1.80) / 0.36, 0, 1);
      scaleX *= 1.0 - 0.055 * tailT;
    }

    // Crisp upper shoulder tumblehome bevel
    if (y > 0.62) {
      const upperT = _carClamp((y - 0.62) / 0.28, 0, 1);
      scaleX *= 1.0 - 0.048 * upperT;
    }

    pos.setX(i, x * scaleX);
  }

  if (geom.index) {
    geom = geom.toNonIndexed();
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a crisp polygonal carbon fender flare arch framing a wheel well without
 * intruding into the wheel clearance zone.
 */
function _carCreateFenderFlareGeometry(archPoints, centerZ, centerY, thickness, widthX) {
  const outer = [];
  for (let i = 0; i < archPoints.length; i++) {
    const pz = archPoints[i][0];
    const py = archPoints[i][1];
    let dz = pz - centerZ;
    let dy = py - centerY;
    const len = Math.hypot(dz, dy) || 1;
    dz /= len;
    dy /= len;
    const oz = pz + dz * thickness;
    const oy = Math.max(0.24, py + dy * thickness);
    outer.push([oz, oy]);
  }

  const shape = new THREE.Shape();
  shape.moveTo(outer[0][0], outer[0][1]);
  for (let i = 1; i < outer.length; i++) {
    shape.lineTo(outer[i][0], outer[i][1]);
  }
  for (let i = archPoints.length - 1; i >= 0; i--) {
    shape.lineTo(archPoints[i][0], archPoints[i][1]);
  }
  shape.closePath();

  let geom = new THREE.ExtrudeGeometry(shape, {
    depth: widthX,
    bevelEnabled: false,
    steps: 1,
  });
  geom.translate(0, 0, -widthX * 0.5);
  geom.rotateY(-Math.PI / 2);
  if (geom.index) {
    geom = geom.toNonIndexed();
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a soft linear fade gradient texture for additive volumetric headlight cones
 * so the far end dissolves cleanly with no hard cutoff edge.
 */
function _carCreateBeamTexture() {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // In Three.js CanvasTexture (flipY = true), y=0 maps to UV v=1 (narrow apex near lens)
  // and y=height maps to UV v=0 (wide far end of beam).
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.18, 'rgba(235, 248, 255, 0.65)');
  grad.addColorStop(0.55, 'rgba(215, 240, 255, 0.24)');
  grad.addColorStop(1.0, 'rgba(200, 235, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds one detailed low-poly articulated sports wheel with rubber tire, recessed
 * dark inner barrel, bright alloy rim lip, 5 clearly visible star spokes, and hub cap.
 *
 * @param {number} radius - Wheel radius (CAR_CONFIG.WHEEL_RADIUS)
 * @param {number} width - Tire width
 * @param {number} sideSign - -1 for left wheels (-X outer face), +1 for right wheels (+X outer face)
 * @param {object} mats - Shared wheel materials
 */
function _carCreateWheel(radius, width, sideSign, mats) {
  const wheelGroup = new THREE.Group();

  // 1. Dark rubber tire cylinder (14 radial segments for crisp low-poly look)
  const tireGeom = new THREE.CylinderGeometry(radius, radius, width, 14);
  tireGeom.rotateZ(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeom, mats.tire);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheelGroup.add(tireMesh);

  // 2. Recessed dark metallic inner barrel
  const barrelRadius = radius * 0.64;
  const barrelGeom = new THREE.CylinderGeometry(barrelRadius, barrelRadius, width * 0.84, 14);
  barrelGeom.rotateZ(Math.PI / 2);
  const barrelMesh = new THREE.Mesh(barrelGeom, mats.barrel);
  barrelMesh.position.x = -sideSign * (width * 0.02);
  wheelGroup.add(barrelMesh);

  // Inner backing disc on inboard side so under-car angles look solid
  const innerDiscGeom = new THREE.CylinderGeometry(barrelRadius * 0.92, barrelRadius * 0.92, 0.03, 12);
  innerDiscGeom.rotateZ(Math.PI / 2);
  const innerDisc = new THREE.Mesh(innerDiscGeom, mats.barrel);
  innerDisc.position.x = -sideSign * (width * 0.44);
  wheelGroup.add(innerDisc);

  // 3. Bright alloy outer rim lip ring
  const outerFaceX = sideSign * (width * 0.44);
  const rimLipGeom = new THREE.TorusGeometry(radius * 0.64, 0.028, 6, 14);
  rimLipGeom.rotateY(Math.PI / 2);
  const rimLip = new THREE.Mesh(rimLipGeom, mats.alloy);
  rimLip.position.x = outerFaceX;
  wheelGroup.add(rimLip);

  // Secondary subtle bright step inside the rim lip
  const rimRingGeom = new THREE.TorusGeometry(radius * 0.58, 0.015, 5, 14);
  rimRingGeom.rotateY(Math.PI / 2);
  const rimRing = new THREE.Mesh(rimRingGeom, mats.alloy);
  rimRing.position.x = sideSign * (width * 0.40);
  wheelGroup.add(rimRing);

  // 4. 5 clearly visible bright alloy star spokes (spin clearly around local X axis)
  const spokeCount = 5;
  const spokeLen = radius * 0.56;
  const spokeMidR = radius * 0.34;
  const spokeGeom = new THREE.BoxGeometry(0.032, spokeLen, 0.052);
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeom, mats.alloy);
    spoke.position.set(
      sideSign * (width * 0.445),
      Math.cos(angle) * spokeMidR,
      Math.sin(angle) * spokeMidR
    );
    spoke.rotation.x = angle;
    wheelGroup.add(spoke);
  }

  // 5. Center alloy hub cap + crimson center-lock nut accent
  const hubGeom = new THREE.CylinderGeometry(0.082, 0.092, 0.044, 10);
  hubGeom.rotateZ(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeom, mats.alloy);
  hubMesh.position.x = sideSign * (width * 0.455);
  wheelGroup.add(hubMesh);

  const capGeom = new THREE.CylinderGeometry(0.038, 0.038, 0.05, 8);
  capGeom.rotateZ(Math.PI / 2);
  const capMesh = new THREE.Mesh(capGeom, mats.hubAccent);
  capMesh.position.x = sideSign * (width * 0.468);
  wheelGroup.add(capMesh);

  return wheelGroup;
}

/**
 * Creates the PolyDrive City low-poly sports car and attaches it to the scene.
 *
 * @param {THREE.Scene} scene
 */
export function createCar(scene) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'CarRoot';

  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'CarChassis';
  rootGroup.add(chassisGroup);

  // =========================================================================
  // Shared Materials
  // =========================================================================
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xff3b47,
    metalness: 0.32,
    roughness: 0.24,
    flatShading: true,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1b2029,
    metalness: 0.24,
    roughness: 0.52,
    flatShading: true,
  });

  const underbodyMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    metalness: 0.15,
    roughness: 0.82,
    flatShading: true,
  });

  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf6f9fc,
    metalness: 0.18,
    roughness: 0.26,
    flatShading: true,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1a2c44,
    roughness: 0.1,
    metalness: 0.65,
    flatShading: true,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    metalness: 0.92,
    roughness: 0.14,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    emissive: 0xdff4ff,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.1,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xcc1122,
    emissive: 0xff1e2d,
    emissiveIntensity: 0.65,
    roughness: 0.18,
    metalness: 0.15,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ec,
    emissive: 0xffffff,
    emissiveIntensity: 0.05,
    roughness: 0.2,
    metalness: 0.1,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6ff,
    emissive: 0x76e2ff,
    emissiveIntensity: 0.45,
    roughness: 0.28,
    metalness: 0.1,
  });

  const wheelMats = {
    tire: new THREE.MeshStandardMaterial({
      color: 0x191d24,
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true,
    }),
    barrel: new THREE.MeshStandardMaterial({
      color: 0x161c26,
      roughness: 0.42,
      metalness: 0.65,
      flatShading: true,
    }),
    alloy: new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      roughness: 0.22,
      metalness: 0.82,
      flatShading: true,
    }),
    hubAccent: new THREE.MeshStandardMaterial({
      color: 0xff3b47,
      roughness: 0.3,
      metalness: 0.35,
      flatShading: true,
    }),
  };

  // =========================================================================
  // 1. Sculpted Low-Poly Wedge Body & Carbon Aero Kit
  // =========================================================================
  const mainBodyGeom = _carCreateSculptedBodyGeometry();
  const mainBodyMesh = new THREE.Mesh(mainBodyGeom, bodyMat);
  mainBodyMesh.name = 'bodyShell';
  mainBodyMesh.castShadow = true;
  mainBodyMesh.receiveShadow = true;
  chassisGroup.add(mainBodyMesh);

  // Inner underbody & wheel-well liner tub (narrowed to ±0.56 so steered front & wide rear tires clear completely)
  const underbodyTub = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.50, 3.88), underbodyMat);
  underbodyTub.position.set(0, 0.48, -0.02);
  underbodyTub.castShadow = true;
  underbodyTub.receiveShadow = true;
  chassisGroup.add(underbodyTub);

  // Sculpted front splitter + upturned aero endplates
  const frontSplitter = new THREE.Mesh(
    _carCreateFrustumGeometry(
      { y: 0.19, zFront: -2.24, zRear: -1.78, hwF: 0.84, hwR: 0.94 },
      { y: 0.255, zFront: -2.18, zRear: -1.78, hwF: 0.86, hwR: 0.95 }
    ),
    trimMat
  );
  frontSplitter.castShadow = true;
  frontSplitter.receiveShadow = true;
  chassisGroup.add(frontSplitter);

  const endplateGeom = new THREE.BoxGeometry(0.04, 0.13, 0.32);
  for (let side = -1; side <= 1; side += 2) {
    const plate = new THREE.Mesh(endplateGeom, trimMat);
    plate.position.set(side * 0.91, 0.27, -2.02);
    plate.rotation.y = side * -0.14;
    plate.castShadow = true;
    chassisGroup.add(plate);
  }

  // Front recessed lower intake grille
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.16, 0.08), underbodyMat);
  frontGrille.position.set(0, 0.36, -2.145);
  chassisGroup.add(frontGrille);

  // Subtle metallic front grille splitter bar
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.025, 0.05), trimMat);
  grilleBar.position.set(0, 0.36, -2.17);
  chassisGroup.add(grilleBar);

  // Side skirts along rocker panels between front & rear wheel arches
  const sideSkirtGeom = new THREE.BoxGeometry(0.11, 0.075, 1.76);
  for (let side = -1; side <= 1; side += 2) {
    const skirt = new THREE.Mesh(sideSkirtGeom, trimMat);
    skirt.position.set(side * 0.955, 0.23, 0.01);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    chassisGroup.add(skirt);

    // Side supercar air intake scoop ahead of rear wheel arch
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.44), trimMat);
    scoop.position.set(side * 0.942, 0.56, 0.60);
    scoop.rotation.y = side * 0.06;
    chassisGroup.add(scoop);
  }

  // Carbon fender flares cleanly framing all 4 wheel arches (outside wheel clearance radius)
  const frontArchPts = [
    [-1.76, 0.24],
    [-1.75, 0.46],
    [-1.63, 0.64],
    [-1.48, 0.74],
    [-1.32, 0.765],
    [-1.16, 0.74],
    [-1.01, 0.64],
    [-0.89, 0.46],
    [-0.88, 0.24],
  ];
  const rearArchPts = [
    [0.90, 0.24],
    [0.91, 0.46],
    [1.03, 0.64],
    [1.18, 0.745],
    [1.34, 0.77],
    [1.50, 0.745],
    [1.65, 0.64],
    [1.77, 0.46],
    [1.78, 0.25],
  ];

  const frontFlareGeom = _carCreateFenderFlareGeometry(
    frontArchPts,
    CAR_CONFIG.FRONT_AXLE_Z,
    CAR_CONFIG.WHEEL_RADIUS,
    0.055,
    0.085
  );
  const rearFlareGeom = _carCreateFenderFlareGeometry(
    rearArchPts,
    CAR_CONFIG.REAR_AXLE_Z,
    CAR_CONFIG.WHEEL_RADIUS,
    0.06,
    0.095
  );

  for (let side = -1; side <= 1; side += 2) {
    const fFlare = new THREE.Mesh(frontFlareGeom, trimMat);
    fFlare.position.x = side * 0.955;
    fFlare.castShadow = true;
    fFlare.receiveShadow = true;
    chassisGroup.add(fFlare);

    const rFlare = new THREE.Mesh(rearFlareGeom, trimMat);
    rFlare.position.x = side * 0.962;
    rFlare.castShadow = true;
    rFlare.receiveShadow = true;
    chassisGroup.add(rFlare);
  }

  // Rear diffuser valance + 4 vertical aero fins
  const rearDiffuser = new THREE.Mesh(
    _carCreateFrustumGeometry(
      { y: 0.22, zFront: 1.88, zRear: 2.18, hwF: 0.84, hwR: 0.80 },
      { y: 0.40, zFront: 1.92, zRear: 2.16, hwF: 0.86, hwR: 0.84 }
    ),
    trimMat
  );
  rearDiffuser.castShadow = true;
  rearDiffuser.receiveShadow = true;
  chassisGroup.add(rearDiffuser);

  const finGeom = new THREE.BoxGeometry(0.032, 0.14, 0.24);
  const finXs = [-0.58, -0.20, 0.20, 0.58];
  for (let i = 0; i < finXs.length; i++) {
    const fin = new THREE.Mesh(finGeom, trimMat);
    fin.position.set(finXs[i], 0.28, 2.09);
    fin.rotation.x = 0.2;
    chassisGroup.add(fin);
  }

  // =========================================================================
  // 2. Sleek Fastback Cabin, Glossy Tinted Windshield, Windows & Mirrors
  // =========================================================================
  // Inner cabin greenhouse core (dark interior backing behind glass & pillars)
  const cabinCore = new THREE.Mesh(
    _carCreateFrustumGeometry(
      { y: 0.82, zFront: -0.74, zRear: 1.44, hwF: 0.74, hwR: 0.75 },
      { y: 1.225, zFront: -0.08, zRear: 0.74, hwF: 0.58, hwR: 0.59 }
    ),
    underbodyMat
  );
  cabinCore.name = 'cabinCore';
  cabinCore.castShadow = true;
  cabinCore.receiveShadow = true;
  chassisGroup.add(cabinCore);

  // Crimson roof cap (top height ≈ 1.245m, matching CAR_CONFIG.HEIGHT = 1.24)
  const roofCap = new THREE.Mesh(
    _carCreateFrustumGeometry(
      { y: 1.21, zFront: -0.11, zRear: 0.77, hwF: 0.615, hwR: 0.625 },
      { y: 1.245, zFront: -0.05, zRear: 0.72, hwF: 0.56, hwR: 0.57 }
    ),
    bodyMat
  );
  roofCap.name = 'roofCap';
  roofCap.castShadow = true;
  roofCap.receiveShadow = true;
  chassisGroup.add(roofCap);

  // Distinct named glossy tinted FRONT WINDSHIELD (angled forward toward -Z)
  // Ordered CCW when viewed from outside front (-Z, +Y): bottom-left, top-left, top-right, bottom-right
  const windshieldGeom = _carCreateQuadSlabGeometry(
    [-0.67, 0.85, -0.705],
    [-0.535, 1.21, -0.112],
    [0.535, 1.21, -0.112],
    [0.67, 0.85, -0.705],
    0.018
  );
  const windshieldMesh = new THREE.Mesh(windshieldGeom, glassMat);
  windshieldMesh.name = 'windshield';
  windshieldMesh.castShadow = true;
  windshieldMesh.receiveShadow = true;
  chassisGroup.add(windshieldMesh);

  // Glossy tinted sloped REAR FASTBACK WINDOW (angled rearward toward +Z)
  // Ordered CCW when viewed from outside rear (+Z, +Y): bottom-right, top-right, top-left, bottom-left
  const rearWindowGeom = _carCreateQuadSlabGeometry(
    [0.63, 0.905, 1.305],
    [0.525, 1.21, 0.778],
    [-0.525, 1.21, 0.778],
    [-0.63, 0.905, 1.305],
    0.018
  );
  const rearWindowMesh = new THREE.Mesh(rearWindowGeom, glassMat);
  rearWindowMesh.name = 'rearWindow';
  rearWindowMesh.castShadow = true;
  rearWindowMesh.receiveShadow = true;
  chassisGroup.add(rearWindowMesh);

  // Left & Right glossy tinted SIDE WINDOWS
  // Right window viewed from +X: front-bottom, front-top, rear-top, rear-bottom
  const rightSideWinGeom = _carCreateQuadSlabGeometry(
    [0.725, 0.865, -0.54],
    [0.592, 1.195, -0.04],
    [0.60, 1.195, 0.68],
    [0.735, 0.88, 1.06],
    0.016
  );
  const rightSideWin = new THREE.Mesh(rightSideWinGeom, glassMat);
  rightSideWin.receiveShadow = true;
  chassisGroup.add(rightSideWin);

  // Left window viewed from -X: rear-bottom, rear-top, front-top, front-bottom
  const leftSideWinGeom = _carCreateQuadSlabGeometry(
    [-0.735, 0.88, 1.06],
    [-0.60, 1.195, 0.68],
    [-0.592, 1.195, -0.04],
    [-0.725, 0.865, -0.54],
    0.016
  );
  const leftSideWin = new THREE.Mesh(leftSideWinGeom, glassMat);
  leftSideWin.receiveShadow = true;
  chassisGroup.add(leftSideWin);

  // Crimson A-pillars, C-pillars/buttresses, dark B-pillars, and twin wing mirrors
  for (let side = -1; side <= 1; side += 2) {
    // Sleek A-pillar framing windshield (tucked cleanly under roof cap)
    chassisGroup.add(
      _carCreateBeamMesh(
        [side * 0.725, 0.825, -0.71],
        [side * 0.575, 1.21, -0.095],
        0.072,
        0.06,
        bodyMat
      )
    );

    // Muscular fastback C-pillar buttress (tucked cleanly under roof cap)
    chassisGroup.add(
      _carCreateBeamMesh(
        [side * 0.735, 0.865, 1.40],
        [side * 0.585, 1.202, 0.745],
        0.09,
        0.09,
        bodyMat
      )
    );

    // Slim dark B-pillar divider on side glass
    chassisGroup.add(
      _carCreateBeamMesh(
        [side * 0.73, 0.865, 0.44],
        [side * 0.60, 1.195, 0.36],
        0.036,
        0.048,
        trimMat
      )
    );

    // Twin wing mirrors (carbon stem + crimson mirror shell)
    const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.055), trimMat);
    mirrorStem.position.set(side * 0.90, 0.865, -0.56);
    mirrorStem.rotation.z = side * 0.22;
    chassisGroup.add(mirrorStem);

    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.095, 0.11), bodyMat);
    mirrorCap.position.set(side * 1.02, 0.905, -0.54);
    mirrorCap.rotation.y = side * -0.18;
    mirrorCap.castShadow = true;
    mirrorCap.receiveShadow = true;
    chassisGroup.add(mirrorCap);
  }

  // =========================================================================
  // 3. Crisp Pearl-White Twin Center Racing Stripes (Nose, Hood, Roof, Deck)
  // =========================================================================
  const stripeCentersX = [-0.145, 0.145];
  const stripeHalfW = 0.068;

  // Piecewise profile segments matching exact nose, hood, roof, and rear deck surfaces
  const stripeSegments = [
    // Front nose brow
    { z0: -2.135, y0: 0.545, z1: -1.82, y1: 0.684 },
    // Front sloped hood
    { z0: -1.82, y0: 0.684, z1: -1.32, y1: 0.824 },
    // Upper hood to windshield cowl
    { z0: -1.32, y0: 0.824, z1: -0.74, y1: 0.854 },
    // Cabin roof
    { z0: -0.055, y0: 1.246, z1: 0.725, y1: 1.246 },
    // Rear deck behind fastback glass
    { z0: 1.38, y0: 0.901, z1: 1.86, y1: 0.884 },
    // Rear tail lip
    { z0: 1.86, y0: 0.884, z1: 2.095, y1: 0.844 },
  ];

  for (let s = 0; s < stripeCentersX.length; s++) {
    const cx = stripeCentersX[s];
    const xL = cx - stripeHalfW;
    const xR = cx + stripeHalfW;

    for (let k = 0; k < stripeSegments.length; k++) {
      const seg = stripeSegments[k];
      // CCW when viewed from +Y: front-left, rear-left, rear-right, front-right
      const slabGeom = _carCreateQuadSlabGeometry(
        [xL, seg.y0, seg.z0],
        [xL, seg.y1, seg.z1],
        [xR, seg.y1, seg.z1],
        [xR, seg.y0, seg.z0],
        0.011
      );
      const stripeMesh = new THREE.Mesh(slabGeom, stripeMat);
      stripeMesh.receiveShadow = true;
      chassisGroup.add(stripeMesh);
    }
  }

  // =========================================================================
  // 4. Sporty Rear Wing / Spoiler, Twin Chrome Exhausts & Glowing License Plate
  // =========================================================================
  const wingStrutGeom = new THREE.BoxGeometry(0.065, 0.29, 0.16);
  for (let side = -1; side <= 1; side += 2) {
    const strut = new THREE.Mesh(wingStrutGeom, trimMat);
    strut.position.set(side * 0.56, 0.985, 1.94);
    strut.rotation.x = 0.22;
    strut.castShadow = true;
    strut.receiveShadow = true;
    chassisGroup.add(strut);
  }

  // Main rear wing airfoil blade
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.055, 0.28), bodyMat);
  wingBlade.position.set(0, 1.12, 2.01);
  wingBlade.rotation.x = 0.09;
  wingBlade.castShadow = true;
  wingBlade.receiveShadow = true;
  chassisGroup.add(wingBlade);

  // Wingtip dark carbon endplates
  const wingEndGeom = new THREE.BoxGeometry(0.045, 0.17, 0.34);
  for (let side = -1; side <= 1; side += 2) {
    const wingEnd = new THREE.Mesh(wingEndGeom, trimMat);
    wingEnd.position.set(side * 0.94, 1.115, 2.02);
    wingEnd.rotation.x = 0.08;
    wingEnd.castShadow = true;
    wingEnd.receiveShadow = true;
    chassisGroup.add(wingEnd);
  }

  // Twin metallic chrome exhaust tips + recessed dark inner bores
  const exhaustOuterGeom = new THREE.CylinderGeometry(0.068, 0.072, 0.22, 10);
  exhaustOuterGeom.rotateX(Math.PI / 2);
  const exhaustInnerGeom = new THREE.CylinderGeometry(0.052, 0.052, 0.06, 10);
  exhaustInnerGeom.rotateX(Math.PI / 2);

  for (let side = -1; side <= 1; side += 2) {
    const pipe = new THREE.Mesh(exhaustOuterGeom, chromeMat);
    pipe.position.set(side * 0.40, 0.295, 2.13);
    pipe.castShadow = true;
    chassisGroup.add(pipe);

    const bore = new THREE.Mesh(exhaustInnerGeom, underbodyMat);
    bore.position.set(side * 0.40, 0.295, 2.22);
    chassisGroup.add(bore);
  }

  // Glowing rear license plate strip
  const plateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.145, 0.03), trimMat);
  plateFrame.position.set(0, 0.47, 2.152);
  chassisGroup.add(plateFrame);

  const plateStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.105, 0.024), plateMat);
  plateStrip.position.set(0, 0.47, 2.164);
  chassisGroup.add(plateStrip);

  // =========================================================================
  // 5. Left & Right Headlights (Emissive Lenses + 2 SpotLights + Night Cones)
  // =========================================================================
  const headlightBezelGeom = new THREE.BoxGeometry(0.36, 0.115, 0.12);
  const headlightLensGeom = new THREE.BoxGeometry(0.31, 0.075, 0.06);

  for (let side = -1; side <= 1; side += 2) {
    const bezel = new THREE.Mesh(headlightBezelGeom, trimMat);
    bezel.position.set(side * 0.65, 0.555, -2.11);
    bezel.rotation.y = side * -0.22;
    bezel.rotation.x = 0.28;
    chassisGroup.add(bezel);

    const lens = new THREE.Mesh(headlightLensGeom, headlightMat);
    lens.position.set(side * 0.66, 0.56, -2.14);
    lens.rotation.y = side * -0.22;
    lens.rotation.x = 0.28;
    chassisGroup.add(lens);
  }

  // Two real THREE.SpotLight instances + targets attached to chassisGroup so beams sweep dynamically
  const spotLeft = new THREE.SpotLight(0xeef8ff, 0, 84, Math.PI / 5.0, 0.54, 1.3);
  spotLeft.name = 'headlightLeft';
  spotLeft.position.set(-0.66, 0.62, -2.12);
  spotLeft.castShadow = false;
  const targetLeft = new THREE.Object3D();
  targetLeft.name = 'headlightLeftTarget';
  targetLeft.position.set(-1.35, -0.35, -24);
  spotLeft.target = targetLeft;
  chassisGroup.add(spotLeft);
  chassisGroup.add(targetLeft);

  const spotRight = new THREE.SpotLight(0xeef8ff, 0, 84, Math.PI / 5.0, 0.54, 1.3);
  spotRight.name = 'headlightRight';
  spotRight.position.set(0.66, 0.62, -2.12);
  spotRight.castShadow = false;
  const targetRight = new THREE.Object3D();
  targetRight.name = 'headlightRightTarget';
  targetRight.position.set(1.35, -0.35, -24);
  spotRight.target = targetRight;
  chassisGroup.add(spotRight);
  chassisGroup.add(targetRight);

  // Two subtle translucent additive volumetric headlight beam cones extending forward along -Z
  const coneLength = 14.5;
  const coneGeom = new THREE.CylinderGeometry(0.13, 2.35, coneLength, 16, 1, true);
  // Rotate +PI/2 around X so small apex (+Y) maps to +Z and wide mouth (-Y) maps to -Z,
  // then shift by -coneLength/2 so apex sits at (0, 0, 0) and beam projects along -Z.
  coneGeom.rotateX(Math.PI / 2);
  coneGeom.translate(0, 0, -coneLength * 0.5);

  const beamTex = _carCreateBeamTexture();
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xe6f6ff,
    map: beamTex || null,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const coneL = new THREE.Mesh(coneGeom, coneMat);
  coneL.name = 'headlightConeLeft';
  coneL.position.set(-0.66, 0.56, -2.14);
  coneL.rotation.x = -0.044;
  coneL.rotation.y = 0.032;
  coneL.visible = false;
  coneL.renderOrder = 2;
  chassisGroup.add(coneL);

  const coneR = new THREE.Mesh(coneGeom, coneMat);
  coneR.name = 'headlightConeRight';
  coneR.position.set(0.66, 0.56, -2.14);
  coneR.rotation.x = -0.044;
  coneR.rotation.y = -0.032;
  coneR.visible = false;
  coneR.renderOrder = 2;
  chassisGroup.add(coneR);

  // =========================================================================
  // 6. Rear Red Taillights / Brake Lights, Reverse Lamps & Brake Glow PointLight
  // =========================================================================
  // Full-width dark rear taillight fascia bar
  const tailFascia = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.19, 0.055), trimMat);
  tailFascia.position.set(0, 0.625, 2.14);
  chassisGroup.add(tailFascia);

  // Wide sleek left & right red LED brake/taillight bars
  const tailBarGeom = new THREE.BoxGeometry(0.48, 0.09, 0.045);
  const tailLeft = new THREE.Mesh(tailBarGeom, brakeLightMat);
  tailLeft.position.set(-0.64, 0.64, 2.16);
  chassisGroup.add(tailLeft);

  const tailRight = new THREE.Mesh(tailBarGeom, brakeLightMat);
  tailRight.position.set(0.64, 0.64, 2.16);
  chassisGroup.add(tailRight);

  // Center third brake light housing & LED strip
  const thirdHousing = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.065, 0.09), trimMat);
  thirdHousing.position.set(0, 0.875, 2.04);
  chassisGroup.add(thirdHousing);

  const thirdBrakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.036, 0.04), brakeLightMat);
  thirdBrakeBar.position.set(0, 0.88, 2.06);
  chassisGroup.add(thirdBrakeBar);

  // Small white reverse lamps
  const reverseLampGeom = new THREE.BoxGeometry(0.18, 0.055, 0.045);
  const reverseLeft = new THREE.Mesh(reverseLampGeom, reverseLightMat);
  reverseLeft.position.set(-0.34, 0.58, 2.16);
  chassisGroup.add(reverseLeft);

  const reverseRight = new THREE.Mesh(reverseLampGeom, reverseLightMat);
  reverseRight.position.set(0.34, 0.58, 2.16);
  chassisGroup.add(reverseRight);

  // Rear red PointLight glow
  const brakeGlowLight = new THREE.PointLight(0xff2030, 0.25, 9, 2);
  brakeGlowLight.name = 'brakeGlowLight';
  brakeGlowLight.position.set(0, 0.62, 2.55);
  chassisGroup.add(brakeGlowLight);

  // =========================================================================
  // 7. 4 Detailed Articulated Wheels (FL, FR under steering pivots; RL, RR direct)
  // =========================================================================
  const wheelR = CAR_CONFIG.WHEEL_RADIUS;
  const frontW = CAR_CONFIG.WHEEL_WIDTH;
  const rearW = CAR_CONFIG.WHEEL_WIDTH * 1.15;
  const trackHW = CAR_CONFIG.TRACK_HALF_WIDTH;

  const pivotFL = new THREE.Group();
  pivotFL.name = 'wheelPivotFL';
  pivotFL.position.set(-trackHW, wheelR, CAR_CONFIG.FRONT_AXLE_Z);
  rootGroup.add(pivotFL);

  const fl = _carCreateWheel(wheelR, frontW, -1, wheelMats);
  fl.name = 'wheelFL';
  pivotFL.add(fl);

  const pivotFR = new THREE.Group();
  pivotFR.name = 'wheelPivotFR';
  pivotFR.position.set(trackHW, wheelR, CAR_CONFIG.FRONT_AXLE_Z);
  rootGroup.add(pivotFR);

  const fr = _carCreateWheel(wheelR, frontW, 1, wheelMats);
  fr.name = 'wheelFR';
  pivotFR.add(fr);

  const rl = _carCreateWheel(wheelR, rearW, -1, wheelMats);
  rl.name = 'wheelRL';
  rl.position.set(-trackHW, wheelR, CAR_CONFIG.REAR_AXLE_Z);
  rootGroup.add(rl);

  const rr = _carCreateWheel(wheelR, rearW, 1, wheelMats);
  rr.name = 'wheelRR';
  rr.position.set(trackHW, wheelR, CAR_CONFIG.REAR_AXLE_Z);
  rootGroup.add(rr);

  scene.add(rootGroup);

  // =========================================================================
  // Dynamic Visual State & Methods
  // =========================================================================
  let nightFactor = 0;
  let lastBraking = false;
  let lastReversing = false;

  const tmpRearLeft = new THREE.Vector3();
  const tmpRearRight = new THREE.Vector3();

  function applyRearLights(isBraking, isReversing) {
    if (isBraking || isReversing) {
      brakeLightMat.emissiveIntensity = 4.5;
      brakeGlowLight.intensity = 3.6 + nightFactor * 2.4;
    } else {
      brakeLightMat.emissiveIntensity = 0.65 + nightFactor * 0.95;
      brakeGlowLight.intensity = 0.25 + nightFactor * 0.8;
    }
    reverseLightMat.emissiveIntensity = isReversing ? 3.2 : 0.05;
  }

  function setNightFactor(t) {
    nightFactor = _carClamp(Number.isFinite(t) ? t : 0, 0, 1);

    const spotIntensity = nightFactor * 74;
    spotLeft.intensity = spotIntensity;
    spotRight.intensity = spotIntensity;

    headlightMat.emissiveIntensity = 0.45 + nightFactor * (3.8 - 0.45);
    plateMat.emissiveIntensity = 0.45 + nightFactor * 1.15;

    const coneOpacity = nightFactor * 0.21;
    coneMat.opacity = coneOpacity;
    const showCones = nightFactor > 0.002;
    coneL.visible = showCones;
    coneR.visible = showCones;

    applyRearLights(lastBraking, lastReversing);
  }

  function updateVisuals(carState, dt) {
    if (!carState) return;

    // 1. World transform on rootGroup
    const x = Number.isFinite(carState.x) ? carState.x : rootGroup.position.x;
    const y = Number.isFinite(carState.y) ? carState.y : 0;
    const z = Number.isFinite(carState.z) ? carState.z : rootGroup.position.z;
    rootGroup.position.set(x, y, z);

    if (Number.isFinite(carState.heading)) {
      rootGroup.rotation.y = carState.heading;
    }

    // 2. Chassis suspension pitch, roll & vertical bounce
    if (Number.isFinite(carState.pitch)) {
      chassisGroup.rotation.x = carState.pitch;
    }
    if (Number.isFinite(carState.roll)) {
      chassisGroup.rotation.z = carState.roll;
    }
    if (Number.isFinite(carState.bounce)) {
      chassisGroup.position.y = carState.bounce;
    }

    // 3. Front wheel steering (+steerAngle turns front of wheel toward -X, LEFT)
    if (Number.isFinite(carState.steerAngle)) {
      pivotFL.rotation.y = carState.steerAngle;
      pivotFR.rotation.y = carState.steerAngle;
    }

    // 4. All 4 wheels rolling around local X axis
    if (Number.isFinite(carState.wheelSpin)) {
      const spin = carState.wheelSpin;
      fl.rotation.x = spin;
      fr.rotation.x = spin;
      rl.rotation.x = spin;
      rr.rotation.x = spin;
    }

    // 5. Taillights, brake flare & reverse lamps
    lastBraking = Boolean(carState.isBraking);
    lastReversing = Boolean(carState.isReversing);
    applyRearLights(lastBraking, lastReversing);
  }

  function getRearWheelWorldPositions() {
    rootGroup.updateWorldMatrix(true, false);
    tmpRearLeft.set(-trackHW, 0.03, CAR_CONFIG.REAR_AXLE_Z).applyMatrix4(rootGroup.matrixWorld);
    tmpRearRight.set(trackHW, 0.03, CAR_CONFIG.REAR_AXLE_Z).applyMatrix4(rootGroup.matrixWorld);
    return [
      { x: tmpRearLeft.x, y: tmpRearLeft.y, z: tmpRearLeft.z },
      { x: tmpRearRight.x, y: tmpRearRight.y, z: tmpRearRight.z },
    ];
  }

  function getDiagnostics() {
    let spotLightCount = 0;
    rootGroup.traverse((obj) => {
      if (obj.isSpotLight) spotLightCount++;
    });
    return {
      wheelCount: [fl, fr, rl, rr].filter(Boolean).length,
      hasWindshield: Boolean(chassisGroup.getObjectByName('windshield')),
      spotLightCount,
      steerAngle: pivotFL.rotation.y,
      wheelSpin: fl.rotation.x,
      pitch: chassisGroup.rotation.x,
      roll: chassisGroup.rotation.z,
      brakeLightIntensity: brakeLightMat.emissiveIntensity,
      headlightIntensity: spotLeft.intensity,
      reverseLightIntensity: reverseLightMat.emissiveIntensity,
    };
  }

  // Initialize day-mode lighting state cleanly
  setNightFactor(0);

  return {
    rootGroup,
    chassisGroup,
    wheels: { fl, fr, rl, rr, pivotFL, pivotFR },
    headlights: { left: spotLeft, right: spotRight, cones: [coneL, coneR] },
    taillights: {
      material: brakeLightMat,
      reverseMaterial: reverseLightMat,
      glowLight: brakeGlowLight,
    },
    updateVisuals,
    setNightFactor,
    getRearWheelWorldPositions,
    getDiagnostics,
  };
}
