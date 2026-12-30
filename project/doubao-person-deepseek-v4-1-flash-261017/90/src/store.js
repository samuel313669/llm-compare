import * as THREE from 'three';

/* =====================================================================
 * Application state, object lifecycle, selection model, material /
 * appearance pipeline, parametric edits, snapshot & undo/redo history.
 * ===================================================================== */

const state = {
  objects: [],
  selection: [],       // ordered operand ids: [A, B]
  activeId: null,      // inspected & gizmo target
  view: 'persp',
  viewMode: 'solid',   // solid | wire | xray
  gizmoMode: 'translate',
  snap: { enabled: false, step: 1, angle: 15 },
  exportFormat: 'binary',
  exportScope: 'all',
  idSeq: 1,
  nameSeq: {},
  undoStack: [],
  redoStack: [],
  historyLimit: 60,
  lastExport: null,
  lastBoolean: null,
  demoHintVisible: false,
  demoHintDismissed: false,
};

const GIZMO_LABELS = { translate: '移动', rotate: '旋转', scale: '缩放' };

/* ---------------------------------------------------------------------
 * Small numeric helpers
 * --------------------------------------------------------------------- */
function round4(v) {
  if (!Number.isFinite(v)) return 0;
  const r = Math.round(v * 10000) / 10000;
  return r === 0 ? 0 : r;
}
function round2(v) {
  if (!Number.isFinite(v)) return 0;
  const r = Math.round(v * 100) / 100;
  return r === 0 ? 0 : r;
}
function degToRad(d) { return (d * Math.PI) / 180; }
function radToDeg(r) { return (r * 180) / Math.PI; }

/* ---------------------------------------------------------------------
 * Lookups & naming
 * --------------------------------------------------------------------- */
function getObject(id) {
  return state.objects.find((o) => o.id === id) || null;
}
function activeObject() {
  return state.activeId ? getObject(state.activeId) : null;
}
function objectRole(id) {
  const i = state.selection.indexOf(id);
  return i === 0 ? 'A' : i === 1 ? 'B' : null;
}
function nameExists(name) {
  return state.objects.some((o) => o.name === name);
}
function uniqueAutoName(base) {
  state.nameSeq[base] = (state.nameSeq[base] || 0) + 1;
  let n = state.nameSeq[base];
  let name = `${base} ${n}`;
  while (nameExists(name)) { n += 1; name = `${base} ${n}`; }
  state.nameSeq[base] = n;
  return name;
}
function uniqueCopyName(name) {
  const base = name.replace(/\s*副本(\s*\d+)?$/, '').trim() || '实体';
  let candidate = `${base} 副本`;
  let n = 2;
  while (nameExists(candidate)) { candidate = `${base} 副本 ${n}`; n += 1; }
  return candidate;
}

/* ---------------------------------------------------------------------
 * Object creation / disposal / geometry pipeline
 * --------------------------------------------------------------------- */
function makeObject(type, opts = {}) {
  const def = PRIMITIVE_DEFS[type] || PRIMITIVE_DEFS.box;
  let id = opts.id;
  if (id) {
    const n = parseInt(String(id).replace(/\D+/g, ''), 10) || 0;
    state.idSeq = Math.max(state.idSeq, n + 1);
  } else {
    id = `obj_${state.idSeq++}`;
  }
  const params = def.defaults ? { ...def.defaults, ...(opts.params || {}) } : null;
  let position = { x: 0, y: 0, z: 0 };
  if (opts.position) {
    position = { ...position, ...opts.position };
  } else if (params) {
    position.y = primitiveHeight(type, params) / 2;
  }
  return {
    id,
    name: opts.name || uniqueAutoName(def.label),
    type,
    params,
    position,
    rotation: { x: 0, y: 0, z: 0, ...(opts.rotation || {}) },
    scale: { x: 1, y: 1, z: 1, ...(opts.scale || {}) },
    color: normalizeHex(opts.color) || def.defaultColor || '#93a8c0',
    surface: opts.surface || def.defaultSurface || 'metal',
    visible: opts.visible !== false,
    locked: !!opts.locked,
    hint: opts.hint || null,
    baked: opts.baked ? { positions: opts.baked.positions, normals: opts.baked.normals } : null,
    mesh: null,
    edges: null,
    triangleCount: 0,
  };
}

function triangleCountOfGeometry(geo) {
  if (!geo) return 0;
  if (geo.index) return Math.floor(geo.index.count / 3);
  const pos = geo.attributes.position;
  return pos ? Math.floor(pos.count / 3) : 0;
}

function buildGeometryFor(obj) {
  if (obj.baked) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(obj.baked.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(obj.baked.normals, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
  return buildParametricGeometry(obj.type, obj.params);
}

function computeObjectMaterial(obj) {
  const role = objectRole(obj.id);
  const mode = state.viewMode;
  const isCutter = obj.hint === 'cutter';
  const colorHex = isCutter ? '#ff465c' : obj.color;
  const surface = isCutter ? 'glass' : obj.surface;
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex) });

  if (surface === 'metal') {
    mat.metalness = 0.82;
    mat.roughness = 0.3;
    mat.envMapIntensity = 1.0;
  } else if (surface === 'matte') {
    mat.metalness = 0.05;
    mat.roughness = 0.8;
    mat.envMapIntensity = 0.75;
  } else {
    // 半透明 glass
    mat.metalness = 0.08;
    mat.roughness = 0.16;
    mat.envMapIntensity = 1.0;
    mat.transparent = true;
    mat.opacity = 0.42;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
  }

  if (mode === 'xray') {
    mat.transparent = true;
    mat.opacity = 0.15;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
    mat.metalness = 0.1;
    mat.roughness = 0.55;
    mat.envMapIntensity = 0.6;
    mat.emissive = new THREE.Color(colorHex);
    mat.emissiveIntensity = 0.08;
  } else if (mode === 'wire') {
    mat.wireframe = true;
    mat.transparent = false;
    mat.opacity = 1;
    mat.depthWrite = true;
    mat.side = THREE.FrontSide;
    mat.metalness = 0.15;
    mat.roughness = 0.65;
    mat.envMapIntensity = 0.4;
    mat.emissive = new THREE.Color(colorHex);
    mat.emissiveIntensity = 0.5;
  }

  if (isCutter && !role) {
    mat.emissive = new THREE.Color(mode === 'wire' ? '#ff3348' : '#ff2340');
    mat.emissiveIntensity = mode === 'wire' ? 0.95 : 0.55;
  }
  if (role && mode !== 'wire') {
    mat.emissive = new THREE.Color(role === 'A' ? '#ff8c1a' : '#11a6dd');
    mat.emissiveIntensity = mode === 'xray' ? 0.25 : 0.12;
  }
  return mat;
}

