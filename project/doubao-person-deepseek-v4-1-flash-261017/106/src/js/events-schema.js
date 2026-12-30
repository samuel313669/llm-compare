/* ============================================================
   JSON Schema 源码态事件：编辑校验、Tab 缩进、快捷键、导入导出动作
   ============================================================ */

function handleSchemaEditorInput(e) {
  const t = e.target;
  if (!t || t.id !== 'schemaEditor') return;
  state.schemaDraft = t.value;
  analyzeSchemaDraft(t.value, true);
  refreshSchemaChrome();
}

function handleSchemaEditorKeyDown(e) {
  const ed = e.target;
  if (!ed || ed.id !== 'schemaEditor') return;
  if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (!e.shiftKey) {
      insertTextAtCursor(ed, '  ');
      return;
    }
    const val = ed.value;
    const start = ed.selectionStart;
    const end = ed.selectionEnd;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const nl = val.indexOf('\n', end);
    const lineEnd = nl < 0 ? val.length : nl;
    const block = val.slice(lineStart, lineEnd);
    const m = block.match(/^( {1,2})/);
    if (m) {
      const cut = m[1].length;
      ed.value = val.slice(0, lineStart) + val.slice(lineStart + cut);
      ed.selectionStart = Math.max(lineStart, start - cut);
      ed.selectionEnd = Math.max(lineStart, end - cut);
      ed.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    e.stopPropagation();
    applySchemaDraft();
    return;
  }
  if ((e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey) && !e.altKey) {
    e.preventDefault();
    e.stopPropagation();
    applySchemaDraft();
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    const val = ed.value;
    const s = ed.selectionStart;
    const en = ed.selectionEnd;
    const lineStart = val.lastIndexOf('\n', s - 1) + 1;
    const before = val.slice(lineStart, s);
    const curIndent = (before.match(/^[ \t]*/) || [''])[0];
    const prevChar = val[s - 1];
    let indent = curIndent;
    if (prevChar === '{' || prevChar === '[') indent += '  ';
    if ((prevChar === '{' || prevChar === '[') && (val[en] === '}' || val[en] === ']')) {
      const insert = `\n${indent}\n${curIndent}`;
      ed.value = val.slice(0, s) + insert + val.slice(en);
      const pos = s + 1 + indent.length;
      ed.selectionStart = ed.selectionEnd = pos;
    } else {
      const insert = `\n${indent}`;
      ed.value = val.slice(0, s) + insert + val.slice(en);
      ed.selectionStart = ed.selectionEnd = s + insert.length;
    }
    ed.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function handleImportFileChange(e) {
  const input = e.target;
  if (!input || input.id !== 'importFile') return;
  const file = input.files && input.files[0];
  if (!file) return;
  const fname = file.name || 'schema.json';
  if (file.size > 2 * 1024 * 1024) {
    showToast('导入失败：文件超过 2MB 限制', 'error', 3000);
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result || '');
    importSchemaText(text, fname);
    input.value = '';
  };
  reader.onerror = () => {
    showToast('导入失败：文件读取失败，请重试', 'error', 3000);
    input.value = '';
  };
  reader.readAsText(file, 'utf-8');
}

Object.assign(ACTION_HANDLERS, {
  'format-schema': () => formatSchemaDraft(),
  'reset-schema': () => resetSchemaDraft(),
  'copy-schema': () => copySchemaDraft(),
  'apply-schema': () => applySchemaDraft(),
  'export-json': () => exportSchemaJson(),
  'import-json': () => {
    const input = $('#importFile');
    if (!input) return;
    input.value = '';
    input.click();
  }
});