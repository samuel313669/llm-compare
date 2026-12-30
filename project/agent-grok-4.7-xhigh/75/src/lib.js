import * as THREE from 'three';

export const BASE = 24;
export const HALF = 12;
export const CELL = 8;
export const H_STUDIO = 0.54;
export const H_TERRACE = 2.18;
export const POND = { x: 0.15, z: 8.55, r: 3.95, waterY: 0.18 };

export const camPosUniform = { value: new THREE.Vector3() };
export const timeUniform = { value: 0 };
export const windUniform = { value: 0 };
export const cloudUniform = { value: 1 };

const toonMats = [];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rand = mulberry32(20261221);

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function canvasTexture(draw, w = 256, h = 256, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function noiseFill(ctx, w, h, base, variance, alpha = 1) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * variance;
    d[i] = clamp(base[0] + n, 0, 255);
    d[i + 1] = clamp(base[1] + n, 0, 255);
    d[i + 2] = clamp(base[2] + n, 0, 255);
    d[i + 3] = 255 * alpha;
  }
  ctx.putImageData(img, 0, 0);
}

export const tex = {};

export function initTextures() {
  tex.wood = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [78, 48, 32], 18);
    ctx.globalAlpha = 0.28;
    for (let y = 0; y < h; y += 3) {
      ctx.strokeStyle = y % 9 === 0 ? '#3a2418' : '#6a432c';
      ctx.beginPath();
      ctx.moveTo(0, y + Math.sin(y * 0.2) * 2);
      ctx.bezierCurveTo(w * 0.3, y + 4, w * 0.7, y - 3, w, y + 1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 256, 256, 2);

  tex.engawa = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [112, 74, 46], 12);
    ctx.strokeStyle = 'rgba(60,36,22,0.35)';
    for (let x = 0; x < w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,230,180,0.18)');
    g.addColorStop(1, 'rgba(80,40,20,0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, 256, 256, 3);

  tex.tatami = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#cbb57a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(120,96,48,0.35)';
    for (let y = 0; y < h; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#6d7a3c';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, w - 12, h - 12);
  }, 256, 256, 1);

  tex.washi = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [244, 232, 206], 10);
    ctx.strokeStyle = 'rgba(160,130,90,0.18)';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, Math.random() * h);
      ctx.lineTo(Math.random() * w, Math.random() * h);
      ctx.stroke();
    }
  });

  tex.tile = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#3a3d44';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 18) {
      for (let x = 0; x < w; x += 22) {
        const ox = (y / 18) % 2 === 0 ? 0 : 11;
        ctx.fillStyle = `rgb(${48 + Math.random() * 18},${50 + Math.random() * 16},${58 + Math.random() * 16})`;
        ctx.beginPath();
        ctx.ellipse(x + ox + 11, y + 9, 12, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(180,190,210,0.18)';
        ctx.fillRect(x + ox + 4, y + 4, 8, 2);
      }
    }
  }, 256, 256, 3);

  tex.moss = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [62, 102, 52], 22);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = `rgba(${40 + Math.random() * 50},${90 + Math.random() * 70},${30 + Math.random() * 30},0.35)`;
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 256, 256, 6);

  tex.sand = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [226, 216, 196], 10);
    ctx.strokeStyle = 'rgba(170,158,136,0.55)';
    ctx.lineWidth = 2;
    for (let r = 12; r < 120; r += 10) {
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let y = 8; y < h; y += 9) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + 2);
      ctx.stroke();
    }
  }, 256, 256, 1);

  tex.stone = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [128, 124, 118], 20);
    ctx.strokeStyle = 'rgba(70,80,60,0.35)';
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, Math.random() * h);
      ctx.lineTo(Math.random() * w, Math.random() * h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(70,110,60,0.25)';
    for (let i = 0; i < 20; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 256, 256, 2);

  tex.soil = canvasTexture((ctx, w, h) => {
    const bands = [
      [0, 0.12, [92, 62, 36]],
      [0.12, 0.38, [122, 82, 48]],
      [0.38, 0.68, [96, 70, 48]],
      [0.68, 1, [78, 74, 70]],
    ];
    for (const [a, b, col] of bands) {
      ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
      ctx.fillRect(0, a * h, w, (b - a) * h + 1);
    }
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(50,40,30,${0.15 + Math.random() * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, h * 0.7 + Math.random() * h * 0.28, 4 + Math.random() * 10, 3 + Math.random() * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c45a28';
    for (let i = 0; i < 30; i++) ctx.fillRect(Math.random() * w, Math.random() * h * 0.1, 6, 2);
  }, 512, 256, 1);

  tex.tart = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [214, 154, 64], 16);
    ctx.fillStyle = 'rgba(160,90,30,0.25)';
    for (let i = 0; i < 60; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 256, 256, 2);

  tex.plaster = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [236, 230, 218], 8);
  });

  tex.vermilion = canvasTexture((ctx, w, h) => {
    noiseFill(ctx, w, h, [196, 48, 38], 14);
    ctx.fillStyle = 'rgba(90,30,24,0.18)';
    for (let i = 0; i < 25; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 10, 3);
  });

  tex.starMap = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#1b2744';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4e7b0';
    for (let i = 0; i < 80; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 1.6 + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(180,210,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(40, 80);
    ctx.lineTo(90, 50);
    ctx.lineTo(140, 90);
    ctx.lineTo(120, 150);
    ctx.stroke();
    ctx.fillStyle = '#dfe9ff';
    ctx.font = '18px serif';
    ctx.fillText('星図', 16, 28);
  }, 256, 256, 1);

  tex.painting = canvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9ec4e4');
    g.addColorStop(0.45, '#f0c48a');
    g.addColorStop(1, '#6f8f4e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c43a2e';
    ctx.fillRect(w * 0.62, h * 0.38, 10, h * 0.28);
    ctx.fillRect(w * 0.78, h * 0.38, 10, h * 0.28);
    ctx.fillRect(w * 0.58, h * 0.36, w * 0.34, 10);
    ctx.fillStyle = '#d45a2a';
    ctx.beginPath();
    ctx.arc(w * 0.28, h * 0.42, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d6ea8';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.78, 70, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }, 256, 256, 1);

  tex.glass = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = 'rgba(190,220,230,0.18)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(70,50,36,0.85)';
    ctx.lineWidth = 6;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo((i * w) / 4, 0);
      ctx.lineTo((i * w) / 4, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (i * h) / 4);
      ctx.lineTo(w, (i * h) / 4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(12, 12, 40, h - 24);
  }, 256, 256, 1);

  tex.gradient = (() => {
    const data = new Uint8Array([
      92, 78, 118, 255,
      148, 128, 132, 255,
      214, 188, 160, 255,
      255, 244, 220, 255,
    ]);
    const t = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    t.minFilter = THREE.NearestFilter;
    t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  })();
}

