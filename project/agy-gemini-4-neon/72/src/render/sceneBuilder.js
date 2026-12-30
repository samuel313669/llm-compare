import * as THREE from 'three';
import { TILE, ENTRY_COLORS } from '../data/defs.js';

export const PLATFORM_TOP_Y = 0.52;

export function buildMapScene(scene, map, textures) {
  const theme = map.theme;
  const worldGroup = new THREE.Group();
  worldGroup.name = 'mapWorld';
  scene.add(worldGroup);

  scene.background = new THREE.Color(theme.bgHex);
  scene.fog = new THREE.FogExp2(theme.fogHex, theme.fogDensity);

  // Lighting rig tailored to map atmosphere
  const hemi = new THREE.HemisphereLight(theme.sunColor, theme.bgHex, 0.95);
  worldGroup.add(hemi);

  const keyLight = new THREE.DirectionalLight(theme.sunColor, 1.55);
  keyLight.position.set(map.cols * 0.5 + 8, 18, map.rows * 0.5 - 6);
  keyLight.target.position.set(map.cols * 0.5, 0, map.rows * 0.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 44;
  const d = 12;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0006;
  worldGroup.add(keyLight);
  worldGroup.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(theme.rimColor, 0.9);
  rimLight.position.set(map.cols * 0.5 - 12, 9, map.rows * 0.5 + 12);
  worldGroup.add(rimLight);

  const underLight = new THREE.DirectionalLight(theme.fillColor, 0.6);
  underLight.position.set(map.cols * 0.5, -10, map.rows * 0.5);
  worldGroup.add(underLight);

  // Shared materials
  const linkMat = new THREE.MeshStandardMaterial({
    map: textures.linkTex,
    roughness: 0.38,
    metalness: 0.52,
    emissive: new THREE.Color(theme.linkTrim),
    emissiveIntensity: 0.14,
  });
  const oldLinkMat = new THREE.MeshStandardMaterial({
    map: textures.oldLinkTex,
    roughness: 0.55,
    metalness: 0.45,
    emissive: new THREE.Color(0x522a06),
    emissiveIntensity: 0.45,
  });
  const platformMat = new THREE.MeshStandardMaterial({
    map: textures.platformTex,
    roughness: 0.35,
    metalness: 0.65,
  });
  const platformSideMat = new THREE.MeshStandardMaterial({
    color: 0x0f1c2e,
    roughness: 0.5,
    metalness: 0.75,
  });
  const nodeMat = new THREE.MeshStandardMaterial({
    map: textures.nodeTex,
    roughness: 0.32,
    metalness: 0.68,
    emissive: new THREE.Color(0x2d1058),
    emissiveIntensity: 0.45,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.6,
    metalness: 0.8,
  });
  const trimCyanMat = new THREE.MeshBasicMaterial({ color: theme.linkTrim });
  const trimPlatMat = new THREE.MeshBasicMaterial({ color: theme.platformTrim });

  const pickMeshes = [];
  const nodeVisuals = new Map();
  const animatedParts = [];
  const linkTileOverlays = new Map(); // tileKey -> downgrade overlay mesh

  // Shared geometries
  const linkGeo = new THREE.BoxGeometry(0.96, 0.24, 0.96);
  const underBeamGeo = new THREE.BoxGeometry(0.62, 0.34, 0.62);
  const platTopGeo = new THREE.BoxGeometry(0.94, 0.14, 0.94);
  const platBaseGeo = new THREE.BoxGeometry(0.86, 0.52, 0.86);
  const downgradeOverlayGeo = new THREE.PlaneGeometry(0.94, 0.94);
  const downgradeMat = new THREE.MeshBasicMaterial({
    map: textures.oldLinkTex,
    color: 0xffc857,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  // Build tile grid
  for (let z = 0; z < map.rows; z++) {
    for (let x = 0; x < map.cols; x++) {
      const tt = map.tiles[z][x];
      if (tt === TILE.VOID) continue;

      if (tt === TILE.LINK || tt === TILE.OLD_LINK || tt === TILE.ENTRY || tt === TILE.EXIT) {
        const mesh = new THREE.Mesh(linkGeo, tt === TILE.OLD_LINK ? oldLinkMat : linkMat);
        mesh.position.set(x, -0.12, z);
        mesh.receiveShadow = true;
        mesh.userData = { tileX: x, tileZ: z, tileType: tt };
        worldGroup.add(mesh);
        pickMeshes.push(mesh);

        // Structural truss block below deck
        const truss = new THREE.Mesh(underBeamGeo, chassisMat);
        truss.position.set(x, -0.4, z);
        worldGroup.add(truss);

        // Old link raised copper rails for unmistakable silhouette
        if (tt === TILE.OLD_LINK) {
          const railGeo = new THREE.BoxGeometry(0.92, 0.04, 0.07);
          const railMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xd97706,
            emissiveIntensity: 0.5,
            metalness: 0.7,
            roughness: 0.3,
          });
          const r1 = new THREE.Mesh(railGeo, railMat);
          r1.position.set(x, 0.02, z - 0.38);
          const r2 = new THREE.Mesh(railGeo, railMat);
          r2.position.set(x, 0.02, z + 0.38);
          worldGroup.add(r1, r2);
        }

        // Hidden downgrade overlay mesh toggled dynamically when Protocol Downgrade hits this tile
        if (tt === TILE.LINK || tt === TILE.OLD_LINK) {
          const dgMesh = new THREE.Mesh(downgradeOverlayGeo, downgradeMat.clone());
          dgMesh.rotation.x = -Math.PI / 2;
          dgMesh.position.set(x, 0.022, z);
          dgMesh.visible = false;
          worldGroup.add(dgMesh);
          linkTileOverlays.set(`${x},${z}`, dgMesh);
        }
      } else if (tt === TILE.NODE) {
        const mesh = new THREE.Mesh(linkGeo, nodeMat);
        mesh.position.set(x, -0.10, z);
        mesh.receiveShadow = true;
        mesh.userData = { tileX: x, tileZ: z, tileType: tt };
        worldGroup.add(mesh);
        pickMeshes.push(mesh);

        const truss = new THREE.Mesh(underBeamGeo, chassisMat);
        truss.position.set(x, -0.42, z);
        worldGroup.add(truss);

        // Optical router ring (dynamically shifts color: Violet-Cyan open / Crimson isolated / Amber cooldown)
        const ringGeo = new THREE.TorusGeometry(0.42, 0.038, 10, 32);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(x, 0.045, z);
        worldGroup.add(ring);

        // Inner spinning holographic rotor
        const innerGeo = new THREE.RingGeometry(0.18, 0.27, 6);
        const innerMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        });
        const inner = new THREE.Mesh(innerGeo, innerMat);
        inner.rotation.x = -Math.PI / 2;
        inner.position.set(x, 0.03, z);
        worldGroup.add(inner);

        // Vertical lock barrier pillars (visible when node is isolated!)
        const isoGroup = new THREE.Group();
        isoGroup.position.set(x, 0.02, z);
        const wallGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.45, 8, 1, true);
        const wallMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.y = 0.24;
        isoGroup.add(wall);
        isoGroup.visible = false;
        worldGroup.add(isoGroup);

        nodeVisuals.set(`${x},${z}`, { ring, ringMat, inner, innerMat, isoGroup });
      } else if (tt === TILE.PLATFORM) {
        const base = new THREE.Mesh(platBaseGeo, platformSideMat);
        base.position.set(x, 0.14, z);
        base.receiveShadow = true;
        worldGroup.add(base);

        const top = new THREE.Mesh(platTopGeo, platformMat);
        top.position.set(x, PLATFORM_TOP_Y - 0.07, z);
        top.receiveShadow = true;
        top.userData = { tileX: x, tileZ: z, tileType: tt };
        worldGroup.add(top);
        pickMeshes.push(top);

        // Subtle luminous rim frame on platform edge
        const rimGeo = new THREE.EdgesGeometry(platTopGeo);
        const rim = new THREE.LineSegments(rimGeo, new THREE.LineBasicMaterial({ color: theme.platformTrim, transparent: true, opacity: 0.55 }));
        rim.position.copy(top.position);
        worldGroup.add(rim);
      } else if (tt === TILE.OBSTACLE) {
        _buildObstacleTile(worldGroup, map, x, z, theme, textures, animatedParts);
      }
    }
  }

  // Entry Portals (A, B, C)
  for (const [eid, entry] of Object.entries(map.entries)) {
    const colHex = ENTRY_COLORS[eid] || '#38e8ff';
    const col = new THREE.Color(colHex);
    const gate = new THREE.Group();
    gate.position.set(entry.x, 0.02, entry.z);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.85,
      roughness: 0.25,
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: col });

    // Twin vertical ingress pylons + overhead arch
    const pylonGeo = new THREE.BoxGeometry(0.14, 1.05, 0.18);
    const pL = new THREE.Mesh(pylonGeo, frameMat);
    pL.position.set(-0.4, 0.52, -0.15);
    const pR = new THREE.Mesh(pylonGeo, frameMat);
    pR.position.set(0.4, 0.52, -0.15);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.22), frameMat);
    beam.position.set(0, 1.06, -0.15);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.24), glowMat);
    strip.position.set(0, 1.06, -0.15);
    gate.add(pL, pR, beam, strip);

    // Rotating ingress vortex ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.03, 10, 24),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 })
    );
    ring.position.set(0, 0.54, -0.15);
    gate.add(ring);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.29, 24),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    disc.position.set(0, 0.54, -0.15);
    gate.add(disc);

    worldGroup.add(gate);
    animatedParts.push((t) => {
      ring.rotation.z = t * 1.8;
      disc.material.opacity = 0.18 + Math.sin(t * 3.5) * 0.08;
    });
  }

  // Exit Core Vaults (Core / X / Y)
  for (const [xid, exit] of Object.entries(map.exits)) {
    const coreColor = xid === 'Y' ? 0x34d399 : 0x38bdf8;
    const vault = new THREE.Group();
    vault.position.set(exit.x, 0.02, exit.z);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.54, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.25 })
    );
    plinth.position.y = 0.11;
    vault.add(plinth);

    // Floating crystalline core
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({
        color: coreColor,
        emissive: coreColor,
        emissiveIntensity: 0.85,
        metalness: 0.3,
        roughness: 0.15,
      })
    );
    crystal.position.y = 0.82;
    crystal.castShadow = true;
    vault.add(crystal);

    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.028, 8, 32),
      new THREE.MeshBasicMaterial({ color: coreColor })
    );
    ring1.position.y = 0.82;
    vault.add(ring1);

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.022, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.7 })
    );
    ring2.position.y = 0.82;
    vault.add(ring2);

    const light = new THREE.PointLight(coreColor, 2.4, 6.5);
    light.position.set(0, 1.35, 0);
    vault.add(light);

    worldGroup.add(vault);
    animatedParts.push((t) => {
      crystal.rotation.y = t * 0.9;
      crystal.position.y = 0.82 + Math.sin(t * 2.2) * 0.08;
      ring1.rotation.x = Math.PI * 0.35 + Math.sin(t * 1.1) * 0.25;
      ring1.rotation.y = t * 1.3;
      ring2.rotation.x = -Math.PI * 0.35;
      ring2.rotation.z = -t * 1.7;
    });
  }

  // Map-specific signature landmarks
  if (map.id === 'backbone') {
    _buildBackbonePublicRiverAndBridges(worldGroup, map, textures, animatedParts);
  } else if (map.id === 'airgap') {
    _buildAirGapCenterChasm(worldGroup, map, textures, animatedParts);
  } else if (map.id === 'intranet') {
    _buildIntranetDMZArches(worldGroup, map, trimCyanMat);
  }

  // Deep Protocol Layers underneath + Distant Network Clusters & Flowing Data Streams (§2.1.2, §2.11)
  _buildCyberspaceHorizon(worldGroup, map, theme, textures, animatedParts);

  return {
    worldGroup,
    pickMeshes,
    nodeVisuals,
    linkTileOverlays,
    update(simTime, sim) {
      for (const fn of animatedParts) fn(simTime);

      // Update switch node visual states (Open / Isolated / Cooldown)
      for (const node of map.nodes) {
        const k = `${node.x},${node.z}`;
        const vis = nodeVisuals.get(k);
        if (!vis) continue;
        const isolated = sim.isNodeIsolated(node.x, node.z);
        const cd = sim.nodeCooldowns.get(k) || 0;
        if (isolated) {
          vis.ringMat.color.setHex(0xef4444);
          vis.innerMat.color.setHex(0xfb7185);
          vis.inner.rotation.z = -simTime * 0.5;
          vis.isoGroup.visible = true;
          vis.isoGroup.rotation.y = simTime * 0.6;
        } else if (cd > 0.05) {
          vis.ringMat.color.setHex(0xf59e0b);
          vis.innerMat.color.setHex(0xfbbf24);
          vis.inner.rotation.z = simTime * 3.0;
          vis.isoGroup.visible = false;
        } else {
          vis.ringMat.color.setHex(0xa855f7);
          vis.innerMat.color.setHex(0x38bdf8);
          vis.inner.rotation.z = simTime * 1.2;
          vis.isoGroup.visible = false;
        }
      }

      // Update Protocol Downgrade overlays on links
      for (const [k, overlay] of linkTileOverlays.entries()) {
        const active = sim.downgrades.has(k);
        overlay.visible = active;
        if (active) {
          overlay.material.opacity = 0.68 + Math.sin(simTime * 5.0) * 0.16;
        }
      }
    },
  };
}

