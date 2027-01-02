/**
 * Safe regex compilation and match enumeration for UI.
 */

export function tryCompile(pattern, flags) {
  try {
    const re = new RegExp(pattern, flags);
    return { re, error: null };
  } catch (e) {
    return { re: null, error: e.message };
  }
}

export function findAllMatches(re, text) {
  const matches = [];
  if (!re) return matches;
  if (re.global) {
    let m;
    const copy = new RegExp(re.source, re.flags);
    while ((m = copy.exec(text)) !== null) {
      matches.push(formatMatch(m, text));
      if (m[0].length === 0) copy.lastIndex++;
    }
  } else {
    const m = re.exec(text);
    if (m) matches.push(formatMatch(m, text));
  }
  return matches;
}

function formatMatch(m, text) {
  const groups = [];
  for (let i = 1; i < m.length; i++) {
    if (m[i] !== undefined) groups.push({ index: i, value: m[i] });
  }
  if (m.groups) {
    for (const [name, value] of Object.entries(m.groups)) {
      groups.push({ index: name, value, named: true });
    }
  }
  return {
    index: m.index,
    end: m.index + m[0].length,
    text: m[0],
    groups,
  };
}

export function applyReplace(re, text, replacement) {
  if (!re) return { result: text, error: '无效正则' };
  try {
    return { result: text.replace(re, replacement), error: null };
  } catch (e) {
    return { result: text, error: e.message };
  }
}

export const PRESETS = [
  {
    id: 'url',
    name: 'HTTP/HTTPS URL',
    pattern: 'https?:\\/\\/(?:www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b(?:[-a-zA-Z0-9()@:%_\\+.~#?&\\/=]*)',
    flags: 'g',
    sample: '访问 https://example.com/path?q=1 或 http://foo.cn 测试。\n无效：ftp://x.com',
  },
  {
    id: 'email',
    name: '电子邮箱',
    pattern: '[a-zA-Z0-9._%\\+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}',
    flags: 'g',
    sample: '联系 a@b.co 或 bad@ 不是邮箱。',
  },
  {
    id: 'mobile',
    name: '中国大陆手机号',
    pattern: '1[3-9]\\d{9}',
    flags: 'g',
    sample: '13812345678 与 19900001111 有效，12345 无效。',
  },
  {
    id: 'iso',
    name: 'ISO 日期时间',
    pattern: '(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})[T ](?<hour>\\d{2}):(?<min>\\d{2}):(?<sec>\\d{2})',
    flags: 'g',
    sample: '时刻 2024-06-01T12:30:45 符合 ISO。',
  },
  {
    id: 'password',
    name: '强密码规则',
    pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{8,}$',
    flags: '',
    sample: 'Abcdef1!\nweak1',
  },
  {
    id: 'html',
    name: 'HTML 标签',
    pattern: '<\\/?[a-zA-Z][a-zA-Z0-9]*\\b[^>]*>',
    flags: 'g',
    sample: '<div class="x">hi</div> <br/>',
  },
];

export const DEFAULT_PRESET_ID = 'url';