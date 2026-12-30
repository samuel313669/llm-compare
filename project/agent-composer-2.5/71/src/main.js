import { loadFonts } from "./text.js";
import { createDemoProject } from "./demo.js";
import {
  createEmptyProject, createLayer, createComp, createShapeItem, createOperator, createMask, createEffect,
  createField, createPin, activeComp, findLayer, serializeProject, deserializeProject, LAYER_TYPES, walkProps,
} from "./project.js";
import { createEvalContext, evaluateActive, evaluateComp, bumpEval } from "./eval.js";
import { createRenderer, drawOverlay } from "./render.js";
import { createAudioEngine } from "./audio.js";
import { setValueAtTime, enableAnim, easyEase, pasteKeys, nearestKey, interpKeys } from "./anim.js";
import { clone, mat4Invert, transformPoint, uid } from "./math.js";
import { rectPath, ellipsePath, vert } from "./geom.js";
import { createNode, NODE_DEFS, canConnect } from "./nodes.js";

const $ = (id) => document.getElementById(id);
const state = {
  project: null,
  ectx: createEvalContext({}),
  renderer: null,
  audio: createAudioEngine(),
  playing: false,
  tool: "select",
  undo: [],
  redo: [],
  clipKeys: [],
  drag: null,
  view: { scale: 0.4, ox: 0, oy: 0 },
  exportMode: false,
  exportFps: 30,
  lastTs: 0,
  pen: [],
  audioHits: [],
};

function snapshot() { return serializeProject(state.project); }
function pushUndo() {
  state.undo.push(snapshot());
  if (state.undo.length > 80) state.undo.shift();
  state.redo = [];
  bumpEval(state.ectx);
}
function restore(json) {
  const t = state.project.time;
  state.project = deserializeProject(json);
  state.project.time = t;
  state.ectx = createEvalContext(state.project);
  refreshAll();
}

function comp() { return activeComp(state.project); }
function selectedLayers() { return (state.project.selection || []).map((id) => findLayer(comp(), id)).filter(Boolean); }

function fitView() {
  const wrap = $("stageWrap");
  const c = comp();
  const pad = 36;
  const sx = (wrap.clientWidth - pad * 2) / c.width;
  const sy = (wrap.clientHeight - pad * 2) / c.height;
  state.view.scale = Math.max(0.05, Math.min(sx, sy));
  state.view.ox = (wrap.clientWidth - c.width * state.view.scale) / 2;
  state.view.oy = (wrap.clientHeight - c.height * state.view.scale) / 2;
}

function resizeCanvases() {
  const wrap = $("stageWrap");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const id of ["glview", "overlay"]) {
    const cv = $(id);
    cv.width = Math.max(2, Math.floor(wrap.clientWidth * dpr));
    cv.height = Math.max(2, Math.floor(wrap.clientHeight * dpr));
    cv.style.width = wrap.clientWidth + "px";
    cv.style.height = wrap.clientHeight + "px";
  }
  for (const id of ["tlCanvas", "curveCanvas", "nodeCanvas"]) {
    const cv = $(id);
    const r = cv.parentElement.getBoundingClientRect();
    cv.width = Math.max(2, Math.floor(cv.clientWidth * dpr));
    cv.height = Math.max(2, Math.floor((r.height - 32) * dpr));
  }
}

function screenToComp(ev) {
  const r = $("overlay").getBoundingClientRect();
  const x = (ev.clientX - r.left - state.view.ox) / state.view.scale;
  const y = (ev.clientY - r.top - state.view.oy) / state.view.scale;
  return [x, y];
}

function currentEval(time = state.project.time) {
  return evaluateActive(state.project, state.ectx, time);
}

function renderFrame() {
  if (!state.project || !state.renderer) return;
  bumpEval(state.ectx, false);
  const ev = currentEval();
  try {
    state.renderer.render(ev, (t) => evaluateActive(state.project, state.ectx, t), state.view);
  } catch (err) {
    console.error(err);
    $("status").textContent = "渲染错误: " + err.message;
  }
  const ov = $("overlay");
  const ctx = ov.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, ov.width, ov.height);
  drawOverlay(ctx, ev, state.view, state.project.selection || [], state.project);
  $("hud").textContent = `${comp().name}  ${state.project.time.toFixed(2)}s  ${comp().width}×${comp().height}  ${comp().fps}fps`;
  $("emptyHint").style.display = comp().layers.length ? "none" : "flex";
  drawTimeline();
  drawCurves(ev);
  drawNodes(ev);
  const errs = ev.errors || [];
  $("status").textContent = errs.length ? errs[0] : (state.exportMode ? "导出取样" : (state.playing ? "播放中" : "就绪"));
}

function refreshAll() {
  renderProject();
  renderLayers();
  renderProps();
  $("fontRange").textContent = "字体范围：" + (state.project.fonts?.range || "");
  renderFrame();
}

