/* ==========================================================================
   渲染器、场景与光照
   ========================================================================== */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.setAttribute('aria-hidden', 'true');
dom.stage.appendChild(renderer.domElement);

const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x130c08, 0.02);
const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 90);

const VT = window.VinylTextures || {};
function callTex(name, ...args) {
  try {
    if (typeof VT[name] === 'function') {
      const c = VT[name](...args);
      if (c && c.width > 4 && c.height > 4) return c;
    }
    console.warn(`[AURELIA] texture generator "${name}" unavailable, using fallback`);
  } catch (err) {
    console.warn(`[AURELIA] texture generator "${name}" failed`, err);
  }
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a1b12'; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(230,190,130,.35)'; ctx.lineWidth = 2;
  for (let i = 20; i < 500; i += 18) { ctx.beginPath(); ctx.arc(256, 256, i * 0.48, 0, Math.PI * 2); ctx.stroke(); }
  return c;
}

function makeTex(canvas, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = maxAniso;
  return t;
}

function srgbVec(hex) {
  return new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
}

/* ---------- 程序化贴图 ---------- */
const woodTex = makeTex(callTex('createWoodTexture', { size: 1024 }), { repeat: true });
woodTex.repeat.set(1.55, 1.12);
const tableWoodTex = makeTex(callTex('createWoodTexture', { size: 1024 }), { repeat: true });
tableWoodTex.repeat.set(2.6, 2.6);
const platterTopTex = makeTex(callTex('createPlatterTopTexture', { size: 1024 }));
const brushedTex = makeTex(callTex('createBrushedMetalTexture', { size: 1024, mode: 'linear' }), { repeat: true });
brushedTex.repeat.set(3.2, 1);
const brushedRadialTex = makeTex(callTex('createBrushedMetalTexture', { size: 1024, mode: 'radial' }));
const grooveNormalTex = makeTex(callTex('createGrooveNormalMap', { size: 1024 }), { srgb: false });
const grooveRoughTex = makeTex(callTex('createGrooveRoughnessMap', { size: 1024 }), { srgb: false });
const matCanvasTex = makeTex(callTex('createMatTexture', { size: 1024 }));
const brandTex = makeTex(callTex('createBrandPlate', { width: 1024, height: 180 }));
const glowTex = makeTex(callTex('createGlowTexture', { size: 128 }));
const backgroundTex = makeTex(callTex('createBackgroundTexture', { width: 1600, height: 900 }));
scene.background = backgroundTex;

const labelTextures = {};
for (const variant of ['classic', 'amber', 'cream']) {
  labelTextures[variant] = makeTex(callTex('createAlbumLabel', variant, { size: 1024 }));
}
const sleeveTextures = [0, 1, 2].map((variant) => makeTex(callTex('createSleeveArt', variant)));

/* ---------- 环境反射贴图（暖色摄影棚） ---------- */
function buildEnvironmentTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#2b211a');
  grad.addColorStop(0.45, '#5b4635');
  grad.addColorStop(0.56, '#2c2119');
  grad.addColorStop(1, '#0a0705');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 512);
  function softbox(x, y, w, h, color, alpha) {
    const rg = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h));
    rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = alpha; g.fillStyle = rg;
    g.save(); g.translate(x, y); g.scale(1, h / w); g.translate(-x, -y);
    g.beginPath(); g.arc(x, y, w, 0, Math.PI * 2); g.fill(); g.restore();
    g.globalAlpha = 1;
  }
  softbox(210, 120, 230, 95, '#fff0d8', 0.95);
  softbox(720, 135, 180, 70, '#ffe2bd', 0.72);
  softbox(950, 260, 120, 150, '#a9c2e0', 0.3);
  softbox(60, 300, 160, 60, '#ffb36b', 0.3);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
scene.environment = buildEnvironmentTexture();

/* ---------- 灯光 ---------- */
const hemi = new THREE.HemisphereLight(0xffd6ad, 0x160d08, 0.46);
scene.add(hemi);

const fillDir = new THREE.DirectionalLight(0xa9bcd8, 0.86);
fillDir.position.set(6.5, 7.5, -5.5);
scene.add(fillDir);

const frontFill = new THREE.DirectionalLight(0xffd8b0, 0.55);
frontFill.position.set(4.5, 5.0, 8.5);
scene.add(frontFill);

const keyLight = new THREE.SpotLight(0xffb878, 210, 26, 0.64, 0.86, 2);
keyLight.position.set(-3.25, 4.02, -2.68);
keyLight.target.position.set(0.2, 0.85, 0.15);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 0.6;
keyLight.shadow.camera.far = 22;
keyLight.shadow.bias = -0.00035;
keyLight.shadow.normalBias = 0.025;
keyLight.shadow.radius = 3.5;
scene.add(keyLight, keyLight.target);

const frontSpot = new THREE.SpotLight(0xffd3a4, 42, 25, 0.72, 1.0, 2);
frontSpot.position.set(5.2, 5.6, 8.2);
frontSpot.target.position.set(0.2, 1.0, 0.2);
scene.add(frontSpot, frontSpot.target);

const rimSpot = new THREE.SpotLight(0x9fb6e0, 36, 24, 0.7, 1.0, 2);
rimSpot.position.set(5.8, 3.4, -5.6);
rimSpot.target.position.set(0, 1.1, -0.5);
scene.add(rimSpot, rimSpot.target);

/* ==========================================================================
   材质
   ========================================================================== */
