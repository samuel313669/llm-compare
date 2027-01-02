/* =========================================================================
 * MiniFigma · main — boot
 * ========================================================================= */
document.addEventListener('DOMContentLoaded', () => {
  try {
    initApp();
  } catch (err) {
    console.error('[MiniFigma] init failed', err);
    const el = document.getElementById('hintbar');
    if (el) el.textContent = '初始化失败：' + err.message;
  }
});