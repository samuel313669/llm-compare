import * as THREE from 'three';
import { TOWER_DEFS, ENEMY_DEFS } from '../data/defs.js';
import { DIR_VECTORS } from '../engine/simulation.js';
import { PLATFORM_TOP_Y } from './sceneBuilder.js';

const _matCache = new Map();

function metalMat(color, emissive = 0x000000, emissiveIntensity = 0.3, roughness = 0.35, metalness = 0.72) {
  const key = `m:${color}:${emissive}:${emissiveIntensity}:${roughness}:${metalness}`;
  let m = _matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity,
      roughness,
      metalness,
    });
    _matCache.set(key, m);
  }
  return m;
}

function glowMat(color, opacity = 0.9, wireframe = false) {
  const key = `g:${color}:${opacity}:${wireframe ? 1 : 0}`;
  let m = _matCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      wireframe,
    });
    _matCache.set(key, m);
  }
  return m;
}

let _hexShieldTowerMat = null;
let _hexShieldEnemyMat = null;
let _hexShieldTexRef = null;
function getShieldMats(textures) {
  if (_hexShieldTexRef !== textures.hexShieldTex) {
    _hexShieldTexRef = textures.hexShieldTex;
    _hexShieldTowerMat = new THREE.MeshBasicMaterial({
      map: textures.hexShieldTex,
      color: 0x34d399,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    _hexShieldEnemyMat = new THREE.MeshBasicMaterial({
      map: textures.hexShieldTex,
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }
  return { towerShieldMat: _hexShieldTowerMat, enemyShieldMat: _hexShieldEnemyMat };
}

// =========================================================================
// TOWER 3D MODELS (Distinct silhouettes + Lv2 / Branch upgrades + Statuses)
// =========================================================================

export function createTowerModel(tower, textures) {
  const root = new THREE.Group();
  const baseY = tower.type === 'interceptor' || tower.type === 'sandbox' || tower.type === 'repair'
    ? PLATFORM_TOP_Y
    : 0.02;
  root.position.set(tower.x, baseY, tower.z);

  const parts = {
    type: tower.type,
    level: tower.level,
    branch: tower.branch,
    rotors: [],
    turret: null,
    barrels: null,
    slats: [],
    drones: [],
    lv2Group: null,
    hitMeshes: [],
  };

  const darkArmor = metalMat(0x162235, 0x000000, 0, 0.38, 0.78);
  const brightAlloy = metalMat(0xcbd5e1, 0x000000, 0, 0.28, 0.82);

  if (tower.type === 'firewall') {
    const accent = metalMat(0x0ea5e9, 0x0284c7, 0.55);
    const energy = glowMat(0x38e8ff, 0.85);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.16, 6), darkArmor);
    plinth.position.y = 0.08;
    plinth.castShadow = true;
    root.add(plinth);

    const turret = new THREE.Group();
    turret.position.y = 0.16;
    root.add(turret);
    parts.turret = turret;

    // Twin armored side stanchions
    const postGeo = new THREE.BoxGeometry(0.14, 0.68, 0.22);
    const pL = new THREE.Mesh(postGeo, darkArmor);
    pL.position.set(-0.32, 0.34, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(postGeo, darkArmor);
    pR.position.set(0.32, 0.34, 0);
    pR.castShadow = true;
    turret.add(pL, pR);

    // Armored central chevron shield core
    const shieldBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.58, 0.14), accent);
    shieldBody.position.set(0, 0.36, 0.04);
    shieldBody.castShadow = true;
    turret.add(shieldBody);
    parts.hitMeshes.push(shieldBody, pL, pR);

    // Horizontal pulsing laser barricade slats
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.05), energy);
      slat.position.set(0, 0.2 + i * 0.17, 0.14);
      turret.add(slat);
      parts.slats.push(slat);
    }

    if (tower.level >= 2) {
      // Lv2 DPI Wall: twin extended energy horns + upper holographic chevron crest + dorsal emitters
      const hornGeo = new THREE.BoxGeometry(0.11, 0.42, 0.16);
      const hL = new THREE.Mesh(hornGeo, brightAlloy);
      hL.position.set(-0.38, 0.78, 0.04);
      hL.rotation.z = 0.22;
      const hR = new THREE.Mesh(hornGeo, brightAlloy);
      hR.position.set(0.38, 0.78, 0.04);
      hR.rotation.z = -0.22;
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat(0x67e8f9, 0.95));
      crest.position.set(0, 0.92, 0.08);
      const wingHolo = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.03), glowMat(0x22d3ee, 0.45));
      wingHolo.position.set(0, 0.68, 0.15);
      turret.add(hL, hR, crest, wingHolo);
      parts.rotors.push({ mesh: crest, axis: 'y', speed: 2.6 });
    }
  } else if (tower.type === 'honeypot') {
    const amber = metalMat(0xf59e0b, 0xd97706, 0.55);
    const goldGlow = glowMat(0xfde047, 0.92);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.14, 8), darkArmor);
    base.position.y = 0.07;
    base.castShadow = true;
    root.add(base);

    // Levitating amber decoy crystal inside counter-rotating gyro cage
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), amber);
    core.position.y = 0.58;
    core.castShadow = true;
    root.add(core);
    parts.hitMeshes.push(core);
    parts.rotors.push({ mesh: core, axis: 'y', speed: 1.9, bobBase: 0.58 });

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.028, 8, 24), goldGlow);
    ring1.position.y = 0.58;
    root.add(ring1);
    parts.rotors.push({ mesh: ring1, axis: 'x', speed: 2.1 });

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.022, 8, 20), glowMat(0xfbbf24, 0.8));
    ring2.position.y = 0.58;
    root.add(ring2);
    parts.rotors.push({ mesh: ring2, axis: 'z', speed: -2.4 });

    if (tower.level >= 2 && tower.branch === 'A') {
      // Branch A: Mirror Decoy Array — twin orbiting translucent hologram mirrors
      const orbit = new THREE.Group();
      orbit.position.y = 0.62;
      for (const side of [-1, 1]) {
        const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat(0xfef08a, 0.72));
        sat.position.set(side * 0.44, 0, 0);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 16), glowMat(0x38bdf8, 0.85));
        rim.position.set(side * 0.44, 0, 0);
        orbit.add(sat, rim);
      }
      root.add(orbit);
      parts.rotors.push({ mesh: orbit, axis: 'y', speed: 1.7 });
    } else if (tower.level >= 2 && tower.branch === 'B') {
      // Branch B: Traceback Counter-Trap — 4 jagged amber-violet tesla prongs
      const prongMat = metalMat(0xc084fc, 0x9333ea, 0.65);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.46, 5), prongMat);
        prong.position.set(Math.cos(a) * 0.34, 0.52, Math.sin(a) * 0.34);
        prong.rotation.z = -Math.cos(a) * 0.35;
        prong.rotation.x = Math.sin(a) * 0.35;
        root.add(prong);
      }
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 20), glowMat(0xe879f9, 0.9));
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 0.92;
      root.add(crown);
      parts.rotors.push({ mesh: crown, axis: 'y', speed: 3.5 });
    }
  } else if (tower.type === 'airgap') {
    const steel = metalMat(0xe2e8f0, 0x334155, 0.25, 0.25, 0.85);
    const redGlow = glowMat(0xef4444, 0.95);

    // Heavy armored blast vault chassis clamping the node
    const vaultBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.84), darkArmor);
    vaultBase.position.y = 0.11;
    vaultBase.castShadow = true;
    root.add(vaultBase);

    // Twin interlocking vault doors
    const doorGeo = new THREE.BoxGeometry(0.36, 0.48, 0.68);
    const doorL = new THREE.Mesh(doorGeo, steel);
    doorL.position.set(-0.21, 0.42, 0);
    doorL.castShadow = true;
    const doorR = new THREE.Mesh(doorGeo, steel);
    doorR.position.set(0.21, 0.42, 0);
    doorR.castShadow = true;
    root.add(doorL, doorR);
    parts.hitMeshes.push(doorL, doorR);

    // Central crimson air-gap laser lock seam
    const lockBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.74), redGlow);
    lockBar.position.y = 0.43;
    root.add(lockBar);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.16, 6), darkArmor);
    topCap.position.y = 0.74;
    root.add(topCap);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), redGlow);
    beacon.position.y = 0.92;
    root.add(beacon);
    parts.rotors.push({ mesh: beacon, axis: 'y', speed: 2.8 });

    if (tower.level >= 2) {
      // Lv2 Dual-Break Isolator: heavy cross hydraulic pistons + reinforced corner braces
      const braceGeo = new THREE.BoxGeometry(0.14, 0.72, 0.14);
      for (const [bx, bz] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) {
        const b = new THREE.Mesh(braceGeo, steel);
        b.position.set(bx, 0.38, bz);
        root.add(b);
      }
      const guardRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 8, 24), glowMat(0xf87171, 0.9));
      guardRing.rotation.x = Math.PI / 2;
      guardRing.position.y = 0.84;
      root.add(guardRing);
      parts.rotors.push({ mesh: guardRing, axis: 'z', speed: -2.0 });
    }
  } else if (tower.type === 'interceptor') {
    const emerald = metalMat(0x10b981, 0x059669, 0.45);
    const cyanGlow = glowMat(0x34f5a8, 0.95);

    // Directional base pedestal with crisp fixed facing chevron!
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.18, 8), darkArmor);
    base.position.y = 0.09;
    base.castShadow = true;
    root.add(base);

    const dirChevron = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 3), cyanGlow);
    dirChevron.rotation.x = Math.PI / 2;
    const baseAngle = DIR_VECTORS[tower.dir].angle;
    const dv = DIR_VECTORS[tower.dir];
    dirChevron.position.set(dv.dx * 0.44, 0.11, dv.dz * 0.44);
    dirChevron.rotation.z = -baseAngle;
    root.add(dirChevron);

    // Rotational turret head
    const turret = new THREE.Group();
    turret.position.y = 0.38;
    turret.rotation.y = baseAngle;
    root.add(turret);
    parts.turret = turret;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.48), emerald);
    housing.castShadow = true;
    turret.add(housing);
    parts.hitMeshes.push(housing);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.08), cyanGlow);
    visor.position.set(0, 0.06, 0.25);
    turret.add(visor);

    const barrels = new THREE.Group();
    turret.add(barrels);
    parts.barrels = barrels;

    if (tower.level >= 2 && tower.branch === 'A') {
      // Branch A: Piercing Railgun — long twin electromagnetic accelerator blades
      const bladeGeo = new THREE.BoxGeometry(0.07, 0.14, 0.95);
      const bL = new THREE.Mesh(bladeGeo, brightAlloy);
      bL.position.set(-0.13, 0.02, 0.56);
      const bR = new THREE.Mesh(bladeGeo, brightAlloy);
      bR.position.set(0.13, 0.02, 0.56);
      const coreRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.92), glowMat(0x67e8f9, 0.98));
      coreRail.position.set(0, 0.02, 0.55);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.28), emerald);
      fin.position.set(0, 0.16, -0.05);
      barrels.add(bL, bR, coreRail);
      turret.add(fin);
    } else if (tower.level >= 2 && tower.branch === 'B') {
      // Branch B: Suppression Array — twin rotary cryo-pulse pods with spinning muzzle rings
      const cryoMat = glowMat(0x38bdf8, 0.95);
      for (const side of [-0.24, 0.24]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.62, 8), darkArmor);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side, 0.02, 0.36);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 16), cryoMat);
        ring.position.set(side, 0.02, 0.64);
        barrels.add(pod, ring);
        parts.rotors.push({ mesh: ring, axis: 'z', speed: side > 0 ? 5.0 : -5.0 });
      }
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.04, 0.14, 12), cryoMat);
      dish.position.set(0, 0.22, -0.05);
      turret.add(dish);
    } else {
      // Lv1 Rail barrel
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.64), brightAlloy);
      barrel.position.set(0, 0.02, 0.42);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.6), cyanGlow);
      strip.position.set(0, 0.07, 0.42);
      barrels.add(barrel, strip);
    }
  } else if (tower.type === 'sandbox') {
    const violet = metalMat(0x9333ea, 0x7e22ce, 0.55);
    const magGlow = glowMat(0xe879f9, 0.9);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.22, 8), darkArmor);
    base.position.y = 0.11;
    base.castShadow = true;
    root.add(base);

    // Floating holographic polyhedron core
    const poly = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), violet);
    poly.position.y = 0.66;
    poly.castShadow = true;
    root.add(poly);
    parts.hitMeshes.push(poly);
    parts.rotors.push({ mesh: poly, axis: 'y', speed: 1.5, bobBase: 0.66 });

    // Dual scanning radar rings
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.024, 8, 28), magGlow);
    r1.position.y = 0.66;
    r1.rotation.x = 0.65;
    root.add(r1);
    parts.rotors.push({ mesh: r1, axis: 'y', speed: 2.3 });

    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 8, 24), glowMat(0x38bdf8, 0.78));
    r2.position.y = 0.66;
    r2.rotation.z = 0.75;
    root.add(r2);
    parts.rotors.push({ mesh: r2, axis: 'x', speed: -2.0 });

    // Sweeping radar cone beam
    const sweep = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 2.95, 24, 1, 0, Math.PI * 0.26),
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    sweep.rotation.x = -Math.PI / 2;
    sweep.position.y = -baseY + 0.05;
    root.add(sweep);
    parts.rotors.push({ mesh: sweep, axis: 'z', speed: -1.65 });

    if (tower.level >= 2) {
      // Lv2 Quantum Unpack Sandbox: 3 orbiting crystal pylons
      const tri = new THREE.Group();
      tri.position.y = 0.72;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat(0xf0abfc, 0.95));
        p.position.set(Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46);
        tri.add(p);
      }
      root.add(tri);
      parts.rotors.push({ mesh: tri, axis: 'y', speed: -2.2 });
    }
  } else if (tower.type === 'repair') {
    const mint = metalMat(0x22c55e, 0x16a34a, 0.5);
    const mintGlow = glowMat(0x86efac, 0.95);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.2, 8), darkArmor);
    base.position.y = 0.1;
    base.castShadow = true;
    root.add(base);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.62, 6), brightAlloy);
    spire.position.y = 0.48;
    spire.castShadow = true;
    root.add(spire);
    parts.hitMeshes.push(spire);

    // Floating medical cross / nano core
    const crossGroup = new THREE.Group();
    crossGroup.position.y = 0.94;
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.09), mint);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.09), mint);
    crossGroup.add(c1, c2);
    root.add(crossGroup);
    parts.rotors.push({ mesh: crossGroup, axis: 'y', speed: 1.8, bobBase: 0.94 });

    // Orbiting repair drones (2 at Lv1, 4 at Lv2)
    const droneOrbit = new THREE.Group();
    droneOrbit.position.y = 0.68;
    const droneCount = tower.level >= 2 ? 4 : 2;
    for (let i = 0; i < droneCount; i++) {
      const a = (i * Math.PI * 2) / droneCount;
      const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), mintGlow);
      d.position.set(Math.cos(a) * 0.42, (i % 2) * 0.16 - 0.08, Math.sin(a) * 0.42);
      droneOrbit.add(d);
    }
    root.add(droneOrbit);
    parts.rotors.push({ mesh: droneOrbit, axis: 'y', speed: tower.level >= 2 ? 2.5 : 1.7 });

    if (tower.level >= 2) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 8, 24), mintGlow);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.94;
      root.add(halo);
    }
  }

  // Shared Status Overlay 1: Energy Shield Hex Dome (visible when tower.shield > 0)
  const { towerShieldMat } = getShieldMats(textures);
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 14, 10),
    towerShieldMat
  );
  shieldMesh.position.y = 0.52;
  shieldMesh.visible = false;
  root.add(shieldMesh);
  parts.shieldMesh = shieldMesh;

  // Shared Status Overlay 2: Ransomware Encryption Lock Cage (visible when tower.encryptTimer > 0)
  const encryptCage = new THREE.Group();
  encryptCage.position.y = 0.52;
  const cageWire = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.58, 0),
    glowMat(0xf43f5e, 0.9, true)
  );
  const lockRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.035, 6, 18),
    glowMat(0xfb7185, 1.0)
  );
  encryptCage.add(cageWire, lockRing);
  encryptCage.visible = false;
  root.add(encryptCage);
  parts.encryptCage = encryptCage;

  root.userData.parts = parts;
  return root;
}

