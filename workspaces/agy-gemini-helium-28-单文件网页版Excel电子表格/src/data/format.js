(function (root) {
  'use strict';

  const MS = (root.MiniSheet = root.MiniSheet || {});

  const NUMBER_BODY_RE = /^(?:\d{1,3}(?:,\d{3})+(?:\.\d*)?|\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const PERCENT_RE = /^([+-]?)(\S+?)\s*%$/;
  const CURRENCY_PREFIX_RE = /^([+-]?)\s*[¥￥$€£]\s*(\S+)$/;
  const CURRENCY_SIGN_AFTER_RE = /^[¥￥$€£]\s*([+-])\s*(\S+)$/;
  const PLAIN_NUMBER_RE = /^([+-]?)(.+)$/;

  function normalizeZero(num) {
    return num === 0 ? 0 : num;
  }

  function addThousandsSeparators(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function cleanFloatNoise(num) {
    if (!Number.isFinite(num)) return num;
    if (num === 0) return 0;
    if (Number.isSafeInteger(num)) return num;
    const abs = Math.abs(num);
    if (abs >= 1e-10 && abs < 1e12) {
      const rounded = Number(num.toPrecision(12));
      if (Number.isFinite(rounded) && Math.abs(rounded - num) <= abs * 1e-13) {
        return normalizeZero(rounded);
      }
    }
    return normalizeZero(num);
  }

  function formatFixedAbs(value, decimals) {
    const abs = Math.abs(value);
    if (abs >= 1e21) {
      return abs.toFixed(decimals);
    }
    const factor = Math.pow(10, decimals);
    if (abs * factor < 1e12) {
      const rounded = Math.round(cleanFloatNoise(abs * factor)) / factor;
      return rounded.toFixed(decimals);
    }
    return abs.toFixed(decimals);
  }

  function parseNumericParts(sign, body) {
    if (!NUMBER_BODY_RE.test(body)) return null;
    const num = Number(sign + body.replace(/,/g, ''));
    if (!Number.isFinite(num)) return null;
    return normalizeZero(num);
  }

  function parseUserInput(raw) {
    if (raw === null || raw === undefined || raw === '') {
      return { value: null, type: 'empty', suggestedFormat: null };
    }
    if (typeof raw === 'boolean') {
      return { value: raw, type: 'bool', suggestedFormat: null };
    }
    if (typeof raw === 'number') {
      if (Number.isFinite(raw)) {
        return {
          value: normalizeZero(cleanFloatNoise(raw)),
          type: 'number',
          suggestedFormat: null,
        };
      }
      return { value: String(raw), type: 'string', suggestedFormat: null };
    }

    const str = String(raw);
    if (str === '') {
      return { value: null, type: 'empty', suggestedFormat: null };
    }

    if (str[0] === "'") {
      return { value: str.slice(1), type: 'string', suggestedFormat: null };
    }

    const trimmed = str.trim();
    if (trimmed === '') {
      return { value: str, type: 'string', suggestedFormat: null };
    }

    const upper = trimmed.toUpperCase();
    if (upper === 'TRUE') {
      return { value: true, type: 'bool', suggestedFormat: null };
    }
    if (upper === 'FALSE') {
      return { value: false, type: 'bool', suggestedFormat: null };
    }

    const percentMatch = PERCENT_RE.exec(trimmed);
    if (percentMatch) {
      const num = parseNumericParts(percentMatch[1], percentMatch[2]);
      if (num !== null) {
        return {
          value: normalizeZero(cleanFloatNoise(num / 100)),
          type: 'number',
          suggestedFormat: 'percent',
        };
      }
      return { value: str, type: 'string', suggestedFormat: null };
    }

    const currencyMatch =
      CURRENCY_SIGN_AFTER_RE.exec(trimmed) || CURRENCY_PREFIX_RE.exec(trimmed);
    if (currencyMatch) {
      const num = parseNumericParts(currencyMatch[1], currencyMatch[2]);
      if (num !== null) {
        return {
          value: normalizeZero(cleanFloatNoise(num)),
          type: 'number',
          suggestedFormat: 'currency',
        };
      }
      return { value: str, type: 'string', suggestedFormat: null };
    }

    const plainMatch = PLAIN_NUMBER_RE.exec(trimmed);
    if (plainMatch) {
      const num = parseNumericParts(plainMatch[1], plainMatch[2]);
      if (num !== null) {
        return {
          value: normalizeZero(cleanFloatNoise(num)),
          type: 'number',
          suggestedFormat: null,
        };
      }
    }

    return { value: str, type: 'string', suggestedFormat: null };
  }

  function formatValue(value, formatType) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (typeof value === 'string') return value;

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return '#ERROR!';
      const fmt = formatType || 'general';

      if (fmt === 'currency') {
        const fixed = formatFixedAbs(value, 2);
        if (/[eE]/.test(fixed)) {
          return (value < 0 ? '-' : '') + '¥' + fixed;
        }
        const isZero = /^0\.00$/.test(fixed);
        const sign = value < 0 && !isZero ? '-' : '';
        const dotIdx = fixed.indexOf('.');
        const intPart = addThousandsSeparators(
          dotIdx === -1 ? fixed : fixed.slice(0, dotIdx)
        );
        const fracPart = dotIdx === -1 ? '' : fixed.slice(dotIdx);
        return sign + '¥' + intPart + fracPart;
      }

      if (fmt === 'percent') {
        const scaled = cleanFloatNoise(value * 100);
        if (!Number.isFinite(scaled)) return '#ERROR!';
        const fixed = formatFixedAbs(scaled, 1);
        const isZero = /^0\.0$/.test(fixed);
        const sign = scaled < 0 && !isZero ? '-' : '';
        return sign + fixed + '%';
      }

      return String(cleanFloatNoise(value));
    }

    return String(value);
  }

  function formatNumberForCsv(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return String(value);
      return String(cleanFloatNoise(value));
    }
    return String(value);
  }

  function formatStatValue(value) {
    if (value === null || value === undefined) return '';
    if (typeof value !== 'number') return String(value);
    if (!Number.isFinite(value)) return '#ERROR!';
    const fixed = formatFixedAbs(value, 2);
    if (/[eE]/.test(fixed)) {
      return (value < 0 ? '-' : '') + fixed;
    }
    const dotIdx = fixed.indexOf('.');
    const rawInt = dotIdx === -1 ? fixed : fixed.slice(0, dotIdx);
    const rawFrac =
      dotIdx === -1 ? '' : fixed.slice(dotIdx + 1).replace(/0+$/, '');
    const isZero = rawInt === '0' && rawFrac === '';
    const sign = value < 0 && !isZero ? '-' : '';
    const intPart = addThousandsSeparators(rawInt);
    return sign + intPart + (rawFrac ? '.' + rawFrac : '');
  }

  MS.format = {
    parseUserInput,
    cleanFloatNoise,
    formatValue,
    formatNumberForCsv,
    formatStatValue,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MS.format;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