function renderProject() {
  const box = $("projectList");
  box.innerHTML = "";
  for (const c of state.project.comps) {
    const d = document.createElement("div");
    d.className = "item" + (c.id === state.project.activeCompId ? " sel" : "");
    d.textContent = c.name;
    d.onclick = () => { state.project.activeCompId = c.id; fitView(); refreshAll(); };
    box.appendChild(d);
  }
  const add = document.createElement("div");
  add.className = "item";
  add.textContent = "+ 新建合成";
  add.onclick = () => {
    pushUndo();
    const c = createComp({ name: "合成 " + (state.project.comps.length + 1) });
    state.project.comps.push(c);
    state.project.activeCompId = c.id;
    refreshAll();
  };
  box.appendChild(add);
}

function renderLayers() {
  const add = $("layerAdd");
  if (!add.dataset.ready) {
    add.dataset.ready = "1";
    for (const [k, name] of Object.entries(LAYER_TYPES)) {
      const b = document.createElement("button");
      b.textContent = name;
      b.onclick = () => addLayer(k);
      add.appendChild(b);
    }
  }
  const box = $("layerList");
  box.innerHTML = "";
  const layers = comp().layers;
  if (!layers.length) {
    box.innerHTML = `<div class="small">暂无图层</div>`;
    return;
  }
  layers.forEach((ly, i) => {
    const d = document.createElement("div");
    d.className = "item" + ((state.project.selection || []).includes(ly.id) ? " sel" : "");
    d.innerHTML = `<input type="checkbox" ${ly.visible ? "checked" : ""} data-vis="${ly.id}"><span>${ly.name}</span><span class="tag">${LAYER_TYPES[ly.type]}</span>`;
    d.onclick = (e) => {
      if (e.target.dataset.vis) return;
      if (e.shiftKey) {
        const s = new Set(state.project.selection || []);
        s.has(ly.id) ? s.delete(ly.id) : s.add(ly.id);
        state.project.selection = [...s];
      } else state.project.selection = [ly.id];
      refreshAll();
    };
    d.querySelector("input").onchange = (e) => { ly.visible = e.target.checked; renderFrame(); };
    d.oncontextmenu = (e) => { e.preventDefault(); layerMenu(ly, i); };
    box.appendChild(d);
  });
}

function layerMenu(ly) {
  const act = prompt("图层操作：rename / lock / dup / del / up / down / parent / unparent / mask / effect / trim", "dup");
  if (!act) return;
  pushUndo();
  const layers = comp().layers;
  const i = layers.indexOf(ly);
  if (act === "rename") ly.name = prompt("名称", ly.name) || ly.name;
  if (act === "lock") ly.locked = !ly.locked;
  if (act === "dup") { const c = clone(ly); c.id = uid("ly"); c.name += " 副本"; layers.splice(i, 0, c); }
  if (act === "del") { layers.splice(i, 1); state.project.selection = []; }
  if (act === "up" && i > 0) { layers.splice(i, 1); layers.splice(i - 1, 0, ly); }
  if (act === "down" && i < layers.length - 1) { layers.splice(i, 1); layers.splice(i + 1, 0, ly); }
  if (act === "parent") {
    const name = prompt("父级图层名");
    const p = layers.find((l) => l.name === name);
    if (p) setParentKeepWorld(ly, p.id);
  }
  if (act === "unparent") setParentKeepWorld(ly, null);
  if (act === "mask") ly.masks.push(createMask("ellipse"));
  if (act === "effect") ly.effects.push(createEffect(prompt("blur/glow/shadow/hsl", "glow") || "glow"));
  if (act === "trim") { ly.inPoint = state.project.time; }
  refreshAll();
}

function setParentKeepWorld(layer, parentId) {
  const ev = currentEval();
  const L = ev.layers.find((x) => x.id === layer.id);
  const world = L.world;
  layer.parentId = parentId;
  if (!parentId) {
    layer.transform.position.v = [world[12], world[13], world[14] || 0].slice(0, layer.transform.position.v.length);
    return;
  }
  const P = ev.layers.find((x) => x.id === parentId);
  if (!P) return;
  const inv = mat4Invert(P.world);
  const local = transformPoint(inv, [world[12], world[13], world[14] || 0]);
  layer.transform.position.v = layer.transform.position.v.length === 2 ? [local[0], local[1]] : local;
}

function addLayer(type) {
  pushUndo();
  const c = comp();
  const ly = createLayer(type, { position: type === "camera" || type === "light" || type === "mesh" || type === "particles" ? [c.width / 2, c.height / 2, 0] : [c.width / 2, c.height / 2] });
  ly.outPoint = c.duration;
  if (type === "precomp") {
    const sub = createComp({ name: "预合成 " + state.project.comps.length, width: c.width, height: c.height, duration: c.duration });
    state.project.comps.push(sub);
    ly.precompId = sub.id;
  }
  if (type === "mesh") {
    const src = selectedLayers()[0];
    if (src?.type === "text") { ly.mesh.source = "text"; ly.mesh.textLayerId = src.id; }
    if (src?.type === "shape") { ly.mesh.source = "shape"; ly.mesh.shapeLayerId = src.id; }
  }
  c.layers.unshift(ly);
  state.project.selection = [ly.id];
  refreshAll();
}

