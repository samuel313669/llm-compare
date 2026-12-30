/**
 * Main Editor Application Controller:
 * - Coordinates unified Project state, WebGL2Renderer, Viewport, Timeline, Inspector, NodeEditor, ProjectPanel, Audio
 * - Manages Playback Clock, Undo/Redo, Save/Open JSON, Shortcuts, Modals
 * - Implements deterministic window.videoExport API (runs: ['demo'], begin, frame, audio, end)
 */

import { clamp } from '../core/math.js';
import { loadAllFonts } from '../core/fontLoader.js';
import { clearMeshCache } from '../core/evalComp.js';
import { invalidateParticleCaches } from '../core/particles.js';
import { AudioEngine } from '../core/audio.js';
import { createEmptyProject, HistoryManager, precomposeLayersInPlace } from '../core/project.js';
import { createForgeDemoProject } from '../core/demoProject.js';
import { WebGL2Renderer } from '../render/webgl2Renderer.js';
import { ViewportController } from './viewport.js';
import { TimelineController } from './timeline.js';
import { InspectorController } from './inspector.js';
import { NodeEditorController } from './nodeEditor.js';
import { ProjectPanelController } from './projectPanel.js';

export class MotionEditorApp {
  constructor() {
    this.project = createForgeDemoProject('锻');
    this.history = new HistoryManager(60);
    this.audio = new AudioEngine();

    this.activeTool = 'select'; // select | hand | anchor | pen | rect | ellipse | pin | orbit
    this.centerTab = 'viewport'; // viewport | nodes | split
    this.isPlaying = false;
    this.exportState = null;

    this._rafId = null;
    this._lastFrameTs = 0;
    this._renderPending = false;
    this._toastTimer = null;

    this._mountDOM();
    this._initModules();
    this._bindGlobalEvents();
    this._exposeVideoExport();
    this._boot();
  }

