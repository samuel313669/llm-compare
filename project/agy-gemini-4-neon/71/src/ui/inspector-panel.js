// Right Panel: Contextual Property Inspector
// Renders & edits ALL properties of the selected layer (Transform, Parent, Blend, Track Matte,
// Shape Items/Ops/Morphing, Text & Text Animator, 3D Extrude & PBR Material, Light, Camera,
// Spatial Field, Particles, Precomp Time Remap, Audio Synth, Masks, Effects) + Live Expression Editor!

import {
  LAYER_TYPE_META, createEffect, createMask, createShapeItem, createShapeOp,
  createShapePathEllipse, createShapePathRect, createPuppetPin,
  setLayerParentPreservingTransform, moveAnchorPreservingPosition, nextId
} from '../core/project.js';
import {
  setPropValueAtTime, togglePropAnimation, cloneVal, isVecVal
} from '../core/animation.js';
import { evaluateProperty, getExpressionError } from '../core/expressions.js';
import { BUILTIN_FONTS, getBuiltinCharInfo } from '../core/fonts.js';
import { AUDIO_PRESETS } from '../simulation/audio.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export class InspectorPanel {
  constructor(bodyEl, titleEl, badgeEl, app) {
    this.body = bodyEl;
    this.titleEl = titleEl;
    this.badgeEl = badgeEl;
    this.app = app;
    this.openExprKeys = new Set(); // tracks which properties have inline expression box expanded
    this._lastStructureKey = '';
  }

  // Lightweight value refresh during scrubbing/playback (avoids destroying focused inputs!)
  syncLiveValues() {
    if (document.activeElement && this.body.contains(document.activeElement)) return;
    const comp = this.app.getActiveComp();
    const layer = this.app.getPrimarySelectedLayer();
    if (!comp || !layer) return;
    const t = this.app.currentTime;

    this.body.querySelectorAll('[data-live-prop]').forEach(row => {
      const path = row.dataset.liveProp;
      const prop = this._resolvePropByPath(layer, path);
      if (!prop) return;
      const val = evaluateProperty(comp, layer, prop, path, t);
      const inputs = row.querySelectorAll('input[data-comp-idx]');
      if (Array.isArray(val)) {
        inputs.forEach((inp) => {
          const idx = Number(inp.dataset.compIdx);
          if (idx < val.length) inp.value = fmtNum(val[idx]);
        });
      } else if (inputs.length === 1 && typeof val === 'number') {
        inputs[0].value = fmtNum(val);
      }
      // Update keyframe diamond highlight
      const kfBtn = row.querySelector('.kf-toggle');
      if (kfBtn) {
        const onKf = prop.animated && prop.keyframes.some(k => Math.abs(k.t - t) < 0.02);
        kfBtn.classList.toggle('animated', !!prop.animated);
        kfBtn.classList.toggle('on-kf', !!onKf);
      }
      // Update expression error status
      const err = getExpressionError(layer.id, path);
      const fxBtn = row.querySelector('.expr-toggle');
      if (fxBtn) {
        fxBtn.classList.toggle('has-expr', !!(prop.expression && prop.expression.trim()));
        fxBtn.classList.toggle('has-err', !!err);
      }
      const errEl = row.parentElement?.querySelector(`[data-expr-err="${CSS.escape(path)}"]`);
      if (errEl) {
        errEl.textContent = err || '';
        errEl.style.display = err ? 'block' : 'none';
      }
    });
  }

  render() {
    const comp = this.app.getActiveComp();
    const selCount = this.app.selectedLayerIds.size;
    const layer = this.app.getPrimarySelectedLayer();

    if (!comp || selCount === 0 || !layer) {
      this.titleEl.textContent = '属性检查器';
      this.badgeEl.textContent = '未选择';
      this.badgeEl.style.background = '';
      this.badgeEl.style.color = '';
      this.body.innerHTML = `
        <div class="hint-box">
          未选择图层。<br/>
          请在画布上直接点击三维实体/图形，或在下方时间轴中选择一个图层以编辑变换、材质、文字、效果、蒙版与表达式。
        </div>
      `;
      return;
    }

    if (selCount > 1) {
      const names = comp.layers.filter(l => this.app.selectedLayerIds.has(l.id)).map(l => l.name);
      this.titleEl.textContent = `已多选 ${selCount} 个图层`;
      this.badgeEl.textContent = '多选';
      this.body.innerHTML = `
        <div class="sec-card">
          <div class="sec-title"><span>多选操作</span></div>
          <div class="sec-body">
            <div style="font-size:11px;color:var(--text-muted)">${names.map(esc).join('、')}</div>
            <button class="action-btn accent-soft" id="insp-multi-precomp">原位预合成所选图层 (Ctrl+Shift+C)</button>
            <button class="action-btn" id="insp-multi-del">删除所选图层</button>
          </div>
        </div>
      `;
      this.body.querySelector('#insp-multi-precomp')?.addEventListener('click', () => this.app.precomposeSelected());
      this.body.querySelector('#insp-multi-del')?.addEventListener('click', () => this.app.deleteSelectedLayers());
      return;
    }

    const meta = LAYER_TYPE_META[layer.type] || { label: layer.type, color: '#888' };
    this.titleEl.textContent = layer.name;
    this.badgeEl.textContent = meta.label;
    this.badgeEl.style.background = meta.color;
    this.badgeEl.style.color = '#0b0d11';

    const t = this.app.currentTime;
    const parts = [];

    // 1. Layer Base Identity, Parent, Blend, Track Matte, 3D & Motion Blur
    parts.push(`
      <div class="sec-card">
        <div class="sec-title"><span>图层基础</span><span style="color:var(--text-dim)">${layer.inPoint.toFixed(1)}s – ${layer.outPoint.toFixed(1)}s</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">图层名称</span>
            <input class="txt-input" data-layer-field="name" value="${esc(layer.name)}" />
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">父级图层</span>
            <select class="compact-select" data-layer-parent>
              <option value="">无父级</option>
              ${comp.layers.filter(l => l.id !== layer.id).map(l =>
                `<option value="${l.id}" ${layer.parentId === l.id ? 'selected' : ''}>${esc(l.name)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">入点 / 出点</span>
            <div class="vec-inputs">
              <input class="num-input" type="number" step="0.1" min="0" max="${comp.duration}" data-layer-field="inPoint" value="${layer.inPoint.toFixed(2)}" />
              <input class="num-input" type="number" step="0.1" min="0" max="${comp.duration}" data-layer-field="outPoint" value="${layer.outPoint.toFixed(2)}" />
            </div>
          </div>
          ${!['camera', 'light', 'audio', 'null', 'field'].includes(layer.type) ? `
          <div class="prop-row-simple">
            <span class="prop-label">混合模式</span>
            <select class="compact-select" data-layer-field="blendMode">
              ${[['normal', '正常 Normal'], ['add', '相加 Add'], ['screen', '滤色 Screen'], ['multiply', '正片叠底 Multiply'], ['overlay', '叠加 Overlay']]
                .map(([v, lbl]) => `<option value="${v}" ${layer.blendMode === v ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">轨道遮罩</span>
            <select class="compact-select" data-layer-field="trackMatte">
              ${[['none', '无遮罩'], ['alpha', 'Alpha 遮罩 (上层)'], ['alphaInverted', 'Alpha 反转遮罩'], ['luma', '亮度遮罩 (上层)'], ['lumaInverted', '亮度反转遮罩']]
                .map(([v, lbl]) => `<option value="${v}" ${layer.trackMatte === v ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
          </div>` : ''}
          <div style="display:flex;gap:12px;font-size:11px;color:var(--text-muted)">
            <label><input type="checkbox" data-layer-bool="visible" ${layer.visible ? 'checked' : ''} /> 可见</label>
            <label><input type="checkbox" data-layer-bool="is3D" ${layer.is3D ? 'checked' : ''} /> 3D 图层</label>
            <label><input type="checkbox" data-layer-bool="motionBlur" ${layer.motionBlur ? 'checked' : ''} /> 运动模糊</label>
          </div>
        </div>
      </div>
    `);

    // 2. Transform Section (for all non-audio layers)
    if (layer.type !== 'audio') {
      const dims = layer.is3D ? 3 : 2;
      parts.push(`<div class="sec-card"><div class="sec-title"><span>变换 (Transform)</span></div><div class="sec-body">`);
      parts.push(this._renderPropControl(comp, layer, layer.transform.anchor, 'transform.anchor', '锚点', t, dims, true));
      parts.push(this._renderPropControl(comp, layer, layer.transform.position, 'transform.position', '位置', t, dims));
      parts.push(this._renderPropControl(comp, layer, layer.transform.scale, 'transform.scale', '缩放 %', t, dims));
      if (layer.is3D) {
        parts.push(this._renderPropControl(comp, layer, layer.transform.rotationX, 'transform.rotationX', 'X 旋转 °', t, 1));
        parts.push(this._renderPropControl(comp, layer, layer.transform.rotationY, 'transform.rotationY', 'Y 旋转 °', t, 1));
      }
      parts.push(this._renderPropControl(comp, layer, layer.transform.rotation, 'transform.rotation', layer.is3D ? 'Z 旋转 °' : '旋转 °', t, 1));
      parts.push(this._renderPropControl(comp, layer, layer.transform.opacity, 'transform.opacity', '不透明度 %', t, 1));
      parts.push(`</div></div>`);
    }

    // 3. Layer-Type Specific Sections
    if (layer.type === 'text') parts.push(this._renderTextSection(comp, layer, t));
    if (layer.type === 'shape') parts.push(this._renderShapeSection(comp, layer, t));
    if (layer.type === 'geo3d') parts.push(this._renderGeo3DSection(comp, layer, t));
    if (layer.type === 'light') parts.push(this._renderLightSection(comp, layer, t));
    if (layer.type === 'camera') parts.push(this._renderCameraSection(comp, layer, t));
    if (layer.type === 'field') parts.push(this._renderFieldSection(comp, layer, t));
    if (layer.type === 'particle') parts.push(this._renderParticleSection(comp, layer, t));
    if (layer.type === 'precomp') parts.push(this._renderPrecompSection(comp, layer, t));
    if (layer.type === 'audio') parts.push(this._renderAudioSection(comp, layer, t));

    // 4. Masks & Effects (for visual composited layers)
    if (['shape', 'text', 'precomp', 'adjustment'].includes(layer.type)) {
      parts.push(this._renderMasksSection(comp, layer, t));
      parts.push(this._renderEffectsSection(comp, layer, t));
    }

    this.body.innerHTML = parts.join('');
    this._bindAll(comp, layer, t);
  }

  _renderPropControl(comp, layer, prop, propPath, label, t, dims = 1, isAnchor = false) {
    if (!prop) return '';
    const val = evaluateProperty(comp, layer, prop, propPath, t);
    const onKf = prop.animated && prop.keyframes.some(k => Math.abs(k.t - t) < 0.02);
    const hasExpr = !!(prop.expression && prop.expression.trim());
    const err = getExpressionError(layer.id, propPath);
    const exprOpen = this.openExprKeys.has(`${layer.id}:${propPath}`) || !!err;

    let inputsHtml = '';
    if (Array.isArray(val)) {
      const count = Math.min(dims, val.length);
      const axisLbl = ['X', 'Y', 'Z'];
      inputsHtml = `<div class="vec-inputs">` + Array.from({ length: count }, (_, i) =>
        `<input class="num-input" type="number" step="${prop.step || 1}" data-prop-input="${propPath}" data-comp-idx="${i}" ${isAnchor ? 'data-is-anchor="1"' : ''} title="${axisLbl[i] || i}" value="${fmtNum(val[i])}" />`
      ).join('') + `</div>`;
    } else {
      inputsHtml = `<div class="vec-inputs"><input class="num-input" type="number" step="${prop.step || 1}" data-prop-input="${propPath}" data-comp-idx="0" value="${fmtNum(val)}" /></div>`;
    }

    const exprHtml = exprOpen ? `
      <div class="expr-box">
        <textarea class="expr-textarea" data-expr-input="${propPath}" placeholder="表达式：如 wiggle(4, 15) 或 linear(time, 0, 5, 0, 100)">${esc(prop.expression || '')}</textarea>
        <div class="expr-err" data-expr-err="${esc(propPath)}" style="display:${err ? 'block' : 'none'}">${esc(err || '')}</div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <small style="color:var(--text-dim);font-size:10px">支持 time, value, wiggle, loopOut, linear, ease, thisComp.layer, valueAtTime</small>
          <button class="mini-btn" data-expr-apply="${propPath}">应用</button>
        </div>
      </div>
    ` : '';

    return `
      <div>
        <div class="prop-row" data-live-prop="${propPath}">
          <button class="kf-toggle ${prop.animated ? 'animated' : ''} ${onKf ? 'on-kf' : ''}" data-kf-toggle="${propPath}" title="${prop.animated ? '点击关闭动画 / 右键添加关键帧' : '开启关键帧动画'}">◆</button>
          <span class="prop-label" title="${esc(label)}">${esc(label)}</span>
          ${inputsHtml}
          <button class="expr-toggle ${hasExpr ? 'has-expr' : ''} ${err ? 'has-err' : ''}" data-expr-toggle="${propPath}" title="编辑表达式">fx</button>
        </div>
        ${exprHtml}
      </div>
    `;
  }

  _renderTextSection(comp, layer, t) {
    const tx = layer.text;
    const fInfo = getBuiltinCharInfo(tx.font);
    return `
      <div class="sec-card">
        <div class="sec-title"><span>文字内容与字形</span><span style="color:var(--text-dim)">${fInfo.count}内置字形</span></div>
        <div class="sec-body">
          <textarea class="txt-input" rows="2" data-text-field="content" placeholder="支持中文多行…">${esc(tx.content)}</textarea>
          <div class="chip-row">
            ${['锻', '铸', '锋', '铁', '铭', '器', '鼎', '火', '龙'].map(c =>
              `<button class="char-chip" data-set-text-char="${c}">${c}</button>`
            ).join('')}
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">矢量字体</span>
            <select class="compact-select" data-text-field="font">
              ${Object.values(BUILTIN_FONTS).map(f => `<option value="${f.id}" ${tx.font === f.id ? 'selected' : ''}>${f.label}</option>`).join('')}
            </select>
          </div>
          ${this._renderPropControl(comp, layer, tx.fontSize, 'text.fontSize', '字号 px', t, 1)}
          ${this._renderPropControl(comp, layer, tx.letterSpacing, 'text.letterSpacing', '字距 px', t, 1)}
          <div class="prop-row-simple">
            <span class="prop-label">行距 / 对齐</span>
            <div class="vec-inputs">
              <input class="num-input" type="number" step="0.05" min="0.6" max="3" data-text-num="lineHeight" value="${tx.lineHeight}" />
              <select class="compact-select" data-text-field="align">
                <option value="left" ${tx.align === 'left' ? 'selected' : ''}>左对齐</option>
                <option value="center" ${tx.align === 'center' ? 'selected' : ''}>居中</option>
                <option value="right" ${tx.align === 'right' ? 'selected' : ''}>右对齐</option>
              </select>
            </div>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">填充 / 描边</span>
            <div style="display:flex;align-items:center;gap:6px">
              <input class="color-input" type="color" data-text-field="fillColor" value="${tx.fillColor}" />
              <label style="font-size:11px"><input type="checkbox" data-text-bool="strokeEnabled" ${tx.strokeEnabled ? 'checked' : ''} /> 描边</label>
              <input class="color-input" type="color" data-text-field="strokeColor" value="${tx.strokeColor}" />
            </div>
          </div>
          <div style="font-size:10px;color:var(--text-dim)">
            原生轮廓覆盖：ASCII + 常用标点 + ${fInfo.cjkCount} 个精选汉字（${esc(fInfo.sample.slice(0, 18))}…），其余任意汉字自动实时轮廓矢量化。
          </div>
        </div>
      </div>

      <div class="sec-card">
        <div class="sec-title">
          <span>文字动画器 (逐字/词/行)</span>
          <label style="font-weight:400"><input type="checkbox" data-anim-bool="enabled" ${tx.animator.enabled ? 'checked' : ''} /> 启用</label>
        </div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">范围单位</span>
            <select class="compact-select" data-anim-field="basedOn">
              <option value="character" ${tx.animator.basedOn === 'character' ? 'selected' : ''}>按字 (Character)</option>
              <option value="word" ${tx.animator.basedOn === 'word' ? 'selected' : ''}>按词 (Word)</option>
              <option value="line" ${tx.animator.basedOn === 'line' ? 'selected' : ''}>按行 (Line)</option>
            </select>
          </div>
          ${this._renderPropControl(comp, layer, tx.animator.start, 'text.animator.start', '范围起点 %', t, 1)}
          ${this._renderPropControl(comp, layer, tx.animator.end, 'text.animator.end', '范围终点 %', t, 1)}
          ${this._renderPropControl(comp, layer, tx.animator.offset, 'text.animator.offset', '偏移 %', t, 1)}
          ${this._renderPropControl(comp, layer, tx.animator.softness, 'text.animator.softness', '软边 %', t, 1)}
          ${this._renderPropControl(comp, layer, tx.animator.position, 'text.animator.position', '字符位移', t, 2)}
          ${this._renderPropControl(comp, layer, tx.animator.rotation, 'text.animator.rotation', '字符旋转 °', t, 1)}
          ${this._renderPropControl(comp, layer, tx.animator.scale, 'text.animator.scale', '字符缩放 %', t, 1)}
          ${this._renderPropControl(comp, layer, tx.animator.opacity, 'text.animator.opacity', '字符不透明%', t, 1)}
        </div>
      </div>

      ${this._renderPuppetSection(comp, layer, tx, t)}
    `;
  }

  _renderShapeSection(comp, layer, t) {
    const sh = layer.shape;
    const opsHtml = (sh.ops || []).map((op, i) => `
      <div class="item-card">
        <div class="item-card-hdr">
          <label><input type="checkbox" data-op-enable="${i}" ${op.enabled ? 'checked' : ''} /> ${esc(op.name)}</label>
          <span style="display:flex;gap:2px">
            <button class="mini-btn" data-op-move="${i}:-1" title="上移">↑</button>
            <button class="mini-btn" data-op-move="${i}:1" title="下移">↓</button>
            <button class="mini-btn" data-op-del="${i}" title="删除">✕</button>
          </span>
        </div>
        ${op.type === 'trimPaths' ? (
          this._renderPropControl(comp, layer, op.params.start, `shapeOp.${op.id}.start`, '起点 %', t, 1) +
          this._renderPropControl(comp, layer, op.params.end, `shapeOp.${op.id}.end`, '终点 %', t, 1) +
          this._renderPropControl(comp, layer, op.params.offset, `shapeOp.${op.id}.offset`, '偏移 °', t, 1)
        ) : op.type === 'repeater' ? (
          this._renderPropControl(comp, layer, op.params.copies, `shapeOp.${op.id}.copies`, '副本数', t, 1) +
          this._renderPropControl(comp, layer, op.params.offsetX, `shapeOp.${op.id}.offsetX`, 'X 偏移', t, 1) +
          this._renderPropControl(comp, layer, op.params.offsetY, `shapeOp.${op.id}.offsetY`, 'Y 偏移', t, 1) +
          this._renderPropControl(comp, layer, op.params.rotation, `shapeOp.${op.id}.rotation`, '递增旋转 °', t, 1) +
          this._renderPropControl(comp, layer, op.params.scale, `shapeOp.${op.id}.scale`, '递增缩放 %', t, 1)
        ) : `
          <div class="prop-row-simple">
            <span class="prop-label">布尔模式</span>
            <select class="compact-select" data-op-bool-mode="${i}">
              <option value="union" ${op.mode === 'union' ? 'selected' : ''}>并集 (Union)</option>
              <option value="subtract" ${op.mode === 'subtract' ? 'selected' : ''}>差集 (Subtract)</option>
              <option value="intersect" ${op.mode === 'intersect' ? 'selected' : ''}>交集 (Intersect)</option>
            </select>
          </div>
        `}
      </div>
    `).join('');

    return `
      <div class="sec-card">
        <div class="sec-title"><span>形状路径与填充描边</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">填充</span>
            <div style="display:flex;align-items:center;gap:6px">
              <input type="checkbox" data-shape-bool="fillEnabled" ${sh.fillEnabled ? 'checked' : ''} />
              <input class="color-input" type="color" data-shape-field="fillColor" value="${sh.fillColor}" />
            </div>
          </div>
          ${this._renderPropControl(comp, layer, sh.fillOpacity, 'shape.fillOpacity', '填充不透明%', t, 1)}
          <div class="prop-row-simple">
            <span class="prop-label">描边</span>
            <div style="display:flex;align-items:center;gap:6px">
              <input type="checkbox" data-shape-bool="strokeEnabled" ${sh.strokeEnabled ? 'checked' : ''} />
              <input class="color-input" type="color" data-shape-field="strokeColor" value="${sh.strokeColor}" />
            </div>
          </div>
          ${this._renderPropControl(comp, layer, sh.strokeWidth, 'shape.strokeWidth', '描边宽 px', t, 1)}
          <div style="display:flex;flex-wrap:wrap;gap:4px">
            <button class="mini-btn" data-add-shape-item="rect">+矩形轮廓</button>
            <button class="mini-btn" data-add-shape-item="ellipse">+椭圆轮廓</button>
            <button class="mini-btn" data-add-shape-item="hole">+中心孔洞</button>
            <button class="mini-btn" data-morph-shape="1" title="在当前时刻设置路径形变关键帧">路径形变K帧</button>
          </div>
          <div style="font-size:10.5px;color:var(--text-dim)">当前含 ${(sh.items || []).length} 条路径（选“钢笔”工具可在画布直接拖曳节点与切线）。</div>
        </div>
      </div>

      <div class="sec-card">
        <div class="sec-title">
          <span>形状操作栈（可排序）</span>
          <select class="compact-select mini-select" data-add-shape-op>
            <option value="">+ 添加操作</option>
            <option value="trimPaths">修剪路径</option>
            <option value="repeater">重复器</option>
            <option value="boolean">布尔运算</option>
          </select>
        </div>
        <div class="sec-body">${opsHtml || '<small style="color:var(--text-dim)">暂无形状操作</small>'}</div>
      </div>

      ${this._renderPuppetSection(comp, layer, sh, t)}
    `;
  }

  _renderPuppetSection(comp, layer, cfg, t) {
    const pins = cfg.puppetPins || [];
    return `
      <div class="sec-card">
        <div class="sec-title">
          <span>图钉网格变形 (${pins.length})</span>
          <button class="mini-btn" data-add-puppet-pin>+ 添加图钉</button>
        </div>
        <div class="sec-body">
          <label style="font-size:11px"><input type="checkbox" data-puppet-enable ${cfg.puppetEnabled ? 'checked' : ''} /> 启用图钉变形（选“图钉”工具点击画布放置）</label>
          ${pins.map((pin, i) => `
            <div class="item-card">
              <div class="item-card-hdr">
                <span>${esc(pin.name)}</span>
                <button class="mini-btn" data-del-puppet-pin="${i}">✕</button>
              </div>
              ${this._renderPropControl(comp, layer, pin.position, `puppet.${pin.id}.position`, '位置', t, 2)}
              ${this._renderPropControl(comp, layer, pin.rotation, `puppet.${pin.id}.rotation`, '旋转 °', t, 1)}
              ${this._renderPropControl(comp, layer, pin.scale, `puppet.${pin.id}.scale`, '缩放 %', t, 1)}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  _renderGeo3DSection(comp, layer, t) {
    const g = layer.geo3d;
    const mat = layer.material;
    const srcLayers = comp.layers.filter(l => l.type === 'text' || l.type === 'shape');
    const fieldLayers = comp.layers.filter(l => l.type === 'field');
    const nodes = (comp.nodeGraph?.nodes || []).filter(n => n.type === 'GeoOutput' || n.type === 'Deform3D' || n.type === 'Extrude3D');

    return `
      <div class="sec-card">
        <div class="sec-title"><span>三维实体与变形</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">几何来源</span>
            <select class="compact-select" data-geo3d-field="sourceType">
              ${[['node', '程序节点输出'], ['layer', '路径/文字图层挤出'], ['anvil', '锻造铁砧'], ['hammer', '三维锻锤'], ['box', '立方体'], ['sphere', '球体'], ['plane', '平面']]
                .map(([v, l]) => `<option value="${v}" ${g.sourceType === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          ${g.sourceType === 'layer' ? `
          <div class="prop-row-simple">
            <span class="prop-label">源轮廓图层</span>
            <select class="compact-select" data-geo3d-field="sourceLayerId">
              <option value="">请选择…</option>
              ${srcLayers.map(l => `<option value="${l.id}" ${g.sourceLayerId === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
            </select>
          </div>` : ''}
          ${g.sourceType === 'node' ? `
          <div class="prop-row-simple">
            <span class="prop-label">源节点</span>
            <select class="compact-select" data-geo3d-field="sourceNodeId">
              ${nodes.map(n => `<option value="${n.id}" ${g.sourceNodeId === n.id ? 'selected' : ''}>${esc(n.title)}</option>`).join('')}
            </select>
          </div>` : ''}
          ${this._renderPropControl(comp, layer, g.extrudeDepth, 'geo3d.extrudeDepth', '挤出深度', t, 1)}
          ${this._renderPropControl(comp, layer, g.bevelSize, 'geo3d.bevelSize', '倒角尺寸', t, 1)}
          ${this._renderPropControl(comp, layer, g.bend, 'geo3d.bend', '弯曲 °', t, 1)}
          ${this._renderPropControl(comp, layer, g.twist, 'geo3d.twist', '扭转 °', t, 1)}
          <div style="display:flex;gap:12px;font-size:11px;color:var(--text-muted)">
            <label><input type="checkbox" data-geo3d-bool="castShadow" ${g.castShadow ? 'checked' : ''} /> 投射阴影</label>
            <label><input type="checkbox" data-geo3d-bool="receiveShadow" ${g.receiveShadow ? 'checked' : ''} /> 接收阴影</label>
          </div>
          ${fieldLayers.length ? `
          <div style="font-size:11px;color:var(--text-muted)">直接关联空间场：
            <div class="chip-row" style="margin-top:3px">
              ${fieldLayers.map(fl => {
                const checked = (g.fieldIds || []).includes(fl.id);
                return `<label style="font-size:10.5px"><input type="checkbox" data-geo3d-field-link="${fl.id}" ${checked ? 'checked' : ''} /> ${esc(fl.name)}</label>`;
              }).join('')}
            </div>
          </div>` : ''}
        </div>
      </div>

      <div class="sec-card">
        <div class="sec-title"><span>PBR 物理材质</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">基础色 / 自发光</span>
            <div style="display:flex;gap:8px;align-items:center">
              <input class="color-input" type="color" data-mat-field="baseColor" value="${mat.baseColor}" />
              <input class="color-input" type="color" data-mat-field="emissiveColor" value="${mat.emissiveColor}" />
            </div>
          </div>
          ${this._renderPropControl(comp, layer, mat.metallic, 'material.metallic', '金属度', t, 1)}
          ${this._renderPropControl(comp, layer, mat.roughness, 'material.roughness', '粗糙度', t, 1)}
          ${this._renderPropControl(comp, layer, mat.emissiveIntensity, 'material.emissiveIntensity', '自发光强度', t, 1)}
          ${this._renderPropControl(comp, layer, mat.opacity, 'material.opacity', '材质不透明', t, 1)}
          <div class="prop-row-simple">
            <span class="prop-label">锻纹微凹凸</span>
            <input class="num-input" type="number" step="0.05" min="0" max="1" data-mat-num="hammerTexture" value="${mat.hammerTexture ?? 0.45}" />
          </div>
        </div>
      </div>
    `;
  }

  _renderLightSection(comp, layer, t) {
    const l = layer.light;
    return `
      <div class="sec-card">
        <div class="sec-title"><span>三维灯光属性</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">光源类型</span>
            <select class="compact-select" data-light-field="lightType">
              <option value="directional" ${l.lightType === 'directional' ? 'selected' : ''}>平行光 (Directional)</option>
              <option value="point" ${l.lightType === 'point' ? 'selected' : ''}>点光源 (Point)</option>
            </select>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">灯光颜色</span>
            <input class="color-input" type="color" data-light-field="color" value="${l.color}" />
          </div>
          ${this._renderPropControl(comp, layer, l.intensity, 'light.intensity', '光强', t, 1)}
          ${l.lightType === 'directional'
            ? this._renderPropControl(comp, layer, l.target, 'light.target', '目标点', t, 3)
            : this._renderPropControl(comp, layer, l.radius, 'light.radius', '衰减半径', t, 1)}
          <label style="font-size:11px"><input type="checkbox" data-light-bool="castShadow" ${l.castShadow ? 'checked' : ''} /> 投射几何阴影 (Shadow Map)</label>
        </div>
      </div>
    `;
  }

  _renderCameraSection(comp, layer, t) {
    const c = layer.camera;
    return `
      <div class="sec-card">
        <div class="sec-title"><span>三维摄像机与物理景深</span></div>
        <div class="sec-body">
          ${this._renderPropControl(comp, layer, c.target, 'camera.target', '目标点', t, 3)}
          ${this._renderPropControl(comp, layer, c.fov, 'camera.fov', '视角 FOV °', t, 1)}
          ${this._renderPropControl(comp, layer, c.focusDistance, 'camera.focusDistance', '对焦距离', t, 1)}
          ${this._renderPropControl(comp, layer, c.aperture, 'camera.aperture', '光圈 (DoF)', t, 1)}
        </div>
      </div>
    `;
  }

  _renderFieldSection(comp, layer, t) {
    const f = layer.field;
    return `
      <div class="sec-card">
        <div class="sec-title"><span>空间场（驱动顶点与粒子）</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">场类型</span>
            <select class="compact-select" data-field-prop="fieldType">
              <option value="falloff" ${f.fieldType === 'falloff' ? 'selected' : ''}>距离衰减/冲击 (Falloff)</option>
              <option value="noise" ${f.fieldType === 'noise' ? 'selected' : ''}>噪声湍流 (Noise)</option>
              <option value="vortex" ${f.fieldType === 'vortex' ? 'selected' : ''}>旋涡 (Vortex)</option>
            </select>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">场混合方式</span>
            <select class="compact-select" data-field-prop="blendMode">
              <option value="add" ${f.blendMode === 'add' ? 'selected' : ''}>相加 (Add)</option>
              <option value="max" ${f.blendMode === 'max' ? 'selected' : ''}>最大值 (Max)</option>
              <option value="multiply" ${f.blendMode === 'multiply' ? 'selected' : ''}>叠加倍增 (Multiply)</option>
            </select>
          </div>
          ${this._renderPropControl(comp, layer, f.strength, 'field.strength', '场强度', t, 1)}
          ${this._renderPropControl(comp, layer, f.radius, 'field.radius', '影响半径', t, 1)}
          ${this._renderPropControl(comp, layer, f.falloff, 'field.falloff', '衰减指数', t, 1)}
          ${this._renderPropControl(comp, layer, f.frequency, 'field.frequency', '噪声频率', t, 1)}
          ${this._renderPropControl(comp, layer, f.direction, 'field.direction', '方向向量', t, 3)}
        </div>
      </div>
    `;
  }

  _renderParticleSection(comp, layer, t) {
    const p = layer.particle;
    const geoLayers = comp.layers.filter(l => l.type === 'geo3d' || l.type === 'shape' || l.type === 'text');
    const fieldLayers = comp.layers.filter(l => l.type === 'field');

    return `
      <div class="sec-card">
        <div class="sec-title">
          <span>发射器 (${p.emitters.length})</span>
          <button class="mini-btn" data-add-emitter>+ 发射器</button>
        </div>
        <div class="sec-body">
          ${p.emitters.map((em, idx) => `
            <div class="item-card">
              <div class="item-card-hdr">
                <label><input type="checkbox" data-em-bool="${idx}:enabled" ${em.enabled ? 'checked' : ''} /> ${esc(em.name)}</label>
                ${p.emitters.length > 1 ? `<button class="mini-btn" data-del-emitter="${idx}">✕</button>` : ''}
              </div>
              <div class="prop-row-simple">
                <span class="prop-label">发射源类型</span>
                <select class="compact-select" data-em-field="${idx}:sourceType">
                  <option value="point" ${em.sourceType === 'point' ? 'selected' : ''}>点发射 (Point)</option>
                  <option value="curve" ${em.sourceType === 'curve' ? 'selected' : ''}>曲线发射 (Curve)</option>
                  <option value="surface" ${em.sourceType === 'surface' ? 'selected' : ''}>变形几何表面 (Surface)</option>
                </select>
              </div>
              ${em.sourceType !== 'point' ? `
              <div class="prop-row-simple">
                <span class="prop-label">源图层</span>
                <select class="compact-select" data-em-field="${idx}:sourceLayerId">
                  <option value="">无</option>
                  ${geoLayers.map(gl => `<option value="${gl.id}" ${em.sourceLayerId === gl.id ? 'selected' : ''}>${esc(gl.name)}</option>`).join('')}
                </select>
              </div>` : ''}
              ${this._renderPropControl(comp, layer, em.rate, `particle.emitter.${em.id}.rate`, '发射速率', t, 1)}
              ${this._renderPropControl(comp, layer, em.speed, `particle.emitter.${em.id}.speed`, '初速度', t, 1)}
              ${this._renderPropControl(comp, layer, em.spread, `particle.emitter.${em.id}.spread`, '扩散角 °', t, 1)}
              ${this._renderPropControl(comp, layer, em.life, `particle.emitter.${em.id}.life`, '寿命 s', t, 1)}
              <div class="prop-row-simple">
                <span class="prop-label">寿命渐变色</span>
                <div style="display:flex;gap:4px">
                  <input class="color-input" type="color" data-em-field="${idx}:colorStart" value="${em.colorStart}" />
                  <input class="color-input" type="color" data-em-field="${idx}:colorMid" value="${em.colorMid}" />
                  <input class="color-input" type="color" data-em-field="${idx}:colorEnd" value="${em.colorEnd}" />
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="sec-card">
        <div class="sec-title"><span>力场、碰撞与三维拖尾</span></div>
        <div class="sec-body">
          ${this._renderPropControl(comp, layer, p.gravity, 'particle.gravity', '重力', t, 3)}
          ${this._renderPropControl(comp, layer, p.directionalForce, 'particle.directionalForce', '方向力', t, 3)}
          ${this._renderPropControl(comp, layer, p.attractorStrength, 'particle.attractorStrength', '吸引/排斥', t, 1)}
          ${this._renderPropControl(comp, layer, p.drag, 'particle.drag', '阻力', t, 1)}
          ${this._renderPropControl(comp, layer, p.restitution, 'particle.restitution', '碰撞反弹', t, 1)}
          ${this._renderPropControl(comp, layer, p.friction, 'particle.friction', '碰撞摩擦', t, 1)}
          <div class="prop-row-simple">
            <span class="prop-label">次级迸发/种子</span>
            <div class="vec-inputs">
              <input class="num-input" type="number" min="0" max="8" step="1" data-part-num="secondaryBurstCount" value="${p.secondaryBurstCount}" title="碰撞次级发射数" />
              <input class="num-input" type="number" step="1" data-part-num="seed" value="${p.seed}" title="随机种子" />
            </div>
          </div>
          <label style="font-size:11px"><input type="checkbox" data-part-bool="trailEnabled" ${p.trailEnabled ? 'checked' : ''} /> 启用 3D 轨迹拖尾</label>
          ${this._renderPropControl(comp, layer, p.trailLength, 'particle.trailLength', '拖尾长度', t, 1)}
          ${this._renderPropControl(comp, layer, p.trailWidth, 'particle.trailWidth', '拖尾宽度', t, 1)}
          <div style="font-size:11px;color:var(--text-muted)">绑定空间场:
            <div class="chip-row" style="margin-top:2px">
              ${fieldLayers.map(fl => `<label style="font-size:10.5px"><input type="checkbox" data-part-field="${fl.id}" ${(p.fieldIds || []).includes(fl.id) ? 'checked' : ''} /> ${esc(fl.name)}</label>`).join('')}
            </div>
          </div>
          <div style="font-size:11px;color:var(--text-muted)">碰撞网格体:
            <div class="chip-row" style="margin-top:2px">
              ${comp.layers.filter(l => l.type === 'geo3d').map(gl => `<label style="font-size:10.5px"><input type="checkbox" data-part-col="${gl.id}" ${(p.colliderLayerIds || []).includes(gl.id) ? 'checked' : ''} /> ${esc(gl.name)}</label>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _renderPrecompSection(comp, layer, t) {
    const pc = layer.precomp;
    const otherComps = this.app.project.comps.filter(c => c.id !== comp.id);
    return `
      <div class="sec-card">
        <div class="sec-title"><span>预合成与时间重映射</span></div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">引用合成</span>
            <select class="compact-select" data-pc-field="compId">
              ${otherComps.map(c => `<option value="${c.id}" ${pc.compId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="prop-row-simple">
            <span class="prop-label">起始时间 s</span>
            <input class="num-input" type="number" step="0.1" data-pc-num="startTime" value="${pc.startTime}" />
          </div>
          <label style="font-size:11px"><input type="checkbox" data-pc-bool="timeRemapEnabled" ${pc.timeRemapEnabled ? 'checked' : ''} /> 启用时间重映射 (变速 / 倒放 / 定格)</label>
          ${pc.timeRemapEnabled ? this._renderPropControl(comp, layer, pc.timeRemap, 'precomp.timeRemap', '映射时刻 s', t, 1) : ''}
        </div>
      </div>
    `;
  }

  _renderAudioSection(comp, layer, t) {
    const a = layer.audio;
    return `
      <div class="sec-card">
        <div class="sec-title">
          <span>内置音色合成器</span>
          <button class="mini-btn" data-add-audio-ev>+ 触发事件</button>
        </div>
        <div class="sec-body">
          <div class="prop-row-simple">
            <span class="prop-label">音色预设</span>
            <select class="compact-select" data-aud-field="preset">
              ${Object.entries(AUDIO_PRESETS).map(([k, v]) => `<option value="${k}" ${a.preset === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
          </div>
          ${this._renderPropControl(comp, layer, a.volume, 'audio.volume', '音量', t, 1)}
          ${this._renderPropControl(comp, layer, a.pitch, 'audio.pitch', '基频 Hz', t, 1)}
          ${this._renderPropControl(comp, layer, a.filterCutoff, 'audio.filterCutoff', '滤波 Hz', t, 1)}
          <div style="font-size:11px;color:var(--text-muted)">触发时刻列表 (${(a.events || []).length}):</div>
          ${(a.events || []).map((ev, i) => `
            <div class="vec-inputs" style="align-items:center">
              <input class="num-input" type="number" step="0.05" data-aud-ev="${i}:t" value="${ev.t.toFixed(2)}" title="时刻(s)" />
              <input class="num-input" type="number" step="0.1" data-aud-ev="${i}:duration" value="${ev.duration.toFixed(2)}" title="时长(s)" />
              <input class="num-input" type="number" step="5" data-aud-ev="${i}:note" value="${ev.note || 110}" title="频率(Hz)" />
              <button class="mini-btn" data-del-aud-ev="${i}">✕</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  _renderMasksSection(comp, layer, t) {
    const masks = layer.masks || [];
    return `
      <div class="sec-card">
        <div class="sec-title">
          <span>蒙版 (${masks.length})</span>
          <span style="display:flex;gap:3px">
            <button class="mini-btn" data-add-mask="rect">+矩形</button>
            <button class="mini-btn" data-add-mask="ellipse">+椭圆</button>
          </span>
        </div>
        <div class="sec-body">
          ${masks.length === 0 ? '<small style="color:var(--text-dim)">暂无蒙版</small>' : masks.map((m, i) => `
            <div class="item-card">
              <div class="item-card-hdr">
                <span>${esc(m.name)}</span>
                <span style="display:flex;gap:4px;align-items:center">
                  <label style="font-weight:400;font-size:10.5px"><input type="checkbox" data-mask-inv="${i}" ${m.inverted ? 'checked' : ''} /> 反转</label>
                  <button class="mini-btn" data-del-mask="${i}">✕</button>
                </span>
              </div>
              <div class="prop-row-simple">
                <span class="prop-label">模式</span>
                <select class="compact-select" data-mask-mode="${i}">
                  <option value="add" ${m.mode === 'add' ? 'selected' : ''}>相加</option>
                  <option value="subtract" ${m.mode === 'subtract' ? 'selected' : ''}>相减</option>
                  <option value="intersect" ${m.mode === 'intersect' ? 'selected' : ''}>相交</option>
                </select>
              </div>
              ${this._renderPropControl(comp, layer, m.feather, `mask.${m.id}.feather`, '羽化 px', t, 1)}
              ${this._renderPropControl(comp, layer, m.opacity, `mask.${m.id}.opacity`, '不透明度%', t, 1)}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  _renderEffectsSection(comp, layer, t) {
    const fxs = layer.effects || [];
    return `
      <div class="sec-card">
        <div class="sec-title">
          <span>效果栈 (${fxs.length})</span>
          <select class="compact-select mini-select" data-add-effect>
            <option value="">+ 添加效果</option>
            <option value="gaussianBlur">高斯模糊</option>
            <option value="glow">发光 (Glow)</option>
            <option value="dropShadow">投影 (Drop Shadow)</option>
            <option value="hsl">色相/饱和度/亮度</option>
          </select>
        </div>
        <div class="sec-body">
          ${fxs.length === 0 ? '<small style="color:var(--text-dim)">暂无效果</small>' : fxs.map((fx, i) => `
            <div class="item-card">
              <div class="item-card-hdr">
                <label><input type="checkbox" data-fx-enable="${i}" ${fx.enabled ? 'checked' : ''} /> ${esc(fx.name)}</label>
                <span style="display:flex;gap:2px">
                  <button class="mini-btn" data-fx-move="${i}:-1" title="上移">↑</button>
                  <button class="mini-btn" data-fx-move="${i}:1" title="下移">↓</button>
                  <button class="mini-btn" data-fx-del="${i}">✕</button>
                </span>
              </div>
              ${Object.entries(fx.params).map(([pk, pv]) => {
                if (typeof pv === 'string') {
                  return `<div class="prop-row-simple"><span class="prop-label">颜色</span><input class="color-input" type="color" data-fx-color="${i}:${pk}" value="${pv}" /></div>`;
                }
                return this._renderPropControl(comp, layer, pv, `effect.${fx.id}.${pk}`, pv.label || pk, t, 1);
              }).join('')}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  _resolvePropByPath(layer, path) {
    const parts = path.split('.');
    if (parts[0] === 'transform') return layer.transform?.[parts[1]];
    if (parts[0] === 'material') return layer.material?.[parts[1]];
    if (parts[0] === 'geo3d') return layer.geo3d?.[parts[1]];
    if (parts[0] === 'light') return layer.light?.[parts[1]];
    if (parts[0] === 'camera') return layer.camera?.[parts[1]];
    if (parts[0] === 'field') return layer.field?.[parts[1]];
    if (parts[0] === 'precomp') return layer.precomp?.[parts[1]];
    if (parts[0] === 'audio') return layer.audio?.[parts[1]];
    if (parts[0] === 'shape') return layer.shape?.[parts[1]];
    if (parts[0] === 'text') {
      if (parts[1] === 'animator') return layer.text?.animator?.[parts[2]];
      return layer.text?.[parts[1]];
    }
    if (parts[0] === 'shapeOp') {
      const op = layer.shape?.ops?.find(o => o.id === parts[1]);
      return op?.params?.[parts[2]];
    }
    if (parts[0] === 'effect') {
      const fx = layer.effects?.find(e => e.id === parts[1]);
      return fx?.params?.[parts[2]];
    }
    if (parts[0] === 'mask') {
      const m = layer.masks?.find(x => x.id === parts[1]);
      return m?.[parts[2]];
    }
    if (parts[0] === 'puppet') {
      const cfg = layer.type === 'shape' ? layer.shape : layer.text;
      const pin = cfg?.puppetPins?.find(x => x.id === parts[1]);
      return pin?.[parts[2]];
    }
    if (parts[0] === 'particle') {
      if (parts[1] === 'emitter') {
        const em = layer.particle?.emitters?.find(x => x.id === parts[2]);
        return em?.[parts[3]];
      }
      return layer.particle?.[parts[1]];
    }
    return null;
  }

  _bindAll(comp, layer, t) {
    // 1. Generic Animatable Property Inputs, Keyframe Toggles & Expression Editors
    this.body.querySelectorAll('[data-prop-input]').forEach(inp => {
      inp.addEventListener('change', () => {
        const path = inp.dataset.propInput;
        const prop = this._resolvePropByPath(layer, path);
        if (!prop) return;
        const curT = this.app.currentTime;
        const curVal = evaluateProperty(comp, layer, prop, path, curT);
        const num = Number(inp.value);
        if (!Number.isFinite(num)) return;

        let nextVal;
        if (Array.isArray(curVal)) {
          nextVal = curVal.slice();
          nextVal[Number(inp.dataset.compIdx)] = num;
        } else {
          nextVal = num;
        }

        if (inp.dataset.isAnchor === '1') {
          moveAnchorPreservingPosition(comp, layer, nextVal, curT);
        } else {
          setPropValueAtTime(prop, curT, nextVal);
        }
        this.app.commitMutation(`编辑 ${prop.label || path}`);
      });
    });

    this.body.querySelectorAll('[data-kf-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const path = btn.dataset.kfToggle;
        const prop = this._resolvePropByPath(layer, path);
        if (!prop) return;
        const curT = this.app.currentTime;
        const curVal = evaluateProperty(comp, layer, prop, path, curT);
        if (prop.animated) {
          // If already animated and NOT on a keyframe, add a keyframe at curT; if ON a keyframe, remove that keyframe (or disable if last)
          const idx = prop.keyframes.findIndex(k => Math.abs(k.t - curT) < 0.02);
          if (idx >= 0) {
            if (prop.keyframes.length === 1) togglePropAnimation(prop, curT, curVal);
            else prop.keyframes.splice(idx, 1);
          } else {
            setPropValueAtTime(prop, curT, curVal);
          }
        } else {
          togglePropAnimation(prop, curT, curVal);
        }
        this.app.setActiveGraphProp(layer.id, path);
        this.app.commitMutation('切换关键帧');
      });
    });

    this.body.querySelectorAll('[data-expr-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const path = btn.dataset.exprToggle;
        const key = `${layer.id}:${path}`;
        if (this.openExprKeys.has(key)) this.openExprKeys.delete(key);
        else this.openExprKeys.add(key);
        this.render();
      });
    });

    this.body.querySelectorAll('[data-expr-apply]').forEach(btn => {
      btn.addEventListener('click', () => {
        const path = btn.dataset.exprApply;
        const prop = this._resolvePropByPath(layer, path);
        const ta = this.body.querySelector(`[data-expr-input="${CSS.escape(path)}"]`);
        if (!prop || !ta) return;
        prop.expression = ta.value;
        this.app.setActiveGraphProp(layer.id, path);
        this.app.commitMutation('更新表达式');
      });
    });

    // 2. Base layer controls
    this.body.querySelectorAll('[data-layer-field]').forEach(el => {
      el.addEventListener('change', () => {
        const f = el.dataset.layerField;
        layer[f] = (f === 'inPoint' || f === 'outPoint') ? Number(el.value) : el.value;
        this.app.commitMutation('修改图层属性');
      });
    });
    this.body.querySelectorAll('[data-layer-bool]').forEach(cb => {
      cb.addEventListener('change', () => {
        layer[cb.dataset.layerBool] = cb.checked;
        this.app.commitMutation('切换图层开关');
      });
    });
    this.body.querySelector('[data-layer-parent]')?.addEventListener('change', (e) => {
      setLayerParentPreservingTransform(comp, layer, e.target.value || null, this.app.currentTime);
      this.app.commitMutation('更换父级图层');
    });

    // 3. Text bindings
    this.body.querySelectorAll('[data-text-field]').forEach(el => {
      el.addEventListener('change', () => {
        layer.text[el.dataset.textField] = el.value;
        this.app.commitMutation('修改文字');
      });
    });
    this.body.querySelectorAll('[data-text-num]').forEach(el => {
      el.addEventListener('change', () => { layer.text[el.dataset.textNum] = Number(el.value) || 1.15; this.app.commitMutation('修改行距'); });
    });
    this.body.querySelectorAll('[data-text-bool]').forEach(cb => {
      cb.addEventListener('change', () => { layer.text[cb.dataset.textBool] = cb.checked; this.app.commitMutation('切换文字描边'); });
    });
    this.body.querySelectorAll('[data-set-text-char]').forEach(btn => {
      btn.addEventListener('click', () => {
        layer.text.content = btn.dataset.setTextChar;
        this.app.commitMutation(`修改文字为「${layer.text.content}」`);
      });
    });
    this.body.querySelectorAll('[data-anim-bool]').forEach(cb => {
      cb.addEventListener('change', () => { layer.text.animator[cb.dataset.animBool] = cb.checked; this.app.commitMutation('切换文字动画器'); });
    });
    this.body.querySelectorAll('[data-anim-field]').forEach(el => {
      el.addEventListener('change', () => { layer.text.animator[el.dataset.animField] = el.value; this.app.commitMutation('修改文字动画器'); });
    });

    // 4. Shape bindings
    this.body.querySelectorAll('[data-shape-bool]').forEach(cb => {
      cb.addEventListener('change', () => { layer.shape[cb.dataset.shapeBool] = cb.checked; this.app.commitMutation('修改形状样式'); });
    });
    this.body.querySelectorAll('[data-shape-field]').forEach(el => {
      el.addEventListener('change', () => { layer.shape[el.dataset.shapeField] = el.value; this.app.commitMutation('修改形状颜色'); });
    });
    this.body.querySelectorAll('[data-add-shape-item]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.addShapeItem;
        if (k === 'hole') {
          const item = createShapeItem('ellipse', { rx: 45, ry: 45, name: '中心孔洞' });
          item.path.value.vertices.reverse();
          layer.shape.items.push(item);
        } else {
          layer.shape.items.push(createShapeItem(k, { cx: 45, cy: 20 }));
        }
        this.app.commitMutation('添加形状轮廓');
      });
    });
    this.body.querySelector('[data-morph-shape]')?.addEventListener('click', () => {
      const item = layer.shape.items[0];
      if (!item) return;
      const curT = this.app.currentTime;
      if (!item.path.animated) togglePropAnimation(item.path, 0, item.path.value);
      // Create alternating star/ellipse/rect target for immediate visible morphing
      const nextShape = item.path.keyframes.length % 2 === 1
        ? createShapePathEllipse(135, 135, 0, 0)
        : createShapePathRect(230, 130, 0, 0, 18);
      setPropValueAtTime(item.path, curT, nextShape);
      this.app.commitMutation('添加路径形变关键帧');
    });
    this.body.querySelector('[data-add-shape-op]')?.addEventListener('change', (e) => {
      if (!e.target.value) return;
      layer.shape.ops.push(createShapeOp(e.target.value));
      this.app.commitMutation('添加形状操作');
    });
    this.body.querySelectorAll('[data-op-enable]').forEach(cb => {
      cb.addEventListener('change', () => { layer.shape.ops[+cb.dataset.opEnable].enabled = cb.checked; this.app.commitMutation('切换形状操作'); });
    });
    this.body.querySelectorAll('[data-op-bool-mode]').forEach(sel => {
      sel.addEventListener('change', () => { layer.shape.ops[+sel.dataset.opBoolMode].mode = sel.value; this.app.commitMutation('切换布尔模式'); });
    });
    this.body.querySelectorAll('[data-op-move]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [i, d] = btn.dataset.opMove.split(':').map(Number);
        const j = i + d;
        if (j >= 0 && j < layer.shape.ops.length) {
          const [it] = layer.shape.ops.splice(i, 1);
          layer.shape.ops.splice(j, 0, it);
          this.app.commitMutation('调整形状操作顺序');
        }
      });
    });
    this.body.querySelectorAll('[data-op-del]').forEach(btn => {
      btn.addEventListener('click', () => { layer.shape.ops.splice(+btn.dataset.opDel, 1); this.app.commitMutation('删除形状操作'); });
    });

    // 5. Puppet Pins
    const cfg = layer.type === 'shape' ? layer.shape : layer.type === 'text' ? layer.text : null;
    this.body.querySelector('[data-puppet-enable]')?.addEventListener('change', (e) => {
      if (cfg) { cfg.puppetEnabled = e.target.checked; this.app.commitMutation('切换图钉变形'); }
    });
    this.body.querySelector('[data-add-puppet-pin]')?.addEventListener('click', () => {
      if (!cfg) return;
      cfg.puppetEnabled = true;
      const idx = (cfg.puppetPins || []).length;
      const offsets = [[-60, -40], [60, -40], [0, 60], [-50, 50]];
      const [px, py] = offsets[idx % offsets.length];
      cfg.puppetPins.push(createPuppetPin(px, py, `图钉 ${idx + 1}`));
      this.app.commitMutation('添加图钉');
    });
    this.body.querySelectorAll('[data-del-puppet-pin]').forEach(btn => {
      btn.addEventListener('click', () => { cfg?.puppetPins.splice(+btn.dataset.delPuppetPin, 1); this.app.commitMutation('删除图钉'); });
    });

    // 6. Geo3D & Material
    this.body.querySelectorAll('[data-geo3d-field]').forEach(el => {
      el.addEventListener('change', () => { layer.geo3d[el.dataset.geo3dField] = el.value; this.app.commitMutation('修改三维几何设置'); });
    });
    this.body.querySelectorAll('[data-geo3d-bool]').forEach(cb => {
      cb.addEventListener('change', () => { layer.geo3d[cb.dataset.geo3dBool] = cb.checked; this.app.commitMutation('修改阴影开关'); });
    });
    this.body.querySelectorAll('[data-geo3d-field-link]').forEach(cb => {
      cb.addEventListener('change', () => {
        const fid = cb.dataset.geo3dFieldLink;
        const set = new Set(layer.geo3d.fieldIds || []);
        if (cb.checked) set.add(fid); else set.delete(fid);
        layer.geo3d.fieldIds = [...set];
        this.app.commitMutation('关联空间场');
      });
    });
    this.body.querySelectorAll('[data-mat-field]').forEach(el => {
      el.addEventListener('change', () => { layer.material[el.dataset.matField] = el.value; this.app.commitMutation('修改材质颜色'); });
    });
    this.body.querySelectorAll('[data-mat-num]').forEach(el => {
      el.addEventListener('change', () => { layer.material[el.dataset.matNum] = Number(el.value); this.app.commitMutation('修改材质细节'); });
    });

    // 7. Light / Field / Particle / Precomp / Audio
    this.body.querySelectorAll('[data-light-field]').forEach(el => {
      el.addEventListener('change', () => { layer.light[el.dataset.lightField] = el.value; this.app.commitMutation('修改灯光'); });
    });
    this.body.querySelectorAll('[data-light-bool]').forEach(cb => {
      cb.addEventListener('change', () => { layer.light[cb.dataset.lightBool] = cb.checked; this.app.commitMutation('修改灯光阴影'); });
    });
    this.body.querySelectorAll('[data-field-prop]').forEach(el => {
      el.addEventListener('change', () => { layer.field[el.dataset.fieldProp] = el.value; this.app.commitMutation('修改空间场'); });
    });
    this.body.querySelector('[data-add-emitter]')?.addEventListener('click', () => {
      const baseEm = cloneVal(layer.particle.emitters[0]);
      baseEm.id = nextId('em');
      baseEm.name = `发射器 ${layer.particle.emitters.length + 1}`;
      layer.particle.emitters.push(baseEm);
      this.app.commitMutation('添加粒子发射器');
    });
    this.body.querySelectorAll('[data-del-emitter]').forEach(btn => {
      btn.addEventListener('click', () => { layer.particle.emitters.splice(+btn.dataset.delEmitter, 1); this.app.commitMutation('删除发射器'); });
    });
    this.body.querySelectorAll('[data-em-bool]').forEach(cb => {
      cb.addEventListener('change', () => { const [i, k] = cb.dataset.emBool.split(':'); layer.particle.emitters[+i][k] = cb.checked; this.app.commitMutation('切换发射器'); });
    });
    this.body.querySelectorAll('[data-em-field]').forEach(el => {
      el.addEventListener('change', () => { const [i, k] = el.dataset.emField.split(':'); layer.particle.emitters[+i][k] = el.value; this.app.commitMutation('修改发射器'); });
    });
    this.body.querySelectorAll('[data-part-num]').forEach(el => {
      el.addEventListener('change', () => { layer.particle[el.dataset.partNum] = Number(el.value); this.app.commitMutation('修改粒子参数'); });
    });
    this.body.querySelectorAll('[data-part-bool]').forEach(cb => {
      cb.addEventListener('change', () => { layer.particle[cb.dataset.partBool] = cb.checked; this.app.commitMutation('切换粒子拖尾'); });
    });
    this.body.querySelectorAll('[data-part-field]').forEach(cb => {
      cb.addEventListener('change', () => {
        const s = new Set(layer.particle.fieldIds || []);
        if (cb.checked) s.add(cb.dataset.partField); else s.delete(cb.dataset.partField);
        layer.particle.fieldIds = [...s];
        this.app.commitMutation('绑定粒子空间场');
      });
    });
    this.body.querySelectorAll('[data-part-col]').forEach(cb => {
      cb.addEventListener('change', () => {
        const s = new Set(layer.particle.colliderLayerIds || []);
        if (cb.checked) s.add(cb.dataset.partCol); else s.delete(cb.dataset.partCol);
        layer.particle.colliderLayerIds = [...s];
        this.app.commitMutation('绑定碰撞网格');
      });
    });
    this.body.querySelectorAll('[data-pc-field]').forEach(el => {
      el.addEventListener('change', () => { layer.precomp[el.dataset.pcField] = el.value; this.app.commitMutation('修改预合成引用'); });
    });
    this.body.querySelectorAll('[data-pc-num]').forEach(el => {
      el.addEventListener('change', () => { layer.precomp[el.dataset.pcNum] = Number(el.value); this.app.commitMutation('修改预合成起始时间'); });
    });
    this.body.querySelectorAll('[data-pc-bool]').forEach(cb => {
      cb.addEventListener('change', () => { layer.precomp[cb.dataset.pcBool] = cb.checked; this.app.commitMutation('切换时间重映射'); });
    });
    this.body.querySelectorAll('[data-aud-field]').forEach(el => {
      el.addEventListener('change', () => { layer.audio[el.dataset.audField] = el.value; this.app.commitMutation('切换音色'); });
    });
    this.body.querySelector('[data-add-audio-ev]')?.addEventListener('click', () => {
      layer.audio.events.push({ t: Number(this.app.currentTime.toFixed(2)), duration: 1.0, velocity: 0.85, note: 140 });
      layer.audio.events.sort((a, b) => a.t - b.t);
      this.app.commitMutation('添加音效触发点');
    });
    this.body.querySelectorAll('[data-aud-ev]').forEach(el => {
      el.addEventListener('change', () => {
        const [i, k] = el.dataset.audEv.split(':');
        layer.audio.events[+i][k] = Number(el.value);
        this.app.commitMutation('修改音效事件');
      });
    });
    this.body.querySelectorAll('[data-del-aud-ev]').forEach(btn => {
      btn.addEventListener('click', () => { layer.audio.events.splice(+btn.dataset.delAudEv, 1); this.app.commitMutation('删除音效事件'); });
    });

    // 8. Masks & Effects
    this.body.querySelectorAll('[data-add-mask]').forEach(btn => {
      btn.addEventListener('click', () => { layer.masks.push(createMask(btn.dataset.addMask)); this.app.commitMutation('添加蒙版'); });
    });
    this.body.querySelectorAll('[data-mask-inv]').forEach(cb => {
      cb.addEventListener('change', () => { layer.masks[+cb.dataset.maskInv].inverted = cb.checked; this.app.commitMutation('反转蒙版'); });
    });
    this.body.querySelectorAll('[data-mask-mode]').forEach(sel => {
      sel.addEventListener('change', () => { layer.masks[+sel.dataset.maskMode].mode = sel.value; this.app.commitMutation('修改蒙版模式'); });
    });
    this.body.querySelectorAll('[data-del-mask]').forEach(btn => {
      btn.addEventListener('click', () => { layer.masks.splice(+btn.dataset.delMask, 1); this.app.commitMutation('删除蒙版'); });
    });
    this.body.querySelector('[data-add-effect]')?.addEventListener('change', (e) => {
      if (!e.target.value) return;
      layer.effects.push(createEffect(e.target.value));
      this.app.commitMutation('添加效果');
    });
    this.body.querySelectorAll('[data-fx-enable]').forEach(cb => {
      cb.addEventListener('change', () => { layer.effects[+cb.dataset.fxEnable].enabled = cb.checked; this.app.commitMutation('切换效果'); });
    });
    this.body.querySelectorAll('[data-fx-color]').forEach(el => {
      el.addEventListener('change', () => { const [i, k] = el.dataset.fxColor.split(':'); layer.effects[+i].params[k] = el.value; this.app.commitMutation('修改效果颜色'); });
    });
    this.body.querySelectorAll('[data-fx-move]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [i, d] = btn.dataset.fxMove.split(':').map(Number);
        const j = i + d;
        if (j >= 0 && j < layer.effects.length) {
          const [it] = layer.effects.splice(i, 1);
          layer.effects.splice(j, 0, it);
          this.app.commitMutation('调整效果顺序');
        }
      });
    });
    this.body.querySelectorAll('[data-fx-del]').forEach(btn => {
      btn.addEventListener('click', () => { layer.effects.splice(+btn.dataset.fxDel, 1); this.app.commitMutation('删除效果'); });
    });
  }
}

function fmtNum(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  return Math.abs(n) >= 100 ? n.toFixed(1).replace(/\.0$/, '') : n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}