export function updateTowerModel(mesh, tower, simTime) {
  const parts = mesh.userData.parts;
  if (!parts) return;

  // Continuous rotation & levitation animations (frozen when encrypted!)
  const frozen = tower.encryptTimer > 0;
  if (!frozen) {
    for (const r of parts.rotors) {
      r.mesh.rotation[r.axis] = simTime * r.speed;
      if (r.bobBase !== undefined) {
        r.mesh.position.y = r.bobBase + Math.sin(simTime * 2.8 + tower.id) * 0.05;
      }
    }
  }

  // Smooth turret aim yaw & weapon recoil
  if (parts.turret) {
    let diff = tower.aimYaw - parts.turret.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    parts.turret.rotation.y += diff * 0.22;

    if (parts.barrels) {
      parts.barrels.position.z = -tower.recoil * 0.14;
    } else if (tower.type === 'firewall') {
      parts.turret.position.z = tower.recoil * 0.09;
    }
  }

  // Firewall laser slats pulse via subtle thickness modulation (uses shared material)
  if (parts.slats.length > 0) {
    parts.slats.forEach((s, idx) => {
      s.scale.y = frozen ? 0.45 : 0.85 + Math.sin(simTime * 6 + idx * 1.4) * 0.35;
    });
  }

  // Hit flash reaction (subtle emissive highlight + recoil shudder, never generic scaling blink)
  if (tower.hitFlash > 0.02) {
    mesh.rotation.z = Math.sin(simTime * 55) * 0.055 * tower.hitFlash;
  } else {
    mesh.rotation.z = 0;
  }

  // Shield dome
  if (parts.shieldMesh) {
    parts.shieldMesh.visible = tower.shield > 0.5;
    if (parts.shieldMesh.visible) {
      parts.shieldMesh.rotation.y = simTime * 0.8;
      parts.shieldMesh.material.opacity = 0.34 + Math.sin(simTime * 4.5) * 0.1;
    }
  }

  // Encryption cage
  if (parts.encryptCage) {
    parts.encryptCage.visible = frozen;
    if (frozen) {
      parts.encryptCage.rotation.y = -simTime * 1.8;
      parts.encryptCage.children[1].rotation.x = simTime * 2.2;
    }
  }
}