const M = {
  walnut: new THREE.MeshPhysicalMaterial({
    map: woodTex, color: 0xffffff, roughness: 0.4, metalness: 0.02,
    clearcoat: 0.38, clearcoatRoughness: 0.28, bumpMap: woodTex, bumpScale: 0.022,
    envMapIntensity: 0.55,
  }),
  tableWood: new THREE.MeshStandardMaterial({ map: tableWoodTex, color: 0x6a4c36, roughness: 0.68, metalness: 0.0 }),
  brass: new THREE.MeshPhysicalMaterial({ color: 0xc89755, metalness: 0.96, roughness: 0.22, clearcoat: 0.34, clearcoatRoughness: 0.2, envMapIntensity: 1.22 }),
  brassBright: new THREE.MeshPhysicalMaterial({ color: 0xecc689, metalness: 0.98, roughness: 0.15, clearcoat: 0.3, clearcoatRoughness: 0.14, envMapIntensity: 1.35 }),
  brassDark: new THREE.MeshPhysicalMaterial({ color: 0x8d6336, metalness: 0.9, roughness: 0.33, envMapIntensity: 0.95 }),
  steel: new THREE.MeshPhysicalMaterial({ color: 0xdad5cb, metalness: 1.0, roughness: 0.15, clearcoat: 0.2, clearcoatRoughness: 0.1, envMapIntensity: 1.45 }),
  gunmetal: new THREE.MeshPhysicalMaterial({ color: 0x2a2829, metalness: 0.86, roughness: 0.26, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 1.0 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x131214, metalness: 0.78, roughness: 0.36, envMapIntensity: 0.9 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0a0908, metalness: 0.0, roughness: 0.92 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf2e7d4, metalness: 0.0, roughness: 0.65 }),
  felt: new THREE.MeshStandardMaterial({ map: matCanvasTex, color: 0x9b8b76, metalness: 0.0, roughness: 0.96 }),
  platterSide: new THREE.MeshPhysicalMaterial({ map: brushedTex, color: 0xe0dcd4, metalness: 0.94, roughness: 0.27, clearcoat: 0.22, clearcoatRoughness: 0.24, envMapIntensity: 1.25 }),
  platterTop: new THREE.MeshPhysicalMaterial({ map: platterTopTex, color: 0xffffff, metalness: 0.72, roughness: 0.33, clearcoat: 0.18, clearcoatRoughness: 0.3, envMapIntensity: 1.15 }),
};

/* ==========================================================================
   模型：底座、脚垫、转盘、唱片
   ========================================================================== */
const model = new THREE.Group();
model.name = 'turntable-model';
scene.add(model);

/* ---------- 聆听桌面与皮垫 ---------- */
const table = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.6, 0.46, 96), M.tableWood);
table.position.y = -0.25;
table.receiveShadow = true;
table.name = 'listening-table';
scene.add(table);

const matSlab = new THREE.Mesh(new THREE.CylinderGeometry(6.85, 6.98, 0.024, 96), new THREE.MeshStandardMaterial({ map: matCanvasTex, color: 0x6f6252, roughness: 0.95, metalness: 0.0 }));
matSlab.position.y = -0.008;
matSlab.receiveShadow = true;
matSlab.name = 'listening-mat';
scene.add(matSlab);
const matStitch = new THREE.Mesh(new THREE.TorusGeometry(6.7, 0.024, 6, 120), new THREE.MeshStandardMaterial({ color: 0xa5865c, roughness: 0.7, metalness: 0.25 }));
matStitch.rotation.x = Math.PI / 2;
matStitch.position.y = 0.006;
scene.add(matStitch);

/* ---------- 胡桃木机身 ---------- */
const plinth = new THREE.Group();
plinth.name = 'plinth';
model.add(plinth);

const tableFoot = new THREE.Mesh(new RoundedBoxGeometry(9.02, 0.08, 6.02, 4, 0.08), M.darkMetal);
tableFoot.position.set(0, 0.225, 0);
tableFoot.castShadow = true;
tableFoot.receiveShadow = true;
plinth.add(tableFoot);

const body = new THREE.Mesh(new RoundedBoxGeometry(9.4, 0.82, 6.4, 9, 0.17), M.walnut);
body.position.set(0, 0.66, 0);
body.castShadow = true;
body.receiveShadow = true;
body.name = 'walnut-body';
plinth.add(body);

// 顶面黄铜嵌线
const trimMat = M.brassDark;
const trimSpecs = [
  [0, BASE_TOP + 0.005, 2.94, 8.62, 0.016, 0.032],
  [0, BASE_TOP + 0.005, -2.94, 8.62, 0.016, 0.032],
  [-4.31, BASE_TOP + 0.005, 0, 0.032, 0.016, 5.88],
  [4.31, BASE_TOP + 0.005, 0, 0.032, 0.016, 5.88],
  [0, 0.94, 3.202, 8.38, 0.018, 0.018],
  [0, 0.39, 3.202, 8.3, 0.012, 0.014],
];
for (const [x, y, z, w, h, d] of trimSpecs) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  plinth.add(m);
}

// 正面黄铜铭牌
const brandPlate = new THREE.Mesh(
  new THREE.PlaneGeometry(3.35, 0.5),
  new THREE.MeshStandardMaterial({ map: brandTex, transparent: true, roughness: 0.3, metalness: 0.72, envMapIntensity: 1.1 })
);
brandPlate.position.set(-0.55, 0.69, 3.214);
brandPlate.name = 'brand-plate';
plinth.add(brandPlate);
for (const sx of [-2.18, 1.08]) {
  for (const sy of [0.46, 0.92]) {
    const screw = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), M.brassBright);
    screw.position.set(sx, sy, 3.213);
    screw.scale.z = 0.5;
    plinth.add(screw);
  }
}

// 四个金属防震脚垫
const footPositions = [
  [-3.9, -2.32], [3.9, -2.32], [-3.9, 2.32], [3.9, 2.32],
];
footPositions.forEach(([x, z], i) => {
  const foot = new THREE.Group();
  foot.name = `isolating-foot-${i + 1}`;
  foot.position.set(x, 0, z);
  const rubber = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.065, 40), M.rubber);
  rubber.position.y = 0.033;
  const damper = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 10, 36), M.rubber);
  damper.rotation.x = Math.PI / 2;
  damper.position.y = 0.1;
  const metal = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.15, 40), M.steel);
  metal.position.y = 0.15;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.028, 40), M.brass);
  cap.position.y = 0.238;
  const capTop = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.015, 8, 36), M.steel);
  capTop.rotation.x = Math.PI / 2;
  capTop.position.y = 0.253;
  for (const p of [rubber, damper, metal, cap, capTop]) {
    p.castShadow = true; p.receiveShadow = true; foot.add(p);
  }
  plinth.add(foot);
});

