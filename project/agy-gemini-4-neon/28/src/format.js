// Phase 1 baseline formatter - expanded in Phase 3.
MS.Format = {
  formatCellDisplay(cell) {
    if (!cell) {
      return { text: '', isNumber: false, isError: false, errorCode: null };
    }
    if (cell.error) {
      return { text: cell.error, isNumber: false, isError: true, errorCode: cell.error };
    }
    if (cell.value === null || cell.value === undefined || cell.value === '') {
      return { text: '', isNumber: false, isError: false, errorCode: null };
    }
    if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
      return { text: String(cell.value), isNumber: true, isError: false, errorCode: null };
    }
    if (typeof cell.value === 'boolean') {
      return { text: cell.value ? 'TRUE' : 'FALSE', isNumber: false, isError: false, errorCode: null };
    }
    return { text: String(cell.value), isNumber: false, isError: false, errorCode: null };
  },
  getEffectiveAlign(cell, formatted) {
    const align = cell && cell.style && cell.style.align;
    if (align) return align;
    if (formatted && formatted.isError) return 'center';
    if (formatted && formatted.isNumber) return 'right';
    return 'left';
  },
  applyStyleToCellEl(td, cell, formatted) {
    const s = (cell && cell.style) || {};
    td.style.fontWeight = s.bold ? '700' : '';
    td.style.fontStyle = s.italic ? 'italic' : '';
    td.style.textAlign = this.getEffectiveAlign(cell, formatted);
    td.style.color = formatted && formatted.isError ? '' : (s.color || '');
    td.style.backgroundColor = s.bg || '';
    td.classList.toggle('cell-error', Boolean(formatted && formatted.isError));
  },
};
