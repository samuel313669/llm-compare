// Main AE-Flavored Motion Design Editor Orchestrator & Deterministic window.videoExport Driver
// Coordinates Project Panel, WebGL2 Composition Viewport, 2D/3D Gizmo Overlay, Synchronized Timeline,
// Value/Speed Curve Editor, Procedural Node Graph, Property & Expression Inspector, Web Audio & Undo/Redo.

import { clamp } from './math/vecMat.js';
import {
  HistoryManager,
  createComposition,
  createLayer,
  precomposeSelectedLayers,
  serializeProject,
  deserializeProject,
  nextId
} from './core/model.js';
import { NODE_DEFS } from './core/nodes.js';
import { BUILTIN_STROKE_GLYPHS, FONT_CATALOG } from './geometry/glyphs.js';
import { clearAllParticleCaches } from './simulation/particles.js';
import { WebGL2CompRenderer } from './render/webglRenderer.js';
import { ProceduralSoundEngine, evaluateCompAudioLevelAt } from './audio/soundEngine.js';
import { CanvasOverlayController } from './ui/canvasOverlay.js';
import { TimelineAndCurveEditor } from './ui/timelineEditor.js';
import { NodeGraphEditor } from './ui/nodeGraphEditor.js';
import { PropertyInspector } from './ui/propertyInspector.js';
import { createForgedCharacterDemoProject, createEmptyProject } from './demo/forgedCharProject.js';

export class AEForgeApp {
  constructor() {
    this.project = createForgedCharacterDemoProject();
    this.history = new HistoryManager(60);
    this.soundEngine = new ProceduralSoundEngine();

    this.currentTime = 0.0;
    this.isPlaying = false;
    this.isExporting = false;
    this.loopWorkArea = true;
    this.activeTool = 'select';
    this.bottomTab = 'timeline'; // 'timeline' | 'curve' | 'nodes'
    this.viewportZoom = 'fit';   // 'fit' | number
    this.selectedLayerIds = ['lyr_forged_char'];

    this._lastRafTs = 0;
    this._toastTimer = null;

    const glCanvas = document.getElementById('comp-webgl-canvas');
    const ovCanvas = document.getElementById('comp-overlay-canvas');

    this.renderer = new WebGL2CompRenderer(glCanvas);
    this.overlay = new CanvasOverlayController(ovCanvas, this);
    this.timeline = new TimelineAndCurveEditor(this);
    this.nodeEditor = new NodeGraphEditor(this);
    this.inspector = new PropertyInspector(this);

    this._initUIControls();
    this._initKeyboardShortcuts();
    this._initResizeObserver();

    // Perform initial full render at Frame 0 (0.00s)
    this.updateViewportFitting();
    this.requestRender(true);

    // Start background RAF loop (only advances clock when this.isPlaying && !this.isExporting)
    this._rafLoop = this._rafLoop.bind(this);
    requestAnimationFrame(this._rafLoop);
  }

  getActiveComp() {
    if (!this.project?.comps?.length) return null;
    return this.project.comps.find((c) => c.id === this.project.activeCompId) || this.project.comps[0];
  }

  setActiveComp(compId) {
    const target = this.project.comps.find((c) => c.id === compId);
    if (!target) return;
    this.pause();
    this.project.activeCompId = target.id;
    this.currentTime = clamp(this.currentTime, 0, target.duration);
    this.selectedLayerIds = target.layers[0] ? [target.layers[0].id] : [];
    this.timeline.activeCurveTarget = null;
    this.nodeEditor._hasInitialFit = false;
    this.updateViewportFitting();
    this.requestRender(true);
  }

  getPrimarySelectedLayer() {
    const comp = this.getActiveComp();
    if (!comp || !this.selectedLayerIds.length) return null;
    return comp.layers.find((l) => l.id === this.selectedLayerIds[0]) || null;
  }

  selectLayers(ids) {
    const comp = this.getActiveComp();
    const validSet = new Set((comp?.layers || []).map((l) => l.id));
    this.selectedLayerIds = (ids || []).filter((id) => validSet.has(id));
    this.timeline.renderLayerListDOM();
    this.timeline.renderTracksCanvas();
    this.timeline.renderCurveCanvas();
    this.inspector.render();
    this._renderCanvasAndOverlay();
  }

