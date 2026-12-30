import * as THREE from "../../vendor/three.module.min.js";
import {
  roundedPlateGeometry,
  roundedSlabGeometry,
  roundedRingGeometry,
  createDieTextures,
  createInterposerTextures,
  createSubstrateTextures,
  createHbmTextures,
  createParticleTexture,
  canvasToTexture,
} from "../visuals.js";
import {
  clamp,
  hash1,
  lerp,
  smoothstep,
  smootherstep,
  easeOutCubic,
  TAU,
} from "../util.js";

const DIE_TOP_LOCAL = 0.403;
const DIE_RISE = 0.82;
const HBM_RISE = 0.47;
const INTERPOSER_RISE = 0.34;
const RING_RISE = 1.34;

const DIE_OVERLAY_VERT = /* glsl */ `
varying vec2 vUv;
varying vec2 vPkgXZ;
uniform float uDieCenterX;
uniform float uDieCenterZ;
void main() {
  vUv = uv;
  vPkgXZ = vec2(position.x + uDieCenterX, position.z + uDieCenterZ);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DIE_OVERLAY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec2 vPkgXZ;
uniform float uTime;
uniform float uGlow;
uniform float uProbeStrength;
uniform vec2 uProbe;
uniform float uFinale;
uniform float uCustom;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 p = vUv;
  float inside = step(0.055, p.x) * step(p.x, 0.945) * step(0.045, p.y) * step(p.y, 0.955);

  // procedural compute tile array
  vec2 g = p * vec2(11.0, 15.0);
  vec2 id = floor(g);
  vec2 f = fract(g);
  float h = hash21(id + vec2(floor(uDieCenterX * 3.0 + 0.5) * 7.13, 2.71));
  float tileShape = smoothstep(0.10, 0.21, f.x) * smoothstep(0.10, 0.21, 1.0 - f.x)
    * smoothstep(0.12, 0.24, f.y) * smoothstep(0.12, 0.24, 1.0 - f.y);

  // dark central cache spine with mux rungs
  float spine = smoothstep(0.062, 0.022, abs(p.x - 0.5));
  float rungs = smoothstep(0.28, 0.5, abs(fract(p.y * 42.0) - 0.5)) * spine;
  float clusterGap = smoothstep(0.47, 0.5, abs(fract(p.y * 4.0) - 0.5));

  // synchronized wave travelling out from the seam, identical on both dies
  float fromSeam = abs(vPkgXZ.x);
  float wave = 0.5 + 0.5 * sin(uTime * 1.15 + fromSeam * 2.7 - p.y * 4.2 + h * 2.4);
  float lit = smoothstep(0.34, 0.92, wave * 0.62 + h * 0.55);
  float tileMask = inside * tileShape * (1.0 - spine * 0.78) * (1.0 - clusterGap * 0.4);

  vec3 jade = vec3(0.24, 0.96, 0.76);
  vec3 gold = vec3(1.0, 0.71, 0.36);
  vec3 warm = vec3(1.0, 0.88, 0.66);
  vec3 tileCol = mix(jade, gold, step(0.63, h));

  float seamHalo = exp(-fromSeam * 4.6) * (0.62 + 0.38 * sin(uTime * 2.7 - fromSeam * 1.8 + vPkgXZ.y * 2.4));
  float spineLight = spine * (0.12 + 0.22 * (0.5 + 0.5 * sin(p.y * 24.0 - uTime * 3.0)));

  vec3 col = tileCol * tileMask * (0.065 + lit * 0.44);
  col += gold * rungs * 0.26;
  col += gold * seamHalo * 0.2;
  col += vec3(0.32, 0.85, 0.72) * spineLight * 0.35;
  col += mix(jade, warm, 0.45) * clusterGap * inside * 0.035;

  // cursor scanning beam
  float pd = distance(vPkgXZ, uProbe);
  float probe = exp(-pd * pd * 1.55) * uProbeStrength;
  float ring = smoothstep(0.055, 0.0, abs(pd - 0.52)) * uProbeStrength;
  col += mix(jade, warm, 0.55) * probe * (0.16 + tileMask * (0.34 + lit * 0.62) + seamHalo * 0.25);
  col += gold * ring * 0.46;

  // finale: seam thread woven by the visitor
  if (uFinale > 0.01) {
    float trace = exp(-fromSeam * 8.0) * (0.45 + 0.4 * sin(uTime * 1.4 + vPkgXZ.y * 5.0));
    col *= mix(1.0, 0.78, uFinale);
    col += warm * trace * uFinale * 0.5;
  }
  if (uCustom > 0.01) {
    float weave = 0.5 + 0.5 * sin(vPkgXZ.y * 24.0 + fromSeam * 16.0 + uTime * 0.8);
    col += gold * exp(-fromSeam * 2.2) * weave * uCustom * 0.18;
  }

  gl_FragColor = vec4(max(col, 0.0) * uGlow, 1.0);
}
`;