function _buildObstacleTile(group, map, x, z, theme, textures, animatedParts) {
  if (theme.obstacleType === 'server_rack') {
    // Enterprise data-center server cabinet with glowing status rack strips
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.24, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x0b1628, metalness: 0.75, roughness: 0.4 })
    );
    base.position.set(x, -0.1, z);
    group.add(base);

    const h = 1.15 + ((x * 7 + z * 13) % 3) * 0.24;
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, h, 0.66),
      new THREE.MeshStandardMaterial({ color: 0x10223b, metalness: 0.78, roughness: 0.3 })
    );
    rack.position.set(x, h * 0.5, z);
    rack.castShadow = true;
    rack.receiveShadow = true;
    group.add(rack);

    // Glowing server blade strips
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 3; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.06), ledMat);
      strip.position.set(x, 0.32 + i * 0.32, z + 0.33);
      group.add(strip);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.54), new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.45 }));
    cap.position.set(x, h + 0.04, z);
    group.add(cap);
  } else if (theme.obstacleType === 'public_stream') {
    // Public internet river chasm (left open below deck — main torrent ribbon built globally)
    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.2, 0.65, 6),
      new THREE.MeshStandardMaterial({ color: 0x132040, metalness: 0.8, roughness: 0.35 })
    );
    pylon.position.set(x, -0.68, z);
    group.add(pylon);
  } else if (theme.obstacleType === 'air_gap') {
    // Central Air-Gap Void — perimeter curbing + laser fence posts handled globally
    const isEdge = x === 5 || x === 9 || z === 3 || z === 7;
    if (isEdge && ((x + z) % 2 === 0)) {
      const bollard = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.32, 0.16),
        new THREE.MeshStandardMaterial({ map: textures.hazardTex, metalness: 0.6, roughness: 0.4 })
      );
      bollard.position.set(x, -0.05, z);
      group.add(bollard);
    }
  }
}

