/**
 * Right-side Context-Sensitive Inspector Panel:
 * - Multi-selection, Empty selection, Layer Transform, Expression Editor,
 *   Text + Text Animator + Convert to Shape, Shape + Reorderable Operators,
 *   3D Solid + PBR Material + Bend/Twist/Puppet Pins, Particle Emitters/Colliders/Trails,
 *   Light/Camera/Field/Precomp/Audio, Masks & Reorderable Effects, plus Selected Node inspection!
 */

import { evaluateProperty } from '../core/expressions.js';
import { setKeyframeAtTime } from '../core/keyframes.js';
import { FONT_CATALOG, isCharSupported } from '../core/fontLoader.js';
import { AUDIO_PRESETS } from '../core/audio.js';
import {
  createEffect,
  createLayer,
  createMask,
  createPuppetPin,
  createShapeOperator,
} from '../core/project.js';
import { buildTextGlyphUnits } from '../core/fontLoader.js';
import { flattenFontCommands } from '../core/geometry2d.js';

export class InspectorController {
  constructor(app, rootEl) {
    this.app = app;
    this.rootEl = rootEl;
    this.openExprKeys = new Set();
    this._suppressRebuild = false;
  }

  render() {
    if (this._suppressRebuild) return;
    const comp = this.app.getActiveComp();
    if (!comp) return;
    const t = comp.currentTime;
    const selIds = this.app.project.selectedLayerIds;
    const selLayers = comp.layers.filter((l) => selIds.includes(l.id));

    if (selLayers.length === 0) {
      // Check if a procedural node is selected
      const g = this.app.nodeEditor?.getActiveGraph?.();
      const selNode = g?.nodes?.find((n) => this.app.project.selectedNodeIds.includes(n.id));
      if (selNode) {
        this._renderNodeInspector(selNode);
        return;
      }
      this.rootEl.innerHTML = `
        <div class="insp-empty">
          <div class="insp-empty-title">未选中图层</div>
          <p class="muted">在画布中点击对象、或在底部时间轴选择图层以编辑属性、关键帧与表达式。</p>
          <div class="insp-comp-summary">
            <div><strong>合成：</strong>${esc(comp.name)}</div>
            <div><strong>尺寸：</strong>${comp.width} × ${comp.height} · ${comp.fps} fps</div>
            <div><strong>时长：</strong>${comp.duration} 秒 · 共 ${comp.layers.length} 个图层</div>
            <div><strong>运动模糊：</strong>${comp.motionBlur?.enabled ? `已启用 (${comp.motionBlur.shutterAngle}°)` : '已关闭'}</div>
          </div>
        </div>`;
      return;
    }

    if (selLayers.length > 1) {
      this._renderMultiInspector(comp, selLayers, t);
      return;
    }

    const layer = selLayers[0];
    this._renderSingleLayer(comp, layer, t);
  }

