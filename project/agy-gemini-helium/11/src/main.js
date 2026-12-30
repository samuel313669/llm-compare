(function (W) {
  "use strict";

  function boot() {
    W.vfs.init();
    var startIcon = document.getElementById("win95-start-icon");
    if (startIcon) startIcon.innerHTML = W.icons.get("winflag");
    var speaker = document.getElementById("win95-tray-speaker");
    if (speaker) speaker.innerHTML = W.icons.get("speaker");

    var rebootBtn = document.getElementById("win95-reboot-btn");
    if (rebootBtn) {
      rebootBtn.addEventListener("click", function () {
        var overlay = document.getElementById("win95-shutdown-overlay");
        if (overlay) overlay.classList.add("hidden");
      });
    }

    W.wm.init();
    W.desktop.init();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window.Win95 = window.Win95 || {});
