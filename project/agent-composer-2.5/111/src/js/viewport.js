/* ============================================================================
 * SliceFlow 3D — viewport.js
 * Three.js industrial build-plate scene:
 *   - 200×200mm heatbed with mm tick texture, frame, screws, build-volume cage
 *   - GPU ribbon rendering of every extrusion move (layer + in-layer order aware)
 *   - semi-transparent travel-move overlay
 *   - detailed copper-nozzle / heatsink / fan extruder head model
 *   - camera presets (iso / top / front) & OrbitControls
 * Mapping:  gcode (gx, gy, gz)  ->  world (gx - 100, gz, 100 - gy)
 * ========================================================================== */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LINE_WIDTH } from './geometry.js';

export function gcodeToWorld(gx, gy, gz) {
  return [gx - 100, gz, 100 - gy];
}

const VP_PALETTE = {
  outer: '#ff6a1a',
  inner: '#ffd23f',
  infill: '#2ee66b',
  travel: '#38d6ff',
};

const VP_CAM_DIRS = {
  iso: new THREE.Vector3(0.60, 0.50, 0.70).normalize(),
};

export class Viewport {
  constructor(canvas, container) {
    this.canvas = canvas;
    this.container = container;
    this._modelHeight = 42;
    this._fanSpeed = 2.5;
    this._extruding = 0;
    this._glow = 0;
    this._camTween = null;
    this._disposed = false;
    this._lastTime = 0;
    this._stats = { renderCalls: 0, tris: 0 };

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a0f, 0.0015);
    this.scene = scene;

