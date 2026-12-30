/**
 * Connects the top-right translucent glassmorphic HUD controls and keyboard shortcuts
 * to the lighting controller, traffic density system, and Cinematic Flyover camera.
 */
export function createHudController({ state, lighting, cameraController, traffic }) {
  const panel = document.getElementById('hud-panel');
  const collapseBtn = document.getElementById('btn-hud-collapse');
  const resetViewBtn = document.getElementById('btn-reset-view');
  const moodButtons = Array.from(document.querySelectorAll('.mood-btn'));
  const flyoverBtn = document.getElementById('btn-flyover');
  const flyoverLabel = document.getElementById('flyover-label');
  const modeTag = document.getElementById('hud-mode-tag');
  const fogSlider = document.getElementById('slider-fog');
  const fogValue = document.getElementById('val-fog');
  const trafficSlider = document.getElementById('slider-traffic');
  const trafficValue = document.getElementById('val-traffic');

  function _updateSliderTrack(input) {
    if (!input) return;
    const pct = ((Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100;
    input.style.background = `linear-gradient(90deg, rgba(226, 98, 64, 0.92) ${pct}%, rgba(255, 255, 255, 0.16) ${pct}%)`;
  }

  function syncMoodUI(moodId) {
    for (const btn of moodButtons) {
      const isActive = btn.dataset.mood === moodId;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    }
  }

  function syncFlyoverUI(active) {
    if (flyoverBtn) {
      flyoverBtn.classList.toggle('active', active);
      flyoverBtn.setAttribute('aria-pressed', String(active));
    }
    if (flyoverLabel) {
      flyoverLabel.textContent = active ? '巡游中 · 退出航拍' : '电影航拍巡游';
    }
    if (modeTag) {
      modeTag.textContent = active ? '电影巡游' : '自由视角';
      modeTag.classList.toggle('flyover-on', active);
    }
  }

  function syncFogUI(val01) {
    const pct = Math.round(val01 * 100);
    if (fogSlider && Number(fogSlider.value) !== pct) {
      fogSlider.value = String(pct);
    }
    if (fogValue) {
      fogValue.textContent = `${pct}%`;
    }
    _updateSliderTrack(fogSlider);
  }

  function syncTrafficUI(val01) {
    const pct = Math.round(val01 * 100);
    if (trafficSlider && Number(trafficSlider.value) !== pct) {
      trafficSlider.value = String(pct);
    }
    if (trafficValue) {
      trafficValue.textContent = `${pct}%`;
    }
    _updateSliderTrack(trafficSlider);
  }

  // Bind Mood Buttons
  for (const btn of moodButtons) {
    btn.addEventListener('click', () => {
      const mood = btn.dataset.mood;
      if (lighting.setMood(mood)) {
        syncMoodUI(mood);
      }
    });
  }

  // Bind Cinematic Flyover Button
  if (flyoverBtn) {
    flyoverBtn.addEventListener('click', () => {
      const active = cameraController.toggleFlyover();
      syncFlyoverUI(active);
    });
  }

  cameraController.onChange((active) => {
    syncFlyoverUI(active);
  });

  // Bind Reset View Button
  if (resetViewBtn) {
    resetViewBtn.addEventListener('click', () => {
      cameraController.resetView();
      syncFlyoverUI(false);
    });
  }

  // Bind Collapse Button
  if (collapseBtn && panel) {
    collapseBtn.addEventListener('click', () => {
      const collapsed = panel.classList.toggle('collapsed');
      collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    });
  }

  // Bind Fog Density Slider
  if (fogSlider) {
    fogSlider.addEventListener('input', () => {
      const v = Number(fogSlider.value) / 100;
      lighting.setFogMultiplier(v);
      syncFogUI(v);
    });
  }

  // Bind Traffic Density Slider
  if (trafficSlider) {
    trafficSlider.addEventListener('input', () => {
      const v = Number(trafficSlider.value) / 100;
      state.trafficDensity = v;
      traffic.setDensity(v);
      syncTrafficUI(v);
    });
  }

  // Keyboard shortcuts (Space = Flyover, 1/2/3 = Mood, H = Collapse HUD)
  window.addEventListener('keydown', (ev) => {
    const tag = ev.target && ev.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (ev.code === 'Space') {
      ev.preventDefault();
      const active = cameraController.toggleFlyover();
      syncFlyoverUI(active);
    } else if (ev.key === '1') {
      if (lighting.setMood('sunset')) syncMoodUI('sunset');
    } else if (ev.key === '2') {
      if (lighting.setMood('morning')) syncMoodUI('morning');
    } else if (ev.key === '3') {
      if (lighting.setMood('night')) syncMoodUI('night');
    } else if (ev.key === 'h' || ev.key === 'H') {
      if (panel && collapseBtn) {
        const collapsed = panel.classList.toggle('collapsed');
        collapseBtn.setAttribute('aria-expanded', String(!collapsed));
      }
    }
  });

  // Initialize HUD state
  syncMoodUI(state.mood);
  syncFlyoverUI(state.flyoverActive);
  syncFogUI(state.fogMultiplier);
  syncTrafficUI(state.trafficDensity);

  return {
    syncMoodUI,
    syncFlyoverUI,
    syncFogUI,
    syncTrafficUI,
  };
}
