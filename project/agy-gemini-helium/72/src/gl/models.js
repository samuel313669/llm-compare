/**
 * Articulated multi-part 3D rig emitters for towers (Lv1/Lv2/branches), enemies, bosses, and map structures.
 * Calls draw(meshName, modelMatrix, colorRgb, emissiveRgb, opts) supplied by Renderer.
 */
import { BOSS_DEFS, ENEMY_DEFS, ENTRY_COLORS, EXIT_COLORS, GAME_CONSTANTS, TOWER_DEFS } from '../data.js';
import { hexToRgb, mat4TRS } from './math.js';

const tmpM = new Float32Array(16);

function emit(draw, mesh, x, y, z, ry, sx, sy, sz, col, emi = [0, 0, 0], opts = null) {
  mat4TRS(x, y, z, ry, sx, sy, sz, opts?.rx || 0, opts?.rz || 0, tmpM);
  draw(mesh, tmpM, col, emi, opts);
}

export function drawTowerModel(draw, tower, baseHeight, t, tile) {
  const x = tower.x;
  const z = tower.z;
  const pop = 0.45 + 0.55 * Math.min(1, tower.buildAnim);
  const flash = tower.hitFlash > 0 ? 0.65 : 0;
  const enc = tower.encryptedTimer > 0;
  const encPulse = enc ? 0.45 + 0.4 * Math.sin(t * 10) : 0;
  const hitAdd = (c) => [
    Math.min(1, c[0] + flash + encPulse * 0.45),
    Math.min(1, c[1] + flash * 0.2 - encPulse * 0.25),
    Math.min(1, c[2] + flash * 0.2 + encPulse * 0.55),
  ];

  const baseMetal = [0.70, 0.78, 0.86];
  const darkMetal = [0.16, 0.24, 0.32];
  const lv2 = tower.level >= 2;
  const y0 = baseHeight;
  const rec = tower.recoil * 0.12;

  // Encrypted translucent cage halo
  if (enc) {
    emit(draw, 'torus', x, y0 + 0.65, z, t * 2.5, 0.92, 0.92, 0.92, [0.85, 0.32, 1.0], [0.65, 0.18, 0.9], { rx: Math.sin(t * 2) * 0.5, alpha: 0.75 });
  }
  // Shield dome when shielded
  if (tower.shield > 0) {
    emit(draw, 'sphere', x, y0 + 0.48, z, t * 0.7, 1.18, 1.12, 1.18, [0.25, 0.92, 0.72], [0.12, 0.55, 0.45], { alpha: 0.24, additive: true });
  }

  // Ground anchor pedestal
  emit(draw, 'cyl', x, y0 + 0.08 * pop, z, Math.PI / 4, 0.76, 0.16 * pop, 0.76, darkMetal, [0, 0, 0]);

  if (tower.type === 'firewall') {
    const cyan = hexToRgb(TOWER_DEFS.firewall.accent);
    const emi = hitAdd([cyan[0] * 0.55, cyan[1] * 0.55, cyan[2] * 0.55]);
    const rot = -tower.aimAngle;
    // Heavy chamfered bastion wall
    emit(draw, 'box', x, y0 + 0.36 * pop, z, rot, lv2 ? 0.50 : 0.40, 0.58 * pop, lv2 ? 0.88 : 0.78, baseMetal, hitAdd([0, 0, 0]));
    // Front glowing hex barrier panel
    emit(draw, 'box', x + Math.cos(tower.aimAngle) * 0.24, y0 + 0.40 * pop, z + Math.sin(tower.aimAngle) * 0.24, rot, 0.08, 0.44 * pop, lv2 ? 0.80 : 0.68, cyan, emi, { alpha: 0.88 });
    // Armored side pylons
    for (const s of [-0.34, 0.34]) {
      const px = x - Math.sin(tower.aimAngle) * s;
      const pz = z + Math.cos(tower.aimAngle) * s;
      emit(draw, 'box', px, y0 + (lv2 ? 0.52 : 0.44) * pop, pz, rot, 0.22, (lv2 ? 0.74 : 0.60) * pop, 0.22, darkMetal, [0, 0, 0]);
      emit(draw, 'box', px, y0 + (lv2 ? 0.86 : 0.70) * pop, pz, rot, 0.14, 0.10, 0.14, cyan, emi);
    }
    if (lv2) {
      // Twin top barrier crest & kinetic pulse horns
      emit(draw, 'torus', x, y0 + 0.72 * pop, z, t * 1.4, 0.65, 0.65, 0.65, cyan, emi);
    }
    return;
  }

  if (tower.type === 'honeypot') {
    const amber = tower.branch === 'abyss' ? [0.76, 0.42, 1.0] : hexToRgb(TOWER_DEFS.honeypot.accent);
    const emi = hitAdd([amber[0] * 0.62, amber[1] * 0.52, amber[2] * 0.35]);
    const bob = Math.sin(t * 3.1 + tower.id) * 0.05;
    // Hexagonal decoy pedestal
    emit(draw, 'cyl', x, y0 + 0.28 * pop, z, t * 0.4, 0.56, 0.38 * pop, 0.56, [0.28, 0.26, 0.22], [0, 0, 0]);
    // Central bait crystal / lure beacon
    emit(draw, 'oct', x, y0 + (0.68 + bob) * pop, z, t * 1.8, lv2 ? 0.48 : 0.38, lv2 ? 0.68 : 0.54, lv2 ? 0.48 : 0.38, amber, emi);
    // Floating decoy ring
    emit(draw, 'torus', x, y0 + (0.60 + bob * 0.5) * pop, z, -t * 1.6, 0.72, 0.72, 0.72, amber, emi);

    if (tower.branch === 'mirror') {
      // Twin golden holographic decoy satellites
      for (let i = 0; i < 3; i++) {
        const a = t * 2.1 + (i * Math.PI * 2) / 3;
        emit(draw, 'oct', x + Math.cos(a) * 0.38, y0 + 0.72 + Math.sin(t * 3 + i) * 0.06, z + Math.sin(a) * 0.38, a, 0.16, 0.24, 0.16, [1.0, 0.86, 0.35], [0.75, 0.55, 0.12]);
      }
    } else if (tower.branch === 'abyss') {
      // Containment cage prongs pointing inward
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        emit(draw, 'box', x + Math.cos(a) * 0.32, y0 + 0.66, z + Math.sin(a) * 0.32, -a, 0.09, 0.72, 0.09, [0.28, 0.18, 0.40], emi);
      }
      emit(draw, 'torus', x, y0 + 0.94, z, t * 2.6, 0.68, 0.68, 0.68, [0.72, 0.38, 1.0], [0.5, 0.2, 0.8]);
    }
    return;
  }

  if (tower.type === 'gate') {
    const blue = hexToRgb(TOWER_DEFS.gate.accent);
    const emi = hitAdd([blue[0] * 0.65, blue[1] * 0.65, blue[2] * 0.65]);
    // Massive dual-bulkhead optical diode airgap gate sealing the junction
    emit(draw, 'box', x, y0 + 0.42 * pop, z, 0, 0.86, 0.72 * pop, 0.86, darkMetal, hitAdd([0, 0, 0]));
    // Heavy chamfered top cap & optical cross-bars
    emit(draw, 'box', x, y0 + 0.78 * pop, z, Math.PI / 4, 0.72, 0.18 * pop, 0.72, baseMetal, [0, 0, 0]);
    for (const s of [-0.28, 0.28]) {
      emit(draw, 'box', x + s, y0 + (lv2 ? 0.92 : 0.72) * pop, z, 0, 0.18, (lv2 ? 0.75 : 0.45) * pop, 0.56, blue, emi);
    }
    // Pulsing central diode barrier crystal
    emit(draw, 'oct', x, y0 + (lv2 ? 1.15 : 0.98) * pop + Math.sin(t * 2.5) * 0.04, z, t * 1.1, lv2 ? 0.34 : 0.25, lv2 ? 0.5 : 0.36, lv2 ? 0.34 : 0.25, [0.45, 0.92, 1.0], emi);
    if (lv2) {
      emit(draw, 'torus', x, y0 + 1.08 * pop, z, t * 1.5, 0.78, 0.78, 0.78, blue, emi);
    }
    return;
  }

  if (tower.type === 'interceptor') {
    const cyan = tower.branch === 'pierce' ? [1.0, 0.80, 0.30] : (tower.branch === 'suppress' ? [0.28, 0.96, 1.0] : hexToRgb(TOWER_DEFS.interceptor.accent));
    const emi = hitAdd([cyan[0] * 0.65, cyan[1] * 0.65, cyan[2] * 0.65]);
    const rot = -tower.aimAngle;
    const fx = Math.cos(tower.aimAngle);
    const fz = Math.sin(tower.aimAngle);
    // Turret swivel base
    emit(draw, 'cyl', x, y0 + 0.30 * pop, z, 0, 0.62, 0.36 * pop, 0.62, darkMetal, [0, 0, 0]);
    // Main armored pod
    emit(draw, 'box', x - fx * rec, y0 + 0.58 * pop, z - fz * rec, rot, 0.56, 0.30 * pop, 0.46, baseMetal, hitAdd([0, 0, 0]));
    // Facing chevron glow indicator on front deck so player sees facing direction unmistakably!
    const faceAng = tower.facing * Math.PI * 0.5;
    emit(draw, 'box', x + Math.cos(faceAng) * 0.36, y0 + 0.17, z + Math.sin(faceAng) * 0.36, -faceAng, 0.20, 0.08, 0.36, cyan, emi);

    if (tower.branch === 'pierce') {
      // Long dual-rail electromagnetic railgun
      for (const s of [-0.11, 0.11]) {
        const ox = -fz * s;
        const oz = fx * s;
        emit(draw, 'box', x + fx * (0.42 - rec) + ox, y0 + 0.62 * pop, z + fz * (0.42 - rec) + oz, rot, 0.92, 0.12, 0.10, darkMetal, [0, 0, 0]);
        emit(draw, 'box', x + fx * (0.58 - rec) + ox, y0 + 0.62 * pop, z + fz * (0.58 - rec) + oz, rot, 0.50, 0.06, 0.06, cyan, emi);
      }
      emit(draw, 'torus', x + fx * 0.35, y0 + 0.62, z + fz * 0.35, rot, 0.32, 0.32, 0.32, cyan, emi, { rz: Math.PI / 2 });
    } else if (tower.branch === 'suppress') {
      // Wide tri-emitter rapid suppressor head
      emit(draw, 'cyl', x + fx * (0.30 - rec), y0 + 0.62 * pop, z + fz * (0.30 - rec), rot, 0.36, 0.42, 0.36, cyan, emi, { rz: Math.PI / 2 });
      for (const s of [-0.24, 0, 0.24]) {
        const ox = -fz * s;
        const oz = fx * s;
        emit(draw, 'cyl', x + fx * (0.48 - rec) + ox, y0 + 0.60, z + fz * (0.48 - rec) + oz, rot, 0.12, 0.26, 0.12, [0.9, 0.98, 1.0], emi, { rz: Math.PI / 2 });
      }
      emit(draw, 'torus', x + fx * 0.40, y0 + 0.62, z + fz * 0.40, t * 4, 0.42, 0.42, 0.42, cyan, emi, { rz: Math.PI / 2 });
    } else {
      // Classic crisp twin-coil pulse cannon
      emit(draw, 'cyl', x + fx * (0.36 - rec), y0 + 0.60 * pop, z + fz * (0.36 - rec), rot, 0.16, 0.60, 0.16, darkMetal, [0, 0, 0], { rz: Math.PI / 2 });
      emit(draw, 'box', x + fx * (0.58 - rec), y0 + 0.60 * pop, z + fz * (0.58 - rec), rot, 0.20, 0.14, 0.14, cyan, emi);
    }
    return;
  }

  if (tower.type === 'sandbox') {
    const orange = hexToRgb(TOWER_DEFS.sandbox.accent);
    const emi = hitAdd([orange[0] * 0.65, orange[1] * 0.55, orange[2] * 0.25]);
    const spin = t * (lv2 ? 1.8 : 1.1);
    const lift = Math.sin(t * 2.4 + tower.id) * 0.05;
    // Heavy octagonal scanner deck
    emit(draw, 'cyl', x, y0 + 0.24 * pop, z, 0, 0.72, 0.28 * pop, 0.72, darkMetal, [0, 0, 0]);
    // Rotating glass containment cube core
    emit(draw, 'box', x, y0 + (0.72 + lift) * pop, z, spin, lv2 ? 0.54 : 0.44, lv2 ? 0.54 : 0.44, lv2 ? 0.54 : 0.44, orange, emi, { alpha: 0.42, rx: 0.35, rz: 0.25 });
    emit(draw, 'oct', x, y0 + (0.72 + lift) * pop, z, -spin * 1.4, lv2 ? 0.32 : 0.24, lv2 ? 0.32 : 0.24, lv2 ? 0.32 : 0.24, [1.0, 0.9, 0.55], emi);
    // Radar sweep ring
    emit(draw, 'torus', x, y0 + 0.44 * pop, z, spin * 1.6, lv2 ? 0.88 : 0.72, lv2 ? 0.88 : 0.72, lv2 ? 0.88 : 0.72, orange, emi);
    if (lv2) {
      emit(draw, 'torus', x, y0 + 0.78 * pop, z, -spin * 2.1, 0.74, 0.74, 0.74, [1.0, 0.82, 0.35], emi, { rx: Math.PI / 3 });
    }
    return;
  }

  if (tower.type === 'repair') {
    const mint = hexToRgb(TOWER_DEFS.repair.accent);
    const emi = hitAdd([mint[0] * 0.65, mint[1] * 0.65, mint[2] * 0.55]);
    const lift = Math.sin(t * 2.6 + tower.id) * 0.06;
    // White-teal medical cyber plinth
    emit(draw, 'cyl', x, y0 + 0.26 * pop, z, 0, 0.60, 0.34 * pop, 0.60, baseMetal, [0, 0, 0]);
    // Cross-shaped glowing repair emblem on top core
    emit(draw, 'box', x, y0 + (0.78 + lift) * pop, z, t * 0.9, 0.46, 0.14, 0.16, mint, emi);
    emit(draw, 'box', x, y0 + (0.78 + lift) * pop, z, t * 0.9, 0.16, 0.46, 0.16, mint, emi);
    // Orbiting nanite rings
    emit(draw, 'torus', x, y0 + (0.76 + lift) * pop, z, t * 1.8, lv2 ? 0.80 : 0.65, lv2 ? 0.80 : 0.65, lv2 ? 0.80 : 0.65, mint, emi, { rx: 0.45 });
    if (lv2) {
      emit(draw, 'torus', x, y0 + (0.78 + lift) * pop, z, -t * 2.1, 0.84, 0.84, 0.84, [1.0, 0.92, 0.55], [0.65, 0.55, 0.2], { rz: -0.65 });
      for (const s of [-0.38, 0.38]) {
        emit(draw, 'sphere', x + Math.cos(t * 2.2) * s, y0 + 0.86 + lift, z + Math.sin(t * 2.2) * s, 0, 0.16, 0.16, 0.16, mint, emi);
      }
    }
  }
}

