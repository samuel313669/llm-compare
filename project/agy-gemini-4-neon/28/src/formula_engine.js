MS.FormulaEngine = (function () {
  const LITERAL_NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
  const CANONICAL_ID_RE = /^[A-Z]+[1-9]\d*$/;

  function getErrorCode(key) {
    if (MS.FormulaError && MS.FormulaError.CODES && MS.FormulaError.CODES[key]) {
      return MS.FormulaError.CODES[key];
    }
    if (MS.Constants && MS.Constants.ERRORS && MS.Constants.ERRORS[key]) {
      return MS.Constants.ERRORS[key];
    }
    if (key === 'CYCLE') return '#CYCLE!';
    if (key === 'DIV0') return '#DIV/0!';
    return '#ERROR!';
  }

  function isFormulaError(val) {
    if (MS.FormulaError && typeof MS.FormulaError.isError === 'function') {
      return MS.FormulaError.isError(val);
    }
    return Boolean(
      val &&
        typeof val === 'object' &&
        (val.__formulaError === true || val.__isFormulaError === true) &&
        typeof val.code === 'string'
    );
  }

  function normalizeId(id) {
    if (typeof id !== 'string') return null;
    if (CANONICAL_ID_RE.test(id)) return id;
    if (MS.Utils && typeof MS.Utils.parseCellId === 'function') {
      const parsed = MS.Utils.parseCellId(id);
      if (parsed) return parsed.id;
    }
    const cleaned = id.trim().replace(/\$/g, '').toUpperCase();
    return cleaned || null;
  }

  function parseLiteralRaw(raw) {
    if (raw === '' || raw === null || raw === undefined) {
      return { value: null, error: null };
    }
    const str = String(raw);
    const trimmed = str.trim();
    if (trimmed === '') {
      return { value: str, error: null };
    }
    if (LITERAL_NUMBER_RE.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isFinite(num)) {
        return { value: num === 0 ? 0 : num, error: null };
      }
    }
    return { value: str, error: null };
  }

  function create(store) {
    const astCache = new Map();
    const precedents = new Map();
    const dependents = new Map();
    const cycleSet = new Set();

    function getMaxRows() {
      return store && Number.isInteger(store.rows) && store.rows > 0
        ? store.rows
        : MS.Constants
          ? MS.Constants.DEFAULT_ROWS
          : 50;
    }

    function getMaxCols() {
      return store && Number.isInteger(store.cols) && store.cols > 0
        ? store.cols
        : MS.Constants
          ? MS.Constants.DEFAULT_COLS
          : 26;
    }

    const evalCtx = {
      get maxRows() {
        return getMaxRows();
      },
      get maxCols() {
        return getMaxCols();
      },
      getCell(refId) {
        const key = normalizeId(refId);
        const target = key ? store.getCell(key) : null;
        if (
          !target ||
          ((target.raw === '' || target.raw === null || target.raw === undefined) &&
            !target.error)
        ) {
          return { value: null, error: null, isEmpty: true };
        }
        if (target.error) {
          return { value: null, error: target.error, isEmpty: false };
        }
        const val = target.value === undefined ? null : target.value;
        return {
          value: val,
          error: null,
          isEmpty: val === null,
        };
      },
    };

    function _clearOutgoingEdges(id) {
      const oldPrecs = precedents.get(id);
      if (!oldPrecs) return;
      oldPrecs.forEach(function (p) {
        const depSet = dependents.get(p);
        if (depSet) {
          depSet.delete(id);
          if (depSet.size === 0) {
            dependents.delete(p);
          }
        }
      });
      precedents.delete(id);
    }

    function _syncNodeGraph(id) {
      _clearOutgoingEdges(id);

      const cell = store.getCell(id);
      if (
        !cell ||
        cell.raw === null ||
        cell.raw === undefined ||
        cell.raw === ''
      ) {
        astCache.delete(id);
        cycleSet.delete(id);
        return;
      }

      const rawStr = String(cell.raw);
      if (!rawStr.startsWith('=')) {
        astCache.delete(id);
        cycleSet.delete(id);
        return;
      }

      try {
        const ast = MS.FormulaParser.parse(rawStr);
        const extracted = MS.FormulaParser.extractDependencies(
          ast,
          getMaxRows(),
          getMaxCols()
        );

        let deps;
        let outOfBounds = false;
        if (extracted instanceof Set) {
          deps = new Set(extracted);
        } else if (Array.isArray(extracted)) {
          deps = new Set(extracted);
        } else if (extracted && typeof extracted === 'object') {
          const rawDeps = extracted.deps || extracted.dependencies || [];
          deps = new Set(rawDeps);
          outOfBounds = Boolean(extracted.outOfBounds);
        } else {
          deps = new Set();
        }

        astCache.set(id, {
          raw: rawStr,
          ast: ast,
          parseError: outOfBounds ? getErrorCode('ERROR') : null,
          outOfBounds: outOfBounds,
        });

        if (deps.size > 0) {
          precedents.set(id, deps);
          deps.forEach(function (dep) {
            let depSet = dependents.get(dep);
            if (!depSet) {
              depSet = new Set();
              dependents.set(dep, depSet);
            }
            depSet.add(id);
          });
        }
      } catch (err) {
        astCache.set(id, {
          raw: rawStr,
          ast: null,
          parseError: isFormulaError(err) ? err.code : getErrorCode('ERROR'),
          outOfBounds: false,
        });
      }
    }

    function _expandDependentsBFS(seedSet, targetSet) {
      const queue = [];
      seedSet.forEach(function (id) {
        targetSet.add(id);
        queue.push(id);
      });

      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const deps = dependents.get(cur);
        if (!deps) continue;
        deps.forEach(function (depId) {
          if (!targetSet.has(depId)) {
            targetSet.add(depId);
            queue.push(depId);
          }
        });
      }
    }

    function _evaluateAcyclicCell(id) {
      const cell = store.getCell(id);
      if (!cell) return;

      if (
        cell.raw === null ||
        cell.raw === undefined ||
        cell.raw === '' ||
        !String(cell.raw).startsWith('=')
      ) {
        const lit = parseLiteralRaw(cell.raw);
        cell.value = lit.value;
        cell.error = lit.error;
        return;
      }

      let cached = astCache.get(id);
      if (!cached || cached.raw !== String(cell.raw)) {
        _syncNodeGraph(id);
        cached = astCache.get(id);
      }

      if (!cached || cached.parseError) {
        cell.value = null;
        cell.error = cached ? cached.parseError : getErrorCode('ERROR');
        return;
      }

      let res;
      try {
        res = MS.FormulaEval.evaluate(cached.ast, evalCtx);
      } catch (err) {
        cell.value = null;
        cell.error = isFormulaError(err) ? err.code : getErrorCode('ERROR');
        return;
      }

      if (isFormulaError(res)) {
        cell.value = null;
        cell.error = res.code;
      } else if (typeof res === 'number') {
        if (!Number.isFinite(res)) {
          cell.value = null;
          cell.error = getErrorCode('ERROR');
        } else {
          cell.value = res === 0 ? 0 : res;
          cell.error = null;
        }
      } else {
        cell.value = res === undefined ? null : res;
        cell.error = null;
      }
    }

    function _evaluateSubgraph(affected) {
      if (!affected || affected.size === 0) return;

      const indices = new Map();
      const lowlinks = new Map();
      const onStack = new Set();
      const tarjanStack = [];
      const callStack = [];
      const cycleCode = getErrorCode('CYCLE');
      let currentIndex = 0;

      function getAffectedPrecedents(id) {
        const precs = precedents.get(id);
        if (!precs || precs.size === 0) return [];
        const list = [];
        precs.forEach(function (p) {
          if (affected.has(p)) {
            list.push(p);
          }
        });
        return list;
      }

      function pushNode(v) {
        indices.set(v, currentIndex);
        lowlinks.set(v, currentIndex);
        currentIndex++;
        tarjanStack.push(v);
        onStack.add(v);
        callStack.push({
          v: v,
          neighbors: getAffectedPrecedents(v),
          nextIdx: 0,
        });
      }

      affected.forEach(function (startId) {
        if (indices.has(startId)) return;

        pushNode(startId);

        while (callStack.length > 0) {
          const frame = callStack[callStack.length - 1];

          if (frame.nextIdx < frame.neighbors.length) {
            const w = frame.neighbors[frame.nextIdx++];
            if (!indices.has(w)) {
              pushNode(w);
            } else if (onStack.has(w)) {
              const vLow = lowlinks.get(frame.v);
              const wIdx = indices.get(w);
              if (wIdx < vLow) {
                lowlinks.set(frame.v, wIdx);
              }
            }
          } else {
            callStack.pop();
            const v = frame.v;
            const vLow = lowlinks.get(v);

            if (callStack.length > 0) {
              const parent = callStack[callStack.length - 1];
              const pLow = lowlinks.get(parent.v);
              if (vLow < pLow) {
                lowlinks.set(parent.v, vLow);
              }
            }

            if (vLow === indices.get(v)) {
              const component = [];
              while (true) {
                const w = tarjanStack.pop();
                onStack.delete(w);
                component.push(w);
                if (w === v) break;
              }

              const isCycle =
                component.length > 1 ||
                (component.length === 1 &&
                  precedents.has(component[0]) &&
                  precedents.get(component[0]).has(component[0]));

              if (isCycle) {
                for (let i = 0; i < component.length; i++) {
                  const nodeId = component[i];
                  cycleSet.add(nodeId);
                  const cell = store.getCell(nodeId);
                  if (cell) {
                    cell.value = null;
                    cell.error = cycleCode;
                  }
                }
              } else {
                const nodeId = component[0];
                cycleSet.delete(nodeId);
                _evaluateAcyclicCell(nodeId);
              }
            }
          }
        }
      });
    }

    function evaluateAll() {
      astCache.clear();
      precedents.clear();
      dependents.clear();
      cycleSet.clear();

      const rawIds = store && store.cells ? Object.keys(store.cells) : [];
      const allIds = [];
      for (let i = 0; i < rawIds.length; i++) {
        const id = rawIds[i];
        _syncNodeGraph(id);
        allIds.push(id);
      }

      const affected = new Set(allIds);
      _evaluateSubgraph(affected);
      return affected;
    }

    function recalculateFrom(changedIds) {
      const seeds = new Set();
      if (typeof changedIds === 'string') {
        const norm = normalizeId(changedIds);
        if (norm) seeds.add(norm);
      } else if (changedIds && typeof changedIds[Symbol.iterator] === 'function') {
        for (const rawId of changedIds) {
          const norm = normalizeId(rawId);
          if (norm) seeds.add(norm);
        }
      }

      if (seeds.size === 0) {
        return new Set();
      }

      // Step A: Collect all pre-update dependents (captures broken cycles & old downstream cells)
      const affected = new Set();
      _expandDependentsBFS(seeds, affected);

      // Step B: Incrementally update dependency edges ONLY for changedIds
      seeds.forEach(function (id) {
        _syncNodeGraph(id);
      });

      // Step C: Expand again over post-update dependents from all affected nodes
      // so the affected subgraph is closed under post-update dependents
      _expandDependentsBFS(new Set(affected), affected);

      // Step D: Run iterative Tarjan SCC cycle detection & topological evaluation
      _evaluateSubgraph(affected);

      return affected;
    }

    function getPrecedents(id) {
      const key = normalizeId(id);
      const set = key ? precedents.get(key) : null;
      return set ? new Set(set) : new Set();
    }

    function getDependents(id) {
      const key = normalizeId(id);
      const set = key ? dependents.get(key) : null;
      return set ? new Set(set) : new Set();
    }

    function hasCycle(id) {
      const key = normalizeId(id);
      return Boolean(key && cycleSet.has(key));
    }

    return {
      evaluateAll: evaluateAll,
      recalculateFrom: recalculateFrom,
      getPrecedents: getPrecedents,
      getDependents: getDependents,
      hasCycle: hasCycle,
    };
  }

  return {
    create: create,
    parseLiteralRaw: parseLiteralRaw,
  };
})();
