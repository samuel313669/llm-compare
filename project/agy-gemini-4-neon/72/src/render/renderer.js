import * as THREE from 'three';
import { ENTRY_COLORS, TOWER_DEFS, ENEMY_DEFS } from '../data/defs.js';
import { createProceduralTextures } from './textures.js';
import { buildMapScene, PLATFORM_TOP_Y } from './sceneBuilder.js';
import {
  createTowerModel,
  updateTowerModel,
  createIsolatorModel,
  updateIsolatorModel,
  createEnemyModel,
  updateEnemyModel,
} from './models.js';
import { VFXManager } from './vfx.js';

export class GameRenderer {
  constructor(webglCanvas, overlayCanvas) {
    this.webglCanvas = webglCanvas;
    this.overlayCanvas = overlayCanvas;
    this.ctx = overlayCanvas.getContext('2d');

    this.renderer = new THREE.WebGLRenderer({
      canvas: webglCanvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.2, 180);

    // Blender-style spherical orbit camera state
    this.camState = {
      target: new THREE.Vector3(7, 0, 5),
      azimuth: 0,
      polar: 0.72,
      distance: 16.5,
    };
    this.defaultCamState = { target: [7, 0, 5], azimuth: 0, polar: 0.72, distance: 16.5 };

    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.textures = null;
    this.mapVisuals = null;
    this.vfx = null;

    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);

    this.towerMeshes = new Map();    // towerId -> { mesh, level, branch }
    this.isolatorMeshes = new Map(); // isoId -> mesh
    this.enemyMeshes = new Map();    // enemyId -> mesh
    this.floatingTexts = [];         // { x, y, z, text, color, ttl, maxTtl }

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.resize();
  }

