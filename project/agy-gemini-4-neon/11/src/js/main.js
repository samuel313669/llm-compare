(function () {
  document.addEventListener('DOMContentLoaded', () => {
    if (window.Win95.wm && typeof window.Win95.wm.init === 'function') {
      window.Win95.wm.init();
    }
    if (window.Win95.taskbar && typeof window.Win95.taskbar.init === 'function') {
      window.Win95.taskbar.init();
    }
    if (window.Win95.desktop && typeof window.Win95.desktop.init === 'function') {
      window.Win95.desktop.init();
    }
  });
})();