  _mountDOM() {
    const root = document.getElementById('app');
    root.innerHTML = `
      <header class="top-bar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">❖</span>
          <span class="brand-name">烁影 · AE动效实验室</span>
          <span class="proj-badge" data-el="proj-name">锻字 · 示例工程</span>
        </div>

        <div class="tool-strip" role="toolbar" aria-label="画布工具">
          <button type="button" class="tool-btn active" data-tool="select" title="选择工具 (V)">选择 <kbd>V</kbd></button>
          <button type="button" class="tool-btn" data-tool="hand" title="抓手平移 (H)">抓手 <kbd>H</kbd></button>
          <button type="button" class="tool-btn" data-tool="anchor" title="锚点工具 (Y)">锚点 <kbd>Y</kbd></button>
          <button type="button" class="tool-btn" data-tool="pen" title="钢笔路径 (P)">钢笔 <kbd>P</kbd></button>
          <button type="button" class="tool-btn" data-tool="rect" title="矩形工具 (Q)">矩形 <kbd>Q</kbd></button>
          <button type="button" class="tool-btn" data-tool="ellipse" title="椭圆工具 (O)">椭圆 <kbd>O</kbd></button>
          <button type="button" class="tool-btn" data-tool="pin" title="变形图钉">图钉</button>
          <button type="button" class="tool-btn" data-tool="orbit" title="三维视角环绕 (C)">环绕 <kbd>C</kbd></button>
        </div>

        <div class="view-switch" role="tablist" aria-label="主工作区视图">
          <button type="button" role="tab" class="seg-btn active" data-ctab="viewport" aria-selected="true">合成画布</button>
          <button type="button" role="tab" class="seg-btn" data-ctab="nodes" aria-selected="false">程序节点</button>
          <button type="button" role="tab" class="seg-btn" data-ctab="split" aria-selected="false">双栏联调</button>
        </div>

        <div class="top-actions">
          <button type="button" class="btn-sm" data-act="undo" title="撤销 (Ctrl+Z)">撤销</button>
          <button type="button" class="btn-sm" data-act="redo" title="重做 (Ctrl+Shift+Z)">重做</button>
          <button type="button" class="btn-sm" data-act="comp-settings" title="合成尺寸与运动模糊设置">合成设置</button>
          <button type="button" class="btn-sm" data-act="new-empty" title="新建空白工程">空工程</button>
          <button type="button" class="btn-sm accent" data-act="load-demo" title="重新载入15秒锻字示例">重置锻字示例</button>
          <button type="button" class="btn-sm" data-act="save-json" title="保存工程 JSON">保存</button>
          <button type="button" class="btn-sm" data-act="open-json" title="打开工程 JSON">打开</button>
          <button type="button" class="btn-icon" data-act="mute" title="静音/取消静音" aria-label="音频开关">🔊</button>
          <button type="button" class="btn-icon" data-act="help" title="快捷键帮助" aria-label="快捷键帮助">?</button>
          <input type="file" accept=".json" data-el="file-open" class="visually-hidden">
        </div>
      </header>

      <main class="workspace-grid">
        <aside class="panel panel-left" data-el="project-panel" aria-label="工程与图层资源"></aside>

        <section class="center-area" aria-label="合成画布与程序节点区">
          <div class="vp-pane" data-el="vp-pane">
            <div class="vp-subbar">
              <div class="vp-subbar-left">
                <span class="vp-comp-title" data-el="vp-comp-title">锻字 · 主合成</span>
                <select class="vp-sel" data-el="vp-cam-mode" aria-label="摄像机观察模式">
                  <option value="camera">主摄像机视图</option>
                  <option value="orbit">透视观察视角</option>
                </select>
                <button type="button" class="btn-xs active" data-vact="helpers">辅助线</button>
                <button type="button" class="btn-xs" data-vact="grid">网格</button>
                <button type="button" class="btn-xs active" data-vact="mb">运动模糊</button>
              </div>
              <div class="vp-subbar-right">
                <span class="vp-phase-pill" data-el="vp-phase-pill">阶段：写成</span>
                <select class="vp-sel" data-el="vp-zoom" aria-label="画布缩放比例">
                  <option value="fit">自适应</option>
                  <option value="0.5">50%</option>
                  <option value="1">100%</option>
                  <option value="1.5">150%</option>
                </select>
              </div>
            </div>
            <div class="vp-stage" data-el="vp-stage">
              <canvas class="vp-gl-canvas" data-el="gl-canvas"></canvas>
              <canvas class="vp-overlay-canvas" data-el="overlay-canvas"></canvas>
              <div class="vp-empty-banner" data-el="vp-empty-banner" hidden>
                空白合成 · 从左侧「创建图层」或使用上方矩形/椭圆/钢笔工具开始创作
              </div>
            </div>
          </div>

          <div class="ne-pane" data-el="ne-pane" hidden></div>
        </section>

        <aside class="panel panel-right" data-el="inspector-panel" aria-label="属性检查器"></aside>
      </main>

      <section class="panel panel-bottom" data-el="timeline-panel" aria-label="时间轴与曲线编辑器"></section>

      <div class="toast" data-el="toast" role="status" aria-live="polite" hidden></div>

      <dialog id="dlg-comp" class="modal-dlg" aria-labelledby="dlg-comp-title">
        <h1 id="dlg-comp-title" class="dlg-title">合成设置</h1>
        <form method="dialog" class="dlg-form" data-el="comp-form">
          <label class="dlg-field"><span>合成名称</span><input type="text" name="name" required></label>
          <div class="dlg-row2">
            <label class="dlg-field"><span>宽度 (px)</span><input type="number" name="width" min="320" max="3840" required></label>
            <label class="dlg-field"><span>高度 (px)</span><input type="number" name="height" min="240" max="2160" required></label>
          </div>
          <div class="dlg-row2">
            <label class="dlg-field"><span>帧率 (fps)</span><input type="number" name="fps" min="1" max="120" required></label>
            <label class="dlg-field"><span>时长 (秒)</span><input type="number" name="duration" min="1" max="120" step="0.5" required></label>
          </div>
          <div class="dlg-row2">
            <label class="dlg-field"><span>快门角度 (°)</span><input type="number" name="shutterAngle" min="0" max="360" required></label>
            <label class="dlg-field"><span>快门相位 (°)</span><input type="number" name="shutterPhase" min="-180" max="180" required></label>
          </div>
          <label class="chk"><input type="checkbox" name="mbEnabled"> 启用合成总运动模糊开关</label>
          <div class="dlg-btns">
            <button type="submit" value="cancel" class="btn-sm">取消</button>
            <button type="submit" value="save" class="btn-primary" autofocus>应用设置</button>
          </div>
        </form>
      </dialog>

      <dialog id="dlg-help" class="modal-dlg" aria-labelledby="dlg-help-title" closedby="any">
        <h1 id="dlg-help-title" class="dlg-title">快捷键与操作指南</h1>
        <div class="help-grid">
          <div><kbd>Space</kbd> 播放 / 暂停</div>
          <div><kbd>F9</kbd> 选中关键帧缓入缓出</div>
          <div><kbd>Ctrl+Shift+C</kbd> 原位预合成</div>
          <div><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Shift+Z</kbd> 撤销 / 重做</div>
          <div><kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd> 复制 / 粘贴关键帧</div>
          <div><kbd>Ctrl+D</kbd> 复制选中图层</div>
          <div><kbd>J</kbd> / <kbd>K</kbd> 跳至上一 / 下一关键帧</div>
          <div><kbd>PgUp</kbd> / <kbd>PgDn</kbd> 逐帧后退 / 前进</div>
          <div><kbd>[</kbd> / <kbd>]</kbd> 裁剪入点 / 出点到当前时刻</div>
          <div><kbd>V</kbd> / <kbd>H</kbd> / <kbd>Y</kbd> / <kbd>P</kbd> / <kbd>Q</kbd> / <kbd>O</kbd> 切换工具</div>
          <div><kbd>Alt+拖动</kbd> 关键帧按比例时间拉伸 / 断开空间切线</div>
          <div><kbd>Del</kbd> 删除所选关键帧或图层</div>
        </div>
        <form method="dialog" class="dlg-btns">
          <button value="close" class="btn-primary" autofocus>知道了</button>
        </form>
      </dialog>
    `;

    this.projNameEl = root.querySelector('[data-el="proj-name"]');
    this.vpPaneEl = root.querySelector('[data-el="vp-pane"]');
    this.nePaneEl = root.querySelector('[data-el="ne-pane"]');
    this.vpStageEl = root.querySelector('[data-el="vp-stage"]');
    this.glCanvas = root.querySelector('[data-el="gl-canvas"]');
    this.overlayCanvas = root.querySelector('[data-el="overlay-canvas"]');
    this.vpCompTitleEl = root.querySelector('[data-el="vp-comp-title"]');
    this.vpPhasePillEl = root.querySelector('[data-el="vp-phase-pill"]');
    this.vpEmptyBannerEl = root.querySelector('[data-el="vp-empty-banner"]');
    this.vpCamModeSel = root.querySelector('[data-el="vp-cam-mode"]');
    this.vpZoomSel = root.querySelector('[data-el="vp-zoom"]');
    this.fileOpenInput = root.querySelector('[data-el="file-open"]');
    this.toastEl = root.querySelector('[data-el="toast"]');
    this.compDialog = document.getElementById('dlg-comp');
    this.helpDialog = document.getElementById('dlg-help');
  }