function computeEdgeAppearance(obj) {
  const role = objectRole(obj.id);
  const mode = state.viewMode;
  let colorHex;
  let opacity;
  if (role === 'A') { colorHex = '#ffbe55'; opacity = 1; }
  else if (role === 'B') { colorHex = '#5fdcff'; opacity = 1; }
  else if (obj.hint === 'cutter') { colorHex = '#ff8494'; opacity = 0.9; }
  else { colorHex = lightenHex(obj.hint === 'cutter' ? '#ff465c' : obj.color, 0.55); opacity = mode === 'xray' ? 0.8 : 0.5; }
  return { colorHex, opacity, visible: mode !== 'wire' };
}

function applyObjectTransform(obj) {
  const m = obj.mesh;
  if (!m) return;
  m.position.set(obj.position.x, obj.position.y, obj.position.z);
  m.rotation.set(degToRad(obj.rotation.x), degToRad(obj.rotation.y), degToRad(obj.rotation.z), 'XYZ');
  m.scale.set(obj.scale.x || 1, obj.scale.y || 1, obj.scale.z || 1);
  m.visible = !!obj.visible;
  m.updateMatrixWorld(true);
}

function applyObjectAppearance(obj) {
  if (!obj.mesh) return;
  const old = obj.mesh.material;
  const next = computeObjectMaterial(obj);
  obj.mesh.material = next;
  if (old && old !== next) old.dispose();
  const isCutter = obj.hint === 'cutter';
  obj.mesh.castShadow = !!obj.visible && !isCutter && obj.surface !== 'glass' && state.viewMode !== 'xray';
  obj.mesh.receiveShadow = true;
  const ea = computeEdgeAppearance(obj);
  if (obj.edges) {
    obj.edges.visible = ea.visible;
    obj.edges.material.color.set(ea.colorHex);
    obj.edges.material.opacity = ea.opacity;
    obj.edges.material.needsUpdate = true;
  }
  obj.mesh.visible = !!obj.visible;
}

function applyAllAppearance() {
  for (const obj of state.objects) applyObjectAppearance(obj);
}

function createMeshForObject(obj) {
  const geo = buildGeometryFor(obj);
  obj.mesh = new THREE.Mesh(geo, computeObjectMaterial(obj));
  obj.mesh.userData.id = obj.id;
  obj.mesh.receiveShadow = true;
  obj.edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo, 24),
    new THREE.LineBasicMaterial({ color: 0x9fc4ee, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
  );
  obj.edges.userData.isEdge = true;
  obj.edges.renderOrder = 2;
  obj.mesh.add(obj.edges);
  obj.triangleCount = triangleCountOfGeometry(geo);
  applyObjectTransform(obj);
  applyObjectAppearance(obj);
  SCENE.scene.add(obj.mesh);
  return obj;
}

function addObjectToScene(obj) {
  return createMeshForObject(obj);
}

function disposeObject(obj) {
  const g = SCENE.gizmo;
  if (g && g.object && obj.mesh && g.object === obj.mesh) g.detach();
  if (obj.mesh) {
    SCENE.scene.remove(obj.mesh);
    if (obj.edges) {
      obj.edges.geometry.dispose();
      obj.edges.material.dispose();
    }
    obj.mesh.geometry.dispose();
    if (Array.isArray(obj.mesh.material)) obj.mesh.material.forEach((m) => m.dispose());
    else if (obj.mesh.material) obj.mesh.material.dispose();
  }
  obj.mesh = null;
  obj.edges = null;
}

function rebuildObjectGeometry(obj) {
  if (!obj.mesh) return;
  const oldGeo = obj.mesh.geometry;
  const geo = buildGeometryFor(obj);
  obj.mesh.geometry = geo;
  if (oldGeo) oldGeo.dispose();
  if (obj.edges) {
    obj.edges.geometry.dispose();
    obj.edges.geometry = new THREE.EdgesGeometry(geo, 24);
  }
  obj.triangleCount = triangleCountOfGeometry(geo);
}

function removeObjectFromState(obj) {
  const idx = state.objects.indexOf(obj);
  if (idx >= 0) state.objects.splice(idx, 1);
  state.selection = state.selection.filter((id) => id !== obj.id);
  if (state.activeId === obj.id) {
    state.activeId = state.selection[state.selection.length - 1] || null;
  }
  disposeObject(obj);
}

/* ---------------------------------------------------------------------
 * Gizmo settings, attachment & drag callbacks
 * --------------------------------------------------------------------- */
function applyGizmoSettings() {
  const g = SCENE.gizmo;
  if (!g) return;
  const mode = state.gizmoMode;
  g.setMode(mode);
  g.setSpace(mode === 'translate' ? 'world' : 'local');
  if (state.snap.enabled) {
    g.setTranslationSnap(state.snap.step);
    g.setRotationSnap(degToRad(state.snap.angle));
    g.setScaleSnap(0.05);
  } else {
    g.setTranslationSnap(null);
    g.setRotationSnap(null);
    g.setScaleSnap(null);
  }
}

function attachGizmo() {
  const g = SCENE.gizmo;
  if (!g) return;
  const obj = activeObject();
  if (obj && obj.mesh && obj.visible && !obj.locked && state.selection.includes(obj.id)) {
    applyGizmoSettings();
    if (g.object !== obj.mesh) g.attach(obj.mesh);
  } else if (g.object) {
    g.detach();
  }
}

let gizmoDragSnapshot = null;
let gizmoDragLabel = '';

function onGizmoDragStart() {
  gizmoDragSnapshot = snapshotState();
  gizmoDragLabel = GIZMO_LABELS[state.gizmoMode] || '变换';
  setStatus(`${gizmoDragLabel}中…`);
}

