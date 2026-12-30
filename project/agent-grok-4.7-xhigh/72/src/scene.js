import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CELL_SIZE } from './config.js';
import { keyOf } from './maps.js';
import { makeTower, makeEnemy, makeIsolator, animateModel } from './models.js';
import { passState } from './game.js';

const THEME = {
  intranet: { bg: 0x071018, fog: 0x0a1824, link: 0x1d6f8a, old: 0x8a6a32, pad: 0x2a4a3a, node: 0x3d7ea6, accent: 0x3ee0ff },
  backbone: { bg: 0x100814, fog: 0x1a1020, link: 0x6a3d88, old: 0xa86b32, pad: 0x3a2a44, node: 0x8855aa, accent: 0xff8a4c },
  airgap: { bg: 0x08140e, fog: 0x0c1c14, link: 0x2f7a55, old: 0x7a6a30, pad: 0x2a4030, node: 0x3d8a66, accent: 0x7dffb3 },
};

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 400);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.7, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const hemi = new THREE.HemisphereLight(0xb9d7ff, 0x1a120c, 0.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.15);
  sun.position.set(18, 28, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  scene.add(sun);
  const fill = new THREE.PointLight(0x66ccff, 0.55, 80);
  fill.position.set(-10, 12, -8);
  scene.add(fill);

  const world = new THREE.Group();
  scene.add(world);
  const dyn = new THREE.Group();
  scene.add(dyn);

  const cam = {
    theta: 0.85, phi: 0.92, radius: 38, target: new THREE.Vector3(0, 0, 0),
    default: null,
  };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const api = {
    renderer, scene, camera, composer, world, dyn, cam, canvas,
    mapGroup: null, origin: { x: 0, z: 0 }, map: null, theme: THEME.intranet,
    units: new Map(), routeLines: [], previewLines: [], particles: [],
    packets: [], farNodes: [],
  };

  function applyCam() {
    const { theta, phi, radius, target } = cam;
    camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta),
    );
    camera.lookAt(target);
  }

  api.resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloom.setSize(w, h);
  };

  api.cellWorld = (x, y, h = 0) => ({
    x: api.origin.x + x * CELL_SIZE,
    y: h,
    z: api.origin.z + y * CELL_SIZE,
  });

  api.buildMap = (game) => {
    while (world.children.length) world.remove(world.children[0]);
    api.map = game.map;
    api.theme = THEME[game.def.theme] || THEME.intranet;
    scene.background = new THREE.Color(api.theme.bg);
    scene.fog = new THREE.Fog(api.theme.fog, 48, 120);
    const w = game.map.w;
    const h = game.map.h;
    api.origin.x = -((w - 1) * CELL_SIZE) / 2;
    api.origin.z = -((h - 1) * CELL_SIZE) / 2;

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(w, h) * CELL_SIZE * 0.85, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b1520, metalness: 0.4, roughness: 0.7 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.6;
    floor.receiveShadow = true;
    world.add(floor);

    // protocol layer
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(10 + i * 5.5, 0.04, 8, 64),
        new THREE.MeshBasicMaterial({ color: api.theme.accent, transparent: true, opacity: 0.18 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -2.4 - i * 0.55;
      world.add(ring);
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = game.map.cells[y][x];
        const p = api.cellWorld(x, y);
        if (c.ch === '.') continue;
        if (c.ch === '=' || c.ch === '~' || c.node || 'ABCXY'.includes(c.ch)) {
          const col = c.old || c.ch === '~' ? api.theme.old : api.theme.link;
          const tile = new THREE.Mesh(
            new THREE.BoxGeometry(CELL_SIZE * 0.86, 0.18, CELL_SIZE * 0.86),
            new THREE.MeshStandardMaterial({ color: col, metalness: 0.45, roughness: 0.38, emissive: col, emissiveIntensity: 0.18 }),
          );
          tile.position.set(p.x, 0, p.z);
          tile.receiveShadow = true;
          tile.castShadow = true;
          world.add(tile);
          const glow = new THREE.Mesh(
            new THREE.BoxGeometry(CELL_SIZE * 0.2, 0.04, CELL_SIZE * 0.7),
            new THREE.MeshBasicMaterial({ color: 0xdff6ff }),
          );
          glow.position.set(p.x, 0.12, p.z);
          world.add(glow);
        }
        if (c.node) {
          const n = new THREE.Mesh(
            new THREE.CylinderGeometry(0.55, 0.62, 0.55, 8),
            new THREE.MeshStandardMaterial({ color: api.theme.node, metalness: 0.6, roughness: 0.3, emissive: api.theme.node, emissiveIntensity: 0.35 }),
          );
          n.position.set(p.x, 0.38, p.z);
          n.castShadow = true;
          world.add(n);
        }
        if (c.pad) {
          const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(0.72, 0.8, 0.42, 6),
            new THREE.MeshStandardMaterial({ color: api.theme.pad, metalness: 0.4, roughness: 0.45 }),
          );
          pad.position.set(p.x, 0.55, p.z);
          pad.castShadow = true;
          pad.receiveShadow = true;
          world.add(pad);
        }
        if (c.block) {
          const obs = new THREE.Mesh(
            c.ch === 'G' ? new THREE.BoxGeometry(CELL_SIZE * 0.9, 1.6, CELL_SIZE * 0.9) : new THREE.BoxGeometry(CELL_SIZE * 0.8, 1.1, CELL_SIZE * 0.8),
            new THREE.MeshStandardMaterial({
              color: c.ch === 'W' ? 0x224466 : c.ch === 'G' ? 0x1a1a1a : 0x334455,
              metalness: 0.5, roughness: 0.4,
              emissive: c.ch === 'W' ? 0x113355 : 0x111111, emissiveIntensity: 0.4,
              transparent: c.ch === 'G', opacity: c.ch === 'G' ? 0.55 : 1,
            }),
          );
          obs.position.set(p.x, c.ch === 'G' ? 0.7 : 0.5, p.z);
          obs.castShadow = true;
          world.add(obs);
        }
        if ('ABC'.includes(c.ch) || 'XY'.includes(c.ch)) {
          const isIn = 'ABC'.includes(c.ch);
          const mark = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42),
            new THREE.MeshStandardMaterial({ color: isIn ? 0x3ee0ff : 0x7dffb3, emissive: isIn ? 0x117799 : 0x117744, emissiveIntensity: 0.8 }),
          );
          mark.position.set(p.x, 1.1, p.z);
          world.add(mark);
        }
      }
    }

    // distant clusters
    api.farNodes = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r = 34 + (i % 5) * 3;
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.5 + (i % 3) * 0.2, 0),
        new THREE.MeshStandardMaterial({ color: api.theme.accent, emissive: api.theme.accent, emissiveIntensity: 0.4, transparent: true, opacity: 0.7 }),
      );
      m.position.set(Math.cos(a) * r, -3 + (i % 4), Math.sin(a) * r);
      world.add(m);
      api.farNodes.push(m);
    }

    cam.target.set(0, 0, 0);
    cam.radius = Math.max(w, h) * CELL_SIZE * 0.95;
    cam.theta = 0.7;
    cam.phi = 0.95;
    cam.default = { theta: cam.theta, phi: cam.phi, radius: cam.radius, target: cam.target.clone() };
    applyCam();
  };

  api.resetCam = () => {
    if (!cam.default) return;
    cam.theta = cam.default.theta;
    cam.phi = cam.default.phi;
    cam.radius = cam.default.radius;
    cam.target.copy(cam.default.target);
    applyCam();
  };

  api.focus = (x, y, radius) => {
    const p = api.cellWorld(x, y);
    cam.target.set(p.x, 0, p.z);
    if (radius) cam.radius = radius;
    applyCam();
  };

  api.orbit = (dx, dy) => {
    cam.theta -= dx * 0.005;
    cam.phi = Math.min(1.35, Math.max(0.25, cam.phi + dy * 0.005));
    applyCam();
  };
  api.pan = (dx, dy) => {
    const pan = cam.radius * 0.0018;
    const right = new THREE.Vector3().crossVectors(camera.up, camera.getWorldDirection(new THREE.Vector3())).normalize();
    const up = new THREE.Vector3().crossVectors(camera.getWorldDirection(new THREE.Vector3()), right).normalize();
    cam.target.addScaledVector(right, -dx * pan);
    cam.target.addScaledVector(up, dy * pan);
    applyCam();
  };
  api.zoom = (d) => {
    cam.radius = Math.min(80, Math.max(10, cam.radius + d * 0.03));
    applyCam();
  };

  api.pickCell = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(ground, hit)) return null;
    const x = Math.round((hit.x - api.origin.x) / CELL_SIZE);
    const y = Math.round((hit.z - api.origin.z) / CELL_SIZE);
    if (!api.map || x < 0 || y < 0 || x >= api.map.w || y >= api.map.h) return null;
    return { x, y };
  };

  function clearGroup(arr) {
    for (const o of arr) dyn.remove(o);
    arr.length = 0;
  }

  api.sync = (game, t) => {
    // units
    const seen = new Set();
    for (const tw of game.towers) {
      if (!tw.alive) continue;
      seen.add('t' + tw.id);
      let obj = api.units.get('t' + tw.id);
      if (!obj || obj.userData.sig !== tw.type + tw.lv + tw.branch) {
        if (obj) dyn.remove(obj);
        obj = makeTower(tw.type, tw.lv, tw.branch, tw.facing);
        obj.userData.sig = tw.type + tw.lv + tw.branch;
        dyn.add(obj);
        api.units.set('t' + tw.id, obj);
      }
      const p = api.cellWorld(tw.x, tw.y, tw.onNode ? 0.2 : cellAtPad(game, tw) ? 0.7 : 0.15);
      obj.position.set(p.x, p.y, p.z);
      animateModel(obj, t, { facing: tw.facing });
      obj.userData.hp = tw.hp / tw.maxHp;
    }
    for (const e of game.enemies) {
      if (!e.alive) continue;
      seen.add('e' + e.id);
      let obj = api.units.get('e' + e.id);
      const sig = e.type + (e.revealed ? 1 : 0) + (e.phase || 0);
      if (!obj || obj.userData.sig !== sig) {
        if (obj) dyn.remove(obj);
        obj = makeEnemy(e.type, e.revealed);
        obj.userData.sig = sig;
        obj.userData.eid = e.id;
        dyn.add(obj);
        api.units.set('e' + e.id, obj);
      }
      const p = api.cellWorld(e.x, e.y);
      obj.position.set(p.x, e.flying ? 1.2 : 0.15, p.z);
      if (e.path && e.path[e.pi + 1]) {
        const n = e.path[e.pi + 1];
        obj.rotation.y = Math.atan2(n.x - e.x, n.y - e.y);
      }
      animateModel(obj, t, { hit: e.hp < e.maxHp });
    }
    for (const iso of game.isolators) {
      if (!iso.alive) continue;
      seen.add('i' + iso.id);
      let obj = api.units.get('i' + iso.id);
      if (!obj) {
        obj = makeIsolator();
        dyn.add(obj);
        api.units.set('i' + iso.id, obj);
      }
      const p = api.cellWorld(iso.x, iso.y);
      obj.position.set(p.x, 0.2, p.z);
    }
    for (const [k, obj] of api.units) {
      if (!seen.has(k)) {
        dyn.remove(obj);
        api.units.delete(k);
      }
    }

    // routes
    clearGroup(api.routeLines);
    const colors = { A: 0x3ee0ff, B: 0xffc857, C: 0xff8a4c };
    for (const ent of game.map.entrances) {
      const r = game.routes[ent.id];
      if (!r) continue;
      const pts = r.path.map((c) => {
        const p = api.cellWorld(c.x, c.y);
        return new THREE.Vector3(p.x, 0.34, p.z);
      });
      if (pts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, Math.max(8, pts.length * 2), 0.07, 5, false),
          new THREE.MeshBasicMaterial({ color: colors[ent.id] || 0xffffff, transparent: true, opacity: 0.9 }),
        );
        dyn.add(tube);
        api.routeLines.push(tube);
      }
    }
    clearGroup(api.previewLines);
    if (game.preview) {
      for (const ent of game.map.entrances) {
        const r = game.preview[ent.id];
        if (!r) continue;
        const pts = r.path.map((c) => {
          const p = api.cellWorld(c.x, c.y);
          return new THREE.Vector3(p.x, 0.5, p.z);
        });
        if (pts.length >= 2) {
          const curve = new THREE.CatmullRomCurve3(pts);
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, Math.max(8, pts.length * 2), 0.05, 5, false),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }),
          );
          dyn.add(tube);
          api.previewLines.push(tube);
        }
      }
    }

    // isolation markers
    for (const k of game.isolated) {
      const [x, y] = k.split(',').map(Number);
      const p = api.cellWorld(x, y);
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.06, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0xff5566 }),
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(p.x, 0.7, p.z);
      dyn.add(m);
      api.routeLines.push(m);
    }
    for (const c of game.warnCells || []) {
      const p = api.cellWorld(c.x, c.y);
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.7, 16),
        new THREE.MeshBasicMaterial({ color: 0xffaa33, side: THREE.DoubleSide }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, 0.5, p.z);
      dyn.add(m);
      api.routeLines.push(m);
    }
    if (game.previewReject) {
      const p = api.cellWorld(game.previewReject.x, game.previewReject.y);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 1.2), new THREE.MeshBasicMaterial({ color: 0xff2244 }));
      m.position.set(p.x, 0.55, p.z);
      dyn.add(m);
      api.routeLines.push(m);
    }

    // packets / far motion
    for (const n of api.farNodes) n.rotation.y += 0.01;
    applyCam();
  };

  api.render = () => composer.render();
  api.applyCam = applyCam;
  return api;
}

function cellAtPad(game, tw) {
  const c = game.map.cells[tw.y][tw.x];
  return c && c.pad;
}