export function drawEnemyModel(draw, e, t) {
  const x = e.x;
  const z = e.z;
  const y = e.y;
  const rot = -e.angle;
  const flash = e.hitFlash > 0 ? 0.72 : 0;
  const slowTint = e.slowTimer > 0 ? [0.1, 0.35, 0.55] : [0, 0, 0];
  const bodyCol = (base) => [
    Math.min(1, base[0] + flash + slowTint[0] * 0.4),
    Math.min(1, base[1] + flash + slowTint[1] * 0.4),
    Math.min(1, base[2] + flash + slowTint[2] * 0.5),
  ];

  // Enemy shield shell
  if (e.shield > 0) {
    const sScale = e.isBoss ? 2.1 : (e.type === 'flood' ? 1.15 : 0.82);
    emit(draw, 'sphere', x, y + (e.isBoss ? 0.95 : 0.38), z, t * 1.1, sScale, sScale * 0.95, sScale, [0.42, 0.78, 1.0], [0.22, 0.45, 0.85], { alpha: 0.24, additive: true });
  }
  // Snared ring
  if (e.snaredTimer > 0) {
    emit(draw, 'torus', x, y + 0.16, z, t * 4, e.isBoss ? 1.6 : 0.82, 0.82, e.isBoss ? 1.6 : 0.82, [1.0, 0.78, 0.22], [0.85, 0.58, 0.1]);
  }

  // Boss models!
  if (e.isBoss) {
    drawBossModel(draw, e, t, bodyCol);
    return;
  }

  const hull = [0.14, 0.08, 0.14];
  const fx = Math.cos(e.angle);
  const fz = Math.sin(e.angle);
  const stride = Math.sin(e.walkPhase);

  if (e.type === 'worm') {
    const col = hexToRgb(ENEMY_DEFS.worm.color);
    const emi = [col[0] * 0.6, col[1] * 0.32, col[2] * 0.2];
    const sz = e.isClone ? 0.82 : 1.0;
    // Articulated 3-segment undulating armored crawler
    for (let i = 0; i < 3; i++) {
      const lag = i * 0.24 * sz;
      const sway = Math.sin(e.walkPhase - i * 1.1) * 0.08 * sz;
      const sx = x - fx * lag - fz * sway;
      const szp = z - fz * lag + fx * sway;
      const r = (i === 0 ? 0.26 : i === 1 ? 0.22 : 0.16) * sz;
      const lift = Math.abs(Math.sin(e.walkPhase - i * 0.8)) * 0.05;
      emit(draw, 'sphere', sx, 0.22 * sz + lift, szp, rot, r * 2.1, r * 1.75, r * 1.9, bodyCol(i === 0 ? col : hull), emi);
    }
    // Mandibles
    emit(draw, 'box', x + fx * (0.24 + e.attackAnim * 0.16), 0.22, z + fz * (0.24 + e.attackAnim * 0.16), rot, 0.18, 0.08, 0.34, [1.0, 0.72, 0.32], [0.7, 0.3, 0.1]);
    return;
  }

  if (e.type === 'flood') {
    const col = hexToRgb(ENEMY_DEFS.flood.color);
    const emi = [col[0] * 0.68, col[1] * 0.18, col[2] * 0.45];
    const pulse = 1.0 + Math.sin(t * 7 + e.id) * 0.08 + e.attackAnim * 0.18;
    // Heavy pulsing swarm cluster
    emit(draw, 'box', x, 0.34 * pulse, z, rot + t * 0.5, 0.52 * pulse, 0.50 * pulse, 0.52 * pulse, bodyCol(hull), emi);
    for (let i = 0; i < 4; i++) {
      const a = t * 2.0 + (i * Math.PI) / 2;
      emit(draw, 'oct', x + Math.cos(a) * 0.28, 0.34 + Math.sin(t * 5 + i) * 0.08, z + Math.sin(a) * 0.28, a, 0.24, 0.24, 0.24, bodyCol(col), emi);
    }
    return;
  }

  if (e.type === 'trojan') {
    if (!e.revealed) {
      // Camouflaged benign pale-blue wrapped data packet (subtle glitch flicker!)
      const glitch = Math.sin(t * 17 + e.id * 3) > 0.92 ? 0.28 : 0;
      emit(draw, 'box', x, 0.28 + Math.abs(stride) * 0.04, z, rot, 0.46, 0.42, 0.46, [0.58 + glitch, 0.76 - glitch * 0.4, 0.90], [0.15 + glitch, 0.34, 0.46]);
      emit(draw, 'torus', x, 0.28, z, t * 1.4, 0.58, 0.58, 0.58, [0.66, 0.90, 1.0], [0.16, 0.42, 0.55], { alpha: 0.65 });
    } else {
      // Revealed jagged crimson-gold ambush blade core!
      const col = hexToRgb(ENEMY_DEFS.trojan.color);
      emit(draw, 'oct', x, 0.34 + Math.abs(stride) * 0.06, z, rot + t * 2.4, 0.46, 0.56, 0.46, bodyCol([0.96, 0.28, 0.32]), [0.85, 0.22, 0.16]);
      emit(draw, 'box', x, 0.34, z, rot + Math.PI / 4, 0.64, 0.10, 0.14, col, [0.7, 0.5, 0.1]);
      emit(draw, 'box', x, 0.34, z, rot - Math.PI / 4, 0.64, 0.10, 0.14, col, [0.7, 0.5, 0.1]);
    }
    return;
  }

  if (e.type === 'ransom') {
    const col = hexToRgb(ENEMY_DEFS.ransom.color);
    const emi = [col[0] * 0.68, col[1] * 0.25, col[2] * 0.78];
    const hover = 0.42 + Math.sin(t * 4.2 + e.id) * 0.06;
    // Tall hovering padlock-walker silhouette
    emit(draw, 'cyl', x, 0.24, z, rot, 0.28, 0.40, 0.28, bodyCol([0.16, 0.10, 0.24]), [0, 0, 0]);
    emit(draw, 'box', x, hover + 0.16, z, rot, 0.34, 0.38, 0.26, bodyCol(col), emi);
    emit(draw, 'torus', x, hover + 0.42, z, rot + Math.PI / 2, 0.30, 0.30, 0.30, [0.95, 0.76, 1.0], emi, { rx: Math.PI / 2 });
    return;
  }

  if (e.type === 'hotspot') {
    const col = hexToRgb(ENEMY_DEFS.hotspot.color);
    const emi = [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7];
    const bob = Math.sin(t * 5.2 + e.id) * 0.08;
    // Vertical wireless scan cone shadow to clearly show elevation!
    emit(draw, 'cyl', x, y * 0.5, z, 0, 0.08, y, 0.48, col, emi, { alpha: 0.16, additive: true });
    // Sleek flying dual-wing rogue router drone
    emit(draw, 'box', x, y + bob, z, rot, 0.58, 0.16, 0.30, bodyCol([0.12, 0.18, 0.26]), [0, 0, 0]);
    emit(draw, 'box', x, y + bob + 0.04, z, rot, 0.24, 0.18, 0.78, bodyCol(col), emi);
    emit(draw, 'torus', x, y + bob + 0.16, z, t * 4.5, 0.58, 0.58, 0.58, col, emi);
    return;
  }

  if (e.type === 'packer') {
    const col = hexToRgb(ENEMY_DEFS.packer.color);
    const emi = [col[0] * 0.58, col[1] * 0.65, col[2] * 0.85];
    // Wide armored hexagonal shield-carrier
    emit(draw, 'cyl', x, 0.28, z, t * 0.6, 0.68, 0.42, 0.68, bodyCol([0.18, 0.26, 0.38]), [0, 0, 0]);
    emit(draw, 'torus', x, 0.46 + Math.sin(t * 3) * 0.04, z, -t * 1.3, 0.76, 0.76, 0.76, col, emi);
    emit(draw, 'oct', x, 0.56, z, t * 2.1, 0.28, 0.34, 0.28, [0.85, 0.94, 1.0], emi);
  }
}