function syncActiveFromMesh() {
  const obj = activeObject();
  if (!obj || !obj.mesh) return;
  const m = obj.mesh;
  obj.position = { x: round4(m.position.x), y: round4(m.position.y), z: round4(m.position.z) };
  obj.rotation = {
    x: round4(radToDeg(m.rotation.x)),
    y: round4(radToDeg(m.rotation.y)),
    z: round4(radToDeg(m.rotation.z)),
  };
  obj.scale = { x: round4(m.scale.x), y: round4(m.scale.y), z: round4(m.scale.z) };
  if (typeof updateInspectorTransformValues === 'function') updateInspectorTransformValues();
  updateStatsUI();
}

function onGizmoObjectChange() {
  syncActiveFromMesh();
}

function onGizmoDragEnd() {
  const obj = activeObject();
  if (obj && obj.mesh) {
    syncActiveFromMesh();
    applyObjectTransform(obj);
  }
  if (gizmoDragSnapshot) {
    const changed = historyRecord(gizmoDragSnapshot, gizmoDragLabel);
    gizmoDragSnapshot = null;
    if (changed) {
      toast(`已${gizmoDragLabel}「${obj ? obj.name : ''}」`, 'info', 1800);
    }
  }
  if (typeof updateInspectorTransformValues === 'function') updateInspectorTransformValues();
  updateStatsUI();
  updateStatus();
}

/* ---------------------------------------------------------------------
 * Selection model
 * --------------------------------------------------------------------- */
function selectSingle(id) {
  const obj = getObject(id);
  if (!obj) return;
  state.selection = [id];
  state.activeId = id;
  onSelectionChanged();
}

function toggleSelect(id) {
  const obj = getObject(id);
  if (!obj) return;
  const i = state.selection.indexOf(id);
  if (i >= 0) {
    state.selection.splice(i, 1);
    if (state.activeId === id) state.activeId = state.selection[state.selection.length - 1] || null;
  } else {
    state.selection.push(id);
    while (state.selection.length > 2) state.selection.shift();
    state.activeId = id;
  }
  onSelectionChanged();
}

function clearSelection() {
  if (!state.selection.length && !state.activeId) return;
  state.selection = [];
  state.activeId = null;
  onSelectionChanged();
}

function setActive(id) {
  if (!state.selection.includes(id) || state.activeId === id) return;
  state.activeId = id;
  onSelectionChanged();
}

function onSelectionChanged() {
  state.selection = state.selection.filter((id) => !!getObject(id));
  if (state.activeId && !state.selection.includes(state.activeId)) state.activeId = null;
  if (!state.activeId && state.selection.length) state.activeId = state.selection[0];
  attachGizmo();
  applyAllAppearance();
  if (typeof renderOutliner === 'function') renderOutliner();
  if (typeof renderInspector === 'function') renderInspector();
  if (typeof renderCSGPanel === 'function') renderCSGPanel();
  if (typeof updateStatus === 'function') updateStatus();
  if (typeof updateStatsUI === 'function') updateStatsUI();
}

function handleViewportPick(clientX, clientY, multi) {
  const canvas = SCENE.renderer && SCENE.renderer.domElement;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
  SCENE.raycaster.setFromCamera(new THREE.Vector2(nx, ny), SCENE.camera);
  const visible = state.objects.filter((o) => o.visible && o.mesh);
  const hits = SCENE.raycaster.intersectObjects(visible.map((o) => o.mesh), false);
  if (hits.length) {
    const obj = getObject(hits[0].object.userData.id);
    if (!obj) return;
    if (obj.locked) {
      toast(`「${obj.name}」已锁定，解锁后才能选择与操作`, 'warn', 2400);
      return;
    }
    if (multi) toggleSelect(obj.id);
    else selectSingle(obj.id);
  } else if (!multi) {
    clearSelection();
  }
}

/* ---------------------------------------------------------------------
 * View / display / gizmo / snap setters
 * --------------------------------------------------------------------- */
function setViewMode(mode) {
  if (!['solid', 'wire', 'xray'].includes(mode)) return;
  state.viewMode = mode;
  applyAllAppearance();
  if (typeof syncViewModeUI === 'function') syncViewModeUI();
  setStatus(`显示模式：${{ solid: '实体', wire: '线框', xray: 'X-Ray 半透明透视' }[mode]}`);
}

function setGizmoMode(mode) {
  if (!['translate', 'rotate', 'scale'].includes(mode)) return;
  state.gizmoMode = mode;
  const obj = activeObject();
  if (obj && obj.mesh && obj.visible && !obj.locked && state.selection.includes(obj.id)) {
    applyGizmoSettings();
    if (SCENE.gizmo.object !== obj.mesh) SCENE.gizmo.attach(obj.mesh);
  } else {
    applyGizmoSettings();
  }
  if (typeof syncGizmoUI === 'function') syncGizmoUI();
  setStatus(`变换手柄：${{ translate: '移动 (G/W)', rotate: '旋转 (R/E)', scale: '缩放 (S)' }[mode]}`);
}

function setSnap(enabled, step) {
  if (typeof enabled === 'boolean') state.snap.enabled = enabled;
  if (step === 1 || step === 5) state.snap.step = step;
  applyGizmoSettings();
  if (typeof syncSnapUI === 'function') syncSnapUI();
  setStatus(state.snap.enabled ? `网格吸附：开 · 平移 ${state.snap.step} mm · 旋转 ${state.snap.angle}°` : '网格吸附：关');
}

/* ---------------------------------------------------------------------
 * Object mutations (each records an undo step)
 * --------------------------------------------------------------------- */
function findFreeSpot() {
  const slots = [
    [0, 0], [64, 36], [-64, 36], [64, -36], [-64, -36],
    [128, 0], [-128, 0], [0, 96], [0, -96], [128, 92], [-128, 92], [128, -92], [-128, -92],
  ];
  for (const [x, z] of slots) {
    let free = true;
    for (const o of state.objects) {
      if (Math.hypot(o.position.x - x, o.position.z - z) < 34) { free = false; break; }
    }
    if (free) return { x, z };
  }
  const n = state.objects.length;
  return { x: ((n % 5) - 2) * 74, z: 124 };
}