function renderProps() {
  const box = $("propBody");
  const layers = selectedLayers();
  if (!layers.length) {
    box.innerHTML = `<div class="small">${comp().layers.length ? "未选择。Shift 可多选。" : "空工程，无属性。"}</div>
      <div class="row"><label>合成宽</label><input id="cw" type="number" value="${comp().width}"></div>
      <div class="row"><label>合成高</label><input id="ch" type="number" value="${comp().height}"></div>
      <div class="row"><label>帧率</label><input id="cf" type="number" value="${comp().fps}"></div>
      <div class="row"><label>时长</label><input id="cd" type="number" value="${comp().duration}"></div>
      <div class="row"><label>工作区</label><input id="ws" type="number" value="${comp().workStart}"><input id="we" type="number" value="${comp().workEnd}"></div>
      <div class="row"><label>运动模糊</label><input id="mb" type="checkbox" ${comp().motionBlur.enabled ? "checked" : ""}></div>`;
    bindCompProps();
    return;
  }
  if (layers.length > 1) {
    box.innerHTML = `<div class="small">已选 ${layers.length} 个图层：${layers.map((l) => l.name).join("、")}</div>`;
    return;
  }
  const ly = layers[0];
  const t = state.project.time;
  const rows = [];
  rows.push(`<div class="row"><label>名称</label><input id="ln" value="${ly.name}"></div>`);
  rows.push(`<div class="row"><label>入点/出点</label><input id="lin" type="number" step="0.01" value="${ly.inPoint}"><input id="lout" type="number" step="0.01" value="${Math.min(ly.outPoint, 999)}"></div>`);
  rows.push(`<div class="row"><label>混合</label><select id="blend">${["normal", "add", "screen", "multiply", "overlay"].map((m) => `<option ${ly.blendMode === m ? "selected" : ""}>${m}</option>`).join("")}</select></div>`);
  rows.push(`<div class="row"><label>父级</label><select id="parent"><option value="">无</option>${comp().layers.filter((l) => l.id !== ly.id).map((l) => `<option value="${l.id}" ${ly.parentId === l.id ? "selected" : ""}>${l.name}</option>`).join("")}</select></div>`);
  const addProp = (label, prop, path) => {
    const val = Array.isArray(prop.v) ? prop.v.join(",") : prop.v;
    rows.push(`<div class="row"><label>${label}</label><input data-path="${path}" value="${val}"><button data-anim="${path}">${prop.a ? "◆" : "◇"}</button><button data-expr="${path}">ƒ</button></div>`);
    if (prop.ee) rows.push(`<div class="row"><label>表达式</label><textarea data-exprsrc="${path}" rows="2">${prop.e || ""}</textarea></div>`);
  };
  addProp("锚点", ly.transform.anchor, "transform.anchor");
  addProp("位置", ly.transform.position, "transform.position");
  addProp("缩放", ly.transform.scale, "transform.scale");
  addProp("旋转", ly.transform.rotation, "transform.rotation");
  addProp("不透明度", ly.transform.opacity, "transform.opacity");
  if (ly.threeD) {
    addProp("旋转X", ly.transform.rotationX, "transform.rotationX");
    addProp("旋转Y", ly.transform.rotationY, "transform.rotationY");
  }
  if (ly.type === "text") {
    rows.push(`<div class="row"><label>内容</label><textarea id="txt" rows="3">${ly.text.content}</textarea></div>`);
    addProp("字号", ly.text.size, "text.size");
    addProp("行距", ly.text.leading, "text.leading");
    addProp("字距", ly.text.tracking, "text.tracking");
    rows.push(`<div class="row"><label>对齐</label><select id="align">${["left", "center", "right"].map((a) => `<option ${ly.text.align === a ? "selected" : ""}>${a}</option>`).join("")}</select></div>`);
    rows.push(`<div class="row"><label>动画器</label><input id="animOn" type="checkbox" ${ly.text.animator.enabled ? "checked" : ""}>
      <select id="based">${["chars", "words", "lines"].map((a) => `<option ${ly.text.animator.basedOn === a ? "selected" : ""}>${a}</option>`).join("")}</select></div>`);
    addProp("起始", ly.text.animator.start, "text.animator.start");
    addProp("结束", ly.text.animator.end, "text.animator.end");
    addProp("偏移", ly.text.animator.offset, "text.animator.offset");
    addProp("软边", ly.text.animator.softness, "text.animator.softness");
  }
  if (ly.type === "shape") {
    rows.push(`<div class="row tools"><button id="addTrim">修剪</button><button id="addRep">重复器</button><button id="addBool">布尔</button><button id="addRect">矩形</button><button id="addEll">椭圆</button></div>`);
    (ly.operators || []).forEach((op, i) => {
      rows.push(`<div class="small">操作 ${op.kind} <button data-opup="${i}">上</button><button data-opdn="${i}">下</button></div>`);
      if (op.kind === "trim") { addProp("开始", op.start, `operators[${i}].start`); addProp("结束", op.end, `operators[${i}].end`); addProp("偏移", op.offset, `operators[${i}].offset`); }
      if (op.kind === "boolean") rows.push(`<div class="row"><label>布尔</label><select data-bool="${i}"><option>union</option><option>subtract</option><option>intersect</option></select></div>`);
    });
  }
  if (ly.type === "mesh") {
    addProp("深度", ly.mesh.depth, "mesh.depth");
    addProp("倒角", ly.mesh.bevel, "mesh.bevel");
    addProp("弯曲", ly.mesh.bend, "mesh.bend");
    addProp("扭转", ly.mesh.twist, "mesh.twist");
    addProp("基础色", ly.material.color, "material.color");
    addProp("金属度", ly.material.metalness, "material.metalness");
    addProp("粗糙度", ly.material.roughness, "material.roughness");
    addProp("发光", ly.material.emission, "material.emission");
    rows.push(`<div class="row"><button id="addPin">添加图钉</button><button id="bindField">绑定场</button></div>`);
  }
  if (ly.type === "camera") {
    addProp("目标", ly.camera.target, "camera.target");
    addProp("视角", ly.camera.fov, "camera.fov");
    addProp("对焦", ly.camera.focus, "camera.focus");
    addProp("光圈", ly.camera.aperture, "camera.aperture");
  }
  if (ly.type === "light") {
    addProp("颜色", ly.light.color, "light.color");
    addProp("强度", ly.light.intensity, "light.intensity");
  }
  if (ly.type === "particles") {
    addProp("速率", ly.particles.rate, "particles.rate");
    addProp("速度", ly.particles.speed, "particles.speed");
    addProp("寿命", ly.particles.life, "particles.life");
    addProp("阻力", ly.particles.drag, "particles.drag");
    rows.push(`<div class="row"><label>种子</label><input id="seed" type="number" value="${ly.particles.seed}"></div>`);
  }
  if (ly.type === "audio") {
    addProp("频率", ly.audio.freq, "audio.freq");
    addProp("增益", ly.audio.gain, "audio.gain");
    rows.push(`<div class="row"><label>波形</label><select id="wave">${["sine", "square", "sawtooth", "triangle"].map((w) => `<option ${ly.audio.wave === w ? "selected" : ""}>${w}</option>`).join("")}</select></div>`);
  }
  if (ly.type === "precomp") {
    rows.push(`<div class="row"><label>重映射</label><input id="remap" type="checkbox" ${ly.timeRemapEnabled ? "checked" : ""}></div>`);
    addProp("时间", ly.timeRemap, "timeRemap");
  }
  rows.push(`<div class="row"><label>轨道遮罩</label><select id="matte"><option value="none">无</option><option value="alpha">Alpha</option><option value="luma">亮度</option></select>
    <label>反转</label><input id="matteInv" type="checkbox" ${ly.trackMatte.invert ? "checked" : ""}></div>`);
  rows.push(`<div class="row"><label>运动模糊</label><input id="lmb" type="checkbox" ${ly.motionBlur ? "checked" : ""}></div>`);
  (ly.effects || []).forEach((fx, i) => rows.push(`<div class="small">效果 ${fx.kind}</div>`));
  box.innerHTML = rows.join("");
  bindLayerProps(ly);
}

