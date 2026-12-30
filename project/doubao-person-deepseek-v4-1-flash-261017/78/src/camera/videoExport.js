// Deterministic frame-by-frame video export API:
//   window.videoExport.runs                          // ['tour']
//   await window.videoExport.begin('tour', { fps })  // returns { frames }
//   await window.videoExport.frame(i)                // shows frame i, resolves once rendered & presented
//   window.videoExport.end()
export function createVideoExport({ renderer, composer, camera, rig, world, tour, syncSize, scene }) {
  const runs = ['tour'];
  let state = null; // { name, fps, frames }
  let savedIndex = 0;
  let rafHandle = 0;

  function waitPresented() {
    return new Promise((resolve) => {
      // two frames: the first lets the browser commit & present the drawn frame, the second confirms the composite
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });
  }

  async function begin(name = 'tour', opts = {}) {
    if (!runs.includes(name)) throw new Error(`videoExport: unknown run "${name}"`);
    if (state) {
      // re-begin cleanly
      state = null;
    }
    const fps = Number(opts.fps) > 0 ? Number(opts.fps) : 60;
    const frames = Math.max(1, Math.round(tour.duration * fps));
    savedIndex = rig.currentIndex;
    state = { name, fps, frames };
    document.body.classList.add('export-mode');
    if (typeof world.setExportMode === 'function') world.setExportMode(true);
    rig.setExporting(true);
    // make sure buffers match the current window size (adapts up to 3840x2160)
    syncSize();
    // precompile shaders so the first frame is not delayed by compilation
    try {
      if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
      else renderer.compile(scene, camera);
    } catch (e) {
      // ignore compile errors; first frame will still compile what it needs
    }
    // reset to the beginning of the run
    tour.apply(camera, 0);
    world.setTime(0);
    syncSize();
    return { frames };
  }

  async function frame(i) {
    if (!state) throw new Error('videoExport: call begin() before frame()');
    const idx = Math.max(0, Math.min(state.frames - 1, Number(i) || 0));
    const t = idx / state.fps;
    // the caller may have resized the window between frames
    syncSize();
    if (state.name === 'tour') {
      tour.apply(camera, t);
      world.setTime(t);
    }
    renderer.info.reset();
    composer.render();
    await waitPresented();
    return true;
  }

  function end() {
    if (!state) return;
    state = null;
    if (rafHandle) {
      cancelAnimationFrame(rafHandle);
      rafHandle = 0;
    }
    document.body.classList.remove('export-mode');
    if (typeof world.setExportMode === 'function') world.setExportMode(false);
    rig.setExporting(false);
    rig.applyInstant(savedIndex);
  }

  return {
    runs,
    begin,
    frame,
    end,
    get active() {
      return !!state;
    },
    get fps() {
      return state ? state.fps : 0;
    },
    get frames() {
      return state ? state.frames : 0;
    },
  };
}