function addPrimitive(type) {
  const def = PRIMITIVE_DEFS[type];
  if (!def || !def.defaults) return null;
  const before = snapshotState();
  const params = { ...def.defaults };
  const h = primitiveHeight(type, params);
  const spot = findFreeSpot();
  const obj = makeObject(type, { params, position: { x: spot.x, y: h / 2, z: spot.z } });
  addObjectToScene(obj);
  state.objects.push(obj);
  state.selection = [obj.id];
  state.activeId = obj.id;
  historyRecord(before, `添加 ${def.label}`);
  onSelectionChanged();
  if (typeof updateStatsUI === 'function') updateStatsUI();
  toast(`已添加「${obj.name}」到工作台`, 'success', 2000);
  return obj;
}

function deleteObject(id) {
  const obj = getObject(id);
  if (!obj) return false;
  if (obj.locked) {
    toast(`「${obj.name}」已锁定，请先解锁再删除`, 'warn', 2400);
    return false;
  }
  const before = snapshotState();
  removeObjectFromState(obj);
  historyRecord(before, `删除 ${obj.name}`);
  refreshAfterMutation();
  toast(`已删除「${obj.name}」`, 'info', 2000);
  return true;
}

function deleteSelected() {
  const targets = state.selection.map(getObject).filter(Boolean);
  if (!targets.length) return false;
  const locked = targets.filter((o) => o.locked);
  if (locked.length) {
    toast(`「${locked[0].name}」已锁定，请先解锁再删除`, 'warn', 2400);
    return false;
  }
  const before = snapshotState();
  const names = targets.map((o) => o.name).join('、');
  for (const obj of targets) removeObjectFromState(obj);
  historyRecord(before, `删除 ${names}`);
  refreshAfterMutation();
  toast(`已删除 ${targets.length} 个实体：${names}`, 'info', 2200);
  return true;
}

function duplicateObject(id) {
  const src = getObject(id);
  if (!src) return null;
  if (src.locked) {
    toast(`「${src.name}」已锁定，请先解锁再复制`, 'warn', 2400);
    return null;
  }
  const before = snapshotState();
  const copy = makeObject(src.type, {
    name: uniqueCopyName(src.name),
    params: src.params ? { ...src.params } : null,
    position: { x: src.position.x + 14, y: src.position.y, z: src.position.z + 14 },
    rotation: { ...src.rotation },
    scale: { ...src.scale },
    color: src.color,
    surface: src.surface,
    visible: true,
    locked: false,
    hint: null,
    baked: src.baked ? { positions: src.baked.positions, normals: src.baked.normals } : null,
  });
  addObjectToScene(copy);
  state.objects.push(copy);
  state.selection = [copy.id];
  state.activeId = copy.id;
  historyRecord(before, `复制 ${src.name}`);
  onSelectionChanged();
  updateStatsUI();
  toast(`已复制为「${copy.name}」`, 'success', 2000);
  return copy;
}

function duplicateSelected() {
  const obj = activeObject();
  if (!obj) {
    toast('请先选择一个实体再复制 (Ctrl+D)', 'warn', 2000);
    return null;
  }
  return duplicateObject(obj.id);
}

function renameObject(id, newName) {
  const obj = getObject(id);
  if (!obj) return false;
  const name = String(newName == null ? '' : newName).trim().slice(0, 48);
  if (!name || name === obj.name) return false;
  if (nameExists(name)) {
    toast(`已存在同名实体「${name}」，请换一个名称`, 'warn', 2200);
    return false;
  }
  const before = snapshotState();
  obj.name = name;
  historyRecord(before, '重命名');
  if (typeof renderOutliner === 'function') renderOutliner();
  if (typeof renderInspector === 'function') renderInspector();
  if (typeof renderCSGPanel === 'function') renderCSGPanel();
  updateStatus();
  return true;
}

function toggleVisible(id) {
  const obj = getObject(id);
  if (!obj) return;
  const before = snapshotState();
  obj.visible = !obj.visible;
  if (!obj.visible) {
    state.selection = state.selection.filter((x) => x !== id);
    if (state.activeId === id) state.activeId = state.selection[state.selection.length - 1] || null;
  }
  historyRecord(before, obj.visible ? `显示 ${obj.name}` : `隐藏 ${obj.name}`);
  onSelectionChanged();
  updateStatsUI();
}

function toggleLock(id) {
  const obj = getObject(id);
  if (!obj) return;
  const before = snapshotState();
  obj.locked = !obj.locked;
  historyRecord(before, obj.locked ? `锁定 ${obj.name}` : `解锁 ${obj.name}`);
  onSelectionChanged();
  updateStatsUI();
}

/* ---------------------------------------------------------------------
 * Snapshot / Undo / Redo
 * --------------------------------------------------------------------- */
function snapshotState() {
  return {
    objects: state.objects.map((o) => ({
      id: o.id,
      name: o.name,
      type: o.type,
      params: o.params ? { ...o.params } : null,
      position: { ...o.position },
      rotation: { ...o.rotation },
      scale: { ...o.scale },
      color: o.color,
      surface: o.surface,
      visible: !!o.visible,
      locked: !!o.locked,
      hint: o.hint || null,
      baked: o.baked ? { positions: o.baked.positions, normals: o.baked.normals } : null,
    })),
    selection: [...state.selection],
    activeId: state.activeId,
  };
}

function snapshotSignature(snap) {
  return JSON.stringify(snap, (k, v) => {
    if (k === 'baked' && v) return `baked:${v.positions.length}:${v.positions[0]}:${v.positions[v.positions.length - 1]}`;
    return v;
  });
}

function historyRecord(beforeSnap, label) {
  if (!beforeSnap) return false;
  if (snapshotSignature(beforeSnap) === snapshotSignature(snapshotState())) return false;
  state.undoStack.push({ snap: beforeSnap, label: label || '编辑' });
  if (state.undoStack.length > state.historyLimit) state.undoStack.shift();
  state.redoStack.length = 0;
  if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  return true;
}

