import * as THREE from "three";

const ENTRY_COLORS = { A: 0x2ee6ff, B: 0xffb547, C: 0xb57bff };

export class Scene3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050810);
    this.scene.fog = new THREE.Fog(0x050810, 18, 42);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
    this.camera.position.set(0, 14, 14);
    this.target = new THREE.Vector3(0, 0, 0);
    this.defaultCam = { pos: new THREE.Vector3(0, 14, 14), target: new THREE.Vector3(0, 0, 0) };

    const amb = new THREE.AmbientLight(0x334466, 0.55);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0xaaccff, 1.1);
    dir.position.set(8, 16, 6);
    dir.castShadow = true;
    this.scene.add(dir);
    const rim = new THREE.PointLight(0x2ee6ff, 0.6, 40);
    rim.position.set(-6, 8, -4);
    this.scene.add(rim);

    this.mapGroup = new THREE.Group();
    this.routeGroup = new THREE.Group();
    this.entityGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.mapGroup, this.routeGroup, this.entityGroup, this.fxGroup);

    this.vertexMeshes = new Map();
    this.edgeMeshes = new Map();
    this.towerMeshes = new Map();
    this.enemyMeshes = new Map();
    this.routeLines = new Map();
    this.previewLines = [];

    this.bgParticles = this.makeParticles();
    this.scene.add(this.bgParticles);

    this.orbit = { dragging: false, panning: false, lastX: 0, lastY: 0, theta: 0.75, phi: 0.95, dist: 18 };
    this.bindCamera(canvas);
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  makeParticles() {
    const geo = new THREE.BufferGeometry();
    const n = 400;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 60;
      pos[i * 3 + 1] = Math.random() * 8 - 2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0x2ee6ff, size: 0.06, transparent: true, opacity: 0.35 });
    return new THREE.Points(geo, mat);
  }

  bindCamera(canvas) {
    canvas.addEventListener("mousedown", (e) => {
      if (e.button === 1) {
        this.orbit.dragging = !e.shiftKey;
        this.orbit.panning = e.shiftKey;
        this.orbit.lastX = e.clientX;
        this.orbit.lastY = e.clientY;
        e.preventDefault();
      }
    });
    window.addEventListener("mouseup", () => {
      this.orbit.dragging = false;
      this.orbit.panning = false;
    });
    window.addEventListener("mousemove", (e) => {
      if (!this.orbit.dragging && !this.orbit.panning) return;
      const dx = e.clientX - this.orbit.lastX;
      const dy = e.clientY - this.orbit.lastY;
      this.orbit.lastX = e.clientX;
      this.orbit.lastY = e.clientY;
      if (this.orbit.dragging) {
        this.orbit.theta -= dx * 0.005;
        this.orbit.phi = Math.max(0.35, Math.min(1.45, this.orbit.phi + dy * 0.005));
      } else {
        const right = new THREE.Vector3();
        const up = new THREE.Vector3(0, 1, 0);
        this.camera.getWorldDirection(right);
        right.cross(up).normalize();
        this.target.addScaledVector(right, -dx * 0.02);
        this.target.y += dy * 0.02;
      }
    });
    canvas.addEventListener("wheel", (e) => {
      this.orbit.dist = Math.max(8, Math.min(32, this.orbit.dist + e.deltaY * 0.02));
      e.preventDefault();
    }, { passive: false });
  }

  resetCamera() {
    this.target.copy(this.defaultCam.target);
    this.orbit.dist = 18;
    this.orbit.theta = 0.75;
    this.orbit.phi = 0.95;
  }

  focusOn(x, z, dist = 12) {
    this.target.set(x, 0, z);
    this.orbit.dist = dist;
  }

  updateCamera() {
    const { theta, phi, dist } = this.orbit;
    const x = this.target.x + dist * Math.sin(phi) * Math.cos(theta);
    const y = this.target.y + dist * Math.cos(phi);
    const z = this.target.z + dist * Math.sin(phi) * Math.sin(theta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  clearMap() {
    for (const g of [this.mapGroup, this.routeGroup, this.entityGroup]) {
      while (g.children.length) g.remove(g.children[0]);
    }
    this.vertexMeshes.clear();
    this.edgeMeshes.clear();
    this.towerMeshes.clear();
    this.enemyMeshes.clear();
    this.routeLines.clear();
  }

  buildMap(map, game) {
    this.clearMap();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 22),
      new THREE.MeshStandardMaterial({ color: 0x0a1428, metalness: 0.3, roughness: 0.85 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.05;
    floor.receiveShadow = true;
    this.mapGroup.add(floor);

    for (const e of map.edges) {
      const a = map.vertices.find((v) => v.id === e.a);
      const b = map.vertices.find((v) => v.id === e.b);
      if (!a || !b) continue;
      const curve = new THREE.LineCurve3(
        new THREE.Vector3(a.x, 0.08, a.z),
        new THREE.Vector3(b.x, 0.08, b.z)
      );
      const tube = new THREE.TubeGeometry(curve, 1, e.old ? 0.12 : 0.18, 6, false);
      const color = e.old ? 0x6a5a2a : 0x1a4a6a;
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: e.old ? 0x332200 : 0x003355,
        emissiveIntensity: 0.4,
        metalness: 0.5,
        roughness: 0.4,
      });
      const mesh = new THREE.Mesh(tube, mat);
      mesh.userData = { kind: "edge", id: e.id };
      this.mapGroup.add(mesh);
      this.edgeMeshes.set(e.id, mesh);
    }

    for (const v of map.vertices) {
      let mesh;
      if (v.kind === "obstacle") {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 1.8, 1.2),
          new THREE.MeshStandardMaterial({ color: 0x222233, emissive: 0x110022, emissiveIntensity: 0.3 })
        );
        mesh.position.set(v.x, 0.9, v.z);
      } else if (v.kind === "platform") {
        mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.65, 0.25, 6),
          new THREE.MeshStandardMaterial({ color: 0x2a5a4a, emissive: 0x0a3322, emissiveIntensity: 0.5 })
        );
        mesh.position.set(v.x, 0.35, v.z);
      } else if (v.kind === "entry") {
        const col = ENTRY_COLORS[v.entryKey] ?? 0x2ee6ff;
        mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.5, 0),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6 })
        );
        mesh.position.set(v.x, 0.55, v.z);
      } else if (v.kind === "exit") {
        mesh = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.55, 0),
          new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0x661122, emissiveIntensity: 0.5 })
        );
        mesh.position.set(v.x, 0.55, v.z);
      } else {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 0.5, 0.7),
          new THREE.MeshStandardMaterial({ color: 0x3a6a9a, emissive: 0x1a3a5a, emissiveIntensity: 0.45 })
        );
        mesh.position.set(v.x, 0.35, v.z);
      }
      mesh.userData = { kind: "vertex", id: v.id, v };
      mesh.castShadow = true;
      this.mapGroup.add(mesh);
      this.vertexMeshes.set(v.id, mesh);
    }
    this.updateBlockingVisuals(game);
  }

  updateBlockingVisuals(game) {
    for (const [id, mesh] of this.vertexMeshes) {
      const v = mesh.userData.v;
      if (v?.kind !== "node") continue;
      const blocked = game.blockedNodes.has(id);
      mesh.material.emissive.setHex(blocked ? 0xff2244 : 0x1a3a5a);
      mesh.material.emissiveIntensity = blocked ? 0.9 : 0.45;
      mesh.scale.y = blocked ? 1.35 : 1;
    }
    for (const [id, mesh] of this.edgeMeshes) {
      const deg = game.degradedEdges.has(id);
      if (deg) mesh.material.emissive.setHex(0x554400);
    }
  }

  updateRoutes(map, routes, preview) {
    for (const [, line] of this.routeLines) this.routeGroup.remove(line);
    this.routeLines.clear();
    for (const pl of this.previewLines) this.routeGroup.remove(pl);
    this.previewLines = [];

    for (const ent of map.entries) {
      const path = routes[ent.key] ?? [];
      const pts = path.map((vid) => {
        const v = map.vertices.find((x) => x.id === vid);
        return new THREE.Vector3(v.x, 0.25, v.z);
      });
      if (pts.length < 2) continue;
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const col = ENTRY_COLORS[ent.key] ?? 0xffffff;
      const mat = new THREE.LineBasicMaterial({ color: col, linewidth: 2 });
      const line = new THREE.Line(geo, mat);
      this.routeGroup.add(line);
      this.routeLines.set(ent.key, line);
    }

    if (preview) {
      for (const ent of map.entries) {
        const path = preview.routes[ent.key] ?? [];
        const changed = JSON.stringify(path) !== JSON.stringify(routes[ent.key]);
        if (!changed) continue;
        const pts = path.map((vid) => {
          const v = map.vertices.find((x) => x.id === vid);
          return new THREE.Vector3(v.x, 0.45, v.z);
        });
        if (pts.length < 2) continue;
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineDashedMaterial({
          color: 0xffffff,
          dashSize: 0.4,
          gapSize: 0.25,
        });
        const line = new THREE.Line(geo, mat);
        line.computeLineDistances();
        this.routeGroup.add(line);
        this.previewLines.push(line);
      }
    }
  }

  syncEntities(game) {
    const seenT = new Set();
    for (const t of game.towers) {
      seenT.add(t.id);
      let mesh = this.towerMeshes.get(t.id);
      if (!mesh) {
        mesh = this.makeTowerMesh(t);
        this.entityGroup.add(mesh);
        this.towerMeshes.set(t.id, mesh);
      }
      mesh.position.set(t.slot.x, t.slot.y, t.slot.z);
      mesh.rotation.y = t.facing ?? 0;
      const ratio = t.hp / t.maxHp;
      mesh.scale.setScalar(0.85 + ratio * 0.15);
      if (t.encrypted) mesh.material.emissive.setHex(0x440044);
    }
    for (const [id, mesh] of this.towerMeshes) {
      if (!seenT.has(id)) {
        this.entityGroup.remove(mesh);
        this.towerMeshes.delete(id);
      }
    }

    const seenE = new Set();
    for (const e of game.enemies) {
      seenE.add(e.id);
      let mesh = this.enemyMeshes.get(e.id);
      if (!mesh) {
        mesh = this.makeEnemyMesh(e);
        this.entityGroup.add(mesh);
        this.enemyMeshes.set(e.id, mesh);
      }
      mesh.position.set(e.x, e.y, e.z);
      if (!e.revealed) mesh.material.opacity = 0.35;
      else mesh.material.opacity = 1;
      mesh.rotation.y += 0.02;
    }
    for (const [id, mesh] of this.enemyMeshes) {
      if (!seenE.has(id)) {
        this.entityGroup.remove(mesh);
        this.enemyMeshes.delete(id);
      }
    }

    while (this.fxGroup.children.length > game.projectiles.length) {
      this.fxGroup.remove(this.fxGroup.children[0]);
    }
    game.projectiles.forEach((p, i) => {
      let m = this.fxGroup.children[i];
      if (!m) {
        m = new THREE.Mesh(
          new THREE.SphereGeometry(0.08),
          new THREE.MeshBasicMaterial({ color: 0x2ee6ff })
        );
        this.fxGroup.add(m);
      }
      m.position.lerpVectors(
        new THREE.Vector3(p.from.x, p.from.y, p.from.z),
        new THREE.Vector3(p.to.x, p.to.y, p.to.z),
        p.t
      );
    });
  }

  makeTowerMesh(t) {
    const colors = {
      firewall: 0x2ee6ff,
      honeypot: 0xffb547,
      gate: 0x88aacc,
      interceptor: 0x5dffa8,
      sandbox: 0xb57bff,
      repair: 0x66ffcc,
    };
    const geo =
      t.typeId === "interceptor"
        ? new THREE.ConeGeometry(0.35, 0.8, 5)
        : new THREE.BoxGeometry(0.5, 0.65, 0.5);
    const mat = new THREE.MeshStandardMaterial({
      color: colors[t.typeId] ?? 0xffffff,
      emissive: colors[t.typeId] ?? 0x333333,
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.35,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  }

  makeEnemyMesh(e) {
    const def = e.boss ? 1.4 : 0.35;
    const geo = e.flying
      ? new THREE.TetrahedronGeometry(def)
      : new THREE.SphereGeometry(def, 8, 6);
    const col = e.boss ? 0xff2244 : e.stealth ? 0xaaaaaa : 0xff6b6b;
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 1,
    });
    return new THREE.Mesh(geo, mat);
  }

  render() {
    this.bgParticles.rotation.y += 0.0004;
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  pick(game, nx, ny) {
    const mouse = new THREE.Vector2(nx, ny);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(mouse, this.camera);
    const targets = [...this.vertexMeshes.values(), ...this.edgeMeshes.values()];
    const hits = ray.intersectObjects(targets, false);
    if (!hits.length) return null;
    return hits[0].object.userData;
  }
}