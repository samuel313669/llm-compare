// 整个编辑器的逐帧导出接口（plan 4.2）
//   window.videoExport.runs                         // ['demo']
//   await window.videoExport.begin(runId, { fps })  // 回到这一段起始状态，返回 { frames }
//   await window.videoExport.frame(i)               // 编辑器整体落在第 i/fps 秒并完成呈现
//   window.videoExport.end()                        // 回到正常可操作状态
//
// 导出模式下：不进入播放循环、不建立/推进音频时钟；每帧只是对工程做一次按时间的确定性取样，
// 重复调用同一帧得到相同结果（不会重复触发粒子爆发等模拟事件）。

function waitForReady() {
  if (typeof window !== 'undefined' && window.app && window.__ready) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = () => {
      if (window.__ready && window.app) return resolve();
      if (window.__error) return reject(new Error(String(window.__error)));
      if (Date.now() - t0 > 90000) return reject(new Error('等待编辑器启动超时'));
      setTimeout(tick, 25);
    };
    tick();
  });
}

function nextPaint() {
  return new Promise((resolve) => {
    let done = false;
    const fin = () => { if (!done) { done = true; resolve(); } };
    try {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(fin));
    } catch (e) { /* 忽略 */ }
    setTimeout(fin, 140);
  });
}

function installVideoExport() {
  const api = {
    runs: ['demo'],
    async begin(runId, opts = {}) {
      if (runId !== 'demo') throw new Error('不支持的导出来源：' + runId + '（仅支持 demo）');
      await waitForReady();
      const app = window.app;
      const fps = Number(opts && opts.fps != null ? opts.fps : 30);
      if (!(Number.isFinite(fps) && fps > 0 && fps <= 240)) throw new Error('无效的 fps：' + opts.fps);
      app.pause();
      try { app.audio && app.audio.stop && app.audio.stop(); } catch (e) { /* 忽略音频停止失败 */ }
      // 回到示例的起始状态：用与默认示例完全相同的构造器重新生成工程并载入
      let proj = null;
      if (typeof app.demoBuilder === 'function') proj = app.demoBuilder();
      if (proj) app.loadProject(proj);
      else if (typeof app.loadDemo === 'function') await app.loadDemo(false);
      const comp = app.comp;
      if (!comp) throw new Error('合成尚未就绪');
      const duration = Number(comp.duration) || 15;
      const frames = Math.max(1, Math.round(duration * fps));
      app.exportMode = { runId, fps, frames };
      app.setTime(0, { force: true });
      if (app.ui && app.ui.props) app.ui.props.refresh();
      await nextPaint();
      return { frames };
    },
    async frame(i) {
      const app = window.app;
      const mode = app && app.exportMode;
      if (!mode) throw new Error('请先调用 videoExport.begin()');
      const idx = Math.max(0, Math.min(mode.frames - 1, Math.round(Number(i) || 0)));
      const comp = app.comp;
      const t = Math.max(0, Math.min(comp.duration, idx / mode.fps));
      app.setTime(t, { force: true });
      // 时间轴播放头 / 曲线播放头 / 走带读数已由 setTime 同步；这里再把属性面板的求值显示刷新到当前时刻
      if (app.ui && app.ui.props) app.ui.props.refresh();
      if (app.ui && app.ui.timeline && app.ui.timeline.updatePlayhead) app.ui.timeline.updatePlayhead();
      await nextPaint();
    },
    end() {
      const app = window.app;
      if (!app) return;
      app.exportMode = null;
      try {
        if (app.ui && app.ui.props) app.ui.props.refresh();
        if (app.refreshAll) app.refreshAll();
        if (app.setTime) app.setTime(app.time, { force: true });
        if (app.updateTransport) app.updateTransport();
      } catch (e) { /* 恢复交互状态时忽略非致命刷新错误 */ }
    },
  };
  window.videoExport = api;
  return api;
}

installVideoExport();
export { installVideoExport };