function _buildIntranetDMZArches(group, map, trimMat) {
  // Architectural DMZ gateway frames spanning the DMZ Interconnect (z=2)
  const archMat = new THREE.MeshStandardMaterial({ color: 0x132945, metalness: 0.82, roughness: 0.28 });
  for (const ax of [5.5, 8.5]) {
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), archMat);
    postL.position.set(ax, 0.55, 1.54);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), archMat);
    postR.position.set(ax, 0.55, 2.46);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.02), archMat);
    top.position.set(ax, 1.1, 2.0);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.9), trimMat);
    glow.position.set(ax, 1.04, 2.0);
    group.add(postL, postR, top, glow);
  }
}

function _buildBackbonePublicRiverAndBridges(group, map, textures, animatedParts) {
  // Luminous Public Internet Stream rushing horizontally across z=5 from x=-12 to x=28
  const streamW = 42;
  const streamGeo = new THREE.PlaneGeometry(streamW, 1.55);
  const streamMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const streamPlane = new THREE.Mesh(streamGeo, streamMat);
  streamPlane.rotation.x = -Math.PI / 2;
  streamPlane.position.set(map.cols * 0.5, -0.45, 5.0);
  group.add(streamPlane);

  // Flowing glowing optical data filaments inside the Public Internet Stream
  const filaments = [];
  for (let i = 0; i < 26; i++) {
    const len = 1.6 + (i % 5) * 0.8;
    const f = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.045, 0.07),
      new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x818cf8 : 0x22d3ee,
        transparent: true,
        opacity: 0.72,
      })
    );
    const zOff = 4.45 + ((i * 37) % 100) * 0.011;
    const speed = 3.2 + (i % 4) * 1.1;
    const xStart = -14 + ((i * 7.3) % 40);
    f.position.set(xStart, -0.34 + (i % 3) * 0.06, zOff);
    group.add(f);
    filaments.push({ mesh: f, speed, x0: xStart });
  }
  animatedParts.push((t) => {
    for (const item of filaments) {
      let nx = item.x0 + t * item.speed;
      nx = ((nx + 14) % 42) - 14;
      item.mesh.position.x = nx;
    }
  });

  // Overhead optical bridge ribs for the 4 crossings (x=1, x=4, x=9 Legacy, x=15 Backup)
  const bridgeSpecs = [
    { x: 1, col: 0x38bdf8 },
    { x: 4, col: 0x22d3ee },
    { x: 9, col: 0xf59e0b },
    { x: 15, col: 0xf59e0b },
  ];
  for (const b of bridgeSpecs) {
    const mat = new THREE.MeshBasicMaterial({ color: b.col, transparent: true, opacity: 0.65 });
    for (const bz of [4.65, 5.35]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.025, 8, 18, Math.PI), mat);
      hoop.position.set(b.x, 0.02, bz);
      group.add(hoop);
    }
  }
}

