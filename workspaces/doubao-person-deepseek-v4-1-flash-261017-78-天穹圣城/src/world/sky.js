// Sky dome, sun/hemisphere/fill lighting, PMREM environment, light shafts, distant floating islands.
import * as THREE from 'three';
import { C } from '../core/layout.js';

const SKY_NOISE = /* glsl */ `
  float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    float a = hash21(i), b = hash21(i+vec2(1.0,0.0)), c = hash21(i+vec2(0.0,1.0)), d = hash21(i+vec2(1.0,1.0));
    return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
  }
  float fbm(vec2 p){
    float s = 0.0, a = 0.5;
    for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + vec2(17.1, 9.2); a *= 0.5; }
    return s;
  }
`;

export function createSky({ scene, renderer, textures, quality }) {
  const sunDir = new THREE.Vector3(...C.sunDir).normalize();
  const col = (hex) => new THREE.Color(hex);

  // ------------------------------------------------------------------ sky dome
  const skyUniforms = {
    uSunDir: { value: sunDir.clone() },
    uTime: { value: 0 },
    uZenith: { value: col('#4d7fc9') },
    uMid: { value: col('#9dc0ea') },
    uHorizon: { value: col('#ffe2bd') },
    uHazeLow: { value: col('#f4d7bd') },
    uSunGlow: { value: col('#ffd28c') },
    uCirrus: { value: col('#fff1dc') },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uSunDir; uniform float uTime;
      uniform vec3 uZenith, uMid, uHorizon, uHazeLow, uSunGlow, uCirrus;
      ${SKY_NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        float t = clamp(h, 0.0, 1.0);
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.30, t));
        c = mix(c, uZenith, smoothstep(0.22, 0.85, t));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        c += uSunGlow * pow(sd, 6.0) * 0.30;
        c += uSunGlow * pow(sd, 40.0) * 0.55;
        c += vec3(1.0, 0.94, 0.80) * smoothstep(0.9991, 0.99985, sd) * 3.2;
        // high cirrus streaks
        vec2 p = d.xz / (abs(d.y) + 0.22);
        float n = fbm(vec2(p.x * 0.55 + uTime * 0.003, p.y * 1.15));
        float n2 = fbm(vec2(p.x * 1.4 - uTime * 0.002, p.y * 2.2 + 4.0));
        float streak = smoothstep(0.52, 0.85, n * 0.72 + n2 * 0.4);
        float band = smoothstep(0.03, 0.30, h) * (1.0 - smoothstep(0.55, 0.95, h));
        c = mix(c, uCirrus, streak * band * 0.34);
        // haze below horizon
        if (h < 0.0) {
          c = mix(uHorizon, uHazeLow, smoothstep(0.0, -0.22, h) * 0.85);
        }
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(3600, 48, 24), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -100;
  skyMesh.name = 'skyDome';
  scene.add(skyMesh);

  // ------------------------------------------------------------------ fog
  scene.fog = new THREE.Fog(col('#f3d7b8'), 460, 2500);

  // ------------------------------------------------------------------ lights
  const hemi = new THREE.HemisphereLight(col('#bcd3ff'), col('#f6cfa2'), 0.62);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(col('#ffe0b2'), 2.75);
  sun.position.copy(sunDir).multiplyScalar(340).add(new THREE.Vector3(0, 70, 0));
  sun.target.position.set(0, 70, 0);
  scene.add(sun);
  scene.add(sun.target);
  sun.castShadow = true;
  const sm = quality.shadowSize || 4096;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = -130;
  sc.right = 130;
  sc.top = 130;
  sc.bottom = -130;
  sc.near = 60;
  sc.far = 780;
  sc.updateProjectionMatrix();
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.55;
  sun.shadow.radius = 2.2;

  const fill = new THREE.DirectionalLight(col('#9fb6ff'), 0.42);
  fill.position.set(120, 80, -160);
  scene.add(fill);

  // ------------------------------------------------------------------ environment map (soft sky IBL)
  const envScene = new THREE.Scene();
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uZenith: { value: col('#6d9ada') },
      uMid: { value: col('#b7d0f0') },
      uHorizon: { value: col('#ffe6c6') },
      uGround: { value: col('#d8c3ae') },
      uSunDir: { value: sunDir.clone() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uZenith, uMid, uHorizon, uGround, uSunDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0,0.35,d.y));
        c = mix(c, uZenith, smoothstep(0.25,0.9,d.y));
        if (d.y < 0.0) c = mix(uHorizon, uGround, smoothstep(0.0,-0.35,d.y));
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        c += vec3(1.0,0.85,0.62) * pow(s, 24.0) * 1.6;
        c += vec3(1.0,0.95,0.85) * smoothstep(0.995,0.9995,s) * 6.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), envMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0.035, 0.1, 100);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.62;
  pmrem.dispose();
  envMat.dispose();

  // ------------------------------------------------------------------ light shafts (god rays)
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uColor: { value: col('#ffe4b8') },
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main(){
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      uniform vec3 uColor; uniform float uTime, uOpacity;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float facing = abs(dot(normalize(vN), V));
        float body = pow(facing, 1.25);
        float along = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
        float shimmer = 0.82 + 0.18 * sin(uTime * 0.25 + vUv.y * 7.0 + vUv.x * 6.28) * sin(uTime * 0.13 + vUv.x * 12.0);
        float a = body * along * shimmer * uOpacity;
        gl_FragColor = vec4(uColor * (0.9 + 0.3 * body), a);
      }`,
  });
  const shaftGeo = new THREE.CylinderGeometry(5.5, 24, 190, 20, 1, true);
  const shaftDefs = [
    { target: [-8, 78, -4], r: 1.0, op: 0.105 },
    { target: [-52, 8, 62], r: 1.25, op: 0.09 },
    { target: [66, 14, 74], r: 1.15, op: 0.085 },
    { target: [30, 60, 30], r: 0.8, op: 0.07 },
    { target: [-96, 20, -20], r: 1.2, op: 0.075 },
    { target: [36, 30, -86], r: 1.1, op: 0.07 },
    { target: [4, 46, 132], r: 1.0, op: 0.075 },
  ];
  const shaftGroup = new THREE.Group();
  shaftGroup.name = 'lightShafts';
  const shaftMeshes = [];
  const shaftQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir);
  for (const d of shaftDefs) {
    const m = new THREE.Mesh(shaftGeo, shaftMat.clone());
    m.material.uniforms.uOpacity.value = d.op;
    const t = new THREE.Vector3(...d.target);
    m.position.copy(t).addScaledVector(sunDir, -95);
    m.quaternion.copy(shaftQuat);
    m.scale.set(d.r, 1, d.r);
    m.renderOrder = 8;
    m.frustumCulled = true;
    shaftGroup.add(m);
    shaftMeshes.push(m);
  }
  scene.add(shaftGroup);

  // ------------------------------------------------------------------ distant floating islands (silhouettes in haze)
  const farMat = new THREE.MeshStandardMaterial({
    color: col('#b9bfdc'),
    roughness: 1.0,
    metalness: 0.0,
    fog: true,
  });
  const farMat2 = new THREE.MeshStandardMaterial({
    color: col('#cdd2e8'),
    roughness: 1.0,
    metalness: 0.0,
    fog: true,
  });
  const farIslands = [];
  const farDefs = [
    { x: -560, y: 190, z: -700, r: 62, h: 95, s: 1.0 },
    { x: 610, y: 150, z: -760, r: 78, h: 110, s: 1.2 },
    { x: -880, y: 120, z: -160, r: 55, h: 80, s: 0.85 },
    { x: 860, y: 210, z: 180, r: 46, h: 72, s: 0.75 },
  ];
  for (const d of farDefs) {
    const g = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.ConeGeometry(d.r, d.h * 1.5, 9, 3), farMat);
    rock.rotation.x = Math.PI;
    rock.position.y = -d.h * 0.75;
    g.add(rock);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(d.r * 1.02, d.r * 1.0, 4, 9), farMat2);
    top.position.y = 2;
    g.add(top);
    // a few distant spires
    const rnd = (k) => Math.abs(Math.sin(k * 12.9898 + d.x * 0.017) * 43758.5453) % 1;
    for (let i = 0; i < 4; i++) {
      const a = rnd(i + 1) * Math.PI * 2;
      const rr = rnd(i + 9) * d.r * 0.45;
      const sh = 12 + rnd(i + 4) * 34;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(3 + rnd(i + 2) * 4, sh, 6), farMat2);
      sp.position.set(Math.cos(a) * rr, 4 + sh / 2, Math.sin(a) * rr);
      g.add(sp);
    }
    g.position.set(d.x, d.y, d.z);
    g.userData = { baseY: d.y, phase: d.x * 0.01, s: d.s };
    scene.add(g);
    farIslands.push(g);
  }

  const update = (t) => {
    skyUniforms.uTime.value = t;
    shaftMat.uniforms.uTime.value = t;
    for (const m of shaftMeshes) m.material.uniforms.uTime.value = t;
    for (const g of farIslands) {
      const u = g.userData;
      g.position.y = u.baseY + Math.sin(t * 0.05 + u.phase) * 5.0;
      g.rotation.y = Math.sin(t * 0.012 + u.phase) * 0.05;
    }
  };

  return { skyMesh, sun, hemi, fill, sunDir, shaftGroup, farIslands, envRT, update };
}