function bindCompProps() {
  const c = comp();
  $("cw").onchange = (e) => { pushUndo(); c.width = +e.target.value; fitView(); renderFrame(); };
  $("ch").onchange = (e) => { pushUndo(); c.height = +e.target.value; fitView(); renderFrame(); };
  $("cf").onchange = (e) => { pushUndo(); c.fps = +e.target.value; };
  $("cd").onchange = (e) => { pushUndo(); c.duration = +e.target.value; };
  $("ws").onchange = (e) => { c.workStart = +e.target.value; };
  $("we").onchange = (e) => { c.workEnd = +e.target.value; };
  $("mb").onchange = (e) => { c.motionBlur.enabled = e.target.checked; renderFrame(); };
}

function parseVal(str, old) {
  if (Array.isArray(old)) return str.split(",").map(Number);
  if (typeof old === "number") return Number(str);
  return str;
}

function getPath(obj, path) {
  return path.replace(/\[(\d+)\]/g, ".$1").split(".").reduce((o, k) => o?.[k], obj);
}

function bindLayerProps(ly) {
  const box = $("propBody");
  $("ln")?.addEventListener("change", (e) => { pushUndo(); ly.name = e.target.value; renderLayers(); });
  $("lin")?.addEventListener("change", (e) => { pushUndo(); ly.inPoint = +e.target.value; renderFrame(); });
  $("lout")?.addEventListener("change", (e) => { pushUndo(); ly.outPoint = +e.target.value; renderFrame(); });
  $("blend")?.addEventListener("change", (e) => { ly.blendMode = e.target.value; renderFrame(); });
  $("parent")?.addEventListener("change", (e) => { pushUndo(); setParentKeepWorld(ly, e.target.value || null); refreshAll(); });
  $("txt")?.addEventListener("change", (e) => { pushUndo(); ly.text.content = e.target.value; renderFrame(); });
  $("align")?.addEventListener("change", (e) => { ly.text.align = e.target.value; renderFrame(); });
  $("animOn")?.addEventListener("change", (e) => { ly.text.animator.enabled = e.target.checked; renderFrame(); });
  $("based")?.addEventListener("change", (e) => { ly.text.animator.basedOn = e.target.value; renderFrame(); });
  $("matte") && ($("matte").value = ly.trackMatte.type || "none");
  $("matte")?.addEventListener("change", (e) => { ly.trackMatte.type = e.target.value; renderFrame(); });
  $("matteInv")?.addEventListener("change", (e) => { ly.trackMatte.invert = e.target.checked; renderFrame(); });
  $("lmb")?.addEventListener("change", (e) => { ly.motionBlur = e.target.checked; renderFrame(); });
  $("seed")?.addEventListener("change", (e) => { ly.particles.seed = +e.target.value; state.ectx.simCache.frames.clear(); renderFrame(); });
  $("wave")?.addEventListener("change", (e) => { ly.audio.wave = e.target.value; });
  $("remap")?.addEventListener("change", (e) => { ly.timeRemapEnabled = e.target.checked; });
  $("addTrim")?.addEventListener("click", () => { pushUndo(); ly.operators.unshift(createOperator("trim")); renderProps(); renderFrame(); });
  $("addRep")?.addEventListener("click", () => { pushUndo(); ly.operators.unshift(createOperator("repeater")); renderProps(); renderFrame(); });
  $("addBool")?.addEventListener("click", () => { pushUndo(); ly.operators.unshift(createOperator("boolean")); renderProps(); renderFrame(); });
  $("addRect")?.addEventListener("click", () => { pushUndo(); ly.shapes.push(createShapeItem("rect")); renderFrame(); });
  $("addEll")?.addEventListener("click", () => { pushUndo(); ly.shapes.push(createShapeItem("ellipse")); renderFrame(); });
  $("addPin")?.addEventListener("click", () => { pushUndo(); ly.mesh.pins.push(createPin(0, 0, 0)); renderFrame(); });
  $("bindField")?.addEventListener("click", () => {
    if (!state.project.fields.length) state.project.fields.push(createField("falloff"));
    ly.mesh.fieldIds = state.project.fields.map((f) => f.id);
    ly.particles && (ly.particles.fieldIds = ly.mesh.fieldIds);
    renderFrame();
  });
  box.querySelectorAll("[data-path]").forEach((inp) => {
    inp.addEventListener("change", () => {
      pushUndo();
      const p = getPath(ly, inp.dataset.path);
      setValueAtTime(p, state.project.time, parseVal(inp.value, p.v), p.a);
      renderFrame();
    });
  });
  box.querySelectorAll("[data-anim]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pushUndo();
      const p = getPath(ly, btn.dataset.anim);
      if (!p.a) enableAnim(p, state.project.time, p.v);
      else p.a = !p.a;
      renderProps(); renderFrame();
    });
  });
  box.querySelectorAll("[data-expr]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = getPath(ly, btn.dataset.expr);
      p.ee = !p.ee;
      if (p.ee && !p.e) p.e = "value";
      renderProps(); renderFrame();
    });
  });
  box.querySelectorAll("[data-exprsrc]").forEach((ta) => {
    ta.addEventListener("change", () => {
      pushUndo();
      getPath(ly, ta.dataset.exprsrc).e = ta.value;
      renderFrame();
    });
  });
  box.querySelectorAll("[data-opup]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.opup; if (i > 0) { pushUndo(); const t = ly.operators[i]; ly.operators[i] = ly.operators[i - 1]; ly.operators[i - 1] = t; renderProps(); renderFrame(); }
  });
  box.querySelectorAll("[data-opdn]").forEach((b) => b.onclick = () => {
    const i = +b.dataset.opdn; if (i < ly.operators.length - 1) { pushUndo(); const t = ly.operators[i]; ly.operators[i] = ly.operators[i + 1]; ly.operators[i + 1] = t; renderProps(); renderFrame(); }
  });
}