function drawBossModel(draw, e, t, bodyCol) {
  const x = e.x;
  const z = e.z;
  const rot = -e.angle;
  const bob = Math.sin(t * 2.4) * 0.08;

  if (e.bossId === 'wankui') {
    const col = hexToRgb(BOSS_DEFS.wankui.color);
    const emi = [0.85, 0.16, 0.28];
    // Towering armored botnet titan
    emit(draw, 'box', x, 0.62, z, rot, 1.05, 1.05, 0.95, bodyCol([0.18, 0.09, 0.14]), [0, 0, 0]);
    emit(draw, 'oct', x, 1.15 + bob, z, t * 1.5, 0.62, 0.72, 0.62, bodyCol(col), emi);
    emit(draw, 'torus', x, 0.75, z, t * 1.2, 1.48, 1.48, 1.48, col, emi);
    // 6 orbiting botnet slave cubes
    const count = e.bossPhase >= 2 ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const a = t * 1.9 + (i * Math.PI * 2) / count;
      emit(draw, 'box', x + Math.cos(a) * 0.92, 0.72 + Math.sin(t * 3 + i) * 0.18, z + Math.sin(a) * 0.92, a, 0.26, 0.26, 0.26, col, emi);
    }
    return;
  }

  if (e.bossId === 'shenlou') {
    const col = hexToRgb(BOSS_DEFS.shenlou.color);
    const emi = [0.65, 0.24, 0.98];
    // Shifting levitating prism mirage monolith
    emit(draw, 'oct', x, 1.08 + bob, z, t * 0.9, 0.92, 1.58, 0.92, bodyCol([0.20, 0.12, 0.34]), emi, { alpha: 0.92 });
    emit(draw, 'torus', x, 0.95 + bob, z, t * 1.8, 1.45, 1.45, 1.45, [0.46, 0.85, 1.0], [0.3, 0.65, 0.95], { rx: 0.55 });
    emit(draw, 'torus', x, 0.95 + bob, z, -t * 2.1, 1.25, 1.25, 1.25, col, emi, { rz: -0.68 });
    return;
  }

  if (e.bossId === 'zheying') {
    const cloaked = !e.revealed && e.bossPhase === 1;
    const phaseCol = e.bossPhase === 1 ? [0.58, 0.28, 0.95] : (e.bossPhase === 2 ? [1.0, 0.48, 0.16] : [1.0, 0.16, 0.30]);
    const alpha = cloaked ? 0.38 : 1.0;
    const emi = [phaseCol[0] * 0.8, phaseCol[1] * 0.6, phaseCol[2] * 0.6];
    // Sleek apex stealth blade-predator
    emit(draw, 'oct', x, 0.92 + bob, z, rot, 0.86, 1.28, 0.68, bodyCol([0.12, 0.10, 0.14]), emi, { alpha });
    // Swept angular shadow wings
    for (const s of [-0.72, 0.72]) {
      const ox = -Math.sin(e.angle) * s;
      const oz = Math.cos(e.angle) * s;
      emit(draw, 'box', x + ox, 0.98 + bob, z + oz, rot + (s > 0 ? 0.35 : -0.35), 0.95, 0.14, 0.40, bodyCol(phaseCol), emi, { alpha, rx: s > 0 ? 0.28 : -0.28 });
    }
    emit(draw, 'torus', x, 0.88 + bob, z, t * 2.6, 1.38, 1.38, 1.38, phaseCol, emi, { alpha: cloaked ? 0.5 : 0.9 });
  }
}

