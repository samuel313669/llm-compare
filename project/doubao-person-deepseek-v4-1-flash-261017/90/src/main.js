import * as THREE from 'three';

/* =====================================================================
 * Main entry: bootstrap, render loop & public MiniCAD API
 * ===================================================================== */

function loadInitialScene() {
  // Opening demo: a real BSP-cut counterbore flange ("带沉孔螺栓座机械零件示范体")
  // on the left + a ready-to-cut warm-orange demo block & red glass cutter on the right.
  loadDemoScene(true);
}

let _lastFrame = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const t = (now || 0) * 0.001;
  _lastFrame = t;
  if (SCENE.controls) SCENE.controls.update();

  // pulsing highlight on the red "cutter" hint cylinder
  for (const obj of state.objects) {
    if (obj.hint === 'cutter' && obj.edges && obj.edges.visible && objectRole(obj.id) === null) {
      obj.edges.material.opacity = 0.62 + 0.3 * (0.5 + 0.5 * Math.sin(t * 4.2));
    }
  }
  updateSelectionFrames();
  SCENE.renderer.render(SCENE.scene, SCENE.camera);
  renderAxisGizmo();
}

/* ---------------------------------------------------------------------
 * Public API (also used by automated tests & power users)
 * --------------------------------------------------------------------- */