function drawTimeline() {
  const cv = $("tlCanvas");
  const ctx = cv.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = cv.clientWidth, h = cv.clientHeight;
  ctx.fillStyle = "#14110f"; ctx.fillRect(0, 0, w, h);
  const c = comp();
  const dur = c.duration || 1;
  const xOf = (t) => 120 + (t / dur) * (w - 140);
  ctx.fillStyle = "#2a211b";
  ctx.fillRect(xOf(c.workStart), 0, xOf(c.workEnd) - xOf(c.workStart), h);
  ctx.fillStyle = "#a89480";
  ctx.font = "11px sans-serif";
  c.layers.forEach((ly, i) => {
    const y = 22 + i * 18;
    ctx.fillStyle = (state.project.selection || []).includes(ly.id) ? "#e07a3d" : "#cbb8a4";
    ctx.fillText(ly.name, 8, y + 10);
    ctx.fillStyle = "#3a2c24";
    ctx.fillRect(xOf(ly.inPoint), y, Math.max(2, xOf(Math.min(ly.outPoint, dur)) - xOf(ly.inPoint)), 12);
    walkProps(ly, "", (p) => {
      if (!p.a) return;
      ctx.fillStyle = "#f0b15a";
      for (const k of p.k) {
        const x = xOf(k.t);
        ctx.beginPath(); ctx.moveTo(x, y + 6); ctx.lineTo(x + 4, y + 10); ctx.lineTo(x, y + 14); ctx.lineTo(x - 4, y + 10); ctx.fill();
      }
    });
  });
  const px = xOf(state.project.time);
  ctx.strokeStyle = "#e07a3d";
  ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
}