/* ---------- 转盘 ---------- */
const bearing = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.075, 48), M.gunmetal);
bearing.position.set(PLATTER_CENTER.x, BASE_TOP + 0.025, PLATTER_CENTER.z);
bearing.castShadow = true;
bearing.receiveShadow = true;
plinth.add(bearing);
const bearingRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.035, 10, 48), M.brassDark);
bearingRing.rotation.x = Math.PI / 2;
bearingRing.position.set(PLATTER_CENTER.x, BASE_TOP + 0.064, PLATTER_CENTER.z);
plinth.add(bearingRing);

const platterSpinner = new THREE.Group();
platterSpinner.name = 'platter';
platterSpinner.position.set(PLATTER_CENTER.x, 0, PLATTER_CENTER.z);
model.add(platterSpinner);

const platterSide = new THREE.Mesh(
  new THREE.CylinderGeometry(PLATTER_RADIUS, PLATTER_RADIUS + 0.012, PLATTER_H, 128, 1, true),
  M.platterSide
);
platterSide.position.y = PLATTER_Y + PLATTER_H / 2;
platterSide.castShadow = true;
platterSide.receiveShadow = true;
platterSide.name = 'platter-rim';
platterSpinner.add(platterSide);

const platterTop = new THREE.Mesh(new THREE.CircleGeometry(PLATTER_RADIUS, 128), M.platterTop);
platterTop.rotation.x = -Math.PI / 2;
platterTop.position.y = PLATTER_TOP + 0.0025;
platterTop.receiveShadow = true;
platterTop.name = 'platter-strobe-top';
platterSpinner.add(platterTop);

const platterEdge = new THREE.Mesh(new THREE.TorusGeometry(PLATTER_RADIUS - 0.002, 0.018, 10, 128), M.steel);
platterEdge.rotation.x = Math.PI / 2;
platterEdge.position.y = PLATTER_TOP + 0.001;
platterEdge.castShadow = true;
platterSpinner.add(platterEdge);

const platterBottomEdge = new THREE.Mesh(new THREE.TorusGeometry(PLATTER_RADIUS + 0.01, 0.016, 8, 128), M.gunmetal);
platterBottomEdge.rotation.x = Math.PI / 2;
platterBottomEdge.position.y = PLATTER_Y + 0.003;
platterSpinner.add(platterBottomEdge);

const slipMat = new THREE.Mesh(new THREE.CircleGeometry(RECORD_RADIUS + 0.055, 96), M.felt);
slipMat.rotation.x = -Math.PI / 2;
slipMat.position.y = PLATTER_TOP + 0.009;
slipMat.receiveShadow = true;
slipMat.name = 'felt-slipmat';
platterSpinner.add(slipMat);

/* ---------- 黑胶唱片 ---------- */
const recordGroup = new THREE.Group();
recordGroup.name = 'vinyl-record';
platterSpinner.add(recordGroup);

const recordTopMat = new THREE.MeshPhysicalMaterial({
  color: ALBUMS.classic.base,
  roughness: ALBUMS.classic.roughness,
  metalness: ALBUMS.classic.metalness,
  clearcoat: ALBUMS.classic.clearcoat,
  clearcoatRoughness: ALBUMS.classic.clearcoatRoughness,
  normalMap: grooveNormalTex,
  normalScale: new THREE.Vector2(ALBUMS.classic.normalScale, ALBUMS.classic.normalScale),
  roughnessMap: grooveRoughTex,
  envMapIntensity: 1.45,
  transparent: false,
  opacity: 1,
});
const recordEdgeMat = new THREE.MeshPhysicalMaterial({
  color: ALBUMS.classic.edge,
  roughness: 0.3,
  metalness: 0.38,
  clearcoat: 0.82,
  clearcoatRoughness: 0.16,
  envMapIntensity: 1.25,
  transparent: false,
  opacity: 1,
});

const recordEdge = new THREE.Mesh(
  new THREE.CylinderGeometry(RECORD_RADIUS, RECORD_RADIUS, RECORD_THICKNESS, 128, 1, true),
  recordEdgeMat
);
recordEdge.position.y = RECORD_BOTTOM + RECORD_THICKNESS / 2;
recordEdge.castShadow = true;
recordEdge.receiveShadow = true;
recordEdge.name = 'record-edge';
recordGroup.add(recordEdge);

const recordRimTop = new THREE.Mesh(new THREE.TorusGeometry(RECORD_RADIUS - 0.006, 0.012, 8, 128), recordEdgeMat);
recordRimTop.rotation.x = Math.PI / 2;
recordRimTop.position.y = RECORD_TOP - 0.003;
recordGroup.add(recordRimTop);

const recordBottom = new THREE.Mesh(new THREE.CircleGeometry(RECORD_RADIUS, 128), recordEdgeMat);
recordBottom.rotation.x = Math.PI / 2;
recordBottom.position.y = RECORD_BOTTOM + 0.001;
recordGroup.add(recordBottom);

const recordTop = new THREE.Mesh(new THREE.CircleGeometry(RECORD_RADIUS, 128), recordTopMat);
recordTop.rotation.x = -Math.PI / 2;
recordTop.position.y = RECORD_TOP;
recordTop.receiveShadow = true;
recordTop.name = 'record-surface';
recordGroup.add(recordTop);