function restoreStateSnapshot(snap) {
  if (SCENE.gizmo && SCENE.gizmo.object) SCENE.gizmo.detach();
  for (const o of state.objects) disposeObject(o);
  state.objects = [];
  for (const s of snap.objects) {
    const obj = makeObject(s.type, {
      id: s.id, name: s.name, params: s.params, position: s.position, rotation: s.rotation, scale: s.scale,
      color: s.color, surface: s.surface, visible: s.visible, locked: s.locked, hint: s.hint, baked: s.baked,
    });
    addObjectToScene(obj);
    state.objects.push(obj);
  }
  state.selection = snap.selection.filter((id) => !!getObject(id));
  state.activeId = snap.activeId && state.selection.includes(snap.activeId)
    ? snap.activeId
    : (state.selection[state.selection.length - 1] || null);
  attachGizmo();
  applyAllAppearance();
  if (typeof renderOutliner === 'function') renderOutliner();
  if (typeof renderInspector === 'function') renderInspector();
  if (typeof renderCSGPanel === 'function') renderCSGPanel();
  if (typeof updateStatsUI === 'function') updateStatsUI();
  if (typeof updateStatus === 'function') updateStatus();
  if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
}

function undo() {
  if (!state.undoStack.length) return false;
  const cur = snapshotState();
  const entry = state.undoStack.pop();
  state.redoStack.push({ snap: cur, label: entry.label });
  restoreStateSnapshot(entry.snap);
  toast(`已撤销：${entry.label}`, 'info', 2000);
  return true;
}

function redo() {
  if (!state.redoStack.length) return false;
  const cur = snapshotState();
  const entry = state.redoStack.pop();
  state.undoStack.push({ snap: cur, label: entry.label });
  restoreStateSnapshot(entry.snap);
  toast(`已重做：${entry.label}`, 'success', 2000);
  return true;
}

function refreshAfterMutation() {
  applyAllAppearance();
  attachGizmo();
  if (typeof renderOutliner === 'function') renderOutliner();
  if (typeof renderInspector === 'function') renderInspector();
  if (typeof renderCSGPanel === 'function') renderCSGPanel();
  if (typeof updateStatsUI === 'function') updateStatsUI();
  if (typeof updateStatus === 'function') updateStatus();
  if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  if (typeof syncDemoHint === 'function') syncDemoHint();
}

/* ---------------------------------------------------------------------
 * Live object property edits (inspector): caller handles history snapshots
 * --------------------------------------------------------------------- */
function setObjectTransformValue(obj, group, axis, num) {
  if (!obj || !Number.isFinite(num)) return;
  if (group === 'position') {
    obj.position[axis] = round4(num);
  } else if (group === 'rotation') {
    obj.rotation[axis] = round4(num);
  } else if (group === 'scale') {
    obj.scale[axis] = Math.max(0.02, round4(num));
  }
  applyObjectTransform(obj);
  updateStatsUI();
}

function setObjectParam(obj, key, num) {
  if (!obj || !obj.params) return;
  obj.params[key] = num;
  if (obj.type === 'torus') {
    // keep the tube from swallowing the main ring (matches the geometry builder's clamp)
    const maxTube = Math.round(obj.params.radius * 0.92 * 100) / 100;
    if (obj.params.tube > maxTube) obj.params.tube = maxTube;
    const minRadius = Math.ceil((obj.params.tube / 0.92) * 100 - 1e-6) / 100;
    if (obj.params.radius < minRadius) obj.params.radius = minRadius;
  }
  rebuildObjectGeometry(obj);
  updateStatsUI();
}

function setObjectSurface(obj, surface) {
  if (!obj || !SURFACE_DEFS.some((s) => s.key === surface)) return;
  obj.hint = null;
  obj.surface = surface;
  applyObjectAppearance(obj);
}

function setObjectColor(obj, hex) {
  const norm = normalizeHex(hex);
  if (!obj || !norm) return;
  obj.hint = null;
  obj.color = norm;
  applyObjectAppearance(obj);
}

/* ---------------------------------------------------------------------
 * Statistics helpers
 * --------------------------------------------------------------------- */
function computeStats(ids) {
  let triangles = 0;
  let objectCount = 0;
  const box = new THREE.Box3();
  let any = false;
  const corner = new THREE.Vector3();
  for (const obj of state.objects) {
    if (!obj.visible || !obj.mesh) continue;
    if (ids && !ids.includes(obj.id)) continue;
    triangles += obj.triangleCount;
    objectCount += 1;
    const geo = obj.mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    obj.mesh.updateMatrixWorld(true);
    const bb = geo.boundingBox;
    const m = obj.mesh.matrixWorld;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m);
      box.expandByPoint(corner);
      any = true;
    }
  }
  if (!any) return { triangles: 0, objects: 0, bbox: null };
  const size = box.getSize(new THREE.Vector3());
  return {
    triangles,
    objects: objectCount,
    bbox: {
      min: { x: box.min.x, y: box.min.y, z: box.min.z },
      max: { x: box.max.x, y: box.max.y, z: box.max.z },
      size: { x: size.x, y: size.y, z: size.z },
      w: size.x,
      d: size.z,
      h: size.y,
    },
  };
}

function computeObjectWorldBox(obj) {
  if (!obj || !obj.mesh) return null;
  const geo = obj.mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  obj.mesh.updateMatrixWorld(true);
  const bb = geo.boundingBox;
  const m = obj.mesh.matrixWorld;
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m);
    box.expandByPoint(corner);
  }
  const size = box.getSize(new THREE.Vector3());
  return {
    min: { x: box.min.x, y: box.min.y, z: box.min.z },
    max: { x: box.max.x, y: box.max.y, z: box.max.z },
    size: { x: size.x, y: size.y, z: size.z },
    w: size.x, d: size.z, h: size.y,
  };
}

function frameSelected() {
  const ids = state.selection.length
    ? state.selection
    : state.objects.filter((o) => o.visible).map((o) => o.id);
  const stats = computeStats(ids);
  if (!stats.bbox) {
    toast('没有可聚焦的可见实体', 'warn', 2000);
    return;
  }
  SCENE._tmpBox.min.set(stats.bbox.min.x, stats.bbox.min.y, stats.bbox.min.z);
  SCENE._tmpBox.max.set(stats.bbox.max.x, stats.bbox.max.y, stats.bbox.max.z);
  frameBox(SCENE._tmpBox);
  updateStatus();
}

/* ---------------------------------------------------------------------
 * CSG boolean operations — hand-written inline BSP engine (src/csg.js)
 *   World transforms are applied before the operation; the result mesh
 *   is baked (welded, T-junction repaired, deduplicated, re-oriented,
 *   crease-smoothed normals) and stored on the A object (A keeps its id).
 * --------------------------------------------------------------------- */