export function drawPortalModel(draw, x, z, isExit, id, t, coreRatio = 1) {
  if (isExit) {
    const colHex = EXIT_COLORS[id]?.hex || '#3ee09b';
    const baseCol = coreRatio < 0.3 ? [1.0, 0.28, 0.36] : (coreRatio < 0.6 ? [1.0, 0.72, 0.26] : hexToRgb(colHex));
    const emi = [baseCol[0] * 0.75, baseCol[1] * 0.75, baseCol[2] * 0.75];
    // Tall crystalline Core database / reactor spire
    emit(draw, 'cyl', x, 0.14, z, 0, 0.94, 0.24, 0.94, [0.16, 0.24, 0.32], [0, 0, 0]);
    emit(draw, 'oct', x, 0.96 + Math.sin(t * 2.2) * 0.08, z, t * 0.85, 0.58, 1.25, 0.58, baseCol, emi);
    emit(draw, 'torus', x, 0.72, z, t * 1.4, 1.05, 1.05, 1.05, baseCol, emi);
    emit(draw, 'torus', x, 1.18, z, -t * 1.7, 0.78, 0.78, 0.78, baseCol, emi, { rx: 0.45 });
  } else {
    const colHex = ENTRY_COLORS[id]?.hex || '#4cb8ff';
    const c = hexToRgb(colHex);
    const emi = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7];
    // Gateway arch portal
    emit(draw, 'box', x, 0.08, z, 0, 0.92, 0.14, 0.92, [0.14, 0.20, 0.28], [0, 0, 0]);
    emit(draw, 'torus', x, 0.58, z, Math.PI / 2, 0.86, 0.86, 0.86, c, emi, { rz: Math.PI / 2 });
    for (const s of [-0.40, 0.40]) {
      emit(draw, 'box', x, 0.54, z + s, 0, 0.18, 0.92, 0.18, [0.22, 0.32, 0.42], [0, 0, 0]);
    }
  }
}

