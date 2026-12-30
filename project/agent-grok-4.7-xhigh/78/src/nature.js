import * as THREE from 'three';
import { addMesh, box, cyl, sph, fbm, rand, randRange } from './kit.js';
import { MAIN } from './island.js';

export function buildSkyAndClouds(scene, mats, anim) {
  const skyGeo = new THREE.SphereGeometry(1400, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x5b93bc) },
      mid: { value: new THREE.Color(0xd2b48a) },
      bot: { value: new THREE.Color(0xc9d4e4) },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){
        float h = normalize(vP).y;
        vec3 c = mix(bot, mid, smoothstep(-0.15, 0.18, h));
        c = mix(c, top, smoothstep(0.12, 0.75, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uLit: { value: new THREE.Color(0xf4f1ea) },
      uShade: { value: new THREE.Color(0x7d7eae) },
    },
    vertexShader: `
      varying vec2 vUv; varying float vH;
      uniform float uTime;
      void main(){
        vUv = uv;
        vec3 p = position;
        float w = sin(p.x * 0.03 + uTime * 0.12) * 1.8 + cos(p.z * 0.025 - uTime * 0.09) * 1.6;
        p.y += w;
        vH = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv; varying float vH;
      uniform float uTime; uniform vec3 uLit; uniform vec3 uShade;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        float a = hash(i); float b = hash(i+vec2(1,0)); float c = hash(i+vec2(0,1)); float d = hash(i+vec2(1,1));
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
      }
      void main(){
        vec2 uv = vUv * 8.0 + vec2(uTime * 0.015, uTime * 0.01);
        float n = noise(uv) * 0.55 + noise(uv * 2.3) * 0.3 + noise(uv * 5.1) * 0.15;
        float d = length(vUv - 0.5) * 2.0;
        float alpha = smoothstep(0.34, 0.78, n) * smoothstep(1.12, 0.38, d);
        vec3 col = mix(uShade, uLit, 0.42 + vH * 0.1 + n * 0.45);
        gl_FragColor = vec4(col, alpha * 0.9);
      }`,
  });
  const sea = new THREE.Mesh(new THREE.CircleGeometry(620, 80), cloudMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -56;
  const sea2 = new THREE.Mesh(new THREE.CircleGeometry(520, 64), cloudMat);
  sea2.rotation.x = -Math.PI / 2;
  sea2.position.y = -62;
  scene.add(sea);
  scene.add(sea2);
  anim.cloudMat = cloudMat;

  const puffMat = new THREE.MeshStandardMaterial({
    color: 0xf7f4ee, roughness: 1, metalness: 0, transparent: true, opacity: 0.86,
  });
  anim.puffs = [];
  for (let i = 0; i < 70; i++) {
    const g = new THREE.Group();
    const a = rand() * Math.PI * 2;
    const r = randRange(40, 280);
    g.position.set(Math.cos(a) * r, randRange(-62, -48), Math.sin(a) * r);
    for (let k = 0; k < 5; k++) {
      sph(g, puffMat, randRange(6, 14), randRange(-8, 8), randRange(-2, 3), randRange(-8, 8), 8, false);
    }
    scene.add(g);
    anim.puffs.push({ obj: g, phase: rand() * 8, baseY: g.position.y });
  }

  const distant = [
    [-420, -20, -380, 28],
    [460, -30, -300, 22],
    [80, -40, -520, 34],
  ];
  distant.forEach((d) => {
    const g = new THREE.Group();
    g.position.set(d[0], d[1], d[2]);
    const rock = new THREE.Mesh(new THREE.SphereGeometry(d[3], 8, 6), new THREE.MeshStandardMaterial({
      color: 0x8a9aaa, roughness: 1, metalness: 0, transparent: true, opacity: 0.38,
    }));
    rock.scale.set(1.1, 1.5, 1.1);
    rock.position.y = -d[3] * 0.4;
    g.add(rock);
    const b = new THREE.Mesh(new THREE.BoxGeometry(d[3] * 0.4, d[3] * 0.5, d[3] * 0.4), new THREE.MeshStandardMaterial({
      color: 0xb8c4cc, roughness: 1, transparent: true, opacity: 0.4,
    }));
    b.position.y = d[3] * 0.2;
    g.add(b);
    scene.add(g);
  });
}