const BOOLEAN_LABELS = { union: '并集', subtract: '差集', intersect: '交集' };
const BOOLEAN_SYMBOLS = { union: '∪', subtract: '−', intersect: '∩' };
const BOOLEAN_EXPRS = { union: 'A ∪ B', subtract: 'A − B', intersect: 'A ∩ B' };

/** World-space triangle soup (non-indexed Float64Array) of an object's mesh.
 *  Negative-determinant world matrices flip the winding back to outward. */
function extractWorldTriangles(obj) {
  const geo = obj.mesh.geometry;
  obj.mesh.updateMatrixWorld(true);
  const m = obj.mesh.matrixWorld;
  const posAttr = geo.attributes.position;
  const idx = geo.index;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(posAttr.count / 3);
  const out = new Float64Array(triCount * 9);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const neg = m.determinant() < 0;
  let o = 0;
  for (let t = 0; t < triCount; t++) {
    const ia = idx ? idx.getX(t * 3) : t * 3;
    const ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(posAttr, ia).applyMatrix4(m);
    b.fromBufferAttribute(posAttr, ib).applyMatrix4(m);
    c.fromBufferAttribute(posAttr, ic).applyMatrix4(m);
    out[o++] = a.x; out[o++] = a.y; out[o++] = a.z;
    if (neg) {
      out[o++] = c.x; out[o++] = c.y; out[o++] = c.z;
      out[o++] = b.x; out[o++] = b.y; out[o++] = b.z;
    } else {
      out[o++] = b.x; out[o++] = b.y; out[o++] = b.z;
      out[o++] = c.x; out[o++] = c.y; out[o++] = c.z;
    }
  }
  return out;
}

function worldBoxOverlap(a, b) {
  return {
    x: Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x),
    y: Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y),
    z: Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z),
  };
}

function uniqueBooleanName(base) {
  const trimmed = base.slice(0, 60);
  let name = trimmed;
  let n = 2;
  while (nameExists(name)) { name = `${trimmed} (${n})`; n += 1; }
  return name;
}

/** Core of every boolean: run the BSP engine on the world meshes of A and B
 *  and finalise a baked mesh (welded / T-junction repaired / oriented / smoothed).
 *  Pure geometry — does not mutate state. Returns
 *    { ok:true, mesh, ms, cx, cy, cz, localPositions, analysis, bounds:{minx..maxz} }
 *  or { ok:false, reason:'empty', mesh, ms } when nothing is left. */
function bakeBooleanGeometry(op, A, B) {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const posA = extractWorldTriangles(A);
  const posB = extractWorldTriangles(B);
  const pa = csgPolygonsFromPositions(posA);
  const pb = csgPolygonsFromPositions(posB);
  const raw = csgBooleanPolygons(op, pa.polygons, pb.polygons);
  const mesh = finalizePolygons(raw);
  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  if (!mesh.triangleCount) return { ok: false, reason: 'empty', mesh, ms };

  // bounding-box centre of the result (world space) becomes A's new pivot
  let minx = Infinity, miny = Infinity, minz = Infinity;
  let maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
  const gp = mesh.positions;
  for (let i = 0; i + 2 < gp.length; i += 3) {
    if (gp[i] < minx) minx = gp[i];
    if (gp[i] > maxx) maxx = gp[i];
    if (gp[i + 1] < miny) miny = gp[i + 1];
    if (gp[i + 1] > maxy) maxy = gp[i + 1];
    if (gp[i + 2] < minz) minz = gp[i + 2];
    if (gp[i + 2] > maxz) maxz = gp[i + 2];
  }
  const cx = (minx + maxx) / 2;
  const cy = (miny + maxy) / 2;
  const cz = (minz + maxz) / 2;
  const localPositions = new Float32Array(gp.length);
  for (let i = 0; i + 2 < gp.length; i += 3) {
    localPositions[i] = gp[i] - cx;
    localPositions[i + 1] = gp[i + 1] - cy;
    localPositions[i + 2] = gp[i + 2] - cz;
  }
  const analysis = analyzeMesh(gp);
  return { ok: true, mesh, ms, cx, cy, cz, localPositions, analysis, bounds: { minx, miny, minz, maxx, maxy, maxz } };
}

/** Rebuild object A in place with the baked result mesh (keeps its id &
 *  position in the outliner). Rotation / scale are normalised away. */
function applyBakedBooleanToObject(A, baked, opts = {}) {
  disposeObject(A);
  A.type = 'csg';
  A.params = null;
  A.baked = { positions: baked.localPositions, normals: baked.mesh.normals };
  A.position = { x: round4(baked.cx), y: round4(baked.cy), z: round4(baked.cz) };
  A.rotation = { x: 0, y: 0, z: 0 };
  A.scale = { x: 1, y: 1, z: 1 };
  A.hint = null;
  A.visible = true;
  A.locked = false;
  A.color = normalizeHex(A.color) || '#7f95ad';
  A.surface = A.surface === 'glass' ? 'metal' : (A.surface || 'metal');
  if (opts.name) A.name = opts.name;
  addObjectToScene(A);
  A.triangleCount = triangleCountOfGeometry(A.mesh.geometry);
  return A;
}

