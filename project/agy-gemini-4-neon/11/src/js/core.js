(function () {
  window.Win95 = window.Win95 || {};
  window.Win95.apps = window.Win95.apps || {};

  window.Win95.registerApp = function (appDef) {
    if (!appDef || !appDef.id) return;
    window.Win95.apps[appDef.id] = appDef;
  };

  window.Win95.launchApp = function (appId, params) {
    const app = window.Win95.apps[appId];
    if (app && typeof app.launch === 'function') {
      return app.launch(params || {});
    }
    if (window.Win95.dialog) {
      window.Win95.dialog.alert({
        title: 'Windows 95',
        message: `应用程序 "${appId}" 尚未注册或正在加载中。`,
        icon: 'info'
      });
    }
    return null;
  };

  window.Win95.openFile = function (filePath) {
    const st = window.Win95.vfs.stat(filePath);
    if (!st) {
      window.Win95.dialog.alert({
        title: '打开失败',
        message: `找不到文件：${filePath}`,
        icon: 'warning'
      });
      return null;
    }
    if (st.type === 'dir') {
      return window.Win95.launchApp('explorer', { path: st.path });
    }
    if (/\.(png|bmp)$/i.test(st.name)) {
      return window.Win95.launchApp('paint', { filePath: st.path });
    }
    return window.Win95.launchApp('notepad', { filePath: st.path });
  };
})();