function drawCurves(ev) {
  const cv = $("curveCanvas");
  const ctx = cv.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = cv.clientWidth, h = cv.clientHeight;
  ctx.fillStyle = "#14110f"; ctx.fillRect(0, 0, w, h);
  const ly = selectedLayers()[0];
  if (!ly) { ctx.fillStyle = "#a89480"; ctx.fillText("选择图层以查看曲线", 12, 20); return; }
  const prop = ly.transform.position;
  const dur = comp().duration;
  ctx.strokeStyle = "#e07a3d";
  ctx.beginPath();
  const samples = 48;
  const posAt = (t) => {
    if (prop.ee && prop.e) return evaluateComp(state.project, comp(), t, state.ectx).layers.find((L) => L.id === ly.id)?.transform.position || prop.v;
    return interpKeys(prop, t);
  };
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * dur;
    const v = posAt(t);
    const yv = Array.isArray(v) ? v[1] : v;
    const x = 10 + (t / dur) * (w - 20);
    const y = h - 16 - ((yv / (comp().height || 1)) * (h - 32));
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = "#7dcea0";
  ctx.beginPath();
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * dur;
    const a = posAt(t);
    const b = posAt(t + 1 / 60);
    const spd = a && b ? Math.hypot((b[0] - a[0]), (b[1] - a[1])) * 60 : 0;
    const x = 10 + (t / dur) * (w - 20);
    const y = h - 16 - Math.min(h - 32, spd * 0.15);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = "#a89480";
  ctx.fillText("值曲线 / 路径速度" + (prop.ee ? " · 表达式最终值" : ""), 10, 14);
}

function drawNodes(ev) {
  const cv = $("nodeCanvas");
  const ctx = cv.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = cv.clientWidth, h = cv.clientHeight;
  ctx.fillStyle = "#14110f"; ctx.fillRect(0, 0, w, h);
  const g = state.project.nodes || { nodes: [], edges: [] };
  for (const e of g.edges) {
    const a = g.nodes.find((n) => n.id === e.from), b = g.nodes.find((n) => n.id === e.to);
    if (!a || !b) continue;
    ctx.strokeStyle = "#e07a3d";
    ctx.beginPath(); ctx.moveTo(a.x + 90, a.y + 18); ctx.lineTo(b.x, b.y + 18); ctx.stroke();
  }
  for (const n of g.nodes) {
    ctx.fillStyle = "#2a221c";
    ctx.strokeStyle = "#e07a3d";
    ctx.fillRect(n.x, n.y, 100, 36);
    ctx.strokeRect(n.x, n.y, 100, 36);
    ctx.fillStyle = "#f0e6d8";
    ctx.fillText(n.name, n.x + 8, n.y + 22);
    const r = ev.graph?.results?.[n.id];
    if (r) { ctx.fillStyle = "#a89480"; ctx.fillText(r.type, n.x + 8, n.y + 48); }
  }
}

