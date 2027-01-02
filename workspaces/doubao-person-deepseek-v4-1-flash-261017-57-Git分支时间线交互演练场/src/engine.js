/* ============================================================================
 * GitGraph Playground · 核心引擎（阶段一）
 * 真实的内存 Git DAG 状态机：提交对象库 / 分支 / 标签 / HEAD（附着 & 游离）
 * 纯原生 JS，无任何 DOM 依赖，可同时在浏览器与 Node 中运行。
 * ========================================================================== */
(function (root) {
  'use strict';

  const GG = (root.GG = root.GG || {});

  const HEX = '0123456789abcdef';
  const SHORT_HASH_RE = /^[0-9a-fA-F]{4,7}$/;
  const MAX_HISTORY = 200;

  /* ------------------------------- 基础工具 ------------------------------- */

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function formatDateTime(ts) {
    const d = new Date(ts);
    return (
      d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    );
  }

  /** 行输出构造器：type ∈ success | info | warn | error | muted | accent | list */
  function L(type, text) {
    return { type: type, text: text };
  }

  function okResult(lines, extra) {
    const res = { ok: true, changed: true, lines: lines };
    if (extra) {
      for (const k of Object.keys(extra)) res[k] = extra[k];
    }
    return res;
  }

  function errorResult(text) {
    return { ok: false, changed: false, lines: [L('error', text)] };
  }

  /* ------------------------------- 仓库结构 ------------------------------- */

  function createEmptyRepo() {
    return {
      commits: {},   // hash -> { hash, message, parents:[], timestamp, seq, branch, sourceHash, revertOf }
      branches: {},  // name -> hash
      tags: {},      // name -> hash
      head: { type: 'branch', name: 'main' }, // 或 { type: 'detached', hash }
      nextSeq: 0,
      nonce: 0,
      clock: 0
    };
  }

  function mixHash(seed) {
    let h1 = 0x811c9dc5 >>> 0;
    let h2 = (0x9e3779b9 ^ seed.length) >>> 0;
    for (let i = 0; i < seed.length; i++) {
      const c = seed.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
      h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
    }
    let state = ((h1 ^ h2) >>> 0) || 0x1234567;
    let out = '';
    for (let i = 0; i < 7; i++) {
      state ^= state << 13; state >>>= 0;
      state ^= state >>> 17;
      state ^= state << 5; state >>>= 0;
      out += HEX[(state + i * 5 + h2) % 16];
    }
    return out;
  }

  function generateHash(repo, seed) {
    let hash;
    let guard = 0;
    do {
      hash = mixHash(seed + '#' + (repo.nonce++));
      guard++;
    } while (repo.commits[hash] && guard < 10000);
    return hash;
  }

  /**
   * 在仓库中写入一个提交对象。timestamp 由调用方保证单调递增。
   * branch: 产生该提交时 HEAD 所附着的分支名；游离 HEAD / 无分支时为 null。
   */
  function createCommitRecord(repo, data, timestamp) {
    const seq = repo.nextSeq++;
    const parents = (data.parents || []).slice();
    const branch = data.branch || null;
    const sourceHash = data.sourceHash || null;
    const revertOf = data.revertOf || null;
    const seed = [
      data.message, parents.join(','), timestamp, seq, branch || '', sourceHash || ''
    ].join('|');
    const hash = generateHash(repo, seed);
    const commit = {
      hash: hash,
      message: data.message,
      parents: parents,
      timestamp: timestamp,
      seq: seq,
      branch: branch,
      sourceHash: sourceHash,
      revertOf: revertOf
    };
    repo.commits[hash] = commit;
    if (timestamp > (repo.clock || 0)) repo.clock = timestamp;
    return commit;
  }

  /**
   * 用便于书写/测试的符号化描述构建仓库。
   * spec = {
   *   baseTime?: number,
   *   commits: [{ key, message, parents: [key], branch?: string|null, sourceHash?: key, timestamp?: number }],
   *   branches?: { name: key }, tags?: { name: key },
   *   head?: { branch: name } | { detached: key }
   * }
   * 返回 { repo, map: { key -> hash } }。
   */
  function buildRepoFromSpec(spec) {
    const repo = createEmptyRepo();
    const map = {};
    const baseTime = spec.baseTime != null ? spec.baseTime : Date.UTC(2026, 11, 18, 1, 0, 0);
    const list = spec.commits || [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const parents = (item.parents || []).map(function (k) {
        if (!has(map, k)) throw new Error('buildRepoFromSpec: 未知的父提交 key: ' + k);
        return map[k];
      });
      let branch;
      if (item.branch !== undefined) branch = item.branch;
      else if (parents.length) branch = repo.commits[parents[0]].branch;
      else if (spec.branches && has(spec.branches, 'main')) branch = 'main';
      else if (spec.head && spec.head.branch) branch = spec.head.branch;
      else if (spec.branches) branch = Object.keys(spec.branches)[0] || null;
      else branch = null;
      const ts = item.timestamp != null ? item.timestamp : baseTime + i * 3600 * 1000;
      const sourceHash = item.sourceHash && map[item.sourceHash] ? map[item.sourceHash] : null;
      const c = createCommitRecord(
        repo,
        { message: item.message, parents: parents, branch: branch, sourceHash: sourceHash },
        ts
      );
      map[item.key] = c.hash;
    }
    repo.nextSeq = list.length;
    const clock = Object.values(repo.commits).reduce(function (m, c) {
      return Math.max(m, c.timestamp);
    }, 0);
    repo.clock = clock;
    for (const name of Object.keys(spec.branches || {})) {
      const key = spec.branches[name];
      if (!has(map, key)) throw new Error('buildRepoFromSpec: 未知的分支 key: ' + key);
      repo.branches[name] = map[key];
    }
    for (const name of Object.keys(spec.tags || {})) {
      const key = spec.tags[name];
      if (!has(map, key)) throw new Error('buildRepoFromSpec: 未知的标签 key: ' + key);
      repo.tags[name] = map[key];
    }
    if (spec.head) {
      if (spec.head.branch) repo.head = { type: 'branch', name: spec.head.branch };
      else if (spec.head.detached) repo.head = { type: 'detached', hash: map[spec.head.detached] };
    }
    return { repo: repo, map: map };
  }

  /* ------------------------------ HEAD / 引用 ------------------------------ */

  function getHeadInfo(repo) {
    if (repo.head && repo.head.type === 'branch') {
      return {
        attached: true,
        branch: repo.head.name,
        hash: has(repo.branches, repo.head.name) ? repo.branches[repo.head.name] : null
      };
    }
    return {
      attached: false,
      branch: null,
      hash: repo.head && repo.head.type === 'detached' ? repo.head.hash : null
    };
  }

  function getHeadHash(repo) {
    return getHeadInfo(repo).hash;
  }

  /**
   * 解析引用：HEAD/@、本地分支、标签、4~7 位短哈希前缀，以及后缀
   * ~N（沿第一父提交走 N 步）、^N（第 N 个父提交，^ 等价于 ^1）。
   */
  function resolveRef(repo, rawRef) {
    const ref = String(rawRef == null ? '' : rawRef).trim();
    if (!ref) return { ok: false, error: '缺少引用名称' };
    const m = ref.match(/^([^~^]+)((?:[~^][0-9]*)*)$/);
    if (!m) return { ok: false, error: '无法解析引用 "' + ref + '"' };
    const base = m[1];
    const suffix = m[2];
    let hash = null;
    let source = null;

    if (base === 'HEAD' || base === '@') {
      hash = getHeadHash(repo);
      if (!hash) return { ok: false, error: 'HEAD 还没有指向任何提交' };
      source = 'head';
    } else if (has(repo.branches, base)) {
      hash = repo.branches[base];
      source = 'branch';
    } else if (has(repo.tags, base)) {
      hash = repo.tags[base];
      source = 'tag';
    } else if (SHORT_HASH_RE.test(base)) {
      const low = base.toLowerCase();
      const matches = Object.keys(repo.commits).filter(function (h) { return h.indexOf(low) === 0; });
      if (matches.length === 1) {
        hash = matches[0];
        source = 'hash';
      } else if (matches.length > 1) {
        return { ok: false, error: '引用 "' + base + '" 不唯一（同时匹配 ' + matches.join('、') + '），请多输入几位' };
      } else {
        return { ok: false, error: '未知的引用: ' + ref };
      }
    } else {
      return { ok: false, error: '未知的引用: ' + ref };
    }

    if (suffix) {
      const re = /([~^])([0-9]*)/g;
      let sm;
      while ((sm = re.exec(suffix))) {
        const op = sm[1];
        const n = sm[2] === '' ? 1 : parseInt(sm[2], 10);
        if (op === '~') {
          for (let k = 0; k < n; k++) {
            const c = repo.commits[hash];
            if (!c || c.parents.length === 0) {
              return { ok: false, error: '无法解析 "' + ref + '"：提交 ' + hash + ' 没有更多父提交' };
            }
            hash = c.parents[0];
          }
        } else {
          if (n > 0) {
            const c = repo.commits[hash];
            if (!c || c.parents.length < n) {
              return { ok: false, error: '无法解析 "' + ref + '"：提交 ' + hash + ' 没有第 ' + n + ' 个父提交' };
            }
            hash = c.parents[n - 1];
          }
        }
      }
      source = 'revision';
    }
    return { ok: true, hash: hash, source: source, name: ref };
  }

  /** ancestorHash 是否为 descendantHash 的祖先（含自身） */
  function isAncestor(repo, ancestorHash, descendantHash) {
    if (!ancestorHash || !descendantHash) return false;
    if (ancestorHash === descendantHash) return true;
    const stack = [descendantHash];
    const seen = new Set();
    while (stack.length) {
      const h = stack.pop();
      if (h === ancestorHash) return true;
      if (seen.has(h)) continue;
      seen.add(h);
      const c = repo.commits[h];
      if (c) {
        for (const p of c.parents) {
          if (!seen.has(p)) stack.push(p);
        }
      }
    }
    return false;
  }

  /** 从所有分支、标签与 HEAD 出发可达的提交集合（不可达者即“悬空历史”，UI 灰显） */
  function getReachable(repo) {
    const set = new Set();
    const stack = [];
    function add(h) {
      if (h && !set.has(h)) {
        set.add(h);
        stack.push(h);
      }
    }
    for (const h of Object.values(repo.branches)) add(h);
    for (const h of Object.values(repo.tags)) add(h);
    if (repo.head && repo.head.type === 'detached') add(repo.head.hash);
    else if (repo.head && repo.head.type === 'branch') add(repo.branches[repo.head.name]);
    while (stack.length) {
      const c = repo.commits[stack.pop()];
      if (c) for (const p of c.parents) add(p);
    }
    return set;
  }

  /** 收集从 headHash 出发、不属于 baseHash 祖先闭包的提交，按 seq 从旧到新排序 */
  function collectCommitsForRebase(repo, headHash, baseHash) {
    const baseSet = new Set();
    const stack = [baseHash];
    while (stack.length) {
      const h = stack.pop();
      if (!h || baseSet.has(h)) continue;
      baseSet.add(h);
      const c = repo.commits[h];
      if (c) for (const p of c.parents) stack.push(p);
    }
    const seen = new Set();
    const picked = [];
    (function dfs(h) {
      if (!h || baseSet.has(h) || seen.has(h)) return;
      seen.add(h);
      const c = repo.commits[h];
      if (!c) return;
      for (const p of c.parents) dfs(p);
      picked.push(c);
    })(headHash);
    picked.sort(function (a, b) { return a.seq - b.seq; });
    return picked;
  }

  function validateRefName(name, kind) {
    if (!name) return '名称不能为空';
    if (/\s/.test(name)) return '名称不能包含空格';
    if (name === 'HEAD' || name === '@') return '不能使用保留名称 ' + name;
    if (/[\x00-\x1f\x7f~^:?*\[\\]/.test(name)) return '名称包含非法字符（~ ^ : ? * [ \\ 等）';
    if (name.charAt(0) === '-') return '名称不能以 - 开头';
    if (name.charAt(0) === '/' || name.charAt(name.length - 1) === '/' || name.charAt(name.length - 1) === '.') {
      return '名称格式不合法';
    }
    if (name.indexOf('..') !== -1 || name.indexOf('//') !== -1 || name.indexOf('@{') !== -1) {
      return '名称格式不合法';
    }
    if (/\.lock$/.test(name)) return '名称不能以 .lock 结尾';
    return null;
  }

  /* ------------------------------ 命令分词器 ------------------------------ */

  function tokenize(raw) {
    const tokens = [];
    let cur = '';
    let quote = null;
    let had = false;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (quote) {
        if (ch === quote) quote = null;
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        had = true;
      } else if (/\s/.test(ch)) {
        if (cur.length || had) {
          tokens.push(cur);
          cur = '';
          had = false;
        }
      } else {
        cur += ch;
      }
    }
    if (quote) return { error: '引号未闭合：请检查提交信息中的引号是否成对' };
    if (cur.length || had) tokens.push(cur);
    return { tokens: tokens };
  }

  /* ------------------------------ 各子命令实现 ------------------------------ */

  function cmdCommit(repo, args, engine) {
    let message = null;
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-m' || a === '--message') {
        if (i + 1 >= args.length) return errorResult('参数 -m 后面需要提交信息，例如 git commit -m "feat: 新增功能"');
        message = args.slice(i + 1).join(' ');
        break;
      } else if (a.indexOf('--message=') === 0) {
        message = a.slice('--message='.length);
        break;
      } else if (a.indexOf('-m') === 0 && a.length > 2) {
        message = a.slice(2);
        break;
      } else {
        return errorResult('commit 暂不支持参数 "' + a + '"（可用：-m "提交说明"；不写 -m 会自动生成说明）');
      }
    }
    if (message === null) {
      message = 'chore: 自动提交 #' + (Object.keys(repo.commits).length + 1);
    } else {
      message = message.trim();
      if (!message) return errorResult('提交信息不能为空');
    }
    const head = getHeadInfo(repo);
    if (!head.hash) return errorResult('当前仓库还没有任何提交，无法 commit');
    const commit = createCommitRecord(
      repo,
      {
        message: message,
        parents: [head.hash],
        branch: head.attached ? head.branch : null
      },
      engine.nextTimestamp(repo)
    );
    if (head.attached) repo.branches[head.branch] = commit.hash;
    else repo.head.hash = commit.hash;

    const lines = [];
    lines.push(L('success', '[' + (head.attached ? head.branch : '游离 HEAD') + ' ' + commit.hash + '] ' + message));
    lines.push(L('muted', '父提交：' + head.hash + ' · 时间：' + formatDateTime(commit.timestamp)));
    if (!head.attached) {
      lines.push(L('warn', '游离 HEAD 已前移到新提交：没有分支指针随之移动（可用 git branch <名称> 把它保存成分支）。'));
    }
    return okResult(lines, { kind: 'commit', commit: commit.hash });
  }

  function cmdBranch(repo, args) {
    const lines = [];
    const listOnly = args.length === 0 ||
      (args.length === 1 && (args[0] === '-a' || args[0] === '--all' || args[0] === '--list' || args[0] === '-l'));
    if (listOnly) {
      const names = Object.keys(repo.branches);
      const cur = repo.head.type === 'branch' ? repo.head.name : null;
      if (!names.length) lines.push(L('muted', '（还没有本地分支）'));
      for (const name of names) {
        const h = repo.branches[name];
        const c = repo.commits[h];
        const isCur = name === cur;
        lines.push(L(isCur ? 'accent' : 'info',
          (isCur ? '* ' : '  ') + name + ' → ' + h + '  ' + (c ? c.message : '')));
      }
      if (repo.head.type === 'detached') {
        lines.push(L('warn', '* （HEAD 游离于 ' + repo.head.hash + '，不在任何分支上）'));
      } else if (cur) {
        lines.push(L('muted', '* 表示当前所在分支（HEAD ➤ ' + cur + '）'));
      }
      return { ok: true, changed: false, lines: lines };
    }

    const opt = args[0];
    if (opt === '-d' || opt === '--delete' || opt === '-D') {
      const force = opt === '-D';
      const name = args[1];
      if (!name) return errorResult('git branch ' + opt + ' 需要分支名称，例如 git branch ' + opt + ' feature');
      if (!has(repo.branches, name)) return errorResult('分支 "' + name + '" 不存在');
      if (repo.head.type === 'branch' && repo.head.name === name) {
        return errorResult('无法删除当前所在的分支 "' + name + '"，请先切换到其他分支');
      }
      const tip = repo.branches[name];
      const headHash = getHeadHash(repo);
      if (!force && !isAncestor(repo, tip, headHash)) {
        return errorResult('分支 "' + name + '" 尚未合并到当前 HEAD，无法用 -d 安全删除；如确认丢弃请用 git branch -D ' + name);
      }
      delete repo.branches[name];
      lines.push(L('success', '已删除分支 ' + name + '（原指向 ' + tip + (force ? '，强制删除' : '') + '）'));
      lines.push(L('muted', '若没有其他分支或标签引用它的提交，这些提交会在图中灰显为悬空历史。'));
      return okResult(lines, { kind: 'branch-delete' });
    }

    if (opt === '-f' || opt === '--force') {
      const name = args[1];
      if (!name) return errorResult('git branch -f 需要分支名称和目标提交，例如 git branch -f feature HEAD~1');
      const nameErr = validateRefName(name, 'branch');
      if (nameErr) return errorResult('分支名不合法：' + nameErr);
      if (repo.head.type === 'branch' && repo.head.name === name) {
        return errorResult('无法强制移动当前所在的分支 "' + name + '"');
      }
      const targetStr = args[2] || 'HEAD';
      const r = resolveRef(repo, targetStr);
      if (!r.ok) return errorResult(r.error);
      const existed = has(repo.branches, name);
      const oldHash = repo.branches[name];
      if (existed && oldHash === r.hash) {
        lines.push(L('info', '分支 ' + name + ' 已经指向 ' + r.hash + '，无需移动'));
        return { ok: true, changed: false, lines: lines };
      }
      repo.branches[name] = r.hash;
      lines.push(L('success', existed
        ? '已将分支 ' + name + ' 从 ' + oldHash + ' 强制移动到 ' + r.hash
        : '已创建分支 ' + name + ' → ' + r.hash));
      lines.push(L('muted', 'HEAD 与当前工作分支没有改变' + (existed ? '；被移走的旧提交若无引用会灰显为悬空历史' : '') + '。'));
      return okResult(lines, { kind: 'branch-force' });
    }

    if (opt.charAt(0) === '-' && opt !== '-') {
      return errorResult('branch 暂不支持选项 "' + opt + '"（可用：-d、-D、-f）');
    }

    const name = args[0];
    const nameErr = validateRefName(name, 'branch');
    if (nameErr) return errorResult('分支名不合法：' + nameErr);
    if (has(repo.branches, name)) return errorResult('分支 "' + name + '" 已存在');
    let baseHash;
    if (args[1]) {
      const r = resolveRef(repo, args[1]);
      if (!r.ok) return errorResult(r.error);
      baseHash = r.hash;
    } else {
      baseHash = getHeadHash(repo);
    }
    if (!baseHash) return errorResult('当前还没有任何提交，无法创建分支');
    repo.branches[name] = baseHash;
    lines.push(L('success', '已创建分支 ' + name + ' → ' + baseHash + '（基于 ' + (args[1] || 'HEAD') + '）'));
    lines.push(L('muted', repo.head.type === 'branch'
      ? '未切换：当前仍在分支 ' + repo.head.name
      : '未切换：当前仍是游离 HEAD'));
    return okResult(lines, { kind: 'branch-create' });
  }

  function cmdCheckout(repo, args) {
    const lines = [];
    if (!args.length) {
      return errorResult('请指定要切换的分支或提交，例如 git checkout main 或 git checkout -b feature');
    }
    if (args[0] === '-b' || args[0] === '-B') {
      const force = args[0] === '-B';
      const name = args[1];
      if (!name) return errorResult('git checkout ' + args[0] + ' 需要新分支名称，例如 git checkout -b feature');
      const nameErr = validateRefName(name, 'branch');
      if (nameErr) return errorResult('分支名不合法：' + nameErr);
      if (has(repo.branches, name) && !force) {
        return errorResult('分支 "' + name + '" 已存在；如果想切换过去请用 git checkout ' + name);
      }
      const startStr = args[2] || 'HEAD';
      const r = resolveRef(repo, startStr);
      if (!r.ok) return errorResult(r.error);
      if (args.length > 3) return errorResult('git checkout -b 参数过多（格式：git checkout -b <新分支> [起点]）');
      repo.branches[name] = r.hash;
      repo.head = { type: 'branch', name: name };
      lines.push(L('success', '已创建并切换到新分支 ' + name + '（基于 ' + startStr + ' → ' + r.hash + '）'));
      lines.push(L('muted', '现在可以 git commit 了：新提交只会推进这个分支指针。'));
      return okResult(lines, { kind: 'checkout-new' });
    }
    if (args[0].charAt(0) === '-') {
      return errorResult('checkout 暂不支持选项 "' + args[0] + '"（可用：-b <新分支> [起点]）');
    }
    if (args.length > 1) return errorResult('checkout 一次只能切换一个目标（路径检出不在演练场范围内）');

    const refStr = args[0];
    const r = resolveRef(repo, refStr);
    if (!r.ok) return errorResult(r.error);

    if (r.source === 'branch') {
      if (repo.head.type === 'branch' && repo.head.name === refStr) {
        lines.push(L('info', '已经位于分支 ' + refStr + '（' + r.hash + '）'));
        return { ok: true, changed: false, lines: lines };
      }
      repo.head = { type: 'branch', name: refStr };
      lines.push(L('success', '已切换到分支 ' + refStr + '（' + r.hash + '）'));
      return okResult(lines, { kind: 'checkout' });
    }
    if (r.source === 'head' && repo.head.type === 'branch') {
      lines.push(L('info', '已经位于分支 ' + repo.head.name + '（' + r.hash + '）'));
      return { ok: true, changed: false, lines: lines };
    }
    if (repo.head.type === 'detached' && repo.head.hash === r.hash) {
      lines.push(L('info', '已经处于游离 HEAD，指向提交 ' + r.hash));
      return { ok: true, changed: false, lines: lines };
    }
    repo.head = { type: 'detached', hash: r.hash };
    lines.push(L('warn', '已切换到提交 ' + r.hash + '（' + refStr + '）——进入游离 HEAD 状态'));
    lines.push(L('muted', '游离 HEAD 不属于任何分支：此时的新提交不会移动 main 等分支指针。用 git checkout <分支> 可以回到分支上。'));
    return okResult(lines, { kind: 'checkout-detach' });
  }

  function cmdSwitch(repo, args) {
    const lines = [];
    if (!args.length) {
      return errorResult('请指定要切换的分支，例如 git switch main（新建并切换：git switch -c feature）');
    }
    if (args[0] === '-c' || args[0] === '--create') {
      const name = args[1];
      if (!name) return errorResult('git switch -c 需要新分支名称，例如 git switch -c feature');
      const nameErr = validateRefName(name, 'branch');
      if (nameErr) return errorResult('分支名不合法：' + nameErr);
      if (has(repo.branches, name)) return errorResult('分支 "' + name + '" 已存在；直接 git switch ' + name + ' 即可切换');
      const startStr = args[2] || 'HEAD';
      const r = resolveRef(repo, startStr);
      if (!r.ok) return errorResult(r.error);
      repo.branches[name] = r.hash;
      repo.head = { type: 'branch', name: name };
      lines.push(L('success', '已创建并切换到新分支 ' + name + '（基于 ' + startStr + ' → ' + r.hash + '）'));
      lines.push(L('muted', '现在可以 git commit 了：新提交只会推进这个分支指针。'));
      return okResult(lines, { kind: 'checkout-new' });
    }
    if (args[0] === '--detach' || args[0] === '-d') {
      const target = args[1];
      if (!target) return errorResult('git switch --detach 需要目标引用，例如 git switch --detach HEAD~1');
      const r = resolveRef(repo, target);
      if (!r.ok) return errorResult(r.error);
      if (repo.head.type === 'detached' && repo.head.hash === r.hash) {
        lines.push(L('info', '已经处于游离 HEAD，指向提交 ' + r.hash));
        return { ok: true, changed: false, lines: lines };
      }
      repo.head = { type: 'detached', hash: r.hash };
      lines.push(L('warn', '已游离到提交 ' + r.hash + '（' + target + '）——HEAD 不再附着在任何分支'));
      lines.push(L('muted', '在游离 HEAD 上提交后，记得用 git branch <名称> 保存，或用 git switch -c <名称> 先建分支。'));
      return okResult(lines, { kind: 'checkout-detach' });
    }
    if (args[0].charAt(0) === '-') {
      return errorResult('switch 暂不支持选项 "' + args[0] + '"（可用：-c <新分支> [起点]、--detach <引用>）');
    }
    const name = args[0];
    if (!has(repo.branches, name)) {
      const r = resolveRef(repo, name);
      if (r.ok) {
        return errorResult('"' + name + '" 不是本地分支；git switch 只切换分支。请用 git switch -c ' + name + ' 新建，或 git switch --detach ' + name + ' / git checkout ' + name + ' 游离到该提交');
      }
      return errorResult('未知的分支: ' + name);
    }
    if (repo.head.type === 'branch' && repo.head.name === name) {
      lines.push(L('info', '已经位于分支 ' + name + '（' + repo.branches[name] + '）'));
      return { ok: true, changed: false, lines: lines };
    }
    repo.head = { type: 'branch', name: name };
    lines.push(L('success', '已切换到分支 ' + name + '（' + repo.branches[name] + '）'));
    return okResult(lines, { kind: 'checkout' });
  }

  function cmdMerge(repo, args, engine) {
    const lines = [];
    let noFf = false;
    const pos = [];
    for (const a of args) {
      if (a === '--no-ff') noFf = true;
      else if (a.charAt(0) === '-') return errorResult('merge 暂不支持选项 "' + a + '"（可用：--no-ff）');
      else pos.push(a);
    }
    if (!pos.length) return errorResult('请指定要合并的分支，例如 git merge feature');
    if (pos.length > 1) return errorResult('一次只能合并一个分支');
    const targetRef = pos[0];
    const head = getHeadInfo(repo);
    if (!head.hash) return errorResult('当前还没有提交，无法合并');
    const r = resolveRef(repo, targetRef);
    if (!r.ok) return errorResult(r.error);
    const targetHash = r.hash;
    const curLabel = head.attached ? '分支 ' + head.branch : '游离 HEAD（' + head.hash + '）';

    if (targetHash === head.hash) {
      lines.push(L('info', 'Already up to date. ' + targetRef + ' 与当前 HEAD 指向同一个提交 ' + targetHash + '，无需合并'));
      return { ok: true, changed: false, lines: lines };
    }
    if (isAncestor(repo, targetHash, head.hash)) {
      lines.push(L('info', 'Already up to date. ' + targetRef + '（' + targetHash + '）已经包含在当前 HEAD 中，无需合并'));
      return { ok: true, changed: false, lines: lines };
    }

    if (isAncestor(repo, head.hash, targetHash) && !noFf) {
      if (head.attached) repo.branches[head.branch] = targetHash;
      else repo.head.hash = targetHash;
      lines.push(L('success', 'Fast-forward 快进合并：' + curLabel + ' 直接前移到 ' + targetHash));
      lines.push(L('info', '没有产生新的合并提交：当前 HEAD（' + head.hash + '）本来就是 ' + targetRef + ' 的祖先，只需把分支指针“快进”过去。'));
      return okResult(lines, { kind: 'merge', mergeType: 'ff', head: targetHash });
    }

    const branchMeta = head.attached ? head.branch : null;
    const msg = 'Merge branch \'' + targetRef + '\' into ' + (head.attached ? head.branch : 'HEAD');
    const commit = createCommitRecord(
      repo,
      { message: msg, parents: [head.hash, targetHash], branch: branchMeta },
      engine.nextTimestamp(repo)
    );
    if (head.attached) repo.branches[head.branch] = commit.hash;
    else repo.head.hash = commit.hash;

    const forced = noFf && isAncestor(repo, head.hash, targetHash);
    lines.push(L('success', 'Three-way merge 三方合并：创建双父节点合并提交 ' + commit.hash + (noFf ? '（--no-ff）' : '')));
    lines.push(L('info', '父提交 1：' + head.hash + '（' + curLabel + '）'));
    lines.push(L('info', '父提交 2：' + targetHash + '（' + targetRef + '）'));
    lines.push(L('muted', '提交信息：' + msg + ' · ' + (forced ? '--no-ff 强制保留分支轨迹' : '两分支已经分叉，需要合并提交')));
    return okResult(lines, { kind: 'merge', mergeType: 'merge', commit: commit.hash });
  }

  function cmdRebase(repo, args, engine) {
    const lines = [];
    if (args.some(function (a) { return a.charAt(0) === '-'; })) {
      return errorResult('rebase 暂不支持额外选项（例如 --onto）');
    }
    if (!args.length) return errorResult('请指定变基目标，例如 git rebase main');
    if (args.length > 1) return errorResult('一次只能指定一个变基目标');
    if (repo.head.type !== 'branch') {
      return errorResult('rebase 需要在本地分支上执行（当前为游离 HEAD，请先 git checkout <分支>）');
    }
    const curName = repo.head.name;
    const curHash = repo.branches[curName];
    const targetRef = args[0];
    const r = resolveRef(repo, targetRef);
    if (!r.ok) return errorResult(r.error);
    const targetHash = r.hash;

    if (targetHash === curHash) {
      lines.push(L('info', '当前分支 ' + curName + ' 已经指向 ' + targetHash + '，无需变基'));
      return { ok: true, changed: false, lines: lines };
    }
    if (isAncestor(repo, targetHash, curHash)) {
      lines.push(L('info', '当前分支 ' + curName + ' 已经基于 ' + targetRef + '（' + targetHash + ' 已在它的历史中），无需变基'));
      return { ok: true, changed: false, lines: lines };
    }
    if (isAncestor(repo, curHash, targetHash)) {
      repo.branches[curName] = targetHash;
      lines.push(L('success', 'Fast-forward 变基：分支 ' + curName + ' 没有需要重放的独有提交，直接前移到 ' + targetHash));
      return okResult(lines, { kind: 'rebase', fastForward: true });
    }

    const replay = collectCommitsForRebase(repo, curHash, targetHash);
    if (!replay.length) {
      lines.push(L('info', '没有需要重放的提交'));
      return { ok: true, changed: false, lines: lines };
    }
    const oldTip = curHash;
    const oldHashes = replay.map(function (c) { return c.hash; });
    const copies = [];
    let parent = targetHash;
    for (const old of replay) {
      const copy = createCommitRecord(
        repo,
        { message: old.message, parents: [parent], branch: curName, sourceHash: old.hash },
        engine.nextTimestamp(repo)
      );
      copies.push(copy);
      lines.push(L('info', '↻ 重放 ' + old.hash + ' → ' + copy.hash + '  ' + old.message));
      parent = copy.hash;
    }
    repo.branches[curName] = parent;
    lines.push(L('success', 'Rebase 变基完成：已将分支 ' + curName + ' 的 ' + replay.length + ' 个独有提交按序重放到 ' + targetRef + '（' + targetHash + '）之上'));
    lines.push(L('muted', '原提交 ' + oldHashes.join('、') + ' 已被“复制重写”：分支不再指向它们，图中会灰显为悬空历史（旧顶端：' + oldTip + '）。'));
    return okResult(lines, {
      kind: 'rebase',
      copies: copies.map(function (c) { return c.hash; }),
      old: oldHashes
    });
  }

  function cmdCherryPick(repo, args, engine) {
    const lines = [];
    if (!args.length) return errorResult('请指定要摘取的提交，例如 git cherry-pick c3a9f12');
    if (args.some(function (a) { return a.charAt(0) === '-'; })) {
      return errorResult('cherry-pick 暂不支持额外选项');
    }
    const copies = [];
    for (const refStr of args) {
      const r = resolveRef(repo, refStr);
      if (!r.ok) return errorResult(r.error);
      const src = repo.commits[r.hash];
      const head = getHeadInfo(repo);
      if (!head.hash) return errorResult('当前还没有提交，无法 cherry-pick');
      const copy = createCommitRecord(
        repo,
        {
          message: src.message,
          parents: [head.hash],
          branch: head.attached ? head.branch : null,
          sourceHash: src.hash
        },
        engine.nextTimestamp(repo)
      );
      if (head.attached) repo.branches[head.branch] = copy.hash;
      else repo.head.hash = copy.hash;
      copies.push(copy.hash);
      lines.push(L('success', 'Cherry-pick 完成：已将 ' + src.hash + '（' + src.message + '）摘取到当前 HEAD，生成新提交 ' + copy.hash));
      lines.push(L('muted', '原提交 ' + src.hash + ' 仍留在原来的分支上；这里只是把它的改动复制了一份到 ' + (head.attached ? head.branch : '游离 HEAD') + '。'));
    }
    return okResult(lines, { kind: 'cherry-pick', copies: copies });
  }

  function cmdReset(repo, args) {
    const lines = [];
    const flags = args.filter(function (a) { return a.charAt(0) === '-'; });
    const pos = args.filter(function (a) { return a.charAt(0) !== '-'; });
    const allowed = ['--hard', '--soft', '--mixed'];
    for (const f of flags) {
      if (allowed.indexOf(f) === -1) return errorResult('reset 暂不支持选项 "' + f + '"（可用：--hard）');
    }
    if (!pos.length) return errorResult('请提供要重置到的目标提交，例如 git reset --hard HEAD~1');
    if (pos.length > 1) return errorResult('一次只能指定一个目标提交');
    const r = resolveRef(repo, pos[0]);
    if (!r.ok) return errorResult(r.error);
    const head = getHeadInfo(repo);
    if (!head.hash) return errorResult('当前还没有提交，无法 reset');
    if (r.hash === head.hash) {
      lines.push(L('info', 'HEAD 已经指向 ' + r.hash + '，没有需要重置的内容'));
      return { ok: true, changed: false, lines: lines };
    }
    const oldHash = head.hash;
    if (head.attached) repo.branches[head.branch] = r.hash;
    else repo.head.hash = r.hash;
    lines.push(L('success', 'Reset --hard 完成：' + (head.attached ? '分支 ' + head.branch : '游离 HEAD') + ' 指针 ' + oldHash + ' → ' + r.hash));
    lines.push(L('info', 'Reset 是直接移动指针、改写当前分支的历史；工作区在演练场中同步到目标提交。'));
    lines.push(L('muted', '被丢弃的提交 ' + oldHash + ' 如果不再被任何分支/标签引用，会在图中灰显为悬空历史——想“不改写历史地撤销”请改用 git revert。'));
    if (flags.indexOf('--hard') === -1) {
      lines.push(L('warn', '提示：演练场没有真实工作区，这里按 --hard 的效果处理。'));
    }
    return okResult(lines, { kind: 'reset', from: oldHash, to: r.hash });
  }

  function cmdRevert(repo, args, engine) {
    const lines = [];
    if (args.some(function (a) { return a.charAt(0) === '-'; })) {
      return errorResult('revert 暂不支持额外选项');
    }
    if (!args.length) return errorResult('请指定要撤销的提交，例如 git revert c3a9f12');
    if (args.length > 1) return errorResult('一次只能 revert 一个提交');
    const r = resolveRef(repo, args[0]);
    if (!r.ok) return errorResult(r.error);
    const target = repo.commits[r.hash];
    const head = getHeadInfo(repo);
    if (!head.hash) return errorResult('当前还没有提交，无法 revert');
    const msg = 'Revert "' + target.message + '"';
    const commit = createCommitRecord(
      repo,
      {
        message: msg,
        parents: [head.hash],
        branch: head.attached ? head.branch : null,
        sourceHash: target.hash,
        revertOf: target.hash
      },
      engine.nextTimestamp(repo)
    );
    if (head.attached) repo.branches[head.branch] = commit.hash;
    else repo.head.hash = commit.hash;
    lines.push(L('success', 'Revert 完成：已创建反向提交 ' + commit.hash + ' 来抵消 ' + target.hash + '（' + target.message + '）'));
    lines.push(L('info', '历史没有被改写：' + target.hash + ' 仍然保留在历史中，只是在它之后追加了一个新的反向提交。'));
    lines.push(L('muted', '如果原提交在共享分支上（例如已经推送的 main），应该用 revert 而不是 reset。'));
    return okResult(lines, { kind: 'revert', commit: commit.hash });
  }

  function cmdTag(repo, args) {
    const lines = [];
    if (!args.length) {
      const names = Object.keys(repo.tags);
      if (!names.length) lines.push(L('muted', '（还没有标签）'));
      for (const name of names) {
        const h = repo.tags[name];
        const c = repo.commits[h];
        lines.push(L('info', 'tag ' + name + ' → ' + h + '  ' + (c ? c.message : '')));
      }
      return { ok: true, changed: false, lines: lines };
    }
    if (args[0] === '-d' || args[0] === '--delete') {
      const name = args[1];
      if (!name) return errorResult('git tag -d 需要标签名称');
      if (!has(repo.tags, name)) return errorResult('标签 "' + name + '" 不存在');
      const h = repo.tags[name];
      delete repo.tags[name];
      lines.push(L('success', '已删除标签 ' + name + '（原指向 ' + h + '）'));
      return okResult(lines, { kind: 'tag-delete' });
    }
    if (args[0].charAt(0) === '-') {
      return errorResult('tag 暂不支持选项 "' + args[0] + '"（可用：-d <标签名>）');
    }
    const name = args[0];
    const nameErr = validateRefName(name, 'tag');
    if (nameErr) return errorResult('标签名不合法：' + nameErr);
    if (has(repo.tags, name)) return errorResult('标签 "' + name + '" 已存在');
    const refStr = args[1] || 'HEAD';
    const r = resolveRef(repo, refStr);
    if (!r.ok) return errorResult(r.error);
    repo.tags[name] = r.hash;
    lines.push(L('success', '已创建轻量标签 ' + name + ' → ' + r.hash + '（' + (args[1] ? refStr : '当前 HEAD') + '）'));
    return okResult(lines, { kind: 'tag', name: name, hash: r.hash });
  }

  function cmdStatus(repo) {
    const lines = [];
    const head = getHeadInfo(repo);
    if (head.attached) {
      const c = repo.commits[head.hash];
      lines.push(L('accent', 'On branch ' + head.branch + ' — 当前位于分支 ' + head.branch + '（HEAD ➤ ' + head.branch + ' @ ' + head.hash + '）'));
      if (c) lines.push(L('info', '最新提交：' + c.hash + '  ' + c.message));
    } else {
      lines.push(L('warn', 'HEAD detached — 当前为游离 HEAD（@ ' + head.hash + '）'));
      lines.push(L('muted', '不在任何分支上：新的提交不会移动任何分支指针，可用 git checkout <分支> 回到分支。'));
      const c = repo.commits[head.hash];
      if (c) lines.push(L('info', '最新提交：' + c.hash + '  ' + c.message));
    }
    const reach = getReachable(repo);
    const total = Object.keys(repo.commits).length;
    const dangling = total - reach.size;
    lines.push(L('info', '本地分支（' + Object.keys(repo.branches).length + '）：' + (Object.keys(repo.branches).join(', ') || '无')));
    lines.push(L('info', '标签（' + Object.keys(repo.tags).length + '）：' + (Object.keys(repo.tags).join(', ') || '无')));
    lines.push(L('muted', '提交总数 ' + total + (dangling ? '（其中 ' + dangling + ' 个悬空历史，图中灰显）' : '')));
    return { ok: true, changed: false, lines: lines };
  }

  function refDecorations(repo, hash) {
    const parts = [];
    for (const name of Object.keys(repo.branches)) {
      if (repo.branches[name] !== hash) continue;
      if (repo.head.type === 'branch' && repo.head.name === name) parts.push('HEAD ➤ ' + name);
      else parts.push(name);
    }
    if (repo.head.type === 'detached' && repo.head.hash === hash) parts.push('HEAD（游离）');
    for (const name of Object.keys(repo.tags)) {
      if (repo.tags[name] === hash) parts.push('tag: ' + name);
    }
    return parts.length ? ' (' + parts.join(', ') + ')' : '';
  }

  function cmdLog(repo, args) {
    const lines = [];
    let all = false;
    let oneline = false;
    for (const a of args) {
      if (a === '--all') all = true;
      else if (a === '--oneline') oneline = true;
      else return errorResult('log 暂不支持参数 "' + a + '"（可用：--all、--oneline）');
    }
    const reach = getReachable(repo);
    const list = Object.values(repo.commits)
      .filter(function (c) { return all || reach.has(c.hash); })
      .sort(function (a, b) { return b.seq - a.seq; });
    if (!list.length) {
      lines.push(L('muted', '（没有提交）'));
      return { ok: true, changed: false, lines: lines };
    }
    for (const c of list) {
      const danglingTag = all && !reach.has(c.hash) ? ' (悬空)' : '';
      const refs = refDecorations(repo, c.hash);
      if (oneline) {
        lines.push(L('info', c.hash + refs + ' ' + c.message + danglingTag));
      } else {
        lines.push(L('accent', '* ' + c.hash + refs + ' ' + c.message + danglingTag));
        const par = c.parents.length ? c.parents.join(', ') : '（根提交）';
        lines.push(L('muted', '| 父提交: ' + par + ' · ' + formatDateTime(c.timestamp) +
          (c.sourceHash ? ' · 重放/复制自 ' + c.sourceHash : '')));
      }
    }
    return { ok: true, changed: false, lines: lines };
  }

  function helpLines() {
    const rows = [
      ['accent', 'GitGraph Playground · 命令手册'],
      ['cmd', 'git commit [-m "说明"]                基于当前 HEAD 创建新提交（缺省 -m 自动生成说明）'],
      ['cmd', 'git branch [name]                    列出分支 / 在 HEAD 处新建分支（可加 [起点]）'],
      ['cmd', 'git branch -d <name>                 删除已合并分支（-D 强制删除）'],
      ['cmd', 'git branch -f <name> <target>        强制移动分支指针到目标提交'],
      ['cmd', 'git checkout <ref>                   切换分支，或游离到提交/标签（支持 HEAD~1、HEAD^、main~2）'],
      ['cmd', 'git checkout -b <name> [start]       新建并切换到分支'],
      ['cmd', 'git switch <branch>                  切换分支（-c <新分支> 新建并切换；--detach <ref> 游离）'],
      ['cmd', 'git merge [--no-ff] <branch>         合并分支：自动区分 Fast-forward 快进与三方合并提交'],
      ['cmd', 'git rebase <target>                  把当前分支独有提交按序重放到目标之上（旧提交灰显）'],
      ['cmd', 'git cherry-pick <hash|ref>           复制摘取指定提交到当前 HEAD 之上'],
      ['cmd', 'git reset --hard <ref>               移动当前分支/HEAD 指针到目标（旧提交悬空灰显）'],
      ['cmd', 'git revert <hash|ref>                追加一个反向提交来抵消目标提交（不改写历史）'],
      ['cmd', 'git tag [name] [ref] / git tag -d    查看 / 创建轻量标签 / 删除标签'],
      ['cmd', 'git status                           查看 HEAD 状态、分支、标签与提交统计'],
      ['cmd', 'git log [--all] [--oneline]          查看提交历史（--all 含灰色悬空提交）'],
      ['cmd', 'undo                                 命令级撤销上一步（可连续撤销）'],
      ['cmd', 'clear                                清空终端；  help  显示本手册'],
      ['muted', '相对引用：HEAD~2（沿第一父提交走 2 步）、HEAD^ / main^（第一父）、main^2（合并提交的第二父）'],
      ['muted', '交互提示：↑ / ↓ 翻阅历史命令，Tab 补全命令与分支/标签/哈希，点击画布节点可把哈希填入输入框。']
    ];
    return rows.map(function (r) { return L(r[0], r[1]); });
  }

  /* ------------------------------ 引擎主类 ------------------------------ */

  class GitEngine {
    constructor(options) {
      options = options || {};
      const nowOpt = options.now;
      if (typeof nowOpt === 'function') this.now = nowOpt;
      else if (nowOpt != null) this.now = function () { return nowOpt; };
      else this.now = function () { return Date.now(); };
      this.repo = createEmptyRepo();
      this.history = [];
    }

    /** 下一次提交时间戳：不早于 now()，且比上一次提交至少晚 60 秒，保证时间线单调 */
    nextTimestamp(repo) {
      const base = Math.floor(Number(this.now()) || Date.now());
      const ts = Math.max(base, (repo.clock || 0) + 60000);
      repo.clock = ts;
      return ts;
    }

    loadRepo(repo) {
      this.repo = clone(repo);
      this.history = [];
    }

    getRepo() {
      return this.repo;
    }

    undo() {
      if (!this.history.length) {
        return {
          ok: true,
          changed: false,
          command: 'undo',
          lines: [L('warn', '没有可以撤销的操作')]
        };
      }
      const entry = this.history.pop();
      this.repo = clone(entry.before);
      return {
        ok: true,
        changed: true,
        command: 'undo',
        kind: 'undo',
        lines: [
          L('success', '↶ 已撤销上一步：' + entry.cmd),
          L('muted', '仓库已恢复到执行该命令之前的状态（可继续输入 undo 再往前撤销）。')
        ]
      };
    }

    exec(input) {
      const raw = String(input == null ? '' : input).trim().replace(/^\$\s*/, '');
      if (!raw) return { ok: true, changed: false, command: '', lines: [] };

      const tk = tokenize(raw);
      if (tk.error) {
        return { ok: false, changed: false, command: raw, lines: [L('error', tk.error)] };
      }
      const args = tk.tokens;
      if (!args.length) return { ok: true, changed: false, command: raw, lines: [] };
      const first = args[0].toLowerCase();

      if (first === 'undo') {
        if (args.length > 1) {
          return { ok: false, changed: false, command: raw, lines: [L('error', 'undo 不需要参数')] };
        }
        return this.undo();
      }
      if (first === 'help' || first === '?') {
        return { ok: true, changed: false, command: raw, lines: helpLines() };
      }
      if (first === 'clear' || first === 'cls') {
        return { ok: true, changed: false, clear: true, command: raw, lines: [] };
      }
      if (first !== 'git') {
        return {
          ok: false,
          changed: false,
          command: raw,
          lines: [L('error', '无法识别的命令：' + args[0] + '。Git 命令请以 git 开头（例如 git status），或输入 help 查看帮助')]
        };
      }
      if (args.length < 2) {
        return {
          ok: false,
          changed: false,
          command: raw,
          lines: [L('error', '缺少 git 子命令，例如 git status；输入 help 查看帮助')]
        };
      }
      const sub = args[1].toLowerCase();
      const rest = args.slice(2);
      if (sub === 'help' || sub === '--help' || sub === '-h') {
        return { ok: true, changed: false, command: raw, lines: helpLines() };
      }

      const handlers = {
        commit: cmdCommit,
        branch: cmdBranch,
        checkout: cmdCheckout,
        switch: cmdSwitch,
        merge: cmdMerge,
        rebase: cmdRebase,
        'cherry-pick': cmdCherryPick,
        reset: cmdReset,
        revert: cmdRevert,
        tag: cmdTag,
        status: cmdStatus,
        log: cmdLog
      };
      const fn = handlers[sub];
      if (!fn) {
        return {
          ok: false,
          changed: false,
          command: raw,
          lines: [L('error', '未知的 git 子命令：' + sub + '。输入 help 查看支持的 Git 命令（演练场仅支持本地 Git 操作）')]
        };
      }

      const draft = clone(this.repo);
      let res;
      try {
        res = fn(draft, rest, this, raw);
      } catch (err) {
        return {
          ok: false,
          changed: false,
          command: raw,
          lines: [L('error', '命令执行异常：' + (err && err.message ? err.message : String(err)))]
        };
      }
      if (!res) res = errorResult('命令执行失败');
      if (!res.ok) {
        return {
          ok: false,
          changed: false,
          command: raw,
          lines: res.lines && res.lines.length ? res.lines : [L('error', '命令执行失败')]
        };
      }
      const changed = res.changed !== false;
      if (changed) {
        this.history.push({ cmd: raw, before: clone(this.repo) });
        if (this.history.length > MAX_HISTORY) this.history.shift();
        this.repo = draft;
      }
      const out = { ok: true, changed: changed, command: raw, lines: res.lines || [] };
      for (const k of Object.keys(res)) {
        if (k === 'ok' || k === 'changed' || k === 'lines') continue;
        out[k] = res[k];
      }
      return out;
    }
  }

  /* ------------------------------- 导出接口 ------------------------------- */

  GG.GitEngine = GitEngine;
  GG.createEmptyRepo = createEmptyRepo;
  GG.buildRepoFromSpec = buildRepoFromSpec;
  GG.getHeadInfo = getHeadInfo;
  GG.getHeadHash = getHeadHash;
  GG.resolveRef = resolveRef;
  GG.isAncestor = isAncestor;
  GG.getReachable = getReachable;
  GG.collectCommitsForRebase = collectCommitsForRebase;
  GG.validateRefName = validateRefName;
  GG.formatDateTime = formatDateTime;
  GG.clone = clone;
  GG.helpLines = helpLines;
})(typeof globalThis !== 'undefined' ? globalThis : this);