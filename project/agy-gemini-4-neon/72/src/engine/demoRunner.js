import { getDemoConfig } from '../data/demos.js';

function smoothstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Deterministic Demo Runner driving:
 *  - Choreographed scripted player actions (visible virtual cursor, drag preview, drop, item cast, skill click)
 *  - Smooth cinematic camera interpolation (map overview -> focus -> combat follow)
 *  - Subtitle timeline
 * Works identically in live playback AND deterministic frame-by-frame `window.videoExport`.
 */
export class DemoRunner {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.config = null;
    this.elapsed = 0;
    this.firedActions = new Set();

    // Virtual cursor state in normalized viewport [0..1]
    this.cursor = {
      visible: false,
      x: 0.5,
      y: 0.5,
      clicking: false,
      draggingLabel: null,
      moveFrom: { x: 0.5, y: 0.5 },
      moveTo: { x: 0.5, y: 0.5 },
      moveStart: 0,
      moveDur: 0,
      targetTile: null,
      targetSelector: null,
    };
    this.subtitle = '';
  }

  start(runId) {
    this.config = getDemoConfig(runId);
    this.active = true;
    this.elapsed = 0;
    this.firedActions.clear();
    this.subtitle = '';
    this.cursor.visible = true;
    this.cursor.x = 0.52;
    this.cursor.y = 0.54;
    this.cursor.clicking = false;
    this.cursor.draggingLabel = null;
    this.cursor.moveDur = 0;
    this.cursor.targetTile = null;
    this.cursor.targetSelector = null;

    this._applyCamera(0);
    this._updateSubtitle(0);
  }

  stop() {
    this.active = false;
    this.config = null;
    this.cursor.visible = false;
    this.cursor.draggingLabel = null;
    this.subtitle = '';
  }

  isFinished() {
    return !this.active || !this.config || this.elapsed >= this.config.duration;
  }

  step(dt) {
    if (!this.active || !this.config) return;
    this.elapsed += dt;

    // 1. Update cinematic camera along keyframes
    this._applyCamera(this.elapsed);

    // 2. Fire any scheduled demo actions whose timestamp has arrived
    for (let i = 0; i < this.config.actions.length; i++) {
      if (this.firedActions.has(i)) continue;
      const act = this.config.actions[i];
      if (this.elapsed >= act.t) {
        this.firedActions.add(i);
        this._executeAction(act);
      }
    }

    // 3. Interpolate virtual cursor smoothly
    this._updateCursor(this.elapsed);

    // 4. Update subtitle
    this._updateSubtitle(this.elapsed);
  }

  _applyCamera(t) {
    const keys = this.config.cameraTrack;
    if (!keys || keys.length === 0) return;
    if (t <= keys[0].t) {
      this.app.renderer.setCameraState(keys[0]);
      return;
    }
    const last = keys[keys.length - 1];
    if (t >= last.t) {
      this.app.renderer.setCameraState(last);
      return;
    }
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (t >= a.t && t <= b.t) {
        const u = smoothstep((t - a.t) / Math.max(0.001, b.t - a.t));
        this.app.renderer.setCameraState({
          target: [
            a.target[0] + (b.target[0] - a.target[0]) * u,
            a.target[1] + (b.target[1] - a.target[1]) * u,
            a.target[2] + (b.target[2] - a.target[2]) * u,
          ],
          azimuth: a.azimuth + (b.azimuth - a.azimuth) * u,
          polar: a.polar + (b.polar - a.polar) * u,
          distance: a.distance + (b.distance - a.distance) * u,
        });
        return;
      }
    }
  }

  _resolveSelectorPos(selector) {
    const el = document.querySelector(selector);
    if (!el) return { x: 0.5, y: 0.85 };
    const r = el.getBoundingClientRect();
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    return {
      x: (r.left + r.width * 0.5) / w,
      y: (r.top + r.height * 0.5) / h,
    };
  }

  _resolveTilePos(tx, tz) {
    const p = this.app.renderer.projectWorldToNorm(tx, 0.25, tz);
    return p || { x: 0.5, y: 0.5 };
  }

  _executeAction(act) {
    const sim = this.app.sim;
    this.cursor.clicking = false;

    if (act.kind === 'cursor_move_ui') {
      this.cursor.moveFrom = { x: this.cursor.x, y: this.cursor.y };
      this.cursor.targetSelector = act.selector;
      this.cursor.targetTile = null;
      this.cursor.moveTo = this._resolveSelectorPos(act.selector);
      this.cursor.moveStart = this.elapsed;
      this.cursor.moveDur = act.dur || 1.2;
    } else if (act.kind === 'cursor_move_tile') {
      this.cursor.moveFrom = { x: this.cursor.x, y: this.cursor.y };
      this.cursor.targetTile = { x: act.x, z: act.z };
      this.cursor.targetSelector = null;
      this.cursor.moveTo = this._resolveTilePos(act.x, act.z);
      this.cursor.moveStart = this.elapsed;
      this.cursor.moveDur = act.dur || 1.4;
    } else if (act.kind === 'cursor_park') {
      this.cursor.moveFrom = { x: this.cursor.x, y: this.cursor.y };
      this.cursor.targetTile = null;
      this.cursor.targetSelector = null;
      this.cursor.moveTo = { x: act.nx, y: act.ny };
      this.cursor.moveStart = this.elapsed;
      this.cursor.moveDur = act.dur || 1.0;
    } else if (act.kind === 'drag_tower_start') {
      this.cursor.clicking = true;
      this.cursor.draggingLabel = '网闸';
      this.app.beginTowerPlacement(act.towerType);
    } else if (act.kind === 'hover_preview_tile') {
      this.app.updatePlacementHover(act.x, act.z);
    } else if (act.kind === 'drop_tower_confirm') {
      this.cursor.clicking = true;
      this.cursor.draggingLabel = null;
      this.app.confirmTowerPlacement(act.towerType, act.x, act.z, 2);
    } else if (act.kind === 'force_breach_node') {
      const t = sim.getTowerAt(act.x, act.z);
      if (t) {
        sim.emit('node_ram', { fromX: act.x, fromZ: act.z - 1, toX: act.x, toZ: act.z });
        sim.damageTower(t, 9999, { fromX: act.x, fromZ: act.z - 1, isRam: true });
      }
    } else if (act.kind === 'select_item') {
      this.cursor.clicking = true;
      this.app.beginItemTargeting(act.itemId);
    } else if (act.kind === 'hover_item_tile') {
      this.app.updateItemHover(act.itemId, act.x, act.z);
    } else if (act.kind === 'use_item_confirm') {
      this.cursor.clicking = true;
      this.app.confirmItemUse(act.itemId, act.x, act.z);
    } else if (act.kind === 'trigger_shadow_lock') {
      const boss = sim.enemies.find((e) => !e.dead && e.type === 'boss_shadow');
      if (boss) {
        boss.phase = 3;
        boss.cloaked = false;
        boss.hp = Math.min(boss.hp, Math.round(boss.maxHp * 0.35));
        sim.emit('boss_phase', { enemy: boss, phase: 3, label: '破坏锁环' });
        sim.triggerShadowRingLock(boss, act.tiles);
      }
    } else if (act.kind === 'ensure_demo3_crisis') {
      const ic = sim.getTowerAt(act.towerX, act.towerZ);
      if (ic && ic.encryptTimer <= 0) {
        sim.damageTower(ic, 55, { fromX: act.towerX + 1, fromZ: act.towerZ - 1, encrypt: 7.5 });
      }
      const fw = sim.getTowerAt(act.fwX, act.fwZ);
      if (fw) {
        fw.hp = Math.min(fw.hp, Math.round(fw.maxHp * 0.34));
        fw.hitFlash = 1.0;
      }
    } else if (act.kind === 'select_tower_tile') {
      this.cursor.clicking = true;
      const t = sim.getTowerAt(act.x, act.z);
      if (t) this.app.selectEntity({ kind: 'tower', id: t.id });
    } else if (act.kind === 'click_skill_btn') {
      this.cursor.clicking = true;
      const sel = this.app.selection;
      if (sel && sel.kind === 'tower') {
        sim.triggerTowerSkill(sel.id);
      }
    }
  }

  _updateCursor(t) {
    if (this.cursor.targetTile) {
      this.cursor.moveTo = this._resolveTilePos(this.cursor.targetTile.x, this.cursor.targetTile.z);
    } else if (this.cursor.targetSelector) {
      this.cursor.moveTo = this._resolveSelectorPos(this.cursor.targetSelector);
    }

    if (this.cursor.moveDur > 0) {
      const u = smoothstep((t - this.cursor.moveStart) / this.cursor.moveDur);
      this.cursor.x = this.cursor.moveFrom.x + (this.cursor.moveTo.x - this.cursor.moveFrom.x) * u;
      this.cursor.y = this.cursor.moveFrom.y + (this.cursor.moveTo.y - this.cursor.moveFrom.y) * u;
      // Continuously update placement preview along drag path
      if (this.app.interaction.mode === 'place_tower' && this.cursor.targetTile && u > 0.65) {
        this.app.updatePlacementHover(this.cursor.targetTile.x, this.cursor.targetTile.z);
      } else if (this.app.interaction.mode === 'use_item' && this.cursor.targetTile && u > 0.65) {
        this.app.updateItemHover(this.app.interaction.itemId, this.cursor.targetTile.x, this.cursor.targetTile.z);
      }
    }
  }

  _updateSubtitle(t) {
    let text = '';
    for (const s of this.config.subtitles) {
      if (t >= s.start && t <= s.end) {
        text = s.text;
        break;
      }
    }
    this.subtitle = text;
  }
}