  _initModules() {
    this.renderer = new WebGL2Renderer(this.glCanvas);
    this.viewport = new ViewportController(this, this.vpStageEl, this.glCanvas, this.overlayCanvas);
    this.timeline = new TimelineController(this, document.querySelector('[data-el="timeline-panel"]'));
    this.inspector = new InspectorController(this, document.querySelector('[data-el="inspector-panel"]'));
    this.nodeEditor = new NodeEditorController(this, this.nePaneEl);
    this.projectPanel = new ProjectPanelController(this, document.querySelector('[data-el="project-panel"]'));
  }

  async _boot() {
    try {
      await loadAllFonts();
    } catch (err) {
      this.showToast(`字库加载失败: ${err.message}`);
    }
    this.updateUI();
    this.renderNow();
  }

  getActiveComp() {
    return this.project.comps.find((c) => c.id === this.project.activeCompId) || this.project.comps[0];
  }

  switchComp(compId) {
    const target = this.project.comps.find((c) => c.id === compId);
    if (!target) return;
    this.project.activeCompId = compId;
    this.project.selectedLayerIds = target.layers[0] ? [target.layers[0].id] : [];
    this.nodeEditor.groupStack = [];
    this.updateUI();
    this.requestRender();
  }

  setTool(tool) {
    this.activeTool = tool;
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
    if (tool === 'orbit') {
      this.viewport.viewMode = 'orbit';
      this.vpCamModeSel.value = 'orbit';
    }
    this.requestRender();
  }

