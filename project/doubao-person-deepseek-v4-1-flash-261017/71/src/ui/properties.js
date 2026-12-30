// 属性面板：图层类型专属参数、变换、蒙版、效果、表达式、节点来源、粒子 / 场 / 摄像机 / 灯光 / 音色
import {
  isProp, createMask, createShapeItem, createShapeOp, createTextAnimator, createPin, makeEffect, createEmitter,
  BLEND_MODE_NAMES
} from '../core/project.js';
import { createColliderTarget } from '../core/particles.js';
import { makeProp, findKeyframeIndex } from '../core/property.js';
import { TONE_PRESETS, updateToneParams } from '../core/audio.js';
import { FIELD_TYPE_NAMES } from '../core/fields.js';
import { NODE_DEFS, ensureNodeGraph, addNode, connectNodes } from '../core/nodes.js';
import { typeMeta, svgIcon, animatableProp } from './prop-utils.js';
import { numField, vecField, colorField, selectField, checkField, textInput, miniBtn, el, fmtNum } from './widgets.js';

const DEFAULT_OPEN = new Set(['layer', 'transform', 'text', 'shape', 'solid3d', 'particles', 'field', 'camera', 'light', 'precomp', 'tone', 'comp']);
const EMITTER_KEYS = ['position', 'curve', 'rate', 'emitStart', 'emitEnd', 'burst', 'speed', 'speedVar', 'direction', 'spread', 'inheritVelocity', 'lifetime', 'lifetimeVar', 'size', 'sizeEnd', 'colorStart', 'colorEnd', 'opacityStart', 'opacityEnd'];

function div(cls, html) { const d = document.createElement('div'); if (cls) d.className = cls; if (html !== undefined) d.innerHTML = html; return d; }
function clampN(v, a, b) { return Math.min(b, Math.max(a, v)); }
function clamp01(v) { return clampN(v, 0, 1); }