function patchToon(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCamPos = camPosUniform;
    shader.uniforms.uCloud = cloudUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWNrm;\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWNrm = normalize(mat3(modelMatrix) * objectNormal);
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vWNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #endif
        vWPos = wp.xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWNrm;\nvarying vec3 vWPos;\nuniform vec3 uCamPos;\nuniform float uCloud;')
      .replace('#include <opaque_fragment>', `
        vec3 V = normalize(uCamPos - vWPos);
        float rim = pow(1.0 - max(dot(normalize(vWNrm), V), 0.0), 2.3);
        outgoingLight += rim * vec3(1.0, 0.78, 0.48) * 0.24 * uCloud;
        outgoingLight *= mix(0.72, 1.0, uCloud);
        #include <opaque_fragment>`);
    mat.userData.shader = shader;
  };
  toonMats.push(mat);
  return mat;
}

export function toon(color, extra = {}) {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: extra.gradientMap || tex.gradient,
    map: extra.map || null,
    transparent: extra.transparent || false,
    opacity: extra.opacity ?? 1,
    side: extra.side ?? THREE.FrontSide,
    emissive: extra.emissive ?? 0x000000,
    emissiveIntensity: extra.emissiveIntensity ?? 1,
    alphaTest: extra.alphaTest ?? 0,
    depthWrite: extra.depthWrite ?? true,
  });
  return patchToon(mat);
}

export function basic(color, extra = {}) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: extra.transparent || false,
    opacity: extra.opacity ?? 1,
    side: extra.side ?? THREE.FrontSide,
    map: extra.map || null,
    depthWrite: extra.depthWrite ?? true,
  });
}

