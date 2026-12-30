/** @typedef {'compare'|'swap'|'write'|'pivot'|'markSorted'|'access'} StepKind */

/**
 * @typedef {Object} SortStep
 * @property {StepKind} kind
 * @property {number[]} indices
 * @property {number} [value]
 */

export const ALGORITHM_IDS = [
  'bubble',
  'selection',
  'insertion',
  'cocktail',
  'quick',
  'merge',
  'heap',
  'shell',
  'comb',
  'radix',
];

export const ALGORITHM_META = {
  bubble: { name: '冒泡排序', time: 'O(n²)', space: 'O(1)' },
  selection: { name: '选择排序', time: 'O(n²)', space: 'O(1)' },
  insertion: { name: '插入排序', time: 'O(n²)', space: 'O(1)' },
  cocktail: { name: '鸡尾酒排序', time: 'O(n²)', space: 'O(1)' },
  quick: { name: '快速排序', time: 'O(n log n)', space: 'O(log n)' },
  merge: { name: '归并排序', time: 'O(n log n)', space: 'O(n)' },
  heap: { name: '堆排序', time: 'O(n log n)', space: 'O(1)' },
  shell: { name: '希尔排序', time: 'O(n^1.3)', space: 'O(1)' },
  comb: { name: '梳排序', time: 'O(n²/2^p)', space: 'O(1)' },
  radix: { name: '基数排序 LSD', time: 'O(nk)', space: 'O(n+k)' },
};

/** @param {number[]} source */
export function cloneArray(source) {
  return source.slice();
}

/**
 * @param {number[]} arr
 * @returns {{ array: number[], stats: { reads: number, writes: number, compares: number } }}
 */
export function createSortContext(arr) {
  const working = cloneArray(arr);
  const stats = { reads: 0, writes: 0, compares: 0 };
  const ctx = {
    array: working,
    stats,
    read(i) {
      stats.reads++;
      return working[i];
    },
    write(i, v) {
      stats.writes++;
      working[i] = v;
    },
    compare(i, j) {
      stats.reads += 2;
      stats.compares++;
      return working[i] - working[j];
    },
    swap(i, j) {
      stats.reads += 2;
      stats.writes += 2;
      const t = working[i];
      working[i] = working[j];
      working[j] = t;
    },
    len: () => working.length,
  };
  return ctx;
}

/**
 * @param {(ctx: ReturnType<typeof createSortContext>) => AsyncGenerator<SortStep>} factory
 * @param {number[]} arr
 */