function _buildAirGapCenterChasm(group, map, textures, animatedParts) {
  // Dramatic Central Air-Gap Chasm (x=5..9, z=3..7, center at x=7, z=5)
  const cx = 7.0;
  const cz = 5.0;

  // Perimeter hazard frame around the 5x5 chasm
  const frameMat = new THREE.MeshStandardMaterial({
    map: textures.hazardTex,
    roughness: 0.45,
    metalness: 0.65,
  });
  const northBar = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.16, 0.16), frameMat);
  northBar.position.set(cx, 0.06, 2.52);
  const southBar = northBar.clone();
  southBar.position.set(cx, 0.06, 7.48);
  const westBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 4.9), frameMat);
  westBar.position.set(4.52, 0.06, cz);
  const eastBar = westBar.clone();
  eastBar.position.set(9.48, 0.06, cz);
  group.add(northBar, southBar, westBar, eastBar);

  // 4 corner HV Isolation Pylons + crimson laser containment lines
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x272226, metalness: 0.85, roughness: 0.3 });
  const laserMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.72 });
  const corners = [
    [4.6, 2.6],
    [9.4, 2.6],
    [4.6, 7.4],
    [9.4, 7.4],
  ];
  for (const [px, pz] of corners) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.35, 6), pylonMat);
    p.position.set(px, 0.65, pz);
    p.castShadow = true;
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    tip.position.set(px, 1.4, pz);
    group.add(p, tip);
  }
  // Laser fence beams along the 4 edges at 2 heights
  for (const hy of [0.42, 0.88]) {
    const bN = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.025, 0.025), laserMat);
    bN.position.set(cx, hy, 2.6);
    const bS = bN.clone();
    bS.position.set(cx, hy, 7.4);
    const bW = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 4.8), laserMat);
    bW.position.set(4.6, hy, cz);
    const bE = bW.clone();
    bE.position.set(9.4, hy, cz);
    group.add(bN, bS, bW, bE);
  }

  // Suspended SCADA Isolation Core floating in the chasm abyss
  const coreGroup = new THREE.Group();
  coreGroup.position.set(cx, -0.35, cz);
  const sphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.75, 1),
    new THREE.MeshStandardMaterial({
      color: 0x3b1219,
      emissive: 0xe11d48,
      emissiveIntensity: 0.65,
      metalness: 0.7,
      roughness: 0.25,
      wireframe: false,
    })
  );
  const wire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.82, 1),
    new THREE.MeshBasicMaterial({ color: 0xf97316, wireframe: true, transparent: true, opacity: 0.55 })
  );
  const gyro1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.04, 8, 36), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  const gyro2 = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.03, 8, 42), new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.65 }));
  coreGroup.add(sphere, wire, gyro1, gyro2);
  const chasmLight = new THREE.PointLight(0xf97316, 3.0, 9.5);
  chasmLight.position.set(0, 0.6, 0);
  coreGroup.add(chasmLight);
  group.add(coreGroup);

  animatedParts.push((t) => {
    sphere.rotation.y = t * 0.45;
    wire.rotation.y = -t * 0.6;
    gyro1.rotation.x = t * 0.7;
    gyro1.rotation.y = t * 0.4;
    gyro2.rotation.x = -t * 0.5;
    gyro2.rotation.z = t * 0.6;
    laserMat.opacity = 0.52 + Math.sin(t * 7.0) * 0.22;
  });
}

