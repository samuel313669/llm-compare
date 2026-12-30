// Synchronized AE Property & Expression Inspector
// Supports all 11 layer types, animatable stopwatch & keyframe insertion, expression editor with presets &
// Chinese cycle/syntax diagnostics, anchor-preserving move, parent-preserving switch, reorderable shape
// operators & GPU effects, masks, text animators, PBR materials, camera DoF, particles, precomp time-remap & audio.

import { clamp } from '../math/vecMat.js';
import { createAnimProp, setPropValueAtTime, togglePropAnimation } from '../core/animation.js';
import { evaluateProp } from '../core/expression.js';
import {
  nextId,
  createMask,
  createEffect,
  canSetLayerParent,
  setLayerParentPreservingWorld,
  moveLayerAnchorPreservingScreen,
  convertTextLayerToShapeLayer,
  precomposeSelectedLayers
} from '../core/model.js';
import { createRectContour, createEllipseContour } from '../geometry/vector2d.js';
import { FONT_CATALOG, BUILTIN_STROKE_GLYPHS } from '../geometry/glyphs.js';
import { AUDIO_PRESET_LABELS } from '../audio/soundEngine.js';

function rgbToHex(rgb) {
  const r = clamp(Math.round((rgb?.[0] ?? 1) * 255), 0, 255).toString(16).padStart(2, '0');
  const g = clamp(Math.round((rgb?.[1] ?? 1) * 255), 0, 255).toString(16).padStart(2, '0');
  const b = clamp(Math.round((rgb?.[2] ?? 1) * 255), 0, 255).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

function hexToRgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const num = parseInt(clean, 16) || 0xffffff;
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

export class PropertyInspector {
  constructor(app) {
    this.app = app;
    this.container = document.getElementById('property-inspector-body');
    this._liveBindings = [];
    this._openExpKeys = new Set();
    this._preserveScreenOnAnchorEdit = true;
  }

  // Fast 60fps value sync during playback, scrubbing, gizmo dragging & videoExport.frame(i)
  syncLiveValues() {
    const project = this.app.project;
    const comp = this.app.getActiveComp();
    const time = this.app.currentTime;
    if (!project || !comp || !this._liveBindings.length) return;

    const activeEl = document.activeElement;
    for (const b of this._liveBindings) {
      const val = evaluateProp(b.prop, time, { project, comp, layer: b.layer, propKey: b.propKey });
      if (b.kind === 'scalar') {
        if (activeEl !== b.input) {
          b.input.value = Number(val ?? 0).toFixed(b.decimals);
        }
      } else if (b.kind === 'vec') {
        const arr = Array.isArray(val) ? val : [val, val, val];
        for (let i = 0; i < b.inputs.length; i++) {
          if (activeEl !== b.inputs[i]) {
            b.inputs[i].value = Number(arr[i] ?? 0).toFixed(b.decimals);
          }
        }
      } else if (b.kind === 'color') {
        if (activeEl !== b.input && Array.isArray(val)) {
          b.input.value = rgbToHex(val);
        }
      }
      if (b.errEl) {
        if (b.prop.expressionEnabled && b.prop.expressionError) {
          b.errEl.textContent = b.prop.expressionError;
          b.errEl.hidden = false;
        } else {
          b.errEl.hidden = true;
        }
      }
    }
  }

  render() {
    if (!this.container) return;
    this._liveBindings = [];

    const project = this.app.project;
    const comp = this.app.getActiveComp();
    if (!project || !comp) {
      this.container.innerHTML = '<div class="insp-empty">尚未载入工程合成</div>';
      return;
    }

    const selIds = this.app.selectedLayerIds;
    const selLayers = comp.layers.filter((l) => selIds.includes(l.id));

    // Case 1: Empty Composition
    if (comp.layers.length === 0) {
      this.container.innerHTML = `
        <div class="insp-card">
          <div class="insp-sec-title">空合成就绪 · ${this._esc(comp.name)}</div>
          <p class="insp-hint">当前合成尺寸 ${comp.width}×${comp.height}，帧率 ${comp.fps} fps，时长 ${comp.duration}s。请从左侧面板创建形状、文字、三维实体、粒子或摄像机图层。</p>
        </div>
      `;
      return;
    }

    // Case 2: No Layer Selected -> Show Composition Summary & Quick Hero Character Regenerator!
    if (selLayers.length === 0) {
      const heroSrc = comp.layers.find((l) => l.id === 'lyr_char_src' || l.type === 'text');
      const quickChars = Object.keys(BUILTIN_STROKE_GLYPHS).slice(0, 12);
      this.container.innerHTML = `
        <div class="insp-card">
          <div class="insp-sec-title">合成总览 · ${this._esc(comp.name)}</div>
          <div class="insp-kv"><span>画幅与帧率</span><strong>${comp.width}×${comp.height} @ ${comp.fps} fps</strong></div>
          <div class="insp-kv"><span>时长与工作区</span><strong>${comp.duration}s (${comp.workAreaStart.toFixed(1)}s - ${comp.workAreaEnd.toFixed(1)}s)</strong></div>
          <div class="insp-kv"><span>快门运动模糊</span><strong>${comp.motionBlur.enabled ? `开启 (${comp.motionBlur.shutterAngle}° / 相位 ${comp.motionBlur.shutterPhase}°)` : '关闭'}</strong></div>
          <button type="button" class="btn-secondary-block" id="insp-open-comp-cfg">修改合成与运动模糊设置 (Ctrl+K)</button>
        </div>
        ${heroSrc ? `
        <div class="insp-card">
          <div class="insp-sec-title">锻字源字符实时换字重生成</div>
          <p class="insp-hint">切换源字后，程序节点图中的笔画书写、三维金属挤出、锻锤凹陷变形、投影与迸射火星全部按新字实时重算：</p>
          <div class="char-chip-grid">
            ${quickChars.map((ch) => `<button type="button" class="char-chip ${heroSrc.textData.text === ch ? 'is-active' : ''}" data-swapchar="${ch}">${ch}</button>`).join('')}
          </div>
          <div class="insp-inline-row" style="margin-top:8px">
            <input type="text" id="insp-custom-char" value="${this._esc(heroSrc.textData.text)}" maxlength="4" aria-label="输入任意汉字">
            <button type="button" class="btn-accent-sm" id="insp-apply-char">应用新字</button>
          </div>
        </div>` : ''}
        <div class="insp-card">
          <div class="insp-sec-title">选择提示</div>
          <p class="insp-hint">在合成画布中点选三维表面或在时间轴点击图层即可编辑变换、材质、曲线、蒙版、效果与表达式；按住 Shift 可多选图层。</p>
        </div>
      `;

      this.container.querySelector('#insp-open-comp-cfg')?.addEventListener('click', () => this.app.openCompSettingsDialog());
      this.container.querySelectorAll('[data-swapchar]').forEach((btn) => {
        btn.addEventListener('click', () => this.app.swapHeroCharacter(btn.dataset.swapchar));
      });
      this.container.querySelector('#insp-apply-char')?.addEventListener('click', () => {
        const val = this.container.querySelector('#insp-custom-char')?.value?.trim();
        if (val) this.app.swapHeroCharacter(val);
      });
      return;
    }

    // Case 3: Multi-Selection View
    if (selLayers.length > 1) {
      this.container.innerHTML = `
        <div class="insp-card">
          <div class="insp-sec-title">已多选 ${selLayers.length} 个图层</div>
          <div class="multi-tag-list">
            ${selLayers.map((l) => `<span class="multi-layer-pill">${this._esc(l.name)}</span>`).join('')}
          </div>
          <div class="insp-btn-col" style="margin-top:10px">
            <button type="button" class="btn-accent-block" id="btn-multi-precomp">▣ 原位预合成所选图层 (Ctrl+Shift+C)</button>
            <button type="button" class="btn-secondary-block" id="btn-multi-mb">切换所选图层运动模糊</button>
            <button type="button" class="btn-secondary-block" id="btn-multi-3d">切换所选图层 3D 空间开关</button>
            <button type="button" class="btn-danger-sm" id="btn-multi-del">删除所选图层 (Delete)</button>
          </div>
        </div>
      `;
      this.container.querySelector('#btn-multi-precomp')?.addEventListener('click', () => this.app.precomposeSelection());
      this.container.querySelector('#btn-multi-mb')?.addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => {
          const target = !selLayers[0].motionBlur;
          selLayers.forEach((l) => { l.motionBlur = target; });
        }, '批量切换运动模糊');
        this.app.requestRender(true);
      });
      this.container.querySelector('#btn-multi-3d')?.addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => {
          const target = !selLayers[0].threeD;
          selLayers.forEach((l) => {
            if (!['extrude3d', 'camera', 'light', 'particle', 'audio'].includes(l.type)) l.threeD = target;
          });
        }, '批量切换三维图层');
        this.app.requestRender(true);
      });
      this.container.querySelector('#btn-multi-del')?.addEventListener('click', () => this.app.deleteSelectedLayers());
      return;
    }

    // Case 4: Single Selected Layer Full Inspector
    const layer = selLayers[0];
    const root = document.createDocumentFragment();

    // 4A. Layer Identity, Timing, Parenting, Blend & Track Matte Card
    root.appendChild(this._buildLayerHeaderCard(project, comp, layer));

    // 4B. Transform 2D/3D Card (for all non-audio layers)
    if (layer.type !== 'audio') {
      root.appendChild(this._buildTransformCard(project, comp, layer));
    }

    // 4C. Type-Specific Deep Controls
    if (layer.type === 'shape' && layer.shapeData) {
      root.appendChild(this._buildShapeLayerCard(project, comp, layer));
    } else if (layer.type === 'text' && layer.textData) {
      root.appendChild(this._buildTextLayerCard(project, comp, layer));
    } else if (layer.type === 'extrude3d' && layer.extrude) {
      root.appendChild(this._buildExtrudeAndMaterialCard(project, comp, layer));
    } else if (layer.type === 'camera' && layer.camera) {
      root.appendChild(this._buildCameraCard(project, comp, layer));
    } else if (layer.type === 'light' && layer.light) {
      root.appendChild(this._buildLightCard(project, comp, layer));
    } else if (layer.type === 'field' && layer.fieldData) {
      root.appendChild(this._buildFieldCard(project, comp, layer));
    } else if (layer.type === 'particle' && layer.particleData) {
      root.appendChild(this._buildParticleCard(project, comp, layer));
    } else if (layer.type === 'precomp' && layer.precomp) {
      root.appendChild(this._buildPrecompCard(project, comp, layer));
    } else if (layer.type === 'audio' && layer.audioData) {
      root.appendChild(this._buildAudioCard(project, comp, layer));
    }

    // 4D. Puppet Pins Deformer Card (for Shape & Extrude3D layers)
    if (['shape', 'extrude3d'].includes(layer.type)) {
      root.appendChild(this._buildPuppetPinsCard(project, comp, layer));
    }

    // 4E. Masks & Reorderable GPU Effects Stack (for 2D/3D visual & adjustment layers)
    if (['shape', 'text', 'adjustment', 'precomp'].includes(layer.type)) {
      root.appendChild(this._buildMasksCard(project, comp, layer));
      root.appendChild(this._buildEffectsCard(project, comp, layer));
    }

    this.container.innerHTML = '';
    this.container.appendChild(root);
  }

  // Reusable Animatable + Expression Property Row Widget
  _createAnimPropWidget(project, comp, layer, prop, propKey, label, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'prop-widget';
    if (!prop) return wrap;

    const time = this.app.currentTime;
    const val = evaluateProp(prop, time, { project, comp, layer, propKey });
    const expUid = `${layer.id}:${propKey}`;
    const showExpDrawer = prop.expressionEnabled || this._openExpKeys.has(expUid);
    const decimals = opts.decimals ?? (opts.step && opts.step < 1 ? 2 : 1);

    const topRow = document.createElement('div');
    topRow.className = 'prop-top-row';

    const leftMeta = document.createElement('div');
    leftMeta.className = 'prop-meta';
    leftMeta.innerHTML = `
      <button type="button" class="sw-btn ${prop.animated ? 'is-on' : ''}" title="开启/关闭关键帧动画 (自动在当前时刻记录)">⏱</button>
      <span class="prop-name" title="${this._esc(propKey)}">${this._esc(label)}</span>
    `;
    leftMeta.querySelector('.sw-btn').addEventListener('click', () => {
      this.app.history.recordImmediate(project, () => {
        togglePropAnimation(prop, !prop.animated, this.app.currentTime);
      }, `切换动画开关 ${label}`);
      this.app.requestRender(true);
    });

    const rightCtrls = document.createElement('div');
    rightCtrls.className = 'prop-ctrls';

    const errEl = document.createElement('div');
    errEl.className = 'exp-error-banner';
    errEl.setAttribute('role', 'alert');
    errEl.hidden = !(prop.expressionEnabled && prop.expressionError);
    if (prop.expressionError) errEl.textContent = prop.expressionError;

    // Input controls by dimension / kind
    if (opts.isColor) {
      const cInp = document.createElement('input');
      cInp.type = 'color';
      cInp.className = 'prop-color-inp';
      cInp.value = rgbToHex(Array.isArray(val) ? val : [1, 1, 1]);
      cInp.addEventListener('input', () => {
        this.app.history.beginTransaction(project, `修改颜色 ${label}`);
        setPropValueAtTime(prop, hexToRgb(cInp.value), this.app.currentTime);
        this.app.requestRender(false);
      });
      cInp.addEventListener('change', () => {
        this.app.history.commitTransaction(project);
        this.app.requestRender(true);
      });
      rightCtrls.appendChild(cInp);
      this._liveBindings.push({ kind: 'color', prop, layer, propKey, input: cInp, errEl });
    } else if (Array.isArray(prop.value)) {
      const dim = opts.dim || prop.value.length;
      const inputs = [];
      const arrVal = Array.isArray(val) ? val : [0, 0, 0];
      for (let i = 0; i < dim; i++) {
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.className = 'prop-num-inp is-vec';
        inp.step = String(opts.step ?? 1);
        inp.value = Number(arrVal[i] ?? 0).toFixed(decimals);
        inp.title = ['X', 'Y', 'Z'][i] || `分量 ${i}`;
        inp.addEventListener('change', () => {
          const curArr = evaluateProp(prop, this.app.currentTime, { project, comp, layer, propKey });
          const next = Array.isArray(curArr) ? [...curArr] : [...prop.value];
          next[i] = parseFloat(inp.value) || 0;
          this.app.history.recordImmediate(project, () => {
            if (opts.onCustomSet) opts.onCustomSet(next, this.app.currentTime);
            else setPropValueAtTime(prop, next, this.app.currentTime);
          }, `修改 ${label}`);
          this.app.requestRender(true);
        });
        inputs.push(inp);
        rightCtrls.appendChild(inp);
      }
      this._liveBindings.push({ kind: 'vec', prop, layer, propKey, inputs, decimals, errEl });
    } else {
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.className = 'prop-num-inp';
      inp.step = String(opts.step ?? 1);
      if (prop.min !== null && prop.min !== undefined) inp.min = String(prop.min);
      if (prop.max !== null && prop.max !== undefined) inp.max = String(prop.max);
      inp.value = Number(val ?? 0).toFixed(decimals);
      inp.addEventListener('change', () => {
        let nv = parseFloat(inp.value);
        if (!Number.isFinite(nv)) nv = 0;
        if (prop.min !== null && prop.min !== undefined) nv = Math.max(prop.min, nv);
        if (prop.max !== null && prop.max !== undefined) nv = Math.min(prop.max, nv);
        this.app.history.recordImmediate(project, () => {
          setPropValueAtTime(prop, nv, this.app.currentTime);
        }, `修改 ${label}`);
        this.app.requestRender(true);
      });
      rightCtrls.appendChild(inp);
      this._liveBindings.push({ kind: 'scalar', prop, layer, propKey, input: inp, decimals, errEl });
    }

    // Expression button (fx) & Curve button (📈)
    const fxBtn = document.createElement('button');
    fxBtn.type = 'button';
    fxBtn.className = `mini-act-btn ${prop.expressionEnabled ? 'is-exp-on' : ''}`;
    fxBtn.textContent = 'fx';
    fxBtn.title = '编辑 AE 表达式';
    fxBtn.addEventListener('click', () => {
      if (this._openExpKeys.has(expUid)) this._openExpKeys.delete(expUid);
      else this._openExpKeys.add(expUid);
      this.render();
    });

    const curveBtn = document.createElement('button');
    curveBtn.type = 'button';
    curveBtn.className = 'mini-act-btn';
    curveBtn.textContent = '📈';
    curveBtn.title = '在曲线编辑器中查看值曲线/速度曲线';
    curveBtn.addEventListener('click', () => {
      this.app.timeline.activeCurveTarget = {
        layerId: layer.id,
        propId: propKey,
        label: `${layer.name} · ${label}`,
        prop
      };
      this.app.switchBottomTab('curve');
    });

    rightCtrls.appendChild(fxBtn);
    rightCtrls.appendChild(curveBtn);
    topRow.appendChild(leftMeta);
    topRow.appendChild(rightCtrls);
    wrap.appendChild(topRow);

    if (showExpDrawer) {
      const drawer = document.createElement('div');
      drawer.className = 'exp-drawer';
      drawer.innerHTML = `
        <div class="exp-toolbar">
          <label class="exp-chk"><input type="checkbox" class="exp-enable-cb" ${prop.expressionEnabled ? 'checked' : ''}> 启用表达式</label>
          <select class="exp-preset-sel" aria-label="插入表达式模板">
            <option value="">+ 常用表达式模板…</option>
            <option value="wiggle(4, 15)">wiggle(4, 15) 随机抖动</option>
            <option value='loopOut("cycle")'>loopOut("cycle") 循环关键帧</option>
            <option value='loopOut("pingpong")'>loopOut("pingpong") 乒乓循环</option>
            <option value="linear(time, 0, 5, 0, 100)">linear(t,a,b,c,d) 线性映射</option>
            <option value="ease(time, 0, 4, 0, 360)">ease(t,a,b,c,d) 平滑缓动</option>
            <option value="valueAtTime(time - 0.25)">valueAtTime(t-0.25) 延迟跟随</option>
            <option value='thisComp.layer("${comp.layers[0]?.name || '控制器'}").transform.rotation'>跨图层引用 transform</option>
          </select>
        </div>
        <textarea class="exp-textarea" rows="2" spellcheck="false" placeholder="输入表达式，如 wiggle(5, 12) 或 loopOut(&quot;cycle&quot;)">${this._esc(prop.expression || '')}</textarea>
      `;

      const cb = drawer.querySelector('.exp-enable-cb');
      const ta = drawer.querySelector('.exp-textarea');
      const presetSel = drawer.querySelector('.exp-preset-sel');

      const applyExp = () => {
        this.app.history.recordImmediate(project, () => {
          prop.expression = ta.value;
          prop.expressionEnabled = cb.checked && ta.value.trim().length > 0;
        }, `编辑表达式 ${label}`);
        this.app.requestRender(true);
      };

      cb.addEventListener('change', applyExp);
      ta.addEventListener('change', applyExp);
      presetSel.addEventListener('change', () => {
        if (!presetSel.value) return;
        ta.value = presetSel.value;
        cb.checked = true;
        presetSel.value = '';
        applyExp();
      });

      wrap.appendChild(drawer);
    }

    wrap.appendChild(errEl);
    return wrap;
  }

  _buildLayerHeaderCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';

    const parentOpts = [`<option value="">无父级 (世界坐标)</option>`];
    for (const c of comp.layers) {
      if (c.id === layer.id || c.type === 'audio') continue;
      if (!canSetLayerParent(comp, layer.id, c.id)) continue;
      parentOpts.push(`<option value="${c.id}" ${layer.parentId === c.id ? 'selected' : ''}>${this._esc(c.name)}</option>`);
    }

    card.innerHTML = `
      <div class="insp-sec-title">图层属性 · <span class="badge-accent">${layer.type}</span></div>
      <div class="insp-form-row">
        <label>名称</label>
        <input type="text" id="insp-lyr-name" value="${this._esc(layer.name)}">
      </div>
      <div class="insp-form-row">
        <label>入点 / 出点 (s)</label>
        <div class="insp-inline-2">
          <input type="number" step="0.1" id="insp-lyr-in" value="${(layer.inPoint ?? 0).toFixed(2)}" title="入点 In">
          <input type="number" step="0.1" id="insp-lyr-out" value="${(layer.outPoint ?? comp.duration).toFixed(2)}" title="出点 Out">
        </div>
      </div>
      ${layer.type !== 'audio' ? `
      <div class="insp-form-row">
        <label>父级跟随</label>
        <select id="insp-lyr-parent">${parentOpts.join('')}</select>
      </div>
      <div class="insp-form-row">
        <label>混合 / 遮罩</label>
        <div class="insp-inline-2">
          <select id="insp-lyr-blend">
            <option value="normal" ${layer.blendMode === 'normal' ? 'selected' : ''}>正常 Normal</option>
            <option value="add" ${layer.blendMode === 'add' ? 'selected' : ''}>相加 Add</option>
            <option value="screen" ${layer.blendMode === 'screen' ? 'selected' : ''}>滤色 Screen</option>
            <option value="multiply" ${layer.blendMode === 'multiply' ? 'selected' : ''}>正片叠底 Multiply</option>
            <option value="overlay" ${layer.blendMode === 'overlay' ? 'selected' : ''}>叠加 Overlay</option>
          </select>
          <select id="insp-lyr-matte">
            <option value="none" ${layer.trackMatte === 'none' ? 'selected' : ''}>无轨道遮罩</option>
            <option value="alpha" ${layer.trackMatte === 'alpha' ? 'selected' : ''}>Alpha 遮罩</option>
            <option value="alphaInverted" ${layer.trackMatte === 'alphaInverted' ? 'selected' : ''}>Alpha 反转</option>
            <option value="luma" ${layer.trackMatte === 'luma' ? 'selected' : ''}>亮度遮罩</option>
            <option value="lumaInverted" ${layer.trackMatte === 'lumaInverted' ? 'selected' : ''}>亮度反转</option>
          </select>
        </div>
      </div>
      <div class="insp-toggles-row">
        <label><input type="checkbox" id="insp-lyr-vis" ${layer.visible ? 'checked' : ''}> 显示</label>
        <label><input type="checkbox" id="insp-lyr-lock" ${layer.locked ? 'checked' : ''}> 锁定</label>
        <label><input type="checkbox" id="insp-lyr-3d" ${layer.threeD ? 'checked' : ''} ${['extrude3d', 'camera', 'light', 'particle'].includes(layer.type) ? 'disabled' : ''}> 3D图层</label>
        <label><input type="checkbox" id="insp-lyr-mb" ${layer.motionBlur ? 'checked' : ''}> 运动模糊</label>
      </div>` : ''}
    `;

    card.querySelector('#insp-lyr-name')?.addEventListener('change', (e) => {
      const nv = e.target.value.trim();
      if (!nv) return;
      this.app.history.recordImmediate(project, () => { layer.name = nv; }, '重命名图层');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-in')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => {
        layer.inPoint = clamp(parseFloat(e.target.value) || 0, 0, (layer.outPoint ?? comp.duration) - 0.04);
      }, '设置图层入点');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-out')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => {
        layer.outPoint = clamp(parseFloat(e.target.value) || comp.duration, (layer.inPoint ?? 0) + 0.04, comp.duration);
      }, '设置图层出点');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-parent')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => {
        setLayerParentPreservingWorld(project, comp, layer, e.target.value || null, this.app.currentTime);
      }, '切换父级并保留世界画面');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-blend')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { layer.blendMode = e.target.value; }, '设置混合模式');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-matte')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { layer.trackMatte = e.target.value; }, '设置轨道遮罩');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-vis')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { layer.visible = e.target.checked; }, '切换图层显示');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-lock')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { layer.locked = e.target.checked; }, '切换图层锁定');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-3d')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { layer.threeD = e.target.checked; }, '切换3D图层');
      this.app.requestRender(true);
    });
    card.querySelector('#insp-lyr-mb')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { layer.motionBlur = e.target.checked; }, '切换运动模糊');
      this.app.requestRender(true);
    });

    return card;
  }

  _buildTransformCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const dim = layer.threeD ? 3 : 2;
    const tr = layer.transform;

    const hdr = document.createElement('div');
    hdr.className = 'insp-sec-title-row';
    hdr.innerHTML = `
      <span>变换 (${layer.threeD ? '三维 XYZ' : '二维 XY'})</span>
      <label class="mini-chk" title="启用后调整锚点数值会自动补偿位置，使图层在画面上保持不动">
        <input type="checkbox" id="chk-preserve-anchor" ${this._preserveScreenOnAnchorEdit ? 'checked' : ''}> 移锚点保画面
      </label>
    `;
    hdr.querySelector('#chk-preserve-anchor').addEventListener('change', (e) => {
      this._preserveScreenOnAnchorEdit = e.target.checked;
    });
    card.appendChild(hdr);

    card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.anchorPoint, 'transform.anchorPoint', '锚点 Anchor', {
      dim,
      onCustomSet: (nextAnchor, t) => {
        if (this._preserveScreenOnAnchorEdit) moveLayerAnchorPreservingScreen(project, comp, layer, nextAnchor, t);
        else setPropValueAtTime(tr.anchorPoint, nextAnchor, t);
      }
    }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.position, 'transform.position', '位置 Position', { dim }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.scale, 'transform.scale', '缩放 Scale%', { dim }));
    if (layer.threeD) {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.rotationX, 'transform.rotationX', 'X 轴旋转°'));
      card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.rotationY, 'transform.rotationY', 'Y 轴旋转°'));
      card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.rotationZ, 'transform.rotationZ', 'Z 轴旋转°'));
    } else {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.rotationZ, 'transform.rotationZ', '旋转 Rotation°'));
    }
    card.appendChild(this._createAnimPropWidget(project, comp, layer, tr.opacity, 'transform.opacity', '不透明度%', { step: 1 }));

    return card;
  }

  _buildShapeLayerCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const sd = layer.shapeData;

    const top = document.createElement('div');
    top.innerHTML = `
      <div class="insp-sec-title">矢量形状与有序修改器栈</div>
      <div class="insp-toggles-row">
        <label><input type="checkbox" id="shp-fill-on" ${sd.fillEnabled ? 'checked' : ''}> 填充</label>
        <label><input type="checkbox" id="shp-strk-on" ${sd.strokeEnabled ? 'checked' : ''}> 描边</label>
      </div>
    `;
    top.querySelector('#shp-fill-on').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { sd.fillEnabled = e.target.checked; }, '切换形状填充');
      this.app.requestRender(true);
    });
    top.querySelector('#shp-strk-on').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { sd.strokeEnabled = e.target.checked; }, '切换形状描边');
      this.app.requestRender(true);
    });
    card.appendChild(top);

    if (sd.fillEnabled) {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, sd.fillColor, 'shape.fillColor', '填充颜色', { isColor: true }));
      card.appendChild(this._createAnimPropWidget(project, comp, layer, sd.fillOpacity, 'shape.fillOpacity', '填充不透明度%'));
    }
    if (sd.strokeEnabled) {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, sd.strokeColor, 'shape.strokeColor', '描边颜色', { isColor: true }));
      card.appendChild(this._createAnimPropWidget(project, comp, layer, sd.strokeWidth, 'shape.strokeWidth', '描边宽度', { step: 0.5 }));
    }

    // Add Shape Contours & Holes
    const itemHdr = document.createElement('div');
    itemHdr.className = 'sub-list-hdr';
    itemHdr.innerHTML = `
      <span>轮廓与孔洞 (${sd.items.length})</span>
      <div class="mini-btn-group">
        <button type="button" class="mini-act-btn" data-addshp="rect">+矩形</button>
        <button type="button" class="mini-act-btn" data-addshp="ellipse">+椭圆</button>
        <button type="button" class="mini-act-btn" data-addshp="hole">+镂空孔</button>
      </div>
    `;
    itemHdr.querySelectorAll('[data-addshp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.addshp;
        this.app.history.recordImmediate(project, () => {
          sd.items.push({
            id: nextId('shp'),
            type: kind === 'rect' ? 'rect' : 'ellipse',
            name: kind === 'hole' ? '内部镂空孔洞' : kind === 'rect' ? `矩形 ${sd.items.length + 1}` : `椭圆 ${sd.items.length + 1}`,
            enabled: true,
            isHole: kind === 'hole',
            position: createAnimProp([kind === 'hole' ? 0 : 40, 0]),
            size: createAnimProp(kind === 'hole' ? [70, 70] : [160, 140]),
            roundness: createAnimProp(8)
          });
        }, '添加形状轮廓');
        this.app.requestRender(true);
      });
    });
    card.appendChild(itemHdr);

    sd.items.forEach((it, idx) => {
      const box = document.createElement('div');
      box.className = 'sub-item-box';
      box.innerHTML = `
        <div class="sub-item-bar">
          <strong>${this._esc(it.name)}</strong>
          <div class="mini-btn-group">
            ${it.type !== 'path' ? `<label class="mini-chk"><input type="checkbox" data-ishole="${idx}" ${it.isHole ? 'checked' : ''}>孔洞</label>` : ''}
            <button type="button" class="mini-act-btn" data-delshp="${idx}" title="删除轮廓">✕</button>
          </div>
        </div>
      `;
      box.querySelector('[data-ishole]')?.addEventListener('change', (e) => {
        this.app.history.recordImmediate(project, () => { it.isHole = e.target.checked; }, '切换轮廓孔洞属性');
        this.app.requestRender(true);
      });
      box.querySelector('[data-delshp]')?.addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => { sd.items.splice(idx, 1); }, '删除形状轮廓');
        this.app.requestRender(true);
      });
      if (it.position) box.appendChild(this._createAnimPropWidget(project, comp, layer, it.position, `shp.${it.id}.pos`, '位置', { dim: 2 }));
      if (it.size) box.appendChild(this._createAnimPropWidget(project, comp, layer, it.size, `shp.${it.id}.size`, '尺寸', { dim: 2 }));
      card.appendChild(box);
    });

    // Ordered & Reorderable Operators (Trim Paths, Repeater, Boolean Union/Subtract/Intersect, Hole-Preserving Morph!)
    const opHdr = document.createElement('div');
    opHdr.className = 'sub-list-hdr';
    opHdr.innerHTML = `
      <span>有序修改器 (调整顺序改变几何结果)</span>
      <select id="add-shape-op-sel" class="mini-sel" aria-label="添加形状操作器">
        <option value="">+ 添加操作…</option>
        <option value="trim">修剪路径 (Trim Paths)</option>
        <option value="repeater">重复器 (Repeater)</option>
        <option value="union">布尔并集 (Union)</option>
        <option value="subtract">布尔差集 (Subtract)</option>
        <option value="intersect">布尔交集 (Intersect)</option>
        <option value="morph">含孔洞路径形变 (Morph)</option>
      </select>
    `;
    opHdr.querySelector('#add-shape-op-sel').addEventListener('change', (e) => {
      const v = e.target.value;
      if (!v) return;
      e.target.value = '';
      this.app.history.recordImmediate(project, () => {
        if (v === 'trim') {
          sd.operators.push({
            id: nextId('op'),
            type: 'trim',
            name: '修剪路径',
            enabled: true,
            mode: 'simultaneous',
            start: createAnimProp(0),
            end: createAnimProp(75),
            offset: createAnimProp(0)
          });
        } else if (v === 'repeater') {
          sd.operators.push({
            id: nextId('op'),
            type: 'repeater',
            name: '重复器',
            enabled: true,
            copies: createAnimProp(4),
            offset: createAnimProp(0),
            anchor: createAnimProp([0, 0]),
            position: createAnimProp([75, 0]),
            scale: createAnimProp([92, 92]),
            rotation: createAnimProp(18)
          });
        } else if (v === 'morph') {
          // Target ring with interior hole so hole correspondence during morphing is immediately demonstrable!
          sd.operators.push({
            id: nextId('op'),
            type: 'morph',
            name: '含孔洞路径形变',
            enabled: true,
            factor: createAnimProp(50, { min: 0, max: 100 }),
            targetShape: createAnimProp({
              contours: [
                createEllipseContour(0, 0, 130, 130, false),
                createRectContour(0, 0, 84, 84, 10, true)
              ]
            }, { isShape: true })
          });
        } else {
          sd.operators.push({
            id: nextId('op'),
            type: 'boolean',
            name: v === 'union' ? '布尔并集' : v === 'subtract' ? '布尔差集' : '布尔交集',
            enabled: true,
            mode: v
          });
        }
      }, '添加形状修改器');
      this.app.requestRender(true);
    });
    card.appendChild(opHdr);

    sd.operators.forEach((op, idx) => {
      const box = document.createElement('div');
      box.className = 'sub-item-box';
      box.innerHTML = `
        <div class="sub-item-bar">
          <strong>${idx + 1}. ${this._esc(op.name)}</strong>
          <div class="mini-btn-group">
            <button type="button" class="mini-act-btn" data-opmv="-1" title="上移顺序">↑</button>
            <button type="button" class="mini-act-btn" data-opmv="1" title="下移顺序">↓</button>
            <button type="button" class="mini-act-btn" data-opdel="1" title="移除">✕</button>
          </div>
        </div>
      `;
      box.querySelectorAll('[data-opmv]').forEach((b) => {
        b.addEventListener('click', () => {
          const dir = parseInt(b.dataset.opmv, 10);
          const nxt = idx + dir;
          if (nxt < 0 || nxt >= sd.operators.length) return;
          this.app.history.recordImmediate(project, () => {
            const tmp = sd.operators[idx];
            sd.operators[idx] = sd.operators[nxt];
            sd.operators[nxt] = tmp;
          }, '交换形状操作器顺序');
          this.app.requestRender(true);
        });
      });
      box.querySelector('[data-opdel]').addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => { sd.operators.splice(idx, 1); }, '删除形状操作器');
        this.app.requestRender(true);
      });

      if (op.type === 'trim') {
        box.appendChild(this._createAnimPropWidget(project, comp, layer, op.start, `op.${op.id}.start`, '起点%'));
        box.appendChild(this._createAnimPropWidget(project, comp, layer, op.end, `op.${op.id}.end`, '终点%'));
        box.appendChild(this._createAnimPropWidget(project, comp, layer, op.offset, `op.${op.id}.offset`, '偏移°'));
      } else if (op.type === 'repeater') {
        box.appendChild(this._createAnimPropWidget(project, comp, layer, op.copies, `op.${op.id}.copies`, '拷贝份数'));
        box.appendChild(this._createAnimPropWidget(project, comp, layer, op.position, `op.${op.id}.pos`, '步进位移', { dim: 2 }));
        box.appendChild(this._createAnimPropWidget(project, comp, layer, op.rotation, `op.${op.id}.rot`, '步进旋转°'));
      } else if (op.type === 'boolean') {
        const modeRow = document.createElement('div');
        modeRow.className = 'insp-form-row';
        modeRow.innerHTML = `
          <label>运算</label>
          <select class="bool-mode-sel">
            <option value="union" ${op.mode === 'union' ? 'selected' : ''}>并集 Union</option>
            <option value="subtract" ${op.mode === 'subtract' ? 'selected' : ''}>差集 Subtract</option>
            <option value="intersect" ${op.mode === 'intersect' ? 'selected' : ''}>交集 Intersect</option>
          </select>
        `;
        modeRow.querySelector('.bool-mode-sel').addEventListener('change', (e) => {
          this.app.history.recordImmediate(project, () => {
            op.mode = e.target.value;
            op.name = op.mode === 'union' ? '布尔并集' : op.mode === 'subtract' ? '布尔差集' : '布尔交集';
          }, '切换布尔模式');
          this.app.requestRender(true);
        });
        box.appendChild(modeRow);
      } else if (op.type === 'morph') {
        box.appendChild(this._createAnimPropWidget(project, comp, layer, op.factor, `op.${op.id}.factor`, '形变进度%'));
      }
      card.appendChild(box);
    });

    return card;
  }

  _buildTextLayerCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const td = layer.textData;
    const curFont = FONT_CATALOG.find((f) => f.id === td.fontFamily) || FONT_CATALOG[0];

    const hdr = document.createElement('div');
    hdr.innerHTML = `
      <div class="insp-sec-title">中文多行文字与范围动画器</div>
      <div class="insp-form-col">
        <label>文字内容 (支持多行中文，修改后下游三维/粒子自动重生成)</label>
        <textarea id="txt-content-inp" rows="2">${this._esc(td.text)}</textarea>
      </div>
      <div class="insp-form-row">
        <label>字体选择</label>
        <select id="txt-font-sel">
          ${FONT_CATALOG.map((f) => `<option value="${f.id}" ${td.fontFamily === f.id ? 'selected' : ''}>${this._esc(f.label)}</option>`).join('')}
        </select>
      </div>
      <div class="font-coverage-note">字符范围：${this._esc(curFont.coverage)}</div>
      <div class="insp-form-row">
        <label>段落对齐</label>
        <select id="txt-align-sel">
          <option value="left" ${td.align === 'left' ? 'selected' : ''}>左对齐</option>
          <option value="center" ${td.align === 'center' ? 'selected' : ''}>居中对齐</option>
          <option value="right" ${td.align === 'right' ? 'selected' : ''}>右对齐</option>
        </select>
      </div>
      <button type="button" class="btn-secondary-block" id="btn-txt-to-shape">◈ 将当前字形轮廓转为可编辑形状层</button>
    `;

    hdr.querySelector('#txt-content-inp').addEventListener('change', (e) => {
      const nextText = e.target.value;
      this.app.history.recordImmediate(project, () => {
        td.text = nextText;
        // Sync any node_glyph bound to this text layer
        for (const n of comp.nodeGraph?.nodes || []) {
          if (n.type === 'text_glyph' && n.params.sourceLayerId === layer.id) {
            n.params.text = nextText;
          }
        }
      }, '修改文字内容并重新生成几何');
      this.app.requestRender(true);
    });
    hdr.querySelector('#txt-font-sel').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { td.fontFamily = e.target.value; }, '切换文字字体');
      this.app.requestRender(true);
    });
    hdr.querySelector('#txt-align-sel').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { td.align = e.target.value; }, '切换文字对齐');
      this.app.requestRender(true);
    });
    hdr.querySelector('#btn-txt-to-shape').addEventListener('click', () => {
      let created = null;
      this.app.history.recordImmediate(project, () => {
        created = convertTextLayerToShapeLayer(project, comp, layer, this.app.currentTime);
      }, '文字轮廓转形状层');
      if (created) {
        this.app.selectLayers([created.id]);
        this.app.showToast(`已生成含内部孔洞的可编辑矢量层: ${created.name}`);
        this.app.requestRender(true);
      }
    });
    card.appendChild(hdr);

    card.appendChild(this._createAnimPropWidget(project, comp, layer, td.fontSize, 'textData.fontSize', '字号 px'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, td.lineHeight, 'textData.lineHeight', '行距倍数', { step: 0.05 }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, td.letterSpacing, 'textData.letterSpacing', '字距 px'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, td.fillColor, 'textData.fillColor', '文字颜色', { isColor: true }));

    // Text Range Animators
    if (!td.animators || !td.animators.length) {
      td.animators = [{
        id: nextId('tanim'),
        name: '范围动画器 1',
        enabled: false,
        unit: 'char',
        start: createAnimProp(0),
        end: createAnimProp(100),
        offset: createAnimProp(0),
        smoothness: createAnimProp(25),
        position: createAnimProp([0, 40]),
        rotation: createAnimProp(0),
        scale: createAnimProp([100, 100]),
        opacity: createAnimProp(100)
      }];
    }
    const anim = td.animators[0];
    const animBox = document.createElement('div');
    animBox.className = 'sub-item-box';
    animBox.innerHTML = `
      <div class="sub-item-bar">
        <label class="mini-chk"><input type="checkbox" id="tanim-on" ${anim.enabled ? 'checked' : ''}> <strong>文字范围动画器 (绕字符中心)</strong></label>
        <select id="tanim-unit" class="mini-sel">
          <option value="char" ${anim.unit === 'char' ? 'selected' : ''}>按字</option>
          <option value="word" ${anim.unit === 'word' ? 'selected' : ''}>按词</option>
          <option value="line" ${anim.unit === 'line' ? 'selected' : ''}>按行</option>
        </select>
      </div>
    `;
    animBox.querySelector('#tanim-on').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { anim.enabled = e.target.checked; }, '启用文字动画器');
      this.app.requestRender(true);
    });
    animBox.querySelector('#tanim-unit').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { anim.unit = e.target.value; }, '切换文字动画器单位');
      this.app.requestRender(true);
    });
    if (anim.enabled) {
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.start, 'tanim.start', '范围起点%'));
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.end, 'tanim.end', '范围终点%'));
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.offset, 'tanim.offset', '范围偏移%'));
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.smoothness, 'tanim.smoothness', '软边羽化%'));
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.position, 'tanim.position', '偏移位置', { dim: 2 }));
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.rotation, 'tanim.rotation', '字符旋转°'));
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.scale, 'tanim.scale', '字符缩放%', { dim: 2 }));
      animBox.appendChild(this._createAnimPropWidget(project, comp, layer, anim.opacity, 'tanim.opacity', '字符不透明度%'));
    }
    card.appendChild(animBox);

    return card;
  }

  _buildExtrudeAndMaterialCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const ex = layer.extrude;
    const mat = layer.material;

    const textAndShapeLayers = comp.layers.filter((l) => l.type === 'text' || l.type === 'shape');
    const hdr = document.createElement('div');
    hdr.innerHTML = `
      <div class="insp-sec-title">三维挤出实体、变形与 PBR 材质</div>
      <div class="insp-form-row">
        <label>几何源</label>
        <select id="ex-src-kind">
          <option value="node" ${ex.sourceKind === 'node' ? 'selected' : ''}>程序节点图绑定</option>
          <option value="inlineText" ${ex.sourceKind === 'inlineText' ? 'selected' : ''}>内置文字直接挤出</option>
          <option value="textLayer" ${ex.sourceKind === 'textLayer' ? 'selected' : ''}>引用文字图层</option>
          <option value="shapeLayer" ${ex.sourceKind === 'shapeLayer' ? 'selected' : ''}>引用矢量形状图层</option>
          <option value="primitive" ${ex.sourceKind === 'primitive' ? 'selected' : ''}>内置三维网格 (铁砧/锻锤)</option>
        </select>
      </div>
      ${ex.sourceKind === 'inlineText' ? `
      <div class="insp-form-row"><label>挤出文字</label><input type="text" id="ex-inline-txt" value="${this._esc(ex.inlineText || '锻')}"></div>
      ` : ''}
      ${(ex.sourceKind === 'textLayer' || ex.sourceKind === 'shapeLayer') ? `
      <div class="insp-form-row"><label>源图层</label>
        <select id="ex-src-lyr">
          ${textAndShapeLayers.map((l) => `<option value="${l.id}" ${ex.sourceLayerId === l.id ? 'selected' : ''}>${this._esc(l.name)}</option>`).join('')}
        </select>
      </div>` : ''}
      ${ex.sourceKind === 'primitive' ? `
      <div class="insp-form-row"><label>三维预设</label>
        <select id="ex-prim-kind">
          <option value="anvil" ${ex.primitiveKind === 'anvil' ? 'selected' : ''}>百炼铁砧</option>
          <option value="hammer" ${ex.primitiveKind === 'hammer' ? 'selected' : ''}>重型精钢锻锤</option>
          <option value="plane" ${ex.primitiveKind === 'plane' ? 'selected' : ''}>平面网格</option>
        </select>
      </div>` : ''}
      <div class="insp-toggles-row">
        <label><input type="checkbox" id="ex-cast-sh" ${ex.castShadows !== false ? 'checked' : ''}> 投射阴影</label>
        <label><input type="checkbox" id="ex-recv-sh" ${ex.receiveShadows !== false ? 'checked' : ''}> 接收阴影</label>
      </div>
    `;

    hdr.querySelector('#ex-src-kind').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { ex.sourceKind = e.target.value; }, '切换三维几何源');
      this.app.requestRender(true);
    });
    hdr.querySelector('#ex-inline-txt')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { ex.inlineText = e.target.value || '锻'; }, '修改三维挤出文字');
      this.app.requestRender(true);
    });
    hdr.querySelector('#ex-src-lyr')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { ex.sourceLayerId = e.target.value; }, '切换三维源图层');
      this.app.requestRender(true);
    });
    hdr.querySelector('#ex-prim-kind')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { ex.primitiveKind = e.target.value; }, '切换三维网格预设');
      this.app.requestRender(true);
    });
    hdr.querySelector('#ex-cast-sh').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { ex.castShadows = e.target.checked; }, '切换投射阴影');
      this.app.requestRender(true);
    });
    hdr.querySelector('#ex-recv-sh').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { ex.receiveShadows = e.target.checked; }, '切换接收阴影');
      this.app.requestRender(true);
    });
    card.appendChild(hdr);

    if (ex.sourceKind !== 'primitive') {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, ex.depth, 'extrude.depth', '挤出深度'));
      card.appendChild(this._createAnimPropWidget(project, comp, layer, ex.bevel, 'extrude.bevel', '倒角尺寸', { step: 0.5 }));
    }
    card.appendChild(this._createAnimPropWidget(project, comp, layer, ex.bendAngle, 'extrude.bendAngle', '三维弯曲角°'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, ex.twistAngle, 'extrude.twistAngle', '三维扭转角°'));

    const matTitle = document.createElement('div');
    matTitle.className = 'sub-list-hdr';
    matTitle.innerHTML = '<span>PBR 物理材质与环境反射</span>';
    card.appendChild(matTitle);

    card.appendChild(this._createAnimPropWidget(project, comp, layer, mat.baseColor, 'material.baseColor', '基础色 Albedo', { isColor: true }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, mat.metallic, 'material.metallic', '金属度 (0-1)', { step: 0.05 }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, mat.roughness, 'material.roughness', '粗糙度 (0-1)', { step: 0.05 }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, mat.emissive, 'material.emissive', '炽热发光色', { isColor: true }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, mat.emissiveIntensity, 'material.emissiveIntensity', '发光强度', { step: 0.1 }));

    return card;
  }

  _buildCameraCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const cam = layer.camera;
    const title = document.createElement('div');
    title.className = 'insp-sec-title-row';
    title.innerHTML = `
      <span>三维摄像机与真实深度景深 (DoF)</span>
      <button type="button" class="mini-act-btn" id="btn-cam-autofocus" title="计算到目标点的精确距离设为对焦距离">自动对焦</button>
    `;
    title.querySelector('#btn-cam-autofocus').addEventListener('click', () => {
      const cs = this.app.renderer.getCompCameraState(project, comp, this.app.currentTime);
      const dist = Math.hypot(cs.eye[0] - cs.target[0], cs.eye[1] - cs.target[1], cs.eye[2] - cs.target[2]);
      this.app.history.recordImmediate(project, () => {
        setPropValueAtTime(cam.focusDistance, Math.round(dist), this.app.currentTime);
      }, '摄像机自动对焦');
      this.app.requestRender(true);
    });
    card.appendChild(title);

    card.appendChild(this._createAnimPropWidget(project, comp, layer, cam.target, 'camera.target', '目标点 Target', { dim: 3 }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, cam.fov, 'camera.fov', '垂直视角 FOV°'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, cam.focusDistance, 'camera.focusDistance', '对焦距离 px'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, cam.aperture, 'camera.aperture', '光圈虚化 Aperture'));
    return card;
  }

  _buildLightCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const lt = layer.light;
    const top = document.createElement('div');
    top.innerHTML = `
      <div class="insp-sec-title">三维灯光与几何投影</div>
      <div class="insp-form-row">
        <label>光源类型</label>
        <select id="lgt-type-sel">
          <option value="directional" ${lt.lightType === 'directional' ? 'selected' : ''}>平行光 Directional</option>
          <option value="point" ${lt.lightType === 'point' ? 'selected' : ''}>点光源 Point</option>
        </select>
      </div>
      <div class="insp-toggles-row">
        <label><input type="checkbox" id="lgt-shadow-cb" ${lt.castShadows ? 'checked' : ''}> 产生真实三维几何阴影 (含孔洞/变形)</label>
      </div>
    `;
    top.querySelector('#lgt-type-sel').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { lt.lightType = e.target.value; }, '切换光源类型');
      this.app.requestRender(true);
    });
    top.querySelector('#lgt-shadow-cb').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { lt.castShadows = e.target.checked; }, '切换光源阴影');
      this.app.requestRender(true);
    });
    card.appendChild(top);
    card.appendChild(this._createAnimPropWidget(project, comp, layer, lt.color, 'light.color', '灯光颜色', { isColor: true }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, lt.intensity, 'light.intensity', '光照强度', { step: 0.1 }));
    if (lt.lightType === 'directional') {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, lt.target, 'light.target', '照射目标点', { dim: 3 }));
    }
    return card;
  }

  _buildFieldCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const fd = layer.fieldData;
    const top = document.createElement('div');
    top.innerHTML = `
      <div class="insp-sec-title">空间场 (同时驱动三维几何顶点与粒子)</div>
      <div class="insp-form-row">
        <label>场模式</label>
        <select id="fld-type-sel">
          <option value="radial" ${fd.fieldType === 'radial' ? 'selected' : ''}>距离衰减径向场</option>
          <option value="impact" ${fd.fieldType === 'impact' ? 'selected' : ''}>锻击凹陷体积场</option>
          <option value="noise" ${fd.fieldType === 'noise' ? 'selected' : ''}>三维卷曲湍流噪声场</option>
          <option value="vortex" ${fd.fieldType === 'vortex' ? 'selected' : ''}>三维旋涡力场</option>
        </select>
      </div>
      <div class="insp-form-row">
        <label>混合方式</label>
        <select id="fld-blend-sel">
          <option value="add" ${fd.blendMode === 'add' ? 'selected' : ''}>叠加 Add</option>
          <option value="max" ${fd.blendMode === 'max' ? 'selected' : ''}>最大值 Max</option>
          <option value="multiply" ${fd.blendMode === 'multiply' ? 'selected' : ''}>相乘 Multiply</option>
        </select>
      </div>
    `;
    top.querySelector('#fld-type-sel').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { fd.fieldType = e.target.value; }, '切换空间场类型');
      this.app.requestRender(true);
    });
    top.querySelector('#fld-blend-sel').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { fd.blendMode = e.target.value; }, '切换空间场混合');
      this.app.requestRender(true);
    });
    card.appendChild(top);
    card.appendChild(this._createAnimPropWidget(project, comp, layer, fd.radius, 'fieldData.radius', '影响半径 px'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, fd.strength, 'fieldData.strength', '场强度'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, fd.frequency, 'fieldData.frequency', '噪声频率', { step: 0.005, decimals: 3 }));
    return card;
  }

  _buildParticleCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const pd = layer.particleData;

    const top = document.createElement('div');
    top.innerHTML = `
      <div class="insp-sec-title">三维粒子、力场、表面碰撞与拖尾</div>
      <div class="insp-form-row">
        <label>随机种子 / 上限</label>
        <div class="insp-inline-2">
          <input type="number" id="pt-seed" value="${pd.seed}" title="随机种子 (确定性复现)">
          <input type="number" id="pt-max" value="${pd.maxParticles}" min="50" max="4000" title="最大粒子数">
        </div>
      </div>
      <div class="insp-form-row">
        <label>反弹 / 摩擦 / 次级</label>
        <div class="insp-inline-3">
          <input type="number" step="0.05" min="0" max="1" id="pt-rest" value="${pd.restitution}" title="碰撞弹性">
          <input type="number" step="0.05" min="0" max="1" id="pt-fric" value="${pd.friction}" title="表面摩擦">
          <input type="number" step="1" min="0" max="4" id="pt-sec" value="${pd.secondaryCount}" title="碰撞迸出次级火星数">
        </div>
      </div>
      <div class="insp-toggles-row">
        <label><input type="checkbox" id="pt-attr-on" ${pd.attractor?.enabled ? 'checked' : ''}> 启用吸引/排斥点</label>
        <label><input type="checkbox" id="pt-floor-on" ${pd.floorPlane ? 'checked' : ''}> 铁砧台面平面碰撞</label>
      </div>
    `;
    top.querySelector('#pt-seed').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { pd.seed = parseInt(e.target.value, 10) || 1; }, '修改粒子种子');
      this.app.requestRender(true);
    });
    top.querySelector('#pt-max').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { pd.maxParticles = clamp(parseInt(e.target.value, 10) || 800, 50, 4000); }, '修改粒子上限');
      this.app.requestRender(true);
    });
    top.querySelector('#pt-rest').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { pd.restitution = clamp(parseFloat(e.target.value) || 0, 0, 1); }, '修改碰撞反弹');
      this.app.requestRender(true);
    });
    top.querySelector('#pt-fric').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { pd.friction = clamp(parseFloat(e.target.value) || 0, 0, 1); }, '修改碰撞摩擦');
      this.app.requestRender(true);
    });
    top.querySelector('#pt-sec').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { pd.secondaryCount = clamp(parseInt(e.target.value, 10) || 0, 0, 4); }, '修改次级发射数');
      this.app.requestRender(true);
    });
    top.querySelector('#pt-attr-on').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { pd.attractor.enabled = e.target.checked; }, '切换粒子吸引器');
      this.app.requestRender(true);
    });
    top.querySelector('#pt-floor-on').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => {
        pd.floorPlane = e.target.checked ? { y: 480, halfX: 280, halfZ: 155 } : null;
      }, '切换平面碰撞体');
      this.app.requestRender(true);
    });
    card.appendChild(top);

    card.appendChild(this._createAnimPropWidget(project, comp, layer, pd.gravity, 'particle.gravity', '重力向量', { dim: 3 }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, pd.directionalForce, 'particle.dirForce', '方向风力', { dim: 3 }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, pd.drag, 'particle.drag', '空气阻力', { step: 0.1 }));
    if (pd.attractor?.enabled) {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, pd.attractor.position, 'particle.attrPos', '吸引点位置', { dim: 3 }));
      card.appendChild(this._createAnimPropWidget(project, comp, layer, pd.attractor.strength, 'particle.attrStr', '吸引/排斥力'));
    }
    card.appendChild(this._createAnimPropWidget(project, comp, layer, pd.trailLength, 'particle.trailLen', '三维拖尾节数'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, pd.trailWidth, 'particle.trailW', '拖尾宽度 px', { step: 0.2 }));

    // Multi-Emitters
    const emHdr = document.createElement('div');
    emHdr.className = 'sub-list-hdr';
    emHdr.innerHTML = `
      <span>发射器列表 (${pd.emitters.length})</span>
      <button type="button" class="mini-act-btn" id="btn-add-emitter">+ 添加发射器</button>
    `;
    emHdr.querySelector('#btn-add-emitter').addEventListener('click', () => {
      this.app.history.recordImmediate(project, () => {
        pd.emitters.push({
          id: nextId('em'),
          name: `发射器 ${pd.emitters.length + 1}`,
          enabled: true,
          sourceType: 'point',
          sourceLayerId: '',
          rate: createAnimProp(60),
          initialSpeed: createAnimProp(240),
          spread: createAnimProp(0.7),
          lifetime: createAnimProp(1.1),
          size: createAnimProp(4.2),
          inheritVelocity: 0.6
        });
      }, '添加粒子发射器');
      this.app.requestRender(true);
    });
    card.appendChild(emHdr);

    const geoLayers = comp.layers.filter((l) => ['extrude3d', 'shape', 'text'].includes(l.type));
    pd.emitters.forEach((em, idx) => {
      const box = document.createElement('div');
      box.className = 'sub-item-box';
      box.innerHTML = `
        <div class="sub-item-bar">
          <label class="mini-chk"><input type="checkbox" data-emon="${idx}" ${em.enabled !== false ? 'checked' : ''}> <strong>${this._esc(em.name)}</strong></label>
          <button type="button" class="mini-act-btn" data-emdel="${idx}">✕</button>
        </div>
        <div class="insp-form-row">
          <label>发射源</label>
          <div class="insp-inline-2">
            <select data-emsrc="${idx}">
              <option value="point" ${em.sourceType === 'point' ? 'selected' : ''}>空间点</option>
              <option value="curve" ${em.sourceType === 'curve' ? 'selected' : ''}>路径曲线</option>
              <option value="surface" ${em.sourceType === 'surface' ? 'selected' : ''}>变形三维表面</option>
            </select>
            <select data-emlyr="${idx}">
              <option value="">本层位置</option>
              ${geoLayers.map((gl) => `<option value="${gl.id}" ${em.sourceLayerId === gl.id ? 'selected' : ''}>${this._esc(gl.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      `;
      box.querySelector('[data-emon]').addEventListener('change', (e) => {
        this.app.history.recordImmediate(project, () => { em.enabled = e.target.checked; }, '切换发射器');
        this.app.requestRender(true);
      });
      box.querySelector('[data-emdel]').addEventListener('click', () => {
        if (pd.emitters.length <= 1) return;
        this.app.history.recordImmediate(project, () => { pd.emitters.splice(idx, 1); }, '删除发射器');
        this.app.requestRender(true);
      });
      box.querySelector('[data-emsrc]').addEventListener('change', (e) => {
        this.app.history.recordImmediate(project, () => { em.sourceType = e.target.value; }, '切换粒子发射源类型');
        this.app.requestRender(true);
      });
      box.querySelector('[data-emlyr]').addEventListener('change', (e) => {
        this.app.history.recordImmediate(project, () => { em.sourceLayerId = e.target.value; }, '切换粒子源几何层');
        this.app.requestRender(true);
      });
      box.appendChild(this._createAnimPropWidget(project, comp, layer, em.rate, `emitter.${idx}.rate`, '发射速率 /s'));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, em.initialSpeed, `emitter.${idx}.speed`, '初速度'));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, em.lifetime, `emitter.${idx}.life`, '寿命 s', { step: 0.1 }));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, em.size, `emitter.${idx}.size`, '粒径 px', { step: 0.2 }));
      card.appendChild(box);
    });

    return card;
  }

  _buildPrecompCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const pc = layer.precomp;
    const otherComps = project.comps.filter((c) => c.id !== comp.id);

    const top = document.createElement('div');
    top.innerHTML = `
      <div class="insp-sec-title">预合成引用与时间重映射</div>
      <div class="insp-form-row">
        <label>源合成</label>
        <select id="pc-comp-sel">
          ${otherComps.map((c) => `<option value="${c.id}" ${pc.compId === c.id ? 'selected' : ''}>${this._esc(c.name)}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="btn-secondary-block" id="btn-enter-subcomp">进入此预合成内部编辑</button>
      <div class="insp-toggles-row" style="margin-top:8px">
        <label><input type="checkbox" id="pc-tr-on" ${pc.timeRemapEnabled ? 'checked' : ''}> 启用时间重映射 (变速 / 倒放 / 定格)</label>
      </div>
    `;
    top.querySelector('#pc-comp-sel')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { pc.compId = e.target.value; }, '切换预合成源');
      this.app.requestRender(true);
    });
    top.querySelector('#btn-enter-subcomp')?.addEventListener('click', () => {
      if (pc.compId) this.app.setActiveComp(pc.compId);
    });
    top.querySelector('#pc-tr-on')?.addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => {
        pc.timeRemapEnabled = e.target.checked;
        if (pc.timeRemapEnabled) pc.timeRemap.animated = true;
      }, '切换时间重映射');
      this.app.requestRender(true);
    });
    card.appendChild(top);

    if (pc.timeRemapEnabled) {
      card.appendChild(this._createAnimPropWidget(project, comp, layer, pc.timeRemap, 'precomp.timeRemap', '重映射时刻 (s)', { step: 0.1 }));
    }
    return card;
  }

  _buildPuppetPinsCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const pins = layer.puppetPins || (layer.puppetPins = []);
    const hdr = document.createElement('div');
    hdr.className = 'sub-list-hdr';
    hdr.innerHTML = `
      <span>变形图钉 Puppet Pins (${pins.length})</span>
      <button type="button" class="mini-act-btn" id="btn-add-pin">+ 添加图钉</button>
    `;
    hdr.querySelector('#btn-add-pin').addEventListener('click', () => {
      this.app.history.recordImmediate(project, () => {
        const rx = (pins.length % 2 === 0 ? -45 : 45);
        pins.push({
          id: nextId('pin'),
          name: `图钉 ${pins.length + 1}`,
          enabled: true,
          restPos: [rx, 0],
          position: createAnimProp([rx, 0]),
          rotation: createAnimProp(0),
          scale: createAnimProp([100, 100]),
          stiffness: 1.0
        });
      }, '添加变形图钉');
      this.app.requestRender(true);
    });
    card.appendChild(hdr);

    pins.forEach((pin, idx) => {
      const box = document.createElement('div');
      box.className = 'sub-item-box';
      box.innerHTML = `
        <div class="sub-item-bar">
          <strong>📌 ${this._esc(pin.name)}</strong>
          <button type="button" class="mini-act-btn" data-pindel="${idx}">✕</button>
        </div>
      `;
      box.querySelector('[data-pindel]').addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => { pins.splice(idx, 1); }, '删除变形图钉');
        this.app.requestRender(true);
      });
      box.appendChild(this._createAnimPropWidget(project, comp, layer, pin.position, `pin.${pin.id}.pos`, '图钉位置', { dim: 2 }));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, pin.rotation, `pin.${pin.id}.rot`, '图钉旋转°'));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, pin.scale, `pin.${pin.id}.scale`, '图钉缩放%', { dim: 2 }));
      card.appendChild(box);
    });
    return card;
  }

  _buildMasksCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const masks = layer.masks || (layer.masks = []);

    const hdr = document.createElement('div');
    hdr.className = 'sub-list-hdr';
    hdr.innerHTML = `
      <span>图层蒙版 Masks (${masks.length})</span>
      <div class="mini-btn-group">
        <button type="button" class="mini-act-btn" data-addmask="rect">+矩形</button>
        <button type="button" class="mini-act-btn" data-addmask="ellipse">+椭圆</button>
      </div>
    `;
    hdr.querySelectorAll('[data-addmask]').forEach((b) => {
      b.addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => {
          masks.push(createMask({
            name: `蒙版 ${masks.length + 1}`,
            shapeType: b.dataset.addmask,
            position: layer.type === 'adjustment' ? [comp.width * 0.5, comp.height * 0.5] : [0, 0],
            size: [420, 320],
            feather: 24
          }));
        }, '添加图层蒙版');
        this.app.requestRender(true);
      });
    });
    card.appendChild(hdr);

    masks.forEach((m, idx) => {
      const box = document.createElement('div');
      box.className = 'sub-item-box';
      box.innerHTML = `
        <div class="sub-item-bar">
          <strong>${this._esc(m.name)}</strong>
          <div class="mini-btn-group">
            <select data-mmode="${idx}" class="mini-sel">
              <option value="add" ${m.mode === 'add' ? 'selected' : ''}>相加</option>
              <option value="subtract" ${m.mode === 'subtract' ? 'selected' : ''}>相减</option>
              <option value="intersect" ${m.mode === 'intersect' ? 'selected' : ''}>交集</option>
            </select>
            <label class="mini-chk"><input type="checkbox" data-minv="${idx}" ${m.inverted ? 'checked' : ''}>反转</label>
            <button type="button" class="mini-act-btn" data-mdel="${idx}">✕</button>
          </div>
        </div>
      `;
      box.querySelector('[data-mmode]').addEventListener('change', (e) => {
        this.app.history.recordImmediate(project, () => { m.mode = e.target.value; }, '切换蒙版模式');
        this.app.requestRender(true);
      });
      box.querySelector('[data-minv]').addEventListener('change', (e) => {
        this.app.history.recordImmediate(project, () => { m.inverted = e.target.checked; }, '切换蒙版反转');
        this.app.requestRender(true);
      });
      box.querySelector('[data-mdel]').addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => { masks.splice(idx, 1); }, '删除蒙版');
        this.app.requestRender(true);
      });
      box.appendChild(this._createAnimPropWidget(project, comp, layer, m.position, `mask.${m.id}.pos`, '中心位置', { dim: 2 }));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, m.size, `mask.${m.id}.size`, '蒙版尺寸', { dim: 2 }));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, m.feather, `mask.${m.id}.feather`, '羽化 Feather'));
      box.appendChild(this._createAnimPropWidget(project, comp, layer, m.opacity, `mask.${m.id}.opacity`, '蒙版不透明度%'));
      card.appendChild(box);
    });
    return card;
  }

  _buildEffectsCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const fxs = layer.effects || (layer.effects = []);

    const hdr = document.createElement('div');
    hdr.className = 'sub-list-hdr';
    hdr.innerHTML = `
      <span>GPU 效果栈 (${fxs.length})</span>
      <select id="add-fx-sel" class="mini-sel" aria-label="添加图层效果">
        <option value="">+ 添加效果…</option>
        <option value="gaussianBlur">高斯模糊</option>
        <option value="glow">发光 / 辉光 (Glow)</option>
        <option value="dropShadow">投影 (Drop Shadow)</option>
        <option value="hsl">色相 / 饱和度 / 亮度</option>
      </select>
    `;
    hdr.querySelector('#add-fx-sel').addEventListener('change', (e) => {
      if (!e.target.value) return;
      const type = e.target.value;
      e.target.value = '';
      this.app.history.recordImmediate(project, () => {
        fxs.push(createEffect(type));
      }, '添加 GPU 效果');
      this.app.requestRender(true);
    });
    card.appendChild(hdr);

    const paramLabels = {
      radius: '模糊/扩散半径',
      threshold: '亮度阈值',
      intensity: '发光强度',
      color: '颜色',
      opacity: '不透明度%',
      angle: '投影角度°',
      distance: '投影距离 px',
      softness: '柔和度 px',
      hue: '色相偏移°',
      saturation: '饱和度%',
      lightness: '明度%'
    };

    fxs.forEach((fx, idx) => {
      const box = document.createElement('div');
      box.className = 'sub-item-box';
      box.innerHTML = `
        <div class="sub-item-bar">
          <label class="mini-chk"><input type="checkbox" data-fxon="${idx}" ${fx.enabled !== false ? 'checked' : ''}> <strong>${this._esc(fx.name)}</strong></label>
          <div class="mini-btn-group">
            <button type="button" class="mini-act-btn" data-fxmv="-1" title="上移效果">↑</button>
            <button type="button" class="mini-act-btn" data-fxmv="1" title="下移效果">↓</button>
            <button type="button" class="mini-act-btn" data-fxdel="${idx}" title="移除效果">✕</button>
          </div>
        </div>
      `;
      box.querySelector('[data-fxon]').addEventListener('change', (e) => {
        this.app.history.recordImmediate(project, () => { fx.enabled = e.target.checked; }, '切换效果开关');
        this.app.requestRender(true);
      });
      box.querySelectorAll('[data-fxmv]').forEach((b) => {
        b.addEventListener('click', () => {
          const nxt = idx + parseInt(b.dataset.fxmv, 10);
          if (nxt < 0 || nxt >= fxs.length) return;
          this.app.history.recordImmediate(project, () => {
            const tmp = fxs[idx]; fxs[idx] = fxs[nxt]; fxs[nxt] = tmp;
          }, '调整效果顺序');
          this.app.requestRender(true);
        });
      });
      box.querySelector('[data-fxdel]').addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => { fxs.splice(idx, 1); }, '删除效果');
        this.app.requestRender(true);
      });

      for (const [pk, pObj] of Object.entries(fx.params || {})) {
        const isCol = pk === 'color';
        const step = (pk === 'threshold' || pk === 'intensity') ? 0.05 : 1;
        box.appendChild(this._createAnimPropWidget(project, comp, layer, pObj, `effect.${fx.id}.${pk}`, paramLabels[pk] || pk, { isColor: isCol, step }));
      }
      card.appendChild(box);
    });

    return card;
  }

  _buildAudioCard(project, comp, layer) {
    const card = document.createElement('div');
    card.className = 'insp-card';
    const ad = layer.audioData;

    const top = document.createElement('div');
    top.innerHTML = `
      <div class="insp-sec-title">内置合成音色与重音事件</div>
      <div class="insp-form-row">
        <label>合成音色</label>
        <select id="aud-preset-sel">
          ${Object.entries(AUDIO_PRESET_LABELS).map(([k, lbl]) => `<option value="${k}" ${ad.preset === k ? 'selected' : ''}>${this._esc(lbl)}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="btn-secondary-block" id="btn-aud-preview">♪ 立即试听当前音色参数</button>
    `;
    top.querySelector('#aud-preset-sel').addEventListener('change', (e) => {
      this.app.history.recordImmediate(project, () => { ad.preset = e.target.value; }, '切换音色预设');
      this.app.requestRender(true);
    });
    top.querySelector('#btn-aud-preview').addEventListener('click', () => {
      this.app.soundEngine.unlock();
      const t = this.app.currentTime;
      this.app.soundEngine._triggerSynthVoice(ad.preset, {
        volume: evaluateProp(ad.volume, t, { project, comp, layer }) / 100,
        pitch: evaluateProp(ad.pitch, t, { project, comp, layer }),
        tone: evaluateProp(ad.tone, t, { project, comp, layer }),
        decay: evaluateProp(ad.decay, t, { project, comp, layer }),
        metallic: evaluateProp(ad.metallic, t, { project, comp, layer })
      });
    });
    card.appendChild(top);

    card.appendChild(this._createAnimPropWidget(project, comp, layer, ad.volume, 'audio.volume', '音量 Volume%'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, ad.pitch, 'audio.pitch', '基频音高 Hz'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, ad.tone, 'audio.tone', '滤波明亮度 Hz'));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, ad.decay, 'audio.decay', '衰减时长 s', { step: 0.05 }));
    card.appendChild(this._createAnimPropWidget(project, comp, layer, ad.metallic, 'audio.metallic', '金属泛音度', { step: 0.05 }));

    if (ad.preset !== 'forge_bgm') {
      const evHdr = document.createElement('div');
      evHdr.className = 'sub-list-hdr';
      evHdr.innerHTML = `
        <span>声画同步重音点 (${ad.events?.length || 0})</span>
        <button type="button" class="mini-act-btn" id="btn-add-aud-ev">+ 在当前时刻打点</button>
      `;
      evHdr.querySelector('#btn-add-aud-ev').addEventListener('click', () => {
        this.app.history.recordImmediate(project, () => {
          ad.events = ad.events || [];
          ad.events.push({
            time: Number(this.app.currentTime.toFixed(2)),
            velocity: 1.0,
            pitchMult: 1.0,
            duration: 0.7,
            label: `触发 @${this.app.currentTime.toFixed(2)}s`
          });
          ad.events.sort((a, b) => a.time - b.time);
        }, '添加音效触发点');
        this.app.requestRender(true);
      });
      card.appendChild(evHdr);

      (ad.events || []).forEach((ev, idx) => {
        const row = document.createElement('div');
        row.className = 'aud-ev-row';
        row.innerHTML = `
          <span>${this._esc(ev.label || `事件 ${idx + 1}`)}</span>
          <input type="number" step="0.05" value="${ev.time.toFixed(2)}" data-evt="${idx}" title="触发时间 (秒)">
          <button type="button" class="mini-act-btn" data-evdel="${idx}">✕</button>
        `;
        row.querySelector('[data-evt]').addEventListener('change', (e) => {
          this.app.history.recordImmediate(project, () => {
            ev.time = clamp(parseFloat(e.target.value) || 0, 0, comp.duration);
          }, '调整音效触发时间');
          this.app.requestRender(true);
        });
        row.querySelector('[data-evdel]').addEventListener('click', () => {
          this.app.history.recordImmediate(project, () => { ad.events.splice(idx, 1); }, '删除音效触发点');
          this.app.requestRender(true);
        });
        card.appendChild(row);
      });
    }

    return card;
  }

  _esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
