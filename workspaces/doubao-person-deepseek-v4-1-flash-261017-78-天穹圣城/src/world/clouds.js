// Cloud sea: animated cloud-surface shader + instanced billboard puffs + cloud-shadow caster.
import * as THREE from 'three';
import { RNG } from '../core/noise.js';
import { SATELLITES, C } from '../core/layout.js';
import { cloudShadowAt, eventPhase } from '../core/schedule.js';

const CLOUD_NOISE = /* glsl */ `
  float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    float a = hash21(i), b = hash21(i+vec2(1.0,0.0)), c = hash21(i+vec2(0.0,1.0)), d = hash21(i+vec2(1.0,1.0));
    return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
  }
  float fbm(vec2 p){
    float s=0.0, a=0.5;
    for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.02 + vec2(13.7, 7.9); a *= 0.5; }
    return s;
  }
`;

export function makePuffLayer({ texture, items, opacity = 1.0, renderOrder = 6, litColor = '#fff6e8', shadeColor = '#a8b6dc' }) {
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  const n = items.length;
  const aPos = new Float32Array(n * 3);
  const aScale = new Float32Array(n * 2);
  const aSeed = new Float32Array(n);
  const aSpeed = new Float32Array(n);
  const aAlpha = new Float32Array(n);
  const aTint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const it = items[i];
    aPos.set(it.pos, i * 3);
    aScale.set(it.scale, i * 2);
    aSeed[i] = it.seed ?? i * 0.37;
    aSpeed[i] = it.speed ?? 1.0;
    aAlpha[i] = it.alpha ?? 1.0;
    const tn = it.tint ?? [1, 1, 1];
    aTint.set(tn, i * 3);
  }
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 3));
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 2));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1));
  geo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(aSpeed, 1));
  geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(aAlpha, 1));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(aTint, 3));
  geo.instanceCount = n;

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uLit: { value: new THREE.Color(litColor) },
      uShade: { value: new THREE.Color(shadeColor) },
      uHorizon: { value: new THREE.Color('#f6dcc0') },
      uDrift: { value: new THREE.Vector2(1.0, 0.25) },
      uAmp: { value: 14.0 },
      uNearFade: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aPos; attribute vec2 aScale; attribute float aSeed; attribute float aSpeed; attribute float aAlpha; attribute vec3 aTint;
      uniform float uTime; uniform vec2 uDrift; uniform float uAmp;
      varying vec2 vUv; varying float vAlpha; varying float vDist; varying vec3 vTint;
      void main(){
        vUv = uv;
        float ph = aSeed * 6.2831;
        vec3 c = aPos;
        // slow drift + gentle bobbing / breathing of the cloud sea
        c.x += sin(uTime * 0.021 * aSpeed + ph) * uAmp + mod(uTime * 0.45 * aSpeed + aSeed * 400.0, 60.0) - 30.0;
        c.z += cos(uTime * 0.017 * aSpeed + ph * 1.7) * uAmp * 0.75;
        c.y += sin(uTime * 0.10 * aSpeed + ph) * 1.1 - 0.6;
        vec4 mv = viewMatrix * vec4(c, 1.0);
        float breathe = 1.0 + 0.045 * sin(uTime * 0.08 * aSpeed + ph * 2.3);
        mv.xy += position.xy * aScale * breathe;
        vDist = length(mv.xyz);
        vAlpha = aAlpha;
        vTint = aTint;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uOpacity; uniform vec3 uLit, uShade, uHorizon;
      varying vec2 vUv; varying float vAlpha; varying float vDist; varying vec3 vTint;
      void main(){
        vec4 t = texture2D(uMap, vUv);
        float a = t.a * uOpacity * vAlpha;
        // soft fade when very close to the camera and in the far haze
        a *= smoothstep(8.0, 42.0, vDist);
        float farF = smoothstep(700.0, 2400.0, vDist);
        a *= 1.0 - farF * 0.75;
        if (a < 0.008) discard;
        vec3 col = t.rgb * vTint * mix(uLit, vec3(1.0), 0.35);
        col = mix(col, uHorizon, farF * 0.7);
        gl_FragColor = vec4(col, a);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  mesh.matrixAutoUpdate = false;
  const update = (t) => {
    mat.uniforms.uTime.value = t;
  };
  return { mesh, mat, update };
}

export function createClouds({ scene, textures, quality }) {
  const group = new THREE.Group();
  group.name = 'clouds';
  scene.add(group);

  // ---------------------------------------------------------------- cloud surface
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uLit: { value: new THREE.Color('#fff3e0') },
      uShade: { value: new THREE.Color('#9faed8') },
      uWarm: { value: new THREE.Color('#ffdfb4') },
      uHorizon: { value: new THREE.Color('#f5dcc2') },
      uSunDir: { value: new THREE.Vector3(...C.sunDir).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uLit, uShade, uWarm, uHorizon, uSunDir;
      varying vec3 vWorld;
      ${CLOUD_NOISE}
      float cloudH(vec2 p, float t){
        vec2 flow = vec2(t * 0.85, t * 0.30);
        float n1 = fbm(p + flow);
        float n2 = fbm(p * 2.25 - flow * 1.5 + n1 * 0.85);
        return n1 * 0.66 + n2 * 0.34;
      }
      void main(){
        vec2 p = vWorld.xz * 0.013;
        float t = uTime * 0.014;
        float h = cloudH(p, t);
        vec2 dirToSun = normalize(vec2(uSunDir.x, uSunDir.z));
        float hx = cloudH(p + dirToSun * 0.14, t);
        float hx2 = cloudH(p - dirToSun * 0.14, t);
        float slope = (hx - hx2);
        float light = clamp(0.52 + (h - 0.5) * 2.4 + slope * 3.2, 0.0, 1.0);
        vec3 col = mix(uShade, uLit, smoothstep(0.12, 0.92, light));
        col = mix(col, uWarm, smoothstep(0.55, 0.95, h) * 0.32);
        // deep troughs slightly violet
        col = mix(col * vec3(0.86, 0.88, 1.02), col, smoothstep(0.25, 0.55, h));
        float dist = length(vWorld.xz - cameraPosition.xz);
        col = mix(col, uHorizon, smoothstep(520.0, 1900.0, dist));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4600, 4600, 1, 1), mat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 2.0;
  sea.receiveShadow = false;
  sea.renderOrder = -5;
  sea.name = 'cloudSea';
  group.add(sea);

  // ---------------------------------------------------------------- puffs
  const rnd = new RNG(424242);
  const buckets = [[], [], []];
  const push = (item) => {
    const b = buckets[Math.floor(rnd.next() * 3) % 3];
    b.push(item);
  };
  const mkScale = (w) => {
    const h = w * rnd.range(0.46, 0.62);
    return [w, h];
  };

  // A) ring around main island base
  for (let i = 0; i < 96; i++) {
    const a = rnd.range(0, Math.PI * 2);
    const r = rnd.range(34, 118);
    const w = rnd.range(24, 50);
    push({
      pos: [Math.sin(a) * r, rnd.range(2.5, 11.5), Math.cos(a) * r],
      scale: mkScale(w),
      seed: rnd.next(),
      speed: rnd.range(0.6, 1.35),
      alpha: rnd.range(0.72, 0.95),
      tint: [rnd.range(0.94, 1.0), rnd.range(0.94, 1.0), rnd.range(0.96, 1.02)],
    });
  }
  // B) around satellites
  for (const s of SATELLITES) {
    for (let i = 0; i < 9; i++) {
      const a = rnd.range(0, Math.PI * 2);
      const r = rnd.range(s.r + 4, s.r + 34);
      const w = rnd.range(20, 38);
      push({
        pos: [s.x + Math.sin(a) * r, rnd.range(2.5, 10), s.z + Math.cos(a) * r],
        scale: mkScale(w),
        seed: rnd.next(),
        speed: rnd.range(0.6, 1.2),
        alpha: rnd.range(0.7, 0.92),
        tint: [0.97, 0.97, 1.0],
      });
    }
  }
  // C) wide mid sea
  for (let i = 0; i < 84; i++) {
    const a = rnd.range(0, Math.PI * 2);
    const r = rnd.range(125, 430);
    const w = rnd.range(42, 100);
    push({
      pos: [Math.sin(a) * r, rnd.range(2, 13), Math.cos(a) * r],
      scale: mkScale(w),
      seed: rnd.next(),
      speed: rnd.range(0.5, 1.0),
      alpha: rnd.range(0.62, 0.88),
      tint: [0.96, 0.96, 1.0],
    });
  }
  // D) horizon bank
  for (let i = 0; i < 54; i++) {
    const a = rnd.range(0, Math.PI * 2);
    const r = rnd.range(450, 1400);
    const w = rnd.range(130, 300);
    push({
      pos: [Math.sin(a) * r, rnd.range(10, 46) + r * 0.012, Math.cos(a) * r],
      scale: mkScale(w),
      seed: rnd.next(),
      speed: rnd.range(0.3, 0.6),
      alpha: rnd.range(0.7, 0.95),
      tint: [0.98, 0.96, 0.98],
    });
  }
  // E) high wisps
  for (let i = 0; i < 14; i++) {
    const a = rnd.range(0, Math.PI * 2);
    const r = rnd.range(120, 460);
    const w = rnd.range(100, 210);
    push({
      pos: [Math.sin(a) * r, rnd.range(140, 290), Math.cos(a) * r],
      scale: [w, w * rnd.range(0.3, 0.42)],
      seed: rnd.next(),
      speed: rnd.range(1.6, 2.6),
      alpha: rnd.range(0.22, 0.4),
      tint: [1.0, 0.98, 0.95],
    });
  }

  const puffLayers = [];
  for (let k = 0; k < 3; k++) {
    const layer = makePuffLayer({
      texture: textures.puffs[k],
      items: buckets[k],
      opacity: 0.95,
      renderOrder: 6 + k,
    });
    group.add(layer.mesh);
    puffLayers.push(layer);
  }

  // ---------------------------------------------------------------- cloud shadow caster (invisible, casts shadow)
  // Soft blob texture via canvas gradient
  const blobCanvas = document.createElement('canvas');
  blobCanvas.width = blobCanvas.height = 128;
  const bctx = blobCanvas.getContext('2d');
  const grd = bctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.8, 'rgba(255,255,255,0.3)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  bctx.fillStyle = grd;
  bctx.fillRect(0, 0, 128, 128);
  const blobTex = new THREE.CanvasTexture(blobCanvas);

  const casterMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const caster = new THREE.Mesh(new THREE.PlaneGeometry(110, 92), casterMat);
  caster.castShadow = true;
  caster.receiveShadow = false;
  caster.frustumCulled = false;
  caster.renderOrder = -20;
  caster.name = 'cloudShadowCaster';
  caster.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    alphaMap: blobTex,
    alphaTest: 0.32,
  });
  group.add(caster);

  const sunDir = new THREE.Vector3(...C.sunDir).normalize();
  const shadowQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), sunDir);
  caster.quaternion.copy(shadowQuat);

  const update = (t) => {
    mat.uniforms.uTime.value = t;
    for (const l of puffLayers) l.update(t);
    const cs = cloudShadowAt(t);
    if (cs) {
      // ground target -> move caster along sun ray up into the sky
      const groundY = 70;
      const h = 180;
      const k = (groundY - 0) / sunDir.y; // param from origin plane
      const px = cs.x + sunDir.x * (h / sunDir.y);
      const py = groundY + h;
      const pz = cs.z + sunDir.z * (h / sunDir.y);
      caster.position.set(px, py, pz);
      caster.visible = true;
      caster.scale.setScalar(0.75 + 0.35 * cs.strength);
    } else {
      caster.visible = false;
      caster.position.set(0, -600, 0);
    }
  };

  return { group, sea, mat, puffLayers, caster, update };
}