function bindUI() {
  document.querySelectorAll("[data-tool]").forEach((b) => b.onclick = () => {
    state.tool = b.dataset.tool;
    document.querySelectorAll("[data-tool]").forEach((x) => x.classList.toggle("active", x === b));
  });
  $("btnPlay").onclick = () => togglePlay();
  $("btnNew").onclick = () => { pushUndo(); state.project = createEmptyProject(); state.ectx = createEvalContext(state.project); fitView(); refreshAll(); };
  $("btnDemo").onclick = () => { pushUndo(); state.project = createDemoProject(); state.ectx = createEvalContext(state.project); fitView(); refreshAll(); };
  $("btnSave").onclick = () => {
    const blob = new Blob([serializeProject(state.project)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = (state.project.name || "project") + ".json"; a.click();
  };
  $("btnOpen").onclick = () => $("fileOpen").click();
  $("fileOpen").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    pushUndo();
    state.project = deserializeProject(await f.text());
    state.ectx = createEvalContext(state.project);
    fitView(); refreshAll();
  };
  $("btnUndo").onclick = undo;
  $("btnRedo").onclick = redo;
  $("btnPrecomp").onclick = precompose;
  $("btnAddField")?.remove();

  const ov = $("overlay");
  ov.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  $("tlCanvas").addEventListener("pointerdown", (e) => {
    const r = $("tlCanvas").getBoundingClientRect();
    const x = e.clientX - r.left;
    const dur = comp().duration;
    const t = Math.max(0, Math.min(dur, ((x - 120) / (r.width - 140)) * dur));
    state.project.time = t;
    state.drag = { kind: "scrub" };
    renderFrame();
  });
  $("nodeCanvas").addEventListener("dblclick", (e) => {
    const type = prompt("节点类型: " + Object.keys(NODE_DEFS).join(", "), "rect");
    if (!type || !NODE_DEFS[type]) return;
    pushUndo();
    const r = $("nodeCanvas").getBoundingClientRect();
    state.project.nodes.nodes.push(createNode(type, e.clientX - r.left, e.clientY - r.top));
    renderFrame();
  });
  $("nodeCanvas").addEventListener("click", (e) => {
    const r = $("nodeCanvas").getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = state.project.nodes.nodes.find((n) => x >= n.x && x <= n.x + 100 && y >= n.y && y <= n.y + 36);
    if (!hit) return;
    if (state.drag?.kind === "connectFrom") {
      const from = state.project.nodes.nodes.find((n) => n.id === state.drag.id);
      pushUndo();
      state.project.nodes.edges.push({ from: from.id, fromPort: NODE_DEFS[from.type].outs[0]?.id, to: hit.id, toPort: NODE_DEFS[hit.type].ins[0]?.id });
      state.drag = null;
    } else state.drag = { kind: "connectFrom", id: hit.id };
    renderFrame();
  });
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", () => { resizeCanvases(); fitView(); renderFrame(); });
  window.addEventListener("pointerdown", () => state.audio.unlock(), { once: false });
}

function togglePlay() {
  state.audio.unlock();
  state.playing = !state.playing;
  $("btnPlay").textContent = state.playing ? "暂停" : "播放";
}

function undo() { if (!state.undo.length) return; state.redo.push(snapshot()); restore(state.undo.pop()); }
function redo() { if (!state.redo.length) return; state.undo.push(snapshot()); restore(state.redo.pop()); }

function precompose() {
  const ids = state.project.selection || [];
  if (!ids.length) return;
  pushUndo();
  const c = comp();
  const sub = createComp({ name: "预合成", width: c.width, height: c.height, fps: c.fps, duration: c.duration, workEnd: c.duration });
  sub.layers = c.layers.filter((l) => ids.includes(l.id));
  c.layers = c.layers.filter((l) => !ids.includes(l.id));
  const ly = createLayer("precomp", { name: sub.name, precompId: sub.id, position: [c.width / 2, c.height / 2] });
  ly.outPoint = c.duration;
  c.layers.unshift(ly);
  state.project.comps.push(sub);
  state.project.selection = [ly.id];
  refreshAll();
}

function hitLayer(pt) {
  const ev = currentEval();
  for (const L of ev.layers) {
    if (!L.visible || L.layer.locked) continue;
    const p = transformPoint(L.world, [0, 0, 0]);
    if (Math.hypot(p[0] - pt[0], p[1] - pt[1]) < 80) return L;
    if (L.draw?.bounds) {
      const b = L.draw.bounds;
      const lp = transformPoint(mat4Invert(L.world), [pt[0], pt[1], 0]);
      if (lp[0] >= b.minx && lp[0] <= b.maxx && lp[1] >= b.miny && lp[1] <= b.maxy) return L;
    }
  }
  return null;
}

function onPointerDown(e) {
  const pt = screenToComp(e);
  if (state.tool === "pen") {
    state.pen.push(vert(pt[0] - comp().width / 2, pt[1] - comp().height / 2));
    if (e.detail === 2 && state.pen.length > 1) {
      pushUndo();
      const ly = createLayer("shape", { position: [comp().width / 2, comp().height / 2] });
      ly.shapes = [{ id: uid("sh"), kind: "path", name: "路径", path: { closed: true, verts: state.pen } }];
      ly.operators = [createOperator("fill"), createOperator("stroke")];
      ly.outPoint = comp().duration;
      comp().layers.unshift(ly);
      state.project.selection = [ly.id];
      state.pen = [];
      refreshAll();
    }
    return;
  }
  if (state.tool === "rect" || state.tool === "ellipse") {
    pushUndo();
    const ly = createLayer("shape", { position: pt });
    ly.shapes = [createShapeItem(state.tool === "rect" ? "rect" : "ellipse")];
    ly.operators = [createOperator("fill"), createOperator("stroke")];
    ly.outPoint = comp().duration;
    comp().layers.unshift(ly);
    state.project.selection = [ly.id];
    refreshAll();
    return;
  }
  if (state.tool === "text") {
    pushUndo();
    const ly = createLayer("text", { position: pt, content: "文字" });
    ly.outPoint = comp().duration;
    comp().layers.unshift(ly);
    state.project.selection = [ly.id];
    refreshAll();
    return;
  }
  const hit = hitLayer(pt);
  if (hit) {
    if (!e.shiftKey) state.project.selection = [hit.id];
    const ly = hit.layer;
    pushUndo();
    if (state.tool === "anchor") state.drag = { kind: "anchor", id: ly.id, start: pt, origA: clone(ly.transform.anchor.v), origP: clone(ly.transform.position.v) };
    else if (state.tool === "pin" && ly.mesh) {
      ly.mesh.pins.push(createPin(pt[0] - ly.transform.position.v[0], pt[1] - ly.transform.position.v[1], 0));
      state.drag = { kind: "pin", id: ly.id, pin: ly.mesh.pins.length - 1 };
    } else state.drag = { kind: "move", id: ly.id, start: pt, orig: clone(ly.transform.position.v) };
    refreshAll();
  } else {
    state.project.selection = [];
    refreshAll();
  }
}

function onPointerMove(e) {
  if (!state.drag) return;
  if (state.drag.kind === "scrub") {
    const r = $("tlCanvas").getBoundingClientRect();
    const x = e.clientX - r.left;
    const dur = comp().duration;
    state.project.time = Math.max(0, Math.min(dur, ((x - 120) / (r.width - 140)) * dur));
    renderFrame();
    return;
  }
  const pt = screenToComp(e);
  const ly = findLayer(comp(), state.drag.id);
  if (!ly) return;
  if (state.drag.kind === "move") {
    const dx = pt[0] - state.drag.start[0], dy = pt[1] - state.drag.start[1];
    const v = clone(state.drag.orig);
    v[0] += dx; v[1] += dy;
    setValueAtTime(ly.transform.position, state.project.time, v, ly.transform.position.a);
    renderFrame();
  }
  if (state.drag.kind === "anchor") {
    const dx = pt[0] - state.drag.start[0], dy = pt[1] - state.drag.start[1];
    const a = clone(state.drag.origA); a[0] += dx; a[1] += dy;
    const p = clone(state.drag.origP); p[0] += dx; p[1] += dy;
    ly.transform.anchor.v = a;
    ly.transform.position.v = p;
    renderFrame();
  }
  if (state.drag.kind === "pin") {
    const pin = ly.mesh.pins[state.drag.pin];
    setValueAtTime(pin.position, state.project.time, [pt[0] - ly.transform.position.v[0], pt[1] - ly.transform.position.v[1], pin.position.v[2] || 0], pin.position.a);
    renderFrame();
  }
}

function onPointerUp() {
  if (state.drag && state.drag.kind !== "scrub" && state.drag.kind !== "connectFrom") renderProps();
  if (state.drag?.kind !== "connectFrom") state.drag = null;
}

function onKey(e) {
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return;
  if (e.code === "Space") { e.preventDefault(); togglePlay(); }
  if (e.key === "F9") {
    const ly = selectedLayers()[0];
    if (ly) { pushUndo(); walkProps(ly, "", (p) => { if (p.a) easyEase(p.k); }); renderFrame(); }
  }
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "c") { e.preventDefault(); precompose(); }
  if (e.ctrlKey && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  if (e.ctrlKey && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
  if (e.ctrlKey && e.key.toLowerCase() === "c") {
    const ly = selectedLayers()[0];
    if (ly) state.clipKeys = clone(ly.transform.position.k || []);
  }
  if (e.ctrlKey && e.key.toLowerCase() === "v") {
    const ly = selectedLayers()[0];
    if (ly && state.clipKeys.length) { pushUndo(); pasteKeys(ly.transform.position, state.clipKeys, state.project.time); renderFrame(); }
  }
  if (e.key === "Delete" || e.key === "Backspace") {
    const ids = new Set(state.project.selection || []);
    if (ids.size) { pushUndo(); comp().layers = comp().layers.filter((l) => !ids.has(l.id)); state.project.selection = []; refreshAll(); }
  }
  if (e.key === "j" || e.key === "k") {
    const ly = selectedLayers()[0];
    if (ly?.transform.position.a) {
      const k = nearestKey(ly.transform.position, state.project.time, e.key === "j" ? -1 : 1);
      if (k) { state.project.time = k.t; renderFrame(); }
    }
  }
  if (e.key === "ArrowLeft") { state.project.time = Math.max(0, state.project.time - 1 / comp().fps); renderFrame(); }
  if (e.key === "ArrowRight") { state.project.time = Math.min(comp().duration, state.project.time + 1 / comp().fps); renderFrame(); }
}

function tick(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = (ts - state.lastTs) / 1000;
  state.lastTs = ts;
  if (state.playing && !state.exportMode) {
    const c = comp();
    state.project.time += dt;
    if (state.project.time > c.workEnd) state.project.time = c.workStart;
    state.audio.sync(c, state.project.time, true, false);
    renderFrame();
  } else if (state.project) {
    state.audio.sync(comp(), state.project.time, false, state.exportMode);
  }
  requestAnimationFrame(tick);
}

async function boot() {
  $("status").textContent = "载入字体…";
  await loadFonts();
  state.renderer = createRenderer($("glview"));
  state.project = createDemoProject();
  state.ectx = createEvalContext(state.project);
  resizeCanvases();
  fitView();
  bindUI();
  refreshAll();
  requestAnimationFrame(tick);

  window.videoExport = {
    runs: ["demo"],
    async begin(runId, { fps }) {
      if (runId !== "demo") throw new Error("unknown run");
      state.exportMode = true;
      state.playing = false;
      state.exportFps = fps || 30;
      if (!state.project.demo) {
        state.project = createDemoProject();
        state.ectx = createEvalContext(state.project);
      }
      state.project.time = 0;
      fitView();
      refreshAll();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { frames: Math.round(15 * state.exportFps) };
    },
    async frame(i) {
      state.project.time = i / state.exportFps;
      state.audio.sync(comp(), state.project.time, false, true);
      refreshAll();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
    end() {
      state.exportMode = false;
      refreshAll();
    },
  };
}

boot().catch((err) => {
  console.error(err);
  $("status").textContent = "启动失败: " + err.message;
});