export function createIsolatorModel(iso) {
  const root = new THREE.Group();
  root.position.set(iso.x, 0.02, iso.z);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.44, 0.16, 6),
    metalMat(0x27272a, 0x000000, 0, 0.4, 0.75)
  );
  base.position.y = 0.08;
  root.add(base);

  const pylon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 0.72, 6),
    metalMat(0xf97316, 0xea580c, 0.65)
  );
  pylon.position.y = 0.48;
  pylon.castShadow = true;
  root.add(pylon);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.032, 8, 20),
    glowMat(0xfb923c, 0.9)
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.52;
  root.add(ring);

  root.userData = { pylon, ring };
  return root;
}

export function updateIsolatorModel(mesh, iso, simTime) {
  const { ring } = mesh.userData;
  ring.position.y = 0.44 + Math.sin(simTime * 5.0) * 0.14;
  ring.rotation.z = simTime * 3.0;
  mesh.rotation.z = iso.hitFlash > 0.05 ? Math.sin(simTime * 60) * 0.09 * iso.hitFlash : 0;
}

// =========================================================================
// ENEMY & BOSS 3D MODELS (Articulated motion, Trojan morph, Boss phases)
// =========================================================================

export function createEnemyModel(enemy, textures) {
  const root = new THREE.Group();
  root.position.set(enemy.x, enemy.y, enemy.z);

  const obsidian = metalMat(0x1f1218, 0x1a050b, 0.25, 0.35, 0.72);
  const crimson = metalMat(0xe11d48, 0xbe123c, 0.72, 0.25, 0.55);
  const acidRed = glowMat(0xff3b5c, 0.98);
  const ember = glowMat(0xf97316, 0.95);

  const parts = {
    type: enemy.type,
    segments: [],
    orbiters: [],
    legs: [],
    rotors: [],
    wings: [],
    plates: [],
    disguiseGroup: null,
    revealedGroup: null,
    cloakMaterials: [],
    phase2Extras: null,
    phase3Extras: null,
    groundShadowDot: null,
    bodyGroup: new THREE.Group(),
  };
  root.add(parts.bodyGroup);

  if (enemy.type === 'worm') {
    // 4 articulated undulating armored crimson-obsidian segments + twin mandibles
    const radii = [0.16, 0.14, 0.12, 0.095];
    radii.forEach((r, idx) => {
      const seg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(r, 1), idx === 0 ? crimson : obsidian);
      body.scale.set(1.0, 0.82, 1.2);
      body.castShadow = true;
      const spine = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, r * 1.1, 4), ember);
      spine.position.y = r * 0.85;
      seg.add(body, spine);
      if (idx === 0) {
        const jawL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 4), acidRed);
        jawL.rotation.x = Math.PI / 2;
        jawL.position.set(-0.08, -0.02, 0.18);
        const jawR = jawL.clone();
        jawR.position.x = 0.08;
        seg.add(jawL, jawR);
      }
      seg.position.set(0, 0.18, -idx * 0.2);
      parts.bodyGroup.add(seg);
      parts.segments.push(seg);
    });
  } else if (enemy.type === 'flood') {
    // Surging cluster of spiky crimson-gold battering cores orbiting a plasma heart
    const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), crimson);
    heart.position.y = 0.36;
    heart.castShadow = true;
    parts.bodyGroup.add(heart);

    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), i % 2 === 0 ? obsidian : ember);
      spike.position.set(Math.cos(a) * 0.32, 0.34 + (i % 2) * 0.08, Math.sin(a) * 0.32);
      spike.rotation.z = -Math.cos(a) * 1.1;
      spike.rotation.x = Math.sin(a) * 1.1;
      spike.castShadow = true;
      parts.bodyGroup.add(spike);
      parts.orbiters.push({ mesh: spike, baseA: a, radius: 0.32 });
    }
  } else if (enemy.type === 'trojan') {
    // MODE A: Disguised Normal Data Packet (serene cyan translucent cube)
    const disg = new THREE.Group();
    disg.position.y = 0.32;
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.32),
      metalMat(0x38bdf8, 0x0284c7, 0.55, 0.2, 0.4)
    );
    const wire = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.38),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, wireframe: true, transparent: true, opacity: 0.75 })
    );
    disg.add(cube, wire);
    parts.bodyGroup.add(disg);
    parts.disguiseGroup = disg;

    // MODE B: Revealed Crimson Spider-Frame Malware (4 articulated legs + glowing eye!)
    const rev = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.21, 0), obsidian);
    core.position.y = 0.32;
    core.castShadow = true;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), glowMat(0xe879f9, 1));
    eye.position.set(0, 0.34, 0.16);
    rev.add(core, eye);

    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const zOff = i % 2 === 0 ? 0.1 : -0.1;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), crimson);
      leg.position.set(side * 0.22, 0.2, zOff);
      leg.rotation.z = side * -0.55;
      rev.add(leg);
      parts.legs.push({ mesh: leg, side, phase: i * 1.6 });
    }
    rev.visible = !enemy.disguised;
    disg.visible = enemy.disguised;
    parts.bodyGroup.add(rev);
    parts.revealedGroup = rev;
  } else if (enemy.type === 'ransom') {
    // Tall hovering crimson obelisk-mech with spinning spiked padlock halo & twin siphon arms
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.58, 6), obsidian);
    body.position.y = 0.45;
    body.castShadow = true;
    parts.bodyGroup.add(body);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.18), acidRed);
    visor.position.set(0, 0.58, 0.12);
    parts.bodyGroup.add(visor);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 6, 16), glowMat(0xf43f5e, 0.95));
    halo.position.y = 0.82;
    parts.bodyGroup.add(halo);
    parts.rotors.push({ mesh: halo, axis: 'y', speed: 2.8 });

    // Twin articulated siphon arms
    for (const side of [-0.26, 0.26]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.36), crimson);
      arm.position.set(side, 0.46, 0.14);
      parts.bodyGroup.add(arm);
      parts.plates.push(arm);
    }
  } else if (enemy.type === 'rogueap') {
    // Flying twin-rotor stealth drone at y=2.35 + vertical projection dot on ground!
    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), obsidian);
    hull.scale.set(1.25, 0.45, 1.45);
    hull.castShadow = true;
    parts.bodyGroup.add(hull);

    const dish = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 18), glowMat(0xec4899, 0.95));
    dish.rotation.x = Math.PI / 2;
    dish.position.y = -0.1;
    parts.bodyGroup.add(dish);

    for (const side of [-0.34, 0.34]) {
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.07), crimson);
      boom.position.set(side * 0.5, 0.04, 0);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.05), glowMat(0xf9a8d4, 0.9));
      blade.position.set(side, 0.09, 0);
      parts.bodyGroup.add(boom, blade);
      parts.rotors.push({ mesh: blade, axis: 'y', speed: side > 0 ? 18 : -18 });
    }

    // Subtle ground footprint projection ring + tether so player reads exact grid coords!
    const groundDot = new THREE.Group();
    const gRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 16),
      new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    gRing.rotation.x = -Math.PI / 2;
    gRing.position.y = -enemy.y + 0.04;
    const tether = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, enemy.y - 0.1, 4),
      new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.22, depthWrite: false })
    );
    tether.position.y = -enemy.y * 0.5;
    groundDot.add(gRing, tether);
    root.add(groundDot);
  } else if (enemy.type === 'packer') {
    // Floating armored hex-carrier with 3 hinged shield-emitter plates
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 6), metalMat(0xd97706, 0xb45309, 0.55));
    core.position.y = 0.42;
    core.castShadow = true;
    parts.bodyGroup.add(core);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const pivot = new THREE.Group();
      pivot.position.y = 0.42;
      pivot.rotation.y = a;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.07), obsidian);
      plate.position.set(0, 0, 0.26);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), glowMat(0xfde047, 0.95));
      trim.position.set(0, 0.1, 0.27);
      pivot.add(plate, trim);
      parts.bodyGroup.add(pivot);
      parts.plates.push(pivot);
    }
  } else if (enemy.type === 'boss_wankui') {
    // BOSS 1: 万傀 — Massive 6-legged articulated Botnet Spider Dreadnought
    const thorax = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), obsidian);
    thorax.scale.set(1.15, 0.75, 1.3);
    thorax.position.y = 0.68;
    thorax.castShadow = true;
    parts.bodyGroup.add(thorax);

    const hiveCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowMat(0xff3b30, 0.95));
    hiveCore.position.set(0, 1.02, -0.05);
    parts.bodyGroup.add(hiveCore);
    parts.rotors.push({ mesh: hiveCore, axis: 'y', speed: 2.2 });

    // 6 articulated mechanical legs
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const row = (i % 3) - 1;
      const legGroup = new THREE.Group();
      legGroup.position.set(side * 0.42, 0.54, row * 0.34);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.11, 0.12), crimson);
      upper.position.set(side * 0.22, 0.06, 0);
      upper.rotation.z = side * 0.35;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.11), obsidian);
      lower.position.set(side * 0.44, -0.22, 0);
      legGroup.add(upper, lower);
      parts.bodyGroup.add(legGroup);
      parts.legs.push({ mesh: legGroup, side, phase: i * 1.15 });
    }

    // Phase 2 furnace crown & orbiting botnet drones
    const p2 = new THREE.Group();
    p2.position.y = 1.05;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const drone = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), ember);
      drone.position.set(Math.cos(a) * 0.72, 0.15, Math.sin(a) * 0.72);
      p2.add(drone);
    }
    p2.visible = enemy.phase >= 2;
    parts.bodyGroup.add(p2);
    parts.phase2Extras = p2;
  } else if (enemy.type === 'boss_mirage') {
    // BOSS 2: 蜃楼 — Towering Hovering Optical Prism + 4 Orbiting Mirror Monoliths
    const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), crimson);
    spire.scale.set(0.85, 1.85, 0.85);
    spire.position.y = 1.05;
    spire.castShadow = true;
    parts.bodyGroup.add(spire);
    parts.rotors.push({ mesh: spire, axis: 'y', speed: 1.4 });

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 8, 32), glowMat(0xc084fc, 0.92));
    ringA.position.y = 1.05;
    ringA.rotation.x = 0.7;
    parts.bodyGroup.add(ringA);
    parts.rotors.push({ mesh: ringA, axis: 'y', speed: 2.2 });

    const mirrorRing = new THREE.Group();
    mirrorRing.position.y = 1.05;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.68, 0.34), metalMat(0x2e1065, 0xa855f7, 0.7));
      m.position.set(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68);
      m.rotation.y = -a;
      mirrorRing.add(m);
    }
    parts.bodyGroup.add(mirrorRing);
    parts.orbiters.push({ mesh: mirrorRing });

    const p2 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 8, 32), glowMat(0xf43f5e, 0.95));
    p2.position.y = 1.05;
    p2.rotation.z = 0.65;
    p2.visible = enemy.phase >= 2;
    parts.bodyGroup.add(p2);
    parts.phase2Extras = p2;
  } else if (enemy.type === 'boss_shadow') {
    // BOSS 3: 蛰影 — Winged Cyber-Phantom Apex Predator (3 Visual Phases!)
    const cloakObsidian = new THREE.MeshStandardMaterial({
      color: 0x160910,
      emissive: 0x9f1239,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.22,
      transparent: true,
      opacity: enemy.cloaked ? 0.36 : 1.0,
    });
    const cloakGlow = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: enemy.cloaked ? 0.45 : 0.98,
    });
    parts.cloakMaterials.push(cloakObsidian, cloakGlow);

    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.15, 6), cloakObsidian);
    torso.rotation.x = Math.PI;
    torso.position.y = 0.95;
    torso.castShadow = true;
    parts.bodyGroup.add(torso);

    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), cloakObsidian);
    head.position.set(0, 1.48, 0.08);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.16), cloakGlow);
    visor.position.set(0, 1.5, 0.2);
    parts.bodyGroup.add(head, visor);

    // Twin articulated swept blade wings!
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.28, 1.12, -0.05);
      const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.24), cloakObsidian);
      blade1.position.set(side * 0.48, 0.18, -0.1);
      blade1.rotation.z = side * 0.32;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.05, 0.08), cloakGlow);
      edge.position.set(side * 0.48, 0.26, 0.02);
      edge.rotation.z = side * 0.32;
      const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.18), cloakObsidian);
      blade2.position.set(side * 0.38, -0.12, -0.16);
      blade2.rotation.z = side * -0.18;
      wing.add(blade1, edge, blade2);
      parts.bodyGroup.add(wing);
      parts.wings.push({ mesh: wing, side });
    }

    // Phase 2 Armor Pauldrons (Privilege Escalation)
    const p2 = new THREE.Group();
    const goldMat = metalMat(0xf59e0b, 0xd97706, 0.7);
    for (const side of [-0.42, 0.42]) {
      const pauldron = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
      pauldron.position.set(side, 1.32, 0.05);
      p2.add(pauldron);
    }
    p2.visible = enemy.phase >= 2;
    parts.bodyGroup.add(p2);
    parts.phase2Extras = p2;

    // Phase 3 Crimson Overdrive Lockdown Blades (Sabotage)
    const p3 = new THREE.Group();
    p3.position.y = 1.05;
    const odRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.055, 8, 32), glowMat(0xff2a55, 0.98));
    odRing.rotation.x = Math.PI / 2;
    p3.add(odRing);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 4), glowMat(0xf97316, 0.95));
      spike.position.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9);
      spike.rotation.z = -Math.cos(a) * 1.4;
      spike.rotation.x = Math.sin(a) * 1.4;
      p3.add(spike);
    }
    p3.visible = enemy.phase >= 3;
    parts.bodyGroup.add(p3);
    parts.phase3Extras = p3;
  }

  // Shared Enemy Energy Shield Bubble (Packer shield)
  const { enemyShieldMat } = getShieldMats(textures);
  const shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(enemy.isBoss ? 0.92 : 0.44, 12, 8),
    enemyShieldMat
  );
  shieldBubble.position.y = enemy.isBoss ? 0.9 : 0.36;
  shieldBubble.visible = false;
  parts.bodyGroup.add(shieldBubble);
  parts.shieldBubble = shieldBubble;

  // Shared Trapped Snare Lattice (Honeypot skill)
  const trapRing = new THREE.Mesh(
    new THREE.TorusGeometry(enemy.isBoss ? 0.72 : 0.36, 0.035, 6, 18),
    glowMat(0xfde047, 0.95)
  );
  trapRing.rotation.x = Math.PI / 2;
  trapRing.position.y = 0.24;
  trapRing.visible = false;
  root.add(trapRing);
  parts.trapRing = trapRing;

  root.userData.parts = parts;
  return root;
}

