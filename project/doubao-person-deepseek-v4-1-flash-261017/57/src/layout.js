/* ============================================================================
 * GitGraph Playground · 布局引擎（阶段二）
 * 纯函数：输入仓库状态，输出 SVG 世界坐标下的节点 / 连线 / 引用徽章布局。
 *
 * 布局策略：
 *   - X 轴：按提交创建顺序（seq）单调递增，一列一个提交，绝不出现节点重叠；
 *           列宽会根据该列右侧的分支/标签徽章宽度动态扩张，徽章不会压到下一列节点。
 *   - Y 轴：多条并行分支泳道（lane），每条泳道高 laneGap。
 *   - 泳道分配：同一分支/同一条游离提交链优先延续父提交所在泳道；
 *           从旧提交分叉、新建分支、重放复制出的提交会挑选“不会与已有节点/连线相撞”的空闲泳道。
 *   - 悬空历史（不可从分支/标签/HEAD 到达）依然保留布局并标记 dangling=true，由 UI 灰显。
 * ========================================================================== */
(function (root) {
  'use strict';

  const GG = (root.GG = root.GG || {});

  const PALETTE = [
    '#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185',
    '#fb923c', '#2dd4bf', '#f472b6', '#818cf8', '#4ade80',
    '#facc15', '#60a5fa'
  ];

  const DEFAULT_OPTS = {
    nodeR: 23,
    laneGap: 100,
    minColGap: 128,
    padX: 36,
    padY: 26,
    labelGap: 14,
    tailGap: 34,
    refScale: 1,
    includeRefs: true,
    measure: null
  };

  function laneColor(lane) {
    const n = PALETTE.length;
    return PALETTE[((lane % n) + n) % n];
  }

  /** 无 canvas 环境下的文本宽度估算：CJK 按 1em，ASCII 按 0.58em（偏保守） */
  function defaultMeasure(text, size, weight) {
    let w = 0;
    const str = String(text == null ? '' : text);
    for (const ch of str) {
      const code = ch.codePointAt(0);
      if (code > 0x2e7f) w += size;          // CJK / 全角
      else if (ch === ' ') w += size * 0.34;
      else if (/[ilI1.,:;'|!]/.test(ch)) w += size * 0.36;
      else if (/[mwMW]/.test(ch)) w += size * 0.86;
      else w += size * 0.58;
    }
    if (weight && weight >= 700) w *= 1.04;
    return w;
  }

  function r2(v) {
    return Math.round(v * 100) / 100;
  }

  /** 生成父子提交之间的平滑三次贝塞尔轨道；同一泳道时为水平直线 */
  function edgePath(x1, y1, x2, y2) {
    if (Math.abs(y1 - y2) < 0.75) {
      return 'M ' + r2(x1) + ' ' + r2(y1) + ' L ' + r2(x2) + ' ' + r2(y2);
    }
    const dx = x2 - x1;
    const h = Math.max(12, dx * 0.36);
    return 'M ' + r2(x1) + ' ' + r2(y1) +
      ' C ' + r2(x1 + h) + ' ' + r2(y1) + ', ' +
      r2(x2 - h) + ' ' + r2(y2) + ', ' +
      r2(x2) + ' ' + r2(y2);
  }

  function localHeadInfo(repo) {
    if (repo.head && repo.head.type === 'branch') {
      return {
        attached: true,
        branch: repo.head.name,
        hash: Object.prototype.hasOwnProperty.call(repo.branches, repo.head.name) ? repo.branches[repo.head.name] : null
      };
    }
    return {
      attached: false,
      branch: null,
      hash: repo.head && repo.head.type === 'detached' ? repo.head.hash : null
    };
  }

  function localReachable(repo) {
    const set = new Set();
    const stack = [];
    function add(h) {
      if (h && !set.has(h)) { set.add(h); stack.push(h); }
    }
    for (const h of Object.values(repo.branches || {})) add(h);
    for (const h of Object.values(repo.tags || {})) add(h);
    const head = localHeadInfo(repo);
    if (head.hash) add(head.hash);
    while (stack.length) {
      const c = repo.commits[stack.pop()];
      if (c) for (const p of c.parents) add(p);
    }
    return set;
  }

  /**
   * 计算布局。
   * @param {object} repo  GitEngine 的 repo 状态
   * @param {object} [options] 覆盖 DEFAULT_OPTS
   */
  function computeLayout(repo, options) {
    const opts = Object.assign({}, DEFAULT_OPTS, options || {});
    const measure = opts.measure || defaultMeasure;
    const commits = (repo && repo.commits) || {};
    const sorted = Object.values(commits).sort(function (a, b) { return a.seq - b.seq; });
    const head = localHeadInfo(repo);
    const reach = localReachable(repo);
    const s = opts.refScale;
    const nodeR = opts.nodeR;
    const laneGap = opts.laneGap;
    const minColGap = opts.minColGap;
    const labelGap = opts.labelGap;
    const tailGap = opts.tailGap;

    /* ------------------------------ 1. 泳道分配 ------------------------------ */
    const laneOf = {};
    const lastSeq = []; // lane -> 最近一次分配到该泳道的提交 seq
    for (const c of sorted) {
      const p1 = c.parents && c.parents.length ? commits[c.parents[0]] : null;
      let lane = null;
      if (p1) {
        const p1Lane = laneOf[p1.hash];
        const cBranch = c.branch || null;
        const pBranch = p1.branch || null;
        // 同一分支（或同一条游离 HEAD 链）且父提交是该泳道最新提交 → 延续泳道
        const sameLine = cBranch !== null ? pBranch === cBranch : pBranch === null;
        if (sameLine && lastSeq[p1Lane] === p1.seq) {
          lane = p1Lane;
        } else {
          // 分叉 / 重放复制 / 新分支：挑一条在父提交之后“空闲”的泳道，避免线条穿过旧节点
          for (let L = 0; L < lastSeq.length; L++) {
            if (L === p1Lane) continue;
            if (lastSeq[L] <= p1.seq) { lane = L; break; }
          }
        }
      } else {
        // 根提交：复用最早空闲的泳道
        for (let L = 0; L < lastSeq.length; L++) {
          if (lastSeq[L] < c.seq) { lane = L; break; }
        }
      }
      if (lane === null) lane = lastSeq.length;
      laneOf[c.hash] = lane;
      lastSeq[lane] = c.seq;
    }
    const laneCount = sorted.length ? lastSeq.length : 0;

    /* ------------------------------ 2. 引用徽章行 ------------------------------ */
    const branchesAt = new Map();
    const tagsAt = new Map();
    if (opts.includeRefs) {
      for (const name of Object.keys(repo.branches || {})) {
        const h = repo.branches[name];
        if (!branchesAt.has(h)) branchesAt.set(h, []);
        branchesAt.get(h).push(name);
      }
      for (const name of Object.keys(repo.tags || {})) {
        const h = repo.tags[name];
        if (!tagsAt.has(h)) tagsAt.set(h, []);
        tagsAt.get(h).push(name);
      }
    }

    const badgeH = 22 * s;
    const rowH = 26 * s;
    const itemGap = 5 * s;
    const headBadgeW = 62 * s;

    function makeHeadItem() {
      return { key: 'head', type: 'head', name: 'HEAD', w: headBadgeW, h: badgeH };
    }
    function makeBranchItem(name) {
      const tw = measure(name, 12.5 * s, 600);
      const w = Math.max(46 * s, tw + 24 * s);
      return { key: 'branch:' + name, type: 'branch', name: name, w: w, h: badgeH };
    }
    function makeTagItem(name) {
      const tw = measure(name, 12 * s, 600);
      const w = Math.max(46 * s, tw + 32 * s);
      return { key: 'tag:' + name, type: 'tag', name: name, w: w, h: badgeH };
    }

    function buildRows(c) {
      if (!opts.includeRefs) return [];
      const rows = [];
      // 当前所在分支排在最前
      const names = (branchesAt.get(c.hash) || []).slice();
      names.sort(function (a, b) {
        const ca = head.attached && head.branch === a ? 0 : 1;
        const cb = head.attached && head.branch === b ? 0 : 1;
        return ca - cb;
      });
      if (!head.attached && head.hash === c.hash) {
        rows.push([makeHeadItem()]);
      }
      for (const name of names) {
        const items = [];
        if (head.attached && head.branch === name) items.push(makeHeadItem());
        items.push(makeBranchItem(name));
        rows.push(items);
      }
      for (const name of (tagsAt.get(c.hash) || [])) {
        rows.push([makeTagItem(name)]);
      }
      return rows;
    }

    function rowsWidth(rows) {
      let maxW = 0;
      for (const items of rows) {
        let w = 0;
        for (let i = 0; i < items.length; i++) {
          w += items[i].w + (i > 0 ? itemGap : 0);
        }
        if (w > maxW) maxW = w;
      }
      return maxW;
    }

    /* ------------------------------ 3. 节点坐标 ------------------------------ */
    const nodes = [];
    const refs = [];
    let cursorX = opts.padX + nodeR;
    for (const c of sorted) {
      const lane = laneOf[c.hash];
      const x = cursorX;
      const y = opts.padY + nodeR + lane * laneGap;
      const rows = buildRows(c);
      const maxRowW = rowsWidth(rows);
      const node = {
        hash: c.hash,
        x: x,
        y: y,
        lane: lane,
        color: laneColor(lane),
        dangling: !reach.has(c.hash),
        isHead: head.hash === c.hash
      };
      nodes.push(node);

      const startX = x + nodeR + labelGap * s;
      if (rows.length) {
        const totalH = rows.length * rowH;
        for (let r = 0; r < rows.length; r++) {
          const rowCenterY = y - totalH / 2 + rowH * r + rowH / 2;
          let ix = startX;
          const items = rows[r];
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            refs.push({
              key: it.key,
              type: it.type,
              name: it.name,
              hash: c.hash,
              x: ix,
              y: rowCenterY,
              w: it.w,
              h: it.h,
              color: it.type === 'head' ? '#fbbf24' : it.type === 'tag' ? '#fcd34d' : node.color,
              colorIndex: lane,
              lane: lane
            });
            ix += it.w + itemGap;
          }
        }
      }

      let advance = minColGap;
      if (rows.length) {
        advance = Math.max(minColGap, 2 * nodeR + labelGap * s + maxRowW + tailGap * s);
      }
      cursorX += advance;
    }

    /* ------------------------------ 4. 连线 ------------------------------ */
    const edges = [];
    for (const c of sorted) {
      if (!c.parents || !c.parents.length) continue;
      for (let pi = 0; pi < c.parents.length; pi++) {
        const ph = c.parents[pi];
        if (!commits[ph]) continue;
        const colorIndex = pi >= 1 ? laneOf[ph] : laneOf[c.hash];
        edges.push({
          key: ph + '->' + c.hash + ':' + pi,
          from: ph,
          to: c.hash,
          parentIndex: pi,
          colorIndex: colorIndex,
          color: laneColor(colorIndex),
          mergeEdge: c.parents.length > 1 && pi >= 1
        });
      }
    }

    /* ------------------------------ 5. 包围盒 ------------------------------ */
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x - nodeR - 10);
      maxX = Math.max(maxX, n.x + nodeR + 10);
      minY = Math.min(minY, n.y - nodeR - 10);
      maxY = Math.max(maxY, n.y + nodeR + 10);
    }
    for (const r of refs) {
      maxX = Math.max(maxX, r.x + r.w + 8);
      minY = Math.min(minY, r.y - r.h / 2 - 4);
      maxY = Math.max(maxY, r.y + r.h / 2 + 4);
    }
    if (!nodes.length) {
      minX = 0; minY = 0; maxX = 0; maxY = 0;
    }

    return {
      nodes: nodes,
      refs: refs,
      edges: edges,
      laneOf: laneOf,
      lanes: laneCount,
      bounds: { minX: minX, minY: minY, maxX: maxX, maxY: maxY },
      nodeR: nodeR,
      laneGap: laneGap,
      opts: opts
    };
  }

  GG.PALETTE = PALETTE;
  GG.laneColor = laneColor;
  GG.edgePath = edgePath;
  GG.computeLayout = computeLayout;
  GG.DEFAULT_LAYOUT_OPTS = DEFAULT_OPTS;
})(typeof globalThis !== 'undefined' ? globalThis : this);