export async function runSorterToCompletion(factory, arr) {
  const ctx = createSortContext(arr);
  const gen = factory(ctx);
  // eslint-disable-next-line no-unused-vars
  for await (const _step of gen) {
    /* drain steps */
  }
  return { array: ctx.array, stats: { ...ctx.stats } };
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* bubbleSort(ctx) {
  const n = ctx.len();
  for (let i = 0; i < n - 1; i++) {
    let swapped = false;
    for (let j = 0; j < n - 1 - i; j++) {
      yield { kind: 'compare', indices: [j, j + 1] };
      if (ctx.compare(j, j + 1) > 0) {
        yield { kind: 'swap', indices: [j, j + 1] };
        ctx.swap(j, j + 1);
        swapped = true;
      }
    }
    yield { kind: 'markSorted', indices: [n - 1 - i] };
    if (!swapped) break;
  }
  if (n > 0) yield { kind: 'markSorted', indices: [0] };
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* selectionSort(ctx) {
  const n = ctx.len();
  for (let i = 0; i < n - 1; i++) {
    let minIdx = i;
    for (let j = i + 1; j < n; j++) {
      yield { kind: 'compare', indices: [minIdx, j] };
      if (ctx.compare(j, minIdx) < 0) minIdx = j;
    }
    if (minIdx !== i) {
      yield { kind: 'swap', indices: [i, minIdx] };
      ctx.swap(i, minIdx);
    }
    yield { kind: 'markSorted', indices: [i] };
  }
  if (n > 0) yield { kind: 'markSorted', indices: [n - 1] };
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* insertionSort(ctx) {
  const n = ctx.len();
  for (let i = 1; i < n; i++) {
    let j = i;
    while (j > 0) {
      yield { kind: 'compare', indices: [j - 1, j] };
      if (ctx.compare(j - 1, j) <= 0) break;
      yield { kind: 'swap', indices: [j - 1, j] };
      ctx.swap(j - 1, j);
      j--;
    }
  }
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* cocktailSort(ctx) {
  const n = ctx.len();
  let start = 0;
  let end = n - 1;
  while (start < end) {
    let swapped = false;
    for (let i = start; i < end; i++) {
      yield { kind: 'compare', indices: [i, i + 1] };
      if (ctx.compare(i, i + 1) > 0) {
        yield { kind: 'swap', indices: [i, i + 1] };
        ctx.swap(i, i + 1);
        swapped = true;
      }
    }
    if (!swapped) break;
    yield { kind: 'markSorted', indices: [end] };
    end--;
    swapped = false;
    for (let i = end; i > start; i--) {
      yield { kind: 'compare', indices: [i - 1, i] };
      if (ctx.compare(i - 1, i) > 0) {
        yield { kind: 'swap', indices: [i - 1, i] };
        ctx.swap(i - 1, i);
        swapped = true;
      }
    }
    yield { kind: 'markSorted', indices: [start] };
    start++;
  }
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* quickSort(ctx) {
  const n = ctx.len();

  async function* partition(lo, hi) {
    const pivotIndex = hi;
    yield { kind: 'pivot', indices: [pivotIndex] };
    let i = lo;
    for (let j = lo; j < hi; j++) {
      yield { kind: 'compare', indices: [j, pivotIndex] };
      if (ctx.compare(j, pivotIndex) < 0) {
        if (i !== j) {
          yield { kind: 'swap', indices: [i, j] };
          ctx.swap(i, j);
        }
        i++;
      }
    }
    if (i !== hi) {
      yield { kind: 'swap', indices: [i, hi] };
      ctx.swap(i, hi);
    }
    yield { kind: 'markSorted', indices: [i] };
    return i;
  }

  async function* sortRange(lo, hi) {
    if (lo >= hi) return;
    const p = yield* partition(lo, hi);
    yield* sortRange(lo, p - 1);
    yield* sortRange(p + 1, hi);
  }

  if (n > 0) yield* sortRange(0, n - 1);
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* mergeSort(ctx) {
  const n = ctx.len();
  const buf = new Array(n);

  async function* merge(lo, mid, hi) {
    let i = lo;
    let j = mid + 1;
    let k = lo;
    while (i <= mid && j <= hi) {
      yield { kind: 'compare', indices: [i, j] };
      if (ctx.compare(i, j) <= 0) {
        buf[k] = ctx.read(i);
        yield { kind: 'access', indices: [i] };
        i++;
      } else {
        buf[k] = ctx.read(j);
        yield { kind: 'access', indices: [j] };
        j++;
      }
      k++;
    }
    while (i <= mid) {
      buf[k] = ctx.read(i);
      yield { kind: 'access', indices: [i] };
      i++;
      k++;
    }
    while (j <= hi) {
      buf[k] = ctx.read(j);
      yield { kind: 'access', indices: [j] };
      j++;
      k++;
    }
    for (let t = lo; t <= hi; t++) {
      yield { kind: 'write', indices: [t], value: buf[t] };
      ctx.write(t, buf[t]);
    }
  }

  async function* sortRange(lo, hi) {
    if (lo >= hi) return;
    const mid = (lo + hi) >> 1;
    yield* sortRange(lo, mid);
    yield* sortRange(mid + 1, hi);
    yield* merge(lo, mid, hi);
  }

  if (n > 0) yield* sortRange(0, n - 1);
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* heapSort(ctx) {
  const n = ctx.len();

  async function* siftDown(start, end) {
    let root = start;
    while (true) {
      let child = root * 2 + 1;
      if (child > end) break;
      if (child + 1 <= end) {
        yield { kind: 'compare', indices: [child, child + 1] };
        if (ctx.compare(child, child + 1) < 0) child++;
      }
      yield { kind: 'compare', indices: [root, child] };
      if (ctx.compare(root, child) >= 0) break;
      yield { kind: 'swap', indices: [root, child] };
      ctx.swap(root, child);
      root = child;
    }
  }

  for (let start = Math.floor(n / 2) - 1; start >= 0; start--) {
    yield* siftDown(start, n - 1);
  }
  for (let end = n - 1; end > 0; end--) {
    yield { kind: 'swap', indices: [0, end] };
    ctx.swap(0, end);
    yield { kind: 'markSorted', indices: [end] };
    yield* siftDown(0, end - 1);
  }
  if (n > 0) yield { kind: 'markSorted', indices: [0] };
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* shellSort(ctx) {
  const n = ctx.len();
  let gap = n >> 1;
  while (gap > 0) {
    for (let i = gap; i < n; i++) {
      let j = i;
      while (j >= gap) {
        yield { kind: 'compare', indices: [j - gap, j] };
        if (ctx.compare(j - gap, j) <= 0) break;
        yield { kind: 'swap', indices: [j - gap, j] };
        ctx.swap(j - gap, j);
        j -= gap;
      }
    }
    gap >>= 1;
  }
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* combSort(ctx) {
  const n = ctx.len();
  let gap = n;
  const shrink = 1.3;
  let sorted = false;
  while (!sorted || gap > 1) {
    gap = Math.floor(gap / shrink);
    if (gap < 1) gap = 1;
    sorted = true;
    for (let i = 0; i + gap < n; i++) {
      yield { kind: 'compare', indices: [i, i + gap] };
      if (ctx.compare(i, i + gap) > 0) {
        yield { kind: 'swap', indices: [i, i + gap] };
        ctx.swap(i, i + gap);
        sorted = false;
      }
    }
  }
}

/** @param {ReturnType<typeof createSortContext>} ctx */
export async function* radixSort(ctx) {
  const n = ctx.len();
  if (n === 0) return;
  const maxVal = Math.max(...ctx.array);
  const maxDigits = maxVal === 0 ? 1 : Math.floor(Math.log10(maxVal)) + 1;
  const buckets = Array.from({ length: 10 }, () => []);

  for (let exp = 0; exp < maxDigits; exp++) {
    const divisor = 10 ** exp;
    for (let i = 0; i < n; i++) {
      yield { kind: 'access', indices: [i] };
      const digit = Math.floor(ctx.read(i) / divisor) % 10;
      buckets[digit].push(ctx.read(i));
    }
    let idx = 0;
    for (let d = 0; d < 10; d++) {
      while (buckets[d].length) {
        const val = buckets[d].shift();
        yield { kind: 'write', indices: [idx], value: val };
        ctx.write(idx, val);
        idx++;
      }
    }
  }
}

export const SORTERS = {
  bubble: bubbleSort,
  selection: selectionSort,
  insertion: insertionSort,
  cocktail: cocktailSort,
  quick: quickSort,
  merge: mergeSort,
  heap: heapSort,
  shell: shellSort,
  comb: combSort,
  radix: radixSort,
};

export function isSorted(arr) {
  for (let i = 1; i < arr.length; i++) {
    if (arr[i - 1] > arr[i]) return false;
  }
  return true;
}

export function referenceSort(arr) {
  return [...arr].sort((x, y) => x - y);
}