export function updateEnemyModel(mesh, enemy, simTime) {
  const parts = mesh.userData.parts;
  if (!parts) return;

  mesh.position.set(enemy.x, enemy.y, enemy.z);

  // Smooth yaw alignment
  let diff = enemy.yaw - parts.bodyGroup.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  parts.bodyGroup.rotation.y += diff * 0.28;

  const p = enemy.animPhase;

  // Attack lunge motion (continuous physical lunge, NOT simple blink!)
  const lunge = Math.sin(enemy.attackAnim * Math.PI) * 0.22;
  parts.bodyGroup.position.z = Math.cos(parts.bodyGroup.rotation.y) * lunge;
  parts.bodyGroup.position.x = Math.sin(parts.bodyGroup.rotation.y) * lunge;

  // Hit recoil tilt
  parts.bodyGroup.rotation.z = enemy.hitFlash > 0.05 ? Math.sin(simTime * 55) * 0.14 * enemy.hitFlash : 0;

  if (enemy.type === 'worm') {
    parts.segments.forEach((seg, i) => {
      seg.position.x = Math.sin(p * 1.4 - i * 0.95) * 0.095;
      seg.position.y = 0.16 + Math.abs(Math.sin(p * 1.4 - i * 0.8)) * 0.055;
      seg.rotation.y = Math.cos(p * 1.4 - i * 0.95) * 0.32;
    });
  } else if (enemy.type === 'flood') {
    parts.orbiters.forEach((o, i) => {
      const a = o.baseA + simTime * 3.4;
      const r = o.radius + Math.sin(simTime * 6 + i) * 0.04 + enemy.attackAnim * 0.12;
      o.mesh.position.x = Math.cos(a) * r;
      o.mesh.position.z = Math.sin(a) * r;
    });
  } else if (enemy.type === 'trojan') {
    if (parts.disguiseGroup && parts.revealedGroup) {
      parts.disguiseGroup.visible = enemy.disguised;
      parts.revealedGroup.visible = !enemy.disguised;
      if (enemy.disguised) {
        parts.disguiseGroup.rotation.y = simTime * 1.6;
        parts.disguiseGroup.rotation.x = simTime * 0.9;
        parts.disguiseGroup.position.y = 0.32 + Math.sin(simTime * 3.2) * 0.05;
      } else {
        for (const l of parts.legs) {
          l.mesh.rotation.y = Math.sin(p * 2.2 + l.phase) * 0.45;
          l.mesh.rotation.z = l.side * (-0.55 + Math.cos(p * 2.2 + l.phase) * 0.2);
        }
      }
    }
  } else if (enemy.type === 'ransom') {
    parts.bodyGroup.position.y = Math.sin(simTime * 3.0 + enemy.id) * 0.07;
    parts.plates.forEach((arm, idx) => {
      arm.rotation.x = -enemy.attackAnim * 0.55 + Math.sin(simTime * 4 + idx) * 0.1;
    });
  } else if (enemy.type === 'rogueap') {
    parts.bodyGroup.position.y = Math.sin(simTime * 4.0 + enemy.id) * 0.09;
    parts.bodyGroup.rotation.x = 0.16; // Forward flight pitch
  } else if (enemy.type === 'packer') {
    const flare = Math.max(0, 1 - Math.min(1, enemy.abilityCooldown / 0.8));
    parts.plates.forEach((pv, i) => {
      pv.rotation.y = (i * Math.PI * 2) / 3 + simTime * 1.3;
      pv.children[0].position.z = 0.25 + flare * 0.14;
      pv.children[1].position.z = 0.26 + flare * 0.14;
    });
  } else if (enemy.type === 'boss_wankui') {
    for (const l of parts.legs) {
      l.mesh.rotation.y = Math.sin(p * 1.6 + l.phase) * 0.35;
      l.mesh.position.y = 0.54 + Math.max(0, Math.cos(p * 1.6 + l.phase)) * 0.12;
    }
    if (parts.phase2Extras) {
      parts.phase2Extras.visible = enemy.phase >= 2;
      if (parts.phase2Extras.visible) parts.phase2Extras.rotation.y = simTime * 2.4;
    }
  } else if (enemy.type === 'boss_mirage') {
    parts.bodyGroup.position.y = Math.sin(simTime * 2.2) * 0.12;
    const mult = enemy.phase >= 2 ? 3.2 : 1.1;
    if (parts.orbiters[0]) parts.orbiters[0].mesh.rotation.y = simTime * mult;
    if (parts.phase2Extras) {
      parts.phase2Extras.visible = enemy.phase >= 2;
      if (parts.phase2Extras.visible) parts.phase2Extras.rotation.x = simTime * 2.6;
    }
  } else if (enemy.type === 'boss_shadow') {
    parts.bodyGroup.position.y = Math.sin(simTime * 2.8) * 0.12;
    const wingAmp = enemy.phase >= 3 ? 0.38 : 0.22;
    for (const w of parts.wings) {
      w.mesh.rotation.y = w.side * (-0.25 + Math.sin(simTime * 3.8) * wingAmp);
    }
    const isStealthed = enemy.cloaked && enemy.revealedTempTimer <= 0;
    for (const mat of parts.cloakMaterials) {
      mat.opacity = isStealthed ? 0.32 : 1.0;
    }
    if (parts.phase2Extras) parts.phase2Extras.visible = enemy.phase >= 2;
    if (parts.phase3Extras) {
      parts.phase3Extras.visible = enemy.phase >= 3;
      if (parts.phase3Extras.visible) parts.phase3Extras.rotation.y = -simTime * 3.2;
    }
  }

  for (const r of parts.rotors) {
    r.mesh.rotation[r.axis] = simTime * r.speed;
  }

  if (parts.shieldBubble) {
    parts.shieldBubble.visible = enemy.shield > 0.5;
    if (parts.shieldBubble.visible) {
      parts.shieldBubble.rotation.y = simTime * 1.4;
    }
  }

  if (parts.trapRing) {
    parts.trapRing.visible = enemy.trappedTimer > 0.05;
    if (parts.trapRing.visible) {
      parts.trapRing.rotation.z = simTime * 4.5;
    }
  }
}