  setActiveTool(tool) {
    this.activeTool = tool;
    document.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tool === tool);
    });
    this._renderCanvasAndOverlay();
  }

  switchBottomTab(tab) {
    this.bottomTab = tab;
    document.querySelectorAll('[data-btab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.btab === tab);
    });
    document.getElementById('pane-timeline').hidden = tab !== 'timeline';
    document.getElementById('pane-curve').hidden = tab !== 'curve';
    document.getElementById('pane-nodes').hidden = tab !== 'nodes';

    if (tab === 'timeline') {
      this.timeline.renderLayerListDOM();
      this.timeline.renderTracksCanvas();
    } else if (tab === 'curve') {
      this.timeline.renderCurveCanvas();
    } else if (tab === 'nodes') {
      this.nodeEditor.renderInspector();
      this.nodeEditor.render();
    }
  }

  setCurrentTime(t) {
    const comp = this.getActiveComp();
    if (!comp) return;
    this.currentTime = clamp(t, 0, comp.duration);
    this.requestRender(false);
  }

  play() {
    if (this.isExporting) return;
    const comp = this.getActiveComp();
    if (!comp) return;
    this.soundEngine.unlock();
    const waEnd = comp.workAreaEnd ?? comp.duration;
    const waStart = comp.workAreaStart ?? 0;
    if (this.currentTime >= waEnd - 1e-3) {
      this.currentTime = waStart;
    }
    this.isPlaying = true;
    this._lastRafTs = performance.now();
    this._updatePlayButtonUI();
    this._renderCanvasAndOverlay();
  }

  pause() {
    this.isPlaying = false;
    this.soundEngine.stopAll();
    this._updatePlayButtonUI();
    if (this.renderer) {
      this._renderCanvasAndOverlay();
    }
  }

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  _updatePlayButtonUI() {
    const btn = document.getElementById('btn-play-pause');
    if (btn) {
      btn.textContent = this.isPlaying ? '⏸ 暂停' : '▶ 播放';
      btn.classList.toggle('is-playing', this.isPlaying);
    }
  }

  _rafLoop(nowTs) {
    if (this.isPlaying && !this.isExporting) {
      const comp = this.getActiveComp();
      if (comp) {
        const dt = clamp((nowTs - this._lastRafTs) / 1000, 0, 0.08);
        this._lastRafTs = nowTs;
        const prevT = this.currentTime;
        const waStart = comp.workAreaStart ?? 0;
        const waEnd = Math.max(waStart + 0.1, comp.workAreaEnd ?? comp.duration);
        let nextT = prevT + dt;

        if (nextT >= waEnd) {
          if (this.loopWorkArea) {
            nextT = waStart + ((nextT - waStart) % (waEnd - waStart));
          } else {
            nextT = waEnd;
            this.pause();
          }
        }

        this.currentTime = clamp(nextT, 0, comp.duration);
        this.soundEngine.syncPlayback(this.project, comp, prevT, this.currentTime, this.isPlaying, this.isExporting);
        this.requestRender(false);
      }
    } else {
      this._lastRafTs = nowTs;
    }
    requestAnimationFrame(this._rafLoop);
  }

  _renderCanvasAndOverlay() {
    const comp = this.getActiveComp();
    if (!comp) return;
    this.renderer.renderProjectComp(this.project, comp, this.currentTime);
    // Like After Effects RAM Preview, keep canvas unobstructed during playback & videoExport; show full gizmos when paused!
    if (this.isPlaying || this.isExporting) {
      const ov = this.overlay.canvas;
      if (ov.width !== comp.width || ov.height !== comp.height) {
        ov.width = comp.width;
        ov.height = comp.height;
      }
      this.overlay.ctx.clearRect(0, 0, ov.width, ov.height);
    } else {
      this.overlay.render();
    }
  }

  requestRender(fullStructuralRefresh = false) {
    const comp = this.getActiveComp();
    if (!comp) return;

    // 1. Render WebGL2 Composition + Interactive Overlay
    this._renderCanvasAndOverlay();

    // 2. Structural vs Fast Frame-rate UI Synchronization
    if (fullStructuralRefresh) {
      this._renderLeftProjectPanel();
      this.timeline.renderLayerListDOM();
      this.inspector.render();
      this.nodeEditor.renderInspector();
      this._updateUndoRedoButtons();
      this._updateViewportMeta(comp);
    } else {
      this.inspector.syncLiveValues();
    }

    // 3. Synchronized Time Views (Timeline Tracks, Curve Graph, Node Graph, Timecode & Audio Level Meter)
    if (this.bottomTab === 'timeline') {
      this.timeline.renderTracksCanvas();
    } else if (this.bottomTab === 'curve') {
      this.timeline.renderCurveCanvas();
    } else if (this.bottomTab === 'nodes') {
      this.nodeEditor.render();
    }

    this._updateTimecodeAndAudioMeter(comp);
  }

  // Deterministic frame-accurate stepping for window.videoExport.frame(i)
  renderDeterministicExportFrame(timeSec) {
    const comp = this.getActiveComp();
    if (!comp) return;
    this.currentTime = clamp(timeSec, 0, comp.duration);
    this._renderCanvasAndOverlay();
    this.renderer.gl.finish();
    this.inspector.syncLiveValues();
    this.timeline.renderTracksCanvas();
    if (this.bottomTab === 'curve') this.timeline.renderCurveCanvas();
    if (this.bottomTab === 'nodes') this.nodeEditor.render();
    this._updateTimecodeAndAudioMeter(comp);
  }

  _updateTimecodeAndAudioMeter(comp) {
    const fps = comp.fps || 30;
    const curFrame = Math.round(this.currentTime * fps);
    const totFrames = Math.round(comp.duration * fps);
    const tcEl = document.getElementById('timecode-readout');
    if (tcEl) {
      tcEl.textContent = `${this.currentTime.toFixed(2).padStart(5, '0')}s / ${comp.duration.toFixed(1)}s · 帧 ${String(curFrame).padStart(3, '0')}/${totFrames}`;
    }

    const stageEl = document.getElementById('stage-phase-pill');
    if (stageEl) {
      if (comp.id === 'comp_main_forge') {
        const t = this.currentTime;
        if (t < 3.6) {
          stageEl.textContent = '① 写成 · 逐笔熔写';
          stageEl.dataset.phase = '1';
        } else if (t < 6.5) {
          stageEl.textContent = '② 成块 · 炽热挤出';
          stageEl.dataset.phase = '2';
        } else if (t < 11.2) {
          stageEl.textContent = '③ 锻打 · 重锤迸火';
          stageEl.dataset.phase = '3';
        } else {
          stageEl.textContent = '④ 冷却 · 寒钢定型';
          stageEl.dataset.phase = '4';
        }
        stageEl.hidden = false;
      } else {
        stageEl.textContent = comp.name;
        stageEl.dataset.phase = '0';
      }
    }

    // Visual Audio Meter sampled deterministically from audio layers
    const levels = evaluateCompAudioLevelAt(this.project, comp, this.currentTime);
    const barL = document.getElementById('meter-bar-l');
    const barR = document.getElementById('meter-bar-r');
    if (barL) barL.style.width = `${Math.round(levels.left * 100)}%`;
    if (barR) barR.style.width = `${Math.round(levels.right * 100)}%`;
  }

  _updateViewportMeta(comp) {
    const titleEl = document.getElementById('project-title-label');
    if (titleEl) titleEl.textContent = this.project.name || '动效工程';

    const badge = document.getElementById('comp-res-badge');
    if (badge) {
      badge.textContent = `${comp.width}×${comp.height} · ${comp.fps}fps · ${comp.duration}s`;
    }

    const mbBtn = document.getElementById('btn-comp-mb-master');
    if (mbBtn) {
      mbBtn.classList.toggle('is-active', !!comp.motionBlur?.enabled);
    }
  }

  _updateUndoRedoButtons() {
    const uBtn = document.getElementById('btn-undo');
    const rBtn = document.getElementById('btn-redo');
    if (uBtn) {
      uBtn.disabled = this.history.undoStack.length === 0;
      const last = this.history.undoStack[this.history.undoStack.length - 1];
      uBtn.title = last ? `撤销: ${last.label} (Ctrl+Z)` : '无可撤销操作 (Ctrl+Z)';
    }
    if (rBtn) {
      rBtn.disabled = this.history.redoStack.length === 0;
      const last = this.history.redoStack[this.history.redoStack.length - 1];
      rBtn.title = last ? `重做: ${last.label} (Ctrl+Y)` : '无可重做操作 (Ctrl+Y)';
    }
  }

  updateViewportFitting() {
    const comp = this.getActiveComp();
    const stage = document.getElementById('viewport-stage');
    const wrap = document.getElementById('comp-frame-wrap');
    if (!comp || !stage || !wrap) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    const availW = rect.width - 28;
    const availH = rect.height - 28;

    let scale;
    if (this.viewportZoom === 'fit') {
      scale = Math.min(availW / comp.width, availH / comp.height);
    } else {
      scale = Number(this.viewportZoom) || 1.0;
    }
    scale = clamp(scale, 0.1, 3.0);

    wrap.style.width = `${Math.round(comp.width * scale)}px`;
    wrap.style.height = `${Math.round(comp.height * scale)}px`;
  }

  // Swap the hero character in the 15s 「锻字」 project (or active comp) and regenerate all downstream 3D/Deform/Particles!
  swapHeroCharacter(newCharStr) {
    const ch = String(newCharStr || '').trim();
    if (!ch) return;
    const comp = this.getActiveComp();
    if (!comp) return;

    this.history.recordImmediate(this.project, () => {
      const srcTextLayer = comp.layers.find((l) => l.id === 'lyr_char_src' || l.type === 'text');
      if (srcTextLayer && srcTextLayer.textData) {
        srcTextLayer.textData.text = ch;
      }
      for (const n of comp.nodeGraph?.nodes || []) {
        if (n.type === 'text_glyph') {
          n.params.text = ch;
        }
      }
      for (const l of comp.layers) {
        if (l.type === 'extrude3d' && l.extrude?.sourceKind === 'inlineText') {
          l.extrude.inlineText = ch;
        }
      }
    }, `切换锻字源字符为「${ch}」`);

    clearAllParticleCaches();
    this.showToast(`已将源字更换为「${ch}」，笔画、三维金属字块、凹陷与火星已全部重新生成`);
    this.requestRender(true);
  }

  // Layer Creation & Management Actions
  addNewLayerOfType(type) {
    const comp = this.getActiveComp();
    if (!comp) return;

    let created = null;
    this.history.recordImmediate(this.project, () => {
      const opts = {};
      if (type === 'extrude3d') {
        opts.sourceKind = 'inlineText';
        opts.inlineText = '铸';
      } else if (type === 'precomp') {
        let sub = this.project.comps.find((c) => c.id !== comp.id);
        if (!sub) {
          sub = createComposition({ name: '子合成 1', width: comp.width, height: comp.height, duration: comp.duration });
          sub.transparentBg = true;
          sub.layers.push(createLayer('shape', sub, { name: '子合成图形' }));
          this.project.comps.push(sub);
        }
        opts.compId = sub.id;
      } else if (type === 'audio') {
        opts.preset = 'anvil_strike';
        opts.events = [{ time: Number(this.currentTime.toFixed(2)), velocity: 1.0, pitchMult: 1.0, duration: 0.85, label: '重音点' }];
      }
      created = createLayer(type, comp, opts);
      comp.layers.unshift(created);
    }, `新建 ${type} 图层`);

    if (created) {
      this.selectLayers([created.id]);
      this.requestRender(true);
    }
  }

  duplicateSelectedLayers() {
    const comp = this.getActiveComp();
    if (!comp || !this.selectedLayerIds.length) return;
    const newIds = [];
    this.history.recordImmediate(this.project, () => {
      for (const id of this.selectedLayerIds) {
        const idx = comp.layers.findIndex((l) => l.id === id);
        if (idx < 0) continue;
        const orig = comp.layers[idx];
        const copy = JSON.parse(JSON.stringify(orig));
        copy.id = nextId('lyr');
        copy.name = `${orig.name} 副本`;
        comp.layers.splice(idx, 0, copy);
        newIds.push(copy.id);
      }
    }, '复制图层');
    if (newIds.length) {
      this.selectLayers(newIds);
      this.requestRender(true);
    }
  }

  moveSelectedLayerOrder(delta) {
    const comp = this.getActiveComp();
    if (!comp || this.selectedLayerIds.length !== 1) return;
    const id = this.selectedLayerIds[0];
    const idx = comp.layers.findIndex((l) => l.id === id);
    const nxt = idx + delta;
    if (idx < 0 || nxt < 0 || nxt >= comp.layers.length) return;
    this.history.recordImmediate(this.project, () => {
      const tmp = comp.layers[idx];
      comp.layers[idx] = comp.layers[nxt];
      comp.layers[nxt] = tmp;
    }, '调整图层层级顺序');
    this.requestRender(true);
  }

  deleteSelectedLayers() {
    const comp = this.getActiveComp();
    if (!comp || !this.selectedLayerIds.length) return;
    const delSet = new Set(this.selectedLayerIds);
    this.history.recordImmediate(this.project, () => {
      comp.layers = comp.layers.filter((l) => !delSet.has(l.id));
      for (const rem of comp.layers) {
        if (rem.parentId && delSet.has(rem.parentId)) rem.parentId = null;
      }
    }, '删除图层');
    this.selectedLayerIds = [];
    this.requestRender(true);
  }

  precomposeSelection() {
    const comp = this.getActiveComp();
    if (!comp || !this.selectedLayerIds.length) {
      this.showToast('请先选择至少 1 个图层再执行原位预合成', 'warn');
      return;
    }
    let res = null;
    this.history.recordImmediate(this.project, () => {
      res = precomposeSelectedLayers(
        this.project,
        comp,
        this.selectedLayerIds,
        `预合成 ${this.project.comps.length}`
      );
    }, '原位预合成所选图层');
    if (res?.precompLayer) {
      this.selectLayers([res.precompLayer.id]);
      this.showToast(`已完成原位预合成「${res.subComp.name}」，父级动画与半透明画面一致保留`);
      this.requestRender(true);
    }
  }

  performUndo() {
    const prev = this.history.undo(this.project);
    if (!prev) return;
    this.project = prev;
    this.timeline.activeCurveTarget = null;
    const comp = this.getActiveComp();
    const valid = new Set((comp?.layers || []).map((l) => l.id));
    this.selectedLayerIds = this.selectedLayerIds.filter((id) => valid.has(id));
    this.showToast('已撤销上一步操作');
    this.requestRender(true);
  }

  performRedo() {
    const next = this.history.redo(this.project);
    if (!next) return;
    this.project = next;
    this.timeline.activeCurveTarget = null;
    this.showToast('已重做操作');
    this.requestRender(true);
  }

  // Render Left Project & Assets Panel
  _renderLeftProjectPanel() {
    const compListEl = document.getElementById('project-comp-list');
    const activeComp = this.getActiveComp();
    if (compListEl && this.project) {
      compListEl.innerHTML = this.project.comps.map((c) => {
        const isAct = c.id === activeComp?.id;
        return `
          <div class="comp-list-item ${isAct ? 'is-active' : ''}" data-compid="${c.id}">
            <span class="comp-icon">▣</span>
            <div class="comp-meta">
              <div class="comp-name">${this._esc(c.name)}</div>
              <div class="comp-sub">${c.width}×${c.height} · ${c.fps}fps · ${c.duration}s · ${c.layers.length}层</div>
            </div>
          </div>
        `;
      }).join('');

      compListEl.querySelectorAll('[data-compid]').forEach((el) => {
        el.addEventListener('click', () => {
          if (el.dataset.compid !== activeComp?.id) {
            this.setActiveComp(el.dataset.compid);
          }
        });
      });
    }

    // Update Hero Character quick swapper strip in Left Panel
    const swapperEl = document.getElementById('left-hero-swapper');
    if (swapperEl && activeComp) {
      const srcLyr = activeComp.layers.find((l) => l.id === 'lyr_char_src' || l.type === 'text');
      const curChar = srcLyr?.textData?.text || '锻';
      const quickChars = ['锻', '铸', '钢', '铁', '剑', '鼎', '火', '金', '魂', '龙'];
      swapperEl.innerHTML = `
        <div class="char-chip-grid">
          ${quickChars.map((ch) => `<button type="button" class="char-chip ${curChar === ch ? 'is-active' : ''}" data-lchar="${ch}">${ch}</button>`).join('')}
        </div>
        <div class="insp-inline-row" style="margin-top:6px">
          <input type="text" id="left-char-inp" value="${this._esc(curChar)}" maxlength="4" placeholder="任意汉字" aria-label="更换示例汉字">
          <button type="button" class="btn-accent-sm" id="left-char-btn">换字重算</button>
        </div>
        <div class="font-coverage-mini">内置 ${Object.keys(BUILTIN_STROKE_GLYPHS).length} 个精修逐笔字 + 系统 CJK 汉字全集轮廓矢量化 (${FONT_CATALOG.length} 套字体)</div>
      `;
      swapperEl.querySelectorAll('[data-lchar]').forEach((btn) => {
        btn.addEventListener('click', () => this.swapHeroCharacter(btn.dataset.lchar));
      });
      swapperEl.querySelector('#left-char-btn')?.addEventListener('click', () => {
        const v = swapperEl.querySelector('#left-char-inp')?.value?.trim();
        if (v) this.swapHeroCharacter(v);
      });
    }
  }

  _initUIControls() {
    // Project File actions
    document.getElementById('btn-new-empty')?.addEventListener('click', () => {
      this.pause();
      this.history = new HistoryManager(60);
      clearAllParticleCaches();
      this.project = createEmptyProject();
      this.currentTime = 0;
      this.selectedLayerIds = [];
      this.timeline.activeCurveTarget = null;
      this.updateViewportFitting();
      this.requestRender(true);
      this.showToast('已创建全新空工程，可自由创建图形、文字、节点与三维场景');
    });

    document.getElementById('btn-load-demo')?.addEventListener('click', () => {
      this.pause();
      this.history = new HistoryManager(60);
      clearAllParticleCaches();
      this.project = createForgedCharacterDemoProject();
      this.currentTime = 0;
      this.selectedLayerIds = ['lyr_forged_char'];
      this.timeline.activeCurveTarget = null;
      this.nodeEditor._hasInitialFit = false;
      this.updateViewportFitting();
      this.requestRender(true);
      this.showToast('已载入 15 秒默认示例工程「锻字」');
    });

    document.getElementById('btn-save-proj')?.addEventListener('click', () => {
      const json = serializeProject(this.project);
      try {
        localStorage.setItem('ae_forge_saved_project', json);
      } catch (_) { /* ignore quota */ }
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(this.project.name || 'forge-project').replace(/\s+/g, '_')}.aeforge.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      this.showToast('工程文件已保存并导出 JSON');
    });

    const fileInp = document.getElementById('file-open-input');
    document.getElementById('btn-open-proj')?.addEventListener('click', () => {
      fileInp?.click();
    });
    fileInp?.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const loaded = deserializeProject(txt);
        this.pause();
        this.project = loaded;
        this.history = new HistoryManager(60);
        this.currentTime = 0;
        const comp = this.getActiveComp();
        this.selectedLayerIds = comp?.layers[0] ? [comp.layers[0].id] : [];
        this.nodeEditor._hasInitialFit = false;
        this.updateViewportFitting();
        this.requestRender(true);
        this.showToast(`已成功打开工程: ${loaded.name || f.name}`);
      } catch (err) {
        this.showToast(`打开工程失败: ${err.message}`, 'warn');
      }
      fileInp.value = '';
    });

    // Undo / Redo
    document.getElementById('btn-undo')?.addEventListener('click', () => this.performUndo());
    document.getElementById('btn-redo')?.addEventListener('click', () => this.performRedo());

    // Tool buttons
    document.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => this.setActiveTool(btn.dataset.tool));
    });

    // Comp Settings & Precompose
    document.getElementById('btn-comp-settings')?.addEventListener('click', () => this.openCompSettingsDialog(false));
    document.getElementById('btn-add-comp')?.addEventListener('click', () => this.openCompSettingsDialog(true));
    document.getElementById('btn-precompose')?.addEventListener('click', () => this.precomposeSelection());

    // Transport Controls
    document.getElementById('btn-play-pause')?.addEventListener('click', () => this.togglePlay());
    document.getElementById('btn-go-start')?.addEventListener('click', () => {
      this.pause();
      this.setCurrentTime(this.getActiveComp()?.workAreaStart ?? 0);
    });
    document.getElementById('btn-prev-frame')?.addEventListener('click', () => {
      this.pause();
      const fps = this.getActiveComp()?.fps || 30;
      this.setCurrentTime(this.currentTime - 1 / fps);
    });
    document.getElementById('btn-next-frame')?.addEventListener('click', () => {
      this.pause();
      const fps = this.getActiveComp()?.fps || 30;
      this.setCurrentTime(this.currentTime + 1 / fps);
    });
    document.getElementById('btn-prev-kf')?.addEventListener('click', () => {
      this.pause();
      this.timeline.jumpKeyframe(-1);
    });
    document.getElementById('btn-next-kf')?.addEventListener('click', () => {
      this.pause();
      this.timeline.jumpKeyframe(1);
    });
    document.getElementById('chk-loop-work')?.addEventListener('change', (e) => {
      this.loopWorkArea = e.target.checked;
    });

    // Audio Mute
    const muteBtn = document.getElementById('btn-audio-mute');
    muteBtn?.addEventListener('click', () => {
      this.soundEngine.unlock();
      this.soundEngine.setMuted(!this.soundEngine.muted);
      muteBtn.textContent = this.soundEngine.muted ? '🔇 静音' : '🔊 声音';
      muteBtn.classList.toggle('is-muted', this.soundEngine.muted);
    });

    // Left Panel Layer Creation & Stack Actions
    document.querySelectorAll('[data-add-layer]').forEach((btn) => {
      btn.addEventListener('click', () => this.addNewLayerOfType(btn.dataset.addLayer));
    });
    document.getElementById('btn-dup-layer')?.addEventListener('click', () => this.duplicateSelectedLayers());
    document.getElementById('btn-layer-up')?.addEventListener('click', () => this.moveSelectedLayerOrder(-1));
    document.getElementById('btn-layer-down')?.addEventListener('click', () => this.moveSelectedLayerOrder(1));
    document.getElementById('btn-del-layer')?.addEventListener('click', () => this.deleteSelectedLayers());

    // Viewport Overlays & Zoom
    document.getElementById('viewport-zoom-sel')?.addEventListener('change', (e) => {
      this.viewportZoom = e.target.value === 'fit' ? 'fit' : parseFloat(e.target.value);
      this.updateViewportFitting();
    });

    document.querySelectorAll('[data-ov]').forEach((btn) => {
      const key = btn.dataset.ov;
      btn.classList.toggle('is-active', !!this.overlay.overlays[key]);
      btn.addEventListener('click', () => {
        this.overlay.overlays[key] = !this.overlay.overlays[key];
        btn.classList.toggle('is-active', !!this.overlay.overlays[key]);
        this._renderCanvasAndOverlay();
      });
    });

    document.getElementById('btn-comp-mb-master')?.addEventListener('click', () => {
      const comp = this.getActiveComp();
      if (!comp) return;
      this.history.recordImmediate(this.project, () => {
        comp.motionBlur.enabled = !comp.motionBlur.enabled;
      }, '切换合成运动模糊总开关');
      this.requestRender(true);
    });

    // Bottom View Tabs
    document.querySelectorAll('[data-btab]').forEach((btn) => {
      btn.addEventListener('click', () => this.switchBottomTab(btn.dataset.btab));
    });

    // Timeline Toolbar
    document.getElementById('btn-tl-easy-ease')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('easyEase'));
    document.getElementById('btn-tl-linear')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('linear'));
    document.getElementById('btn-tl-hold')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('hold'));
    document.getElementById('btn-tl-copy-kf')?.addEventListener('click', () => {
      this.timeline.copySelectedKeyframes();
      this.showToast('已复制选中关键帧');
    });
    document.getElementById('btn-tl-paste-kf')?.addEventListener('click', () => this.timeline.pasteKeyframesAtPlayhead());
    document.getElementById('btn-tl-del-kf')?.addEventListener('click', () => this.timeline.deleteSelectedKeyframes());
    document.getElementById('chk-tl-snap')?.addEventListener('change', (e) => { this.timeline.snapping = e.target.checked; });
    document.getElementById('btn-tl-zoom-in')?.addEventListener('click', () => {
      this.timeline.zoom = clamp(this.timeline.zoom * 1.3, 0.5, 10);
      this.timeline.renderTracksCanvas();
    });
    document.getElementById('btn-tl-zoom-out')?.addEventListener('click', () => {
      this.timeline.zoom = clamp(this.timeline.zoom / 1.3, 0.5, 10);
      this.timeline.renderTracksCanvas();
    });
    document.getElementById('btn-tl-zoom-fit')?.addEventListener('click', () => {
      this.timeline.zoom = 1.0;
      this.timeline.scrollTime = 0;
      this.timeline.renderTracksCanvas();
    });

    // Curve Editor Toolbar
    document.querySelectorAll('[data-cmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.timeline.curveMode = btn.dataset.cmode;
        document.querySelectorAll('[data-cmode]').forEach((b) => b.classList.toggle('is-active', b.dataset.cmode === this.timeline.curveMode));
        this.timeline.renderCurveCanvas();
      });
    });
    document.getElementById('btn-cv-ease')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('easyEase'));
    document.getElementById('btn-cv-easein')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('easeIn'));
    document.getElementById('btn-cv-easeout')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('easeOut'));
    document.getElementById('btn-cv-linear')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('linear'));
    document.getElementById('btn-cv-hold')?.addEventListener('click', () => this.timeline.applyInterpToSelectedKeyframes('hold'));

    // Node Graph Toolbar
    const addNodeSel = document.getElementById('sel-add-node');
    if (addNodeSel) {
      for (const [type, def] of Object.entries(NODE_DEFS)) {
        if (type === 'group') continue;
        const opt = document.createElement('option');
        opt.value = type;
        opt.textContent = `[${def.category}] ${def.title}`;
        addNodeSel.appendChild(opt);
      }
      addNodeSel.addEventListener('change', () => {
        if (!addNodeSel.value) return;
        this.nodeEditor.addNodeOfType(addNodeSel.value);
        addNodeSel.value = '';
      });
    }
    document.getElementById('btn-node-dup')?.addEventListener('click', () => this.nodeEditor.duplicateSelected());
    document.getElementById('btn-node-group')?.addEventListener('click', () => this.nodeEditor.groupSelected());
    document.getElementById('btn-node-ungroup')?.addEventListener('click', () => this.nodeEditor.ungroupSelected());
    document.getElementById('btn-node-del')?.addEventListener('click', () => this.nodeEditor.deleteSelected());
    document.getElementById('btn-node-fit')?.addEventListener('click', () => this.nodeEditor.fitToGraph());

    // Dialog forms
    this._bindDialogs();
  }

  _bindDialogs() {
    const compDlg = document.getElementById('dlg-comp-settings');
    const compForm = document.getElementById('form-comp-settings');
    document.getElementById('btn-cancel-comp-dlg')?.addEventListener('click', () => compDlg?.close());

    compForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const isCreateNew = compDlg.dataset.mode === 'create';
      const name = document.getElementById('cfg-comp-name').value.trim() || '新建合成';
      const width = clamp(parseInt(document.getElementById('cfg-comp-w').value, 10) || 1280, 128, 3840);
      const height = clamp(parseInt(document.getElementById('cfg-comp-h').value, 10) || 720, 128, 2160);
      const fps = clamp(parseInt(document.getElementById('cfg-comp-fps').value, 10) || 30, 1, 120);
      const duration = clamp(parseFloat(document.getElementById('cfg-comp-dur').value) || 15, 0.5, 300);
      const waStart = clamp(parseFloat(document.getElementById('cfg-comp-was').value) || 0, 0, duration - 0.1);
      const waEnd = clamp(parseFloat(document.getElementById('cfg-comp-wae').value) || duration, waStart + 0.1, duration);
      const mbOn = document.getElementById('cfg-comp-mb').checked;
      const shutterAngle = clamp(parseFloat(document.getElementById('cfg-comp-shutter').value) || 180, 0, 720);
      const shutterPhase = clamp(parseFloat(document.getElementById('cfg-comp-phase').value) || -90, -360, 360);

      if (isCreateNew) {
        let created = null;
        this.history.recordImmediate(this.project, () => {
          created = createComposition({
            name, width, height, fps, duration,
            workAreaStart: waStart, workAreaEnd: waEnd,
            motionBlurEnabled: mbOn, shutterAngle, shutterPhase
          });
          this.project.comps.push(created);
        }, '新建合成');
        compDlg.close();
        if (created) this.setActiveComp(created.id);
      } else {
        const comp = this.getActiveComp();
        if (comp) {
          this.history.recordImmediate(this.project, () => {
            comp.name = name;
            comp.width = width;
            comp.height = height;
            comp.fps = fps;
            comp.duration = duration;
            comp.workAreaStart = waStart;
            comp.workAreaEnd = waEnd;
            comp.motionBlur.enabled = mbOn;
            comp.motionBlur.shutterAngle = shutterAngle;
            comp.motionBlur.shutterPhase = shutterPhase;
          }, '修改合成设置');
          this.currentTime = clamp(this.currentTime, 0, duration);
          compDlg.close();
          this.updateViewportFitting();
          this.requestRender(true);
        }
      }
    });

    const renDlg = document.getElementById('dlg-rename-layer');
    const renForm = document.getElementById('form-rename-layer');
    document.getElementById('btn-cancel-rename-dlg')?.addEventListener('click', () => renDlg?.close());
    renForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const targetId = renDlg.dataset.layerId;
      const comp = this.getActiveComp();
      const lyr = comp?.layers.find((l) => l.id === targetId);
      const nv = document.getElementById('inp-rename-layer').value.trim();
      if (lyr && nv) {
        this.history.recordImmediate(this.project, () => { lyr.name = nv; }, '重命名图层');
        this.requestRender(true);
      }
      renDlg.close();
    });
  }

  openCompSettingsDialog(createNew = false) {
    const dlg = document.getElementById('dlg-comp-settings');
    const comp = this.getActiveComp();
    if (!dlg) return;
    dlg.dataset.mode = createNew ? 'create' : 'edit';
    document.getElementById('dlg-comp-title').textContent = createNew ? '新建合成' : '合成与快门运动模糊设置';

    document.getElementById('cfg-comp-name').value = createNew ? `合成 ${this.project.comps.length + 1}` : (comp?.name || '主合成');
    document.getElementById('cfg-comp-w').value = comp?.width || 1280;
    document.getElementById('cfg-comp-h').value = comp?.height || 720;
    document.getElementById('cfg-comp-fps').value = comp?.fps || 30;
    document.getElementById('cfg-comp-dur').value = comp?.duration || 15;
    document.getElementById('cfg-comp-was').value = comp?.workAreaStart ?? 0;
    document.getElementById('cfg-comp-wae').value = comp?.workAreaEnd ?? (comp?.duration || 15);
    document.getElementById('cfg-comp-mb').checked = comp ? !!comp.motionBlur?.enabled : true;
    document.getElementById('cfg-comp-shutter').value = comp?.motionBlur?.shutterAngle ?? 180;
    document.getElementById('cfg-comp-phase').value = comp?.motionBlur?.shutterPhase ?? -90;
    dlg.showModal();
  }

  openRenameLayerDialog(layer) {
    const dlg = document.getElementById('dlg-rename-layer');
    if (!dlg || !layer) return;
    dlg.dataset.layerId = layer.id;
    const inp = document.getElementById('inp-rename-layer');
    inp.value = layer.name;
    dlg.showModal();
    inp.select();
  }

  _initKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      this.soundEngine.unlock();

      // 2.16: 输入文字或表达式时，编辑器快捷键不抢占输入！
      const tag = document.activeElement?.tagName;
      const isEditingInput =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        document.activeElement?.isContentEditable ||
        document.querySelector('dialog[open]');

      if (isEditingInput) return;

      const ctrl = e.ctrlKey || e.metaKey;

      // Space: Play / Pause
      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
        return;
      }

      // F9: Easy Ease
      if (e.key === 'F9') {
        e.preventDefault();
        this.timeline.applyInterpToSelectedKeyframes('easyEase');
        this.showToast('已对关键帧应用 F9 缓入缓出 (Easy Ease)');
        return;
      }

      // Ctrl+Shift+C: In-Place Pre-compose
      if (ctrl && e.shiftKey && (e.key === 'C' || e.key === 'c')) {
        e.preventDefault();
        this.precomposeSelection();
        return;
      }

      // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y: Undo & Redo
      if (ctrl && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        this.performUndo();
        return;
      }
      if ((ctrl && e.shiftKey && (e.key === 'z' || e.key === 'Z')) || (ctrl && (e.key === 'y' || e.key === 'Y'))) {
        e.preventDefault();
        this.performRedo();
        return;
      }

      // Ctrl+K: Composition Settings
      if (ctrl && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        this.openCompSettingsDialog(false);
        return;
      }

      // Ctrl+D: Duplicate nodes (in Node tab) or selected layers
      if (ctrl && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        if (this.bottomTab === 'nodes' && this.nodeEditor.selectedNodeIds.size > 0) {
          this.nodeEditor.duplicateSelected();
        } else {
          this.duplicateSelectedLayers();
        }
        return;
      }

      // Ctrl+G: Group selected nodes
      if (ctrl && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        if (this.bottomTab === 'nodes') {
          this.nodeEditor.groupSelected();
        }
        return;
      }

      // Ctrl+C / Ctrl+V: Copy / Paste Keyframes
      if (ctrl && (e.key === 'c' || e.key === 'C')) {
        this.timeline.copySelectedKeyframes();
        return;
      }
      if (ctrl && (e.key === 'v' || e.key === 'V')) {
        this.timeline.pasteKeyframesAtPlayhead();
        return;
      }

      // Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (this.bottomTab === 'nodes' && this.nodeEditor.deleteSelected()) return;
        if (this.timeline.deleteSelectedKeyframes()) return;
        this.deleteSelectedLayers();
        return;
      }

      // Single-key AE Viewport Tools & Navigation
      if (!ctrl && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'v') { this.setActiveTool('select'); return; }
        if (k === 'y') { this.setActiveTool('anchor'); return; }
        if (k === 'g') { this.setActiveTool('pen'); return; }
        if (k === 'q') { this.setActiveTool('rect'); return; }
        if (k === 'o') { this.setActiveTool('ellipse'); return; }
        if (k === 't') { this.setActiveTool('text'); return; }
        if (k === 'p') { this.setActiveTool('pin'); return; }
        if (k === 'c') { this.setActiveTool('orbit'); return; }
        if (k === 'j') { this.pause(); this.timeline.jumpKeyframe(-1); return; }
        if (k === 'k') { this.pause(); this.timeline.jumpKeyframe(1); return; }
        if (e.key === 'Home') { e.preventDefault(); this.pause(); this.setCurrentTime(0); return; }
        if (e.key === 'End') {
          e.preventDefault();
          this.pause();
          this.setCurrentTime(this.getActiveComp()?.duration || 15);
          return;
        }
        if (e.key === 'PageUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          this.pause();
          this.setCurrentTime(this.currentTime - 1 / (this.getActiveComp()?.fps || 30));
          return;
        }
        if (e.key === 'PageDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          this.pause();
          this.setCurrentTime(this.currentTime + 1 / (this.getActiveComp()?.fps || 30));
        }
      }
    });
  }

  _initResizeObserver() {
    const ro = new ResizeObserver(() => {
      this.updateViewportFitting();
      if (this.bottomTab === 'timeline') this.timeline.renderTracksCanvas();
      else if (this.bottomTab === 'curve') this.timeline.renderCurveCanvas();
      else if (this.bottomTab === 'nodes') this.nodeEditor.render();
    });
    const stage = document.getElementById('viewport-stage');
    const bottom = document.getElementById('bottom-workspace');
    if (stage) ro.observe(stage);
    if (bottom) ro.observe(bottom);
  }

  showToast(msg, level = 'info') {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.dataset.level = level;
    el.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3200);
  }

  _esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