export function drawNodeChassis(draw, x, z, isolated, cooldownRatio, t) {
  const ringCol = isolated ? [0.96, 0.68, 0.22] : (cooldownRatio > 0 ? [0.55, 0.62, 0.72] : [0.24, 0.88, 0.92]);
  const emi = [ringCol[0] * 0.55, ringCol[1] * 0.55, ringCol[2] * 0.55];
  // Outer octagonal warning beacon ring on switch node
  emit(draw, 'torus', x, 0.08, z, isolated ? 0 : t * 0.9, 0.96, 0.65, 0.96, ringCol, emi);
  // Corner antenna posts
  for (const [ox, oz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
    emit(draw, 'box', x + ox, isolated ? 0.26 : 0.14, z + oz, 0, 0.09, isolated ? 0.46 : 0.24, 0.09, ringCol, emi);
  }
}

export function drawIsolatorModel(draw, iso, t) {
  const x = iso.x, z = iso.z;
  const pulse = 0.7 + 0.3 * Math.sin(t * 9);
  const col = iso.hitFlash > 0 ? [1.0, 0.4, 0.5] : [0.96, 0.70, 0.24];
  const emi = [col[0] * 0.65 * pulse, col[1] * 0.55 * pulse, col[2] * 0.2];
  emit(draw, 'box', x, 0.34, z, 0, 0.78, 0.62, 0.78, [0.24, 0.22, 0.18], [0, 0, 0]);
  emit(draw, 'torus', x, 0.72, z, t * 2.2, 0.76, 0.76, 0.76, col, emi);
  emit(draw, 'oct', x, 0.85, z, -t * 1.8, 0.28, 0.36, 0.28, col, emi);
}

export function drawHazardOverlay(draw, haz, kind, t) {
  const x = haz.x, z = haz.z;
  if (haz.pending) {
    // Pulsing crimson/violet telegraph warning ring!
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(t * 11));
    const col = kind === 'blackhole' ? [0.72, 0.35, 1.0] : [1.0, 0.22, 0.36];
    emit(draw, 'torus', x, 0.20, z, t * 2.5, 0.92 * (0.8 + pulse * 0.22), 0.7, 0.92 * (0.8 + pulse * 0.22), col, col, { alpha: 0.85 });
    emit(draw, 'cyl', x, 0.08, z, 0, 0.88, 0.06, 0.88, col, col, { alpha: 0.25 + pulse * 0.2, additive: true });
    return;
  }
  if (kind === 'blackhole') {
    emit(draw, 'sphere', x, 0.38, z, t * 3.0, 0.72, 0.36, 0.72, [0.06, 0.02, 0.10], [0.42, 0.12, 0.72]);
    emit(draw, 'torus', x, 0.34, z, -t * 3.6, 0.96, 0.85, 0.96, [0.68, 0.30, 1.0], [0.65, 0.25, 0.98], { alpha: 0.85 });
  } else {
    // Industrial lockdown red steel barrier
    emit(draw, 'box', x, 0.36, z, 0, 0.90, 0.64, 0.90, [0.22, 0.08, 0.10], [0.55, 0.10, 0.16]);
    emit(draw, 'box', x, 0.70, z, Math.PI / 4, 0.82, 0.10, 0.18, [1.0, 0.22, 0.34], [0.95, 0.18, 0.28]);
    emit(draw, 'box', x, 0.70, z, -Math.PI / 4, 0.82, 0.10, 0.18, [1.0, 0.22, 0.34], [0.95, 0.18, 0.28]);
  }
}