export class PropsView {
  constructor(app) {
    this.app = app;
    this.root = app.dom.rpContent;
    this.emptyEl = app.dom.rpEmpty;
    this.scroller = document.getElementById('rightPanel');
    this._secOpen = new Map();
    this._exprOpen = new Set();
    this._raf = 0;
  }
  scheduleRefresh() {
    const app = this.app;
    if (app._liveFlags) { app._liveFlags.props = true; app._rafLive = true; return; }
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.refresh(); });
  }

  refresh() {
    const app = this.app, comp = app.comp, root = this.root; if (!root) return;
    if (!comp) { this.emptyEl && this.emptyEl.classList.remove('hidden'); root.classList.add('hidden'); root.innerHTML = ''; return; }
    const st = this.scroller ? this.scroller.scrollTop : 0;
    const selLayers = comp.layers.filter(l => app.sel.has(l.id));
    const primary = app.primaryLayer();
    root.innerHTML = '';
    if (!primary) {
      if (selLayers.length === 0) this._renderCompPanel(root, comp);
      else this._renderMulti(root, comp, selLayers);
    } else if (selLayers.length > 1) {
      this._renderMulti(root, comp, selLayers, primary);
    } else {
      this._renderLayer(root, comp, primary);
    }
    if (this.emptyEl) { this.emptyEl.classList.add('hidden'); root.classList.remove('hidden'); }
    if (this.scroller) this.scroller.scrollTop = st;
  }

  // ---------------- 合成设置（未选择图层） ----------------
  _renderCompPanel(root, comp) {
    const app = this.app;
    const head = div('rp-head');
    head.innerHTML = `<div class="type-chip" style="background:${'#6cc7ff'}">合</div><div class="rp-title"><b style="display:block;padding:3px 6px;font-size:13px">${esc(comp.name)}</b><span>合成设置 · ${comp.width}×${comp.height} · ${comp.fps}fps · ${comp.duration}s</span></div>`;
    root.appendChild(head);
    const sec = this._section(root, 'comp', '合成设置', true);
    const b = sec.body;
    this._textRow(b, '合成名称', comp.name, (v) => { const t = v.trim(); if (t) app.mutate('重命名合成', () => { comp.name = t; }); });
    this._numRow(b, '宽度(px)', comp.width, (v) => app.mutate('修改合成尺寸', () => { comp.width = clampN(Math.round(v), 64, 4096); }), { min: 64, max: 4096, step: 10, digits: 0 });
    this._numRow(b, '高度(px)', comp.height, (v) => app.mutate('修改合成尺寸', () => { comp.height = clampN(Math.round(v), 64, 4096); }), { min: 64, max: 4096, step: 10, digits: 0 });
    this._numRow(b, '帧率(fps)', comp.fps, (v) => app.mutate('修改帧率', () => { comp.fps = clampN(Math.round(v), 1, 120); }), { min: 1, max: 120, step: 1, digits: 0 });
    this._numRow(b, '时长(秒)', comp.duration, (v) => app.mutate('修改合成时长', () => { comp.duration = clampN(v, 0.5, 600); comp.workArea = comp.workArea || { start: 0, end: comp.duration }; comp.workArea.end = Math.min(comp.workArea.end ?? comp.duration, comp.duration); }), { min: 0.5, max: 600, step: 0.5, digits: 2 });
    // 背景色
    const row = div('prop-row'); const lb = div('p-label'); lb.innerHTML = '<span class="sp-key"></span><span class="p-name" style="cursor:default">背景颜色</span>'; row.appendChild(lb);
    const ctrl = div('p-ctrl');
    const bg = Array.isArray(comp.bgColor) ? comp.bgColor : [0.035, 0.032, 0.04, 1];
    ctrl.appendChild(colorField({
      value: bg,
      onLive: (v) => { app.beginTx('修改背景颜色'); comp.bgColor = v.slice(); app.liveUpdate({ fromProps: true }); },
      onCommit: (v) => { comp.bgColor = v.slice(); if (app.history.tx) app.endTx(); else app.mutate('修改背景颜色', () => { comp.bgColor = v.slice(); }); }
    }));
    row.appendChild(ctrl); b.appendChild(row);
    // 工作区
    const wa = comp.workArea || { start: 0, end: comp.duration };
    this._numRow(b, '工作区开始', wa.start ?? 0, (v) => app.mutate('修改工作区', () => { comp.workArea = comp.workArea || { start: 0, end: comp.duration }; comp.workArea.start = clampN(v, 0, comp.workArea.end - 0.05); }), { min: 0, max: comp.duration, step: 0.1, digits: 2 });
    this._numRow(b, '工作区结束', wa.end ?? comp.duration, (v) => app.mutate('修改工作区', () => { comp.workArea = comp.workArea || { start: 0, end: comp.duration }; comp.workArea.end = clampN(v, comp.workArea.start + 0.05, comp.duration); }), { min: 0, max: comp.duration, step: 0.1, digits: 2 });
    // 运动模糊
    const mb = comp.motionBlur || (comp.motionBlur = { enabled: false, shutterAngle: 180, shutterPhase: -90, samples: 6 });
    const r2 = div('prop-row'); const l2 = div('p-label'); l2.innerHTML = '<span class="sp-key"></span><span class="p-name" style="cursor:default">运动模糊</span>'; r2.appendChild(l2);
    const c2 = div('p-ctrl'); c2.appendChild(checkField({ checked: !!mb.enabled, label: '启用合成运动模糊', onChange: (v) => app.mutate('切换运动模糊', () => { comp.motionBlur.enabled = v; }) }));
    r2.appendChild(c2); b.appendChild(r2);
    if (mb.enabled) {
      this._numRow(b, '快门角度(°)', mb.shutterAngle ?? 180, (v) => app.mutate('修改快门角度', () => { comp.motionBlur.shutterAngle = clampN(v, 0, 720); }), { min: 0, max: 720, step: 5, digits: 1 });
      this._numRow(b, '采样数', mb.samples ?? 6, (v) => app.mutate('修改采样数', () => { comp.motionBlur.samples = clampN(Math.round(v), 1, 16); }), { min: 1, max: 16, step: 1, digits: 0 });
    }
    // 提示
    const sec2 = this._section(root, 'compTips', '快速开始', true);
    sec2.body.innerHTML = `<div class="sec-empty" style="padding:2px 6px 2px;line-height:1.8">
      1. 在左侧「添加图层」创建 文字 / 形状 / 三维几何 / 粒子 / 场 / 摄像机 / 灯光 / 音色 等图层。<br>
      2. 选中图层后在画布直接拖动、缩放、旋转；按 <b>G</b> 钢笔绘制路径，<b>V</b> 选择，<b>A</b> 路径编辑。<br>
      3. 属性名前的小菱形（秒表）开启关键帧动画，时间轴下方切换「曲线」查看/编辑缓动，切换「节点」搭建程序化几何。<br>
      4. 按 <b>空格</b> 播放，点右上角 <b>示例</b> 载入完整的 15 秒「锻字」演示工程。
    </div>`;
    const btnWrap = div('sec-add-row'); btnWrap.style.padding = '4px 6px';
    btnWrap.appendChild(miniBtn('载入「锻字」示例', '载入完整的 15 秒演示工程', () => app.loadDemo(app.comp.layers.length > 0)));
    sec2.body.appendChild(btnWrap);
  }

  // ---------------- 多选 ----------------
  _renderMulti(root, comp, layers, primary) {
    const app = this.app;
    const head = div('rp-head');
    head.innerHTML = `<div class="type-chip" style="background:#8a94ab">多</div><div class="rp-title"><b style="display:block;padding:3px 6px;font-size:13px">已选择 ${layers.length} 个图层</b><span>点击下方图层名可切换主选图层</span></div>`;
    root.appendChild(head);
    const sec = this._section(root, 'multi', '所选图层', true);
    for (const l of layers) {
      const meta = typeMeta(l.type);
      const card = div('item-card' + (primary && primary.id === l.id ? ' sel-card' : ''));
      const hd = div('item-head');
      hd.innerHTML = `<span class="type-chip" style="width:18px;height:18px;border-radius:4px;display:grid;place-items:center;font-size:10px;font-weight:700;color:#0c0f15;background:${meta.color}">${meta.short}</span><span class="ih-title">${esc(l.name)}</span><span class="ih-badge">${meta.label}</span>`;
      hd.addEventListener('click', () => app.select([l.id], { primary: l.id }));
      card.appendChild(hd); sec.body.appendChild(card);
    }
    const row = div('sec-add-row');
    row.appendChild(miniBtn('删除所选', '删除所有选中的图层（Delete）', () => app.deleteSelectedLayers(), 'danger'));
    row.appendChild(miniBtn('复制所选', '复制所有选中的图层（Ctrl+D）', () => app.duplicateSelectedLayers()));
    if (layers.length >= 1) row.appendChild(miniBtn('预合成所选', '把所选图层封装进新的预合成（Ctrl+Shift+C）', () => app.precomposeSelected()));
    sec.body.appendChild(row);
  }

  // ---------------- 单图层检查器 ----------------
  _renderLayer(root, comp, layer) {
    const app = this.app, meta = typeMeta(layer.type);
    // 顶部标题栏
    const head = div('rp-head');
    const chip = div('type-chip', meta.short); chip.style.background = meta.color; head.appendChild(chip);
    const title = div('rp-title');
    const nameInp = document.createElement('input'); nameInp.type = 'text'; nameInp.value = layer.name; nameInp.spellcheck = false; nameInp.title = '重命名图层';
    nameInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameInp.blur(); if (e.key === 'Escape') { nameInp.value = layer.name; nameInp.blur(); } });
    nameInp.addEventListener('blur', () => { const v = nameInp.value.trim(); if (v && v !== layer.name) app.renameLayer(layer, v); else nameInp.value = layer.name; });
    title.appendChild(nameInp);
    const sub = document.createElement('span'); sub.textContent = `${meta.label} · ${layer.id}${layer.threeD ? ' · 3D' : ''}`; title.appendChild(sub);
    head.appendChild(title);
    head.appendChild(miniBtn(svgIcon('copy', 12), '复制图层 (Ctrl+D)', () => app.duplicateSelectedLayers()));
    head.appendChild(miniBtn(svgIcon('trash', 12), '删除图层 (Delete)', () => app.deleteSelectedLayers()));
    root.appendChild(head);

    // 图层通用
    this._renderLayerSection(root, comp, layer);
    // 变换
    const trSec = this._section(root, 'transform', '变换', true);
    const T = layer.transform;
    for (const k of ['anchor', 'position', 'scale', 'rotation', 'rotationX', 'rotationY', 'opacity']) {
      if (T[k]) this._propRow(trSec.body, T[k], layer, { label: T[k].label || k });
    }
    // 类型专属
    if (layer.type === 'text') this._renderText(root, comp, layer);
    else if (layer.type === 'shape') this._renderShape(root, comp, layer);
    else if (layer.type === 'solid3d') this._renderSolid3d(root, comp, layer);
    else if (layer.type === 'particles') this._renderParticles(root, comp, layer);
    else if (layer.type === 'field') this._renderField(root, comp, layer);
    else if (layer.type === 'camera') this._renderCamera(root, comp, layer);
    else if (layer.type === 'light') this._renderLight(root, comp, layer);
    else if (layer.type === 'precomp') this._renderPrecomp(root, comp, layer);
    else if (layer.type === 'tone') this._renderTone(root, comp, layer);
    else if (layer.type === 'adjustment') {
      const s = this._section(root, 'adj', '调整层', true);
      s.body.innerHTML = '<div class="sec-empty" style="line-height:1.7">调整层不直接绘制内容：它会把下方所有图层的合成结果作为输入，再叠加本层的「效果」（模糊 / 发光 / 投影 / HSL / 辉光）与不透明度。</div>';
    }
    // 蒙版
    this._renderMasks(root, comp, layer);
    // 效果
    this._renderEffects(root, comp, layer);
  }

  _renderLayerSection(root, comp, layer) {
    const app = this.app;
    const sec = this._section(root, 'layer', '图层', true); const b = sec.body;
    const fps = comp.fps || 30;
    this._numRow(b, '入点(秒)', layer.inPoint, (v) => { const nv = clampN(v, 0, layer.outPoint - 1 / fps); app.mutate('修改入点', () => { layer.inPoint = Math.round(nv * fps) / fps; }); }, { min: 0, max: comp.duration, step: 1 / fps, digits: 3 });
    this._numRow(b, '出点(秒)', layer.outPoint, (v) => { const nv = clampN(v, layer.inPoint + 1 / fps, comp.duration); app.mutate('修改出点', () => { layer.outPoint = Math.round(nv * fps) / fps; }); }, { min: 0, max: comp.duration, step: 1 / fps, digits: 3 });
    this._numRow(b, '起始时间(秒)', layer.startTime || 0, (v) => { app.mutate('修改起始时间', () => { layer.startTime = Math.round(v * fps) / fps; }); }, { min: -comp.duration, max: comp.duration, step: 1 / fps, digits: 3 });
    // 混合模式
    this._selectRow(b, '混合模式', Object.keys(BLEND_MODE_NAMES).map(k => ({ value: k, label: BLEND_MODE_NAMES[k] })), layer.blendMode || 'normal', (v) => app.mutate('修改混合模式', () => { layer.blendMode = v; }));
    // 父级
    const isDesc = (cand) => { let p = cand, g = 0; while (p && p.parentId && g++ < 60) { if (p.parentId === layer.id) return true; p = comp.layers.find(x => x.id === p.parentId); } return false; };
    const parentOpts = [{ value: '', label: '无' }, ...comp.layers.filter(l => l.id !== layer.id && !isDesc(l)).map(l => ({ value: l.id, label: `${l.name} · ${typeMeta(l.type).label}` }))];
    this._selectRow(b, '父级', parentOpts, layer.parentId || '', (v) => app.setParent(layer, v || null));
    // 轨道遮罩
    if (layer.type !== 'tone') {
      const m = layer.matte || (layer.matte = { sourceId: null, mode: 'alpha', invert: false });
      const srcOpts = [{ value: '', label: '无' }, ...comp.layers.filter(l => l.id !== layer.id).map(l => ({ value: l.id, label: `${l.name} · ${typeMeta(l.type).label}` }))];
      this._selectRow(b, '轨道遮罩源', srcOpts, m.sourceId || '', (v) => app.mutate('设置轨道遮罩', () => { layer.matte.sourceId = v || null; }));
      if (m.sourceId) {
        this._selectRow(b, '遮罩模式', [{ value: 'alpha', label: 'Alpha 通道' }, { value: 'luma', label: '亮度' }], m.mode || 'alpha', (v) => app.mutate('修改遮罩模式', () => { layer.matte.mode = v; }));
        const r = div('prop-row'); r.appendChild(div('p-label', '<span></span>'));
        const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!m.invert, label: '反转遮罩', onChange: (v) => app.mutate('反转遮罩', () => { layer.matte.invert = v; }) }));
        r.appendChild(c); b.appendChild(r);
      }
      const users = comp.layers.filter(l => l.matte && l.matte.sourceId === layer.id);
      if (users.length) {
        const n = div('sec-empty'); n.style.color = 'var(--accent)';
        n.textContent = `本图层正作为「${users.map(u => u.name).join('、')}」的轨道遮罩源：它不会单独出现在画面里。`;
        b.appendChild(n);
      }
    }
    // 标志位
    const flagRow = div('prop-row'); flagRow.appendChild(div('p-label', '<span></span>'));
    const fc = div('p-ctrl');
    if (['shape', 'text', 'precomp'].includes(layer.type)) fc.appendChild(checkField({ checked: !!layer.threeD, label: '3D 图层', title: '让图层参与三维空间（摄像机 / 灯光 / 挤出）', onChange: (v) => app.mutate('切换三维图层', () => { layer.threeD = v; }) }));
    fc.appendChild(checkField({ checked: !!layer.motionBlur, label: '运动模糊', title: '开启合成运动模糊后生效', onChange: (v) => app.mutate('切换运动模糊', () => { layer.motionBlur = v; }) }));
    if (['shape', 'text', 'solid3d', 'precomp'].includes(layer.type)) {
      fc.appendChild(checkField({ checked: layer.castShadow !== false, label: '投影', onChange: (v) => app.mutate('切换投影', () => { layer.castShadow = v; }) }));
      fc.appendChild(checkField({ checked: layer.receiveShadow !== false, label: '接收阴影', onChange: (v) => app.mutate('切换接收阴影', () => { layer.receiveShadow = v; }) }));
    }
    flagRow.appendChild(fc); b.appendChild(flagRow);
  }

  // ---------------- 文字 ----------------
  _renderText(root, comp, layer) {
    const app = this.app, txt = layer.text;
    const sec = this._section(root, 'text', '文字', true); const b = sec.body;
    // 内容
    const row = div('prop-row'); row.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">文字内容</span>'));
    const ctrl = div('p-ctrl'); const ta = textInput({ value: txt.content || '', multiline: true, rows: 2, onChange: (v) => app.mutate('修改文字内容', () => { txt.content = v; }) });
    ta.classList.add('full'); ctrl.appendChild(ta); row.appendChild(ctrl); b.appendChild(row);
    this._selectRow(b, '对齐', [{ value: 'left', label: '左对齐' }, { value: 'center', label: '居中' }, { value: 'right', label: '右对齐' }], txt.align || 'center', (v) => app.mutate('修改文字对齐', () => { txt.align = v; }));
    const fontOpts = [{ value: 'ForgeSerif', label: 'Forge Serif（内嵌宋体粗）' }];
    this._selectRow(b, '字体', fontOpts, txt.font || 'ForgeSerif', (v) => app.mutate('修改字体', () => { txt.font = v; }));
    for (const k of ['fontSize', 'lineHeight', 'tracking', 'fill']) if (txt[k]) this._propRow(b, txt[k], layer);
    // 描边
    if (txt.stroke) {
      const st = txt.stroke;
      const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">描边</span>'));
      const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!st.enabled, label: '启用描边', onChange: (v) => app.mutate('切换文字描边', () => { st.enabled = v; }) })); r.appendChild(c); b.appendChild(r);
      if (st.enabled) { if (st.color) this._propRow(b, st.color, layer, { sub: true }); if (st.width) this._propRow(b, st.width, layer, { sub: true }); }
    }
    // 文字动画器
    const anims = txt.animators || (txt.animators = []);
    this._subHead(b, '文字动画器', [miniBtn('＋ 添加动画器', '添加按字符/词/行区间作用的文字动画器', () => app.mutate('添加文字动画器', () => { const a = createTextAnimator(app.project); a.name = '动画器 ' + (anims.length + 1); anims.push(a); }))]);
    if (!anims.length) b.appendChild(div('sec-empty', '还没有文字动画器：添加后可按字符区间错位地推入、翻转、淡入。'));
    for (let i = 0; i < anims.length; i++) {
      const a = anims[i];
      const card = div('item-card');
      const hd = div('item-head');
      hd.appendChild(checkField({ checked: a.enabled !== false, onChange: (v) => app.mutate('切换动画器', () => { a.enabled = v; }) }));
      const ti = document.createElement('input'); ti.className = 'inp'; ti.value = a.name || ('动画器 ' + (i + 1)); ti.style.flex = '1'; ti.style.height = '20px';
      ti.addEventListener('change', () => { const v = ti.value.trim(); if (v && v !== a.name) app.mutate('重命名动画器', () => { a.name = v; }); });
      hd.appendChild(ti); card.appendChild(hd);
      const rr = div('prop-row'); rr.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">作用范围</span>'));
      const rc = div('p-ctrl');
      rc.appendChild(selectField({ value: a.range || 'char', options: [{ value: 'char', label: '逐字符' }, { value: 'word', label: '逐词' }, { value: 'line', label: '逐行' }], onChange: (v) => app.mutate('修改动画器范围', () => { a.range = v; }) }));
      rc.appendChild(miniBtn(svgIcon('trash', 11), '删除动画器', () => app.mutate('删除文字动画器', () => { anims.splice(i, 1); })));
      rr.appendChild(rc); card.appendChild(rr);
      for (const k of ['start', 'end', 'offset', 'softness', 'position', 'rotation', 'scale', 'opacity']) if (a[k]) this._propRow(card, a[k], layer, { sub: true });
      b.appendChild(card);
    }
    // 挤出 / 材质 / 变形
    if (txt.extrude) this._renderExtrude(root, layer, txt.extrude);
    if (txt.material) this._renderMaterial(root, layer, txt.material);
    if (txt.deform) this._renderDeform(root, comp, layer, txt.deform);
  }

  // ---------------- 形状 ----------------
  _renderShape(root, comp, layer) {
    const app = this.app, shape = layer.shape;
    const sec = this._section(root, 'shape', '形状', true); const b = sec.body;
    // 来源图层
    const srcOpts = [{ value: '', label: '（无：只用下方形状项）' }, ...comp.layers.filter(l => l.id !== layer.id && (l.type === 'shape' || l.type === 'text')).map(l => ({ value: l.id, label: `${l.name} · ${typeMeta(l.type).label}` }))];
    this._selectRow(b, '基础轮廓来源', srcOpts, shape.source?.layerId || '', (v) => app.mutate('修改形状来源', () => { shape.source = shape.source || {}; shape.source.layerId = v || null; }));
    // 形状项
    const items = shape.items || (shape.items = []);
    this._subHead(b, '形状项', [
      miniBtn('＋ 矩形', '添加矩形形状项', () => app.mutate('添加矩形', () => { shape.items.push(createShapeItem(app.project, 'rect', '矩形 ' + (shape.items.length + 1))); })),
      miniBtn('＋ 椭圆', '添加椭圆形状项', () => app.mutate('添加椭圆', () => { shape.items.push(createShapeItem(app.project, 'ellipse', '椭圆 ' + (shape.items.length + 1))); })),
      miniBtn('＋ 路径', '添加路径形状项（用钢笔在画布画新路径更快捷）', () => app.mutate('添加路径', () => { shape.items.push(createShapeItem(app.project, 'path', '路径 ' + (shape.items.length + 1))); }))
    ]);
    if (!items.length) b.appendChild(div('sec-empty', '没有形状项：添加矩形/椭圆/路径，或在画布用钢笔工具 (G) 绘制新路径。'));
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const card = div('item-card');
      const hd = div('item-head');
      hd.appendChild(checkField({ checked: it.enabled !== false, onChange: (v) => app.mutate('切换形状项', () => { it.enabled = v; }) }));
      const ti = document.createElement('input'); ti.className = 'inp'; ti.value = it.name || ''; ti.style.flex = '1'; ti.style.height = '20px'; ti.title = '形状项名称';
      ti.addEventListener('change', () => { const v = ti.value.trim(); if (v) app.mutate('重命名形状项', () => { it.name = v; }); });
      hd.appendChild(ti);
      const badge = document.createElement('span'); badge.className = 'ih-badge'; badge.textContent = it.type === 'rect' ? '矩形' : it.type === 'ellipse' ? '椭圆' : '路径'; hd.appendChild(badge);
      hd.appendChild(miniBtn(svgIcon('trash', 11), '删除形状项', () => app.mutate('删除形状项', () => { items.splice(i, 1); })));
      card.appendChild(hd);
      for (const k of Object.keys(it)) {
        if (!isProp(it[k])) continue;
        const isPath = k === 'path';
        this._propRow(card, it[k], layer, { sub: true, ...(isPath ? { editPath: { kind: 'item', id: it.id } } : {}) });
      }
      b.appendChild(card);
    }
    // 形状操作
    const ops = shape.ops || (shape.ops = []);
    this._subHead(b, '形状操作（按顺序执行）', [
      miniBtn('＋ 修剪', '修剪路径（描边/填充的起止百分比动画）', () => app.mutate('添加修剪路径', () => { shape.ops.push(createShapeOp(app.project, 'trim')); })),
      miniBtn('＋ 重复器', '沿位移/旋转阶梯复制形状', () => app.mutate('添加重复器', () => { shape.ops.push(createShapeOp(app.project, 'repeater')); })),
      miniBtn('＋ 布尔', '与其它形状项做并集/差集/交集', () => app.mutate('添加布尔运算', () => { shape.ops.push(createShapeOp(app.project, 'boolean', { itemId: shape.items[1]?.id || shape.items[0]?.id || '' })); })),
      miniBtn('＋ 形变', '在两个形状项之间做路径形变动画', () => app.mutate('添加路径形变', () => { shape.ops.push(createShapeOp(app.project, 'morph', { fromItemId: shape.items[0]?.id || '', toItemId: shape.items[1]?.id || shape.items[0]?.id || '' })); }))
    ]);
    if (!ops.length) b.appendChild(div('sec-empty', '没有形状操作。'));
    const itemOpts = [{ value: '', label: '（无）' }, ...items.map(it => ({ value: it.id, label: it.name || it.id }))];
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      const card = div('item-card');
      const hd = div('item-head');
      hd.appendChild(checkField({ checked: op.enabled !== false, onChange: (v) => app.mutate('切换形状操作', () => { op.enabled = v; }) }));
      const ti = document.createElement('input'); ti.className = 'inp'; ti.value = op.name || ''; ti.style.flex = '1'; ti.style.height = '20px';
      ti.addEventListener('change', () => { const v = ti.value.trim(); if (v) app.mutate('重命名形状操作', () => { op.name = v; }); });
      hd.appendChild(ti); card.appendChild(hd);
      const del = miniBtn(svgIcon('trash', 11), '删除操作', () => app.mutate('删除形状操作', () => { ops.splice(i, 1); }));
      hd.appendChild(del);
      if (op.type === 'boolean') {
        this._selectRow(card, '运算', [{ value: 'union', label: '并集' }, { value: 'subtract', label: '差集' }, { value: 'intersect', label: '交集' }], op.op || 'union', (v) => app.mutate('修改布尔运算', () => { op.op = v; }), { sub: true });
        this._selectRow(card, '目标形状项', itemOpts, op.itemId || '', (v) => app.mutate('修改布尔目标', () => { op.itemId = v; }), { sub: true });
      } else if (op.type === 'morph') {
        this._selectRow(card, '起始形状项', itemOpts, op.fromItemId || '', (v) => app.mutate('修改形变起点', () => { op.fromItemId = v; }), { sub: true });
        this._selectRow(card, '目标形状项', itemOpts, op.toItemId || '', (v) => app.mutate('修改形变终点', () => { op.toItemId = v; }), { sub: true });
      }
      for (const k of Object.keys(op)) { if (isProp(op[k])) this._propRow(card, op[k], layer, { sub: true }); }
      b.appendChild(card);
    }
    // 样式
    const style = shape.style || (shape.style = {});
    if (style.fill) {
      const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">填充</span>'));
      const c = div('p-ctrl'); c.appendChild(checkField({ checked: style.fill.enabled !== false, label: '启用填充', onChange: (v) => app.mutate('切换填充', () => { style.fill.enabled = v; }) })); r.appendChild(c); b.appendChild(r);
      if (style.fill.enabled !== false && style.fill.color) this._propRow(b, style.fill.color, layer, { sub: true });
    }
    if (style.stroke) {
      const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">描边</span>'));
      const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!style.stroke.enabled, label: '启用描边', onChange: (v) => app.mutate('切换描边', () => { style.stroke.enabled = v; }) })); r.appendChild(c); b.appendChild(r);
      if (style.stroke.enabled) { if (style.stroke.color) this._propRow(b, style.stroke.color, layer, { sub: true }); if (style.stroke.width) this._propRow(b, style.stroke.width, layer, { sub: true }); }
    }
    if (layer.extrude) this._renderExtrude(root, layer, layer.extrude);
    if (layer.material) this._renderMaterial(root, layer, layer.material);
    if (layer.deform) this._renderDeform(root, comp, layer, layer.deform);
  }

  // ---------------- 三维几何 ----------------
  _renderSolid3d(root, comp, layer) {
    const app = this.app;
    const sec = this._section(root, 'solid3d', '三维几何', true); const b = sec.body;
    const src = layer.source || (layer.source = { kind: 'node', layerId: null, nodeId: null });
    this._selectRow(b, '来源类型', [
      { value: 'node', label: '节点图输出（程序化几何）' },
      { value: 'shape', label: '来源形状图层' },
      { value: 'text', label: '来源文字图层' },
      { value: 'box', label: '立方体（200³）' },
      { value: 'cylinder', label: '圆柱（r70 h200）' }
    ], src.kind || 'shape', (v) => app.mutate('修改几何来源', () => {
      src.kind = v;
      if (v === 'node' && !src.nodeId) { const g = comp.nodeGraph; const out = g && g.nodes.find(n => n.type === 'outDisplay') || (g && g.nodes[0]); src.nodeId = out ? out.id : null; }
      if ((v === 'shape' || v === 'text') && !src.layerId) { const cand = comp.layers.find(l => l.id !== layer.id && (v === 'text' ? l.type === 'text' : l.type === 'shape')); src.layerId = cand ? cand.id : null; }
    }));
    const g = ensureNodeGraph(comp);
    if (src.kind === 'node') {
      const nodeOpts = [{ value: '', label: '（未选择节点）' }, ...g.nodes.map(n => ({ value: n.id, label: `${n.name || ''} · ${(NODE_DEFS[n.type] && NODE_DEFS[n.type].title) || n.type}` }))];
      this._selectRow(b, '输出节点', nodeOpts, src.nodeId || '', (v) => app.mutate('选择输出节点', () => { src.nodeId = v || null; }));
    } else if (src.kind === 'shape' || src.kind === 'text') {
      const want = src.kind;
      const cands = comp.layers.filter(l => l.id !== layer.id && (want === 'shape' ? l.type === 'shape' : l.type === 'text'));
      this._selectRow(b, want === 'shape' ? '形状图层' : '文字图层', [{ value: '', label: '（未选择）' }, ...cands.map(l => ({ value: l.id, label: l.name }))], src.layerId || '', (v) => app.mutate('选择来源图层', () => { src.layerId = v || null; }));
      if (!cands.length) b.appendChild(div('sec-empty', `当前合成里没有其它${want === 'shape' ? '形状' : '文字'}图层；可以在左侧「添加图层」新建后再选。`));
    } else {
      b.appendChild(div('sec-empty', src.kind === 'box' ? '立方体为 200×200×200 的基础实体，可用图层变换的缩放调整大小。' : '圆柱为半径 70、高 200 的基础实体，可用图层变换的缩放调整大小。'));
    }
    const hint = div('sec-add-row');
    hint.appendChild(miniBtn('打开节点编辑器', '在下方节点面板里连接 / 添加节点', () => { app.setDockTab('nodes'); if (app.ui.nodes && app.ui.nodes.onShow) app.ui.nodes.onShow(); }));
    if (!g.nodes.length) hint.appendChild(miniBtn('一键创建 文字→挤出→显示', '创建示例节点链路并把本图层切到节点来源', () => this._makeStarterGraph(layer)));
    b.appendChild(hint);
    if (src.kind === 'node' && !g.nodes.length) b.appendChild(div('sec-empty', '当前合成还没有节点图：点上方「一键创建」或在节点编辑器里添加「文字 / 立方体 / 挤出 / 顶点变形 / 显示输出」等节点并连线。'));
    if (layer.nodes && layer.nodes.length) b.appendChild(div('sec-empty', `本层还内嵌了 ${layer.nodes.length} 个旧式程序节点（以合成节点图为准）。`));
    if (layer.extrude) this._renderExtrude(root, layer, layer.extrude);
    if (layer.material) this._renderMaterial(root, layer, layer.material);
    if (layer.deform) this._renderDeform(root, comp, layer, layer.deform);
  }
  _makeStarterGraph(layer) {
    const app = this.app, comp = app.comp;
    app.mutate('创建节点链路', () => {
      const g = ensureNodeGraph(comp);
      const t = addNode(app.project, comp, 'text', { x: 60, y: 70, params: { content: layer.name && layer.name.length <= 3 ? layer.name : '锻', fontSize: 200 } });
      const e = addNode(app.project, comp, 'extrude', { x: 330, y: 76, params: { depth: 50, bevel: 5, bevelSize: 3 } });
      const o = addNode(app.project, comp, 'outDisplay', { x: 600, y: 86, params: { label: layer.name || '显示' } });
      connectNodes(comp, t.id, 'out', e.id, 'in');
      connectNodes(comp, e.id, 'out', o.id, 'in');
      layer.source.kind = 'node'; layer.source.nodeId = o.id;
    });
    app.toast('已创建 文字 → 挤出 → 显示输出 节点链路', 'ok');
  }

  // ---------------- 粒子 ----------------
  _renderParticles(root, comp, layer) {
    const app = this.app, cfg = layer.particles;
    const sec = this._section(root, 'particles', '粒子', true); const b = sec.body;
    this._numRow(b, '随机种子', cfg.seed ?? 7, (v) => app.mutate('修改粒子种子', () => { cfg.seed = Math.round(v); }), { min: 0, max: 99999, step: 1, digits: 0 });
    this._numRow(b, '最大粒子数', cfg.maxParticles ?? 2600, (v) => app.mutate('修改最大粒子数', () => { cfg.maxParticles = clampN(Math.round(v), 16, 20000); }), { min: 16, max: 20000, step: 50, digits: 0 });
    const r0 = div('prop-row'); r0.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">其他标志</span>'));
    const c0 = div('p-ctrl'); c0.appendChild(checkField({ checked: cfg.bounce !== false, label: '边界反弹', title: '粒子碰到合成边界是否反弹（关闭则飞出后消失）', onChange: (v) => app.mutate('切换粒子边界', () => { cfg.bounce = v; }) }));
    r0.appendChild(c0); b.appendChild(r0);

    // 发射器
    const ems = cfg.emitters || (cfg.emitters = []);
    this._subHead(b, '发射器', [miniBtn('＋ 发射器', '添加粒子发射器', () => app.mutate('添加发射器', () => { ems.push(createEmitter(app.project, { name: '发射器 ' + (ems.length + 1), emitStart: 0, emitEnd: Math.min(comp.duration, 3), rate: 120 })); }))]);
    const g = comp.nodeGraph;
    const nodeOpts = [{ value: '', label: '（无节点）' }, ...((g && g.nodes) || []).map(n => ({ value: n.id, label: `${n.name} · ${(NODE_DEFS[n.type] && NODE_DEFS[n.type].title) || n.type}` }))];
    if (!ems.length) b.appendChild(div('sec-empty', '没有发射器：添加一个发射器来产生粒子。'));
    for (let i = 0; i < ems.length; i++) {
      const em = ems[i];
      const card = div('item-card');
      const hd = div('item-head');
      hd.appendChild(checkField({ checked: em.enabled !== false, onChange: (v) => app.mutate('切换发射器', () => { em.enabled = v; }) }));
      const ti = document.createElement('input'); ti.className = 'inp'; ti.value = em.name || ''; ti.style.flex = '1'; ti.style.height = '20px';
      ti.addEventListener('change', () => { const v = ti.value.trim(); if (v) app.mutate('重命名发射器', () => { em.name = v; }); });
      hd.appendChild(ti); hd.appendChild(miniBtn(svgIcon('trash', 11), '删除发射器', () => app.mutate('删除发射器', () => { ems.splice(i, 1); })));
      card.appendChild(hd);
      this._selectRow(card, '发射源', [{ value: 'point', label: '点 / 区域（按发射位置）' }, { value: 'curve', label: '曲线（发射曲线路径）' }, { value: 'geometry', label: '几何表面（图层 / 节点输出）' }], em.sourceType || 'point', (v) => app.mutate('修改发射源类型', () => { em.sourceType = v; }), { sub: true });
      if (em.sourceType === 'geometry') {
        const layOpts = [{ value: '', label: '（无）' }, ...comp.layers.filter(l => l.id !== layer.id && ['shape', 'text', 'solid3d'].includes(l.type)).map(l => ({ value: l.id, label: `${l.name} · ${typeMeta(l.type).label}` }))];
        this._selectRow(card, '几何图层', layOpts, em.layerId || '', (v) => app.mutate('修改发射几何', () => { em.layerId = v || null; }), { sub: true });
        this._selectRow(card, '节点输出(可选)', nodeOpts, em.nodeId || '', (v) => app.mutate('修改发射节点', () => { em.nodeId = v || null; }), { sub: true });
      }
      for (const k of EMITTER_KEYS) {
        if (!em[k]) continue;
        if (k === 'curve' && em.sourceType !== 'curve') continue;
        if (k === 'position' && em.sourceType === 'geometry' && (em.layerId || em.nodeId)) continue;
        this._propRow(card, em[k], layer, { sub: true });
      }
      b.appendChild(card);
    }
    // 力
    const forces = cfg.forces || (cfg.forces = {});
    if (forces.gravity) this._propRow(b, forces.gravity, layer);
    if (forces.wind) this._propRow(b, forces.wind, layer);
    if (forces.drag) this._propRow(b, forces.drag, layer);
    if (forces.attractor) {
      const at = forces.attractor;
      const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">吸引子</span>'));
      const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!at.enabled, label: '启用吸引/排斥', onChange: (v) => app.mutate('切换吸引子', () => { at.enabled = v; }) })); r.appendChild(c); b.appendChild(r);
      if (at.enabled) { if (at.position) this._propRow(b, at.position, layer, { sub: true }); if (at.strength) this._propRow(b, at.strength, layer, { sub: true }); }
    }
    // 场驱动绑定
    const flds = cfg.fields || (cfg.fields = []);
    const fieldLayers = comp.layers.filter(l => l.type === 'field');
    const fieldOpts = [{ value: '', label: '（无）' }, ...fieldLayers.map(l => ({ value: l.id, label: l.name }))];
    this._subHead(b, '场驱动（绑定本合成场图层）', [miniBtn('＋ 绑定场', '绑定一个场图层来驱动力（场在粒子上的采样）', () => app.mutate('绑定场', () => { flds.push({ fieldLayerId: fieldLayers[0] ? fieldLayers[0].id : null, strength: makeProp('number', 100, { key: 'fieldBind', label: '场强度', min: -5000, max: 5000 }) }); }))]);
    if (!fieldLayers.length) b.appendChild(div('sec-empty', '当前合成里还没有「场」图层：先在左侧添加一个场图层，再回来绑定。'));
    for (let i = 0; i < flds.length; i++) {
      const fd = flds[i]; const card = div('item-card');
      const hd = div('item-head'); hd.style.gap = '4px';
      hd.innerHTML = '<span class="ih-badge" style="flex:none">场绑定</span>';
      hd.appendChild(selectField({ value: fd.fieldLayerId || '', options: fieldOpts, onChange: (v) => app.mutate('修改绑定场', () => { fd.fieldLayerId = v || null; }) }));
      hd.appendChild(miniBtn(svgIcon('trash', 11), '解除绑定', () => app.mutate('解除场绑定', () => { flds.splice(i, 1); })));
      card.appendChild(hd);
      if (fd.strength) this._propRow(card, fd.strength, layer, { sub: true });
      b.appendChild(card);
    }
    // 碰撞
    const col = cfg.collide || (cfg.collide = { enabled: false, targets: [], events: {} });
    const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">碰撞</span>'));
    const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!col.enabled, label: '启用粒子碰撞', onChange: (v) => app.mutate('切换粒子碰撞', () => { col.enabled = v; }) })); r.appendChild(c); b.appendChild(r);
    if (col.enabled) {
      const targets = col.targets || (col.targets = []);
      this._subHead(b, '碰撞体', [miniBtn('＋ 碰撞体', '添加平面碰撞体', () => app.mutate('添加碰撞体', () => { targets.push(createColliderTarget(app.project)); }))]);
      for (let i = 0; i < targets.length; i++) {
        const tg = targets[i]; const card = div('item-card');
        const hd = div('item-head'); hd.style.gap = '4px';
        hd.appendChild(selectField({ value: tg.type || 'plane', options: [{ value: 'plane', label: '平面' }, { value: 'layer', label: '图层表面' }, { value: 'node', label: '节点输出' }], onChange: (v) => app.mutate('修改碰撞体类型', () => { tg.type = v; }) }));
        hd.appendChild(miniBtn(svgIcon('trash', 11), '删除碰撞体', () => app.mutate('删除碰撞体', () => { targets.splice(i, 1); })));
        card.appendChild(hd);
        if (tg.type === 'layer') {
          const layOpts = [{ value: '', label: '（未选择）' }, ...comp.layers.filter(l => l.id !== layer.id && ['shape', 'text', 'solid3d'].includes(l.type)).map(l => ({ value: l.id, label: `${l.name} · ${typeMeta(l.type).label}` }))];
          this._selectRow(card, '碰撞图层', layOpts, tg.layerId || '', (v) => app.mutate('修改碰撞图层', () => { tg.layerId = v || null; }), { sub: true });
        } else if (tg.type === 'node') {
          this._selectRow(card, '碰撞节点', nodeOpts, tg.nodeId || '', (v) => app.mutate('修改碰撞节点', () => { tg.nodeId = v || null; }), { sub: true });
        } else {
          if (tg.center) this._propRow(card, tg.center, layer, { sub: true });
          if (tg.normal) this._propRow(card, tg.normal, layer, { sub: true });
          if (tg.halfSize) this._propRow(card, tg.halfSize, layer, { sub: true });
        }
        if (tg.friction) this._propRow(card, tg.friction, layer, { sub: true });
        if (tg.restitution) this._propRow(card, tg.restitution, layer, { sub: true });
        b.appendChild(card);
      }
      const ev = col.events || (col.events = { recolor: true, collideColor: makeProp('color', [1, 0.35, 0.1, 1], { key: 'collideColor', label: '碰撞颜色' }), lifeDelta: makeProp('number', -0.35, { key: 'collideLife', label: '碰撞寿命变化', min: -2, max: 2 }), secondary: { enabled: false } });
      const er = div('prop-row'); er.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">碰撞事件</span>'));
      const ec = div('p-ctrl'); ec.appendChild(checkField({ checked: ev.recolor !== false, label: '碰撞变色', onChange: (v) => app.mutate('切换碰撞变色', () => { ev.recolor = v; }) })); er.appendChild(ec); b.appendChild(er);
      if (ev.collideColor) this._propRow(b, ev.collideColor, layer, { sub: true });
      if (ev.lifeDelta) this._propRow(b, ev.lifeDelta, layer, { sub: true });
      const sec2 = ev.secondary || (ev.secondary = { enabled: false });
      const sr = div('prop-row'); sr.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">次级发射</span>'));
      const sc = div('p-ctrl'); sc.appendChild(checkField({ checked: !!sec2.enabled, label: '碰撞时迸出次级粒子', onChange: (v) => app.mutate('切换次级发射', () => { sec2.enabled = v; }) })); sr.appendChild(sc); b.appendChild(sr);
      if (sec2.enabled) { if (sec2.count) this._propRow(b, sec2.count, layer, { sub: true }); if (sec2.speed) this._propRow(b, sec2.speed, layer, { sub: true }); if (sec2.lifetime) this._propRow(b, sec2.lifetime, layer, { sub: true }); }
    }
    // 拖尾
    const trails = cfg.trails || (cfg.trails = { enabled: false });
    const tr = div('prop-row'); tr.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">拖尾</span>'));
    const tc = div('p-ctrl'); tc.appendChild(checkField({ checked: !!trails.enabled, label: '启用粒子拖尾', onChange: (v) => app.mutate('切换粒子拖尾', () => { trails.enabled = v; }) })); tr.appendChild(tc); b.appendChild(tr);
    if (trails.enabled) { for (const k of ['length', 'width', 'color', 'fade']) if (trails[k]) this._propRow(b, trails[k], layer, { sub: true }); }
  }

  // ---------------- 场 ----------------
  _renderField(root, comp, layer) {
    const app = this.app, f = layer.field;
    const sec = this._section(root, 'field', '场', true); const b = sec.body;
    this._selectRow(b, '场类型', Object.keys(FIELD_TYPE_NAMES).map(k => ({ value: k, label: FIELD_TYPE_NAMES[k] })), f.fieldType || 'falloff', (v) => app.mutate('修改场类型', () => { f.fieldType = v; }));
    this._selectRow(b, '衰减曲线', [{ value: 'smooth', label: '平滑' }, { value: 'linear', label: '线性' }, { value: 'constant', label: '恒定' }], f.falloff || 'smooth', (v) => app.mutate('修改衰减曲线', () => { f.falloff = v; }));
    this._selectRow(b, '方向模式', [{ value: 'radial', label: '径向（朝向圆心）' }, { value: 'directional', label: '定向（沿方向向量）' }], f.directionMode || 'radial', (v) => app.mutate('修改方向模式', () => { f.directionMode = v; }));
    this._selectRow(b, '混合方式', [{ value: 'add', label: '相加' }, { value: 'max', label: '取最大' }, { value: 'sub', label: '相减' }], f.blendMode || 'add', (v) => app.mutate('修改场混合方式', () => { f.blendMode = v; }));
    for (const k of ['radius', 'strength', 'direction', 'frequency', 'speed', 'weight']) if (f[k]) this._propRow(b, f[k], layer);
    const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">作用对象</span>'));
    const c = div('p-ctrl');
    c.appendChild(checkField({ checked: f.affectsGeometry !== false, label: '影响顶点变形', onChange: (v) => app.mutate('修改场作用对象', () => { f.affectsGeometry = v; }) }));
    c.appendChild(checkField({ checked: f.affectsParticles !== false, label: '影响粒子', onChange: (v) => app.mutate('修改场作用对象', () => { f.affectsParticles = v; }) }));
    r.appendChild(c); b.appendChild(r);
    b.appendChild(div('sec-empty', '径向模式下强度为正表示向外推、为负表示向圆心吸；旋涡场使方向切向旋转；噪声场用频率与流速控制扰动。场的位置由图层变换「位置」决定。'));
  }

  // ---------------- 摄像机 ----------------
  _renderCamera(root, comp, layer) {
    const app = this.app, cam = layer.camera;
    const sec = this._section(root, 'camera', '摄像机', true); const b = sec.body;
    const activeId = comp.activeCameraId || (comp.layers.find(l => l.type === 'camera') || {}).id;
    const isActive = activeId === layer.id;
    const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">活动状态</span>'));
    const c = div('p-ctrl');
    const tag = document.createElement('span'); tag.className = 'ih-badge'; tag.textContent = isActive ? '当前活动摄像机' : '未启用'; tag.style.color = isActive ? 'var(--accent)' : '';
    c.appendChild(tag);
    if (!isActive) c.appendChild(miniBtn('设为活动', '让本摄像机接管三维画面的视角与景深', () => app.mutate('切换活动摄像机', () => { comp.activeCameraId = layer.id; })));
    r.appendChild(c); b.appendChild(r);
    for (const k of ['zoom', 'target', 'focusDistance', 'aperture']) if (cam[k]) this._propRow(b, cam[k], layer);
    b.appendChild(div('sec-empty', '摄像机朝向由图层位置与「目标点」决定；「视角」是竖直视场角。光圈 > 0 时按对焦距离产生景深虚化。可用画布上的摄像机 gizmo 或位置/目标点属性摆机位。'));
  }

  // ---------------- 灯光 ----------------
  _renderLight(root, comp, layer) {
    const app = this.app, l = layer.light;
    const sec = this._section(root, 'light', '灯光', true); const b = sec.body;
    this._selectRow(b, '灯光类型', [{ value: 'point', label: '点光' }, { value: 'directional', label: '平行光（太阳）' }], l.lightType || 'point', (v) => app.mutate('修改灯光类型', () => { l.lightType = v; }));
    if (l.color) this._propRow(b, l.color, layer);
    if (l.intensity) this._propRow(b, l.intensity, layer);
    if (l.lightType === 'directional' && l.target) this._propRow(b, l.target, layer);
    const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">阴影</span>'));
    const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!l.castShadow, label: '投射阴影', onChange: (v) => app.mutate('切换灯光阴影', () => { l.castShadow = v; }) })); r.appendChild(c); b.appendChild(r);
    if (l.shadowSoftness) this._propRow(b, l.shadowSoftness, layer);
    b.appendChild(div('sec-empty', '点光位置取图层变换「位置」，位于三维物体前上方时能照亮挤出倒角；平行光方向由「方向目标」决定。'));
  }

  // ---------------- 预合成 ----------------
  _renderPrecomp(root, comp, layer) {
    const app = this.app;
    const sec = this._section(root, 'precomp', '预合成', true); const b = sec.body;
    const opts = [{ value: '', label: '（未选择合成）' }, ...app.project.comps.filter(c => c.id !== comp.id).map(c => ({ value: c.id, label: `${c.name} · ${c.width}×${c.height} · ${c.duration}s` }))];
    this._selectRow(b, '来源合成', opts, layer.source?.compId || '', (v) => app.mutate('修改预合成来源', () => { layer.source = layer.source || {}; layer.source.compId = v || null; }));
    const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">时间重映射</span>'));
    const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!layer.timeRemapEnabled, label: '启用时间重映射', onChange: (v) => app.mutate('切换时间重映射', () => { layer.timeRemapEnabled = v; }) })); r.appendChild(c); b.appendChild(r);
    if (layer.timeRemapEnabled && layer.timeRemap) this._propRow(b, layer.timeRemap, layer);
    b.appendChild(div('sec-empty', '预合成把另一个合成的画面嵌套进来；时间重映射开启后，用「时间重映射(秒)」的值或关键帧决定当前显示源合成的哪一时刻。'));
  }

  // ---------------- 音色 ----------------
  _renderTone(root, comp, layer) {
    const app = this.app, tone = layer.tone;
    const sec = this._section(root, 'tone', '音色', true); const b = sec.body;
    const presetOpts = Object.keys(TONE_PRESETS).map(k => ({ value: k, label: TONE_PRESETS[k].label + (k === tone.preset ? '（当前）' : '') }));
    this._selectRow(b, '音色预设', presetOpts, tone.preset || 'pad', (v) => app.mutate('修改音色预设', () => { updateToneParams(app.project, layer, v); }));
    if (tone.volume) this._propRow(b, tone.volume, layer);
    if (tone.pan) this._propRow(b, tone.pan, layer);
    const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">状态</span>'));
    const c = div('p-ctrl');
    c.appendChild(checkField({ checked: !!tone.muted, label: '静音', onChange: (v) => app.mutate('切换静音', () => { tone.muted = v; }) }));
    c.appendChild(miniBtn('▶ 试听', '试听当前音色（1.8 秒，需先与页面交互）', () => {
      try {
        app.audio.ensure();
        const params = {};
        for (const [k, p] of Object.entries(tone.params || {})) params[k] = app.evalProp(p, layer);
        const vol = tone.volume ? clamp01(app.evalProp(tone.volume, layer) / 100) : 0.7;
        app.audio.preview(tone.preset, params, vol);
        app.toast('试听：' + (TONE_PRESETS[tone.preset]?.label || tone.preset));
      } catch (e) { app.toast('试听失败：' + (e.message || e), 'err'); }
    }));
    r.appendChild(c); b.appendChild(r);
    // 预设参数
    const pdef = TONE_PRESETS[tone.preset] || TONE_PRESETS.pad;
    for (const pd of pdef.params) { const p = tone.params && tone.params[pd.key]; if (p) this._propRow(b, p, layer, { sub: true }); else b.appendChild(div('sec-empty', `参数 ${pd.label} 未初始化：切换一次预设可重新生成。`)); }
    // 事件
    const evs = tone.events || (tone.events = []);
    this._subHead(b, '发声事件', [miniBtn('＋ 事件', '在指定图层本地时间触发一次音色', () => app.mutate('添加音色事件', () => { evs.push({ t: Math.max(0, +(app.localTime(layer)).toFixed(2)), dur: 1.5, vel: 1 }); }))]);
    if (!evs.length) b.appendChild(div('sec-empty', '没有事件：整个图层区间按一次持续音色播放（垫音 / 上升音常用）。'));
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i]; const card = div('item-card');
      const hd = div('item-head'); hd.innerHTML = `<span class="ih-badge">事件 ${i + 1} · 图层本地时间(秒)</span>`;
      hd.appendChild(miniBtn(svgIcon('trash', 11), '删除事件', () => app.mutate('删除音色事件', () => { evs.splice(i, 1); })));
      card.appendChild(hd);
      const rr = div('prop-row');
      rr.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">时间 / 时长 / 力度</span>'));
      const cc = div('p-ctrl');
      cc.appendChild(numField({ value: ev.t ?? 0, min: -60, max: 600, step: 0.05, digits: 2, tag: 't', onCommit: (v) => app.mutate('修改事件时间', () => { ev.t = v; }) }));
      cc.appendChild(numField({ value: ev.dur ?? 1.5, min: 0.05, max: 60, step: 0.05, digits: 2, tag: 'dur', onCommit: (v) => app.mutate('修改事件时长', () => { ev.dur = v; }) }));
      cc.appendChild(numField({ value: ev.vel ?? 1, min: 0, max: 2, step: 0.05, digits: 2, tag: 'vel', onCommit: (v) => app.mutate('修改事件力度', () => { ev.vel = v; }) }));
      rr.appendChild(cc); card.appendChild(rr);
      b.appendChild(card);
    }
  }

  // ---------------- 挤出 / 材质 / 变形 ----------------
  _renderExtrude(root, layer, ex) {
    const app = this.app;
    const sec = this._section(root, 'extrude', '挤出', false); const b = sec.body;
    if (ex.enabled !== undefined) {
      const r = div('prop-row'); r.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">启用挤出</span>'));
      const c = div('p-ctrl'); c.appendChild(checkField({ checked: !!ex.enabled, label: '挤成三维实体（配合 3D 图层 / 摄像机 / 灯光）', onChange: (v) => app.mutate('切换挤出', () => { ex.enabled = v; }) })); r.appendChild(c); b.appendChild(r);
    } else {
      const note = div('sec-empty', '三维几何图层已启用挤出：深度 > 0 时生成带倒角的实体。');
      b.appendChild(note);
    }
    for (const k of ['depth', 'bevel', 'bevelSize']) if (ex[k]) this._propRow(b, ex[k], layer);
  }
  _renderMaterial(root, layer, mat) {
    const sec = this._section(root, 'material', '材质', false); const b = sec.body;
    for (const k of ['baseColor', 'metalness', 'roughness', 'emission', 'emissionStrength', 'opacity']) if (mat[k]) this._propRow(b, mat[k], layer);
  }
  _renderDeform(root, comp, layer, def) {
    const app = this.app;
    const sec = this._section(root, 'deform', '变形 · 图钉', false); const b = sec.body;
    if (def.bend) this._propRow(b, def.bend, layer);
    if (def.twist) this._propRow(b, def.twist, layer);
    if (def.fieldDeform) {
      const fd = def.fieldDeform;
      const flds = comp.layers.filter(l => l.type === 'field');
      this._selectRow(b, '场驱动图层', [{ value: '', label: '（无）' }, ...flds.map(l => ({ value: l.id, label: l.name }))], fd.fieldLayerId || '', (v) => app.mutate('修改场驱动图层', () => { fd.fieldLayerId = v || null; }), { sub: true });
      if (fd.strength) this._propRow(b, fd.strength, layer, { sub: true });
      if (fd.axis !== undefined) this._selectRow(b, '场变形轴', [{ value: 'normal', label: '沿法线' }, { value: 'x', label: 'X 轴' }, { value: 'y', label: 'Y 轴' }, { value: 'z', label: 'Z 轴' }], fd.axis || 'normal', (v) => app.mutate('修改场变形轴', () => { fd.axis = v; }), { sub: true });
      if (!flds.length) b.appendChild(div('sec-empty', '没有场图层可绑定：先在左侧添加「场」图层。'));
    }
    const pins = def.pins || (def.pins = []);
    this._subHead(b, '图钉（画布上拖动圆环与箭头）', [miniBtn('＋ 图钉', '在当前时间给图层打一个变形图钉', () => app.mutate('添加图钉', () => { pins.push(createPin('图钉 ' + (pins.length + 1))); }))]);
    if (!pins.length) b.appendChild(div('sec-empty', '还没有图钉：图钉以作用半径把局部区域的顶点按旋转/缩放/位移进行推拉变形，可做软体、摆动。'));
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i]; const card = div('item-card');
      const hd = div('item-head');
      hd.appendChild(checkField({ checked: pin.enabled !== false, onChange: (v) => app.mutate('切换图钉', () => { pin.enabled = v; }) }));
      const ti = document.createElement('input'); ti.className = 'inp'; ti.value = pin.name || ''; ti.style.flex = '1'; ti.style.height = '20px';
      ti.addEventListener('change', () => { const v = ti.value.trim(); if (v) app.mutate('重命名图钉', () => { pin.name = v; }); });
      hd.appendChild(ti); hd.appendChild(miniBtn(svgIcon('trash', 11), '删除图钉', () => app.mutate('删除图钉', () => { pins.splice(i, 1); })));
      card.appendChild(hd);
      const rr = div('prop-row'); rr.appendChild(div('p-label', '<span class="sp-key"></span><span class="p-name" style="cursor:default">衰减</span>'));
      const rc = div('p-ctrl'); rc.appendChild(selectField({ value: pin.falloff || 'smooth', options: [{ value: 'smooth', label: '平滑' }, { value: 'linear', label: '线性' }, { value: 'constant', label: '恒定' }], onChange: (v) => app.mutate('修改图钉衰减', () => { pin.falloff = v; }) }));
      rr.appendChild(rc); card.appendChild(rr);
      for (const k of ['position', 'rotation', 'scale', 'radius']) if (isProp(pin[k])) this._propRow(card, pin[k], layer, { sub: true });
      b.appendChild(card);
    }
  }

  // ---------------- 蒙版 ----------------
  _renderMasks(root, comp, layer) {
    const app = this.app;
    const masks = layer.masks || (layer.masks = []);
    const sec = this._section(root, 'masks', '蒙版', masks.length > 0); const b = sec.body;
    const addRow = div('sec-add-row');
    addRow.appendChild(miniBtn('＋ 矩形蒙版', '添加矩形蒙版', () => app.mutate('添加矩形蒙版', () => { masks.push(createMask(app.project, 'rect')); })));
    addRow.appendChild(miniBtn('＋ 椭圆蒙版', '添加椭圆蒙版', () => app.mutate('添加椭圆蒙版', () => { masks.push(createMask(app.project, 'ellipse')); })));
    addRow.appendChild(miniBtn('＋ 路径蒙版', '添加路径蒙版并用钢笔编辑节点', () => {
      let m = null;
      app.mutate('添加路径蒙版', () => { m = createMask(app.project, 'path'); masks.push(m); });
      if (m) { app.pathTarget = { kind: 'mask', id: m.id, layerId: layer.id }; app.setTool('path'); app.ui.canvas.drawOverlay(); app.toast('已进入路径编辑：在画布上拖动节点/切线，双击路径加点，Delete 删点'); }
    }));
    b.appendChild(addRow);
    if (!masks.length) b.appendChild(div('sec-empty', '没有蒙版：蒙版用形状抠出 / 遮住图层区域，支持相加、相减、相交与羽化。'));
    for (let i = 0; i < masks.length; i++) {
      const m = masks[i];
      const card = div('item-card');
      const hd = div('item-head');
      hd.appendChild(checkField({ checked: m.enabled !== false, onChange: (v) => app.mutate('切换蒙版', () => { m.enabled = v; }) }));
      const ti = document.createElement('input'); ti.className = 'inp'; ti.value = m.name || ''; ti.style.flex = '1'; ti.style.height = '20px';
      ti.addEventListener('change', () => { const v = ti.value.trim(); if (v) app.mutate('重命名蒙版', () => { m.name = v; }); });
      hd.appendChild(ti);
      const badge = document.createElement('span'); badge.className = 'ih-badge'; badge.textContent = m.shape === 'rect' ? '矩形' : m.shape === 'ellipse' ? '椭圆' : '路径'; hd.appendChild(badge);
      hd.appendChild(miniBtn(svgIcon('trash', 11), '删除蒙版', () => app.mutate('删除蒙版', () => { masks.splice(i, 1); if (app.pathTarget && app.pathTarget.id === m.id) app.pathTarget = null; })));
      card.appendChild(hd);
      const rr = div('prop-row'); rr.style.gridTemplateColumns = '1fr';
      const rc = div('p-ctrl');
      rc.appendChild(selectField({ value: m.mode || 'add', title: '蒙版模式', options: [{ value: 'add', label: '相加' }, { value: 'subtract', label: '相减' }, { value: 'intersect', label: '相交' }], onChange: (v) => app.mutate('修改蒙版模式', () => { m.mode = v; }) }));
      rc.appendChild(checkField({ checked: !!m.invert, label: '反转', onChange: (v) => app.mutate('反转蒙版', () => { m.invert = v; }) }));
      rr.appendChild(rc); card.appendChild(rr);
      const keys = m.shape === 'path' ? ['path', 'feather', 'opacity'] : (m.shape === 'rect' ? ['position', 'size', 'roundness', 'rotation', 'feather', 'opacity'] : ['position', 'size', 'rotation', 'feather', 'opacity']);
      for (const k of keys) {
        if (!isProp(m[k])) continue;
        if (k === 'path') this._propRow(card, m[k], layer, { sub: true, editPath: { kind: 'mask', id: m.id } });
        else this._propRow(card, m[k], layer, { sub: true });
      }
      b.appendChild(card);
    }
  }

  // ---------------- 效果 ----------------
  _renderEffects(root, comp, layer) {
    const app = this.app;
    const fx = layer.effects || (layer.effects = []);
    const sec = this._section(root, 'effects', '效果', fx.length > 0); const b = sec.body;
    const addRow = div('sec-add-row');
    for (const [type, label] of [['blur', '高斯模糊'], ['glow', '发光'], ['shadow', '投影'], ['hsl', '色相/饱和度'], ['bloom', '辉光溢出']]) {
      addRow.appendChild(miniBtn('＋ ' + label, '添加「' + label + '」效果', () => app.mutate('添加效果：' + label, () => { fx.push(makeEffect(app.project, type)); })));
    }
    b.appendChild(addRow);
    if (!fx.length) b.appendChild(div('sec-empty', '没有效果：模糊、发光、投影、色相调整与辉光溢出都在这里叠加，每个参数都可以打关键帧。'));
    for (let i = 0; i < fx.length; i++) {
      const ef = fx[i];
      const card = div('item-card');
      const hd = div('item-head');
      hd.appendChild(checkField({ checked: ef.enabled !== false, onChange: (v) => app.mutate('切换效果', () => { ef.enabled = v; }) }));
      const ttl = document.createElement('b'); ttl.className = 'ih-title'; ttl.textContent = ef.name || ef.type; hd.appendChild(ttl);
      hd.appendChild(miniBtn(svgIcon('up', 10), '上移（先执行）', () => { if (i === 0) return; app.mutate('调整效果顺序', () => { const [x] = fx.splice(i, 1); fx.splice(i - 1, 0, x); }); }));
      hd.appendChild(miniBtn(svgIcon('down', 10), '下移（后执行）', () => { if (i === fx.length - 1) return; app.mutate('调整效果顺序', () => { const [x] = fx.splice(i, 1); fx.splice(i + 1, 0, x); }); }));
      hd.appendChild(miniBtn(svgIcon('trash', 11), '删除效果', () => app.mutate('删除效果', () => { fx.splice(i, 1); })));
      card.appendChild(hd);
      const params = ef.params || {};
      for (const k of Object.keys(params)) { if (isProp(params[k])) this._propRow(card, params[k], layer, { sub: true, label: params[k].label || k }); }
      b.appendChild(card);
    }
  }

  // ---------------- 属性行 ----------------
  _propRow(parent, prop, layer, opts = {}) {
    const app = this.app;
    const row = div('prop-row' + (opts.sub ? ' sub' : ''));
    const label = div('p-label');
    const kfs = prop.keyframes || [];
    const hasAnim = kfs.length > 0;
    const lt = app.localTime(layer);
    const atCur = hasAnim && findKeyframeIndex(prop, lt) >= 0;
    if (animatableProp(prop)) {
      const sp = el('button', 'sp-key' + (atCur ? ' has-key' : (hasAnim ? ' anim' : '')));
      sp.type = 'button';
      sp.title = !hasAnim ? '开启动画：在当前位置创建第一个关键帧' : (atCur ? '当前位置有关键帧：点击移除（秒表保持开启）' : '在当前时间添加关键帧');
      sp.innerHTML = svgIcon(atCur ? 'diamondFill' : 'diamond', 11);
      sp.addEventListener('click', (e) => {
        e.stopPropagation(); e.preventDefault();
        if (!hasAnim) app.toggleStopwatch(prop, layer);
        else app.toggleKeyframeAtTime(prop, layer);
      });
      label.appendChild(sp);
    } else label.appendChild(el('span', 'sp-key'));
    const nameEl = el('span', 'p-name');
    const baseLabel = opts.label || prop.label || prop.key || '参数';
    nameEl.textContent = baseLabel + (prop.unit ? ` (${prop.unit})` : '');
    nameEl.title = animatableProp(prop) && prop.type !== 'path' ? `${baseLabel}：左右拖动微调（Shift ×10 / Alt ×0.1）` : baseLabel;
    label.appendChild(nameEl);
    const hasExpr = !!(prop.expr && prop.expr.trim());
    if (animatableProp(prop) && prop.type !== 'path') {
      const fx = el('button', 'fx-key' + (prop.exprEnabled && hasExpr ? ' on' : '') + (prop._exprError ? ' err' : ''));
      fx.type = 'button'; fx.textContent = 'ƒ';
      fx.title = prop._exprError ? ('表达式出错：' + prop._exprError) : (prop.exprEnabled && hasExpr ? '表达式已启用（点击编辑 / 停用）' : '启用表达式');
      fx.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); this._toggleExpr(prop, layer); });
      label.appendChild(fx);
    }
    row.appendChild(label);
    const ctrl = div('p-ctrl'); row.appendChild(ctrl);
    const cur = animatableProp(prop) ? app.evalProp(prop, layer) : prop.value;
    const liveLabel = '修改' + baseLabel;
    const onLive = (v) => app.applyPropLive(prop, layer, v, liveLabel);
    const onCommit = (v) => app.applyPropCommit(prop, layer, v, liveLabel);
    if (prop.type === 'number') {
      ctrl.appendChild(numField({ value: Number(cur) || 0, min: prop.min ?? -1e9, max: prop.max ?? 1e9, step: prop.step ?? (prop.min === 0 && prop.max === 1 ? 0.01 : 1), digits: prop.digits ?? 2, title: baseLabel, onLive, onCommit }));
    } else if (prop.type === 'vec2' || prop.type === 'vec3') {
      const dims = prop.type === 'vec2' ? 2 : 3;
      ctrl.appendChild(vecField({ values: Array.isArray(cur) ? cur : [0, 0, 0], dims, tags: ['X', 'Y', 'Z'], digits: 2, step: 1, onLive, onCommit }));
    } else if (prop.type === 'color') {
      ctrl.appendChild(colorField({ value: Array.isArray(cur) ? cur : [1, 1, 1, 1], onLive, onCommit }));
    } else if (prop.type === 'path') {
      const v = cur && cur.vertices ? cur : { closed: true, vertices: [] };
      const info = el('span', 'dim'); info.style.fontSize = '10.5px'; info.style.whiteSpace = 'nowrap';
      info.textContent = `${v.closed ? '闭合' : '开放'} · ${v.vertices.length} 点`;
      ctrl.appendChild(info);
      if (opts.editPath) {
        ctrl.appendChild(miniBtn('编辑', '在画布上用路径工具编辑节点（A 工具）', () => {
          app.pathTarget = { kind: opts.editPath.kind, id: opts.editPath.id, layerId: layer.id, propId: prop.id };
          app.setTool('path'); app.ui.canvas.drawOverlay();
          app.toast('路径编辑中：拖动节点 / 切线，双击路径加点，Delete 删除所选节点，Esc 退出');
        }));
      }
      const tg = el('button', 'mini-btn text', v.closed ? '闭合' : '开放'); tg.type = 'button'; tg.title = '切换路径是否闭合';
      tg.addEventListener('click', () => { const nv = { closed: !v.closed, vertices: (v.vertices || []).map(q => ({ v: q.v.slice(), in: q.in.slice(), out: q.out.slice() })) }; app.mutate('切换路径闭合', () => app.writeProp(prop, layer, nv)); });
      ctrl.appendChild(tg);
    } else {
      const info = el('span', 'dim'); info.textContent = String(cur); ctrl.appendChild(info);
    }
    // 表达式编辑框
    if (this._exprOpen.has(prop.id) || (prop.exprEnabled && hasExpr)) row.appendChild(this._exprBox(prop, layer, baseLabel));
    if (animatableProp(prop) && prop.type !== 'path') this._bindLabelScrub(nameEl, prop, layer, cur);
    parent.appendChild(row);
    return row;
  }
  _exprBox(prop, layer, baseLabel) {
    const app = this.app;
    const box = div('expr-box');
    const ta = document.createElement('textarea'); ta.value = prop.expr || ''; ta.spellcheck = false; ta.rows = 2; ta.dataset.expr = prop.id;
    ta.placeholder = '例：value + Math.sin(time * 6) * 30   或   wiggle(2, 40)   或   loopOut()';
    box.appendChild(ta);
    const err = div('expr-err'); err.textContent = prop._exprError || ''; if (!prop._exprError) err.classList.add('hidden'); box.appendChild(err);
    const tip = div('expr-tip'); tip.textContent = `${baseLabel} · 可用 value（关键帧/基础值）、time（图层本地秒）、wiggle(freq, amp)、loopOut()、linear(t,t0,t1,v0,v1)、clamp、Math.*，向量属性返回数组。Ctrl+Enter 应用。`;
    box.appendChild(tip);
    const acts = div('expr-actions');
    const apply = () => {
      this._exprOpen.add(prop.id);
      app.mutate('编辑表达式', () => { prop.expr = ta.value; prop.exprEnabled = true; prop._exprError = null; });
      try { app.host.evalProp(prop, layer, app.comp, app.localTime(layer), app.host.env()); } catch (e) { /* 错误已写入 _exprError */ }
      this.refresh();
      if (prop._exprError) app.toast('表达式错误：' + prop._exprError, 'err', 3200);
    };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); apply(); } });
    acts.appendChild(miniBtn('应用', '应用表达式（Ctrl+Enter）', apply));
    acts.appendChild(miniBtn('停用', '停用表达式并保留文本', () => { this._exprOpen.delete(prop.id); app.mutate('停用表达式', () => { prop.exprEnabled = false; prop._exprError = null; }); }));
    acts.appendChild(miniBtn('移除', '清空并移除表达式', () => { this._exprOpen.delete(prop.id); app.mutate('移除表达式', () => { prop.expr = ''; prop.exprEnabled = false; prop._exprError = null; }); }));
    box.appendChild(acts);
    return box;
  }
  _toggleExpr(prop, layer) {
    const app = this.app;
    if (prop.exprEnabled) {
      this._exprOpen.add(prop.id);
      this.refresh();
      const ta = this.root.querySelector(`textarea[data-expr="${prop.id}"]`);
      if (ta) { ta.focus(); ta.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    const hadErr = !!prop._exprError;
    app.mutate('启用表达式', () => { if (!prop.expr || !prop.expr.trim()) prop.expr = 'value'; prop.exprEnabled = true; prop._exprError = null; });
    this._exprOpen.add(prop.id);
    this.refresh();
    const ta = this.root.querySelector(`textarea[data-expr="${prop.id}"]`);
    if (ta) { ta.focus(); ta.scrollIntoView({ block: 'nearest' }); }
    if (hadErr) app.toast('表达式已重新启用');
  }
  _bindLabelScrub(nameEl, prop, layer, cur) {
    const app = this.app;
    nameEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const isNum = prop.type === 'number';
      const base = Array.isArray(cur) ? cur.slice() : cur;
      const sens = prop.step ?? ((prop.min === 0 && prop.max === 1) ? 0.005 : (isNum && Math.abs(cur) < 2 && prop.max !== 100 ? 0.01 : 1));
      let moved = false;
      const mv = (ev) => {
        const dx = ev.clientX - startX;
        if (!moved && Math.abs(dx) < 3) return;
        if (!moved) { moved = true; app.beginTx('修改' + (prop.label || '参数')); }
        const mul = ev.shiftKey ? 10 : (ev.altKey ? 0.1 : 1);
        const d = dx * sens * mul;
        let nv;
        if (isNum) nv = clampN(base + d, prop.min ?? -1e9, prop.max ?? 1e9);
        else if (prop.type === 'vec3') nv = [base[0] + d, base[1] + d, base[2]];
        else if (prop.type === 'vec2') nv = [base[0] + d, base[1] + d];
        else nv = [clamp01(base[0] + d / 100), clamp01(base[1] + d / 100), clamp01(base[2] + d / 100), base[3] ?? 1];
        app.writeProp(prop, layer, nv);
        app.liveUpdate({ fromProps: true });
      };
      const up = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        if (moved) app.endTx();
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  }

  // ---------------- 通用小部件 ----------------
  _section(parent, key, title, defOpen) {
    const d = document.createElement('details'); d.className = 'sec'; d.dataset.sec = key;
    const open = this._secOpen.has(key) ? this._secOpen.get(key) : (DEFAULT_OPEN.has(key) || !!defOpen);
    d.open = open;
    d.addEventListener('toggle', () => { this._secOpen.set(key, d.open); });
    const sm = document.createElement('summary');
    const sp = document.createElement('span'); sp.textContent = title; sm.appendChild(sp);
    const acts = div('sum-actions'); acts.addEventListener('click', (e) => e.stopPropagation()); sm.appendChild(acts);
    d.appendChild(sm);
    const body = div('sec-body'); d.appendChild(body);
    parent.appendChild(d);
    return { d, body, acts };
  }
  _subHead(body, title, buttons = []) {
    const h = div('sub-head');
    const t = document.createElement('span'); t.className = 'sub-title'; t.textContent = title; h.appendChild(t);
    for (const b of buttons) h.appendChild(b);
    body.appendChild(h);
    return h;
  }
  _textRow(body, label, value, onCommit, opts = {}) {
    const row = div('prop-row');
    row.appendChild(div('p-label', `<span class="sp-key"></span><span class="p-name" style="cursor:default">${esc(label)}</span>`));
    const c = div('p-ctrl');
    c.appendChild(textInput({ value: value ?? '', onChange: onCommit, placeholder: opts.placeholder || '' }));
    row.appendChild(c); body.appendChild(row);
    return row;
  }
  _numRow(body, label, value, onCommit, opts = {}) {
    const row = div('prop-row');
    row.appendChild(div('p-label', `<span class="sp-key"></span><span class="p-name" style="cursor:default">${esc(label)}</span>`));
    const c = div('p-ctrl');
    c.appendChild(numField({ value: Number(value) || 0, min: opts.min ?? -1e9, max: opts.max ?? 1e9, step: opts.step ?? 1, digits: opts.digits ?? 2, title: label, onCommit }));
    row.appendChild(c); body.appendChild(row);
    return row;
  }
  _selectRow(body, label, options, value, onChange, opts = {}) {
    const row = div('prop-row' + (opts.sub ? ' sub' : ''));
    row.appendChild(div('p-label', `<span class="sp-key"></span><span class="p-name" style="cursor:default">${esc(label)}</span>`));
    const c = div('p-ctrl');
    c.appendChild(selectField({ value, options, onChange, title: label }));
    row.appendChild(c); body.appendChild(row);
    return row;
  }
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }