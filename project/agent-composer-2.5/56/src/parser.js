/**
 * Lightweight recursive-descent regex parser → AST (no external deps).
 * Supports: literals, char classes, escapes (\d \w \s \b), ., |, (), (?:),
 * ^ $, quantifiers * + ? {m,n} with optional non-greedy ?.
 */

export function parseRegex(source) {
  const p = new Parser(source);
  const ast = p.parsePattern();
  if (!p.eof()) {
    throw new ParseError(`Unexpected character '${p.peek()}' at index ${p.index}`, p.index);
  }
  return { ast, source };
}

export class ParseError extends Error {
  constructor(message, index) {
    super(message);
    this.name = 'ParseError';
    this.index = index;
  }
}

class Parser {
  constructor(source) {
    this.source = source;
    this.index = 0;
    this.groupCounter = 0;
  }

  eof() {
    return this.index >= this.source.length;
  }

  peek() {
    return this.source[this.index];
  }

  advance() {
    return this.source[this.index++];
  }

  parsePattern() {
    return this.parseAlternation();
  }

  parseAlternation() {
    const left = this.parseSequence();
    if (this.peek() !== '|') {
      return left;
    }
    const branches = [left];
    while (this.peek() === '|') {
      this.advance();
      if (this.peek() === '|' || this.peek() === ')' || this.eof()) {
        throw new ParseError('Empty alternation branch', this.index);
      }
      branches.push(this.parseSequence());
    }
    return { type: 'Alternation', branches, start: left.start, end: branches[branches.length - 1].end };
  }

  parseSequence() {
    const start = this.index;
    const items = [];
    while (!this.eof() && this.peek() !== '|' && this.peek() !== ')') {
      items.push(this.parseQuantified());
    }
    if (items.length === 0) {
      return { type: 'Empty', start, end: start };
    }
    if (items.length === 1) return items[0];
    return { type: 'Sequence', items, start, end: items[items.length - 1].end };
  }

  parseQuantified() {
    const atom = this.parseAtom();
    if (this.eof() || this.peek() === '|' || this.peek() === ')') {
      return atom;
    }
    const q = this.parseQuantifier();
    if (!q) return atom;
    return {
      type: 'Quantifier',
      child: atom,
      min: q.min,
      max: q.max,
      greedy: q.greedy,
      start: atom.start,
      end: q.end,
    };
  }

  parseQuantifier() {
    const start = this.index;
    const c = this.peek();
    let min, max;
    if (c === '*') {
      this.advance();
      min = 0;
      max = null;
    } else if (c === '+') {
      this.advance();
      min = 1;
      max = null;
    } else if (c === '?') {
      this.advance();
      min = 0;
      max = 1;
    } else if (c === '{') {
      this.advance();
      ({ min, max } = this.parseBraceQuantifier());
    } else {
      return null;
    }
    let greedy = true;
    let end = this.index;
    if (this.peek() === '?' && c !== '?') {
      this.advance();
      greedy = false;
      end = this.index;
    }
    return { min, max, greedy, start, end };
  }

  parseBraceQuantifier() {
    const start = this.index;
    let minStr = '';
    while (/\d/.test(this.peek())) minStr += this.advance();
    if (!minStr) throw new ParseError('Invalid quantifier {m,n}', start);
    let min = parseInt(minStr, 10);
    let max = min;
    if (this.peek() === ',') {
      this.advance();
      if (this.peek() === '}') {
        max = null;
      } else {
        let maxStr = '';
        while (/\d/.test(this.peek())) maxStr += this.advance();
        if (!maxStr) throw new ParseError('Invalid quantifier {m,n}', this.index);
        max = parseInt(maxStr, 10);
      }
    }
    if (this.peek() !== '}') throw new ParseError('Unclosed quantifier brace', this.index);
    this.advance();
    if (max !== null && max < min) throw new ParseError('Quantifier min exceeds max', start);
    return { min, max };
  }

  parseAtom() {
    const start = this.index;
    const c = this.peek();
    if (c === '(') return this.parseGroup();
    if (c === '[') return this.parseCharClass();
    if (c === '.') {
      this.advance();
      return { type: 'Dot', start, end: this.index };
    }
    if (c === '^' || c === '$') {
      this.advance();
      return { type: 'Anchor', value: c, start, end: this.index };
    }
    if (c === '\\') return this.parseEscape();
    if (c === '|' || c === ')' || c === undefined) {
      throw new ParseError('Expected atom', this.index);
    }
    return this.parseLiteral();
  }

