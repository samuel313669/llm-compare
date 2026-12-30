import * as THREE from 'three';
import { ENTRY_COLORS, TOWER_DEFS } from '../data/defs.js';
import { DIR_VECTORS } from '../engine/simulation.js';
import { PLATFORM_TOP_Y } from './sceneBuilder.js';

export class VFXManager {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    this.group.name = 'vfxGroup';
    this.scene.add(this.group);

    this.routeGroup = new THREE.Group();
    this.previewRouteGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.hazardGroup = new THREE.Group();
    this.transientGroup = new THREE.Group();

    this.group.add(
      this.routeGroup,
      this.previewRouteGroup,
      this.overlayGroup,
      this.hazardGroup,
      this.transientGroup
    );

    this.currentRouteMeshes = [];
    this.previewRouteMeshes = [];
    this.effects = []; // transient beams, rings, bursts, floating sparks
    this.rejectionFlash = null;

    this._lastRouteSignature = '';
    this._lastPreviewSignature = '';
    this._buildSelectionOverlays();
  }

  dispose() {
    this.scene.remove(this.group);
  }

  _buildSelectionOverlays() {
    // Tile hover highlight frame
    this.tileHighlight = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.48, 4),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    this.tileHighlight.rotation.x = -Math.PI / 2;
    this.tileHighlight.rotation.z = Math.PI / 4;
    this.tileHighlight.visible = false;
    this.overlayGroup.add(this.tileHighlight);

    // Circular range indicator (Sandbox / Repair / Honeypot / Firewall / Selected Tower)
    this.rangeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    );
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.visible = false;
    this.overlayGroup.add(this.rangeRing);

    this.rangeDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
      })
    );
    this.rangeDisc.rotation.x = -Math.PI / 2;
    this.rangeDisc.visible = false;
    this.overlayGroup.add(this.rangeDisc);

    // Directional Interceptor sector preview mesh
    this.sectorGroup = new THREE.Group();
    this.sectorFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x34f5a8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    this.sectorFill.rotation.x = -Math.PI / 2;
    this.sectorBorder = new THREE.LineLoop(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x34f5a8, transparent: true, opacity: 0.88 })
    );
    this.sectorArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.44, 3),
      new THREE.MeshBasicMaterial({ color: 0x34f5a8, transparent: true, opacity: 0.92 })
    );
    this.sectorArrow.rotation.x = Math.PI / 2;
    this.sectorGroup.add(this.sectorFill, this.sectorBorder, this.sectorArrow);
    this.sectorGroup.visible = false;
    this.overlayGroup.add(this.sectorGroup);

    // Multi-tile AoE highlight group (Protocol Downgrade preview)
    this.areaTilesGroup = new THREE.Group();
    this.overlayGroup.add(this.areaTilesGroup);
  }

  // =========================================================================
  // ROUTE RIBBONS (Current & Preview)
  // =========================================================================

  _routeSignature(routes) {
    if (!routes) return '';
    return Object.keys(routes)
      .sort()
      .map((eid) => {
        const r = routes[eid];
        if (!r) return `${eid}:NONE`;
        return `${eid}->${r.exitId}:${r.path.map((p) => `${p.x},${p.z}`).join(';')}`;
      })
      .join('|');
  }

  syncCurrentRoutes(sim, simTime) {
    const sig = this._routeSignature(sim.entryRoutes);
    if (sig !== this._lastRouteSignature) {
      this._lastRouteSignature = sig;
      this._rebuildRouteGroup(this.routeGroup, this.currentRouteMeshes, sim.entryRoutes, false, null);
    }

    // Animate flow beads gliding from Entry -> Exit along every active route!
    const changedSet = new Set(sim.routeChangeFlash > 0 ? sim.lastChangedEntries : []);
    for (const item of this.currentRouteMeshes) {
      const isFlashing = changedSet.has(item.entryId);
      const pulse = isFlashing ? 0.82 + Math.sin(simTime * 11) * 0.18 : 0.62;
      item.lineMat.opacity = pulse;
      const beadCount = item.beads.length;
      const speed = isFlashing ? 0.24 : 0.14;
      for (let i = 0; i < beadCount; i++) {
        const u = (simTime * speed + i / beadCount) % 1;
        const pos = this._samplePolyline(item.points, u);
        item.beads[i].position.copy(pos);
      }
    }
  }

  syncPreviewRoutes(previewRoutes, changedEntries, simTime) {
    const sig = previewRoutes && changedEntries?.length
      ? `${changedEntries.join(',')}@${this._routeSignature(previewRoutes)}`
      : '';
    if (sig !== this._lastPreviewSignature) {
      this._lastPreviewSignature = sig;
      this._rebuildRouteGroup(
        this.previewRouteGroup,
        this.previewRouteMeshes,
        previewRoutes,
        true,
        new Set(changedEntries || [])
      );
    }

    for (const item of this.previewRouteMeshes) {
      item.lineMat.opacity = 0.78 + Math.sin(simTime * 10) * 0.2;
      const beadCount = item.beads.length;
      for (let i = 0; i < beadCount; i++) {
        const u = (simTime * 0.28 + i / beadCount) % 1;
        const pos = this._samplePolyline(item.points, u);
        item.beads[i].position.copy(pos);
      }
    }
  }

  _rebuildRouteGroup(targetGroup, outList, routes, isPreview, onlyEntries) {
    while (targetGroup.children.length > 0) {
      const c = targetGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    outList.length = 0;
    if (!routes) return;

    const entryIds = Object.keys(routes).sort();
    const laneOffsets = { A: -0.13, B: 0.13, C: 0.0 };

    entryIds.forEach((eid, idx) => {
      if (isPreview && onlyEntries && !onlyEntries.has(eid)) return;
      const r = routes[eid];
      if (!r || !r.path || r.path.length < 2) return;

      const off = laneOffsets[eid] ?? 0;
      const y = isPreview ? 0.17 + idx * 0.02 : 0.065 + idx * 0.014;
      const points = r.path.map((p) => new THREE.Vector3(p.x + off, y, p.z + off * 0.6));

      const colorHex = isPreview ? '#fbbf24' : (ENTRY_COLORS[eid] || '#38e8ff');
      const col = new THREE.Color(colorHex);

      // Thick visible tubular ribbon along path
      const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.15);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(24, points.length * 4), isPreview ? 0.055 : 0.036, 6, false);
      const lineMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: isPreview ? 0.92 : 0.65,
        depthWrite: false,
      });
      const tube = new THREE.Mesh(tubeGeo, lineMat);
      targetGroup.add(tube);

      // Flowing directional pulse beads
      const beads = [];
      const beadCount = Math.max(4, Math.floor(points.length / 2.6));
      const beadGeo = new THREE.OctahedronGeometry(isPreview ? 0.115 : 0.085, 0);
      const beadMat = new THREE.MeshBasicMaterial({ color: isPreview ? 0xfef08a : col });
      for (let i = 0; i < beadCount; i++) {
        const b = new THREE.Mesh(beadGeo, beadMat);
        targetGroup.add(b);
        beads.push(b);
      }

      outList.push({ entryId: eid, exitId: r.exitId, points, lineMat, beads });
    });
  }

  _samplePolyline(points, u) {
    const n = points.length - 1;
    const f = Math.max(0, Math.min(n - 0.0001, u * n));
    const idx = Math.floor(f);
    const frac = f - idx;
    return new THREE.Vector3().lerpVectors(points[idx], points[idx + 1], frac);
  }

  // =========================================================================
  // INTERACTION OVERLAYS (Range, Interceptor Sector, Item AoE, Selection)
  // =========================================================================

  updateInteractionOverlays(interaction, selection, sim, simTime) {
    this.tileHighlight.visible = false;
    this.rangeRing.visible = false;
    this.rangeDisc.visible = false;
    this.sectorGroup.visible = false;
    while (this.areaTilesGroup.children.length > 0) {
      const c = this.areaTilesGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }

    // 1. Active tower placement or facing selection
    if ((interaction.mode === 'place_tower' || interaction.mode === 'choose_dir') && interaction.hoverTile) {
      const { x, z } = interaction.hoverTile;
      const def = TOWER_DEFS[interaction.towerType];
      const preview = interaction.lastPreview;
      const valid = preview ? preview.valid : false;
      const col = valid ? (preview?.changesRoutes ? 0xfbbf24 : 0x34f5a8) : 0xef4444;
      const isPlat = def?.placement.includes('platform');
      const y = isPlat ? PLATFORM_TOP_Y + 0.04 : 0.07;

      this.tileHighlight.visible = true;
      this.tileHighlight.position.set(x, y, z);
      this.tileHighlight.material.color.setHex(col);

      if (def?.directional) {
        this._showInterceptorSector(x, z, interaction.facingDir ?? 2, def.rangeForward, def.rangeSide, def.rangeBack, valid ? 0x34f5a8 : 0xef4444);
      } else if (def?.range > 0) {
        this._showCircleRange(x, z, def.range, valid ? new THREE.Color(def.color).getHex() : 0xef4444);
      }
      return;
    }

    // 2. Active item targeting preview
    if (interaction.mode === 'use_item' && interaction.hoverTile) {
      const { x, z } = interaction.hoverTile;
      const preview = interaction.lastPreview;
      const valid = preview ? preview.valid : false;
      const col = valid ? 0xfbbf24 : 0xef4444;
      this.tileHighlight.visible = true;
      this.tileHighlight.position.set(x, 0.09, z);
      this.tileHighlight.material.color.setHex(col);

      if (preview?.affectedTiles?.length > 0) {
        const geo = new THREE.PlaneGeometry(0.92, 0.92);
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.34 + Math.sin(simTime * 7) * 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        for (const c of preview.affectedTiles) {
          const m = new THREE.Mesh(geo, mat);
          m.rotation.x = -Math.PI / 2;
          m.position.set(c.x, 0.08, c.z);
          this.areaTilesGroup.add(m);
        }
      }
      return;
    }

    // 3. Selected tower range display
    if (selection && selection.kind === 'tower') {
      const t = sim.towers.find((tw) => tw.id === selection.id && !tw.dead);
      if (t) {
        const def = TOWER_DEFS[t.type];
        const isPlat = def.placement.includes('platform');
        this.tileHighlight.visible = true;
        this.tileHighlight.position.set(t.x, isPlat ? PLATFORM_TOP_Y + 0.04 : 0.07, t.z);
        this.tileHighlight.material.color.set(def.color);

        if (t.type === 'interceptor') {
          const br = t.branch ? def.branches[t.branch] : null;
          this._showInterceptorSector(
            t.x,
            t.z,
            t.dir,
            br?.rangeForward ?? def.rangeForward,
            br?.rangeSide ?? def.rangeSide,
            def.rangeBack,
            new THREE.Color(def.color).getHex()
          );
        } else {
          const br = t.branch ? def.branches[t.branch] : null;
          const lv2 = t.level >= 2 && def.lv2 ? def.lv2 : null;
          const r = br?.tauntRange ?? lv2?.range ?? def.range;
          if (r > 0) this._showCircleRange(t.x, t.z, r, new THREE.Color(def.color).getHex());
        }
      }
    }
  }

  _showCircleRange(x, z, radius, colorHex) {
    this.rangeRing.visible = true;
    this.rangeRing.position.set(x, 0.06, z);
    this.rangeRing.scale.set(radius, radius, 1);
    this.rangeRing.material.color.setHex(colorHex);

    this.rangeDisc.visible = true;
    this.rangeDisc.position.set(x, 0.055, z);
    this.rangeDisc.scale.set(radius, radius, 1);
    this.rangeDisc.material.color.setHex(colorHex);
  }

  _showInterceptorSector(x, z, dir, fwd, side, back, colorHex) {
    const dv = DIR_VECTORS[dir];
    const len = fwd + back;
    const width = side * 2;
    const centerDist = (fwd - back) * 0.5;

    this.sectorGroup.visible = true;
    this.sectorGroup.position.set(x, 0.09, z);
    this.sectorGroup.rotation.y = dv.angle;

    this.sectorFill.scale.set(width, len, 1);
    this.sectorFill.position.set(0, 0, centerDist);
    this.sectorFill.material.color.setHex(colorHex);

    const hw = width * 0.5;
    const z0 = -back;
    const z1 = fwd;
    const pts = [
      new THREE.Vector3(-hw, 0.01, z0),
      new THREE.Vector3(hw, 0.01, z0),
      new THREE.Vector3(hw, 0.01, z1),
      new THREE.Vector3(-hw, 0.01, z1),
    ];
    this.sectorBorder.geometry.dispose();
    this.sectorBorder.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.sectorBorder.material.color.setHex(colorHex);

    this.sectorArrow.position.set(0, 0.08, fwd * 0.52);
    this.sectorArrow.material.color.setHex(colorHex);
  }

  // =========================================================================
  // BOSS TELEGRAPHS & ACTIVE TERRAIN HAZARDS
  // =========================================================================

  syncBossHazardsAndTelegraphs(sim, simTime) {
    while (this.hazardGroup.children.length > 0) {
      this.hazardGroup.remove(this.hazardGroup.children[this.hazardGroup.children.length - 1]);
    }
    if (!this._hzGeo) {
      this._hzGeo = {
        pad: new THREE.PlaneGeometry(0.94, 0.94),
        ring: new THREE.RingGeometry(0.32, 0.44, 20),
        bhCore: new THREE.SphereGeometry(0.36, 12, 8),
        bhRim: new THREE.TorusGeometry(0.48, 0.055, 8, 24),
        wall: new THREE.BoxGeometry(0.88, 0.78, 0.88),
        wallWire: new THREE.BoxGeometry(0.92, 0.82, 0.92),
        pillar: new THREE.CylinderGeometry(0.42, 0.42, 1.35, 8, 1, true),
      };
      this._hzMat = {
        telePad: new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false }),
        teleRing: new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
        bhCore: new THREE.MeshBasicMaterial({ color: 0x1e052b }),
        bhRim: new THREE.MeshBasicMaterial({ color: 0xc084fc }),
        lockWall: new THREE.MeshBasicMaterial({ color: 0xe11d48, transparent: true, opacity: 0.38, depthWrite: false }),
        lockWire: new THREE.MeshBasicMaterial({ color: 0xff3b5c, wireframe: true }),
        reject: new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false }),
      };
    }

    // Active Telegraphs (pulsing crimson warning chevrons + shrinking countdown ring!)
    for (const tg of sim.telegraphs) {
      const frac = Math.max(0, tg.remaining / Math.max(0.1, tg.duration));
      this._hzMat.telePad.opacity = 0.25 + Math.sin(simTime * 16) * 0.14;
      for (const cell of tg.tiles) {
        const pad = new THREE.Mesh(this._hzGeo.pad, this._hzMat.telePad);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(cell.x, 0.11, cell.z);
        this.hazardGroup.add(pad);

        const ring = new THREE.Mesh(this._hzGeo.ring, this._hzMat.teleRing);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(cell.x, 0.14, cell.z);
        ring.scale.setScalar(0.55 + frac * 0.7);
        this.hazardGroup.add(ring);
      }
    }

    // Active Boss Hazards (Mirage Blackhole swirling vortex / Shadow Crimson Lockdown Wall)
    for (const hz of sim.bossHazards) {
      for (const cell of hz.tiles) {
        if (hz.kind === 'blackhole') {
          const core = new THREE.Mesh(this._hzGeo.bhCore, this._hzMat.bhCore);
          core.position.set(cell.x, 0.42, cell.z);
          const rim = new THREE.Mesh(this._hzGeo.bhRim, this._hzMat.bhRim);
          rim.rotation.x = Math.PI / 2;
          rim.rotation.z = simTime * 3.5;
          rim.position.set(cell.x, 0.36, cell.z);
          this.hazardGroup.add(core, rim);
        } else {
          this._hzMat.lockWall.opacity = 0.36 + Math.sin(simTime * 8) * 0.1;
          const wall = new THREE.Mesh(this._hzGeo.wall, this._hzMat.lockWall);
          wall.position.set(cell.x, 0.4, cell.z);
          const wire = new THREE.Mesh(this._hzGeo.wallWire, this._hzMat.lockWire);
          wire.position.set(cell.x, 0.4, cell.z);
          this.hazardGroup.add(wall, wire);
        }
      }
    }

    // Active denial rejection marker
    if (this.rejectionFlash && this.rejectionFlash.ttl > 0) {
      const rf = this.rejectionFlash;
      this._hzMat.reject.opacity = 0.48 * Math.min(1, rf.ttl);
      for (const pt of rf.points) {
        const pillar = new THREE.Mesh(this._hzGeo.pillar, this._hzMat.reject);
        pillar.position.set(pt.x, 0.7, pt.z);
        this.hazardGroup.add(pillar);
      }
    }
  }

  // =========================================================================
  // COMBAT TRANSIENT EFFECTS (Beams, Heals, AoE Pulses, Particles)
  // =========================================================================

  processEvent(ev) {
    if (ev.type === 'beam_shot') {
      const palette = {
        rail_shot: { col: 0x34f5a8, width: 0.045, life: 0.22 },
        pierce_rail: { col: 0x67e8f9, width: 0.085, life: 0.34 },
        suppress_bolt: { col: 0x38bdf8, width: 0.04, life: 0.18 },
        firewall_arc: { col: 0x22d3ee, width: 0.055, life: 0.2 },
        honeypot_zap: { col: 0xfbbf24, width: 0.045, life: 0.22 },
        honeypot_counter: { col: 0xe879f9, width: 0.06, life: 0.26 },
      }[ev.kind] || { col: 0x38bdf8, width: 0.05, life: 0.2 };
      this._spawnBeam(
        new THREE.Vector3(ev.fromX, ev.fromY ?? 0.9, ev.fromZ),
        new THREE.Vector3(ev.toX, ev.toY ?? 0.45, ev.toZ),
        palette.col,
        palette.width,
        palette.life
      );
    } else if (ev.type === 'enemy_ranged') {
      this._spawnBeam(
        new THREE.Vector3(ev.fromX, 0.62, ev.fromZ),
        new THREE.Vector3(ev.toX, 0.85, ev.toZ),
        ev.encrypt ? 0xff2a55 : 0xfb7185,
        ev.encrypt ? 0.075 : 0.045,
        0.38
      );
    } else if (ev.type === 'heal_beam') {
      this._spawnBeam(
        new THREE.Vector3(ev.fromX, 1.35, ev.fromZ),
        new THREE.Vector3(ev.toX, ev.toOnNode ? 0.65 : 0.72, ev.toZ),
        0x4ade80,
        0.055,
        0.48
      );
      this._spawnShockRing(ev.toX, ev.toZ, 0.65, 0x4ade80, 0.42);
    } else if (ev.type === 'aoe_pulse') {
      const col = ev.kind === 'firewall_dpi' ? 0x22d3ee : (ev.lv2 ? 0xe879f9 : 0xc084fc);
      this._spawnShockRing(ev.x, ev.z, ev.radius, col, 0.5);
    } else if (ev.type === 'skill_snare') {
      this._spawnShockRing(ev.x, ev.z, ev.radius, 0xfbbf24, 0.72);
    } else if (ev.type === 'skill_failover') {
      this._spawnShockRing(ev.x, ev.z, ev.radius, 0x34d399, 0.95);
      this._spawnDomeFlash(ev.x, ev.z, ev.radius, 0x34d399, 0.85);
    } else if (ev.type === 'node_ram' || ev.type === 'boss_surge_hit') {
      this._spawnShockRing(ev.toX ?? ev.x, ev.toZ ?? ev.z, ev.type === 'boss_surge_hit' ? 1.8 : 1.1, 0xef4444, 0.45);
      this._spawnParticleBurst(ev.toX ?? ev.x, 0.5, ev.toZ ?? ev.z, 0xf97316, 10);
    } else if (ev.type === 'boss_route_storm') {
      this._spawnShockRing(ev.x, ev.z, ev.radius, 0xc084fc, 0.85);
    } else if (ev.type === 'packer_shield') {
      for (const t of ev.targets) {
        this._spawnBeam(
          new THREE.Vector3(ev.fromX, 0.55, ev.fromZ),
          new THREE.Vector3(t.x, 0.48, t.z),
          0xfde047,
          0.038,
          0.42
        );
      }
    } else if (ev.type === 'trojan_payload_blast') {
      this._spawnShockRing(ev.x, ev.z, ev.radius, 0xff2a55, 0.65);
      this._spawnParticleBurst(ev.x, 0.5, ev.z, 0xf43f5e, 16);
    } else if (ev.type === 'enemy_revealed') {
      this._spawnShockRing(ev.x, ev.z, 0.95, 0xe879f9, 0.45);
    } else if (ev.type === 'worm_split') {
      this._spawnShockRing(ev.x, ev.z, 0.75, 0xf97316, 0.38);
    } else if (ev.type === 'enemy_killed') {
      this._spawnParticleBurst(ev.x, (ev.y || 0) + 0.4, ev.z, ev.isBoss ? 0xff2a55 : 0xfb7185, ev.isBoss ? 28 : 10);
      if (ev.isBoss) this._spawnShockRing(ev.x, ev.z, 3.6, 0xff3b5c, 1.1);
    } else if (ev.type === 'tower_destroyed') {
      this._spawnParticleBurst(ev.tower.x, 0.6, ev.tower.z, 0xef4444, 18);
      this._spawnShockRing(ev.tower.x, ev.tower.z, 1.5, 0xef4444, 0.65);
    } else if (ev.type === 'node_isolated') {
      this._spawnShockRing(ev.x, ev.z, 1.3, 0xef4444, 0.55);
    } else if (ev.type === 'node_bypassed') {
      this._spawnShockRing(ev.x, ev.z, 1.5, 0x38bdf8, 0.65);
    } else if (ev.type === 'boss_phase') {
      this._spawnShockRing(ev.enemy.x, ev.enemy.z, 2.8, 0xff2a55, 0.9);
      this._spawnParticleBurst(ev.enemy.x, 0.9, ev.enemy.z, 0xf97316, 20);
    } else if (ev.type === 'item_used') {
      const col = ev.itemId === 'downgrade' ? 0xfbbf24 : ev.itemId === 'backup' ? 0x38bdf8 : 0xf97316;
      this._spawnShockRing(ev.x, ev.z, ev.itemId === 'downgrade' ? 2.0 : 1.15, col, 0.65);
    } else if (ev.type === 'action_denied' && ev.sealed) {
      const pts = [{ x: ev.x, z: ev.z }];
      for (const be of ev.blockedEntries || []) pts.push({ x: be.x, z: be.z });
      if (ev.blockedEnemy) pts.push({ x: ev.blockedEnemy.x, z: ev.blockedEnemy.z });
      this.rejectionFlash = { points: pts, ttl: 1.8 };
    }
  }

  _getCachedMat(colorHex) {
    if (!this._fxMatCache) this._fxMatCache = new Map();
    let m = this._fxMatCache.get(colorHex);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this._fxMatCache.set(colorHex, m);
    }
    return m;
  }

  _spawnBeam(from, to, colorHex, width, life) {
    if (!this._beamGeo) this._beamGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 6);
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = Math.max(0.05, dir.length());
    const mesh = new THREE.Mesh(this._beamGeo, this._getCachedMat(colorHex));
    mesh.scale.set(width, len, width);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.transientGroup.add(mesh);
    this.effects.push({ kind: 'beam', mesh, baseW: width, len, life, maxLife: life, shared: true });
  }

  _spawnShockRing(x, z, maxRadius, colorHex, life) {
    if (!this._ringGeo) this._ringGeo = new THREE.RingGeometry(0.76, 1.0, 28);
    const mesh = new THREE.Mesh(this._ringGeo, this._getCachedMat(colorHex));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.12, z);
    mesh.scale.set(0.2, 0.2, 1);
    this.transientGroup.add(mesh);
    this.effects.push({ kind: 'ring', mesh, maxRadius, life, maxLife: life, shared: true });
  }

  _spawnDomeFlash(x, z, radius, colorHex, life) {
    const geo = new THREE.SphereGeometry(radius, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.hexShieldTex,
      color: colorHex,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.05, z);
    this.transientGroup.add(mesh);
    this.effects.push({ kind: 'dome', mesh, life, maxLife: life, shared: false });
  }

  _spawnParticleBurst(x, y, z, colorHex, count = 10) {
    if (!this._partGeo) this._partGeo = new THREE.OctahedronGeometry(0.085, 0);
    const mat = this._getCachedMat(colorHex);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this._partGeo, mat);
      mesh.position.set(x, y, z);
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.3;
      const spd = 1.4 + (i % 4) * 0.65;
      const vx = Math.cos(a) * spd;
      const vy = 1.8 + (i % 3) * 0.9;
      const vz = Math.sin(a) * spd;
      this.transientGroup.add(mesh);
      this.effects.push({ kind: 'particle', mesh, vx, vy, vz, life: 0.55, maxLife: 0.55, shared: true });
    }
  }

  step(dt) {
    if (this.rejectionFlash) {
      this.rejectionFlash.ttl -= dt;
      if (this.rejectionFlash.ttl <= 0) this.rejectionFlash = null;
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.transientGroup.remove(fx.mesh);
        if (!fx.shared) {
          fx.mesh.geometry?.dispose?.();
          fx.mesh.material?.dispose?.();
        }
        this.effects.splice(i, 1);
        continue;
      }
      const u = 1 - fx.life / fx.maxLife;
      if (fx.kind === 'beam') {
        const w = Math.max(0.005, fx.baseW * (1 - u * 0.85));
        fx.mesh.scale.set(w, fx.len, w);
      } else if (fx.kind === 'ring') {
        const s = 0.25 + u * fx.maxRadius;
        fx.mesh.scale.set(s, s, 1);
      } else if (fx.kind === 'dome') {
        fx.mesh.scale.setScalar(0.6 + u * 0.5);
        fx.mesh.material.opacity = (1 - u) * 0.5;
      } else if (fx.kind === 'particle') {
        fx.vy -= 5.8 * dt;
        fx.mesh.position.x += fx.vx * dt;
        fx.mesh.position.y = Math.max(0.05, fx.mesh.position.y + fx.vy * dt);
        fx.mesh.position.z += fx.vz * dt;
        fx.mesh.rotation.x += 5 * dt;
        fx.mesh.rotation.y += 4 * dt;
        fx.mesh.scale.setScalar(Math.max(0.05, 1 - u));
      }
    }
  }
}