const SEAM_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SEAM_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uGlow;
uniform float uCustom;
uniform float uFinale;

void main() {
  float x = vUv.x - 0.5;
  float line = exp(-pow(x * 36.0, 2.0));
  float halo = exp(-pow(x * 5.6, 2.0));
  float along = vUv.y;

  float pulse = pow(0.5 + 0.5 * sin(along * 46.0 - uTime * 5.3 + sin(along * 9.0 + uTime * 0.65) * 1.7), 8.0);
  float second = pow(0.5 + 0.5 * sin(along * 23.0 + uTime * 3.1 - 1.2), 6.0);
  float slow = 0.5 + 0.5 * sin(along * 7.0 + uTime * 0.55);

  vec3 gold = vec3(1.0, 0.76, 0.42);
  vec3 jade = vec3(0.34, 0.94, 0.78);
  vec3 warm = vec3(1.0, 0.92, 0.75);

  vec3 col = warm * line * (1.2 + pulse * 2.3 + slow * 0.35);
  col += gold * halo * (0.12 + pulse * 0.42 + second * 0.22);
  col += jade * halo * (0.055 + 0.045 * sin(along * 18.0 - uTime * 2.1));
  if (uCustom > 0.01) {
    float weave = 0.5 + 0.5 * sin(along * 64.0 + x * 10.0 + uTime * 1.2);
    col += gold * halo * weave * uCustom * 0.42;
  }
  col *= mix(1.0, 1.1, uFinale) * uGlow;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

const FLOOR_GRID_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FLOOR_GRID_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorld;
uniform float uTime;
uniform float uGlow;
uniform vec3 uGold;
uniform vec3 uJade;
uniform vec2 uFocus;

void main() {
  vec2 w = vWorld.xz;
  vec2 c = w - uFocus;
  float d = length(c);
  float ang = atan(c.y, c.x);

  float gx = smoothstep(0.468, 0.5, abs(fract(w.x * 0.35 + 0.03) - 0.5));
  float gy = smoothstep(0.468, 0.5, abs(fract(w.y * 0.35 + 0.03) - 0.5));
  float coarse = max(gx, gy);

  float fx = smoothstep(0.482, 0.5, abs(fract(w.x * 1.4) - 0.5));
  float fy = smoothstep(0.482, 0.5, abs(fract(w.y * 1.4) - 0.5));
  float fine = max(fx, fy);

  float rings = pow(abs(sin(d * 0.78 - 0.4)), 46.0);
  float rings2 = pow(abs(sin(d * 0.2 + 0.2)), 64.0);
  float spoke = pow(abs(sin(ang * 18.0)), 70.0) * smoothstep(2.4, 4.5, d) * smoothstep(17.0, 6.0, d);

  float fade = smoothstep(25.0, 3.0, d) * smoothstep(0.8, 2.4, d);
  float pool = exp(-d * d * 0.045);

  vec3 col = uJade * coarse * 0.075;
  col += uGold * fine * 0.03;
  col += uJade * rings * 0.16;
  col += uGold * rings2 * 0.11;
  col += uGold * spoke * 0.15;
  col *= fade * uGlow;
  col += mix(uGold, uJade, 0.35) * pool * 0.115;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

export class PackageScene {
  constructor({ env, anisotropy = 8 }) {
    this.env = env;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050908);
    if (env) this.scene.environment = env;
    this.scene.environmentIntensity = 0.86;
    this.scene.fog = new THREE.FogExp2(0x050908, 0.018);

    this.camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 120);
    this.params = {
      bloom: 0.86,
      threshold: 0.66,
      knee: 0.3,
      bloomRadius: 1.25,
      exposure: 1.03,
      grain: 0.036,
      vignette: 1.0,
    };
    this.raycaster = new THREE.Raycaster();
    this._v0 = new THREE.Vector2();
    this._ray = new THREE.Ray();
    this._inv = new THREE.Matrix4();
    this._plane = new THREE.Plane();
    this._hit = new THREE.Vector3();
    this._probeLocal = new THREE.Vector3(1.3, DIE_TOP_LOCAL, 0.3);
    this._probeWorld = new THREE.Vector3();
    this.probeStrength = 0.35;
    this._targetVec = new THREE.Vector3();

    this._buildLights();
    this._buildPackage(anisotropy);
    this._buildFloor();
    this._buildDust();
  }

  _buildLights() {
    this.ambient = new THREE.AmbientLight(0x213a33, 1.15);
    this.scene.add(this.ambient);

    this.keyLight = new THREE.DirectionalLight(0xffe3bf, 4.6);
    this.keyLight.position.set(-6.5, 10, 7);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 26;
    this.keyLight.shadow.camera.left = -6.5;
    this.keyLight.shadow.camera.right = 6.5;
    this.keyLight.shadow.camera.top = 6.5;
    this.keyLight.shadow.camera.bottom = -6.5;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x4fe9c8, 5.2);
    this.rimLight.position.set(8, 5, -7);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(0x9bb9ad, 0.85);
    this.fillLight.position.set(0, -4, 7);
    this.scene.add(this.fillLight);

    this.seamLight = new THREE.PointLight(0xffcf8a, 11, 6.5, 2);
    this.seamLight.position.set(0, 0.72, 0);
    this.scene.add(this.seamLight);

    this.probeLight = new THREE.PointLight(0x8ffbe0, 6, 4.5, 2);
    this.probeLight.position.set(1.4, 1.1, 0.3);
    this.scene.add(this.probeLight);
  }

  _buildPackage(anisotropy) {
    const dieTexLeft = createDieTextures(anisotropy, 11);
    const dieTexRight = createDieTextures(anisotropy, 29);
    const interTex = createInterposerTextures(anisotropy);
    const subTex = createSubstrateTextures(anisotropy);
    const hbmTex = createHbmTextures(anisotropy, 5);
    const particleTex = createParticleTexture(64);
    this.particleTex = particleTex;

    this.root = new THREE.Group();
    this.root.position.y = 0.0;
    this.scene.add(this.root);

    // ---------- substrate ----------
    const baseGroup = new THREE.Group();
    this.root.add(baseGroup);

    const subSlabMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a2017,
      roughness: 0.42,
      metalness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.4,
    });
    const subSlab = new THREE.Mesh(roundedSlabGeometry(7.6, 6.4, 0.16, 0.3, 0.025), subSlabMat);
    subSlab.castShadow = true;
    subSlab.receiveShadow = true;
    baseGroup.add(subSlab);

    const subTopMat = new THREE.MeshPhysicalMaterial({
      map: subTex.map,
      emissiveMap: subTex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.3,
      roughness: 0.34,
      metalness: 0.52,
      clearcoat: 0.4,
      clearcoatRoughness: 0.36,
    });
    const subTop = new THREE.Mesh(roundedPlateGeometry(7.58, 6.38, 0.3), subTopMat);
    subTop.position.y = 0.1065;
    subTop.receiveShadow = true;
    baseGroup.add(subTop);

    // perimeter gold pads
    const padMat = new THREE.MeshStandardMaterial({
      color: 0xd7ad68,
      metalness: 0.95,
      roughness: 0.24,
      envMapIntensity: 1.3,
    });
    const padGeo = new THREE.BoxGeometry(1, 1, 1);
    const padCount = 132;
    const pads = new THREE.InstancedMesh(padGeo, padMat, padCount);
    const dummy = new THREE.Object3D();
    let pi = 0;
    for (let i = 0; i < 38 && pi < padCount; i++) {
      const x = -3.35 + i * 0.18;
      for (const z of [-2.94, 2.94]) {
        dummy.position.set(x, 0.114, z);
        dummy.scale.set(0.1, 0.014, 0.16);
        dummy.updateMatrix();
        pads.setMatrixAt(pi++, dummy.matrix);
      }
    }
    for (let i = 0; i < 28 && pi < padCount; i++) {
      const z = -2.48 + i * 0.18;
      for (const x of [-3.56, 3.56]) {
        dummy.position.set(x, 0.114, z);
        dummy.scale.set(0.16, 0.014, 0.1);
        dummy.updateMatrix();
        pads.setMatrixAt(pi++, dummy.matrix);
      }
    }
    while (pi < padCount) {
      dummy.position.set(0, -10, 0);
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      pads.setMatrixAt(pi++, dummy.matrix);
    }
    pads.instanceMatrix.needsUpdate = true;
    baseGroup.add(pads);

    // SMD passives around the interposer
    const smdMat = new THREE.MeshStandardMaterial({ color: 0x111915, roughness: 0.38, metalness: 0.55 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xb28a56, roughness: 0.3, metalness: 0.9 });
    const smdGeo = new THREE.BoxGeometry(1, 1, 1);
    const smdCount = 84;
    const smds = new THREE.InstancedMesh(smdGeo, smdMat, smdCount);
    const caps = new THREE.InstancedMesh(smdGeo, capMat, smdCount);
    const smdRand = (n) => hash1(n * 7.13 + 1.7);
    for (let i = 0; i < smdCount; i++) {
      const side = i % 4;
      let x;
      let z;
      let rot = 0;
      if (side === 0) {
        x = -3.05 + smdRand(i) * 6.1;
        z = -2.68 - smdRand(i + 11) * 0.18;
      } else if (side === 1) {
        x = -3.05 + smdRand(i + 23) * 6.1;
        z = 2.68 + smdRand(i + 31) * 0.18;
        rot = Math.PI / 2;
      } else if (side === 2) {
        x = -3.3 - smdRand(i + 37) * 0.18;
        z = -2.25 + smdRand(i + 41) * 4.5;
        rot = Math.PI / 2;
      } else {
        x = 3.3 + smdRand(i + 47) * 0.18;
        z = -2.25 + smdRand(i + 53) * 4.5;
        rot = Math.PI / 2;
      }
      const long = 0.05 + smdRand(i + 61) * 0.07;
      dummy.position.set(x, 0.13, z);
      dummy.rotation.set(0, rot + (smdRand(i + 67) - 0.5) * 0.25, 0);
      dummy.scale.set(long, 0.045, 0.055);
      dummy.updateMatrix();
      smds.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x - long * 0.36, 0.13, z);
      dummy.scale.set(long * 0.2, 0.047, 0.062);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    }
    smds.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    baseGroup.add(smds, caps);

    // corner fiducials / mounting markers
    const fidMat = new THREE.MeshStandardMaterial({ color: 0xe2b66b, metalness: 1, roughness: 0.22 });
    for (const [x, z] of [
      [-3.48, -2.86],
      [3.48, -2.86],
      [-3.48, 2.86],
      [3.48, 2.86],
    ]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 20), fidMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.11, z);
      baseGroup.add(ring);
    }

    // ---------- interposer ----------
    this.interposerGroup = new THREE.Group();
    this.interposerGroup.position.y = 0.16;
    this.root.add(this.interposerGroup);

    const interSlabMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1d20,
      metalness: 0.8,
      roughness: 0.24,
      clearcoat: 0.5,
      clearcoatRoughness: 0.28,
    });
    const interSlab = new THREE.Mesh(roundedSlabGeometry(6.28, 4.72, 0.07, 0.16, 0.012), interSlabMat);
    interSlab.castShadow = true;
    interSlab.receiveShadow = true;
    this.interposerGroup.add(interSlab);

    const interTopMat = new THREE.MeshPhysicalMaterial({
      map: interTex.map,
      emissiveMap: interTex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.62,
      metalness: 0.64,
      roughness: 0.29,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
    });
    const interTop = new THREE.Mesh(roundedPlateGeometry(6.26, 4.7, 0.16), interTopMat);
    interTop.position.y = 0.0485;
    interTop.receiveShadow = true;
    this.interposerGroup.add(interTop);
    this.interTop = interTop;

    // thin copper rim around interposer
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xb68850, metalness: 0.96, roughness: 0.25 });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(6.28, 0.012, 0.035), rimMat);
    rim.position.set(0, 0.049, 2.36);
    this.interposerGroup.add(rim);

    // ---------- compute dies ----------
    this.leftDie = this._buildDie(-1.3, dieTexLeft, anisotropy);
    this.rightDie = this._buildDie(1.3, dieTexRight, anisotropy);
    this.root.add(this.leftDie.group, this.rightDie.group);
    this.dieOverlays = [this.leftDie.overlay, this.rightDie.overlay];

    // ---------- HBM3e stacks ----------
    this.hbmStacks = [];
    const hbmPositions = [];
    for (const z of [-1.955, 1.955]) {
      for (const x of [-2.32, -0.78, 0.78, 2.32]) hbmPositions.push([x, z]);
    }
    const layerMatA = new THREE.MeshPhysicalMaterial({
      color: 0x182420,
      metalness: 0.72,
      roughness: 0.32,
      clearcoat: 0.25,
    });
    const layerMatB = new THREE.MeshPhysicalMaterial({
      color: 0x2c3833,
      metalness: 0.8,
      roughness: 0.27,
      clearcoat: 0.2,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xbb8a50,
      metalness: 0.98,
      roughness: 0.24,
      envMapIntensity: 1.4,
    });
    const hbmTopMat = new THREE.MeshPhysicalMaterial({
      map: hbmTex.map,
      emissiveMap: hbmTex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.78,
      metalness: 0.62,
      roughness: 0.28,
      clearcoat: 0.4,
      clearcoatRoughness: 0.25,
    });
    const layerGeo = roundedSlabGeometry(0.88, 0.8, 0.042, 0.04, 0.008);
    const hbmTopGeo = roundedPlateGeometry(0.86, 0.78, 0.04);
    const copperGeo = new THREE.BoxGeometry(0.86, 0.012, 0.78);

    hbmPositions.forEach(([x, z], idx) => {
      const g = new THREE.Group();
      const baseX = x;
      const baseZ = z;
      const baseY = 0.21;
      g.position.set(baseX, baseY, baseZ);

      for (let l = 0; l < 7; l++) {
        const m = new THREE.Mesh(layerGeo, l % 3 === 2 ? copperMat : l % 2 === 0 ? layerMatA : layerMatB);
        m.position.y = 0.03 + l * 0.052;
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        if (l === 0) {
          const cu = new THREE.Mesh(copperGeo, copperMat);
          cu.position.y = 0.004;
          g.add(cu);
        }
      }
      const cap = new THREE.Mesh(layerGeo, layerMatB);
      cap.scale.set(1.02, 1.25, 1.02);
      cap.position.y = 0.03 + 7 * 0.052;
      cap.castShadow = true;
      g.add(cap);

      const top = new THREE.Mesh(hbmTopGeo, hbmTopMat);
      top.position.y = 0.03 + 7 * 0.052 + 0.0355;
      top.receiveShadow = true;
      g.add(top);

      this.root.add(g);
      this.hbmStacks.push({ group: g, baseX, baseY, baseZ, topY: top.position.y });
    });

    // ---------- stiffener / heat frame ----------
    this.ringGroup = new THREE.Group();
    this.ringGroup.position.y = 0.255;
    const ringMat = new THREE.MeshPhysicalMaterial({
      color: 0x2e3834,
      metalness: 0.92,
      roughness: 0.28,
      clearcoat: 0.3,
    });
    const ringMesh = new THREE.Mesh(
      roundedRingGeometry(6.95, 5.28, 0.24, 6.35, 4.72, 0.16, 0.085),
      ringMat
    );
    ringMesh.castShadow = true;
    ringMesh.receiveShadow = true;
    this.ringGroup.add(ringMesh);

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xd0a05c,
      metalness: 0.98,
      roughness: 0.22,
      envMapIntensity: 1.5,
    });
    const trim = new THREE.Mesh(
      roundedRingGeometry(6.99, 5.32, 0.25, 6.88, 5.21, 0.2, 0.014),
      trimMat
    );
    trim.position.y = 0.056;
    this.ringGroup.add(trim);
    this.root.add(this.ringGroup);

    // ---------- seam light plane ----------
    const seamGeo = new THREE.PlaneGeometry(0.72, 3.36, 1, 1);
    seamGeo.rotateX(-Math.PI / 2);
    this.seamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: 1 },
        uCustom: { value: 0 },
        uFinale: { value: 0 },
      },
      vertexShader: SEAM_VERT,
      fragmentShader: SEAM_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    this.seam = new THREE.Mesh(seamGeo, this.seamMat);
    this.seam.position.y = DIE_TOP_LOCAL + 0.006;
    this.seam.renderOrder = 3;
    this.root.add(this.seam);

    // ---------- data crossing the seam ----------
    const crossCount = 64;
    const crossPos = new Float32Array(crossCount * 3);
    const crossCol = new Float32Array(crossCount * 3);
    const goldC = new THREE.Color(0xffcf8a);
    const jadeC = new THREE.Color(0x59e8c8);
    for (let i = 0; i < crossCount; i++) {
      const c = i % 3 === 0 ? jadeC : goldC;
      crossCol[i * 3] = c.r;
      crossCol[i * 3 + 1] = c.g;
      crossCol[i * 3 + 2] = c.b;
    }
    const crossGeo = new THREE.BufferGeometry();
    crossGeo.setAttribute("position", new THREE.BufferAttribute(crossPos, 3));
    crossGeo.setAttribute("color", new THREE.BufferAttribute(crossCol, 3));
    this.crossMat = new THREE.PointsMaterial({
      map: particleTex,
      size: 0.085,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.crossPoints = new THREE.Points(crossGeo, this.crossMat);
    this.crossPoints.frustumCulled = false;
    this.crossPoints.renderOrder = 4;
    this.root.add(this.crossPoints);

    // ---------- exploded light rails ----------
    const railGeo = new THREE.BufferGeometry();
    const railPositions = [];
    const railCorners = [
      [-3.22, -2.42],
      [3.22, -2.42],
      [-3.22, 2.42],
      [3.22, 2.42],
      [-1.3, -1.6],
      [1.3, -1.6],
      [-1.3, 1.6],
      [1.3, 1.6],
    ];
    railCorners.forEach(([x, z]) => {
      railPositions.push(x, 0.12, z, x, 2.35, z);
      railPositions.push(x * 0.92, 0.12, z * 0.92, x * 0.92, 2.35, z * 0.92);
    });
    railGeo.setAttribute("position", new THREE.Float32BufferAttribute(railPositions, 3));
    this.railMat = new THREE.LineBasicMaterial({
      color: 0xf2cf8e,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rails = new THREE.LineSegments(railGeo, this.railMat);
    this.rails.scale.y = 0.01;
    this.root.add(this.rails);

    // ---------- visitor's woven thread ----------
    const loopPts = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = Math.sign(ca) * Math.pow(Math.abs(ca), 0.34) * 3.72;
      const pz = Math.sign(sa) * Math.pow(Math.abs(sa), 0.34) * 2.94;
      loopPts.push(new THREE.Vector3(px, 0.03 * Math.sin(a * 4), pz));
    }
    const loopCurve = new THREE.CatmullRomCurve3(loopPts, true, "catmullrom", 0.2);
    this.weaveMat = new THREE.MeshBasicMaterial({
      color: 0xffd78e,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.weaveThread = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 180, 0.012, 5, true), this.weaveMat);
    this.weaveThread.position.y = 0.52;
    this.root.add(this.weaveThread);

    // soft underglow sprites are handled by bloom
  }

  _buildDie(cx, tex, anisotropy) {
    const group = new THREE.Group();
    group.position.set(cx, 0.305, 0);

    const slabMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1618,
      metalness: 0.78,
      roughness: 0.23,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    });
    const slab = new THREE.Mesh(roundedSlabGeometry(2.48, 3.3, 0.17, 0.045, 0.012), slabMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    const topMat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.58,
      metalness: 0.58,
      roughness: 0.21,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
      iridescence: 0.42,
      iridescenceIOR: 1.7,
      iridescenceThicknessRange: [140, 420],
      envMapIntensity: 1.15,
    });
    const topGeo = roundedPlateGeometry(2.47, 3.29, 0.045);
    const top = new THREE.Mesh(topGeo, topMat);
    top.position.y = 0.0985;
    top.receiveShadow = true;
    group.add(top);

    const overlayGeo = new THREE.PlaneGeometry(2.47, 3.29, 1, 1);
    overlayGeo.rotateX(-Math.PI / 2);
    const overlayMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: 1 },
        uProbe: { value: new THREE.Vector2(0, 0) },
        uProbeStrength: { value: 0.4 },
        uDieCenterX: { value: cx },
        uDieCenterZ: { value: 0 },
        uFinale: { value: 0 },
        uCustom: { value: 0 },
      },
      vertexShader: DIE_OVERLAY_VERT,
      fragmentShader: DIE_OVERLAY_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.FrontSide,
    });
    const overlay = new THREE.Mesh(overlayGeo, overlayMat);
    overlay.position.y = 0.1015;
    overlay.renderOrder = 2;
    group.add(overlay);

    return { group, overlay, baseX: cx, baseY: 0.305 };
  }

  _buildFloor() {
    // solid matte plinth plane for contact shadow and reflections
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(46, 72),
      new THREE.MeshStandardMaterial({
        color: 0x050c0a,
        roughness: 0.78,
        metalness: 0.3,
        envMapIntensity: 0.55,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.72;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const gridMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: 1 },
        uGold: { value: new THREE.Color(0xf0ca86) },
        uJade: { value: new THREE.Color(0x47d8ba) },
        uFocus: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: FLOOR_GRID_VERT,
      fragmentShader: FLOOR_GRID_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = -0.708;
    this.scene.add(grid);
    this.gridMat = gridMat;
  }

  _buildDust() {
    const count = 420;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const gold = new THREE.Color(0xffd399);
    const jade = new THREE.Color(0x65ead0);
    for (let i = 0; i < count; i++) {
      const r = 2.6 + hash1(i * 3.3 + 1) * 8.5;
      const a = hash1(i * 5.7 + 2) * TAU;
      pos[i * 3] = Math.cos(a) * r + (hash1(i * 9.1) - 0.5) * 3.2;
      pos[i * 3 + 1] = 0.1 + Math.pow(hash1(i * 7.7 + 5), 1.7) * 5.4;
      pos[i * 3 + 2] = Math.sin(a) * r * 0.8 + (hash1(i * 11.3) - 0.5) * 3.0;
      const c = i % 5 < 2 ? jade : gold;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: this.particleTex,
      size: 0.075,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geo, this.dustMat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  update(ctx) {
    const { chapter, state, time, pointer, aspect, exporting, dt } = ctx;
    const v = state.values;
    const local = chapter.local;
    const finale = v.finale;
    const explode = finale ? 0 : clamp(v.explode, 0, 1.15);
    const e = smoothstep(0, 1, explode);

    // package orientation and breathing
    this.root.rotation.y = v.yaw;
    this.root.rotation.x = finale ? 0.0 : v.pitch;
    this.root.position.y = 0.025 * Math.sin(time * 0.55) - 0.02;

    // explode component transforms
    this.interposerGroup.position.y = 0.16 + INTERPOSER_RISE * e;
    this.leftDie.group.position.set(this.leftDie.baseX - 0.17 * e, this.leftDie.baseY + DIE_RISE * e, 0);
    this.rightDie.group.position.set(this.rightDie.baseX + 0.17 * e, this.rightDie.baseY + DIE_RISE * e, 0);
    this.hbmStacks.forEach(({ group, baseX, baseY, baseZ }, i) => {
      const spread = 0.13 * e;
      group.position.set(baseX * (1 + spread), baseY + HBM_RISE * e + 0.005 * Math.sin(time * 0.9 + i), baseZ * (1 + spread * 2.2));
    });
    this.ringGroup.position.y = 0.255 + RING_RISE * e;
    this.ringGroup.rotation.y = 0.16 * e;
    this.seam.position.y = DIE_TOP_LOCAL + 0.01 + DIE_RISE * e;
    this.seam.scale.x = 1 + 0.62 * e;
    this.seamMat.uniforms.uTime.value = time;
    const seamGlow = finale ? 1.14 : 1.0 + 0.08 * Math.sin(time * 1.4) + 0.16 * e;
    this.seamMat.uniforms.uGlow.value = seamGlow;
    this.seamMat.uniforms.uFinale.value = finale ? 1 : 0;
    const custom = state.customLine ? (finale ? 1.0 : 0.55) : 0;
    this.seamMat.uniforms.uCustom.value = custom;

    // rails appear only when opened
    this.railMat.opacity = smoothstep(0.08, 0.55, e) * (finale ? 0 : 0.42);
    this.rails.visible = this.railMat.opacity > 0.005;
    this.rails.scale.y = 0.12 + e * 0.82;

    // woven thread around package
    this.weaveThread.visible = state.customLine;
    if (state.customLine) {
      this.weaveMat.opacity = finale ? 0.38 + 0.14 * Math.sin(time * 1.6) : 0.22;
      this.weaveThread.position.y = 0.52 + 0.62 * e;
      this.weaveThread.rotation.y = 0.02 * Math.sin(time * 0.5);
    }

    // camera choreography
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    let radius;
    let azimuth;
    let elevation;
    let tx;
    let ty;
    let tz;

    if (finale) {
      const k = easeOutCubic(clamp(local / 0.86));
      const settle = smootherstep(0.46, 1.0, local);
      radius = lerp(27.0, 15.1, k) - 0.7 * settle;
      azimuth = lerp(1.22, 0.58, smootherstep(0.0, 0.9, local));
      elevation = lerp(0.82, 0.35, smootherstep(0.0, 0.86, local));
      tx = lerp(0.75, -0.08, settle);
      ty = lerp(1.8, 0.16, settle);
      tz = lerp(-1.2, 0.02, settle);
    } else {
      const push = smootherstep(0.0, 0.54, local);
      const lift = smootherstep(0.56, 0.96, local);
      radius = lerp(15.6, 12.9, push) + lerp(0.0, 2.7, lift) + explode * 2.0;
      azimuth = lerp(0.60, 0.36, push) + 0.24 * lift;
      elevation = lerp(0.37, 0.31, push) + 0.18 * lift + explode * 0.04;
      tx = lerp(-1.5, -0.92, push) + 0.42 * lift;
      ty = 0.12 + 0.34 * lift + explode * 0.55 + 0.03 * Math.sin(time * 0.4);
      tz = 0.06 + 0.15 * lift;
    }

    const ce = Math.cos(elevation);
    this.camera.position.set(
      tx + Math.sin(azimuth) * ce * radius,
      ty + Math.sin(elevation) * radius,
      tz + Math.cos(azimuth) * ce * radius
    );
    this._targetVec.set(tx, ty, tz);
    this.camera.lookAt(this._targetVec);

    // probe ray → package-local surface
    this._v0.set(pointer.nx, pointer.ny);
    this.raycaster.setFromCamera(this._v0, this.camera);
    this.camera.updateMatrixWorld(true);
    this._inv.copy(this.root.matrixWorld).invert();
    this._ray.copy(this.raycaster.ray).applyMatrix4(this._inv);
    const planeY = DIE_TOP_LOCAL + DIE_RISE * e;
    this._plane.set(new THREE.Vector3(0, 1, 0), -planeY);
    const hit = this._ray.intersectPlane(this._plane, this._hit);
    if (hit) {
      this._probeLocal.copy(hit);
    } else {
      this._probeLocal.set(clamp(pointer.nx * 2.4, -2.4, 2.4), planeY, clamp(pointer.ny * 2.2, -1.6, 1.6));
    }
    const probeTarget = exporting ? 1 : pointer.active ? 1 : 0.42;
    this.probeStrength = lerp(this.probeStrength, probeTarget, 1 - Math.exp(-Math.max(dt, 0.016) * 7));
    const probeS = this.probeStrength;
    this._probeWorld.set(this._probeLocal.x, planeY + 0.55, this._probeLocal.z);
    this.root.localToWorld(this._probeWorld);
    this.probeLight.position.copy(this._probeWorld);
    this.probeLight.intensity = 7.5 * probeS * (finale ? 0.55 : 1);
    this.seamLight.position.set(0, 0.7 + DIE_RISE * e, 0);
    this.seamLight.intensity = (finale ? 10.5 : 9.5 + 2.5 * e) * (0.84 + 0.16 * Math.sin(time * 2.4));

    // die overlays
    const finaleAmt = finale ? 1 : 0;
    const overlayGlow = finale ? 0.74 : 0.96 + 0.08 * Math.sin(time * 1.2);
    this.dieOverlays.forEach((overlay, i) => {
      const u = overlay.material.uniforms;
      u.uTime.value = time;
      u.uGlow.value = overlayGlow;
      u.uProbe.value.set(this._probeLocal.x, this._probeLocal.z);
      u.uProbeStrength.value = probeS * (finale ? 0.6 : 1);
      const dieGroup = i === 0 ? this.leftDie.group : this.rightDie.group;
      u.uDieCenterX.value = dieGroup.position.x;
      u.uDieCenterZ.value = dieGroup.position.z;
      u.uFinale.value = finaleAmt;
      u.uCustom.value = custom;
    });

    // data packets crossing the seam
    const posAttr = this.crossPoints.geometry.attributes.position;
    const arr = posAttr.array;
    const spanX = 0.34 + 0.62 * e;
    for (let i = 0; i < arr.length / 3; i++) {
      const phase = hash1(i * 3.17 + 0.4);
      const speed = 0.18 + hash1(i * 7.31 + 1.2) * 0.34;
      let u = (phase + time * speed) % 1;
      if (i % 2 === 1) u = 1 - u;
      const x = lerp(-spanX, spanX, u);
      const z = (hash1(i * 9.7 + 3.1) - 0.5) * 2.9;
      const y = planeY + 0.05 + 0.035 * Math.sin(time * 2 + i * 1.7);
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    posAttr.needsUpdate = true;
    this.crossMat.size = 0.075 + 0.025 * e;
    this.crossMat.opacity = finale ? 0.82 : 0.95;

    // floor grid and dust
    this.gridMat.uniforms.uTime.value = time;
    this.gridMat.uniforms.uGlow.value = finale ? 0.85 : 1.0;
    this.gridMat.uniforms.uFocus.value.set(0, 0);
    this.dust.rotation.y = time * 0.016;
    this.dust.position.y = 0.06 * Math.sin(time * 0.3);

    // grade
    this.params.bloom = finale ? 0.9 : 0.86;
    this.params.exposure = finale ? 1.0 : 1.03;
    return this.params;
  }
}