  _renderNodeInspector(node) {
    const evalRes = this.app.viewport?.lastEval?.nodeEval?.nodeResults?.get(node.id);
    const paramRows = Object.entries(node.params || {})
      .filter(([k, v]) => typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean')
      .map(([k, v]) => {
        if (typeof v === 'number') {
          return `<label class="insp-row"><span>${esc(k)}</span><input type="number" step="0.5" class="insp-num" data-node-param="${esc(k)}" value="${v}"></label>`;
        }
        return `<label class="insp-row"><span>${esc(k)}</span><input type="text" class="insp-txt" data-node-param="${esc(k)}" value="${esc(v)}"></label>`;
      }).join('');

    const summaries = Object.entries(evalRes?.summaries || {}).map(([k, s]) => `<div class="insp-chip-line"><code>${esc(k)}</code>: ${esc(s)}</div>`).join('');

    this.rootEl.innerHTML = `
      <div class="insp-sec">
        <div class="insp-hdr"><span>节点属性 · ${esc(node.title)}</span></div>
        ${paramRows || '<div class="muted">此节点无直接标量参数</div>'}
      </div>
      <div class="insp-sec">
        <div class="insp-hdr"><span>端口实时求值结果</span></div>
        ${evalRes?.error ? `<div class="insp-err">${esc(evalRes.error)}</div>` : (summaries || '<div class="muted">等待求值</div>')}
      </div>
    `;

    this.rootEl.querySelectorAll('[data-node-param]').forEach((inp) => {
      inp.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '修改节点参数');
        const k = inp.dataset.nodeParam;
        node.params[k] = inp.type === 'number' ? Number(inp.value) : inp.value;
        this.app.requestRender();
        this.app.nodeEditor?.render();
      };
    });
  }

  _renderMultiInspector(comp, layers, t) {
    this.rootEl.innerHTML = `
      <div class="insp-sec">
        <div class="insp-hdr"><span>已多选 ${layers.length} 个图层</span></div>
        <div class="insp-multi-list">${layers.map((l) => `<span class="tag">${esc(l.name)}</span>`).join('')}</div>
        <div class="insp-btn-row">
          <button type="button" class="btn-sm" data-mact="precomp">原位预合成 (Ctrl+Shift+C)</button>
          <button type="button" class="btn-sm" data-mact="toggle3d">切换 3D 开关</button>
          <button type="button" class="btn-sm" data-mact="togglemb">切换运动模糊</button>
          <button type="button" class="btn-sm danger" data-mact="del">删除所选</button>
        </div>
      </div>
    `;
    this.rootEl.querySelectorAll('[data-mact]').forEach((b) => {
      b.onclick = () => {
        const act = b.dataset.mact;
        if (act === 'precomp') this.app.precomposeSelected();
        else if (act === 'toggle3d') {
          this.app.history.pushSnapshot(this.app.project, '批量切换 3D');
          const next = !layers[0].is3D;
          layers.forEach((l) => { l.is3D = next; });
          this.app.requestRender(); this.app.updateUI();
        } else if (act === 'togglemb') {
          this.app.history.pushSnapshot(this.app.project, '批量切换运动模糊');
          const next = !layers[0].motionBlur;
          layers.forEach((l) => { l.motionBlur = next; });
          this.app.requestRender(); this.app.updateUI();
        } else if (act === 'del') {
          this.app.deleteSelectedLayers();
        }
      };
    });
  }

  _renderPropRow(comp, layer, path, label, prop, t, kind = 'scalar', opts = {}) {
    if (!prop) return '';
    const val = evaluateProperty(comp, layer, path, prop, t);
    const exprOpen = this.openExprKeys.has(`${layer.id}:${path}`) || prop.expression?.enabled;
    const hasErr = prop.expression?.error;

    let inputsHtml = '';
    if (kind === 'vec3') {
      const a = Array.isArray(val) ? val : [0, 0, 0];
      inputsHtml = `
        <div class="insp-vec">
          <input type="number" step="${opts.step || 1}" data-prop="${path}" data-idx="0" value="${numFmt(a[0])}" aria-label="${label} X">
          <input type="number" step="${opts.step || 1}" data-prop="${path}" data-idx="1" value="${numFmt(a[1])}" aria-label="${label} Y">
          <input type="number" step="${opts.step || 1}" data-prop="${path}" data-idx="2" value="${numFmt(a[2] ?? 0)}" aria-label="${label} Z">
        </div>`;
    } else if (kind === 'vec2') {
      const a = Array.isArray(val) ? val : [0, 0];
      inputsHtml = `
        <div class="insp-vec">
          <input type="number" step="${opts.step || 1}" data-prop="${path}" data-idx="0" value="${numFmt(a[0])}" aria-label="${label} X">
          <input type="number" step="${opts.step || 1}" data-prop="${path}" data-idx="1" value="${numFmt(a[1])}" aria-label="${label} Y">
        </div>`;
    } else if (kind === 'color') {
      inputsHtml = `<input type="color" class="insp-color" data-prop="${path}" value="${esc(String(val || '#ffffff'))}" aria-label="${label}">`;
    } else {
      const numVal = Number(val) || 0;
      const sliderHtml = opts.min !== undefined && opts.max !== undefined
        ? `<input type="range" class="insp-range" min="${opts.min}" max="${opts.max}" step="${opts.step || 0.01}" data-prop-range="${path}" value="${numVal}" aria-label="${label} 滑块">`
        : '';
      inputsHtml = `
        <div class="insp-scalar-wrap">
          ${sliderHtml}
          <input type="number" step="${opts.step || 0.5}" data-prop="${path}" value="${numFmt(numVal)}" aria-label="${label}">
        </div>`;
    }

    return `
      <div class="insp-prop-block">
        <div class="insp-row">
          <div class="insp-lbl-wrap">
            <button type="button" class="tl-sw ${prop.animated ? 'on' : ''}" data-sw="${path}" title="关键帧动画">⏱</button>
            <button type="button" class="tl-kfbtn" data-kf="${path}" title="当前时刻打帧">◆</button>
            <span>${esc(label)}</span>
          </div>
          <div class="insp-val-wrap">
            ${inputsHtml}
            <button type="button" class="tl-expr-tag ${prop.expression?.enabled ? 'on' : ''}" data-expr-btn="${path}" title="展开表达式">=</button>
          </div>
        </div>
        ${exprOpen ? `
          <div class="insp-expr-box">
            <div class="insp-expr-bar">
              <label class="chk"><input type="checkbox" data-expr-en="${path}" ${prop.expression?.enabled ? 'checked' : ''}> 启用表达式</label>
              <div class="insp-expr-snips">
                <button type="button" class="btn-xs" data-snip="${path}" data-code="wiggle(4, 18)">wiggle</button>
                <button type="button" class="btn-xs" data-snip="${path}" data-code='loopOut("pingpong")'>pingpong</button>
                <button type="button" class="btn-xs" data-snip="${path}" data-code="linear(time, 0, 5, value, value + 40)">linear</button>
              </div>
            </div>
            <textarea class="insp-expr-code" data-expr-code="${path}" rows="2" placeholder="输入表达式，如: wiggle(3, 20) 或 thisComp.layer(&quot;主字&quot;).transform.rotation">${esc(prop.expression?.code || '')}</textarea>
            ${hasErr ? `<div class="insp-err">⚠ ${esc(hasErr)}</div>` : ''}
          </div>` : ''}
      </div>`;
  }

  _renderSingleLayer(comp, layer, t) {
    const tr = layer.transform;
    const blendOpts = [
      ['normal', '正常 (Normal)'],
      ['add', '相加 (Add)'],
      ['screen', '滤色 (Screen)'],
      ['multiply', '正片叠底 (Multiply)'],
      ['overlay', '叠加 (Overlay)'],
    ];
    const matteOpts = [
      ['none', '无轨道遮罩'],
      ['alpha', 'Alpha 遮罩 (上方图层)'],
      ['alphaInverted', 'Alpha 反转遮罩'],
      ['luma', '亮度遮罩 (上方图层)'],
      ['lumaInverted', '亮度反转遮罩'],
    ];

    let specificHtml = '';
    if (layer.type === 'text') specificHtml = this._buildTextHtml(comp, layer, t);
    else if (layer.type === 'shape') specificHtml = this._buildShapeHtml(comp, layer, t);
    else if (layer.type === 'mesh3d') specificHtml = this._buildMesh3DHtml(comp, layer, t);
    else if (layer.type === 'particle') specificHtml = this._buildParticleHtml(comp, layer, t);
    else if (layer.type === 'camera') specificHtml = this._buildCameraHtml(comp, layer, t);
    else if (layer.type === 'light') specificHtml = this._buildLightHtml(comp, layer, t);
    else if (layer.type === 'field') specificHtml = this._buildFieldHtml(comp, layer, t);
    else if (layer.type === 'precomp') specificHtml = this._buildPrecompHtml(comp, layer, t);
    else if (layer.type === 'audio') specificHtml = this._buildAudioHtml(comp, layer);

    const masksHtml = this._buildMasksHtml(comp, layer, t);
    const effectsHtml = this._buildEffectsHtml(comp, layer, t);

    this.rootEl.innerHTML = `
      <div class="insp-sec">
        <div class="insp-layer-top">
          <input type="text" class="insp-layer-name" data-layer-field="name" value="${esc(layer.name)}" aria-label="图层名称">
          <button type="button" class="btn-xs" data-lact="dup" title="复制图层 (Ctrl+D)">复制</button>
          <button type="button" class="btn-xs danger" data-lact="del" title="删除图层">删除</button>
        </div>
        <div class="insp-layer-flags">
          <label class="chk"><input type="checkbox" data-layer-chk="is3D" ${layer.is3D ? 'checked' : ''}> 3D图层</label>
          <label class="chk"><input type="checkbox" data-layer-chk="motionBlur" ${layer.motionBlur ? 'checked' : ''}> 运动模糊</label>
          <label class="chk"><input type="checkbox" data-layer-chk="visible" ${layer.visible !== false ? 'checked' : ''}> 可见</label>
        </div>
        <div class="insp-row">
          <span>混合模式</span>
          <select class="insp-sel" data-layer-sel="blendMode">${blendOpts.map(([k, n]) => `<option value="${k}" ${layer.blendMode === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </div>
        <div class="insp-row">
          <span>轨道遮罩</span>
          <select class="insp-sel" data-layer-sel="trackMatte">${matteOpts.map(([k, n]) => `<option value="${k}" ${layer.trackMatte === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        </div>
        <div class="insp-row">
          <span>入点 / 出点 (秒)</span>
          <div class="insp-vec">
            <input type="number" step="0.1" data-layer-num="inPoint" value="${numFmt(layer.inPoint ?? 0)}" aria-label="入点">
            <input type="number" step="0.1" data-layer-num="outPoint" value="${numFmt(layer.outPoint ?? comp.duration)}" aria-label="出点">
          </div>
        </div>
      </div>

      <div class="insp-sec">
        <div class="insp-hdr"><span>变换 (Transform)</span></div>
        ${this._renderPropRow(comp, layer, 'transform.anchor', '锚点', tr.anchor, t, layer.is3D ? 'vec3' : 'vec2')}
        ${this._renderPropRow(comp, layer, 'transform.position', '位置', tr.position, t, layer.is3D ? 'vec3' : 'vec2')}
        ${this._renderPropRow(comp, layer, 'transform.scale', '缩放 %', tr.scale, t, layer.is3D ? 'vec3' : 'vec2')}
        ${this._renderPropRow(comp, layer, 'transform.rotation', '旋转 °', tr.rotation, t, layer.is3D ? 'vec3' : 'vec3')}
        ${this._renderPropRow(comp, layer, 'transform.opacity', '不透明度', tr.opacity, t, 'scalar', { min: 0, max: 100, step: 1 })}
      </div>

      ${specificHtml}
      ${masksHtml}
      ${effectsHtml}
    `;

    this._bindInspectorEvents(comp, layer, t);
  }

  _buildTextHtml(comp, layer, t) {
    const txt = layer.text;
    const unsupported = Array.from(txt.content || '').filter((c) => !/\s/.test(c) && !isCharSupported(txt.fontId || 'serif-cjk', c));
    const anim = txt.animator || {};
    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>文字与字形 (Text)</span><button type="button" class="btn-xs" data-tact="to-shape">转为形状轮廓</button></div>
        <textarea class="insp-textarea" data-text-field="content" rows="2" aria-label="文字内容">${esc(txt.content || '')}</textarea>
        ${unsupported.length ? `<div class="insp-warn">字库暂缺字符: ${esc(unsupported.join(' '))} (已回退方框)</div>` : `<div class="muted small">字库范围：GB2312 6,763 简体汉字 + 扩展铸造字 + ASCII</div>`}
        <div class="insp-row">
          <span>字体</span>
          <select class="insp-sel" data-text-sel="fontId">${FONT_CATALOG.map((f) => `<option value="${f.id}" ${txt.fontId === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
        </div>
        ${this._renderPropRow(comp, layer, 'text.fontSize', '字号', txt.fontSize, t, 'scalar', { min: 20, max: 800, step: 2 })}
        ${this._renderPropRow(comp, layer, 'text.tracking', '字距', txt.tracking, t, 'scalar', { min: -80, max: 200, step: 1 })}
        <div class="insp-row">
          <span>对齐与行距</span>
          <div class="insp-vec">
            <select class="insp-sel" data-text-sel="align">
              <option value="left" ${txt.align === 'left' ? 'selected' : ''}>左对齐</option>
              <option value="center" ${txt.align === 'center' ? 'selected' : ''}>居中</option>
              <option value="right" ${txt.align === 'right' ? 'selected' : ''}>右对齐</option>
            </select>
            <input type="number" step="0.05" data-text-num="lineHeight" value="${txt.lineHeight || 1.25}" aria-label="行距">
          </div>
        </div>
        <div class="insp-row">
          <span>填充 / 描边</span>
          <div class="insp-vec">
            <input type="color" class="insp-color" data-text-field="fillColor" value="${esc(txt.fillColor || '#ffffff')}">
            <input type="color" class="insp-color" data-text-field="strokeColor" value="${esc(txt.strokeColor || '#000000')}">
            <input type="number" step="0.5" min="0" data-text-num="strokeWidth" value="${txt.strokeWidth || 0}" aria-label="描边宽度">
          </div>
        </div>
        <div class="insp-subhdr">
          <label class="chk"><input type="checkbox" data-text-anim="enabled" ${anim.enabled ? 'checked' : ''}> 启用文字动画器</label>
          <select class="insp-sel-xs" data-text-anim-sel="unit">
            <option value="char" ${anim.unit === 'char' ? 'selected' : ''}>按字</option>
            <option value="word" ${anim.unit === 'word' ? 'selected' : ''}>按词</option>
            <option value="line" ${anim.unit === 'line' ? 'selected' : ''}>按行</option>
          </select>
        </div>
        ${anim.enabled ? `
          ${this._renderPropRow(comp, layer, 'text.animator.start', '范围起点 %', anim.start, t, 'scalar', { min: 0, max: 100, step: 1 })}
          ${this._renderPropRow(comp, layer, 'text.animator.end', '范围终点 %', anim.end, t, 'scalar', { min: 0, max: 100, step: 1 })}
          ${this._renderPropRow(comp, layer, 'text.animator.offset', '偏移 %', anim.offset, t, 'scalar', { min: -100, max: 100, step: 1 })}
          ${this._renderPropRow(comp, layer, 'text.animator.position', '字符位移', anim.position, t, 'vec2')}
          ${this._renderPropRow(comp, layer, 'text.animator.rotation', '字符旋转', anim.rotation, t, 'scalar')}
          ${this._renderPropRow(comp, layer, 'text.animator.opacity', '字符不透明', anim.opacity, t, 'scalar', { min: 0, max: 100, step: 1 })}
        ` : ''}
      </div>`;
  }

  _buildShapeHtml(comp, layer, t) {
    const sh = layer.shape;
    const opsHtml = (sh.operators || []).map((op, idx) => {
      let body = '';
      if (op.type === 'trim') {
        body = `
          ${this._renderPropRow(comp, layer, `shape.op.${op.id}.start`, '起点 %', op.start, t, 'scalar', { min: 0, max: 100, step: 0.5 })}
          ${this._renderPropRow(comp, layer, `shape.op.${op.id}.end`, '终点 %', op.end, t, 'scalar', { min: 0, max: 100, step: 0.5 })}
          ${this._renderPropRow(comp, layer, `shape.op.${op.id}.offset`, '偏移 °', op.offset, t, 'scalar')}
          <div class="insp-row"><span>模式</span><select class="insp-sel" data-op-prop="${op.id}:mode"><option value="sequential" ${op.mode === 'sequential' ? 'selected' : ''}>按轮廓顺序</option><option value="simultaneous" ${op.mode === 'simultaneous' ? 'selected' : ''}>同时修剪</option></select></div>`;
      } else if (op.type === 'repeater') {
        body = `
          ${this._renderPropRow(comp, layer, `shape.op.${op.id}.copies`, '副本数', op.copies, t, 'scalar', { min: 1, max: 32, step: 1 })}
          ${this._renderPropRow(comp, layer, `shape.op.${op.id}.position`, '位移步长', op.position, t, 'vec2')}
          ${this._renderPropRow(comp, layer, `shape.op.${op.id}.rotation`, '旋转步长', op.rotation, t, 'scalar')}
          ${this._renderPropRow(comp, layer, `shape.op.${op.id}.scale`, '缩放步长', op.scale, t, 'vec2')}`;
      } else if (op.type === 'boolean') {
        const targets = comp.layers.filter((l) => l.id !== layer.id && (l.type === 'shape' || l.type === 'text'));
        body = `
          <div class="insp-row"><span>运算</span><select class="insp-sel" data-op-prop="${op.id}:mode">
            <option value="union" ${op.mode === 'union' ? 'selected' : ''}>并集 (Union)</option>
            <option value="subtract" ${op.mode === 'subtract' ? 'selected' : ''}>差集 (Subtract)</option>
            <option value="intersect" ${op.mode === 'intersect' ? 'selected' : ''}>交集 (Intersect)</option>
          </select></div>
          <div class="insp-row"><span>目标图形</span><select class="insp-sel" data-op-prop="${op.id}:targetLayerId">
            <option value="">选择目标图层...</option>
            ${targets.map((tl) => `<option value="${tl.id}" ${op.targetLayerId === tl.id ? 'selected' : ''}>${esc(tl.name)}</option>`).join('')}
          </select></div>`;
      }
      return `
        <div class="insp-subcard">
          <div class="insp-subhdr">
            <span>${idx + 1}. ${esc(op.name)}</span>
            <div>
              <button type="button" class="btn-xs" data-op-move="${idx}:-1">↑</button>
              <button type="button" class="btn-xs" data-op-move="${idx}:1">↓</button>
              <button type="button" class="btn-xs danger" data-op-del="${idx}">×</button>
            </div>
          </div>
          ${body}
        </div>`;
    }).join('');

    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>矢量图形与操作栈</span></div>
        <div class="insp-row">
          <label class="chk"><input type="checkbox" data-shape-chk="fillEnabled" ${sh.fillEnabled !== false ? 'checked' : ''}> 填充</label>
          ${this._renderPropRow(comp, layer, 'shape.fillColor', '填充色', sh.fillColor, t, 'color')}
        </div>
        <div class="insp-row">
          <label class="chk"><input type="checkbox" data-shape-chk="strokeEnabled" ${sh.strokeEnabled ? 'checked' : ''}> 描边</label>
          ${this._renderPropRow(comp, layer, 'shape.strokeColor', '描边色', sh.strokeColor, t, 'color')}
        </div>
        ${this._renderPropRow(comp, layer, 'shape.strokeWidth', '描边宽度', sh.strokeWidth, t, 'scalar', { min: 0.5, max: 60, step: 0.5 })}
        ${this._renderPropRow(comp, layer, 'shape.path', '路径关键帧 (形变)', sh.path, t, 'scalar')}
        <div class="insp-btn-row">
          <button type="button" class="btn-xs" data-op-add="trim">+ 修剪路径</button>
          <button type="button" class="btn-xs" data-op-add="repeater">+ 重复器</button>
          <button type="button" class="btn-xs" data-op-add="boolean">+ 布尔运算</button>
        </div>
        ${opsHtml}
      </div>`;
  }

  _buildMesh3DHtml(comp, layer, t) {
    const m = layer.mesh3d;
    const sources = comp.layers.filter((l) => l.id !== layer.id && (l.type === 'text' || l.type === 'shape'));
    const nodeOuts = (comp.nodeGraph?.nodes || []).filter((n) => n.type === 'outputGeo');
    const pinsHtml = (m.pins || []).map((pin, idx) => `
      <div class="insp-subcard">
        <div class="insp-subhdr">
          <span>图钉 · ${esc(pin.name)}</span>
          <button type="button" class="btn-xs danger" data-pin-del="${idx}">删除</button>
        </div>
        ${this._renderPropRow(comp, layer, `pin.${pin.id}.pos`, '目标位置', pin.pos, t, 'vec3')}
        ${this._renderPropRow(comp, layer, `pin.${pin.id}.rotation`, '旋转 °', pin.rotation, t, 'scalar')}
        ${this._renderPropRow(comp, layer, `pin.${pin.id}.scale`, '缩放 %', pin.scale, t, 'scalar')}
      </div>`).join('');

    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>三维挤出与变形 (3D Solid)</span></div>
        <div class="insp-row">
          <span>几何来源</span>
          <select class="insp-sel" data-m3d-sel="sourceType">
            <option value="node" ${m.sourceType === 'node' ? 'selected' : ''}>程序节点输出</option>
            <option value="layer" ${m.sourceType === 'layer' ? 'selected' : ''}>图层轮廓</option>
            <option value="inline" ${m.sourceType === 'inline' ? 'selected' : ''}>内置几何体</option>
          </select>
        </div>
        ${m.sourceType === 'layer' ? `
          <div class="insp-row"><span>引用图层</span><select class="insp-sel" data-m3d-sel="sourceLayerId">
            <option value="">选择文字/形状...</option>
            ${sources.map((s) => `<option value="${s.id}" ${m.sourceLayerId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select></div>` : ''}
        ${m.sourceType === 'node' ? `
          <div class="insp-row"><span>节点输出</span><select class="insp-sel" data-m3d-sel="sourceNodeOutputId">
            ${nodeOuts.map((n) => `<option value="${esc(n.params.outputId)}" ${m.sourceNodeOutputId === n.params.outputId ? 'selected' : ''}>${esc(n.title)}</option>`).join('')}
          </select></div>` : ''}
        ${this._renderPropRow(comp, layer, 'extrude.depth', '挤出深度', m.extrude.depth, t, 'scalar', { min: 1, max: 300, step: 1 })}
        ${this._renderPropRow(comp, layer, 'extrude.bevelWidth', '倒角宽度', m.extrude.bevelWidth, t, 'scalar', { min: 0, max: 20, step: 0.2 })}
        ${this._renderPropRow(comp, layer, 'extrude.bevelDepth', '倒角深度', m.extrude.bevelDepth, t, 'scalar', { min: 0, max: 25, step: 0.2 })}
        ${this._renderPropRow(comp, layer, 'extrude.bendAngle', '弯曲角 °', m.extrude.bendAngle, t, 'scalar', { min: -120, max: 120, step: 1 })}
        ${this._renderPropRow(comp, layer, 'extrude.twistAngle', '扭转角 °', m.extrude.twistAngle, t, 'scalar', { min: -180, max: 180, step: 1 })}
        <div class="insp-layer-flags">
          <label class="chk"><input type="checkbox" data-m3d-chk="castShadows" ${m.castShadows !== false ? 'checked' : ''}> 投射阴影</label>
          <label class="chk"><input type="checkbox" data-m3d-chk="receiveShadows" ${m.receiveShadows !== false ? 'checked' : ''}> 接收阴影</label>
          <label class="chk"><input type="checkbox" data-m3d-chk="receiveFields" ${m.receiveFields !== false ? 'checked' : ''}> 响应空间场</label>
        </div>
        <div class="insp-hdr"><span>PBR 材质与自发光</span></div>
        ${this._renderPropRow(comp, layer, 'material.baseColor', '基础色', m.material.baseColor, t, 'color')}
        ${this._renderPropRow(comp, layer, 'material.metallic', '金属度', m.material.metallic, t, 'scalar', { min: 0, max: 1, step: 0.02 })}
        ${this._renderPropRow(comp, layer, 'material.roughness', '粗糙度', m.material.roughness, t, 'scalar', { min: 0.04, max: 1, step: 0.02 })}
        ${this._renderPropRow(comp, layer, 'material.emissiveColor', '自发光色', m.material.emissiveColor, t, 'color')}
        ${this._renderPropRow(comp, layer, 'material.emissiveIntensity', '发光强度', m.material.emissiveIntensity, t, 'scalar', { min: 0, max: 5, step: 0.05 })}
        ${this._renderPropRow(comp, layer, 'material.opacity', '材质不透明', m.material.opacity, t, 'scalar', { min: 0, max: 1, step: 0.02 })}
        <div class="insp-hdr"><span>变形图钉 (Puppet Pins)</span><button type="button" class="btn-xs" data-pin-add="1">+ 添加图钉</button></div>
        ${pinsHtml}
      </div>`;
  }

  _buildParticleHtml(comp, layer, t) {
    const p = layer.particles;
    const meshTargets = comp.layers.filter((l) => l.type === 'mesh3d' || l.type === 'shape' || l.type === 'text');
    const emittersHtml = (p.emitters || []).map((em, idx) => `
      <div class="insp-subcard">
        <div class="insp-subhdr"><span>发射器 · ${esc(em.name)}</span></div>
        <div class="insp-row"><span>发射源类型</span>
          <select class="insp-sel" data-em="${idx}:sourceType">
            <option value="point" ${em.sourceType === 'point' ? 'selected' : ''}>点发射</option>
            <option value="curve" ${em.sourceType === 'curve' ? 'selected' : ''}>曲线轮廓发射</option>
            <option value="surface" ${em.sourceType === 'surface' ? 'selected' : ''}>变形几何表面</option>
          </select>
        </div>
        <div class="insp-row"><span>关联几何图层</span>
          <select class="insp-sel" data-em="${idx}:sourceLayerId">
            <option value="">自身位置</option>
            ${meshTargets.map((mt) => `<option value="${mt.id}" ${em.sourceLayerId === mt.id ? 'selected' : ''}>${esc(mt.name)}</option>`).join('')}
          </select>
        </div>
        ${em.rateProp ? this._renderPropRow(comp, layer, `emitter.${em.id}.rate`, '发射速率 /秒', em.rateProp, t, 'scalar', { min: 0, max: 2000, step: 10 }) : `
          <label class="insp-row"><span>发射速率</span><input type="number" class="insp-num" data-em-num="${idx}:rate" value="${em.rate}"></label>`}
        <label class="insp-row"><span>初速度</span><input type="number" class="insp-num" data-em-num="${idx}:speed" value="${em.speed}"></label>
        <label class="insp-row"><span>寿命 (秒)</span><input type="number" step="0.1" class="insp-num" data-em-num="${idx}:life" value="${em.life}"></label>
        <label class="insp-row"><span>阻力</span><input type="number" step="0.1" class="insp-num" data-em-num="${idx}:drag" value="${em.drag}"></label>
        <div class="insp-row"><span>寿命颜色</span>
          <div class="insp-vec">
            <input type="color" class="insp-color" data-em-col="${idx}:colorStart" value="${esc(em.colorStart || '#fff5c0')}">
            <input type="color" class="insp-color" data-em-col="${idx}:colorEnd" value="${esc(em.colorEnd || '#ff3b00')}">
          </div>
        </div>
      </div>`).join('');

    const collidersHtml = (p.colliders || []).map((c, idx) => `
      <div class="insp-subcard">
        <div class="insp-subhdr">
          <label class="chk"><input type="checkbox" data-col-chk="${idx}:enabled" ${c.enabled !== false ? 'checked' : ''}> ${esc(c.name)} (${c.type === 'mesh' ? '网格' : '平面'})</label>
        </div>
        <div class="insp-row">
          <span>反弹 / 摩擦</span>
          <div class="insp-vec">
            <input type="number" step="0.05" data-col-num="${idx}:bounce" value="${c.bounce ?? 0.55}">
            <input type="number" step="0.05" data-col-num="${idx}:friction" value="${c.friction ?? 0.25}">
          </div>
        </div>
      </div>`).join('');

    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>粒子系统 (Particles & Collisions)</span></div>
        <label class="insp-row"><span>随机种子</span><input type="number" class="insp-num" data-p-num="seed" value="${p.seed}"></label>
        <div class="insp-row"><span>重力 Y</span><input type="number" class="insp-num" data-p-grav="1" value="${p.forces?.gravity?.[1] ?? -450}"></div>
        <div class="insp-row"><span>空间场影响</span><input type="number" step="0.1" class="insp-num" data-p-force="fieldStrength" value="${p.forces?.fieldStrength ?? 1}"></div>
        ${emittersHtml}
        ${collidersHtml}
        <div class="insp-subcard">
          <div class="insp-subhdr"><label class="chk"><input type="checkbox" data-trail-chk="enabled" ${p.trail?.enabled ? 'checked' : ''}> 启用粒子轨迹拖尾</label></div>
          <div class="insp-row"><span>长度 / 宽度</span>
            <div class="insp-vec">
              <input type="number" data-trail-num="length" value="${p.trail?.length ?? 12}">
              <input type="number" step="0.2" data-trail-num="width" value="${p.trail?.width ?? 3}">
            </div>
          </div>
        </div>
      </div>`;
  }

  _buildCameraHtml(comp, layer, t) {
    const c = layer.camera;
    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>三维摄像机与景深</span></div>
        ${this._renderPropRow(comp, layer, 'camera.position', '摄像机位置', c.position, t, 'vec3')}
        ${this._renderPropRow(comp, layer, 'camera.target', '注视目标点', c.target, t, 'vec3')}
        ${this._renderPropRow(comp, layer, 'camera.fov', '视角 FOV °', c.fov, t, 'scalar', { min: 15, max: 110, step: 0.5 })}
        ${this._renderPropRow(comp, layer, 'camera.focusDistance', '对焦距离', c.focusDistance, t, 'scalar', { min: 100, max: 4000, step: 10 })}
        ${this._renderPropRow(comp, layer, 'camera.aperture', '景深光圈', c.aperture, t, 'scalar', { min: 0, max: 30, step: 0.5 })}
      </div>`;
  }

  _buildLightHtml(comp, layer, t) {
    const lt = layer.light;
    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>灯光 (Light)</span></div>
        <div class="insp-row"><span>类型</span>
          <select class="insp-sel" data-lt-sel="lightType">
            <option value="parallel" ${lt.lightType === 'parallel' ? 'selected' : ''}>平行光 (Parallel)</option>
            <option value="point" ${lt.lightType === 'point' ? 'selected' : ''}>点光源 (Point)</option>
          </select>
        </div>
        <label class="chk"><input type="checkbox" data-lt-chk="castShadows" ${lt.castShadows !== false ? 'checked' : ''}> 投射真实几何阴影</label>
        ${this._renderPropRow(comp, layer, 'light.color', '光色', lt.color, t, 'color')}
        ${this._renderPropRow(comp, layer, 'light.intensity', '光强', lt.intensity, t, 'scalar', { min: 0, max: 10, step: 0.1 })}
        ${this._renderPropRow(comp, layer, 'light.position', '光源位置', lt.position, t, 'vec3')}
        ${this._renderPropRow(comp, layer, 'light.target', '目标方向点', lt.target, t, 'vec3')}
      </div>`;
  }

  _buildFieldHtml(comp, layer, t) {
    const f = layer.field;
    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>空间场 (Spatial Field)</span></div>
        <div class="insp-row"><span>场类型</span>
          <select class="insp-sel" data-fld-sel="fieldType">
            <option value="falloff" ${f.fieldType === 'falloff' ? 'selected' : ''}>距离衰减场</option>
            <option value="noise" ${f.fieldType === 'noise' ? 'selected' : ''}>三维噪声场</option>
            <option value="vortex" ${f.fieldType === 'vortex' ? 'selected' : ''}>旋涡场</option>
          </select>
        </div>
        <div class="insp-row"><span>混合方式</span>
          <select class="insp-sel" data-fld-sel="blendMode">
            <option value="add" ${f.blendMode === 'add' ? 'selected' : ''}>叠加 (Add)</option>
            <option value="max" ${f.blendMode === 'max' ? 'selected' : ''}>最大值 (Max)</option>
            <option value="multiply" ${f.blendMode === 'multiply' ? 'selected' : ''}>正片叠底 (Multiply)</option>
          </select>
        </div>
        ${this._renderPropRow(comp, layer, 'field.strength', '场强度', f.strength, t, 'scalar', { min: -100, max: 150, step: 1 })}
        ${this._renderPropRow(comp, layer, 'field.radius', '影响半径', f.radius, t, 'scalar', { min: 20, max: 900, step: 5 })}
        ${this._renderPropRow(comp, layer, 'field.frequency', '噪声频率', f.frequency, t, 'scalar', { min: 0.002, max: 0.1, step: 0.002 })}
      </div>`;
  }

  _buildPrecompHtml(comp, layer, t) {
    const pc = layer.precomp;
    const comps = this.app.project.comps.filter((c) => c.id !== comp.id);
    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>预合成与时间重映射</span></div>
        <div class="insp-row"><span>引用合成</span>
          <select class="insp-sel" data-pc-sel="compId">
            ${comps.map((c) => `<option value="${c.id}" ${pc.compId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        ${this._renderPropRow(comp, layer, 'precomp.timeRemap', '时间重映射 (秒)', pc.timeRemap, t, 'scalar', { min: 0, max: 30, step: 0.05 })}
      </div>`;
  }

  _buildAudioHtml(comp, layer) {
    const a = layer.audio;
    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>内置音色合成器 (Audio)</span></div>
        <div class="insp-row"><span>音色乐器</span>
          <select class="insp-sel" data-aud-sel="preset">
            ${AUDIO_PRESETS.map((p) => `<option value="${p.id}" ${a.preset === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          </select>
        </div>
        <label class="insp-row"><span>基准音高 (Hz)</span><input type="number" class="insp-num" data-aud-num="pitchHz" value="${a.pitchHz}"></label>
        <label class="insp-row"><span>音量增益</span><input type="number" step="0.05" min="0" max="1.5" class="insp-num" data-aud-num="gain" value="${a.gain}"></label>
        <label class="insp-row"><span>单音时长 (秒)</span><input type="number" step="0.1" min="0.1" class="insp-num" data-aud-num="noteDuration" value="${a.noteDuration}"></label>
        <label class="insp-row"><span>触发时刻 (秒, 逗号分隔)</span><input type="text" class="insp-txt" data-aud-trigs="1" value="${esc((a.triggers || []).join(', '))}"></label>
        <label class="chk"><input type="checkbox" data-aud-chk="muted" ${a.muted ? 'checked' : ''}> 静音此音轨</label>
      </div>`;
  }

  _buildMasksHtml(comp, layer, t) {
    const masks = layer.masks || [];
    return `
      <div class="insp-sec">
        <div class="insp-hdr">
          <span>蒙版 (Masks)</span>
          <div>
            <button type="button" class="btn-xs" data-msk-add="ellipse">+ 椭圆</button>
            <button type="button" class="btn-xs" data-msk-add="rect">+ 矩形</button>
          </div>
        </div>
        ${masks.map((m, idx) => `
          <div class="insp-subcard">
            <div class="insp-subhdr">
              <label class="chk"><input type="checkbox" data-msk-inv="${idx}" ${m.inverted ? 'checked' : ''}> ${esc(m.name)} (反转)</label>
              <button type="button" class="btn-xs danger" data-msk-del="${idx}">×</button>
            </div>
            ${this._renderPropRow(comp, layer, `mask.${m.id}.feather`, '羽化 px', m.feather, t, 'scalar', { min: 0, max: 200, step: 1 })}
            ${this._renderPropRow(comp, layer, `mask.${m.id}.opacity`, '蒙版不透明', m.opacity, t, 'scalar', { min: 0, max: 100, step: 1 })}
          </div>`).join('')}
      </div>`;
  }

  _buildEffectsHtml(comp, layer, t) {
    const effects = layer.effects || [];
    return `
      <div class="insp-sec">
        <div class="insp-hdr"><span>效果栈 (Effects)</span></div>
        <div class="insp-btn-row">
          <button type="button" class="btn-xs" data-fx-add="blur">+ 高斯模糊</button>
          <button type="button" class="btn-xs" data-fx-add="glow">+ 发光</button>
          <button type="button" class="btn-xs" data-fx-add="dropShadow">+ 投影</button>
          <button type="button" class="btn-xs" data-fx-add="hsl">+ HSL</button>
        </div>
        ${effects.map((fx, idx) => `
          <div class="insp-subcard">
            <div class="insp-subhdr">
              <label class="chk"><input type="checkbox" data-fx-en="${idx}" ${fx.enabled !== false ? 'checked' : ''}> ${esc(fx.name)}</label>
              <div>
                <button type="button" class="btn-xs" data-fx-move="${idx}:-1">↑</button>
                <button type="button" class="btn-xs" data-fx-move="${idx}:1">↓</button>
                <button type="button" class="btn-xs danger" data-fx-del="${idx}">×</button>
              </div>
            </div>
            ${Object.entries(fx.params || {}).map(([pk, pObj]) =>
              this._renderPropRow(comp, layer, `effect.${fx.id}.${pk}`, FX_LABELS[pk] || pk, pObj, t, pk === 'color' ? 'color' : 'scalar')
            ).join('')}
          </div>`).join('')}
      </div>`;
  }

  _resolvePropObj(layer, path) {
    if (path.startsWith('transform.')) return layer.transform[path.slice(10)];
    if (path.startsWith('text.animator.')) return layer.text?.animator?.[path.slice(14)];
    if (path.startsWith('text.')) return layer.text?.[path.slice(5)];
    if (path.startsWith('shape.op.')) {
      const [, , opId, key] = path.split('.');
      return layer.shape?.operators?.find((o) => o.id === opId)?.[key];
    }
    if (path.startsWith('shape.')) return layer.shape?.[path.slice(6)];
    if (path.startsWith('extrude.')) return layer.mesh3d?.extrude?.[path.slice(8)];
    if (path.startsWith('material.')) return layer.mesh3d?.material?.[path.slice(9)];
    if (path.startsWith('pin.')) {
      const [, pinId, key] = path.split('.');
      return layer.mesh3d?.pins?.find((p) => p.id === pinId)?.[key];
    }
    if (path.startsWith('emitter.')) {
      const [, emId, key] = path.split('.');
      return layer.particles?.emitters?.find((e) => e.id === emId)?.[`${key}Prop`];
    }
    if (path.startsWith('camera.')) return layer.camera?.[path.slice(7)];
    if (path.startsWith('light.')) return layer.light?.[path.slice(6)];
    if (path.startsWith('field.')) return layer.field?.[path.slice(6)];
    if (path.startsWith('precomp.')) return layer.precomp?.[path.slice(8)];
    if (path.startsWith('mask.')) {
      const [, mId, key] = path.split('.');
      return layer.masks?.find((m) => m.id === mId)?.[key];
    }
    if (path.startsWith('effect.')) {
      const [, fxId, key] = path.split('.');
      return layer.effects?.find((f) => f.id === fxId)?.params?.[key];
    }
    return null;
  }

  _bindInspectorEvents(comp, layer, t) {
    // Property number / color / range edits
    const commitPropVal = (path, val) => {
      const pObj = this._resolvePropObj(layer, path);
      if (!pObj) return;
      if (pObj.animated) setKeyframeAtTime(pObj, comp.currentTime, val);
      else pObj.value = val;
      this.app.requestRender();
      this.app.timeline?.drawCanvas();
    };

    this.rootEl.querySelectorAll('[data-prop]').forEach((inp) => {
      const path = inp.dataset.prop;
      const idx = inp.dataset.idx !== undefined ? Number(inp.dataset.idx) : -1;
      inp.onfocus = () => this.app.history.beginAction(this.app.project);
      inp.oninput = () => {
        const pObj = this._resolvePropObj(layer, path);
        if (!pObj) return;
        let val;
        if (idx >= 0) {
          const cur = evaluateProperty(comp, layer, path, pObj, comp.currentTime);
          val = Array.isArray(cur) ? [...cur] : [0, 0, 0];
          val[idx] = Number(inp.value) || 0;
        } else if (inp.type === 'color') {
          val = inp.value;
        } else {
          val = Number(inp.value) || 0;
          const rng = this.rootEl.querySelector(`[data-prop-range="${path}"]`);
          if (rng) rng.value = val;
        }
        this._suppressRebuild = true;
        commitPropVal(path, val);
        this._suppressRebuild = false;
      };
      inp.onchange = () => {
        this.app.history.commitAction(this.app.project, '修改属性');
      };
    });

    this.rootEl.querySelectorAll('[data-prop-range]').forEach((rng) => {
      const path = rng.dataset.propRange;
      rng.onpointerdown = () => this.app.history.beginAction(this.app.project);
      rng.oninput = () => {
        const val = Number(rng.value);
        const num = this.rootEl.querySelector(`[data-prop="${path}"]`);
        if (num) num.value = numFmt(val);
        this._suppressRebuild = true;
        commitPropVal(path, val);
        this._suppressRebuild = false;
      };
      rng.onchange = () => this.app.history.commitAction(this.app.project, '滑动调节属性');
    });

    // Stopwatches, keyframes, expressions
    this.rootEl.querySelectorAll('[data-sw]').forEach((btn) => {
      btn.onclick = () => {
        const path = btn.dataset.sw;
        const pObj = this._resolvePropObj(layer, path);
        if (!pObj) return;
        this.app.history.pushSnapshot(this.app.project, '切换关键帧');
        pObj.animated = !pObj.animated;
        if (pObj.animated && pObj.keyframes.length === 0) {
          setKeyframeAtTime(pObj, comp.currentTime, evaluateProperty(comp, layer, path, pObj, comp.currentTime));
        }
        this.app.requestRender(); this.app.updateUI();
      };
    });
    this.rootEl.querySelectorAll('[data-kf]').forEach((btn) => {
      btn.onclick = () => {
        const path = btn.dataset.kf;
        const pObj = this._resolvePropObj(layer, path);
        if (!pObj) return;
        this.app.history.pushSnapshot(this.app.project, '打关键帧');
        setKeyframeAtTime(pObj, comp.currentTime, evaluateProperty(comp, layer, path, pObj, comp.currentTime));
        this.app.requestRender(); this.app.updateUI();
      };
    });
    this.rootEl.querySelectorAll('[data-expr-btn]').forEach((btn) => {
      btn.onclick = () => {
        const key = `${layer.id}:${btn.dataset.exprBtn}`;
        if (this.openExprKeys.has(key)) this.openExprKeys.delete(key);
        else this.openExprKeys.add(key);
        this.render();
      };
    });
    this.rootEl.querySelectorAll('[data-expr-en]').forEach((chk) => {
      chk.onchange = () => {
        const pObj = this._resolvePropObj(layer, chk.dataset.exprEn);
        if (!pObj) return;
        this.app.history.pushSnapshot(this.app.project, '切换表达式');
        if (!pObj.expression) pObj.expression = { enabled: false, code: '', error: null };
        pObj.expression.enabled = chk.checked;
        if (chk.checked && !pObj.expression.code) pObj.expression.code = 'value';
        this.app.requestRender(); this.app.updateUI();
      };
    });
    this.rootEl.querySelectorAll('[data-expr-code]').forEach((ta) => {
      ta.onchange = () => {
        const pObj = this._resolvePropObj(layer, ta.dataset.exprCode);
        if (!pObj) return;
        this.app.history.pushSnapshot(this.app.project, '编辑表达式');
        if (!pObj.expression) pObj.expression = { enabled: true, code: '', error: null };
        pObj.expression.code = ta.value;
        pObj.expression.enabled = true;
        this.app.requestRender(); this.app.updateUI();
      };
    });
    this.rootEl.querySelectorAll('[data-snip]').forEach((btn) => {
      btn.onclick = () => {
        const pObj = this._resolvePropObj(layer, btn.dataset.snip);
        if (!pObj) return;
        this.app.history.pushSnapshot(this.app.project, '应用表达式模板');
        pObj.expression = { enabled: true, code: btn.dataset.code, error: null };
        this.app.requestRender(); this.app.updateUI();
      };
    });

    // Layer header actions
    this.rootEl.querySelectorAll('[data-layer-field]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '重命名图层');
        layer[el.dataset.layerField] = el.value;
        this.app.timeline?.render();
      };
    });
    this.rootEl.querySelectorAll('[data-layer-chk]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '更改图层开关');
        layer[el.dataset.layerChk] = el.checked;
        this.app.requestRender(); this.app.timeline?.render();
      };
    });
    this.rootEl.querySelectorAll('[data-layer-sel]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '更改混合/遮罩模式');
        layer[el.dataset.layerSel] = el.value;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-layer-num]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '调整入出点');
        layer[el.dataset.layerNum] = Number(el.value) || 0;
        this.app.requestRender(); this.app.timeline?.drawCanvas();
      };
    });
    this.rootEl.querySelectorAll('[data-lact]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.lact === 'dup') this.app.duplicateSelectedLayers();
        else if (b.dataset.lact === 'del') this.app.deleteSelectedLayers();
      };
    });

    // Text controls
    this.rootEl.querySelectorAll('[data-text-field]').forEach((el) => {
      el.oninput = () => {
        layer.text[el.dataset.textField] = el.value;
        if (layer.id === 'lyr_source_text') this.app.project.heroCharacter = el.value;
        this._suppressRebuild = true;
        this.app.requestRender();
        this._suppressRebuild = false;
      };
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '修改文字内容');
        this.render();
      };
    });
    this.rootEl.querySelectorAll('[data-text-sel]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '修改字体/对齐');
        layer.text[el.dataset.textSel] = el.value;
        this.app.requestRender(); this.render();
      };
    });
    this.rootEl.querySelectorAll('[data-text-num]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '修改文字排版');
        layer.text[el.dataset.textNum] = Number(el.value) || 0;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-text-anim]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '切换文字动画器');
        layer.text.animator.enabled = el.checked;
        this.app.requestRender(); this.render();
      };
    });
    this.rootEl.querySelectorAll('[data-text-anim-sel]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '更改动画器范围单位');
        layer.text.animator.unit = el.value;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelector('[data-tact="to-shape"]')?.addEventListener('click', () => {
      this.app.history.pushSnapshot(this.app.project, '文字转为形状轮廓');
      const layout = buildTextGlyphUnits({
        text: layer.text.content,
        fontId: layer.text.fontId,
        fontSize: Number(evaluateProperty(comp, layer, 'text.fontSize', layer.text.fontSize, t)) || 320,
        lineHeight: layer.text.lineHeight,
        tracking: Number(evaluateProperty(comp, layer, 'text.tracking', layer.text.tracking, t)) || 0,
        align: layer.text.align,
      });
      const contours = [];
      for (const u of layout.units) {
        for (const cmds of u.rawContours) {
          const pts = flattenFontCommands(cmds, u.baseX, u.lineY, u.scale, 0.8);
          if (pts.length >= 3) {
            contours.push({ closed: true, points: pts.map(([x, y]) => ({ x, y, inX: 0, inY: 0, outX: 0, outY: 0 })) });
          }
        }
      }
      const shp = createLayer('shape', comp, {
        name: `${layer.name} (轮廓)`,
        is3D: layer.is3D,
        transform: structuredClone(layer.transform),
      });
      shp.shape.path.value = { contours };
      shp.shape.fillColor.value = layer.text.fillColor || '#ffffff';
      comp.layers.unshift(shp);
      this.app.project.selectedLayerIds = [shp.id];
      this.app.requestRender(); this.app.updateUI();
    });

    // Shape controls & operators
    this.rootEl.querySelectorAll('[data-shape-chk]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '修改形状样式');
        layer.shape[el.dataset.shapeChk] = el.checked;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-op-add]').forEach((b) => {
      b.onclick = () => {
        this.app.history.pushSnapshot(this.app.project, '添加形状操作');
        layer.shape.operators.push(createShapeOperator(b.dataset.opAdd));
        this.app.requestRender(); this.app.updateUI();
      };
    });
    this.rootEl.querySelectorAll('[data-op-del]').forEach((b) => {
      b.onclick = () => {
        this.app.history.pushSnapshot(this.app.project, '移除形状操作');
        layer.shape.operators.splice(Number(b.dataset.opDel), 1);
        this.app.requestRender(); this.app.updateUI();
      };
    });
    this.rootEl.querySelectorAll('[data-op-move]').forEach((b) => {
      b.onclick = () => {
        const [idx, dir] = b.dataset.opMove.split(':').map(Number);
        const ops = layer.shape.operators;
        const nIdx = idx + dir;
        if (nIdx < 0 || nIdx >= ops.length) return;
        this.app.history.pushSnapshot(this.app.project, '调整形状操作顺序');
        [ops[idx], ops[nIdx]] = [ops[nIdx], ops[idx]];
        this.app.requestRender(); this.app.updateUI();
      };
    });
    this.rootEl.querySelectorAll('[data-op-prop]').forEach((sel) => {
      sel.onchange = () => {
        const [opId, key] = sel.dataset.opProp.split(':');
        const op = layer.shape.operators.find((o) => o.id === opId);
        if (op) {
          this.app.history.pushSnapshot(this.app.project, '更改形状操作参数');
          op[key] = sel.value;
          this.app.requestRender();
        }
      };
    });

    // Mesh3D controls
    this.rootEl.querySelectorAll('[data-m3d-sel]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '更改三维几何源');
        layer.mesh3d[el.dataset.m3dSel] = el.value;
        this.app.requestRender(); this.render();
      };
    });
    this.rootEl.querySelectorAll('[data-m3d-chk]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '更改三维阴影/场开关');
        layer.mesh3d[el.dataset.m3dChk] = el.checked;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelector('[data-pin-add]')?.addEventListener('click', () => {
      this.app.history.pushSnapshot(this.app.project, '添加变形图钉');
      layer.mesh3d.pins.push(createPuppetPin(`图钉 ${layer.mesh3d.pins.length + 1}`, [0, 0, 0]));
      this.app.requestRender(); this.app.updateUI();
    });
    this.rootEl.querySelectorAll('[data-pin-del]').forEach((b) => {
      b.onclick = () => {
        this.app.history.pushSnapshot(this.app.project, '删除图钉');
        layer.mesh3d.pins.splice(Number(b.dataset.pinDel), 1);
        this.app.requestRender(); this.app.updateUI();
      };
    });

    // Particle controls
    this.rootEl.querySelectorAll('[data-p-num]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改粒子参数'); layer.particles[el.dataset.pNum] = Number(el.value) || 1; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-p-grav]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改重力'); layer.particles.forces.gravity[Number(el.dataset.pGrav)] = Number(el.value) || 0; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-p-force]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改场作用力'); layer.particles.forces[el.dataset.pForce] = Number(el.value) || 0; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-em]').forEach((el) => {
      el.onchange = () => {
        const [idx, k] = el.dataset.em.split(':');
        this.app.history.pushSnapshot(this.app.project, '修改发射器');
        layer.particles.emitters[Number(idx)][k] = el.value;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-em-num]').forEach((el) => {
      el.onchange = () => {
        const [idx, k] = el.dataset.emNum.split(':');
        this.app.history.pushSnapshot(this.app.project, '修改发射器数值');
        layer.particles.emitters[Number(idx)][k] = Number(el.value) || 0;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-em-col]').forEach((el) => {
      el.onchange = () => {
        const [idx, k] = el.dataset.emCol.split(':');
        this.app.history.pushSnapshot(this.app.project, '修改粒子颜色');
        layer.particles.emitters[Number(idx)][k] = el.value;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-col-chk]').forEach((el) => {
      el.onchange = () => {
        const [idx, k] = el.dataset.colChk.split(':');
        this.app.history.pushSnapshot(this.app.project, '切换碰撞器');
        layer.particles.colliders[Number(idx)][k] = el.checked;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-col-num]').forEach((el) => {
      el.onchange = () => {
        const [idx, k] = el.dataset.colNum.split(':');
        this.app.history.pushSnapshot(this.app.project, '修改碰撞参数');
        layer.particles.colliders[Number(idx)][k] = Number(el.value) || 0;
        this.app.requestRender();
      };
    });
    this.rootEl.querySelectorAll('[data-trail-chk]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '切换拖尾'); layer.particles.trail[el.dataset.trailChk] = el.checked; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-trail-num]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改拖尾参数'); layer.particles.trail[el.dataset.trailNum] = Number(el.value) || 1; this.app.requestRender(); };
    });

    // Light / Field / Precomp / Audio
    this.rootEl.querySelectorAll('[data-lt-sel]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改灯光类型'); layer.light[el.dataset.ltSel] = el.value; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-lt-chk]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改阴影开关'); layer.light[el.dataset.ltChk] = el.checked; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-fld-sel]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改空间场'); layer.field[el.dataset.fldSel] = el.value; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-pc-sel]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '切换预合成源'); layer.precomp[el.dataset.pcSel] = el.value; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-aud-sel]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改音色'); layer.audio[el.dataset.audSel] = el.value; };
    });
    this.rootEl.querySelectorAll('[data-aud-num]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '修改音频参数'); layer.audio[el.dataset.audNum] = Number(el.value) || 0; };
    });
    this.rootEl.querySelectorAll('[data-aud-trigs]').forEach((el) => {
      el.onchange = () => {
        this.app.history.pushSnapshot(this.app.project, '修改触发时刻');
        layer.audio.triggers = el.value.split(/[,，\s]+/).map(Number).filter((n) => Number.isFinite(n));
        this.app.timeline?.drawCanvas();
      };
    });
    this.rootEl.querySelectorAll('[data-aud-chk]').forEach((el) => {
      el.onchange = () => { this.app.history.pushSnapshot(this.app.project, '切换音轨静音'); layer.audio[el.dataset.audChk] = el.checked; };
    });

    // Masks & Effects
    this.rootEl.querySelectorAll('[data-msk-add]').forEach((b) => {
      b.onclick = () => { this.app.history.pushSnapshot(this.app.project, '添加蒙版'); layer.masks.push(createMask(comp, b.dataset.mskAdd)); this.app.requestRender(); this.render(); };
    });
    this.rootEl.querySelectorAll('[data-msk-del]').forEach((b) => {
      b.onclick = () => { this.app.history.pushSnapshot(this.app.project, '删除蒙版'); layer.masks.splice(Number(b.dataset.mskDel), 1); this.app.requestRender(); this.render(); };
    });
    this.rootEl.querySelectorAll('[data-msk-inv]').forEach((c) => {
      c.onchange = () => { this.app.history.pushSnapshot(this.app.project, '反转蒙版'); layer.masks[Number(c.dataset.mskInv)].inverted = c.checked; this.app.requestRender(); };
    });

    this.rootEl.querySelectorAll('[data-fx-add]').forEach((b) => {
      b.onclick = () => { this.app.history.pushSnapshot(this.app.project, '添加效果'); layer.effects.push(createEffect(b.dataset.fxAdd)); this.app.requestRender(); this.app.updateUI(); };
    });
    this.rootEl.querySelectorAll('[data-fx-en]').forEach((c) => {
      c.onchange = () => { this.app.history.pushSnapshot(this.app.project, '开关效果'); layer.effects[Number(c.dataset.fxEn)].enabled = c.checked; this.app.requestRender(); };
    });
    this.rootEl.querySelectorAll('[data-fx-del]').forEach((b) => {
      b.onclick = () => { this.app.history.pushSnapshot(this.app.project, '删除效果'); layer.effects.splice(Number(b.dataset.fxDel), 1); this.app.requestRender(); this.app.updateUI(); };
    });
    this.rootEl.querySelectorAll('[data-fx-move]').forEach((b) => {
      b.onclick = () => {
        const [idx, dir] = b.dataset.fxMove.split(':').map(Number);
        const fx = layer.effects;
        const nIdx = idx + dir;
        if (nIdx < 0 || nIdx >= fx.length) return;
        this.app.history.pushSnapshot(this.app.project, '调整效果顺序');
        [fx[idx], fx[nIdx]] = [fx[nIdx], fx[idx]];
        this.app.requestRender(); this.render();
      };
    });
  }
}

const FX_LABELS = {
  radius: '半径 px',
  threshold: '发光阈值',
  intensity: '发光强度',
  offsetX: '水平偏移',
  offsetY: '垂直偏移',
  blur: '柔化半径',
  opacity: '不透明度 %',
  color: '颜色',
  hue: '色相 °',
  saturation: '饱和度 %',
  lightness: '亮度 %',
};

function numFmt(n) {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