function runBoolean(op, aId, bId) {
  if (!BOOLEAN_LABELS[op]) return { ok: false, reason: 'bad-op' };
  const label = BOOLEAN_LABELS[op];
  const idA = aId || state.selection[0];
  const idB = bId || state.selection[1];
  const A = idA ? getObject(idA) : null;
  const B = idB ? getObject(idB) : null;
  if (!A || !B || A.id === B.id) {
    toast(`请先选择两个不同的实体作为 A 与 B，再执行${label}运算`, 'warn', 2600);
    return { ok: false, reason: 'need-two' };
  }
  if (A.locked || B.locked) {
    const lk = A.locked ? A : B;
    toast(`「${lk.name}」已锁定，解锁后才能执行${label}运算`, 'warn', 2600);
    return { ok: false, reason: 'locked' };
  }
  if (!A.visible || !B.visible || !A.mesh || !B.mesh) {
    toast(`${label}运算需要两个可见实体`, 'warn', 2400);
    return { ok: false, reason: 'hidden' };
  }
  const wbA = computeObjectWorldBox(A);
  const wbB = computeObjectWorldBox(B);
  const ov = worldBoxOverlap(wbA, wbB);
  const overlapMin = Math.min(ov.x, ov.y, ov.z);
  if (op !== 'union' && overlapMin <= 1e-4) {
    toast(`「${A.name}」与「${B.name}」没有重叠体积：${BOOLEAN_EXPRS[op]} 需两实体相交`, 'warn', 3000);
    return { ok: false, reason: 'disjoint' };
  }

  const before = snapshotState();
  const nameA = A.name;
  const nameB = B.name;
  try {
    const baked = bakeBooleanGeometry(op, A, B);
    if (!baked.ok) {
      toast(`${label}结果为空：两实体没有有效重叠实体，场景未修改`, 'warn', 3000);
      return { ok: false, reason: 'empty' };
    }
    const mesh = baked.mesh;
    const ms = baked.ms;
    applyBakedBooleanToObject(A, baked, { name: uniqueBooleanName(`${nameA} ${BOOLEAN_SYMBOLS[op]} ${nameB}`) });
    // remove B (consumed by the boolean)
    removeObjectFromState(B);
    state.selection = [A.id];
    state.activeId = A.id;

    const entry = {
      op,
      label,
      expr: BOOLEAN_EXPRS[op],
      aId: A.id,
      bId: B.id,
      aName: nameA,
      bName: nameB,
      resultName: A.name,
      triangles: mesh.triangleCount,
      volume: mesh.stats.volume,
      bbox: { min: { x: baked.bounds.minx, y: baked.bounds.miny, z: baked.bounds.minz }, max: { x: baked.bounds.maxx, y: baked.bounds.maxy, z: baked.bounds.maxz }, w: baked.bounds.maxx - baked.bounds.minx, h: baked.bounds.maxy - baked.bounds.miny, d: baked.bounds.maxz - baked.bounds.minz },
      ms: Math.round(ms * 10) / 10,
      stats: { ...mesh.stats },
      analysis: {
        watertight: baked.analysis.watertight,
        boundaryEdges: baked.analysis.boundaryEdges,
        nonManifoldEdges: baked.analysis.nonManifoldEdges,
        inconsistentEdges: baked.analysis.inconsistentEdges,
        vertices: baked.analysis.vertices,
        triangles: baked.analysis.triangles,
      },
    };
    state.lastBoolean = entry;
    state.demoHintVisible = false; // the opening hint has served its purpose once a real boolean ran

    historyRecord(before, `布尔${label}（${BOOLEAN_EXPRS[op]}）`);
    refreshAfterMutation();
    toast(`布尔${label}完成：${A.name} · ${mesh.triangleCount} 三角面 · ${ms.toFixed(0)} ms`, 'success', 2600);
    return { ok: true, id: A.id, ...entry };
  } catch (err) {
    console.error('[MiniCAD] boolean failed', err);
    // engine error: make sure the scene still matches the pre-operation state
    try { restoreStateSnapshot(before); } catch (e2) { /* ignore */ }
    toast(`布尔${label}失败：${err && err.message ? err.message : err}`, 'error', 3600);
    return { ok: false, reason: 'error', error: String(err && err.message || err) };
  }
}

function getLastBoolean() {
  return state.lastBoolean ? { ...state.lastBoolean, stats: { ...state.lastBoolean.stats }, analysis: { ...state.lastBoolean.analysis } } : null;
}

/* ---------------------------------------------------------------------
 * STL export — traverses the world-space triangles of the selected or all
 * visible solids, serialises them (binary / ASCII) and triggers a real
 * browser download of the .stl file.
 * --------------------------------------------------------------------- */