// 蝴蝶状反光流光：叠加在法线纹路上的 Shader
const glowUniforms = {
  uHighlight: { value: srgbVec(ALBUMS.classic.overlay) },
  uSecondary: { value: srgbVec(ALBUMS.classic.secondary) },
  uCamPos: { value: new THREE.Vector3() },
  uLightPos: { value: PICKUP_LIGHT.clone() },
  uIntensity: { value: ALBUMS.classic.overlayIntensity },
  uTime: { value: 0 },
};
const butterflyMat = new THREE.ShaderMaterial({
  uniforms: glowUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    varying vec2 vLocal;
    varying vec3 vWorld;
    void main() {
      vLocal = position.xy;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vLocal;
    varying vec3 vWorld;
    uniform vec3 uHighlight;
    uniform vec3 uSecondary;
    uniform vec3 uCamPos;
    uniform vec3 uLightPos;
    uniform float uIntensity;
    uniform float uTime;

    void main() {
      vec2 p = vLocal;
      float r = length(p);
      const float R = ${RECORD_RADIUS.toFixed(2)};
      // 音槽纹路使用唱片局部坐标（随唱片旋转）；高光方向使用世界坐标（始终朝向视线与灯）
      vec2 groovePoint = p;
      vec2 radial = normalize(vWorld.xz - vec2(${PLATTER_CENTER.x.toFixed(2)}, ${PLATTER_CENTER.z.toFixed(2)}) + vec2(0.00001));

      vec2 toCam = normalize(uCamPos.xz - vWorld.xz);
      // 高光双翼轴取视线水平垂线，从任意 360° 观赏都呈现清晰的蝴蝶结
      vec2 hv = normalize(vec2(-toCam.y, toCam.x) + vec2(0.14, 0.0));
      float align = abs(dot(radial, hv));

      // 蝴蝶双翼：宽扇面 + 锐利光核
      float fan = pow(align, 2.15);
      float core = pow(align, 13.0);
      float wing = fan * 0.46 + core * 0.86;

      // 第二组错位柔翼，增加流光层次
      float a2 = 0.82;
      vec2 hv2 = vec2(hv.x * cos(a2) - hv.y * sin(a2), hv.x * sin(a2) + hv.y * cos(a2));
      float align2 = abs(dot(radial, hv2));
      float wing2 = pow(align2, 4.2);

      float ringR = length(groovePoint);
      float angle = atan(groovePoint.y, groovePoint.x);
      // 细密同心音槽 + 旋转时流动的局部磨损
      float grooves = 0.76 + 0.24 * sin(ringR * 300.0 + 0.75 * sin(angle * 7.0 + ringR * 2.0));
      float fine = 0.87 + 0.13 * sin(ringR * 860.0 + angle * 3.0 + uTime * 0.45);
      float defects = 0.9 + 0.1 * sin(angle * 23.0 + ringR * 17.0) * sin(angle * 5.0 - ringR * 11.0);

      float edge = smoothstep(R, R * 0.94, r) * smoothstep(0.0, 0.08, R - r);
      float inner = smoothstep(0.0, 0.22, r);
      float radialWeight = mix(0.56, 1.0, smoothstep(0.35, R, r));
      float shade = 0.85 + 0.15 * smoothstep(0.0, 1.1, abs(dot(radial, vec2(-0.4, 0.9))) + 0.4);

      float intensity = (wing * 0.72 + wing2 * 0.24) * grooves * fine * defects * edge * inner * radialWeight * shade;

      // 少量真实灰尘闪点
      vec2 cell = floor(p * 190.0);
      float dust = step(0.9972, fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453));
      float dustRing = step(0.16, r / R) * edge;

      vec3 col = uHighlight * (wing * 1.05 + dust * dustRing * 0.5)
               + uSecondary * (wing2 * 0.38 + core * 0.32);
      gl_FragColor = vec4(col * intensity * uIntensity + uHighlight * dust * dustRing * 0.34 * uIntensity, 1.0);
    }
  `,
});
const butterflyOverlay = new THREE.Mesh(new THREE.CircleGeometry(RECORD_RADIUS, 128), butterflyMat);
butterflyOverlay.rotation.x = -Math.PI / 2;
butterflyOverlay.position.y = RECORD_TOP + 0.0018;
butterflyOverlay.renderOrder = 4;
butterflyOverlay.name = 'record-butterfly-highlight';
recordGroup.add(butterflyOverlay);

// 少量环形底纹高光（非叠加，增加塑料质感）
const recordSheenMat = new THREE.MeshBasicMaterial({
  map: grooveRoughTex, transparent: true, opacity: 0.1, color: 0xffdeb0,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
// 粗糙度贴图可能为不透明灰度，改为用极低透明度只作细腻层次，不影响主体
recordSheenMat.opacity = 0.04;
const recordSheen = new THREE.Mesh(new THREE.CircleGeometry(RECORD_RADIUS * 0.98, 96), recordSheenMat);
recordSheen.rotation.x = -Math.PI / 2;
recordSheen.position.y = RECORD_TOP + 0.001;
recordSheen.renderOrder = 3;
recordGroup.add(recordSheen);

const labelMat = new THREE.MeshStandardMaterial({
  map: labelTextures.classic,
  roughness: 0.76,
  metalness: 0.0,
  envMapIntensity: 0.55,
});
const recordLabel = new THREE.Mesh(new THREE.CircleGeometry(LABEL_RADIUS, 96), labelMat);
recordLabel.rotation.x = -Math.PI / 2;
recordLabel.position.y = RECORD_TOP + 0.0048;
recordLabel.receiveShadow = true;
recordLabel.name = 'record-label';
recordLabel.renderOrder = 5;
recordGroup.add(recordLabel);

const labelRingMat = new THREE.MeshStandardMaterial({ color: ALBUMS.classic.ring, roughness: 0.5, metalness: 0.35 });
const labelRing = new THREE.Mesh(new THREE.TorusGeometry(LABEL_RADIUS + 0.016, 0.014, 8, 96), labelRingMat);
labelRing.rotation.x = Math.PI / 2;
labelRing.position.y = RECORD_TOP + 0.003;
recordGroup.add(labelRing);

const labelOuterHairline = new THREE.Mesh(new THREE.TorusGeometry(LABEL_RADIUS + 0.075, 0.006, 6, 96), M.brassDark);
labelOuterHairline.rotation.x = Math.PI / 2;
labelOuterHairline.position.y = RECORD_TOP + 0.0015;
recordGroup.add(labelOuterHairline);

// 中心轴（静止）
const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.36, 24), M.steel);
spindle.position.set(PLATTER_CENTER.x, RECORD_TOP + 0.085, PLATTER_CENTER.z);
spindle.castShadow = true;
spindle.name = 'spindle';
model.add(spindle);
const spindleCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 12), M.steel);
spindleCap.position.set(PLATTER_CENTER.x, RECORD_TOP + 0.266, PLATTER_CENTER.z);
model.add(spindleCap);

/* ==========================================================================
   联动机械唱臂
   ========================================================================== */
const tonearmStatic = new THREE.Group();
tonearmStatic.name = 'tonearm-static';
model.add(tonearmStatic);

// 轴承底座
const armFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.57, 0.075, 44), M.gunmetal);
armFlange.position.set(ARM_PIVOT.x, BASE_TOP + 0.038, ARM_PIVOT.z);
armFlange.castShadow = true; armFlange.receiveShadow = true;
tonearmStatic.add(armFlange);
const armFlangeRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.03, 10, 44), M.brass);
armFlangeRing.rotation.x = Math.PI / 2;
armFlangeRing.position.set(ARM_PIVOT.x, BASE_TOP + 0.078, ARM_PIVOT.z);
tonearmStatic.add(armFlangeRing);
const armPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.23, 0.42, 36), M.gunmetal);
armPillar.position.set(ARM_PIVOT.x, BASE_TOP + 0.07 + 0.21, ARM_PIVOT.z);
armPillar.castShadow = true;
tonearmStatic.add(armPillar);
const pillarCollar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 10, 36), M.brassDark);
pillarCollar.rotation.x = Math.PI / 2;
pillarCollar.position.set(ARM_PIVOT.x, 1.555, ARM_PIVOT.z);
tonearmStatic.add(pillarCollar);
const gimbal = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.15, 32), M.darkMetal);
gimbal.position.set(ARM_PIVOT.x, 1.585, ARM_PIVOT.z);
gimbal.castShadow = true;
tonearmStatic.add(gimbal);
const gimbalRing = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.025, 10, 40), M.steel);
gimbalRing.rotation.y = Math.PI / 2;
gimbalRing.position.set(ARM_PIVOT.x, ARM_PIVOT.y, ARM_PIVOT.z);
tonearmStatic.add(gimbalRing);

// 抗滑调节旋钮
const antiSkate = new THREE.Group();
antiSkate.position.set(ARM_PIVOT.x - 0.08, BASE_TOP + 0.06, ARM_PIVOT.z + 0.44);
const antiBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.055, 28), M.gunmetal);
antiBase.position.y = 0.028;
const antiDial = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.075, 28), M.brass);
antiDial.position.y = 0.09;
const antiMark = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.01, 0.07), M.darkMetal);
antiMark.position.set(0, 0.132, 0.03);
antiSkate.add(antiBase, antiDial, antiMark);
antiSkate.traverse((o) => { if (o.isMesh) o.castShadow = true; });
tonearmStatic.add(antiSkate);

// 升降杆
const cueBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.145, 0.065, 28), M.gunmetal);
cueBase.position.set(ARM_PIVOT.x - 0.44, BASE_TOP + 0.034, ARM_PIVOT.z + 0.47);
cueBase.castShadow = true;
tonearmStatic.add(cueBase);
const cueLever = new THREE.Group();
cueLever.name = 'cue-lever';
cueLever.position.set(ARM_PIVOT.x - 0.44, BASE_TOP + 0.07, ARM_PIVOT.z + 0.47);
const cueStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.16, 14), M.steel);
cueStem.rotation.z = -1.05;
cueStem.position.set(-0.07, 0.045, 0);
const cueGrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.1, 6, 14), M.brass);
cueGrip.rotation.z = -1.05;
cueGrip.position.set(-0.18, 0.06, 0);
cueLever.add(cueStem, cueGrip);
cueLever.traverse((o) => { if (o.isMesh) o.castShadow = true; });
tonearmStatic.add(cueLever);

// 唱臂支架（对齐静止位置）
const REST_LOCAL_X = 3.12;
const REST_LOCAL_Z = 0.135;
const restTubeCenterY = ARM_PIVOT.y + ARM_PITCH_DOWN * REST_LOCAL_X;
const restSaddleTop = restTubeCenterY - 0.05;
const restGroup = new THREE.Group();
restGroup.name = 'arm-rest';
restGroup.position.set(ARM_PIVOT.x, 0, ARM_PIVOT.z);
restGroup.rotation.y = ARM_REST_YAW;
const restBase = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.075, 28), M.gunmetal);
restBase.position.set(REST_LOCAL_X, BASE_TOP + 0.04, REST_LOCAL_Z);
const restPost = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.055, restSaddleTop - 0.05 - BASE_TOP, 20), M.steel);
restPost.position.set(REST_LOCAL_X, (restSaddleTop - 0.05 + BASE_TOP) / 2, REST_LOCAL_Z);
const restSaddle = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.05, 0.17, 3, 0.022), M.rubber);
restSaddle.position.set(REST_LOCAL_X, restSaddleTop - 0.025, REST_LOCAL_Z);
for (const side of [-1, 1]) {
  const prong = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.13, 0.035, 2, 0.014), M.gunmetal);
  prong.position.set(REST_LOCAL_X, restSaddleTop + 0.055, REST_LOCAL_Z + side * 0.088);
  prong.rotation.x = side * 0.3;
  restGroup.add(prong);
}
restBase.castShadow = true; restPost.castShadow = true; restSaddle.castShadow = true;
restGroup.add(restBase, restPost, restSaddle);
tonearmStatic.add(restGroup);

// 运动唱臂：水平旋转（yaw）+ 俯仰（pitch）
const armYaw = new THREE.Group();
armYaw.name = 'tonearm';
armYaw.position.copy(ARM_PIVOT);
armYaw.rotation.y = ARM_REST_YAW;
model.add(armYaw);

const armPitch = new THREE.Group();
armPitch.name = 'tonearm-pitch';
armYaw.add(armPitch);
armPitch.rotation.z = ARM_PITCH_DOWN;

const armInnerBearing = new THREE.Mesh(new THREE.SphereGeometry(0.155, 28, 20), M.darkMetal);
armInnerBearing.scale.set(1.0, 0.92, 1.15);
armPitch.add(armInnerBearing);

// 配重轴与配重锤
const cwShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.52, 20), M.steel);
cwShaft.rotation.z = Math.PI / 2;
cwShaft.position.set(-0.42, 0, 0);
armPitch.add(cwShaft);
const cwWeight = new THREE.Group();
cwWeight.position.set(-0.7, 0, 0);
const cwBody = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.46, 40), M.gunmetal);
cwBody.rotation.z = Math.PI / 2;
const cwRingA = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.018, 8, 40), M.brass);
cwRingA.rotation.y = Math.PI / 2; cwRingA.position.x = -0.19;
const cwRingB = cwRingA.clone(); cwRingB.position.x = 0.19;
const cwDial = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 28), M.brass);
cwDial.rotation.z = Math.PI / 2; cwDial.position.x = -0.265;
const cwMark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.018, 0.11), M.darkMetal);
cwMark.position.set(-0.304, 0.04, 0.035);
cwWeight.add(cwBody, cwRingA, cwRingB, cwDial, cwMark);
armPitch.add(cwWeight);
const cwEndCap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 16), M.brassBright);
cwEndCap.rotation.z = Math.PI / 2;
cwEndCap.position.set(-0.985, 0, 0);
armPitch.add(cwEndCap);

// S 形抛光金属臂管
const armCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.22, 0, 0),
  new THREE.Vector3(0.76, 0, -0.18),
  new THREE.Vector3(1.42, 0, -0.21),
  new THREE.Vector3(2.04, 0, -0.07),
  new THREE.Vector3(2.62, 0, 0.115),
  new THREE.Vector3(3.12, 0, 0.16),
  new THREE.Vector3(3.46, 0, 0.1),
], false, 'catmullrom', 0.5);
const armTube = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 150, 0.049, 16, false), M.steel);
armTube.name = 's-shaped-arm-tube';
armPitch.add(armTube);
const armJointA = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.12, 20), M.gunmetal);
armJointA.rotation.z = Math.PI / 2;
armJointA.position.set(0.23, 0, 0);
armPitch.add(armJointA);
const armJointB = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 14), M.brassDark);
armJointB.position.set(0.27, 0, 0);
armPitch.add(armJointB);

// 唱头壳、唱头与唱针
const headshell = new THREE.Group();
headshell.name = 'headshell';
headshell.position.set(3.45, -0.015, 0.1);
armPitch.add(headshell);

const connector = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.076, 0.17, 28), M.brass);
connector.rotation.z = Math.PI / 2;
connector.position.set(0.04, 0, 0);
headshell.add(connector);
const connectorRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 28), M.steel);
connectorRing.rotation.y = Math.PI / 2;
connectorRing.position.set(-0.03, 0, 0);
headshell.add(connectorRing);

const shellPlate = new THREE.Mesh(new RoundedBoxGeometry(0.37, 0.068, 0.25, 4, 0.028), M.darkMetal);
shellPlate.position.set(0.26, 0, 0);
headshell.add(shellPlate);
const shellInlay = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.014, 0.03), M.brassBright);
shellInlay.position.set(0.27, 0.043, 0.04);
headshell.add(shellInlay);
const fingerLift = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.03, 0.085, 3, 0.014), M.steel);
fingerLift.position.set(0.37, 0.04, -0.105);
fingerLift.rotation.y = -0.48;
headshell.add(fingerLift);
const shellScrewA = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.015, 14), M.steel);
shellScrewA.position.set(0.19, 0.04, 0.085);
const shellScrewB = shellScrewA.clone(); shellScrewB.position.set(0.33, 0.04, 0.085);
headshell.add(shellScrewA, shellScrewB);

const cartMat = new THREE.MeshPhysicalMaterial({ color: 0x4a1718, metalness: 0.3, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.25, envMapIntensity: 1.1 });
const cartridge = new THREE.Mesh(new RoundedBoxGeometry(0.235, 0.115, 0.155, 3, 0.026), cartMat);
cartridge.position.set(0.245, -0.092, 0);
headshell.add(cartridge);
const cartStripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.16), M.brassBright);
cartStripe.position.set(0.355, -0.088, 0);
headshell.add(cartStripe);
const cartFront = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.056, 0.11, 2, 0.018), M.brassDark);
cartFront.position.set(0.18, -0.145, 0);
headshell.add(cartFront);
const cantilever = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.09, 12), M.steel);
cantilever.position.set(0.178, -0.174, -0.015);
cantilever.rotation.z = 0.19;
headshell.add(cantilever);
const stylusTip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 14), new THREE.MeshBasicMaterial({ color: 0xf7efe0, toneMapped: false }));
stylusTip.rotation.z = Math.PI;
stylusTip.position.set(0.18, -0.198, -0.015);
headshell.add(stylusTip);

armYaw.traverse((o) => {
  if (o.isMesh && o !== armTube) { o.castShadow = true; o.receiveShadow = true; }
});
armTube.castShadow = true;
armTube.receiveShadow = true;

/* ==========================================================================
   机身物理控件：电源/播放拨杆、33⅓/45 转速拨片、音量电位器
   ========================================================================== */
const interactiveMeshes = [];
const controlAnchors = {};
function markControl(group, control, tooltip, anchorLocal) {
  group.userData.control = control;
  group.userData.tooltip = tooltip;
  group.traverse((o) => {
    if (o.isMesh) {
      o.userData.control = control;
      o.userData.tooltip = tooltip;
      interactiveMeshes.push(o);
      if (o.material && o.material.isMeshStandardMaterial && !o.material.transparent) o.castShadow = true;
    }
  });
  const anchor = new THREE.Object3D();
  anchor.position.copy(anchorLocal);
  group.add(anchor);
  controlAnchors[control] = anchor;
}

function makeLabelMaterial(text, opts = {}) {
  const width = opts.width || 512;
  const height = opts.height || 128;
  const canvas = callTex('createControlLabel', text, { width, height, ...opts });
  const tex = makeTex(canvas);
  return new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
}
function addFlatLabel(parent, text, opts, w, h, x, y, z) {
  const mat = makeLabelMaterial(text, opts);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.renderOrder = 8;
  parent.add(mesh);
  return mesh;
}

/* ---------- 1. 电源 / 播放拨杆 ---------- */
const powerControl = new THREE.Group();
powerControl.name = 'power-lever';
powerControl.position.set(2.64, BASE_TOP, 2.53);
model.add(powerControl);

const powerPlate = new THREE.Mesh(new RoundedBoxGeometry(1.08, 0.06, 0.78, 4, 0.045), M.darkMetal);
powerPlate.position.y = 0.03;
powerControl.add(powerPlate);
const powerPlateTrim = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.012, 0.58, 3, 0.035), M.brassDark);
powerPlateTrim.position.set(0, 0.062, 0.02);
powerControl.add(powerPlateTrim);
const powerLabel = addFlatLabel(powerControl, 'POWER  /  PLAY', { width: 512, height: 96, color: '#f4d7a5' }, 0.8, 0.15, 0, 0.0705, -0.23);

const powerSocket = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.07, 32), M.brass);
powerSocket.position.set(0, 0.09, 0.05);
powerControl.add(powerSocket);
const powerSlot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.02, 0.15), M.rubber);
powerSlot.position.set(0, 0.127, 0.05);
powerControl.add(powerSlot);

const powerHandle = new THREE.Group();
powerHandle.name = 'power-handle';
powerHandle.position.set(0, 0.105, 0.05);
const handleBase = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), M.gunmetal);
const handleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.31, 20), M.brassBright);
handleStem.position.y = 0.165;
const handleTip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), M.brassBright);
handleTip.position.y = 0.335;
handleTip.scale.set(1, 0.82, 1);
powerHandle.add(handleBase, handleStem, handleTip);
powerHandle.rotation.x = 0.46;
powerControl.add(powerHandle);

const ledMat = new THREE.MeshStandardMaterial({ color: 0x3b140b, emissive: 0xff6f2d, emissiveIntensity: 0.12, roughness: 0.25, metalness: 0.2 });
const powerLed = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.035, 24), ledMat);
powerLed.position.set(0, 0.075, 0.315);
powerControl.add(powerLed);
const powerLedGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, color: 0xff8b3e, transparent: true, opacity: 0.0,
  blending: THREE.AdditiveBlending, depthWrite: false,
}));
powerLedGlow.position.set(0, 0.13, 0.315);
powerLedGlow.scale.set(0.42, 0.42, 1);
powerControl.add(powerLedGlow);
markControl(powerControl, 'play', '按下拨杆 · 播放 / 暂停', new THREE.Vector3(0, 0.26, 0.05));

/* ---------- 2. 33⅓ / 45 转速拨片 ---------- */
const speedControl = new THREE.Group();
speedControl.name = 'rpm-switch';
speedControl.position.set(3.86, BASE_TOP, 2.53);
model.add(speedControl);

const speedPlate = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.06, 0.78, 4, 0.045), M.darkMetal);
speedPlate.position.y = 0.03;
speedControl.add(speedPlate);
const speedPlateTrim = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.012, 0.58, 3, 0.035), M.brassDark);
speedPlateTrim.position.set(0, 0.062, 0.02);
speedControl.add(speedPlateTrim);
addFlatLabel(speedControl, '33⅓', { width: 256, height: 128, color: '#f4d7a5' }, 0.3, 0.15, -0.29, 0.0705, -0.19);
addFlatLabel(speedControl, '45', { width: 256, height: 128, color: '#f4d7a5' }, 0.24, 0.15, 0.29, 0.0705, -0.19);
const speedSlot = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.026, 0.17, 3, 0.04), M.rubber);
speedSlot.position.set(0, 0.07, 0.06);
speedControl.add(speedSlot);
const speedHandle = new THREE.Group();
speedHandle.name = 'rpm-handle';
speedHandle.position.set(-0.18, 0.086, 0.06);
const speedGrip = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.125, 0.18, 4, 0.05), M.brassBright);
speedGrip.position.y = 0.045;
const speedGripLine = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.012, 0.025), M.darkMetal);
speedGripLine.position.set(0, 0.11, 0.035);
speedHandle.add(speedGrip, speedGripLine);
speedHandle.rotation.y = -0.14;
speedControl.add(speedHandle);

const rpmLed33Mat = new THREE.MeshStandardMaterial({ color: 0x26150c, emissive: 0xffa24b, emissiveIntensity: 1.8, roughness: 0.3 });
const rpmLed45Mat = new THREE.MeshStandardMaterial({ color: 0x26150c, emissive: 0xffa24b, emissiveIntensity: 0.08, roughness: 0.3 });
const rpmLed33 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.025, 20), rpmLed33Mat);
rpmLed33.position.set(-0.29, 0.072, 0.295);
const rpmLed45 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.025, 20), rpmLed45Mat);
rpmLed45.position.set(0.29, 0.072, 0.295);
speedControl.add(rpmLed33, rpmLed45);
markControl(speedControl, 'rpm', '拨动开关 · 切换 33⅓ / 45 RPM', new THREE.Vector3(0, 0.18, 0.05));

/* ---------- 3. 音量旋转电位器 ---------- */
const volumeControl = new THREE.Group();
volumeControl.name = 'volume-knob';
volumeControl.position.set(4.02, BASE_TOP, 1.02);
model.add(volumeControl);

const volBase = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.5, 0.032, 48), M.brassDark);
volBase.position.y = 0.016;
volumeControl.add(volBase);
const volBaseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 8, 48), M.brass);
volBaseTrim.rotation.x = Math.PI / 2;
volBaseTrim.position.y = 0.035;
volumeControl.add(volBaseTrim);
const volWell = new THREE.Mesh(new THREE.CylinderGeometry(0.365, 0.365, 0.04, 40), M.gunmetal);
volWell.position.y = 0.03;
volumeControl.add(volWell);

for (let i = 0; i < 11; i++) {
  const a = lerp(-2.356, 2.356, i / 10);
  const major = i % 5 === 0;
  const tick = new THREE.Mesh(new THREE.BoxGeometry(major ? 0.032 : 0.022, 0.012, major ? 0.105 : 0.07), major ? M.brassBright : M.brass);
  tick.position.set(Math.sin(a) * 0.42, 0.04, Math.cos(a) * 0.42);
  tick.rotation.y = a;
  volumeControl.add(tick);
}

const volumeKnob = new THREE.Group();
volumeKnob.name = 'volume-knob-rotor';
volumeKnob.position.y = 0.045;
volumeKnob.rotation.y = lerp(-2.356, 2.356, state.volume);
const volKnobBody = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.305, 0.225, 56), new THREE.MeshPhysicalMaterial({
  color: 0x2c221b, metalness: 0.88, roughness: 0.26, clearcoat: 0.4, clearcoatRoughness: 0.22, envMapIntensity: 1.15,
}));
volKnobBody.position.y = 0.1125;
const volKnobTop = new THREE.Mesh(new THREE.CircleGeometry(0.265, 48), new THREE.MeshPhysicalMaterial({
  map: brushedRadialTex, color: 0xd6a868, metalness: 0.9, roughness: 0.22, clearcoat: 0.35, envMapIntensity: 1.25,
}));
volKnobTop.rotation.x = -Math.PI / 2;
volKnobTop.position.y = 0.227;
const volKnobRim = new THREE.Mesh(new THREE.TorusGeometry(0.269, 0.019, 10, 48), M.brassBright);
volKnobRim.rotation.x = Math.PI / 2;
volKnobRim.position.y = 0.22;
const volKnobLine = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.014, 0.185), new THREE.MeshBasicMaterial({ color: 0xfff2d8, toneMapped: false }));
volKnobLine.position.set(0, 0.236, 0.155);
volumeKnob.add(volKnobBody, volKnobTop, volKnobRim, volKnobLine);
volumeControl.add(volumeKnob);
const volLabel = addFlatLabel(volumeControl, 'VOLUME', { width: 512, height: 96, color: '#f4d7a5' }, 0.7, 0.13, 0, 0.04, 0.66);
markControl(volumeControl, 'volume', '按住上下拖动 · 调节主音量', new THREE.Vector3(0, 0.25, 0));

/* ==========================================================================
   场景装饰：暖光台灯、唱片封套、漂浮尘埃
   ========================================================================== */
const lampGroup = new THREE.Group();
lampGroup.name = 'warm-desk-lamp';
scene.add(lampGroup);

const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.66, 0.13, 40), M.brassDark);
lampBase.position.set(-5.35, 0.08, -4.1);
lampBase.castShadow = true; lampBase.receiveShadow = true;
lampGroup.add(lampBase);
const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 3.72, 20), M.brass);
lampPole.position.set(-5.35, 1.98, -4.1);
lampPole.castShadow = true;
lampGroup.add(lampPole);
const lampNeckCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-5.35, 3.82, -4.1),
  new THREE.Vector3(-5.32, 4.55, -4.08),
  new THREE.Vector3(-4.82, 5.07, -3.82),
  new THREE.Vector3(-4.08, 5.03, -3.38),
  new THREE.Vector3(-3.5, 4.58, -2.92),
]);
const lampNeck = new THREE.Mesh(new THREE.TubeGeometry(lampNeckCurve, 64, 0.042, 12, false), M.brass);
lampNeck.castShadow = true;
lampGroup.add(lampNeck);

const shadeGroup = new THREE.Group();
shadeGroup.position.set(-3.42, 4.17, -2.86);
shadeGroup.rotation.set(-0.34, 0, 0.4);
const shadeOuterMat = new THREE.MeshPhysicalMaterial({ color: 0x8b5b2f, metalness: 0.86, roughness: 0.3, side: THREE.FrontSide, envMapIntensity: 1.0 });
const shadeOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.78, 0.68, 44, 1, true), shadeOuterMat);
const shadeInner = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.76, 0.67, 44, 1, true), new THREE.MeshBasicMaterial({ color: 0xffbd70, side: THREE.BackSide, toneMapped: false }));
shadeInner.scale.set(0.972, 0.98, 0.972);
const shadeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.08, 32), M.brassDark);
shadeCap.position.y = 0.35;
const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffdfae, toneMapped: false }));
lampBulb.position.y = -0.2;
const bulbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb765, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
bulbGlow.position.y = -0.25;
bulbGlow.scale.set(2.1, 2.1, 1);
shadeGroup.add(shadeOuter, shadeInner, shadeCap, lampBulb, bulbGlow);
lampGroup.add(shadeGroup);

const sleeveGroup = new THREE.Group();
sleeveGroup.name = 'record-sleeves';
scene.add(sleeveGroup);
[
  { x: 2.66, y: 1.18, z: -4.52, ry: -0.25, rx: -0.14, tex: 0 },
  { x: 3.46, y: 1.12, z: -4.68, ry: -0.03, rx: -0.17, tex: 1 },
  { x: 4.18, y: 1.2, z: -4.48, ry: 0.2, rx: -0.12, tex: 2 },
].forEach((s, i) => {
  const sleeve = new THREE.Group();
  sleeve.name = `decor-sleeve-${i + 1}`;
  sleeve.position.set(s.x, s.y, s.z);
  sleeve.rotation.set(s.rx, s.ry, 0);
  const backing = new THREE.Mesh(new THREE.BoxGeometry(2.06, 2.06, 0.055), new THREE.MeshStandardMaterial({ color: 0x16100c, roughness: 0.82 }));
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 1.98), new THREE.MeshStandardMaterial({ map: sleeveTextures[s.tex], roughness: 0.62, metalness: 0.04, envMapIntensity: 0.45 }));
  cover.position.z = 0.03;
  backing.castShadow = true; backing.receiveShadow = true;
  sleeve.add(backing, cover);
  sleeveGroup.add(sleeve);
});

// 灯光中的漂浮微尘
const dustCount = 150;
const dustGeo = new THREE.BufferGeometry();
const dustPositions = new Float32Array(dustCount * 3);
const dustSeed = [];
let seed = 9137;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
for (let i = 0; i < dustCount; i++) {
  const x = -4.8 + rand() * 7.4;
  const y = 1.2 + rand() * 4.0;
  const z = -3.6 + rand() * 6.0;
  dustPositions[i * 3] = x; dustPositions[i * 3 + 1] = y; dustPositions[i * 3 + 2] = z;
  dustSeed.push({ x, y, z, phase: rand() * Math.PI * 2, speed: 0.12 + rand() * 0.28, amp: 0.09 + rand() * 0.2 });
}
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
const dustMotes = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  map: glowTex, color: 0xffd29a, size: 0.075, transparent: true, opacity: 0.55,
  depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
}));
dustMotes.name = 'dust-motes';
scene.add(dustMotes);