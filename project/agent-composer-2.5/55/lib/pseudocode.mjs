export const PSEUDOCODE = {
  bubble: [
    'for i = 0 .. n-2',
    '  swapped = false',
    '  for j = 0 .. n-2-i',
    '    if A[j] > A[j+1]',
    '      swap A[j], A[j+1]',
    '      swapped = true',
    '  if not swapped: break',
  ],
  selection: [
    'for i = 0 .. n-2',
    '  min = i',
    '  for j = i+1 .. n-1',
    '    if A[j] < A[min]: min = j',
    '  swap A[i], A[min]',
  ],
  insertion: [
    'for i = 1 .. n-1',
    '  j = i',
    '  while j > 0 and A[j-1] > A[j]',
    '    swap A[j-1], A[j]',
    '    j--',
  ],
  cocktail: [
    'start = 0; end = n-1',
    'while start < end',
    '  sweep left→right (bubble)',
    '  end--',
    '  sweep right→left (bubble)',
    '  start++',
  ],
  quick: [
    'function sort(lo, hi)',
    '  if lo >= hi: return',
    '  p = partition(lo, hi)',
    '  sort(lo, p-1)',
    '  sort(p+1, hi)',
  ],
  merge: [
    'function sort(lo, hi)',
    '  if lo >= hi: return',
    '  mid = (lo+hi)/2',
    '  sort(lo, mid); sort(mid+1, hi)',
    '  merge(lo, mid, hi)',
  ],
  heap: [
    'buildMaxHeap(A)',
    'for end = n-1 .. 1',
    '  swap A[0], A[end]',
    '  siftDown(0, end-1)',
  ],
  shell: [
    'gap = n/2',
    'while gap > 0',
    '  gapped insertion sort with gap',
    '  gap = gap/2',
  ],
  comb: [
    'gap = n; sorted = false',
    'while not sorted or gap > 1',
    '  gap = gap / 1.3',
    '  compare-swap pairs at gap',
  ],
  radix: [
    'for each digit position d',
    '  bucket by digit d',
    '  stable collect back to A',
  ],
};

/** Map step kind to pseudo line index (approximate highlight) */
export function highlightForStep(algoId, step, lineCursor) {
  const lines = PSEUDOCODE[algoId] || [];
  const map = {
    bubble: { compare: 3, swap: 4, markSorted: 6 },
    selection: { compare: 3, swap: 4, markSorted: 4 },
    insertion: { compare: 2, swap: 3 },
    quick: { compare: 3, pivot: 3, swap: 3, markSorted: 3 },
    merge: { compare: 5, access: 5, write: 5 },
    heap: { compare: 2, swap: 2, markSorted: 2 },
    shell: { compare: 2, swap: 2 },
    comb: { compare: 3, swap: 3 },
    radix: { access: 1, write: 2 },
    cocktail: { compare: 2, swap: 2, markSorted: 2 },
  };
  const m = map[algoId] || {};
  const idx = m[step.kind];
  if (idx != null) return idx;
  return lineCursor;
}

export function formatPseudoHtml(algoId, activeLine) {
  const lines = PSEUDOCODE[algoId] || [];
  return lines
    .map((line, i) => {
      const cls = i === activeLine ? 'line active' : 'line';
      return `<div data-ln="${i}" class="${cls}">${escapeHtml(line)}</div>`;
    })
    .join('\n');
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}