  parseGroup() {
    const start = this.index;
    this.advance(); // (
    if (this.peek() === '?') {
      this.advance();
      if (this.peek() === ':') {
        this.advance();
        const inner = this.parseAlternation();
        if (this.peek() !== ')') throw new ParseError('Unclosed non-capturing group', this.index);
        this.advance();
        return { type: 'NonCaptureGroup', child: inner, start, end: this.index };
      }
      if (this.peek() === '<') {
        return this.parseNamedGroup(start);
      }
      throw new ParseError('Unsupported group extension', this.index);
    }
    this.groupCounter += 1;
    const groupIndex = this.groupCounter;
    const inner = this.parseAlternation();
    if (this.peek() !== ')') throw new ParseError('Unclosed capturing group', this.index);
    this.advance();
    return {
      type: 'Group',
      index: groupIndex,
      child: inner,
      start,
      end: this.index,
    };
  }

  parseNamedGroup(start) {
    this.advance(); // <
    let name = '';
    while (this.peek() && this.peek() !== '>' && this.peek() !== ')') {
      const ch = this.advance();
      if (!/[\w$]/.test(ch)) throw new ParseError('Invalid named capture name', this.index);
      name += ch;
    }
    if (this.peek() !== '>') throw new ParseError('Unclosed named capture', this.index);
    this.advance();
    this.groupCounter += 1;
    const groupIndex = this.groupCounter;
    const inner = this.parseAlternation();
    if (this.peek() !== ')') throw new ParseError('Unclosed named group', this.index);
    this.advance();
    return {
      type: 'Group',
      index: groupIndex,
      name,
      child: inner,
      start,
      end: this.index,
    };
  }

  parseCharClass() {
    const start = this.index;
    this.advance(); // [
    let negated = false;
    if (this.peek() === '^') {
      negated = true;
      this.advance();
    }
    const ranges = [];
    while (this.peek() !== ']' && !this.eof()) {
      if (this.peek() === '\\') {
        ranges.push({ kind: 'escape', value: this.readEscapeChar() });
        continue;
      }
      const from = this.advance();
      if (this.peek() === '-' && this.source[this.index + 1] !== ']') {
        this.advance();
        const to = this.advance();
        ranges.push({ kind: 'range', from, to });
      } else {
        ranges.push({ kind: 'char', value: from });
      }
    }
    if (this.peek() !== ']') throw new ParseError('Unclosed character class', start);
    this.advance();
    return { type: 'CharClass', negated, ranges, start, end: this.index };
  }

  parseEscape() {
    const start = this.index;
    this.advance();
    if (this.eof()) throw new ParseError('Incomplete escape', start);
    const c = this.advance();
    const shorthands = ['d', 'D', 'w', 'W', 's', 'S', 'b', 'B'];
    if (shorthands.includes(c)) {
      return { type: 'Escape', value: '\\' + c, kind: 'shorthand', start, end: this.index };
    }
    return { type: 'Escape', value: '\\' + c, kind: 'char', start, end: this.index };
  }

  readEscapeChar() {
    this.advance();
    if (this.eof()) throw new ParseError('Incomplete escape in class', this.index);
    return this.advance();
  }

  parseLiteral() {
    const start = this.index;
    let value = '';
    const c = this.advance();
    value += c;
    return { type: 'Literal', value, start, end: this.index };
  }
}

/** Collect capture group metadata from AST */
export function collectGroups(ast) {
  const groups = [];
  walk(ast, (node) => {
    if (node.type === 'Group') {
      groups.push({ index: node.index, name: node.name || null, start: node.start, end: node.end });
    }
  });
  return groups;
}

function walk(node, fn) {
  if (!node) return;
  fn(node);
  switch (node.type) {
    case 'Alternation':
      node.branches.forEach((b) => walk(b, fn));
      break;
    case 'Sequence':
      node.items.forEach((i) => walk(i, fn));
      break;
    case 'Quantifier':
      walk(node.child, fn);
      break;
    case 'Group':
    case 'NonCaptureGroup':
      walk(node.child, fn);
      break;
    default:
      break;
  }
}