export function buildWaterfalls(scene, mats, anim) {
  anim.falls = [];
  const spots = [
    [18, 62],
    [-22, 58],
    [50, 28],
    [-48, -20],
    [8, -64],
  ];
  const fallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float uTime;
      void main(){
        float f = fract(vUv.y * 6.0 - uTime * 1.4);
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float a = edge * (0.55 + 0.4 * f);
        vec3 col = mix(vec3(0.55,0.78,0.86), vec3(0.92,0.97,1.0), f);
        gl_FragColor = vec4(col, a);
      }`,
  });
  anim.fallMat = fallMat;
  spots.forEach((s, i) => {
    const x = s[0];
    const z = s[1];
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 48), fallMat);
    mesh.position.set(x * 1.08, -22, z * 1.08);
    mesh.rotation.y = Math.atan2(x, z);
    scene.add(mesh);
    anim.falls.push(mesh);
    const mist = sph(scene, mats.mist, 5.5, x * 1.08, -54, z * 1.08, 10, false);
    mist.scale.set(1.4, 0.6, 1.4);
    anim.mists = anim.mists || [];
    anim.mists.push({ mesh: mist, phase: i });
  });

  const rainbowGeo = new THREE.TorusGeometry(10, 0.35, 8, 32, Math.PI);
  const cols = [];
  const pos = rainbowGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = i / pos.count;
    const c = new THREE.Color().setHSL(t * 0.8, 0.7, 0.6);
    cols.push(c.r, c.g, c.b);
  }
  rainbowGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const rainbow = new THREE.Mesh(rainbowGeo, mats.rainbow);
  rainbow.position.set(22, -48, 70);
  rainbow.rotation.y = 0.4;
  scene.add(rainbow);

  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const y = MAIN.templeY - 1 - t * 16;
    const z = -18 + t * 10;
    box(scene, mats.water, 4.2, 0.2, 3.4, 0, y, z, 0, false);
    cyl(scene, mats.water, 1.6, 1.6, 0.2, 0, y - 0.6, z + 1.4, 12, false);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), fallMat);
    fall.position.set(0, y - 1.2, z + 2.2);
    scene.add(fall);
  }
}

export function buildGodRays(scene, mats, anim) {
  const sunDir = new THREE.Vector3(-0.55, 0.62, 0.42).normalize();
  anim.sunDir = sunDir;
  anim.rays = [];
  for (let i = 0; i < 5; i++) {
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(2.2 + i * 0.6, 8 + i, 160, 10, 1, true), mats.ray);
    ray.position.copy(sunDir).multiplyScalar(40).add(new THREE.Vector3((i - 2) * 10, 30, (i - 2) * 6));
    ray.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir);
    scene.add(ray);
    anim.rays.push(ray);
  }
}

export function buildBirds(scene, mats, anim) {
  anim.birds = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 0.8, side: THREE.DoubleSide });
  for (let flock = 0; flock < 3; flock++) {
    for (let i = 0; i < 9; i++) {
      const bird = new THREE.Group();
      const wingL = addMesh(bird, new THREE.PlaneGeometry(1.1, 0.28), mat, [-0.5, 0, 0], [0.2, 0, 0.3], null, false);
      const wingR = addMesh(bird, new THREE.PlaneGeometry(1.1, 0.28), mat, [0.5, 0, 0], [0.2, 0, -0.3], null, false);
      scene.add(bird);
      anim.birds.push({
        obj: bird, wingL, wingR, flock,
        radius: 18 + flock * 8 + (i % 3),
        height: 48 + flock * 4,
        speed: 0.25 + flock * 0.05,
        phase: (i / 9) * Math.PI * 2,
        scare: 0,
      });
    }
  }
}

export function updateNature(anim, t, dt) {
  if (anim.cloudMat) anim.cloudMat.uniforms.uTime.value = t;
  if (anim.fallMat) anim.fallMat.uniforms.uTime.value = t;
  if (anim.puffs) {
    anim.puffs.forEach((p) => {
      p.obj.position.y = p.baseY + Math.sin(t * 0.25 + p.phase) * 1.2;
      p.obj.rotation.y = t * 0.02 + p.phase;
    });
  }
  if (anim.mists) {
    anim.mists.forEach((m) => {
      m.mesh.scale.y = 0.55 + Math.sin(t * 0.8 + m.phase) * 0.08;
      m.mesh.material.opacity = 0.18 + Math.sin(t * 0.6 + m.phase) * 0.05;
    });
  }
  if (anim.birds) {
    anim.birds.forEach((b) => {
      const scare = b.scare;
      const r = b.radius + scare * 10;
      const a = t * b.speed + b.phase + scare * 2;
      b.obj.position.set(Math.cos(a) * r, b.height + Math.sin(t * 1.4 + b.phase) * 1.2 + scare * 6, Math.sin(a) * r - 4);
      b.obj.rotation.y = -a;
      const flap = Math.sin(t * 10 + b.phase) * 0.5;
      b.wingL.rotation.z = 0.3 + flap;
      b.wingR.rotation.z = -0.3 - flap;
    });
  }
}
