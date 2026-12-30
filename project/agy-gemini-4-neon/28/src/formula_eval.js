MS.FormulaEval = (function () {
  const NUMERIC_STRING_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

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

  function makeError(code) {
    if (MS.FormulaError && typeof MS.FormulaError.makeError === 'function') {
      return MS.FormulaError.makeError(code);
    }
    return { __formulaError: true, code: code };
  }

  function isError(val) {
    if (MS.FormulaError && typeof MS.FormulaError.isError === 'function') {
      return MS.FormulaError.isError(val);
    }
    return Boolean(val && typeof val === 'object' && val.__formulaError === true);
  }

  function pickError(errA, errB) {
    const aIsErr = isError(errA);
    const bIsErr = isError(errB);
    if (!aIsErr && !bIsErr) return null;
    if (!aIsErr) return errB;
    if (!bIsErr) return errA;
    const cycleCode = getErrorCode('CYCLE');
    if (errA.code === cycleCode) return errA;
    if (errB.code === cycleCode) return errB;
    return errA;
  }

  function isCycleError(err) {
    return isError(err) && err.code === getErrorCode('CYCLE');
  }

  function normalizeCtx(ctx) {
    if (ctx && ctx.__normalized) return ctx;
    const defaultRows = MS.Constants ? MS.Constants.DEFAULT_ROWS : 50;
    const defaultCols = MS.Constants ? MS.Constants.DEFAULT_COLS : 26;
    return {
      __normalized: true,
      getCell:
        ctx && typeof ctx.getCell === 'function'
          ? ctx.getCell
          : function () {
              return { value: null, error: null, isEmpty: true };
            },
      maxRows:
        ctx && Number.isInteger(ctx.maxRows) && ctx.maxRows > 0
          ? ctx.maxRows
          : defaultRows,
      maxCols:
        ctx && Number.isInteger(ctx.maxCols) && ctx.maxCols > 0
          ? ctx.maxCols
          : defaultCols,
    };
  }

  function cleanFloat(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      return makeError(getErrorCode('ERROR'));
    }
    if (Object.is(n, -0) || Math.abs(n) === 0) {
      return 0;
    }
    const cleaned = Number(n.toPrecision(14));
    if (!Number.isFinite(cleaned)) {
      return makeError(getErrorCode('ERROR'));
    }
    return Object.is(cleaned, -0) || cleaned === 0 ? 0 : cleaned;
  }

  function parseNumericString(str) {
    const trimmed = str.trim();
    if (trimmed === '' || !NUMERIC_STRING_RE.test(trimmed)) {
      return null;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      return null;
    }
    return num === 0 ? 0 : num;
  }

  function toNumber(val) {
    if (isError(val)) return val;
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') {
      if (!Number.isFinite(val)) {
        return makeError(getErrorCode('ERROR'));
      }
      return val === 0 ? 0 : val;
    }
    if (typeof val === 'boolean') {
      return val ? 1 : 0;
    }
    if (typeof val === 'string') {
      const parsed = parseNumericString(val);
      if (parsed === null) {
        return makeError(getErrorCode('ERROR'));
      }
      return parsed;
    }
    return makeError(getErrorCode('ERROR'));
  }

  function toBoolean(val) {
    if (isError(val)) return val;
    if (typeof val === 'boolean') return val;
    if (val === null || val === undefined) return false;
    if (typeof val === 'number') {
      if (!Number.isFinite(val)) {
        return makeError(getErrorCode('ERROR'));
      }
      return val !== 0;
    }
    if (typeof val === 'string') {
      const lower = val.trim().toLowerCase();
      if (lower === 'true') return true;
      if (lower === 'false') return false;
      return makeError(getErrorCode('ERROR'));
    }
    return makeError(getErrorCode('ERROR'));
  }

  function toConcatString(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val === 'number') return String(val === 0 ? 0 : val);
    return String(val);
  }

  function typeRank(val) {
    if (typeof val === 'number') return 0;
    if (typeof val === 'string') return 1;
    if (typeof val === 'boolean') return 2;
    return -1;
  }

  function compareValues(lv, rv) {
    if (lv === null && rv === null) {
      return 0;
    }

    let a = lv;
    let b = rv;

    if (a === null) {
      if (typeof b === 'number') a = 0;
      else if (typeof b === 'string') a = '';
      else if (typeof b === 'boolean') a = false;
    } else if (b === null) {
      if (typeof a === 'number') b = 0;
      else if (typeof a === 'string') b = '';
      else if (typeof a === 'boolean') b = false;
    }

    if (typeof a === 'number' && typeof b === 'number') {
      const ca = cleanFloat(a);
      if (isError(ca)) return ca;
      const cb = cleanFloat(b);
      if (isError(cb)) return cb;
      return ca < cb ? -1 : ca > cb ? 1 : 0;
    }

    if (typeof a === 'string' && typeof b === 'string') {
      const la = a.toLowerCase();
      const lb = b.toLowerCase();
      return la < lb ? -1 : la > lb ? 1 : 0;
    }

    if (typeof a === 'boolean' && typeof b === 'boolean') {
      return (a ? 1 : 0) - (b ? 1 : 0);
    }

    return typeRank(a) - typeRank(b);
  }

  function expandRangeNode(rangeNode, ctx) {
    if (!rangeNode || !rangeNode.start || !rangeNode.end) {
      return null;
    }
    const startRef =
      typeof rangeNode.start.id === 'string' && rangeNode.start.id.length > 0
        ? rangeNode.start.id
        : rangeNode.start;
    const endRef =
      typeof rangeNode.end.id === 'string' && rangeNode.end.id.length > 0
        ? rangeNode.end.id
        : rangeNode.end;
    return MS.Utils.expandRange(startRef, endRef, ctx.maxRows, ctx.maxCols);
  }

  function collectNumbers(args, ctx, options) {
    const countOnly = Boolean(options && options.countOnly);
    const nums = [];
    let firstErr = null;

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (!arg || typeof arg !== 'object') {
        firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
        continue;
      }

      if (arg.type === 'Range') {
        const ids = expandRangeNode(arg, ctx);
        if (!ids) {
          firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
          continue;
        }
        for (let j = 0; j < ids.length; j++) {
          const cell = ctx.getCell(ids[j]);
          if (!cell) continue;
          if (cell.error) {
            const errObj = isError(cell.error)
              ? cell.error
              : makeError(cell.error);
            firstErr = pickError(firstErr, errObj);
            if (isCycleError(firstErr)) return firstErr;
            continue;
          }
          if (
            !cell.isEmpty &&
            typeof cell.value === 'number' &&
            Number.isFinite(cell.value)
          ) {
            nums.push(cell.value);
          }
        }
      } else if (arg.type === 'Cell') {
        const val = evalNode(arg, ctx);
        if (isError(val)) {
          firstErr = pickError(firstErr, val);
          if (isCycleError(firstErr)) return firstErr;
          continue;
        }
        if (typeof val === 'number' && Number.isFinite(val)) {
          nums.push(val);
        }
      } else {
        const val = evalNode(arg, ctx);
        if (isError(val)) {
          firstErr = pickError(firstErr, val);
          if (isCycleError(firstErr)) return firstErr;
          continue;
        }
        if (typeof val === 'number' && Number.isFinite(val)) {
          nums.push(val);
        } else if (typeof val === 'boolean') {
          if (!countOnly) {
            nums.push(val ? 1 : 0);
          }
        } else if (val === null || val === undefined) {
          // Skip empty result
        } else if (typeof val === 'string') {
          const parsed = parseNumericString(val);
          if (parsed !== null) {
            nums.push(parsed);
          } else if (!countOnly) {
            firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
          }
        } else {
          firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
        }
      }
    }

    if (firstErr) return firstErr;
    return nums;
  }

  function collectBooleans(args, ctx) {
    const bools = [];
    let firstErr = null;

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (!arg || typeof arg !== 'object') {
        firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
        continue;
      }

      if (arg.type === 'Range') {
        const ids = expandRangeNode(arg, ctx);
        if (!ids) {
          firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
          continue;
        }
        for (let j = 0; j < ids.length; j++) {
          const cell = ctx.getCell(ids[j]);
          if (!cell) continue;
          if (cell.error) {
            const errObj = isError(cell.error)
              ? cell.error
              : makeError(cell.error);
            firstErr = pickError(firstErr, errObj);
            if (isCycleError(firstErr)) return firstErr;
            continue;
          }
          if (cell.isEmpty) continue;
          if (typeof cell.value === 'boolean') {
            bools.push(cell.value);
          } else if (
            typeof cell.value === 'number' &&
            Number.isFinite(cell.value)
          ) {
            bools.push(cell.value !== 0);
          }
        }
      } else if (arg.type === 'Cell') {
        const val = evalNode(arg, ctx);
        if (isError(val)) {
          firstErr = pickError(firstErr, val);
          if (isCycleError(firstErr)) return firstErr;
          continue;
        }
        if (typeof val === 'boolean') {
          bools.push(val);
        } else if (typeof val === 'number' && Number.isFinite(val)) {
          bools.push(val !== 0);
        }
      } else {
        const val = evalNode(arg, ctx);
        if (isError(val)) {
          firstErr = pickError(firstErr, val);
          if (isCycleError(firstErr)) return firstErr;
          continue;
        }
        const b = toBoolean(val);
        if (isError(b)) {
          firstErr = pickError(firstErr, b);
          continue;
        }
        bools.push(b);
      }
    }

    if (firstErr) return firstErr;
    return bools;
  }

  const FUNCTIONS = {
    SUM(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const nums = collectNumbers(args, ctx, { countOnly: false });
      if (isError(nums)) return nums;
      if (nums.length === 0) return 0;
      let total = 0;
      for (let i = 0; i < nums.length; i++) {
        total += nums[i];
      }
      return cleanFloat(total);
    },

    AVERAGE(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const nums = collectNumbers(args, ctx, { countOnly: false });
      if (isError(nums)) return nums;
      if (nums.length === 0) return makeError(getErrorCode('DIV0'));
      let total = 0;
      for (let i = 0; i < nums.length; i++) {
        total += nums[i];
      }
      return cleanFloat(total / nums.length);
    },

    MIN(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const nums = collectNumbers(args, ctx, { countOnly: false });
      if (isError(nums)) return nums;
      if (nums.length === 0) return 0;
      let minVal = nums[0];
      for (let i = 1; i < nums.length; i++) {
        if (nums[i] < minVal) minVal = nums[i];
      }
      return cleanFloat(minVal);
    },

    MAX(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const nums = collectNumbers(args, ctx, { countOnly: false });
      if (isError(nums)) return nums;
      if (nums.length === 0) return 0;
      let maxVal = nums[0];
      for (let i = 1; i < nums.length; i++) {
        if (nums[i] > maxVal) maxVal = nums[i];
      }
      return cleanFloat(maxVal);
    },

    COUNT(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const nums = collectNumbers(args, ctx, { countOnly: true });
      if (isError(nums)) return nums;
      return nums.length;
    },

    ROUND(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || (args.length !== 1 && args.length !== 2)) {
        return makeError(getErrorCode('ERROR'));
      }
      const v0 = evalNode(args[0], ctx);
      const v1 = args.length === 2 ? evalNode(args[1], ctx) : 0;
      const evalErr = pickError(v0, v1);
      if (evalErr) return evalErr;

      const x = toNumber(v0);
      const dRaw = args.length === 2 ? toNumber(v1) : 0;
      const numErr = pickError(x, dRaw);
      if (numErr) return numErr;

      if (x === 0) return 0;

      const d = Math.trunc(dRaw);
      const sign = x < 0 ? -1 : 1;
      const abs = Math.abs(x);

      if (d >= 0) {
        if (abs >= 1e16) {
          return cleanFloat(x);
        }
        const factor = Math.pow(10, d);
        if (!Number.isFinite(factor) || !Number.isFinite(abs * factor)) {
          return cleanFloat(x);
        }
        const result = (sign * Math.floor(abs * factor + 0.5 + 1e-12)) / factor;
        return cleanFloat(result);
      }

      const divisor = Math.pow(10, -d);
      if (!Number.isFinite(divisor)) {
        return 0;
      }
      const result = sign * Math.floor(abs / divisor + 0.5 + 1e-12) * divisor;
      return cleanFloat(result);
    },

    IF(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || (args.length !== 2 && args.length !== 3)) {
        return makeError(getErrorCode('ERROR'));
      }
      const condVal = evalNode(args[0], ctx);
      if (isError(condVal)) return condVal;

      const cond = toBoolean(condVal);
      if (isError(cond)) return cond;

      if (cond) {
        return evalNode(args[1], ctx);
      }
      if (args.length === 3) {
        return evalNode(args[2], ctx);
      }
      return false;
    },

    ABS(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length !== 1) return makeError(getErrorCode('ERROR'));
      const val = evalNode(args[0], ctx);
      if (isError(val)) return val;
      const num = toNumber(val);
      if (isError(num)) return num;
      return cleanFloat(Math.abs(num));
    },

    COUNTA(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      let count = 0;
      let firstErr = null;

      for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (!arg || typeof arg !== 'object') {
          firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
          continue;
        }

        if (arg.type === 'Range') {
          const ids = expandRangeNode(arg, ctx);
          if (!ids) {
            firstErr = pickError(firstErr, makeError(getErrorCode('ERROR')));
            continue;
          }
          for (let j = 0; j < ids.length; j++) {
            const cell = ctx.getCell(ids[j]);
            if (!cell) continue;
            if (cell.error) {
              const errObj = isError(cell.error)
                ? cell.error
                : makeError(cell.error);
              firstErr = pickError(firstErr, errObj);
              if (isCycleError(firstErr)) return firstErr;
              continue;
            }
            if (!cell.isEmpty) {
              count++;
            }
          }
        } else {
          const val = evalNode(arg, ctx);
          if (isError(val)) {
            firstErr = pickError(firstErr, val);
            if (isCycleError(firstErr)) return firstErr;
            continue;
          }
          if (val !== null && val !== undefined) {
            count++;
          }
        }
      }

      if (firstErr) return firstErr;
      return count;
    },

    MEDIAN(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const nums = collectNumbers(args, ctx, { countOnly: false });
      if (isError(nums)) return nums;
      if (nums.length === 0) return makeError(getErrorCode('ERROR'));
      nums.sort(function (a, b) {
        return a - b;
      });
      const mid = Math.floor(nums.length / 2);
      if (nums.length % 2 === 1) {
        return cleanFloat(nums[mid]);
      }
      return cleanFloat((nums[mid - 1] + nums[mid]) / 2);
    },

    INT(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length !== 1) return makeError(getErrorCode('ERROR'));
      const val = evalNode(args[0], ctx);
      if (isError(val)) return val;
      const num = toNumber(val);
      if (isError(num)) return num;
      return cleanFloat(Math.floor(num));
    },

    MOD(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length !== 2) return makeError(getErrorCode('ERROR'));
      const v0 = evalNode(args[0], ctx);
      const v1 = evalNode(args[1], ctx);
      const evalErr = pickError(v0, v1);
      if (evalErr) return evalErr;

      const n = toNumber(v0);
      const d = toNumber(v1);
      const numErr = pickError(n, d);
      if (numErr) return numErr;

      if (d === 0) return makeError(getErrorCode('DIV0'));
      const quotient = cleanFloat(n / d);
      if (isError(quotient)) return quotient;
      const prod = cleanFloat(d * Math.floor(quotient));
      if (isError(prod)) return prod;
      return cleanFloat(n - prod);
    },

    AND(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const bools = collectBooleans(args, ctx);
      if (isError(bools)) return bools;
      if (bools.length === 0) return makeError(getErrorCode('ERROR'));
      for (let i = 0; i < bools.length; i++) {
        if (!bools[i]) return false;
      }
      return true;
    },

    OR(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length < 1) return makeError(getErrorCode('ERROR'));
      const bools = collectBooleans(args, ctx);
      if (isError(bools)) return bools;
      if (bools.length === 0) return makeError(getErrorCode('ERROR'));
      for (let i = 0; i < bools.length; i++) {
        if (bools[i]) return true;
      }
      return false;
    },

    NOT(args, rawCtx) {
      const ctx = normalizeCtx(rawCtx);
      if (!args || args.length !== 1) return makeError(getErrorCode('ERROR'));
      const val = evalNode(args[0], ctx);
      if (isError(val)) return val;
      const b = toBoolean(val);
      if (isError(b)) return b;
      return !b;
    },
  };

  function evalNode(node, ctx) {
    if (!node || typeof node !== 'object') {
      return makeError(getErrorCode('ERROR'));
    }

    switch (node.type) {
      case 'Number': {
        if (typeof node.value !== 'number' || !Number.isFinite(node.value)) {
          return makeError(getErrorCode('ERROR'));
        }
        return Object.is(node.value, -0) || node.value === 0 ? 0 : node.value;
      }

      case 'String':
        return typeof node.value === 'string' ? node.value : String(node.value);

      case 'Boolean':
        return Boolean(node.value);

      case 'Error':
        return makeError(node.code || getErrorCode('ERROR'));

      case 'Cell': {
        if (!MS.Utils.isValidCoord(node.row, node.col, ctx.maxRows, ctx.maxCols)) {
          return makeError(getErrorCode('ERROR'));
        }
        const cellId =
          typeof node.id === 'string' && node.id.length > 0
            ? node.id.replace(/\$/g, '').toUpperCase()
            : MS.Utils.toCellId(node.row, node.col);
        const cell = ctx.getCell(cellId);
        if (!cell) return null;
        if (cell.error) {
          return isError(cell.error) ? cell.error : makeError(cell.error);
        }
        return cell.isEmpty || cell.value === undefined ? null : cell.value;
      }

      case 'Range':
        return makeError(getErrorCode('ERROR'));

      case 'Unary': {
        const val = evalNode(node.operand, ctx);
        if (isError(val)) return val;
        const num = toNumber(val);
        if (isError(num)) return num;
        if (node.op === '+') return cleanFloat(num);
        if (node.op === '-') return cleanFloat(-num);
        return makeError(getErrorCode('ERROR'));
      }

      case 'Percent': {
        const val = evalNode(node.operand, ctx);
        if (isError(val)) return val;
        const num = toNumber(val);
        if (isError(num)) return num;
        return cleanFloat(num / 100);
      }

      case 'Binary': {
        const lv = evalNode(node.left, ctx);
        const rv = evalNode(node.right, ctx);
        const err = pickError(lv, rv);
        if (err) return err;

        const op = node.op;
        if (
          op === '+' ||
          op === '-' ||
          op === '*' ||
          op === '/' ||
          op === '^'
        ) {
          const ln = toNumber(lv);
          const rn = toNumber(rv);
          const numErr = pickError(ln, rn);
          if (numErr) return numErr;

          if (op === '+') return cleanFloat(ln + rn);
          if (op === '-') return cleanFloat(ln - rn);
          if (op === '*') return cleanFloat(ln * rn);
          if (op === '/') {
            if (rn === 0) return makeError(getErrorCode('DIV0'));
            return cleanFloat(ln / rn);
          }
          if (op === '^') {
            if (ln === 0 && rn < 0) return makeError(getErrorCode('DIV0'));
            const powRes = Math.pow(ln, rn);
            if (!Number.isFinite(powRes)) {
              return makeError(getErrorCode('ERROR'));
            }
            return cleanFloat(powRes);
          }
        }

        if (op === '&') {
          return toConcatString(lv) + toConcatString(rv);
        }

        if (
          op === '=' ||
          op === '<>' ||
          op === '!=' ||
          op === '<' ||
          op === '<=' ||
          op === '>' ||
          op === '>='
        ) {
          const cmp = compareValues(lv, rv);
          if (isError(cmp)) return cmp;
          if (op === '=') return cmp === 0;
          if (op === '<>' || op === '!=') return cmp !== 0;
          if (op === '<') return cmp < 0;
          if (op === '<=') return cmp <= 0;
          if (op === '>') return cmp > 0;
          if (op === '>=') return cmp >= 0;
        }

        return makeError(getErrorCode('ERROR'));
      }

      case 'Call': {
        const fnName =
          typeof node.name === 'string' ? node.name.toUpperCase() : '';
        if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, fnName)) {
          return makeError(getErrorCode('ERROR'));
        }
        return FUNCTIONS[fnName](node.args || [], ctx);
      }

      default:
        return makeError(getErrorCode('ERROR'));
    }
  }

  function evaluate(ast, ctx) {
    try {
      const safeCtx = normalizeCtx(ctx);
      return evalNode(ast, safeCtx);
    } catch (_) {
      return makeError(getErrorCode('ERROR'));
    }
  }

  return {
    evaluate,
    FUNCTIONS,
    cleanFloat,
  };
})();