function exportSTL() {
  const fmt = state.exportFormat === 'ascii' ? 'ascii' : 'binary';
  const scope = state.exportScope === 'selected' ? 'selected' : 'all';
  let targets;
  if (scope === 'selected') {
    targets = state.selection.map((id) => getObject(id)).filter((o) => o && o.mesh && o.visible && o.triangleCount > 0);
    if (!targets.length) {
      toast('导出失败：请先选中要导出的可见实体（或把顶部范围切到「全部可见」）', 'warn', 3000);
      return { ok: false, reason: 'empty-selection' };
    }
  } else {
    targets = state.objects.filter((o) => o.mesh && o.visible && o.triangleCount > 0);
    if (!targets.length) {
      toast('导出失败：工作台里没有可见实体', 'warn', 2800);
      return { ok: false, reason: 'empty-scene' };
    }
  }

  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const parts = targets.map((o) => extractWorldTriangles(o));
  let total = 0;
  for (const p of parts) total += p.length / 9;
  if (!total) {
    toast('导出失败：所选实体没有可导出的三角面', 'warn', 2600);
    return { ok: false, reason: 'no-triangles' };
  }
  const world = new Float64Array(total * 9);
  let off = 0;
  for (const p of parts) { world.set(p, off); off += p.length; }

  const solidName = STL_SOLID_NAME;
  let payload;
  let text = null;
  if (fmt === 'binary') {
    payload = buildBinarySTL(world, { header: STL_BINARY_HEADER });
  } else {
    text = buildAsciiSTL(world, { solidName });
    payload = text;
  }
  const bytes = fmt === 'binary' ? payload.byteLength : new TextEncoder().encode(text).length;
  const stats = measureTriangleSoup(world);

  const d = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
  const filename = `MiniCAD3D_${scope === 'selected' ? 'selection' : 'scene'}_${fmt}_${total}tris_${stamp}.stl`;
  const blob = new Blob([payload], { type: 'model/stl' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 15000);

  const ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;
  const entry = {
    ok: true,
    format: fmt,
    scope,
    filename,
    mime: 'model/stl',
    bytes,
    triangles: total,
    objects: targets.map((o) => o.id),
    names: targets.map((o) => o.name),
    surfaceArea: Math.round(stats.surfaceArea * 100) / 100,
    volume: Math.round(stats.volume * 100) / 100,
    bbox: {
      min: { x: stats.bbox.min.x, y: stats.bbox.min.y, z: stats.bbox.min.z },
      max: { x: stats.bbox.max.x, y: stats.bbox.max.y, z: stats.bbox.max.z },
      w: stats.bbox.w, h: stats.bbox.h, d: stats.bbox.d,
    },
    solidName,
    header: fmt === 'binary' ? STL_BINARY_HEADER : null,
    time: d.toISOString(),
    ms,
  };
  state.lastExport = entry;
  if (typeof window !== 'undefined') window.__lastSTLExport = { ...entry };

  const fmtName = fmt === 'binary' ? '二进制' : 'ASCII';
  const scopeName = scope === 'selected' ? `仅选中 ${targets.length} 个实体` : `全部可见 ${targets.length} 个实体`;
  toast(`STL 导出完成（${fmtName} · ${scopeName}）：${filename} · ${formatInt(total)} 三角面 · ${formatBytes(bytes)} · W×D×H ${stats.bbox.w.toFixed(1)}×${stats.bbox.d.toFixed(1)}×${stats.bbox.h.toFixed(1)} mm · ${ms} ms`, 'success', 3800);
  return entry;
}

/* ---------------------------------------------------------------------
 * Workbench reset & the opening demo part
 * --------------------------------------------------------------------- */

/** Empty the workbench (undoable). */
function clearWorkbench() {
  if (!state.objects.length) {
    toast('工作台已经是空的', 'info', 1800);
    return false;
  }
  const before = snapshotState();
  if (SCENE.gizmo && SCENE.gizmo.object) SCENE.gizmo.detach();
  for (const o of state.objects) disposeObject(o);
  state.objects = [];
  state.selection = [];
  state.activeId = null;
  state.lastBoolean = null;
  state.demoHintVisible = false;
  historyRecord(before, '清空工作台');
  refreshAfterMutation();
  if (typeof syncDemoHint === 'function') syncDemoHint();
  toast('已清空工作台（Ctrl+Z 可撤销，或点「示范零件」重新载入）', 'info', 2600);
  return true;
}

/** “带沉孔螺栓座”示范零件：先由 box 毛坯开始，用真实 BSP 布尔逐刀挖出
 *  ① 中心沉孔 Ø30 × 深 7、② 中心贯穿孔 Ø17、③④ 两端安装孔 Ø8.4。
 *  切割顺序（先沉孔后贯穿孔）保证每一步结果都是封闭水密网格。 */
function buildDemoFlange() {
  const flange = makeObject('box', { name: '沉孔螺栓座', params: { w: 130, d: 72, h: 18 }, position: { x: -72, y: 9, z: 0 }, color: '#7f95ad', surface: 'metal' });
  addObjectToScene(flange);
  const cuts = [
    { label: '沉孔 Ø30×7', params: { radius: 15, height: 20, seg: 32 }, position: { x: -72, y: 21, z: 0 } },
    { label: '中心贯穿孔 Ø17', params: { radius: 8.5, height: 60, seg: 32 }, position: { x: -72, y: 9, z: 0 } },
    { label: '左安装孔 Ø8.4', params: { radius: 4.2, height: 60, seg: 24 }, position: { x: -118, y: 9, z: 0 } },
    { label: '右安装孔 Ø8.4', params: { radius: 4.2, height: 60, seg: 24 }, position: { x: -26, y: 9, z: 0 } },
  ];
  for (const c of cuts) {
    const tool = makeObject('cylinder', { id: 'tmp_demo_tool', name: 'demo_tool', params: c.params, position: c.position, color: '#ff465c', surface: 'matte' });
    createMeshForObject(tool);
    try {
      const baked = bakeBooleanGeometry('subtract', flange, tool);
      if (baked.ok) {
        applyBakedBooleanToObject(flange, baked, {});
      } else {
        console.warn('[MiniCAD] demo flange cut left an empty mesh:', c.label);
      }
    } finally {
      disposeObject(tool);
    }
  }
  if (flange.mesh) flange.triangleCount = triangleCountOfGeometry(flange.mesh.geometry);
  return flange;
}

/** Rebuild the whole opening scene: BSP-cut counterbore flange + ready-to-cut demo pair. */
function buildDemoScene() {
  if (SCENE.gizmo && SCENE.gizmo.object) SCENE.gizmo.detach();
  for (const o of state.objects) disposeObject(o);
  state.objects = [];
  state.selection = [];
  state.activeId = null;
  state.lastBoolean = null;
  state.idSeq = 1;
  state.nameSeq = {};

  const flange = buildDemoFlange();
  state.objects.push(flange);

  const demoBox = makeObject('box', { name: '演示方块', params: { w: 62, d: 62, h: 56 }, position: { x: 78, y: 28, z: 0 }, color: '#e8963e', surface: 'matte' });
  addObjectToScene(demoBox);
  state.objects.push(demoBox);

  const cutter = makeObject('cylinder', { name: '待切除圆柱', params: { radius: 17, height: 92, seg: 40 }, position: { x: 78, y: 43, z: 0 }, color: '#ff465c', surface: 'glass', hint: 'cutter' });
  addObjectToScene(cutter);
  state.objects.push(cutter);

  state.selection = [demoBox.id, cutter.id];
  state.activeId = demoBox.id;
  state.demoHintVisible = true;
  state.demoHintDismissed = false;

  attachGizmo();
  applyAllAppearance();
  if (typeof renderOutliner === 'function') renderOutliner();
  if (typeof renderInspector === 'function') renderInspector();
  if (typeof renderCSGPanel === 'function') renderCSGPanel();
  if (typeof updateStatsUI === 'function') updateStatsUI();
  if (typeof updateStatus === 'function') updateStatus();
  if (typeof syncDemoHint === 'function') syncDemoHint();
  return { flange, demoBox, cutter };
}

/** Load the opening demo. `initial === true` is the cold boot (history cleared);
 *  otherwise the reload is recorded on the undo stack and toasted. */
function loadDemoScene(initial) {
  if (initial) {
    state.undoStack.length = 0;
    state.redoStack.length = 0;
    buildDemoScene();
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
    return true;
  }
  const before = snapshotState();
  buildDemoScene();
  historyRecord(before, '重载开屏示范零件');
  if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
  toast('已重新载入开屏示范零件：沉孔螺栓座（BSP 实切）+ 演示方块 / 待切除圆柱', 'info', 3000);
  return true;
}