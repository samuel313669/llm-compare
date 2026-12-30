/* ============================================================
   50-main.js · UI 绑定 / 键盘快捷键 / Toast / 调试接口 / 启动
   ============================================================ */

let toastTimer = null;
function showToast(msg, type = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast show ${type || ''}`.trim();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
}

/* ---------------------------- 顶栏与工具栏绑定 ---------------------------- */
function bindUI() {
  // 2D 工具按钮
  document.querySelectorAll('#toolButtons .tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTool(btn.dataset.tool);
      btn.blur();
    });
  });

  // 预设切换
  const presetSelect = document.getElementById('presetSelect');
  if (presetSelect) {
    presetSelect.addEventListener('change', () => {
      const id = presetSelect.value;
      if (id && PRESETS[id]) loadPreset(id);
      presetSelect.value = '';
      presetSelect.blur();
    });
  }

  // 清空
  const btnClear = document.getElementById('btnClear');
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      clearAllBlueprint();
      btnClear.blur();
    });
  }

  // 缩放 HUD
  const zoomInBtn = document.getElementById('zoomIn');
  const zoomOutBtn = document.getElementById('zoomOut');
  const fitBtn = document.getElementById('fitViewBtn');
  if (zoomInBtn) zoomInBtn.addEventListener('click', () => { zoomAt(cssW / 2, cssH / 2, 1.2); zoomInBtn.blur(); });
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => { zoomAt(cssW / 2, cssH / 2, 1 / 1.2); zoomOutBtn.blur(); });
  if (fitBtn) fitBtn.addEventListener('click', () => { fitView2D(); fitBtn.blur(); });

  // 视图模式
  document.querySelectorAll('#viewSeg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.view;
      ui.viewMode = mode;
      const wb = document.getElementById('workbench');
      if (wb) wb.dataset.view = mode;
      document.querySelectorAll('#viewSeg button').forEach((b) => b.classList.toggle('active', b === btn));
      requestAnimationFrame(() => {
        resizeCanvas2D();
        onViewModeChange(mode);
      });
      btn.blur();
    });
  });

  // 昼夜采光
  document.querySelectorAll('#lightSeg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.light;
      settings.lighting = mode;
      document.body.dataset.light = mode;
      document.querySelectorAll('#lightSeg button').forEach((b) => b.classList.toggle('active', b === btn));
      onLightingChange(mode);
      btn.blur();
    });
  });

  // 3D 视角
  document.querySelectorAll('#cameraSeg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.camera;
      ui.cameraMode = mode;
      document.querySelectorAll('#cameraSeg button').forEach((b) => b.classList.toggle('active', b === btn));
      onCameraModeChange(mode);
      btn.blur();
    });
  });

  // 硬装材质切换
  document.querySelectorAll('.mat-chip[data-floor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.floorMat = btn.dataset.floor;
      document.querySelectorAll('.mat-chip[data-floor]').forEach((b) => b.classList.toggle('active', b === btn));
      onFloorMatChange(btn.dataset.floor);
      btn.blur();
    });
  });
  document.querySelectorAll('.mat-chip[data-wall]').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.wallMat = btn.dataset.wall;
      document.querySelectorAll('.mat-chip[data-wall]').forEach((b) => b.classList.toggle('active', b === btn));
      onWallMatChange(btn.dataset.wall);
      btn.blur();
    });
  });

  // 重置 3D 视角
  const resetBtn = document.getElementById('resetOrbitBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      reset3DView();
      resetBtn.blur();
    });
  }
}

/* ---------------------------- 键盘快捷键 ---------------------------- */
function onKeyDown(e) {
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  pressedKeys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  const fpsMode = ui.cameraMode === 'fps';
  const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
  if (fpsMode && moveKeys.includes(e.code)) return;

  if (e.code === 'KeyV') setTool('select');
  else if (e.code === 'KeyW') setTool('wall');
  else if (e.code === 'KeyD') setTool('door');
  else if (e.code === 'KeyN') setTool('window');
  else if (e.code === 'KeyE') setTool('eraser');
  else if (e.code === 'KeyR') {
    rotateSelected();
    e.preventDefault();
  } else if (e.code === 'Delete' || e.code === 'Backspace') {
    deleteSelected();
    e.preventDefault();
  } else if (e.code === 'Escape') {
    if (drag) drag = null;
    hoverPlacement = null;
    hoverSnap = null;
    if (ui.selected) {
      ui.selected = null;
      invalidate();
    } else {
      requestDraw2D();
    }
  }
}

function onKeyUp(e) {
  pressedKeys.delete(e.code);
}

function bindKeyboard() {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => pressedKeys.clear());
}

/* ---------------------------- 调试 / 测试接口 ---------------------------- */
function installDebugAPI() {
  window.__studio = {
    getSnapshot() {
      const snap = snapshotState();
      const rect = canvas2d.getBoundingClientRect();
      snap.view = { ox: view.ox, oy: view.oy, scale: view.scale };
      snap.canvas2d = {
        cssW,
        cssH,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      };
      snap.diagnostics = typeof get3DDiagnostics === 'function' ? get3DDiagnostics() : null;
      return snap;
    },
    getState() {
      return snapshotState();
    },
    getRooms() {
      return JSON.parse(JSON.stringify(rooms));
    },
    worldToClient(x, y) {
      return worldToClient(x, y);
    },
    clientToWorld(clientX, clientY) {
      const r = canvas2d.getBoundingClientRect();
      return screenToWorld(clientX - r.left, clientY - r.top);
    },
    detectRooms(walls, hints = []) {
      return detectRooms(walls, hints);
    },
    loadPreset(id) {
      return loadPreset(id, { silent: true });
    },
    clearAll() {
      clearAllBlueprint({ silent: true });
    },
    fitView() {
      fitView2D();
    },
    getDiagnostics() {
      return typeof get3DDiagnostics === 'function' ? get3DDiagnostics() : null;
    },
    projectPoint(x, y, z) {
      return typeof projectWorldToClient === 'function' ? projectWorldToClient(x, y, z) : null;
    },
    getDoorScreenPos(id) {
      return typeof getDoorScreenPos3D === 'function' ? getDoorScreenPos3D(id) : null;
    },
    setFpsPose(x, z, yaw, pitch = 0) {
      if (typeof setFpsPoseDebug === 'function') return setFpsPoseDebug(x, z, yaw, pitch);
      return false;
    },
    toggleDoor(id) {
      if (typeof toggleDoorById === 'function') return toggleDoorById(id);
      return false;
    },
  };
}

/* ---------------------------- 启动 ---------------------------- */
function bootstrap() {
  installDebugAPI();
  bindUI();
  bindKeyboard();
  initEditor2D();
  initThree3D();
  loadPreset('nordic', { silent: true });
  document.body.dataset.light = settings.lighting;
  // 首帧布局稳定后再适配一次视图，确保蓝图完整居中
  requestAnimationFrame(() => {
    resizeCanvas2D();
    fitView2D();
  });
}

bootstrap();