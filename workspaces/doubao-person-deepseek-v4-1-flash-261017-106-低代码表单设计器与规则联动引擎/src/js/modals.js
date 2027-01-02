/* ============================================================
   通用弹窗：确认对话框 / 提交成功 JSON 凭证弹窗 / 规则弹窗容器
   ============================================================ */
function renderConfirmModalHtml(modal) {
  const danger = modal.tone === 'danger';
  return `<div class="modal-backdrop" data-action="modal-backdrop">
    <div class="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirmTitle">
      <div class="confirm-body">
        <span class="confirm-ico${danger ? ' is-danger' : ''}">${icon(danger ? 'alert' : 'info', 24)}</span>
        <div class="confirm-text">
          <h3 id="confirmTitle">${esc(modal.title || '请确认')}</h3>
          <p>${esc(modal.message || '')}</p>
        </div>
      </div>
      <div class="confirm-foot">
        <button type="button" class="btn btn-ghost" data-action="modal-cancel">${esc(modal.cancelText || '取消')}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="modal-confirm">${esc(modal.confirmText || '确认')}</button>
      </div>
    </div>
  </div>`;
}

function renderSuccessModalHtml(modal) {
  const c = modal.credential;
  const json = JSON.stringify(c, null, 2);
  const timeText = String(c.submittedAt || '').replace('T', ' ').slice(0, 19);
  return `<div class="modal-backdrop" data-action="modal-backdrop">
    <div class="modal success-modal" role="dialog" aria-modal="true" aria-labelledby="successTitle">
      <div class="success-head">
        <div class="success-check" aria-hidden="true">
          <svg width="46" height="46" viewBox="0 0 52 52" fill="none">
            <circle class="sc-circle" cx="26" cy="26" r="23" stroke="#10b981" stroke-width="3"/>
            <path class="sc-tick" d="M15 27l7.5 7.5L37 19.5" stroke="#10b981" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <div class="success-title">
          <h2 id="successTitle">提交成功</h2>
          <p>已通过全部字段校验与跨字段联动检查，结构化提交凭证已生成。</p>
        </div>
        <button type="button" class="icon-btn" data-action="close-success" title="关闭弹窗">${icon('x', 16)}</button>
      </div>
      <div class="success-meta">
        <span class="meta-pill meta-ok">${icon('checkCircle', 13)} 校验通过</span>
        <span class="meta-pill">${icon('clipboard', 13)} ${esc(c.submissionId)}</span>
        <span class="meta-pill">${icon('clock', 13)} ${esc(timeText)}</span>
        <span class="meta-pill">${icon('zap', 13)} 生效规则 ${c.validation.activeRuleCount} 条</span>
      </div>
      <div class="success-json-head">
        <span>${icon('fileJson', 14)} 结构化提交 JSON 凭证</span>
        <small>FormForge Low-Code · validated payload</small>
      </div>
      <pre class="json-view success-json" id="successJson" tabindex="0"><code>${highlightJSON(json)}</code></pre>
      <div class="success-foot">
        <span class="success-foot-tip">${icon('info', 13)} 凭证包含全部可见字段与子表明细行，被规则隐藏的字段不会写入 data。</span>
        <button type="button" class="btn btn-outline" data-action="copy-credential">${icon('copy', 14)} 复制 JSON</button>
        <button type="button" class="btn btn-ghost" data-action="download-credential">${icon('download', 14)} 下载凭证</button>
        <button type="button" class="btn btn-primary" data-action="close-success">完成</button>
      </div>
    </div>
  </div>`;
}

function renderModal() {
  const root = $('#modalRoot');
  if (!root) return;
  if (state.ruleModal) {
    root.innerHTML = renderRuleModalHtml();
    applyModalFocus();
    return;
  }
  if (state.modal && state.modal.type === 'confirm') {
    root.innerHTML = renderConfirmModalHtml(state.modal);
    applyModalFocus();
    return;
  }
  if (state.modal && state.modal.type === 'success') {
    root.innerHTML = renderSuccessModalHtml(state.modal);
    return;
  }
  root.innerHTML = '';
}

function applyModalFocus() {
  const root = $('#modalRoot');
  if (!root) return;
  if (state.ruleModal && state.ruleModal.focus) {
    const sel = state.ruleModal.focus;
    const shouldSelect = !!state.ruleModal.focusSelect;
    state.ruleModal.focus = null;
    state.ruleModal.focusSelect = false;
    const el = root.querySelector(sel);
    if (el) {
      el.focus();
      if (shouldSelect && typeof el.select === 'function') el.select();
      if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
    }
    return;
  }
  if (state.modal && state.modal.type === 'confirm') {
    const btn = root.querySelector('[data-action="modal-confirm"]');
    if (btn) btn.focus();
  }
}

Object.assign(ACTION_HANDLERS, {
  'modal-cancel': () => {
    if (state.ruleModal) return;
    state.modal = null;
    renderModal();
  },
  'modal-confirm': () => {
    const modal = state.modal;
    if (!modal || modal.type !== 'confirm') return;
    const cb = modal.onConfirm;
    state.modal = null;
    renderModal();
    if (typeof cb === 'function') cb();
  },
  'modal-backdrop': (el, e) => {
    if (e.target !== el) return;
    if (state.ruleModal) return;
    state.modal = null;
    renderModal();
  },
  'close-success': () => {
    state.modal = null;
    renderModal();
  },
  'copy-credential': () => {
    const modal = state.modal;
    if (!modal || !modal.credential) return;
    copyToClipboard(JSON.stringify(modal.credential, null, 2)).then(() => {
      showToast('结构化 JSON 凭证已复制到剪贴板', 'success');
    });
  },
  'download-credential': () => {
    const modal = state.modal;
    if (!modal || !modal.credential) return;
    const c = modal.credential;
    downloadText(`${safeFilename(c.formName)}_凭证.json`, JSON.stringify(c, null, 2));
    showToast('凭证文件已开始下载', 'success');
  }
});