export const outlineMat = new THREE.ShaderMaterial({
  uniforms: { uThick: { value: 0.012 } },
  vertexShader: `
    uniform float uThick;
    void main() {
      vec3 p = position + normal * uThick;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `void main(){ gl_FragColor = vec4(0.17,0.12,0.14,1.0); }`,
  side: THREE.BackSide,
});

export function add(parent, obj, x = 0, y = 0, z = 0) {
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}

export function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = !(mat && mat.isShaderMaterial);
  m.receiveShadow = true;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function box(parent, mat, w, h, d, x, y, z) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat, parent, x, y, z);
}

export function cyl(parent, mat, rt, rb, h, x, y, z, seg = 12) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, parent, x, y, z);
}

export function sph(parent, mat, r, x, y, z, seg = 12) {
  return mesh(new THREE.SphereGeometry(r, seg, seg), mat, parent, x, y, z);
}

export function cone(parent, mat, r, h, x, y, z, seg = 10) {
  return mesh(new THREE.ConeGeometry(r, h, seg), mat, parent, x, y, z);
}

export function outlineObject(root, thick = 0.016) {
  const clones = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noOutline || o.material === outlineMat) return;
    if (o.material && o.material.transparent && o.material.opacity < 0.95) return;
    if (!o.geometry || !o.geometry.attributes.normal) return;
    clones.push(o);
  });
  for (const o of clones) {
    const ol = new THREE.Mesh(o.geometry, outlineMat);
    ol.userData.noOutline = true;
    ol.scale.setScalar(1);
    ol.position.copy(o.position);
    ol.quaternion.copy(o.quaternion);
    ol.scale.copy(o.scale);
    o.parent.add(ol);
  }
}

export function mapleLeafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.5);
  s.bezierCurveTo(0.12, 0.42, 0.18, 0.55, 0.08, 0.62);
  s.bezierCurveTo(0.28, 0.7, 0.42, 0.52, 0.22, 0.38);
  s.bezierCurveTo(0.48, 0.32, 0.5, 0.08, 0.22, 0.12);
  s.bezierCurveTo(0.3, -0.08, 0.12, -0.18, 0.04, -0.02);
  s.lineTo(0.03, -0.42);
  s.lineTo(-0.03, -0.42);
  s.lineTo(-0.04, -0.02);
  s.bezierCurveTo(-0.12, -0.18, -0.3, -0.08, -0.22, 0.12);
  s.bezierCurveTo(-0.5, 0.08, -0.48, 0.32, -0.22, 0.38);
  s.bezierCurveTo(-0.42, 0.52, -0.28, 0.7, -0.08, 0.62);
  s.bezierCurveTo(-0.18, 0.55, -0.12, 0.42, 0, 0.5);
  const g = new THREE.ShapeGeometry(s, 6);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function ginkgoLeafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42);
  s.quadraticCurveTo(0.08, -0.1, 0.46, 0.08);
  s.quadraticCurveTo(0.5, 0.28, 0.18, 0.42);
  s.quadraticCurveTo(0.04, 0.28, 0, 0.34);
  s.quadraticCurveTo(-0.04, 0.28, -0.18, 0.42);
  s.quadraticCurveTo(-0.5, 0.28, -0.46, 0.08);
  s.quadraticCurveTo(-0.08, -0.1, 0, -0.42);
  const g = new THREE.ShapeGeometry(s, 8);
  g.rotateX(-Math.PI / 2);
  return g;
}

export function makeWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: timeUniform,
      uWind: windUniform,
      uCloud: cloudUniform,
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWind;
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 3.2 + uTime * 0.8) * 0.015 + sin(p.z * 2.6 - uTime * 0.6) * 0.012;
        p.y += uWind * 0.01 * sin(p.x * 8.0 + uTime * 3.0);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uCloud;
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        float w = sin(vW.x * 4.0 + uTime * 0.7) + sin(vW.z * 3.4 - uTime * 0.55);
        vec3 deep = vec3(0.18, 0.46, 0.74);
        vec3 lite = vec3(0.52, 0.82, 0.94);
        vec3 col = mix(deep, lite, 0.48 + 0.08 * w);
        col = floor(col * 6.0 + 0.5) / 6.0;
        float spark = step(0.86, fract(sin(dot(vUv * 40.0, vec2(12.1, 7.3)) + uTime) * 43758.5));
        col += spark * 0.18 * uCloud;
        gl_FragColor = vec4(col * mix(0.75, 1.0, uCloud), 0.78);
      }`,
  });
}