function buildPublicAPI() {
  const viewInfo = () => {
    const g = SCENE.gizmo;
    const cam = SCENE.camera;
    return {
      view: state.view,
      cameraType: cam === SCENE.perspCam ? 'perspective' : 'orthographic',
      cameraPos: cam.position.toArray(),
      target: SCENE.controls.target.toArray(),
      up: cam.up.toArray(),
      screenUp: new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).toArray(),
      screenRight: new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).toArray(),
      zoom: cam === SCENE.orthoCam ? SCENE.orthoCam.zoom : null,
      gizmoAttached: !!(g && g.object),
      gizmoObjectId: g && g.object ? g.object.userData.id : null,
      gizmoMode: g ? g.mode : null,
      gizmoSpace: g ? g.space : null,
      gizmoVisible: !!(g && g.visible),
      translationSnap: g ? g.translationSnap : null,
      rotationSnapDeg: g && g.rotationSnap != null ? THREE.MathUtils.radToDeg(g.rotationSnap) : null,
      scaleSnap: g ? g.scaleSnap : null,
    };
  };

  const appearance = () => state.objects.map((o) => {
    const m = o.mesh;
    const e = o.edges;
    return {
      id: o.id,
      visible: !!(m && m.visible),
      edgeVisible: !!(e && e.visible),
      edgeColor: e ? '#' + e.material.color.getHexString() : null,
      edgeOpacity: e ? Math.round(e.material.opacity * 100) / 100 : null,
      wireframe: m && m.material ? !!m.material.wireframe : false,
      transparent: m && m.material ? !!m.material.transparent : false,
      opacity: m && m.material ? m.material.opacity : 1,
      castShadow: m ? !!m.castShadow : false,
      materialType: m && m.material ? m.material.type : null,
      colorHex: m && m.material && m.material.color ? '#' + m.material.color.getHexString() : null,
      metalness: m && m.material ? m.material.metalness : null,
      roughness: m && m.material ? m.material.roughness : null,
    };
  });

  const objectInfo = (o) => ({
    id: o.id, name: o.name, type: o.type,
    params: o.params ? { ...o.params } : null,
    position: { ...o.position }, rotation: { ...o.rotation }, scale: { ...o.scale },
    color: o.color, surface: o.surface, visible: o.visible, locked: o.locked, hint: o.hint,
    baked: !!o.baked,
    bakedTriangles: o.baked ? o.baked.positions.length / 9 : 0,
    triangleCount: o.triangleCount,
    worldBox: computeObjectWorldBox(o),
    screenPos: projectObjectCenter(o),
  });

  const projectObjectCenter = (o) => {
    if (!o || !o.mesh || !SCENE.camera) return null;
    o.mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o.mesh);
    if (box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3()).project(SCENE.camera);
    const rect = SCENE.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (c.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-c.y * 0.5 + 0.5) * rect.height,
      ndc: [c.x, c.y, c.z],
    };
  };

  return {
    version: '1.0.0',
    ready: true,
    /* -------- queries -------- */
    getState: () => ({
      view: state.view, viewMode: state.viewMode, gizmoMode: state.gizmoMode,
      snap: { ...state.snap }, selection: [...state.selection], activeId: state.activeId,
      exportFormat: state.exportFormat, exportScope: state.exportScope,
      objectCount: state.objects.length, undoCount: state.undoStack.length, redoCount: state.redoStack.length,
      lastExport: state.lastExport ? { ...state.lastExport } : null,
    }),
    getObjects: () => state.objects.map(objectInfo),
    getObject: (id) => { const o = getObject(id); return o ? objectInfo(o) : null; },
    getSelection: () => [...state.selection],
    getActiveId: () => state.activeId,
    getStats: () => computeStats(),
    getSelectionStats: () => computeStats(state.selection),
    getViewInfo: viewInfo,
    getHistory: () => ({ undo: state.undoStack.map((e) => e.label), redo: state.redoStack.map((e) => e.label) }),
    getAppearance: appearance,
    getLastExport: () => (state.lastExport ? { ...state.lastExport } : null),
    getLastBoolean: () => getLastBoolean(),
    getScreenPos: (id) => { const o = getObject(id); return o ? projectObjectCenter(o) : null; },
    /* -------- actions -------- */
    addPrimitive: (type) => { const o = addPrimitive(type); return o ? o.id : null; },
    runBoolean: (op, aId, bId) => runBoolean(op, aId, bId),
    exportSTL: () => exportSTL(),
    clearWorkbench: () => clearWorkbench(),
    loadDemoScene: (initial) => loadDemoScene(!!initial),
    select: (ids) => {
      const arr = (Array.isArray(ids) ? ids : [ids]).filter((id) => !!getObject(id)).slice(0, 2);
      state.selection = arr;
      state.activeId = arr[0] || null;
      onSelectionChanged();
    },
    toggleSelect: (id) => toggleSelect(id),
    clearSelection: () => clearSelection(),
    setActive: (id) => setActive(id),
    setView: (name) => setView(name),
    setViewMode: (mode) => setViewMode(mode),
    setGizmoMode: (mode) => setGizmoMode(mode),
    setSnap: (enabled, step) => setSnap(enabled, step),
    undo: () => undo(),
    redo: () => redo(),
    deleteSelected: () => deleteSelected(),
    deleteObject: (id) => deleteObject(id),
    duplicateObject: (id) => { const o = duplicateObject(id); return o ? o.id : null; },
    renameObject: (id, name) => renameObject(id, name),
    toggleVisible: (id) => toggleVisible(id),
    toggleLock: (id) => toggleLock(id),
    addPrimitive: (type) => { const o = addPrimitive(type); return o ? o.id : null; },
    frameSelected: () => frameSelected(),
    /* -------- internals for automated tests -------- */
    _debug: {
      SCENE, state, THREE,
      getObject,
      onGizmoDragStart, onGizmoObjectChange, onGizmoDragEnd,
      snapshotState, historyRecord, restoreStateSnapshot,
      renderOutliner, renderInspector, renderCSGPanel, updateStatsUI, updateStatus,
    },
  };
}

function initApp() {
  initScene($('canvas-host'));
  initUI();
  loadInitialScene();
  window.MiniCAD = buildPublicAPI();
  requestAnimationFrame(animate);
}

try {
  initApp();
} catch (err) {
  console.error('[MiniCAD] 初始化失败', err);
  window.MiniCAD = { ready: false, error: String(err && err.stack || err) };
  const host = document.getElementById('viewport');
  if (host) {
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:50;color:#ffb4b4;font:14px/1.7 monospace;background:rgba(5,8,14,.92);padding:30px;text-align:center;white-space:pre-wrap;';
    box.textContent = 'MiniCAD 3D 初始化失败（可能缺少 WebGL 支持）：\n' + String(err && err.message || err);
    host.appendChild(box);
  }
}