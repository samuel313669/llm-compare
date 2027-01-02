import * as THREE from 'three';
import { CFG } from './config.js';
import { MAT } from './materials.js';
import { sph, hash } from './utils.js';

const waterVert = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float w = 1.0 + uWind * 0.85;
    float wave = sin(p.x * 0.55 + uTime * 0.9) * 0.045 * w
               + sin(p.z * 0.72 - uTime * 1.1) * 0.035 * w
               + sin((p.x + p.z) * 1.3 + uTime * 1.6) * 0.018 * w;
    p.y += wave;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    float dx = cos(position.x * 0.55 + uTime * 0.9) * 0.025 * w;
    float dz = cos(position.z * 0.72 - uTime * 1.1) * 0.025 * w;
    vNormalW = normalize(vec3(-dx, 1.0, -dz));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const waterFrag = /* glsl */ `
  uniform float uTime;
  uniform float uCloud;
  uniform vec3 uCamPos;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  vec3 posterize(vec3 c, float n) {
    return floor(c * n + 0.5) / n;
  }

  void main() {
    vec2 cell = floor(vWorld.xz * 0.85 + vec2(sin(uTime * 0.35), cos(uTime * 0.28)) * 0.55);
    float h = hash21(cell);
    vec3 block = mix(vec3(0.28, 0.56, 0.60), vec3(0.52, 0.76, 0.76), h);
    block = mix(block, vec3(0.86, 0.93, 0.92), step(0.78, h));
    block = mix(block, vec3(0.18, 0.38, 0.48), step(h, 0.22));
    block = posterize(block, 5.0);

    float waveLine = smoothstep(0.035, 0.0, abs(sin(vWorld.x * 1.6 + vWorld.z * 1.15 + uTime * 1.1)) - 0.94);
    vec3 col = mix(vec3(0.34, 0.66, 0.68), block, 0.48);
    col += vec3(0.9, 0.95, 0.95) * waveLine * 0.16;

    float spark = pow(max(0.0, sin(vWorld.x * 9.0 + uTime * 3.0) * sin(vWorld.z * 8.0 - uTime * 2.4)), 14.0);
    col += vec3(1.0, 0.92, 0.62) * spark * 0.55 * uCloud;

    float fres = pow(1.0 - max(dot(normalize(uCamPos - vWorld), normalize(vNormalW)), 0.0), 2.2);
    col = mix(col, vec3(0.80, 0.91, 0.93), fres * 0.32);

    float fog = smoothstep(20.0, 46.0, length(uCamPos - vWorld));
    col = mix(col, vec3(0.83, 0.93, 0.94), fog * 0.6);
    gl_FragColor = vec4(col, 0.74);
  }
`;

const sideFrag = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying vec2 vUv;
  void main() {
    float depth = smoothstep(0.1, -2.3, vWorld.y);
    vec3 shallow = vec3(0.48, 0.80, 0.78);
    vec3 deep = vec3(0.20, 0.46, 0.54);
    vec3 col = mix(shallow, deep, depth);
    float band = step(0.5, fract(vUv.y * 6.0 + sin(uTime * 0.4) * 0.05));
    col = mix(col, col * 1.08, band * 0.15);
    float alpha = 0.22 + depth * 0.16;
    gl_FragColor = vec4(col, alpha);
  }
`;

const sideVert = /* glsl */ `
  varying vec3 vWorld;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

function seabedTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6a7a68';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(${90 + hash(i) * 50},${100 + hash(i + 2) * 40},${80 + hash(i + 3) * 30},0.7)`;
    g.beginPath();
    g.arc(hash(i + 1) * 256, hash(i + 4) * 256, 1 + hash(i) * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function waterShape() {
  const H = CFG.half;
  const AX = CFG.armInnerX;
  const FZ = CFG.frontInnerZ;
  const BZ = CFG.breakwaterZ;
  const hx = CFG.hillMinX;
  const hz = CFG.hillMaxZ;
  const s = new THREE.Shape();
  s.moveTo(AX, -FZ);
  s.lineTo(H - 0.08, -FZ);
  s.lineTo(H - 0.08, -hz);
  s.lineTo(hx, -hz);
  s.lineTo(hx, H - 0.08);
  s.lineTo(-H + 0.08, H - 0.08);
  s.lineTo(-H + 0.08, -BZ);
  s.lineTo(AX, -BZ);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 24);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function createWater(scene) {
  const group = new THREE.Group();
  group.name = 'water';

  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: 0 },
    uCloud: { value: 1 },
    uCamPos: { value: new THREE.Vector3() },
  };

  const waterMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: waterVert,
    fragmentShader: waterFrag,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sideMat = new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime },
    vertexShader: sideVert,
    fragmentShader: sideFrag,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const waterMesh = new THREE.Mesh(waterShape(), waterMat);
  waterMesh.position.y = CFG.waterY;
  waterMesh.renderOrder = 2;
  waterMesh.userData.noOutline = true;
  group.add(waterMesh);

  const H = CFG.half;
  const wallH = CFG.waterY - CFG.baseBottom;
  const wallY = (CFG.waterY + CFG.baseBottom) / 2;

  const rightLen = CFG.frontInnerZ - (-H);
  const right = new THREE.Mesh(new THREE.PlaneGeometry(rightLen, wallH), sideMat);
  right.position.set(H - 0.01, wallY, (-H + CFG.frontInnerZ) / 2);
  right.rotation.y = -Math.PI / 2;
  right.renderOrder = 3;
  group.add(right);

  const backLen = CFG.hillMinX - (-H);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(backLen, wallH), sideMat);
  back.position.set((-H + CFG.hillMinX) / 2, wallY, -H + 0.01);
  back.renderOrder = 3;
  group.add(back);

  const hillSide = new THREE.Mesh(new THREE.PlaneGeometry(H + CFG.hillMaxZ, wallH), sideMat);
  hillSide.position.set(H - 0.01, wallY, (-H + CFG.hillMaxZ) / 2);
  hillSide.rotation.y = -Math.PI / 2;
  hillSide.renderOrder = 3;
  group.add(hillSide);

  const seabed = new THREE.Mesh(
    waterShape(),
    new THREE.MeshToonMaterial({ map: seabedTexture(), color: 0x8a9a78 })
  );
  seabed.position.y = CFG.seabedY;
  seabed.receiveShadow = true;
  group.add(seabed);

  for (let i = 0; i < 18; i++) {
    const r = 0.08 + hash(i) * 0.16;
    const rock = sph(group, MAT.concrete, r, -2 + hash(i) * 12, CFG.seabedY + r * 0.6, -6 + hash(i + 3) * 10, 6);
    rock.scale.y = 0.55;
  }

  const tire1 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.12, 8, 16), MAT.rubber);
  tire1.position.set(2.4, CFG.seabedY + 0.14, 1.2);
  tire1.rotation.x = Math.PI / 2;
  group.add(tire1);
  const tire2 = tire1.clone();
  tire2.position.set(3.1, CFG.seabedY + 0.16, 1.7);
  tire2.rotation.z = 0.4;
  group.add(tire2);

  for (let i = 0; i < 14; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 10), MAT.iron);
    link.position.set(0.4 + i * 0.12, CFG.seabedY + 0.08 + Math.sin(i) * 0.03, -1.4 + (i % 2) * 0.05);
    link.rotation.y = (i % 2) * Math.PI / 2;
    group.add(link);
  }

  const weeds = [];
  for (let i = 0; i < 10; i++) {
    const weed = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.7 + hash(i) * 0.5), MAT.waterPlant);
    weed.position.set(-1 + hash(i + 2) * 10, CFG.seabedY + 0.45, -5 + hash(i + 5) * 9);
    weed.userData.phase = hash(i) * 6;
    group.add(weed);
    weeds.push(weed);
  }

  const ripples = [];
  for (let i = 0; i < 8; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.08, 0.11, 20),
      new THREE.MeshBasicMaterial({ color: 0xe8f6f4, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-2 + hash(i) * 10, CFG.waterY + 0.03, -4 + hash(i + 2) * 8);
    ring.userData.t0 = hash(i) * 4;
    group.add(ring);
    ripples.push(ring);
  }

  scene.add(group);

  return {
    group,
    waterMesh,
    update(t, camera, wind, cloud) {
      uniforms.uTime.value = t;
      uniforms.uWind.value = wind;
      uniforms.uCloud.value = cloud;
      uniforms.uCamPos.value.copy(camera.position);
      weeds.forEach((w) => {
        w.rotation.z = Math.sin(t * 1.2 + w.userData.phase) * 0.2;
      });
      ripples.forEach((r) => {
        const cycle = ((t + r.userData.t0) % 3.2) / 3.2;
        r.scale.setScalar(0.4 + cycle * 4.5);
        r.material.opacity = (1 - cycle) * 0.35;
      });
    },
  };
}