    // soft studio environment for metallic nozzle / bed materials
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      scene.environment = pmrem.fromScene(envScene, 0.04).texture;
      scene.environmentIntensity = 0.55;
      pmrem.dispose();
    } catch (e) {
      console.warn('[viewport] env skipped', e);
    }

    const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 2400);
    camera.position.set(172, 158, 196);
    this.camera = camera;

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 16, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.7;
    controls.minDistance = 46;
    controls.maxDistance = 520;
    controls.maxPolarAngle = Math.PI / 2 - 0.035;
    controls.minPolarAngle = 0.04;
    controls.update();
    this.controls = controls;

    this._buildLights();
    this._buildBed();
    this._buildNozzle();
    this._initPathObjects();

    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.resize();

    // handle pointer interaction cancelling an active camera tween
    controls.addEventListener('start', () => { this._camTween = null; });
  }

  /* ------------------------------- lights --------------------------------- */

  _buildLights() {
    const scene = this.scene;
    const hemi = new THREE.HemisphereLight(0xbcd7ff, 0x181a1f, 0.62);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
    key.position.set(130, 235, 140);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -150;
    key.shadow.camera.right = 150;
    key.shadow.camera.top = 150;
    key.shadow.camera.bottom = -150;
    key.shadow.camera.near = 30;
    key.shadow.camera.far = 620;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.3;
    scene.add(key);
    this.keyLight = key;

    const rim = new THREE.DirectionalLight(0x49bfff, 1.25);
    rim.position.set(-170, 110, -150);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0x8b6bff, 0.45);
    fill.position.set(-80, 60, 190);
    scene.add(fill);
  }

  /* ------------------------------- heatbed -------------------------------- */

  _makeBedTexture() {
    const SZ = 1024;
    const c = document.createElement('canvas');
    c.width = SZ; c.height = SZ;
    const g = c.getContext('2d');
    const S = SZ / 200;
    const X = (mm) => mm * S;
    const Y = (mm) => SZ - mm * S;

    const bg = g.createRadialGradient(SZ * 0.5, SZ * 0.46, 40, SZ * 0.5, SZ * 0.5, SZ * 0.72);
    bg.addColorStop(0, '#1c2634');
    bg.addColorStop(0.55, '#111823');
    bg.addColorStop(1, '#080b11');
    g.fillStyle = bg;
    g.fillRect(0, 0, SZ, SZ);

    // brushed micro-texture streaks
    g.globalAlpha = 0.05;
    for (let i = 0; i < 420; i++) {
      const y = Math.random() * SZ;
      const x = Math.random() * SZ;
      const w = 40 + Math.random() * 220;
      g.strokeStyle = Math.random() > 0.5 ? '#9cc8ff' : '#000000';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + w, y);
      g.stroke();
    }
    g.globalAlpha = 1;

    // 10mm minor grid
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(116, 168, 232, 0.11)';
    g.beginPath();
    for (let i = 0; i <= 200; i += 10) {
      if (i % 50 === 0) continue;
      const p = X(i) + 0.5;
      g.moveTo(p, 0); g.lineTo(p, SZ);
      g.moveTo(0, p); g.lineTo(SZ, p);
    }
    g.stroke();

    // 50mm major grid
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(104, 190, 255, 0.24)';
    g.beginPath();
    for (let i = 0; i <= 200; i += 50) {
      if (i === 0 || i === 200) continue;
      const p = X(i);
      g.moveTo(p, 0); g.lineTo(p, SZ);
      g.moveTo(0, p); g.lineTo(SZ, p);
    }
    g.stroke();

    // fine ticks along left & bottom edges
    g.strokeStyle = 'rgba(170, 214, 255, 0.55)';
    for (let i = 0; i <= 200; i += 5) {
      const major = i % 20 === 0;
      const len = major ? 15 : (i % 10 === 0 ? 10 : 6);
      g.lineWidth = major ? 2 : 1;
      // bottom
      g.beginPath(); g.moveTo(X(i), SZ - 4); g.lineTo(X(i), SZ - 4 - len); g.stroke();
      // left
      g.beginPath(); g.moveTo(4, Y(i)); g.lineTo(4 + len, Y(i)); g.stroke();
    }

    // numeric labels every 20mm
    g.font = '600 17px "JetBrains Mono", Consolas, monospace';
    g.fillStyle = 'rgba(160, 200, 240, 0.72)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i <= 200; i += 20) {
      if (i === 0) continue;
      g.fillText(String(i), X(i), SZ - 30);
      g.fillText(String(i), 34, Y(i));
    }
    g.fillText('0', 26, SZ - 24);
    g.textAlign = 'left';
    g.font = '600 15px "JetBrains Mono", Consolas, monospace';
    g.fillStyle = 'rgba(255, 138, 60, 0.85)';
    g.fillText('X →', SZ - 64, SZ - 24);
    g.save();
    g.translate(26, 64);
    g.rotate(-Math.PI / 2);
    g.fillText('Y →', 0, 0);
    g.restore();

    // center branding
    g.textAlign = 'center';
    g.fillStyle = 'rgba(190, 220, 255, 0.09)';
    g.font = '800 46px "Bahnschrift", "Segoe UI", sans-serif';
    g.fillText('HEATBED', SZ / 2, SZ / 2 - 16);
    g.font = '600 20px "JetBrains Mono", Consolas, monospace';
    g.fillStyle = 'rgba(190, 220, 255, 0.10)';
    g.fillText('200 × 200 mm  ·  PEI BUILD PLATE', SZ / 2, SZ / 2 + 26);
    g.font = '700 17px "JetBrains Mono", Consolas, monospace';
    g.fillStyle = 'rgba(255, 122, 26, 0.20)';
    g.fillText('SLICEFLOW 3D  —  THERMAL BED 60°C', SZ / 2, SZ - 54);

    // corner brackets
    const inset = 22, L = 34;
    g.strokeStyle = 'rgba(255, 122, 26, 0.62)';
    g.lineWidth = 4;
    const corners = [[inset, inset, 1, 1], [SZ - inset, inset, -1, 1], [inset, SZ - inset, 1, -1], [SZ - inset, SZ - inset, -1, -1]];
    for (const [x, y, sx, sy] of corners) {
      g.beginPath();
      g.moveTo(x + sx * L, y); g.lineTo(x, y); g.lineTo(x, y + sy * L);
      g.stroke();
    }

    // outer border
    g.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    g.lineWidth = 5;
    g.strokeRect(6, 6, SZ - 12, SZ - 12);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.needsUpdate = true;
    return tex;
  }

  _buildBed() {
    const bed = new THREE.Group();
    bed.name = 'heatbed';
    this.bedGroup = bed;
    this.scene.add(bed);

    // lower aluminum frame with chamfered feet
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b212b, metalness: 0.82, roughness: 0.38 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(214, 5.2, 214), frameMat);
    frame.position.y = -3.4;
    frame.receiveShadow = true;
    frame.castShadow = true;
    bed.add(frame);

    const stripMat = new THREE.MeshStandardMaterial({ color: 0x2b3440, metalness: 0.9, roughness: 0.3 });
    const strips = [
      [214, 1.6, 4, 0, -1.1, 106.2],
      [214, 1.6, 4, 0, -1.1, -106.2],
      [4, 1.6, 209, 106.2, -1.1, 0],
      [4, 1.6, 209, -106.2, -1.1, 0],
    ];
    for (const s of strips) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), stripMat);
      m.position.set(s[3], s[4], s[5]);
      m.receiveShadow = true;
      bed.add(m);
    }

    // orange thermal accent bar on the front edge
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xff6a1a, emissive: 0xff5a12, emissiveIntensity: 1.5, roughness: 0.4, metalness: 0.2,
    });
    const frontBar = new THREE.Mesh(new THREE.BoxGeometry(64, 1.1, 0.8), glowMat);
    frontBar.position.set(0, -2.0, 108.0);
    bed.add(frontBar);
    const frontBarL = new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 0.8), glowMat);
    frontBarL.position.set(-88, -2.0, 108.0);
    bed.add(frontBarL);
    const frontBarR = new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 0.8), glowMat);
    frontBarR.position.set(88, -2.0, 108.0);
    bed.add(frontBarR);

    // top plate sides (dark)
    const plateSideMat = new THREE.MeshStandardMaterial({ color: 0x0e131b, metalness: 0.55, roughness: 0.45 });
    const plateBox = new THREE.Mesh(new THREE.BoxGeometry(200, 1.2, 200), plateSideMat);
    plateBox.position.y = -0.6;
    plateBox.receiveShadow = true;
    bed.add(plateBox);

    // top textured surface
    const tex = this._makeBedTexture();
    const topMat = new THREE.MeshStandardMaterial({
      map: tex, color: 0xffffff, metalness: 0.32, roughness: 0.58, envMapIntensity: 0.65,
    });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), topMat);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.012;
    top.receiveShadow = true;
    bed.add(top);
    this._bedTexture = tex;

    // corner leveling screws + orange washers
    const screwMat = new THREE.MeshStandardMaterial({ color: 0x98a3b3, metalness: 0.95, roughness: 0.25 });
    const washerMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, metalness: 0.4, roughness: 0.35, emissive: 0x3a1300, emissiveIntensity: 0.6 });
    const screwGeo = new THREE.CylinderGeometry(3.0, 3.0, 2.0, 20);
    const capGeo = new THREE.CylinderGeometry(1.7, 1.7, 1.2, 16);
    const washerGeo = new THREE.CylinderGeometry(4.6, 4.6, 0.55, 24);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(washerGeo, washerMat);
        w.position.set(sx * 98.6, 0.3, sz * 98.6);
        bed.add(w);
        const s = new THREE.Mesh(screwGeo, screwMat);
        s.position.set(sx * 98.6, 1.1, sz * 98.6);
        s.castShadow = true;
        bed.add(s);
        const cap = new THREE.Mesh(capGeo, screwMat);
        cap.position.set(sx * 98.6, 2.3, sz * 98.6);
        bed.add(cap);
      }
    }

    // build volume wireframe cage
    const cageGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(200, 86, 200));
    const cage = new THREE.LineSegments(cageGeo, new THREE.LineBasicMaterial({
      color: 0x3fd0ff, transparent: true, opacity: 0.10, depthWrite: false,
    }));
    cage.position.y = 43;
    bed.add(cage);
    this.cage = cage;

    // vertical corner pillars (very subtle) to give depth
    const pillarMat = new THREE.LineBasicMaterial({ color: 0x3fd0ff, transparent: true, opacity: 0.22, depthWrite: false });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const g = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(sx * 100, 0, sz * 100),
          new THREE.Vector3(sx * 100, 86, sz * 100),
        ]);
        bed.add(new THREE.Line(g, pillarMat));
      }
    }
  }

  /* ------------------------------- nozzle --------------------------------- */

  _buildNozzle() {
    const g = new THREE.Group();
    g.name = 'extruder';
    this.nozzle = g;
    this.scene.add(g);

    const copper = new THREE.MeshStandardMaterial({ color: 0xd28545, metalness: 0.95, roughness: 0.24, envMapIntensity: 1.25 });
    const copperDark = new THREE.MeshStandardMaterial({ color: 0xa86434, metalness: 0.92, roughness: 0.32, envMapIntensity: 1.1 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc7a052, metalness: 0.92, roughness: 0.3, envMapIntensity: 1.1 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8f98a5, metalness: 0.92, roughness: 0.28, envMapIntensity: 1.0 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a3039, metalness: 0.82, roughness: 0.36, envMapIntensity: 0.9 });
    const blockMetal = new THREE.MeshStandardMaterial({ color: 0x343b45, metalness: 0.85, roughness: 0.3, envMapIntensity: 1.0 });
    const black = new THREE.MeshStandardMaterial({ color: 0x12151a, metalness: 0.45, roughness: 0.55, envMapIntensity: 0.7 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xff6a1a, metalness: 0.5, roughness: 0.35, emissive: 0x6b2400, emissiveIntensity: 0.9 });
    const ptfeMat = new THREE.MeshStandardMaterial({ color: 0x2b9bff, metalness: 0.15, roughness: 0.38, envMapIntensity: 0.8 });

    const add = (mesh, parent = g) => {
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      parent.add(mesh);
      return mesh;
    };

    // 1) copper nozzle cone (lathe profile for a nicer taper)
    const profile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.34, 0.0),
      new THREE.Vector2(0.44, 0.6),
      new THREE.Vector2(0.9, 2.1),
      new THREE.Vector2(1.85, 3.6),
    ];
    const cone = add(new THREE.Mesh(new THREE.LatheGeometry(profile, 32), copper));
    cone.position.y = 0;

    // nozzle tip glow ring
    const tipRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.22, 10, 24), new THREE.MeshStandardMaterial({
      color: 0xffa64d, emissive: 0xff6a1a, emissiveIntensity: 2.0, metalness: 0.2, roughness: 0.4,
    }));
    tipRing.rotation.x = Math.PI / 2;
    tipRing.position.y = 0.35;
    g.add(tipRing);
    this.tipRing = tipRing;

    // 2) hex nut
    const hex = add(new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 2.6, 6), copperDark));
    hex.position.y = 4.9;
    hex.rotation.y = Math.PI / 6;

    // 3) threaded collar + rings
    const collar = add(new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 2.2, 24), copperDark));
    collar.position.y = 7.3;
    for (const ry of [6.65, 7.3, 7.95]) {
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.2, 8, 28), copper));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
    }

    // 4) heater block
    const block = add(new THREE.Mesh(new THREE.BoxGeometry(13.2, 6.4, 11.4), blockMetal));
    block.position.y = 11.6;
    // silicone sock-style front plate with orange accent
    const sock = add(new THREE.Mesh(new THREE.BoxGeometry(10.6, 4.6, 0.7), black));
    sock.position.set(0, 11.6, 5.95);
    const stripe = add(new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.85, 0.82), orange));
    stripe.position.set(0, 13.3, 5.98);
    const stripe2 = add(new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.5, 0.82), orange));
    stripe2.position.set(0, 9.95, 5.98);
    // heater cartridge + thermistor sticking out left side
    const heater = add(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 15.2, 16), steel));
    heater.rotation.z = Math.PI / 2;
    heater.position.set(0, 11.4, -2.3);
    const therm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 14.4, 12), brass));
    therm.rotation.z = Math.PI / 2;
    therm.position.set(0, 11.0, 2.4);
    // block screws
    for (const sx of [-5.2, 5.2]) {
      const sc = add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 6.8, 12), steel));
      sc.rotation.z = Math.PI / 2;
      sc.position.set(sx, 14.7, 0);
    }

    // 5) heat break
    const hb = add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.5, 5.2, 24), steel));
    hb.position.y = 17.4;
    for (const ry of [15.4, 16.3]) {
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.24, 8, 24), darkMetal));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
    }

    // 6) heatsink: 7 fins + core
    const finGeo = new THREE.CylinderGeometry(8.2, 8.7, 1.05, 36);
    for (let i = 0; i < 7; i++) {
      const fin = add(new THREE.Mesh(finGeo, darkMetal));
      fin.position.y = 20.4 + i * 1.95;
    }
    const core = add(new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.3, 13.0, 24), steel));
    core.position.y = 26.2;

    // 7) fan shroud facing +Z (visible in iso / front views)
    const shroud = add(new THREE.Mesh(new THREE.BoxGeometry(18.6, 18.6, 6.4), black));
    shroud.position.set(0, 25.6, 8.2);
    const shroudBack = add(new THREE.Mesh(new THREE.BoxGeometry(15.0, 15.0, 3.0), darkMetal));
    shroudBack.position.set(0, 25.6, 4.6);
    // orange fan ring
    const fanRing = add(new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.52, 12, 44), orange));
    fanRing.position.set(0, 25.6, 11.52);
    const fanHole = new THREE.Mesh(new THREE.CircleGeometry(6.3, 40), new THREE.MeshBasicMaterial({ color: 0x05070a }));
    fanHole.position.set(0, 25.6, 11.46);
    g.add(fanHole);
    const fanHub = add(new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 1.5, 20), steel));
    fanHub.rotation.x = Math.PI / 2;
    fanHub.position.set(0, 25.6, 11.85);

    // rotating blade group
    const blades = new THREE.Group();
    blades.position.set(0, 25.6, 11.9);
    const bladeGeo = new THREE.BoxGeometry(4.3, 1.15, 0.28);
    bladeGeo.translate(3.35, 0, 0);
    bladeGeo.rotateX(0.52);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x56606e, metalness: 0.65, roughness: 0.4, envMapIntensity: 0.9 });
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(bladeGeo, bladeMat);
      b.rotation.z = (i * Math.PI * 2) / 7;
      b.castShadow = false;
      blades.add(b);
    }
    g.add(blades);
    this.fanBlades = blades;

    // fan guard cross bars
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x20262e, metalness: 0.7, roughness: 0.4 });
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.34, 0.26), guardMat);
    bar1.position.set(0, 25.6, 12.28);
    g.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 13.6, 0.26), guardMat);
    bar2.position.set(0, 25.6, 12.28);
    g.add(bar2);
    const bar3 = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.16, 8, 32), guardMat);
    bar3.position.set(0, 25.6, 12.3);
    g.add(bar3);

    // 8) top cap + PTFE tube + fitting
    const cap = add(new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.4, 1.5, 24), darkMetal));
    cap.position.y = 33.1;
    const fit = add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2.4, 6), brass));
    fit.position.y = 34.9;
    const tube = add(new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 13.5, 20), ptfeMat));
    tube.position.y = 42.6;
    // cable harness: subtle curve behind
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(8.2, 15.2, -4.5),
      new THREE.Vector3(11.5, 20.5, -8.5),
      new THREE.Vector3(10.5, 29.5, -9.5),
      new THREE.Vector3(5.0, 34.2, -5.5),
    ]);
    const cable = add(new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.95, 8, false), black));
    cable.castShadow = true;

    // extruder glow light
    const light = new THREE.PointLight(0xff7a2a, 9, 42, 2.0);
    light.position.set(0, 3.0, 2.0);
    g.add(light);
    this.nozzleLight = light;

    g.position.set(0, 12, 0);
  }

  /* ------------------------------- paths ---------------------------------- */

  _initPathObjects() {
    this.pathGroup = new THREE.Group();
    this.pathGroup.name = 'paths';
    this.scene.add(this.pathGroup);

    const px = 0.5 * LINE_WIDTH * 1.14;
    this._halfWidth = px;

    this.pathUniforms = {
      uLayer: { value: 0 },
      uOrder: { value: 0 },
      uTime: { value: 0 },
      uGhostColor: { value: new THREE.Vector3(0.62, 0.82, 1.0) },
      uColOuter: { value: new THREE.Vector3(1.0, 0.42, 0.10) },
      uColInner: { value: new THREE.Vector3(1.0, 0.83, 0.25) },
      uColInfill: { value: new THREE.Vector3(0.16, 0.90, 0.42) },
    };

    this.pathMat = new THREE.ShaderMaterial({
      uniforms: this.pathUniforms,
      transparent: true,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
      vertexShader: `
        attribute float aLayer;
        attribute float aOrder;
        attribute float aType;
        varying vec3 vNormalW;
        varying float vLayer;
        varying float vOrder;
        varying float vType;
        void main() {
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vLayer = aLayer;
          vOrder = aOrder;
          vType = aType;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uLayer;
        uniform float uOrder;
        uniform float uTime;
        uniform vec3 uGhostColor;
        uniform vec3 uColOuter;
        uniform vec3 uColInner;
        uniform vec3 uColInfill;
        varying vec3 vNormalW;
        varying float vLayer;
        varying float vOrder;
        varying float vType;
        vec3 palette(float t) {
          if (t < 0.5) return uColOuter;
          if (t < 1.5) return uColInner;
          return uColInfill;
        }
        void main() {
          if (vLayer > uLayer + 0.5) discard;
          vec3 base = palette(vType);
          bool inCur = vLayer > uLayer - 0.5;
          bool printed = !inCur || (vOrder <= uOrder + 0.0002);
          if (!printed) {
            vec3 gc = mix(base, uGhostColor, 0.58);
            float a = 0.28 + 0.045 * sin(uTime * 2.2 + vOrder * 0.42);
            gl_FragColor = vec4(gc, a);
            return;
          }
          vec3 N = normalize(vNormalW);
          vec3 L1 = normalize(vec3(0.42, 0.86, 0.38));
          vec3 L2 = normalize(vec3(-0.58, 0.34, -0.62));
          float ndl = max(dot(N, L1), 0.0) * 0.62 + max(dot(N, L2), 0.0) * 0.22;
          float shade = mix(0.44, 1.10, clamp(ndl, 0.0, 1.0));
          vec3 col = base * shade;
          if (inCur) col = mix(col, base * 1.22, 0.34);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.travelUniforms = {
      uLayer: { value: 0 },
      uOrder: { value: 0 },
      uColor: { value: new THREE.Vector3(0.28, 0.85, 1.0) },
    };
    this.travelMat = new THREE.ShaderMaterial({
      uniforms: this.travelUniforms,
      transparent: true,
      depthWrite: true,
      depthTest: true,
      blending: THREE.NormalBlending,
      vertexShader: `
        attribute float aLayer;
        attribute float aOrder;
        varying float vLayer;
        varying float vOrder;
        void main() {
          vLayer = aLayer;
          vOrder = aOrder;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform float uLayer;
        uniform float uOrder;
        uniform vec3 uColor;
        varying float vLayer;
        varying float vOrder;
        void main() {
          if (vLayer > uLayer + 0.5) discard;
          float a;
          if (vLayer < uLayer - 0.5) {
            a = 0.06;
          } else {
            a = (vOrder <= uOrder + 0.0002) ? 0.30 : 0.09;
          }
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });

    this.pathMesh = null;
    this.travelMesh = null;
    this.pathInfo = { extrudeMoves: 0, travelMoves: 0, simpleMode: false, buildMs: 0, layers: 0 };
  }

  setData(parsed, layerHeight) {
    const t0 = performance.now();
    for (const old of [this.pathMesh, this.travelMesh]) {
      if (old) {
        this.pathGroup.remove(old);
        old.geometry.dispose();
      }
    }
    this.pathMesh = null;
    this.travelMesh = null;

    const moves = parsed.moves;
    const layers = parsed.layers;
    const layerCount = layers.length;
    // layer start move lookup for in-layer ordering
    const layerStart = new Int32Array(layerCount + 1);
    for (let i = 0; i < layerCount; i++) layerStart[i] = layers[i].startMove;
    layerStart[layerCount] = moves.length;

    let extrudeCount = 0, travelCount = 0;
    for (const m of moves) {
      if (m.type === 'TRAVEL') { if (m.dxy > 0.04) travelCount++; } else extrudeCount++;
    }
    const simpleMode = extrudeCount > 110000;
    const vertsPer = simpleMode ? 4 : 8;
    const idxPer = simpleMode ? 6 : 18;
    const pos = new Float32Array(extrudeCount * vertsPer * 3);
    const nor = new Float32Array(extrudeCount * vertsPer * 3);
    const aLayer = new Float32Array(extrudeCount * vertsPer);
    const aOrder = new Float32Array(extrudeCount * vertsPer);
    const aType = new Float32Array(extrudeCount * vertsPer);
    const idx = new Uint32Array(extrudeCount * idxPer);

    const hw = this._halfWidth;
    const thick = Math.max(0.16, Math.min(0.9, (layerHeight || 0.3) * 0.86));
    let vi = 0, ii = 0, e = 0;
    let prevLayer = -1, order = 0;

    const typeCode = (t) => (t === 'WALL-OUTER' ? 0 : t === 'WALL-INNER' ? 1 : 2);

    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const layer = m.layer | 0;
      if (layer !== prevLayer) { prevLayer = layer; order = 0; }
      const myOrder = order++;
      if (m.type === 'TRAVEL') continue;
      const ax = m.x0 - 100, az = 100 - m.y0;
      const bx = m.x1 - 100, bz = 100 - m.y1;
      const yTop = Math.max(m.z0, m.z1) + 0.02;
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      // perpendicular (unit) in XZ plane
      const px = -dz / len * hw, pz = dx / len * hw;
      const code = typeCode(m.type);
      const base = e * vertsPer;

      if (simpleMode) {
        // 0 topL0, 1 topR0, 2 topL1, 3 topR1
        const p = base * 3;
        pos[p] = ax - px; pos[p + 1] = yTop; pos[p + 2] = az - pz;
        pos[p + 3] = ax + px; pos[p + 4] = yTop; pos[p + 5] = az + pz;
        pos[p + 6] = bx - px; pos[p + 7] = yTop; pos[p + 8] = bz - pz;
        pos[p + 9] = bx + px; pos[p + 10] = yTop; pos[p + 11] = bz + pz;
        for (let k = 0; k < 4; k++) {
          nor[p + k * 3 + 1] = 1;
          aLayer[base + k] = layer;
          aOrder[base + k] = myOrder;
          aType[base + k] = code;
        }
        idx[ii++] = base; idx[ii++] = base + 2; idx[ii++] = base + 1;
        idx[ii++] = base + 1; idx[ii++] = base + 2; idx[ii++] = base + 3;
      } else {
        // 0 topL0,1 topR0,2 botL0,3 botR0, 4 topL1,5 topR1,6 botL1,7 botR1
        const yBot = Math.max(0.05, yTop - thick);
        const p = base * 3;
        const put = (k, x, y, z, nx, ny, nz) => {
          const q = p + k * 3;
          pos[q] = x; pos[q + 1] = y; pos[q + 2] = z;
          nor[q] = nx; nor[q + 1] = ny; nor[q + 2] = nz;
        };
        put(0, ax - px, yTop, az - pz, 0, 1, 0);
        put(1, ax + px, yTop, az + pz, 0, 1, 0);
        put(2, ax - px, yBot, az - pz, -px / hw, 0, -pz / hw);
        put(3, ax + px, yBot, az + pz, px / hw, 0, pz / hw);
        put(4, bx - px, yTop, bz - pz, 0, 1, 0);
        put(5, bx + px, yTop, bz + pz, 0, 1, 0);
        put(6, bx - px, yBot, bz - pz, -px / hw, 0, -pz / hw);
        put(7, bx + px, yBot, bz + pz, px / hw, 0, pz / hw);
        for (let k = 0; k < 8; k++) {
          aLayer[base + k] = layer;
          aOrder[base + k] = myOrder;
          aType[base + k] = code;
        }
        // top
        idx[ii++] = base; idx[ii++] = base + 4; idx[ii++] = base + 1;
        idx[ii++] = base + 1; idx[ii++] = base + 4; idx[ii++] = base + 5;
        // left side
        idx[ii++] = base; idx[ii++] = base + 2; idx[ii++] = base + 6;
        idx[ii++] = base; idx[ii++] = base + 6; idx[ii++] = base + 4;
        // right side
        idx[ii++] = base + 1; idx[ii++] = base + 5; idx[ii++] = base + 7;
        idx[ii++] = base + 1; idx[ii++] = base + 7; idx[ii++] = base + 3;
      }
      e++;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, e * vertsPer * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, e * vertsPer * 3), 3));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(aLayer.subarray(0, e * vertsPer), 1));
    geo.setAttribute('aOrder', new THREE.BufferAttribute(aOrder.subarray(0, e * vertsPer), 1));
    geo.setAttribute('aType', new THREE.BufferAttribute(aType.subarray(0, e * vertsPer), 1));
    geo.setIndex(new THREE.BufferAttribute(idx.subarray(0, ii), 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 30, 0), 260);

    const mesh = new THREE.Mesh(geo, this.pathMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    this.pathGroup.add(mesh);
    this.pathMesh = mesh;

    // travel line segments
    if (travelCount > 0) {
      const tpos = new Float32Array(travelCount * 2 * 3);
      const tLayer = new Float32Array(travelCount * 2);
      const tOrder = new Float32Array(travelCount * 2);
      let tv = 0, ti = 0;
      prevLayer = -1; order = 0;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const layer = m.layer | 0;
        if (layer !== prevLayer) { prevLayer = layer; order = 0; }
        const myOrder = order++;
        if (m.type !== 'TRAVEL' || m.dxy <= 0.04) continue;
        const p = tv * 6;
        tpos[p] = m.x0 - 100; tpos[p + 1] = m.z0 + 0.06; tpos[p + 2] = 100 - m.y0;
        tpos[p + 3] = m.x1 - 100; tpos[p + 4] = m.z1 + 0.06; tpos[p + 5] = 100 - m.y1;
        tLayer[tv] = layer; tLayer[tv + 1] = layer;
        tOrder[tv] = myOrder; tOrder[tv + 1] = myOrder;
        tv++;
        ti += 2;
      }
      const tgeo = new THREE.BufferGeometry();
      tgeo.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
      tgeo.setAttribute('aLayer', new THREE.BufferAttribute(tLayer, 1));
      tgeo.setAttribute('aOrder', new THREE.BufferAttribute(tOrder, 1));
      const tmesh = new THREE.LineSegments(tgeo, this.travelMat);
      tmesh.frustumCulled = false;
      tmesh.renderOrder = 2;
      tmesh.visible = this._travelVisible !== false;
      this._travelVisible = tmesh.visible;
      this.pathGroup.add(tmesh);
      this.travelMesh = tmesh;
    }

    this.pathInfo = {
      extrudeMoves: e,
      travelMoves: travelCount,
      simpleMode,
      buildMs: performance.now() - t0,
      layers: layerCount,
    };
  }

  setView(layer, order) {
    this.pathUniforms.uLayer.value = layer;
    this.pathUniforms.uOrder.value = order;
    this.travelUniforms.uLayer.value = layer;
    this.travelUniforms.uOrder.value = order;
  }

  setTravelVisible(visible) {
    this._travelVisible = !!visible;
    if (this.travelMesh) this.travelMesh.visible = this._travelVisible;
  }

  setHeadWorld(x, y, z, extruding) {
    if (this.nozzle) this.nozzle.position.set(x, y + 0.12, z);
    this._extruding = extruding ? 1 : 0;
  }

  setModelHeight(height) {
    this._modelHeight = height;
  }

  /* ------------------------------ cameras --------------------------------- */

  setCameraPreset(name, instant = false) {
    const h = this._modelHeight || 42;
    const targetY = Math.min(46, Math.max(9, h * 0.42));
    // Clear OrbitControls damping inertia left over from a recent drag / wheel,
    // otherwise the camera keeps drifting away from the requested preset.
    if (this.controls.enableDamping) {
      this.controls.enableDamping = false;
      this.controls.update();
      this.controls.enableDamping = true;
    }
    let endPos, endTarget;
    // OrbitControls 0.170 caches its up-quaternion at construction, so we keep
    // camera.up = +Y in every preset and instead relax minPolarAngle for the
    // top-down view (phi ≈ 0 with a tiny +Z offset so lookAt stays well-defined).
    if (name === 'top') {
      const dist = 520 + h * 0.6;
      endPos = new THREE.Vector3(0, dist, 0.28);
      endTarget = new THREE.Vector3(0, 0, 0);
      this.controls.minPolarAngle = 1e-4;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    } else if (name === 'front') {
      const dist = 285 + h * 1.35;
      endPos = new THREE.Vector3(0, targetY + Math.min(26, h * 0.32), dist);
      endTarget = new THREE.Vector3(0, targetY, 0);
      this.controls.minPolarAngle = 0.04;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.035;
    } else {
      const dist = 232 + h * 1.35;
      endPos = new THREE.Vector3(0.58, 0.47, 0.665).normalize().multiplyScalar(dist);
      endTarget = new THREE.Vector3(0, targetY, 0);
      endPos.add(endTarget);
      this.controls.minPolarAngle = 0.04;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.035;
    }

    if (instant) {
      this.camera.position.copy(endPos);
      this.controls.target.copy(endTarget);
      this.controls.update();
      this._camTween = null;
      return;
    }
    this._camTween = {
      t0: performance.now(),
      dur: 420,
      fromPos: this.camera.position.clone(),
      toPos: endPos,
      fromTarget: this.controls.target.clone(),
      toTarget: endTarget,
    };
  }

  resize() {
    const w = Math.max(2, this.container.clientWidth || 800);
    const h = Math.max(2, this.container.clientHeight || 600);
    if (this._w === w && this._h === h) return;
    this._w = w; this._h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    if (this._disposed) return;
    const d = Math.min(0.06, Math.max(0.001, dt || 0.016));
    const now = performance.now();

    if (this._camTween) {
      const tw = this._camTween;
      const k = Math.min(1, (now - tw.t0) / tw.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
      if (k >= 1) this._camTween = null;
    }

    // fan spin & tip glow
    const targetFan = this._extruding ? 15.0 : 3.2;
    this._fanSpeed += (targetFan - this._fanSpeed) * Math.min(1, d * 3.2);
    if (this.fanBlades) this.fanBlades.rotation.z += d * this._fanSpeed * (this._extruding ? 1 : 0.45);
    const targetGlow = this._extruding ? 1 : 0;
    this._glow += (targetGlow - this._glow) * Math.min(1, d * 6);
    if (this.nozzleLight) this.nozzleLight.intensity = 5 + this._glow * 14 + Math.sin(now * 0.012) * 1.2;
    if (this.tipRing) this.tipRing.material.emissiveIntensity = 1.3 + this._glow * 2.2;
    this.pathUniforms.uTime.value = now * 0.001;

    this.controls.update();
    if (this.camera.position.y < 3.5) this.camera.position.y = 3.5;
    this.renderer.render(this.scene, this.camera);
    this._stats.renderCalls++;
    this._stats.tris = this.renderer.info.render.triangles;
  }

  dispose() {
    this._disposed = true;
    if (this._ro) this._ro.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }
}