  resize() {
    this.width = Math.max(320, window.innerWidth);
    this.height = Math.max(240, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);

    this.overlayCanvas.width = Math.round(this.width * dpr);
    this.overlayCanvas.height = Math.round(this.height * dpr);
    this.overlayCanvas.style.width = `${this.width}px`;
    this.overlayCanvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  loadMap(map) {
    this.clearScene();
    this.textures = createProceduralTextures(map.theme);
    this.mapVisuals = buildMapScene(this.scene, map, this.textures);
    this.vfx = new VFXManager(this.scene, this.textures);
    this.defaultCamState = { ...map.defaultCamera };
    this.setCameraState(this.defaultCamState);
  }

  clearScene() {
    if (this.mapVisuals) {
      this.scene.remove(this.mapVisuals.worldGroup);
      this.mapVisuals = null;
    }
    if (this.vfx) {
      this.vfx.dispose();
      this.vfx = null;
    }
    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
    this.towerMeshes.clear();
    this.isolatorMeshes.clear();
    this.enemyMeshes.clear();
    this.floatingTexts = [];
  }

  setCameraState(cfg) {
    if (cfg.target) {
      this.camState.target.set(cfg.target[0], cfg.target[1], cfg.target[2]);
    }
    if (cfg.azimuth !== undefined) this.camState.azimuth = cfg.azimuth;
    if (cfg.polar !== undefined) this.camState.polar = Math.max(0.28, Math.min(1.28, cfg.polar));
    if (cfg.distance !== undefined) this.camState.distance = Math.max(6.2, Math.min(26.5, cfg.distance));
    this._applyCameraMatrix();
  }

  resetCamera() {
    this.setCameraState(this.defaultCamState);
  }

  orbitCamera(deltaAz, deltaPol) {
    this.camState.azimuth -= deltaAz;
    this.camState.polar = Math.max(0.28, Math.min(1.26, this.camState.polar - deltaPol));
    this._applyCameraMatrix();
  }

  panCamera(dxScreen, dyScreen) {
    const scale = this.camState.distance * 0.0014;
    const az = this.camState.azimuth;
    const rightX = Math.cos(az);
    const rightZ = -Math.sin(az);
    const fwdX = -Math.sin(az);
    const fwdZ = -Math.cos(az);
    this.camState.target.x += (-dxScreen * rightX + dyScreen * fwdX) * scale;
    this.camState.target.z += (-dxScreen * rightZ + dyScreen * fwdZ) * scale;
    this.camState.target.x = Math.max(-2, Math.min(18, this.camState.target.x));
    this.camState.target.z = Math.max(-2, Math.min(13, this.camState.target.z));
    this._applyCameraMatrix();
  }

  zoomCamera(delta) {
    this.camState.distance = Math.max(6.2, Math.min(26.5, this.camState.distance * (1 + delta * 0.0011)));
    this._applyCameraMatrix();
  }

  _applyCameraMatrix() {
    const { target, azimuth, polar, distance } = this.camState;
    const sinP = Math.sin(polar);
    const x = target.x + distance * sinP * Math.sin(azimuth);
    const y = target.y + distance * Math.cos(polar);
    const z = target.z + distance * sinP * Math.cos(azimuth);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  }

  // =========================================================================
  // RAYCASTING & PROJECTION
  // =========================================================================

  pickTileFromClient(clientX, clientY, map) {
    const rect = this.webglCanvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    if (this.mapVisuals && this.mapVisuals.pickMeshes.length > 0) {
      const hits = this.raycaster.intersectObjects(this.mapVisuals.pickMeshes, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData;
        return { x: ud.tileX, z: ud.tileZ, point: hits[0].point };
      }
    }

    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, pt)) {
      const gx = Math.round(pt.x);
      const gz = Math.round(pt.z);
      if (gx >= 0 && gx < map.cols && gz >= 0 && gz < map.rows) {
        return { x: gx, z: gz, point: pt };
      }
    }
    return null;
  }

  pickWorldPoint(clientX, clientY) {
    const rect = this.webglCanvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, pt) ? pt : null;
  }

  projectWorldToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * this.width,
      y: (-v.y * 0.5 + 0.5) * this.height,
    };
  }

  projectWorldToNorm(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return {
      x: v.x * 0.5 + 0.5,
      y: -v.y * 0.5 + 0.5,
    };
  }

  // =========================================================================
  // SYNC SIMULATION -> 3D SCENE & 2D TACTICAL OVERLAY
  // =========================================================================

  spawnFloatingText(x, y, z, text, color = '#f8fafc') {
    this.floatingTexts.push({ x, y, z, text, color, ttl: 1.15, maxTtl: 1.15 });
    if (this.floatingTexts.length > 36) this.floatingTexts.shift();
  }

  processEvents(events) {
    for (const ev of events) {
      this.vfx?.processEvent(ev);
      if (ev.type === 'intel_tick') {
        this.spawnFloatingText(ev.x, 1.15, ev.z, `+${ev.amount.toFixed(0)} 情报`, '#fbbf24');
      } else if (ev.type === 'tower_encrypted') {
        this.spawnFloatingText(ev.x, 1.35, ev.z, '已加密!', '#fb7185');
      } else if (ev.type === 'encrypt_immune') {
        this.spawnFloatingText(ev.x, 1.25, ev.z, '免疫加密', '#fde047');
      } else if (ev.type === 'enemy_revealed') {
        this.spawnFloatingText(ev.x, 0.95, ev.z, '木马显形!', '#e879f9');
      } else if (ev.type === 'skill_failover') {
        this.spawnFloatingText(ev.x, 1.65, ev.z, '冗余切换!', '#4ade80');
      } else if (ev.type === 'skill_snare') {
        this.spawnFloatingText(ev.x, 1.35, ev.z, '诱捕锁定!', '#fbbf24');
      } else if (ev.type === 'tower_hit' && ev.amount >= 25) {
        this.spawnFloatingText(ev.x, 1.1, ev.z, `-${ev.amount}`, ev.shielded ? '#34d399' : '#fb7185');
      } else if (ev.type === 'heal_beam' && ev.amount >= 20) {
        this.spawnFloatingText(ev.toX, 1.15, ev.toZ, `+${ev.amount}`, '#4ade80');
      } else if (ev.type === 'worm_split') {
        this.spawnFloatingText(ev.x, 0.85, ev.z, '节点复制!', '#fb923c');
      }
    }
  }

  stepFloatingTexts(dt) {
    if (dt <= 0) return;
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].ttl -= dt;
      this.floatingTexts[i].y += dt * 0.72;
      if (this.floatingTexts[i].ttl <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  renderFrame(sim, dt, interaction, selection, skipOverlay = false) {
    const simTime = sim.simTime;

    // 1. Update map environment & dynamic node/downgrade visuals
    this.mapVisuals?.update(simTime, sim);

    // 2. Sync Tower 3D meshes (rebuild mesh cleanly if level/branch upgraded!)
    const activeTowerIds = new Set();
    for (const t of sim.towers) {
      if (t.dead) continue;
      activeTowerIds.add(t.id);
      let rec = this.towerMeshes.get(t.id);
      if (!rec || rec.level !== t.level || rec.branch !== t.branch) {
        if (rec) this.entityGroup.remove(rec.mesh);
        const mesh = createTowerModel(t, this.textures);
        this.entityGroup.add(mesh);
        rec = { mesh, level: t.level, branch: t.branch };
        this.towerMeshes.set(t.id, rec);
      }
      updateTowerModel(rec.mesh, t, simTime);
    }
    for (const [id, rec] of this.towerMeshes.entries()) {
      if (!activeTowerIds.has(id)) {
        this.entityGroup.remove(rec.mesh);
        this.towerMeshes.delete(id);
      }
    }

    // 3. Sync Emergency Isolators
    const activeIsoIds = new Set();
    for (const iso of sim.isolators) {
      if (iso.dead) continue;
      activeIsoIds.add(iso.id);
      let mesh = this.isolatorMeshes.get(iso.id);
      if (!mesh) {
        mesh = createIsolatorModel(iso);
        this.entityGroup.add(mesh);
        this.isolatorMeshes.set(iso.id, mesh);
      }
      updateIsolatorModel(mesh, iso, simTime);
    }
    for (const [id, mesh] of this.isolatorMeshes.entries()) {
      if (!activeIsoIds.has(id)) {
        this.entityGroup.remove(mesh);
        this.isolatorMeshes.delete(id);
      }
    }

    // 4. Sync Enemy & Boss 3D meshes
    const activeEnemyIds = new Set();
    for (const en of sim.enemies) {
      if (en.dead) continue;
      activeEnemyIds.add(en.id);
      let mesh = this.enemyMeshes.get(en.id);
      if (!mesh) {
        mesh = createEnemyModel(en, this.textures);
        this.entityGroup.add(mesh);
        this.enemyMeshes.set(en.id, mesh);
      }
      updateEnemyModel(mesh, en, simTime);
    }
    for (const [id, mesh] of this.enemyMeshes.entries()) {
      if (!activeEnemyIds.has(id)) {
        this.entityGroup.remove(mesh);
        this.enemyMeshes.delete(id);
      }
    }

    // 5. Sync VFX, current & preview routes, Boss telegraphs & hazards
    if (this.vfx) {
      this.vfx.syncCurrentRoutes(sim, simTime);
      const previewRoutes = interaction?.lastPreview?.previewRoutes || null;
      const changedEntries = interaction?.lastPreview?.changedEntries || [];
      this.vfx.syncPreviewRoutes(previewRoutes, changedEntries, simTime);
      this.vfx.updateInteractionOverlays(interaction, selection, sim, simTime);
      this.vfx.syncBossHazardsAndTelegraphs(sim, simTime);
      this.vfx.step(dt);
    }

    this.stepFloatingTexts(dt);

    // 6. Render WebGL 3D scene
    this.renderer.render(this.scene, this.camera);

    // 7. Render crisp 2D tactical overlay (hidden on title screen backdrop)
    if (skipOverlay) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    } else {
      this._drawTacticalOverlay(sim, interaction, selection);
    }
  }

  _drawTacticalOverlay(sim, interaction, selection) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const preview = interaction?.lastPreview;
    const scale = Math.max(1, Math.min(1.6, this.width / 1440));

    // A. Blocking relation tethers (§2.12.2: 阻挡关系在场上可见)
    ctx.save();
    ctx.setLineDash([4 * scale, 4 * scale]);
    ctx.lineWidth = 1.6 * scale;
    for (const en of sim.enemies) {
      if (en.dead || en.blockedByTowerId === null) continue;
      const blocker = sim.towers.find((t) => t.id === en.blockedByTowerId && !t.dead);
      if (!blocker) continue;
      const p1 = this.projectWorldToScreen(en.x, 0.35, en.z);
      const p2 = this.projectWorldToScreen(blocker.x, 0.55, blocker.z);
      if (p1 && p2) {
        ctx.strokeStyle = blocker.type === 'honeypot' ? 'rgba(251,191,36,0.85)' : 'rgba(56,232,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // B. Entry Portal Badges (showing Entry -> Exit target + Preview route change!)
    for (const [eid, entry] of Object.entries(sim.map.entries)) {
      const p = this.projectWorldToScreen(entry.x, 1.38, entry.z);
      if (!p) continue;
      const route = sim.entryRoutes[eid];
      const exitLabel = route ? (sim.map.exits[route.exitId]?.id === 'X' && Object.keys(sim.map.exits).length === 1 ? '核心' : route.exitId) : '?';
      const changed = preview?.changedEntries?.includes(eid);
      const prevRoute = preview?.previewRoutes?.[eid];
      const nextExitLabel = prevRoute
        ? (sim.map.exits[prevRoute.exitId]?.id === 'X' && Object.keys(sim.map.exits).length === 1 ? '核心' : prevRoute.exitId)
        : exitLabel;
      const tagText = changed
        ? `${eid} ${entry.name} ▸ 改道→${nextExitLabel}`
        : `${eid} ${entry.name} → ${exitLabel}`;
      this._drawPill(
        ctx,
        p.x,
        p.y,
        tagText,
        changed ? '#fbbf24' : (ENTRY_COLORS[eid] || '#38e8ff'),
        changed ? 'rgba(42, 24, 4, 0.88)' : 'rgba(7, 15, 28, 0.82)',
        scale
      );
    }

    // C. Exit Vault Badges
    for (const [xid, ex] of Object.entries(sim.map.exits)) {
      const p = this.projectWorldToScreen(ex.x, 1.55, ex.z);
      if (!p) continue;
      const label = Object.keys(sim.map.exits).length === 1 ? `◆ ${ex.name}` : `◆ ${xid} · ${ex.name}`;
      this._drawPill(ctx, p.x, p.y, label, xid === 'Y' ? '#34d399' : '#38bdf8', 'rgba(6, 18, 32, 0.86)', scale);
    }

    // D. Switch Node Status Tags
    for (const node of sim.map.nodes) {
      const p = this.projectWorldToScreen(node.x, 0.05, node.z + 0.54);
      if (!p) continue;
      const k = `${node.x},${node.z}`;
      const iso = sim.isNodeIsolated(node.x, node.z);
      const cd = sim.nodeCooldowns.get(k) || 0;
      let text = `${node.id} 直通`;
      let stroke = 'rgba(168,85,247,0.75)';
      let bg = 'rgba(18, 12, 34, 0.78)';
      if (iso) {
        text = `${node.id} 已隔离`;
        stroke = '#ef4444';
        bg = 'rgba(48, 8, 16, 0.86)';
      } else if (cd > 0.05) {
        text = `${node.id} 冷却 ${cd.toFixed(1)}s`;
        stroke = '#f59e0b';
        bg = 'rgba(42, 24, 6, 0.86)';
      }
      this._drawPill(ctx, p.x, p.y, text, stroke, bg, scale * 0.86);
    }

    // E. Tower HP, Shield, Encryption & Skill indicators
    for (const t of sim.towers) {
      if (t.dead) continue;
      const isPlat = TOWER_DEFS[t.type].placement.includes('platform');
      const topY = isPlat ? PLATFORM_TOP_Y + 1.15 : 1.08;
      const p = this.projectWorldToScreen(t.x, topY, t.z);
      if (!p) continue;

      const isSelected = selection?.kind === 'tower' && selection.id === t.id;
      const showBar = isSelected || t.hp < t.maxHp - 1 || t.shield > 0.5 || t.encryptTimer > 0 || t.onNode;
      if (showBar) {
        const bw = 46 * scale;
        const bh = 6 * scale;
        const bx = p.x - bw * 0.5;
        const by = p.y - 6 * scale;
        ctx.fillStyle = 'rgba(6, 12, 22, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        const ratio = Math.max(0, Math.min(1, t.hp / t.maxHp));
        ctx.fillStyle = ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#fbbf24' : '#ef4444';
        ctx.fillRect(bx, by, bw * ratio, bh);

        if (t.shield > 0.5) {
          const sRatio = Math.min(1, t.shield / Math.max(200, t.maxHp * 0.5));
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(bx, by - 3.5 * scale, bw * sRatio, 2.5 * scale);
        }
      }

      if (t.encryptTimer > 0) {
        this._drawPill(ctx, p.x, p.y - 18 * scale, `🔒 加密 ${t.encryptTimer.toFixed(1)}s`, '#fb7185', 'rgba(60, 8, 22, 0.92)', scale * 0.84);
      } else if (t.level >= 2) {
        const badge = t.branch ? `Lv2-${t.branch}` : 'Lv2';
        ctx.font = `700 ${Math.round(10 * scale)}px "Noto Sans Mono CJK SC", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(badge, p.x, p.y - 11 * scale);
      }
    }

    // F. Emergency Isolator HP & Duration
    for (const iso of sim.isolators) {
      if (iso.dead) continue;
      const p = this.projectWorldToScreen(iso.x, 1.12, iso.z);
      if (!p) continue;
      const bw = 42 * scale;
      const bh = 5 * scale;
      ctx.fillStyle = 'rgba(10, 12, 20, 0.86)';
      ctx.fillRect(p.x - bw / 2 - 1, p.y - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(p.x - bw / 2, p.y, bw * Math.max(0, iso.hp / iso.maxHp), bh);
      ctx.font = `700 ${Math.round(10 * scale)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fed7aa';
      ctx.fillText(`${iso.remaining.toFixed(0)}s`, p.x, p.y - 4 * scale);
    }

    // G. Enemy & Boss HP / Shield / Status tags
    for (const en of sim.enemies) {
      if (en.dead) continue;
      const topY = en.isBoss ? 2.05 : en.flying ? en.y + 0.55 : 0.92;
      const p = this.projectWorldToScreen(en.x, topY, en.z);
      if (!p) continue;

      const isSelected = selection?.kind === 'enemy' && selection.id === en.id;
      const showHp = en.isBoss || isSelected || en.hp < en.maxHp - 1 || en.shield > 0.5;

      if (showHp) {
        const bw = (en.isBoss ? 86 : 36) * scale;
        const bh = (en.isBoss ? 8 : 4.5) * scale;
        const bx = p.x - bw * 0.5;
        const by = p.y - bh;
        ctx.fillStyle = 'rgba(14, 6, 12, 0.88)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        const r = Math.max(0, Math.min(1, en.hp / en.maxHp));
        ctx.fillStyle = en.isBoss ? '#ff2a55' : '#fb7185';
        ctx.fillRect(bx, by, bw * r, bh);
        if (en.shield > 0.5) {
          const sr = Math.min(1, en.shield / Math.max(120, en.maxShield || 135));
          ctx.fillStyle = '#fde047';
          ctx.fillRect(bx, by - 3 * scale, bw * sr, 2.3 * scale);
        }
      }

      if (en.isBoss) {
        const phaseNames = {
          boss_wankui: ['', '集群压境', '傀儡增殖'],
          boss_mirage: ['', '伪路由', '路由风暴'],
          boss_shadow: ['', '潜伏', '提权', '破坏'],
        };
        const pLabel = phaseNames[en.type]?.[en.phase] || `P${en.phase}`;
        this._drawPill(ctx, p.x, p.y - 20 * scale, `BOSS ${en.name} · ${pLabel}`, '#ff3b5c', 'rgba(46, 6, 18, 0.92)', scale * 0.9);
      } else if (en.disguised) {
        this._drawPill(ctx, p.x, p.y - 12 * scale, '数据包?', '#7dd3fc', 'rgba(8, 28, 48, 0.8)', scale * 0.76);
      } else if (en.trappedTimer > 0) {
        this._drawPill(ctx, p.x, p.y - 12 * scale, '诱捕', '#fde047', 'rgba(48, 32, 4, 0.85)', scale * 0.76);
      }
    }

    // H. Boss Telegraphs Warning Tags
    for (const tg of sim.telegraphs) {
      if (!tg.tiles.length) continue;
      const c = tg.tiles[0];
      const p = this.projectWorldToScreen(c.x, 0.95, c.z);
      if (!p) continue;
      const label =
        tg.kind === 'wankui_surge'
          ? `⚠ 洪峰冲击 ${tg.remaining.toFixed(1)}s`
          : tg.kind === 'mirage_blackhole'
            ? `⚠ 伪路由黑洞 ${tg.remaining.toFixed(1)}s`
            : `⚠ 锁死运维环 ${tg.remaining.toFixed(1)}s`;
      this._drawPill(ctx, p.x, p.y, label, '#fef08a', 'rgba(136, 19, 55, 0.94)', scale * 0.95);
    }

    // I. Rejection Callout (if hovered action seals the map!)
    if (preview && !preview.valid && preview.sealed && interaction.hoverTile) {
      const p = this.projectWorldToScreen(interaction.hoverTile.x, 1.0, interaction.hoverTile.z);
      if (p) {
        this._drawPill(ctx, p.x, p.y, `⛔ ${preview.reason}`, '#ff3b5c', 'rgba(65, 8, 20, 0.95)', scale * 0.94);
      }
      for (const be of preview.blockedEntries || []) {
        const ep = this.projectWorldToScreen(be.x, 0.65, be.z);
        if (ep) this._drawPill(ctx, ep.x, ep.y, `⛔ 入口 ${be.entryId} 将被封死`, '#ff3b5c', 'rgba(65, 8, 20, 0.95)', scale * 0.88);
      }
      if (preview.blockedEnemy) {
        const bp = this.projectWorldToScreen(preview.blockedEnemy.x, 0.85, preview.blockedEnemy.z);
        if (bp) this._drawPill(ctx, bp.x, bp.y, `⛔ 敌军将被封死`, '#ff3b5c', 'rgba(65, 8, 20, 0.95)', scale * 0.88);
      }
    }

    // J. Floating Combat / Intel / Status Popups
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      const p = this.projectWorldToScreen(ft.x, ft.y, ft.z);
      if (!p) continue;
      const alpha = Math.max(0, Math.min(1, ft.ttl / (ft.maxTtl * 0.45)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(13 * scale)}px "Noto Sans CJK SC", sans-serif`;
      ctx.fillStyle = '#040812';
      ctx.fillText(ft.text, p.x + 1, p.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, p.x, p.y);
      ctx.restore();
    }
  }

  _drawPill(ctx, x, y, text, borderColor, bgColor, scale = 1) {
    ctx.save();
    const fontSize = Math.round(11.5 * scale);
    ctx.font = `600 ${fontSize}px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
    const padX = 8 * scale;
    const h = 20 * scale;
    const w = ctx.measureText(text).width + padX * 2;
    const rx = x - w * 0.5;
    const ry = y - h * 0.5;
    const r = 4 * scale;

    ctx.beginPath();
    ctx.roundRect(rx, ry, w, h, r);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = 1.3 * scale;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }
}