export function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uCloud: cloudUniform },
    vertexShader: `
      varying vec3 vP;
      void main() {
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uCloud;
      varying vec3 vP;
      void main() {
        float h = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0);
        vec3 low = vec3(0.93, 0.78, 0.58);
        vec3 mid = vec3(0.62, 0.78, 0.92);
        vec3 hi = vec3(0.42, 0.64, 0.88);
        vec3 col = mix(low, mid, smoothstep(0.28, 0.55, h));
        col = mix(col, hi, smoothstep(0.55, 0.95, h));
        col *= mix(0.82, 1.0, uCloud);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export function makeGlowMaterial(color, opacity = 0.55) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: timeUniform,
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
        float pulse = 0.75 + 0.25 * sin(uTime * 1.4);
        gl_FragColor = vec4(uColor, f * uOpacity * pulse);
      }`,
  });
}

export const M = {};

export function initMaterials() {
  initTextures();
  M.wood = toon(0x6a432c, { map: tex.wood });
  M.woodDark = toon(0x3d281c, { map: tex.wood });
  M.engawa = toon(0x8a5a38, { map: tex.engawa });
  M.tatami = toon(0xd2be84, { map: tex.tatami });
  M.washi = toon(0xf3e6cc, { map: tex.washi, emissive: 0x6a5430, emissiveIntensity: 0.18, side: THREE.DoubleSide });
  M.tile = toon(0x3c4048, { map: tex.tile });
  M.moss = toon(0x5d8a45, { map: tex.moss });
  M.sand = toon(0xe4d8c0, { map: tex.sand });
  M.stone = toon(0x8a8680, { map: tex.stone });
  M.soil = toon(0xb08960, { map: tex.soil });
  M.tart = toon(0xd9a24a, { map: tex.tart });
  M.plaster = toon(0xeee6d8, { map: tex.plaster });
  M.vermilion = toon(0xc43a2e, { map: tex.vermilion });
  M.vermilionDeep = toon(0x9a2c24);
  M.black = toon(0x1c1a1c);
  M.gold = toon(0xd4b06a, { emissive: 0x6a4a18, emissiveIntensity: 0.12 });
  M.brass = toon(0xc9a24a, { emissive: 0x5a4010, emissiveIntensity: 0.16 });
  M.white = toon(0xf4efe6);
  M.cream = toon(0xf0e2c4);
  M.leafMaple = toon(0xd24a28, { side: THREE.DoubleSide });
  M.leafMaple2 = toon(0xe07030, { side: THREE.DoubleSide });
  M.leafGinkgo = toon(0xe2c04a, { side: THREE.DoubleSide });
  M.leafGreen = toon(0x3f7a3a, { side: THREE.DoubleSide });
  M.bamboo = toon(0x6a9a48);
  M.cedar = toon(0x2f5a38);
  M.lime = toon(0xc6d84a, { side: THREE.DoubleSide });
  M.water = makeWaterMaterial();
  M.sky = makeSkyMaterial();
  M.glowBlue = makeGlowMaterial(0x7ec8ff, 0.7);
  M.glowGold = makeGlowMaterial(0xffd27a, 0.45);
  M.glass = toon(0xcfe4ee, { map: tex.glass, transparent: true, opacity: 0.38, depthWrite: false });
  M.starMap = toon(0xffffff, { map: tex.starMap });
  M.painting = toon(0xffffff, { map: tex.painting });
  M.petalRed = toon(0xd23a48, { side: THREE.DoubleSide });
  M.petalOrange = toon(0xe07838, { side: THREE.DoubleSide });
  M.petalBlue = toon(0x6a58b8, { side: THREE.DoubleSide });
  M.petalWhite = toon(0xf4efe8, { side: THREE.DoubleSide });
  M.petalYellow = toon(0xe8c84a, { side: THREE.DoubleSide });
  M.petalPurple = toon(0x8a5aaa, { side: THREE.DoubleSide });
  M.koiRed = toon(0xd44538);
  M.koiWhite = toon(0xf2eee6);
  M.koiGold = toon(0xe0b04a);
  M.tin = toon(0xb8c0c4);
  M.paper = toon(0xf7f0e2, { side: THREE.DoubleSide });
  M.felt = toon(0xc42828);
  M.cat = toon(0xd8c4a0);
  M.fox = toon(0xf4f0ea);
  M.copper = toon(0xb56a3a);
}