export function drawObstacleProp(draw, map, tile, t) {
  const x = tile.x, z = tile.z;
  const style = map.themePalette.obstacleStyle;
  // Seeded variation using coords (deterministic!)
  const hVar = ((x * 73 + z * 139) % 100) / 100;

  if (style === 'rack') {
    // Corporate server racks + subtle edge status LEDs
    const h = 0.72 + hVar * 0.58;
    emit(draw, 'box', x, h * 0.5, z, 0, 0.92, h, 0.92, [0.20, 0.28, 0.38], [0, 0, 0], { tex: 'rack' });
    if (hVar > 0.55) {
      emit(draw, 'box', x, h + 0.04, z, 0, 0.66, 0.08, 0.66, [0.16, 0.56, 0.72], [0.08, 0.36, 0.5]);
    }
    return;
  }

  if (style === 'river') {
    // Horizontal public fiber river rows (z=2, z=5) render as glowing recessed currents; outer corners get telecom pylons!
    if (tile.z === 2 || tile.z === 5) {
      emit(draw, 'box', x, -0.22, z, 0, 1.0, 0.26, 1.0, [0.18, 0.52, 0.92], [0.08, 0.30, 0.56], { tex: 'river', uvScroll: [t * 0.35, 0] });
    } else {
      const h = 0.65 + hVar * 0.65;
      emit(draw, 'box', x, h * 0.5, z, 0, 0.88, h, 0.88, [0.16, 0.20, 0.34], [0, 0, 0], { tex: 'rack' });
      emit(draw, 'torus', x, h + 0.14, z, t * 0.6 + hVar * 6, 0.44, 0.44, 0.44, [0.35, 0.74, 1.0], [0.18, 0.42, 0.85]);
    }
    return;
  }

  if (style === 'airgap') {
    // Central physical air-gap chasm (x=5..7, z=3..5) shows deep glowing security curtain!
    if (x >= 5 && x <= 7 && z >= 3 && z <= 5) {
      const pulse = 0.55 + 0.35 * Math.sin(t * 2.1 + x + z);
      emit(draw, 'box', x, -0.45, z, 0, 1.0, 0.2, 1.0, [0.08, 0.18, 0.22], [0.06, 0.32 * pulse, 0.34 * pulse]);
      if (x === 6 && z === 4) {
        // Suspended reactor air-gap isolation core
        emit(draw, 'torus', x, 0.12, z, t * 0.7, 1.85, 1.0, 1.85, [0.22, 0.90, 0.80], [0.16, 0.62, 0.58], { alpha: 0.72 });
        emit(draw, 'oct', x, 0.34 + Math.sin(t * 2) * 0.08, z, -t * 0.9, 0.52, 0.68, 0.52, [0.96, 0.68, 0.24], [0.65, 0.42, 0.12]);
      }
    } else {
      const h = 0.58 + hVar * 0.45;
      emit(draw, 'box', x, h * 0.5, z, 0, 0.94, h, 0.94, [0.24, 0.26, 0.26], [0, 0, 0], { tex: 'airgap' });
    }
  }
}

export const ELEV = {
  platform: GAME_CONSTANTS.PLATFORM_HEIGHT,
  link: 0.0,
};
