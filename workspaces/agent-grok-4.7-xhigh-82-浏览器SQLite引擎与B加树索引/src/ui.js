(function () {
  "use strict";

  const PRESETS = [
    {
      title: "JOIN 消费 Top 10",
      sql: "SELECT u.id, u.name, u.city, SUM(o.amount) AS total\nFROM users u\nINNER JOIN orders o ON u.id = o.user_id\nGROUP BY u.id, u.name, u.city\nORDER BY total DESC\nLIMIT 10;"
    },
    {
      title: "范围查询走索引",
      sql: "SELECT id, user_id, amount, qty\nFROM orders\nWHERE amount BETWEEN 120 AND 165\nORDER BY amount ASC;"
    },
    {
      title: "GROUP BY 聚合",
      sql: "SELECT city, COUNT(*) AS cnt, AVG(age) AS avg_age, MIN(age) AS min_age, MAX(age) AS max_age\nFROM users\nGROUP BY city\nHAVING COUNT(*) > 20\nORDER BY cnt DESC;"
    },
    {
      title: "插入触发分裂",
      dynamic: "insert-split"
    },
    {
      title: "UPDATE 批量改写",
      sql: "UPDATE users SET vip = 1 WHERE city = '北京' AND age >= 40;"
    },
    {
      title: "DELETE 条件删除",
      sql: "DELETE FROM orders WHERE amount < 35;"
    }
  ];

  const db = new MiniSQL.Database();
  MiniSQL.seedDemo(db);

  const state = {
    result: null,
    sortCol: null,
    sortDir: 1,
    page: 1,
    pageSize: 25,
    history: [],
    currentIndex: "idx_users_id",
    view: { x: 24, y: 18, k: 0.86 },
    lastTrace: null,
    animToken: 0
  };

  const $ = (id) => document.getElementById(id);
  const editor = $("sqlEditor");
  editor.value = "SELECT * FROM users LIMIT 20;";

  function nextUserId() {
    const rows = db.getTable("users").rows;
    let max = 0;
    rows.forEach((r) => {
      if (Number(r.id) > max) max = Number(r.id);
    });
    return max + 1;
  }

  function insertSplitSQL() {
    const a = nextUserId();
    return (
      "INSERT INTO users (id, name, city, age, vip) VALUES\n" +
      "(" + a + ", '新用户甲', '上海', 29, 1),\n" +
      "(" + (a + 1) + ", '新用户乙', '杭州', 31, 0),\n" +
      "(" + (a + 2) + ", '新用户丙', '深圳', 27, 1);"
    );
  }

  function renderPresets() {
    const box = $("presets");
    box.innerHTML = "";
    PRESETS.forEach((p, i) => {
      const b = document.createElement("button");
      b.textContent = i + 1 + ". " + p.title;
      b.addEventListener("click", () => {
        editor.value = p.dynamic === "insert-split" ? insertSplitSQL() : p.sql;
        runSQL();
      });
      box.appendChild(b);
    });
  }

  function setStatus(text, kind) {
    const el = $("statusLine");
    el.textContent = text;
    el.className = "status" + (kind ? " " + kind : "");
  }

  function renderSchema() {
    const list = $("schemaList");
    list.innerHTML = "";
    db.listSchema().forEach((t) => {
      const wrap = document.createElement("div");
      wrap.className = "schema-item";
      const h = document.createElement("h4");
      h.textContent = t.name + "  ·  " + t.rows + " 行";
      h.addEventListener("click", () => {
        editor.value = "SELECT * FROM " + t.name + " LIMIT 50;";
        runSQL();
      });
      wrap.appendChild(h);
      t.columns.forEach((c) => {
        const d = document.createElement("div");
        d.className = "col";
        d.textContent = c.name + "  " + c.type;
        wrap.appendChild(d);
      });
      t.indexes.forEach((idx) => {
        const d = document.createElement("div");
        d.className = "idx";
        d.textContent = "IDX " + idx.name + " (" + idx.column + ")  h=" + idx.height;
        d.addEventListener("click", () => {
          state.currentIndex = idx.name;
          $("indexSelect").value = idx.name;
          drawTree();
        });
        wrap.appendChild(d);
      });
      list.appendChild(wrap);
    });
    const stats = db.listSchema();
    $("topStats").innerHTML =
      "<span>表 " + stats.length + "</span>" +
      "<span>索引 " + db.listIndexes().length + "</span>" +
      "<span>Order " + db.order + "</span>";
  }

  function fillIndexSelect() {
    const sel = $("indexSelect");
    const cur = state.currentIndex;
    sel.innerHTML = "";
    db.listIndexes().forEach((idx) => {
      const opt = document.createElement("option");
      opt.value = idx.name;
      opt.textContent = idx.name + "  ON " + idx.table + "(" + idx.column + ")";
      sel.appendChild(opt);
    });
    if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
    else if (sel.options.length) {
      sel.selectedIndex = 0;
      state.currentIndex = sel.value;
    }
  }

  function currentRows() {
    if (!state.result || !state.result.rows) return [];
    const rows = state.result.rows.slice();
    if (state.sortCol) {
      const col = state.sortCol;
      const dir = state.sortDir;
      rows.sort((a, b) => {
        const va = a[col];
        const vb = b[col];
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
        return String(va).localeCompare(String(vb), "zh") * dir;
      });
    }
    return rows;
  }

  function renderTable() {
    const table = $("resultTable");
    const res = state.result;
    if (!res || !res.columns || !res.columns.length) {
      table.innerHTML = "<tbody><tr><td>" + escapeHtml((res && res.message) || "语句已执行，没有结果集") + "</td></tr></tbody>";
      $("pager").innerHTML = "";
      $("resultMeta").textContent = res ? res.message || "" : "";
      return;
    }
    const rows = currentRows();
    const pages = Math.max(1, Math.ceil(rows.length / state.pageSize));
    if (state.page > pages) state.page = pages;
    const start = (state.page - 1) * state.pageSize;
    const slice = rows.slice(start, start + state.pageSize);
    let html = "<thead><tr>";
    res.columns.forEach((c) => {
      const mark = state.sortCol === c ? (state.sortDir > 0 ? " ▲" : " ▼") : "";
      html += "<th data-col=\"" + escapeHtml(c) + "\">" + escapeHtml(c) + mark + "</th>";
    });
    html += "</tr></thead><tbody>";
    slice.forEach((r) => {
      html += "<tr>";
      res.columns.forEach((c) => {
        const v = r[c];
        html += "<td>" + formatCell(v) + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody>";
    table.innerHTML = html;
    table.querySelectorAll("th").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.getAttribute("data-col");
        if (state.sortCol === col) state.sortDir *= -1;
        else {
          state.sortCol = col;
          state.sortDir = 1;
        }
        renderTable();
      });
    });
    $("resultMeta").textContent = rows.length + " 行 · 第 " + state.page + "/" + pages + " 页";
    $("pager").innerHTML =
      "<button id=\"prevPage\">上一页</button>" +
      "<span>" + (rows.length ? start + 1 : 0) + " – " + Math.min(rows.length, start + state.pageSize) + "</span>" +
      "<button id=\"nextPage\">下一页</button>";
    $("prevPage").onclick = () => {
      if (state.page > 1) {
        state.page -= 1;
        renderTable();
      }
    };
    $("nextPage").onclick = () => {
      if (state.page < pages) {
        state.page += 1;
        renderTable();
      }
    };
  }

  function formatCell(v) {
    if (v == null) return "<i>NULL</i>";
    if (typeof v === "number" && !Number.isInteger(v)) return escapeHtml(String(Math.round(v * 1000) / 1000));
    return escapeHtml(String(v));
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderAst(node, key) {
    if (node == null) return "<div class=\"ast-node\"><span class=\"ast-k\">" + escapeHtml(key || "null") + "</span>: null</div>";
    if (typeof node !== "object") {
      return "<div class=\"ast-node\"><span class=\"ast-k\">" + escapeHtml(key || "") + "</span>: " + escapeHtml(String(node)) + "</div>";
    }
    if (Array.isArray(node)) {
      return (
        "<div class=\"ast-node\"><span class=\"ast-k\">" + escapeHtml(key || "list") + "</span>[" + node.length + "]" +
        node.map((x, i) => renderAst(x, String(i))).join("") +
        "</div>"
      );
    }
    const title = node.type || key || "node";
    const keys = Object.keys(node).filter((k) => k !== "type");
    return (
      "<div class=\"ast-node\"><span class=\"ast-k\">" + escapeHtml(String(title)) + "</span>" +
      keys.map((k) => renderAst(node[k], k)).join("") +
      "</div>"
    );
  }

  function renderExplain(plan) {
    const box = $("tabExplain");
    if (!plan) {
      box.innerHTML = "<div class=\"hint\">执行一条 SQL 后显示物理计划</div>";
      return;
    }
    if (plan.type !== "Select") {
      box.innerHTML = "<div class=\"plan-step\"><b>" + escapeHtml(plan.type) + "</b><div>" + escapeHtml(JSON.stringify(plan)) + "</div></div>";
      return;
    }
    box.innerHTML = plan.steps
      .map((s, i) => {
        const extra = [s.table, s.alias, s.index, s.detail, (s.groupBy || []).join(", "), (s.keys || []).join(", "), s.on, s.having]
          .filter(Boolean)
          .join(" · ");
        return "<div class=\"plan-step\"><b>" + (i + 1) + ". " + escapeHtml(s.op) + "</b><div>" + escapeHtml(extra) + "</div></div>";
      })
      .join("");
  }

  function renderPerf(perf) {
    const box = $("tabPerf");
    if (!perf) {
      box.innerHTML = "<div class=\"hint\">带 WHERE 的查询会同时实测 Seq Scan 与 Index Scan</div>";
      return;
    }
    const seqRows = perf.seq.rowsScanned;
    const idxRows = perf.index.available ? perf.index.rowsFetched : seqRows;
    const maxRows = Math.max(seqRows, idxRows, 1);
    const maxMs = Math.max(perf.seq.ms, perf.index.ms, 0.001);
    box.innerHTML =
      "<div class=\"perf-card\"><b>全表顺序扫描 Seq Scan</b>" +
      "<div>扫描行数 " + seqRows + " · 命中 " + perf.seq.rowsMatched + " · " + perf.seq.ms.toFixed(3) + " ms</div></div>" +
      "<div class=\"perf-card\"><b>B+ 树索引扫描 Index Scan</b>" +
      "<div>" +
      (perf.index.available
        ? "索引 " + perf.index.index + " · 回表 " + perf.index.rowsFetched + " · 叶子扫描 " + perf.index.leafScanned + " · 树高跳跃 " + perf.index.jumps + " · " + perf.index.ms.toFixed(3) + " ms"
        : perf.index.note) +
      "</div></div>" +
      "<div class=\"bar-row\"><span>Seq 行数</span><div class=\"bar seq\"><span style=\"width:" + (seqRows / maxRows) * 100 + "%\"></span></div><span>" + seqRows + "</span></div>" +
      "<div class=\"bar-row\"><span>Index 行数</span><div class=\"bar idx\"><span style=\"width:" + (idxRows / maxRows) * 100 + "%\"></span></div><span>" + idxRows + "</span></div>" +
      "<div class=\"bar-row\"><span>Seq 耗时</span><div class=\"bar seq\"><span style=\"width:" + (perf.seq.ms / maxMs) * 100 + "%\"></span></div><span>" + perf.seq.ms.toFixed(2) + "</span></div>" +
      "<div class=\"bar-row\"><span>Index 耗时</span><div class=\"bar idx\"><span style=\"width:" + (perf.index.ms / maxMs) * 100 + "%\"></span></div><span>" + perf.index.ms.toFixed(2) + "</span></div>";
  }

  function renderHistory() {
    const box = $("historyList");
    box.innerHTML = state.history
      .map((h, i) => {
        return (
          "<div class=\"history-item\" data-i=\"" + i + "\">" +
          "<span class=\"" + (h.ok ? "ok" : "bad") + "\">" + (h.ok ? "OK" : "ERR") + "</span>" +
          "<span>" + h.ms.toFixed(2) + " ms</span>" +
          "<code>" + escapeHtml(h.sql.replace(/\s+/g, " ")) + "</code></div>"
        );
      })
      .join("");
    box.querySelectorAll(".history-item").forEach((el) => {
      el.addEventListener("click", () => {
        const item = state.history[Number(el.getAttribute("data-i"))];
        editor.value = item.sql;
      });
    });
  }

  function layoutTree(tree) {
    const snap = tree.snapshot();
    const byId = {};
    snap.nodes.forEach((n) => {
      byId[n.id] = n;
    });
    const leaves = [];
    let leaf = tree.firstLeaf();
    while (leaf) {
      leaves.push(leaf);
      leaf = leaf.next;
    }
    const nodeW = (n) => Math.max(54, 16 + n.keys.length * 26);
    const gapX = 18;
    const gapY = 78;
    let x = 20;
    const pos = {};
    leaves.forEach((lf) => {
      const w = nodeW(lf);
      pos[lf.id] = { x: x, y: 0, w: w, h: 34, node: lf };
      x += w + gapX;
    });
    function place(node, depth) {
      if (node.leaf) {
        pos[node.id].y = depth * gapY;
        return pos[node.id];
      }
      const kids = node.children.map((c) => place(c, depth + 1));
      const left = kids[0].x;
      const right = kids[kids.length - 1].x + kids[kids.length - 1].w;
      const w = nodeW(node);
      pos[node.id] = {
        x: (left + right) / 2 - w / 2,
        y: depth * gapY,
        w: w,
        h: 34,
        node: node
      };
      return pos[node.id];
    }
    place(tree.root, 0);
    const maxY = Math.max.apply(null, Object.keys(pos).map((id) => pos[id].y)) + 70;
    const maxX = x + 20;
    return { pos: pos, byId: byId, leaves: leaves, width: maxX, height: maxY, snap: snap };
  }

  function drawTree(highlight) {
    const idx = db.getIndex(state.currentIndex);
    const svg = $("treeSvg");
    if (!idx) {
      svg.innerHTML = "";
      $("treeMeta").textContent = "无索引";
      return;
    }
    const tree = idx.tree;
    const lay = layoutTree(tree);
    const hi = highlight || {};
    const pathSet = {};
    (hi.path || []).forEach((n) => {
      pathSet[n.id || n] = 1;
    });
    const leafHit = {};
    (hi.leaves || []).forEach((n) => {
      leafHit[n.id || n] = 1;
    });
    const keyHit = hi.keys || {};
    let html = "<g id=\"treeRoot\" transform=\"translate(" + state.view.x + "," + state.view.y + ") scale(" + state.view.k + ")\">";
    Object.keys(lay.pos).forEach((id) => {
      const p = lay.pos[id];
      const n = p.node;
      if (!n.leaf) {
        n.children.forEach((c) => {
          const cp = lay.pos[c.id];
          html +=
            "<line x1=\"" + (p.x + p.w / 2) + "\" y1=\"" + (p.y + p.h) + "\" x2=\"" + (cp.x + cp.w / 2) + "\" y2=\"" + cp.y +
            "\" stroke=\"#3b5878\" stroke-width=\"1.2\" />";
        });
      }
    });
    for (let i = 0; i < lay.leaves.length - 1; i++) {
      const a = lay.pos[lay.leaves[i].id];
      const b = lay.pos[lay.leaves[i + 1].id];
      const y = a.y + a.h + 16;
      html +=
        "<line x1=\"" + (a.x + a.w) + "\" y1=\"" + y + "\" x2=\"" + b.x + "\" y2=\"" + y +
        "\" stroke=\"#3ddc84\" stroke-width=\"1.6\" stroke-dasharray=\"5 4\" />";
      html +=
        "<polygon points=\"" + (b.x - 1) + "," + y + " " + (b.x - 7) + "," + (y - 3) + " " + (b.x - 7) + "," + (y + 3) +
        "\" fill=\"#3ddc84\" />";
      html +=
        "<polygon points=\"" + (a.x + a.w + 1) + "," + y + " " + (a.x + a.w + 7) + "," + (y - 3) + " " + (a.x + a.w + 7) + "," + (y + 3) +
        "\" fill=\"#3ddc84\" />";
    }
    Object.keys(lay.pos).forEach((id) => {
      const p = lay.pos[id];
      const n = p.node;
      let fill = n.leaf ? "#163f36" : "#173554";
      let stroke = n.leaf ? "#2aa784" : "#4d86c7";
      if (pathSet[n.id]) {
        fill = "#5a4310";
        stroke = "#f0b429";
      }
      if (leafHit[n.id]) {
        fill = "#145c38";
        stroke = "#3ddc84";
      }
      html +=
        "<rect x=\"" + p.x + "\" y=\"" + p.y + "\" width=\"" + p.w + "\" height=\"" + p.h +
        "\" rx=\"6\" fill=\"" + fill + "\" stroke=\"" + stroke + "\" stroke-width=\"1.4\" />";
      const label = n.keys
        .map((k) => {
          const s = String(k);
          return s.length > 6 ? s.slice(0, 6) : s;
        })
        .join(" | ");
      html +=
        "<text x=\"" + (p.x + p.w / 2) + "\" y=\"" + (p.y + 21) +
        "\" text-anchor=\"middle\" fill=\"#e8f4ff\" font-size=\"11\" font-family=\"Consolas, monospace\">" +
        escapeHtml(label || "∅") +
        "</text>";
      if (n.leaf && keyHit[n.id]) {
        html +=
          "<text x=\"" + (p.x + p.w / 2) + "\" y=\"" + (p.y + p.h + 12) +
          "\" text-anchor=\"middle\" fill=\"#3ddc84\" font-size=\"10\">hit</text>";
      }
    });
    html += "</g>";
    svg.innerHTML = html;
    svg.setAttribute("data-w", String(lay.width));
    svg.setAttribute("data-h", String(lay.height));
    $("treeMeta").textContent =
      idx.name + " · Order " + tree.order + " · 高度 " + tree.height() + " · 叶子 " + lay.leaves.length + " · 分裂累计 " + tree.splits;
  }

  function fitTree() {
    const svg = $("treeSvg");
    const vp = $("treeViewport");
    const w = Number(svg.getAttribute("data-w") || 800);
    const h = Number(svg.getAttribute("data-h") || 300);
    const kx = (vp.clientWidth - 24) / w;
    const ky = (vp.clientHeight - 24) / h;
    state.view.k = Math.max(0.12, Math.min(1.2, Math.min(kx, ky)));
    state.view.x = 12;
    state.view.y = 12;
    drawTree(state.lastHighlight);
  }

  function bindTreeNav() {
    const vp = $("treeViewport");
    let drag = null;
    vp.addEventListener("mousedown", (e) => {
      drag = { x: e.clientX, y: e.clientY, vx: state.view.x, vy: state.view.y };
      vp.classList.add("drag");
    });
    window.addEventListener("mousemove", (e) => {
      if (!drag) return;
      state.view.x = drag.vx + (e.clientX - drag.x);
      state.view.y = drag.vy + (e.clientY - drag.y);
      drawTree(state.lastHighlight);
    });
    window.addEventListener("mouseup", () => {
      drag = null;
      vp.classList.remove("drag");
    });
    vp.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      const next = Math.max(0.08, Math.min(2.4, state.view.k * factor));
      state.view.k = next;
      drawTree(state.lastHighlight);
    }, { passive: false });
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function focusRoot() {
    const idx = db.getIndex(state.currentIndex);
    if (!idx) return;
    const lay = layoutTree(idx.tree);
    const p = lay.pos[idx.tree.root.id];
    const vp = $("treeViewport");
    if (!p || !vp) return;
    state.view.k = 0.86;
    state.view.x = vp.clientWidth / 2 - (p.x + p.w / 2) * state.view.k;
    state.view.y = 18;
  }

  function fitHighlight(path, leaves) {
    const idx = db.getIndex(state.currentIndex);
    if (!idx) return;
    const lay = layoutTree(idx.tree);
    const ids = [];
    (path || []).forEach((n) => ids.push(n.id));
    (leaves || []).forEach((n) => ids.push(n.id));
    ids.push(idx.tree.root.id);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    ids.forEach((id) => {
      const p = lay.pos[id];
      if (!p) return;
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + p.w);
      maxY = Math.max(maxY, p.y + p.h + 22);
    });
    if (!isFinite(minX)) {
      focusRoot();
      return;
    }
    const vp = $("treeViewport");
    const k = Math.min(1.05, (vp.clientWidth - 36) / Math.max(80, maxX - minX), (vp.clientHeight - 28) / Math.max(80, maxY - minY));
    state.view.k = Math.max(0.22, k);
    state.view.x = 18 - minX * state.view.k;
    state.view.y = 14 - minY * state.view.k;
  }

  function panToNode(node) {
    const idx = db.getIndex(state.currentIndex);
    if (!idx || !node) return;
    const lay = layoutTree(idx.tree);
    const p = lay.pos[node.id];
    if (!p) return;
    const vp = $("treeViewport");
    if (state.view.k < 0.72) state.view.k = 0.8;
    state.view.x = vp.clientWidth * 0.42 - (p.x + p.w / 2) * state.view.k;
    state.view.y = Math.max(12, Math.min(48, vp.clientHeight * 0.22 - p.y * state.view.k));
  }

  async function playTrace(trace) {
    const token = ++state.animToken;
    if (!trace) return;
    if (trace.index) {
      state.currentIndex = trace.index;
      fillIndexSelect();
    }
    const path = [];
    if (trace.search && trace.search.trace) trace.search.trace.forEach((n) => path.push(n));
    if (trace.range && trace.range.trace) trace.range.trace.forEach((n) => path.push(n));
    const walked = [];
    for (let i = 0; i < path.length; i++) {
      if (token !== state.animToken) return;
      walked.push(path[i]);
      panToNode(path[i]);
      state.lastHighlight = { path: walked.slice() };
      drawTree(state.lastHighlight);
      await sleep(280);
    }
    const leaves = trace.leaves || (trace.range && trace.range.leaves) || [];
    const shown = [];
    for (let i = 0; i < leaves.length; i++) {
      if (token !== state.animToken) return;
      shown.push(leaves[i]);
      panToNode(leaves[i]);
      state.lastHighlight = { path: path, leaves: shown.slice() };
      drawTree(state.lastHighlight);
      await sleep(160);
    }
    if (token !== state.animToken) return;
    if (trace.events && trace.events.length) {
      state.lastHighlight = { path: path, leaves: leaves, split: true };
      const splitText = trace.events.map((e) => e.type + " ↑" + e.promote).join(" · ");
      setStatus($("statusLine").textContent + " · " + splitText, "ok");
    } else {
      state.lastHighlight = { path: path, leaves: leaves };
    }
    state.view.k = 0.8;
    if (leaves.length) panToNode(leaves[0]);
    else if (path.length) panToNode(path[path.length - 1]);
    else focusRoot();
    drawTree(state.lastHighlight);
  }

  function pickIndexFromResult(res) {
    if (res.perf && res.perf.index && res.perf.index.available) return res.perf.index.index;
    if (res.trace && res.trace.index) return res.trace.index;
    return state.currentIndex;
  }

  function runSQL() {
    const sql = editor.value.trim();
    if (!sql) {
      setStatus("请输入 SQL", "err");
      return;
    }
    const t0 = performance.now();
    try {
      const res = db.exec(sql);
      const ms = performance.now() - t0;
      state.result = res;
      state.sortCol = null;
      state.page = 1;
      state.lastTrace = res.trace;
      setStatus(res.message + " · " + ms.toFixed(2) + " ms", "ok");
      $("tabAst").innerHTML = renderAst(MiniSQL.astToTree(res.ast), "AST");
      renderExplain(res.plan);
      renderPerf(res.perf);
      renderTable();
      renderSchema();
      state.currentIndex = pickIndexFromResult(res);
      fillIndexSelect();
      focusRoot();
      drawTree();
      playTrace(normalizeTrace(res.trace));
      state.history.unshift({ sql: sql, ms: ms, ok: true, message: res.message });
      if (state.history.length > 40) state.history.pop();
      renderHistory();
    } catch (err) {
      const ms = performance.now() - t0;
      setStatus(err.message || String(err), "err");
      state.history.unshift({ sql: sql, ms: ms, ok: false, message: err.message });
      if (state.history.length > 40) state.history.pop();
      renderHistory();
    }
  }

  function normalizeTrace(trace) {
    if (!trace) return null;
    if (trace.search || trace.range || trace.events) return trace;
    return trace;
  }

  function exportCSV() {
    if (!state.result || !state.result.columns || !state.result.columns.length) {
      setStatus("没有可导出的结果集", "err");
      return;
    }
    const csv = MiniSQL.toCSV(state.result.columns, currentRows());
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "minisqlite-result.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    setStatus("已导出 CSV", "ok");
  }

  $("btnRun").addEventListener("click", runSQL);
  $("btnCsv").addEventListener("click", exportCSV);
  $("btnClear").addEventListener("click", () => {
    state.result = { columns: [], rows: [], message: "" };
    renderTable();
    setStatus("结果已清空", "");
  });
  $("btnFit").addEventListener("click", fitTree);
  $("btnReplay").addEventListener("click", () => playTrace(normalizeTrace(state.lastTrace)));
  $("indexSelect").addEventListener("change", (e) => {
    state.currentIndex = e.target.value;
    focusRoot();
    drawTree();
  });
  $("orderSeg").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("orderSeg").querySelectorAll("button").forEach((b) => b.classList.remove("on"));
      btn.classList.add("on");
      db.setOrder(Number(btn.getAttribute("data-order")));
      renderSchema();
      fillIndexSelect();
      focusRoot();
      drawTree();
      setStatus("已按 Order " + db.order + " 重建全部 B+ 树索引", "ok");
    });
  });
  $("inspectTabs").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("inspectTabs").querySelectorAll("button").forEach((b) => b.classList.remove("on"));
      btn.classList.add("on");
      ["ast", "explain", "perf"].forEach((name) => {
        $("tab" + name.charAt(0).toUpperCase() + name.slice(1)).classList.toggle("hidden", btn.getAttribute("data-tab") !== name);
      });
    });
  });
  editor.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runSQL();
    }
  });

  renderPresets();
  renderSchema();
  fillIndexSelect();
  bindTreeNav();
  focusRoot();
  drawTree();
  runSQL();
})();