  setCenterTab(tab) {
    this.centerTab = tab;
    document.querySelectorAll('[data-ctab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ctab === tab);
      b.setAttribute('aria-selected', String(b.dataset.ctab === tab));
    });
    this.vpPaneEl.hidden = tab === 'nodes';
    this.nePaneEl.hidden = tab === 'viewport';
    if (tab !== 'viewport') this.nodeEditor.render();
    if (tab !== 'nodes') this.requestRender();
  }

  showToast(msg) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { this.toastEl.hidden = true; }, 3200);
  }

  togglePlay() {
    if (this.exportState) return;
    this.audio.unlock();
    this.isPlaying = !this.isPlaying;
    if (this.isPlaying) {
      const comp = this.getActiveComp();
      if (comp && comp.currentTime >= (comp.workAreaEnd ?? comp.duration) - 1e-4) {
        comp.currentTime = comp.workAreaStart ?? 0;
      }
      this._lastFrameTs = performance.now();
      this._schedulePlayTick();
    } else {
      cancelAnimationFrame(this._rafId);
      this.audio.syncPlayback(this.getActiveComp(), this.getActiveComp()?.currentTime || 0, false);
    }
    this.timeline.syncTimeDisplay();
  }

  _schedulePlayTick() {
    if (!this.isPlaying || this.exportState) return;
    this._rafId = requestAnimationFrame((now) => {
      if (!this.isPlaying || this.exportState) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastFrameTs) / 1000));
      this._lastFrameTs = now;
      const comp = this.getActiveComp();
      if (comp) {
        let nextT = comp.currentTime + dt;
        const waStart = comp.workAreaStart ?? 0;
        const waEnd = comp.workAreaEnd ?? comp.duration;
        if (nextT >= waEnd) {
          if (this.timeline.loop) {
            nextT = waStart + (nextT - waEnd);
          } else {
            nextT = waEnd;
            this.isPlaying = false;
          }
        }
        comp.currentTime = nextT;
        this.audio.syncPlayback(comp, nextT, this.isPlaying);
        this.renderNow({ interactive: false });
        this.timeline.syncTimeDisplay();
        this.timeline.drawCanvas();
        if (this.centerTab !== 'viewport') this.nodeEditor.render();
      }
      if (this.isPlaying) this._schedulePlayTick();
      else this.updateUI();
    });
  }

  seekTo(t) {
    const comp = this.getActiveComp();
    if (!comp) return;
    comp.currentTime = clamp(t, 0, comp.duration);
    if (this.isPlaying) {
      this.audio.syncPlayback(comp, comp.currentTime, true);
    }
    this.renderNow({ interactive: true });
    this.timeline.syncTimeDisplay();
    this.timeline.drawCanvas();
    this.inspector.render();
    if (this.centerTab !== 'viewport') this.nodeEditor.render();
  }

  stepFrame(deltaFrames) {
    const comp = this.getActiveComp();
    if (!comp) return;
    const step = 1 / (comp.fps || 60);
    this.seekTo(comp.currentTime + deltaFrames * step);
  }

  requestRender() {
    if (this._renderPending) return;
    this._renderPending = true;
    requestAnimationFrame(() => {
      this._renderPending = false;
      this.renderNow({ interactive: !this.isPlaying });
    });
  }

  renderNow(opts = {}) {
    const comp = this.getActiveComp();
    if (!comp) return;
    const layout = this.viewport.syncCanvasLayout();
    this.renderer.resize(layout.targetW, layout.targetH);

    const orbitOverride = this.viewport.getOrbitCameraOverride();
    const evalState = this.renderer.render(this.project, comp, comp.currentTime, {
      ...opts,
      orbitCameraOverride: orbitOverride,
    });
    this.viewport.lastEval = evalState;
    this.viewport.drawOverlay();
    this._updatePhasePill(comp);
  }

  _updatePhasePill(comp) {
    if (!this.vpPhasePillEl || !this.vpEmptyBannerEl) return;
    this.vpEmptyBannerEl.hidden = comp.layers.length > 0;
    if (comp.id === 'comp_forge_main') {
      const t = comp.currentTime;
      let phase = '阶段 1 · 写成';
      if (t >= 11.2) phase = '阶段 4 · 冷却定型';
      else if (t >= 6.2) phase = '阶段 3 · 锻打高潮';
      else if (t >= 2.8) phase = '阶段 2 · 熔融成块';
      this.vpPhasePillEl.textContent = phase;
      this.vpPhasePillEl.hidden = false;
    } else {
      this.vpPhasePillEl.hidden = true;
    }
  }

  updateStatusZoom() {
    if (this.viewport.zoomMode === 'fit') this.vpZoomSel.value = 'fit';
  }

  updateUI({ skipTimelineLeft = false } = {}) {
    const comp = this.getActiveComp();
    if (this.projNameEl) this.projNameEl.textContent = this.project.name || '动效工程';
    if (this.vpCompTitleEl && comp) {
      this.vpCompTitleEl.textContent = `${comp.name} (${comp.width}×${comp.height} · ${comp.fps}fps)`;
    }
    this.projectPanel.render();
    if (!skipTimelineLeft) this.timeline.render();
    else {
      this.timeline.syncTimeDisplay();
      this.timeline.drawCanvas();
    }
    this.inspector.render();
    if (this.centerTab !== 'viewport') this.nodeEditor.render();
  }

  syncInspectorValues() {
    this.inspector.render();
  }

  precomposeSelected() {
    const comp = this.getActiveComp();
    if (!comp || this.project.selectedLayerIds.length === 0) {
      this.showToast('请先选择要预合成的图层');
      return;
    }
    this.history.pushSnapshot(this.project, '原位预合成');
    const res = precomposeLayersInPlace(this.project, comp, this.project.selectedLayerIds, `预合成 ${this.project.comps.length}`, comp.currentTime);
    if (res) {
      this.showToast(`已创建「${res.preLayer.name}」`);
      this.requestRender();
      this.updateUI();
    }
  }

  duplicateSelectedLayers() {
    const comp = this.getActiveComp();
    if (!comp || this.project.selectedLayerIds.length === 0) return;
    this.history.pushSnapshot(this.project, '复制图层');
    const newIds = [];
    for (const l of [...comp.layers]) {
      if (!this.project.selectedLayerIds.includes(l.id)) continue;
      const copy = structuredClone(l);
      copy.id = `lyr_${Math.random().toString(36).slice(2, 9)}`;
      copy.name = `${l.name} 副本`;
      comp.layers.unshift(copy);
      newIds.push(copy.id);
    }
    this.project.selectedLayerIds = newIds;
    this.requestRender();
    this.updateUI();
  }

  deleteSelectedLayers() {
    const comp = this.getActiveComp();
    if (!comp || this.project.selectedLayerIds.length === 0) return;
    this.history.pushSnapshot(this.project, '删除图层');
    const del = new Set(this.project.selectedLayerIds);
    comp.layers = comp.layers.filter((l) => !del.has(l.id));
    this.project.selectedLayerIds = [];
    this.requestRender();
    this.updateUI();
  }

  _bindGlobalEvents() {
    document.querySelectorAll('.tool-btn').forEach((b) => {
      b.onclick = () => this.setTool(b.dataset.tool);
    });
    document.querySelectorAll('[data-ctab]').forEach((b) => {
      b.onclick = () => this.setCenterTab(b.dataset.ctab);
    });

    this.vpCamModeSel.onchange = () => {
      this.viewport.viewMode = this.vpCamModeSel.value;
      this.requestRender();
    };
    this.vpZoomSel.onchange = () => {
      const v = this.vpZoomSel.value;
      this.viewport.zoomMode = v === 'fit' ? 'fit' : Number(v);
      this.viewport.pan = [0, 0];
      this.requestRender();
    };
    document.querySelectorAll('[data-vact]').forEach((b) => {
      b.onclick = () => {
        const act = b.dataset.vact;
        if (act === 'helpers') {
          this.viewport.showHelpers = !this.viewport.showHelpers;
          b.classList.toggle('active', this.viewport.showHelpers);
          this.viewport.drawOverlay();
        } else if (act === 'grid') {
          this.viewport.showGrid = !this.viewport.showGrid;
          b.classList.toggle('active', this.viewport.showGrid);
          this.viewport.drawOverlay();
        } else if (act === 'mb') {
          const comp = this.getActiveComp();
          if (comp) {
            this.history.pushSnapshot(this.project, '切换合成运动模糊');
            comp.motionBlur.enabled = !comp.motionBlur.enabled;
            b.classList.toggle('active', comp.motionBlur.enabled);
            this.requestRender();
            this.inspector.render();
          }
        }
      };
    });

    document.querySelector('.top-actions').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'undo') this.undo();
      else if (act === 'redo') this.redo();
      else if (act === 'comp-settings') this._openCompSettings();
      else if (act === 'new-empty') {
        this.history.pushSnapshot(this.project, '新建空工程');
        clearMeshCache();
        invalidateParticleCaches();
        this.project = createEmptyProject();
        this.updateUI();
        this.requestRender();
      } else if (act === 'load-demo') {
        this.history.pushSnapshot(this.project, '重置锻字示例');
        clearMeshCache();
        invalidateParticleCaches();
        this.project = createForgeDemoProject('锻');
        this.updateUI();
        this.requestRender();
      } else if (act === 'save-json') {
        const blob = new Blob([JSON.stringify(this.project, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${this.project.name || 'motion-project'}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        this.showToast('已导出工程 JSON 文件');
      } else if (act === 'open-json') {
        this.fileOpenInput.click();
      } else if (act === 'mute') {
        this.audio.setMuted(!this.audio.muted);
        btn.textContent = this.audio.muted ? '🔇' : '🔊';
      } else if (act === 'help') {
        this.helpDialog.showModal();
      }
    });

    this.fileOpenInput.onchange = async () => {
      const f = this.fileOpenInput.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const loaded = JSON.parse(txt);
        if (!loaded?.comps?.length) throw new Error('无效的工程文件格式');
        this.history.pushSnapshot(this.project, '打开工程文件');
        clearMeshCache();
        invalidateParticleCaches();
        this.project = loaded;
        this.updateUI();
        this.requestRender();
        this.showToast(`已载入工程「${loaded.name}」`);
      } catch (err) {
        this.showToast(`打开失败: ${err.message}`);
      } finally {
        this.fileOpenInput.value = '';
      }
    };

    // Unlock Web Audio on first user click or keydown
    window.addEventListener('pointerdown', () => this.audio.unlock(), { once: true });

    // Global Keyboard Shortcuts (never steal typing focus!)
    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        this.precomposeSelected();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.redo();
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.redo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        this.duplicateSelectedLayers();
      } else if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        this.timeline.copySelectedKeyframes();
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        this.timeline.pasteKeyframesAtCurrentTime();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === 'F9') {
        e.preventDefault();
        this.timeline.applyEasyEaseToSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (!this.timeline.deleteSelectedKeyframes()) {
          this.deleteSelectedLayers();
        }
      } else if (e.key === 'j' || e.key === 'J') {
        this.timeline.jumpToAdjacentKeyframe(-1);
      } else if (e.key === 'k' || e.key === 'K') {
        this.timeline.jumpToAdjacentKeyframe(1);
      } else if (e.key === 'PageUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        this.stepFrame(-1);
      } else if (e.key === 'PageDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.stepFrame(1);
      } else if (e.key === 'Home') {
        const c = this.getActiveComp();
        if (c) this.seekTo(c.workAreaStart ?? 0);
      } else if (e.key === 'End') {
        const c = this.getActiveComp();
        if (c) this.seekTo(c.workAreaEnd ?? c.duration);
      } else if (e.key === '[') {
        const c = this.getActiveComp();
        if (c && this.project.selectedLayerIds.length) {
          this.history.pushSnapshot(this.project, '裁剪入点');
          c.layers.filter((l) => this.project.selectedLayerIds.includes(l.id)).forEach((l) => { l.inPoint = c.currentTime; });
          this.requestRender(); this.timeline.drawCanvas();
        }
      } else if (e.key === ']') {
        const c = this.getActiveComp();
        if (c && this.project.selectedLayerIds.length) {
          this.history.pushSnapshot(this.project, '裁剪出点');
          c.layers.filter((l) => this.project.selectedLayerIds.includes(l.id)).forEach((l) => { l.outPoint = c.currentTime; });
          this.requestRender(); this.timeline.drawCanvas();
        }
      } else if (e.key === 'v' || e.key === 'V') this.setTool('select');
      else if (e.key === 'h' || e.key === 'H') this.setTool('hand');
      else if (e.key === 'y' || e.key === 'Y') this.setTool('anchor');
      else if (e.key === 'p' || e.key === 'P') this.setTool('pen');
      else if (e.key === 'q' || e.key === 'Q') this.setTool('rect');
      else if (e.key === 'o' || e.key === 'O') this.setTool('ellipse');
      else if (e.key === 'c' || e.key === 'C') this.setTool('orbit');
    });

    window.addEventListener('resize', () => {
      this.requestRender();
      this.timeline.drawCanvas();
      if (this.centerTab !== 'viewport') this.nodeEditor.drawWires();
    });
  }

  _openCompSettings() {
    const comp = this.getActiveComp();
    if (!comp) return;
    const form = this.compDialog.querySelector('form');
    form.name.value = comp.name;
    form.width.value = comp.width;
    form.height.value = comp.height;
    form.fps.value = comp.fps;
    form.duration.value = comp.duration;
    form.shutterAngle.value = comp.motionBlur?.shutterAngle ?? 180;
    form.shutterPhase.value = comp.motionBlur?.shutterPhase ?? -90;
    form.mbEnabled.checked = comp.motionBlur?.enabled !== false;

    this.compDialog.onclose = () => {
      const rv = this.compDialog.returnValue;
      this.compDialog.returnValue = '';
      if (rv !== 'save') return;
      this.history.pushSnapshot(this.project, '修改合成设置');
      comp.name = form.name.value.trim() || comp.name;
      comp.width = clamp(Number(form.width.value) || 1920, 320, 3840);
      comp.height = clamp(Number(form.height.value) || 1080, 240, 2160);
      comp.fps = clamp(Number(form.fps.value) || 60, 1, 120);
      comp.duration = clamp(Number(form.duration.value) || 15, 1, 120);
      comp.workAreaEnd = Math.min(comp.workAreaEnd, comp.duration);
      comp.motionBlur = {
        ...comp.motionBlur,
        enabled: form.mbEnabled.checked,
        shutterAngle: clamp(Number(form.shutterAngle.value) || 180, 0, 360),
        shutterPhase: clamp(Number(form.shutterPhase.value) || -90, -180, 180),
      };
      this.updateUI();
      this.requestRender();
    };
    this.compDialog.showModal();
  }

  undo() {
    const prev = this.history.undo(this.project);
    if (!prev) return;
    this.project = prev;
    clearMeshCache();
    invalidateParticleCaches();
    this.updateUI();
    this.requestRender();
    this.showToast('已撤销');
  }

  redo() {
    const next = this.history.redo(this.project);
    if (!next) return;
    this.project = next;
    clearMeshCache();
    invalidateParticleCaches();
    this.updateUI();
    this.requestRender();
    this.showToast('已重做');
  }

  // --- Deterministic Frame Export API (Section 4.2) ---

  _exposeVideoExport() {
    const app = this;
    window.videoExport = {
      runs: ['demo'],

      async begin(runId = 'demo', opts = {}) {
        if (!this.runs.includes(runId)) {
          throw new Error(`Unknown videoExport runId: ${runId}`);
        }
        const fps = Math.max(1, Number(opts?.fps) || 60);

        // Stop live playback & audio clock
        app.isPlaying = false;
        cancelAnimationFrame(app._rafId);
        app.audio.setExportMode(true);

        await loadAllFonts();

        const prevViewMode = app.viewport.viewMode;
        const prevCenterTab = app.centerTab;

        // Ensure demo main composition is active at t = 0
        let demoComp = app.project.comps.find((c) => c.id === 'comp_forge_main');
        if (!demoComp) {
          clearMeshCache();
          invalidateParticleCaches();
          app.project = createForgeDemoProject('锻');
          demoComp = app.getActiveComp();
        }
        app.project.activeCompId = demoComp.id;
        app.viewport.viewMode = 'camera';
        app.vpCamModeSel.value = 'camera';
        if (app.centerTab === 'nodes') app.setCenterTab('viewport');

        const duration = 15;
        demoComp.currentTime = 0;

        app.exportState = {
          active: true,
          runId,
          fps,
          duration,
          frames: Math.round(duration * fps),
          prevViewMode,
          prevCenterTab,
        };

        await this.frame(0);
        return { frames: app.exportState.frames };
      },

      async frame(i) {
        if (!app.exportState?.active) {
          throw new Error('videoExport.frame() called before begin()');
        }
        const { fps, duration } = app.exportState;
        const comp = app.getActiveComp();
        const t = clamp(i / fps, 0, duration);
        comp.currentTime = t;

        // Deterministic full render at exact comp time t
        app.renderNow({ interactive: false, mbSamples: 5 });
        app.timeline.syncTimeDisplay();
        app.timeline.drawCanvas();
        app.inspector.render();
        if (app.centerTab !== 'viewport') app.nodeEditor.render();

        app.renderer.gl.finish();

        // Allow one compositor frame commit so screenshots always reflect exact DOM + Canvas
        await Promise.race([
          new Promise((res) => requestAnimationFrame(() => res())),
          new Promise((res) => setTimeout(res, 24)),
        ]);
      },

      async audio() {
        const comp = app.getActiveComp();
        return await app.audio.renderOfflineWav(comp);
      },

      end() {
        if (!app.exportState) return;
        const prev = app.exportState;
        app.exportState = null;
        app.audio.setExportMode(false);
        app.viewport.viewMode = prev.prevViewMode;
        app.vpCamModeSel.value = prev.prevViewMode;
        app.setCenterTab(prev.prevCenterTab);
        app.updateUI();
        app.requestRender();
      },
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__motionApp = new MotionEditorApp();
});