function _buildCyberspaceHorizon(group, map, theme, textures, animatedParts) {
  const cx = map.cols * 0.5;
  const cz = map.rows * 0.5;

  // 2 stacked translucent Protocol Layers stretching into the abyss beneath the battlefield
  const layers = [
    { y: -2.4, size: 54, opacity: 0.44, speedX: 0.014, speedY: 0.008 },
    { y: -5.6, size: 74, opacity: 0.24, speedX: -0.01, speedY: 0.012 },
  ];
  layers.forEach((L) => {
    const tex = textures.protocolGridTex.clone();
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(L.size, L.size),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: L.opacity,
        depthWrite: false,
      })
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(cx, L.y, cz);
    group.add(plane);
    animatedParts.push((t) => {
      tex.offset.set((t * L.speedX) % 1, (t * L.speedY) % 1);
    });
  });

  // Distant floating network clusters around the perimeter (gives true sense of massive cyberspace!)
  const clusterPositions = [
    [-11, -1.6, -7], [24, -1.2, -6], [-12, -2.0, 14], [25, -1.8, 15],
    [7, -2.8, -14], [7, -2.6, 22], [-17, -3.2, 4], [30, -3.0, 5],
  ];
  const monolithMat = new THREE.MeshStandardMaterial({
    color: 0x0b1325,
    emissive: theme.gridPrimary,
    emissiveIntensity: 0.28,
    metalness: 0.8,
    roughness: 0.4,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: theme.accentHex, transparent: true, opacity: 0.72 });

  clusterPositions.forEach(([px, py, pz], idx) => {
    const cg = new THREE.Group();
    cg.position.set(px, py, pz);
    const count = 3 + (idx % 3);
    for (let i = 0; i < count; i++) {
      const h = 1.6 + ((idx * 5 + i * 3) % 5) * 0.9;
      const w = 0.7 + (i % 2) * 0.5;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), monolithMat);
      box.position.set((i - 1.5) * 1.1, h * 0.5 - 1.5, ((i * 7) % 3 - 1) * 1.1);
      cg.add(box);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.06, w * 0.9), beaconMat);
      topBar.position.set(box.position.x, box.position.y + h * 0.5 + 0.05, box.position.z);
      cg.add(topBar);
    }
    group.add(cg);

    // Curved luminous data stream connecting distant cluster toward battlefield horizon
    const start = new THREE.Vector3(px, py + 0.8, pz);
    const mid = new THREE.Vector3((px + cx) * 0.5, py + 2.6, (pz + cz) * 0.5);
    const end = new THREE.Vector3(cx + (px > cx ? 6 : -6), -1.2, cz + (pz > cz ? 4 : -4));
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
    const line = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: theme.gridSecondary, transparent: true, opacity: 0.28 })
    );
    group.add(line);

    // Animated light packet gliding along the distant stream
    const packet = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: theme.accentHex })
    );
    group.add(packet);
    animatedParts.push((t) => {
      const u = (t * (0.14 + (idx % 3) * 0.05) + idx * 0.19) % 1;
      curve.getPoint(u, packet.position);
    });
  });

  // Ambient floating cyberspace data motes (Points)
  const moteCount = 160;
  const positions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 4 + ((i * 37) % 26);
    positions[i * 3] = cx + Math.cos(a) * r;
    positions[i * 3 + 1] = -3.5 + ((i * 19) % 90) * 0.1;
    positions[i * 3 + 2] = cz + Math.sin(a) * r;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: textures.glowTex,
    color: theme.accentHex,
    size: 0.34,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);
  animatedParts.push((t) => {
    motes.rotation.y = t * 0.025;
  });
}
