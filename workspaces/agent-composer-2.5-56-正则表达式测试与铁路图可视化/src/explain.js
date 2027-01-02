/**
 * Chinese plain-language breakdown from AST.
 */

export function explainAst(ast, source) {
  const lines = [];
  walkExplain(ast, source, lines, 0);
  return lines;
}

function walkExplain(node, source, lines, depth) {
  if (!node || node.type === 'Empty') return;
  const slice = (n) => source.slice(n.start, n.end);
  const indent = depth;
  const push = (text, n) =>
    lines.push({ text, start: n.start, end: n.end, id: `${n.start}-${n.end}`, indent });

  switch (node.type) {
    case 'Literal':
      push(`匹配字面量「${node.value}」`, node);
      break;
    case 'Dot':
      push('匹配除换行外任意单个字符（.）', node);
      break;
    case 'Anchor':
      push(node.value === '^' ? '断言：文本/行起始位置（^）' : '断言：文本/行结束位置（$）', node);
      break;
    case 'Escape':
      push(escapeExplain(node), node);
      break;
    case 'CharClass':
      push(
        node.negated
          ? `否定字符类，匹配不在集合内的字符：${slice(node)}`
          : `字符类，匹配集合内任一字符：${slice(node)}`,
        node
      );
      break;
    case 'Alternation':
      push(`分支：以下 ${node.branches.length} 条路径择一匹配`, node);
      node.branches.forEach((b, i) => {
        lines.push({
          text: `  分支 ${i + 1}：${summarize(b, source)}`,
          start: b.start,
          end: b.end,
          id: `alt-${i}-${b.start}`,
          indent: indent + 1,
        });
        walkExplain(b, source, lines, depth + 2);
      });
      return;
    case 'Sequence':
      node.items.forEach((it) => walkExplain(it, source, lines, depth));
      return;
    case 'Quantifier': {
      const q = quantText(node);
      push(`量词 ${q}，作用于：${summarize(node.child, source)}`, node);
      walkExplain(node.child, source, lines, depth + 1);
      return;
    }
    case 'Group':
      push(
        node.name
          ? `命名捕获组 (?<${node.name}>…)，组号 #${node.index}`
          : `捕获组 #${node.index}，子表达式会被记住`,
        node
      );
      walkExplain(node.child, source, lines, depth + 1);
      return;
    case 'NonCaptureGroup':
      push('非捕获分组 (?:…)，仅分组不计入捕获', node);
      walkExplain(node.child, source, lines, depth + 1);
      return;
    default:
      push(slice(node), node);
  }
}

function quantText(node) {
  const g = node.greedy ? '贪婪' : '非贪婪';
  if (node.min === 0 && node.max === null) return `*（0 次或多次，${g}）`;
  if (node.min === 1 && node.max === null) return `+（1 次或多次，${g}）`;
  if (node.min === 0 && node.max === 1) return `?（0 或 1 次，${g}）`;
  if (node.max === null) return `{${node.min},}（至少 ${node.min} 次，${g}）`;
  if (node.min === node.max) return `{${node.min}}（恰好 ${node.min} 次）`;
  return `{${node.min},${node.max}}（${node.min}～${node.max} 次，${g}）`;
}

function escapeExplain(node) {
  const m = {
    '\\d': '转义 \\d：匹配数字',
    '\\w': '转义 \\w：匹配单词字符',
    '\\s': '转义 \\s：匹配空白',
    '\\b': '转义 \\b：单词边界',
  };
  return m[node.value] || `转义序列 ${node.value}`;
}

function summarize(node, source) {
  if (!node) return '';
  const s = source.slice(node.start, node.end);
  return s.length > 24 ? s.slice(0, 21) + '…' : s;
}