// ============================================================================
// Bootstrap Editor & Expose Deterministic Frame-by-Frame window.videoExport API
// ============================================================================
let appInstance = null;
let exportFps = 30;
let exportTotalFrames = 450;

function ensureAppInitialized() {
  if (!appInstance) {
    appInstance = new AEForgeApp();
    window.__aeForgeApp = appInstance;
  }
  return appInstance;
}

window.videoExport = {
  runs: ['demo'],

  async begin(runId = 'demo', options = {}) {
    if (runId !== 'demo') {
      throw new Error(`未知导出片段: ${runId}`);
    }
    const app = ensureAppInitialized();
    app.isExporting = true;
    app.pause();

    // Ensure the 15-second 「锻字」 showcase composition is active & reset cleanly to 0.00s
    let mainComp = app.project.comps.find((c) => c.id === 'comp_main_forge');
    if (!mainComp || mainComp.layers.length === 0) {
      clearAllParticleCaches();
      app.project = createForgedCharacterDemoProject();
      mainComp = app.project.comps.find((c) => c.id === 'comp_main_forge');
    }
    app.project.activeCompId = mainComp.id;
    app.selectedLayerIds = ['lyr_forged_char'];
    app.switchBottomTab('timeline');
    app.updateViewportFitting();

    exportFps = Math.max(1, Number(options.fps) || 30);
    const durationSec = mainComp.duration || 15;
    exportTotalFrames = Math.round(durationSec * exportFps);

    app.currentTime = 0;
    app.requestRender(true);
    app.renderDeterministicExportFrame(0);

    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    return { frames: exportTotalFrames };
  },

  async frame(i) {
    const app = ensureAppInitialized();
    app.isExporting = true;
    const idx = Math.max(0, Number(i) || 0);
    const timeSec = idx / exportFps;
    app.renderDeterministicExportFrame(timeSec);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  },

  end() {
    const app = ensureAppInitialized();
    app.isExporting = false;
    app.requestRender(false);
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => ensureAppInitialized());
} else {
  ensureAppInitialized();
}
