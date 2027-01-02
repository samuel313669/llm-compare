(function () {
  "use strict";

  const TYPE_META = {
    trigger: { badge: "TRIGGER", color: "#ff8a4c", title: "Webhook 触发器" },
    transform: { badge: "TRANSFORM", color: "#5b8cff", title: "JSON 映射清洗" },
    router: { badge: "ROUTER", color: "#b57bff", title: "条件路由器" },
    split: { badge: "SPLIT", color: "#2dd4bf", title: "批量拆分" },
    aggregate: { badge: "AGGREGATE", color: "#2dd4bf", title: "批量聚合" },
    delay: { badge: "DELAY", color: "#f5b942", title: "延迟 / 限流" },
    retry: { badge: "RETRY", color: "#fb923c", title: "指数退避重试" },
    action: { badge: "ACTION", color: "#3dd68c", title: "外部动作" },
    error: { badge: "DLQ", color: "#ff5d6c", title: "Error Handler" }
  };

  const SAMPLE_REGULAR = {
    event: "order.created",
    orderId: "ORD-10021",
    amount: 268,
    country: "us",
    currency: "USD",
    customer: { name: "  alice chen  ", email: " Alice@Shop.Example " },
    items: [
      { sku: "TEE-01", name: "Classic Tee", qty: 2, price: 89 },
      { sku: "CAP-09", name: "Logo Cap", qty: 1, price: 90 }
    ]
  };
  const SAMPLE_VIP = {
    event: "order.created",
    orderId: "ORD-88001",
    amount: 4280,
    country: "cn",
    currency: "CNY",
    coupon: "VIP10",
    customer: { name: "  王伟  ", email: " Wei.Wang@VIP.Example " },
    items: [
      { sku: "NB-PRO", name: "笔记本 Pro", qty: 1, price: 2999 },
      { sku: "HS-MAX", name: "降噪耳机", qty: 2, price: 640.5 }
    ]
  };
  const SAMPLE_FAULT = {
    event: "order.created",
    orderId: "ORD-50377",
    amount: 520,
    country: "CN",
    currency: "CNY",
    customer: { name: "  李娜 ", email: "李娜@retry.example" },
    items: [
      { sku: "BK-22", name: "机械键盘", qty: 1, price: 520 }
    ]
  };

  const state = {
    nodes: [],
    edges: [],
    camera: { x: 40, y: 30, zoom: 0.72 },
    selectedNode: null,
    selectedEdge: null,
    connecting: null,
    runs: [],
    db: [],
    slack: [],
    mail: [],
    dlq: [],
    running: false,
    cronOn: false,
    cronTimer: null,
    histOpen: true,
    seq: 1,
    logs: []
  };

  const viewport = document.getElementById("viewport");
  const world = document.getElementById("world");
  const nodesEl = document.getElementById("nodes");
  const edgesSvg = document.getElementById("edges");
  const packetsSvg = document.getElementById("packets");
  const inspector = document.getElementById("inspector");
  const runStatus = document.getElementById("runStatus");

  function uid(prefix) { return prefix + "-" + (state.seq++); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  function nowIso() { return new Date().toISOString().replace("T", " ").slice(0, 19); }
  function getPath(obj, path) {
    if (!path) return obj;
    return String(path).split(".").reduce((a, k) => (a == null ? undefined : a[k]), obj);
  }
  function setPath(obj, path, value) {
    const parts = String(path).split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (typeof cur[parts[i]] !== "object" || cur[parts[i]] == null) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }
  function flatten(obj, prefix, out) {
    out = out || {};
    prefix = prefix || "";
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      const keys = Object.keys(obj);
      if (!keys.length && prefix) out[prefix] = obj;
      keys.forEach((k) => flatten(obj[k], prefix ? prefix + "." + k : k, out));
    } else if (Array.isArray(obj)) {
      obj.forEach((v, i) => flatten(v, prefix + "[" + i + "]", out));
      if (!obj.length && prefix) out[prefix] = [];
    } else if (prefix) out[prefix] = obj;
    return out;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function log(msg) {
    state.logs.push(nowIso() + "  " + msg);
    if (state.logs.length > 200) state.logs.shift();
  }

  function defaultConfig(type) {
    if (type === "trigger") return { mode: "webhook", cron: "*/1 * * * *", intervalSec: 20 };
    if (type === "transform") {
      return {
        mappings: [
          { from: "customer.email", to: "email", op: "trimLower" },
          { from: "customer.name", to: "customerName", op: "trim" },
          { from: "country", to: "country", op: "upper" },
          { from: "amount", to: "amount", op: "number" }
        ],
        discountRate: 0.1,
        discountWhen: "amount>=1000",
        serialPrefix: "HF"
      };
    }
    if (type === "router") {
      return {
        mode: "exclusive",
        rules: [
          { name: "VIP 通道", field: "amount", op: ">=", value: "1000", port: "vip" },
          { name: "国内物流", field: "country", op: "==", value: "CN", port: "cn" }
        ],
        fallback: "default"
      };
    }
    if (type === "split") return { arrayPath: "items" };
    if (type === "aggregate") return { sumPath: "lineItem.price", qtyPath: "lineItem.qty" };
    if (type === "delay") return { delayMs: 420, bucketSize: 5, refillPerSec: 2, tokens: 5, lastRefill: Date.now() };
    if (type === "retry") return { maxRetries: 3, baseDelayMs: 400 };
    if (type === "action") return { channels: ["db", "slack"], failMode: "none" };
    if (type === "error") return { notify: "email" };
    return {};
  }

  function makeNode(type, x, y, title) {
    const meta = TYPE_META[type];
    return {
      id: uid("n"),
      type, x, y,
      title: title || meta.title,
      config: defaultConfig(type),
      status: "idle",
      count: 0,
      duration: 0,
      lastInput: null,
      lastOutput: null,
      retryLit: 0,
      delayLeft: 0,
      delayTotal: 0
    };
  }

  function demoWorkflow() {
    state.seq = 1;
    const n1 = makeNode("trigger", 36, 64, "Webhook 触发器");
    const n2 = makeNode("transform", 268, 64, "订单字段清洗");
    const n3 = makeNode("router", 500, 64, "金额 / 国家路由");
    const n4 = makeNode("split", 732, 64, "拆分商品明细");
    const n5 = makeNode("delay", 732, 248, "仓配延迟限流");
    const n6 = makeNode("aggregate", 964, 248, "汇总件数金额");
    const n7 = makeNode("retry", 1196, 248, "API 重试守卫");
    const n8 = makeNode("action", 1428, 228, "写入库并通知 Slack");
    const n9 = makeNode("error", 1428, 400, "死信告警邮件");
    n1.id = "n-webhook"; n2.id = "n-transform"; n3.id = "n-router"; n4.id = "n-split";
    n5.id = "n-delay"; n6.id = "n-aggregate"; n7.id = "n-retry"; n8.id = "n-action"; n9.id = "n-dlq";
    state.nodes = [n1, n2, n3, n4, n5, n6, n7, n8, n9];
    state.edges = [
      { id: "e1", from: n1.id, to: n2.id, fromPort: "out", toPort: "in" },
      { id: "e2", from: n2.id, to: n3.id, fromPort: "out", toPort: "in" },
      { id: "e3", from: n3.id, to: n4.id, fromPort: "vip", toPort: "in" },
      { id: "e4", from: n3.id, to: n4.id, fromPort: "cn", toPort: "in" },
      { id: "e5", from: n3.id, to: n4.id, fromPort: "default", toPort: "in" },
      { id: "e6", from: n4.id, to: n5.id, fromPort: "out", toPort: "in" },
      { id: "e7", from: n5.id, to: n6.id, fromPort: "out", toPort: "in" },
      { id: "e8", from: n6.id, to: n7.id, fromPort: "out", toPort: "in" },
      { id: "e9", from: n7.id, to: n8.id, fromPort: "success", toPort: "in" },
      { id: "e10", from: n7.id, to: n9.id, fromPort: "error", toPort: "in" }
    ];
    state.selectedNode = n1.id;
    state.selectedEdge = null;
  }

  function nodeById(id) { return state.nodes.find((n) => n.id === id); }
  function outPorts(node) {
    if (node.type === "router") return ["vip", "cn", "default"];
    if (node.type === "retry") return ["success", "error"];
    if (node.type === "error") return [];
    return ["out"];
  }
  function portOffset(node, port, isOut) {
    const w = 220, h = nodeHeight(node);
    if (!isOut) return { x: node.x, y: node.y + h / 2 };
    const ports = outPorts(node);
    const i = Math.max(0, ports.indexOf(port));
    const y = node.y + ((i + 1) / (ports.length + 1)) * h;
    return { x: node.x + w, y };
  }
  function nodeHeight(node) {
    if (node.type === "retry") return 112;
    if (node.type === "delay") return 108;
    if (node.type === "router") return 108;
    return 92;
  }

  function applyCamera() {
    world.style.transform = "translate(" + state.camera.x + "px," + state.camera.y + "px) scale(" + state.camera.zoom + ")";
  }

  function bezierPath(a, b) {
    const dx = b.x - a.x;
    if (dx > 36) {
      const c = Math.max(56, dx * 0.5);
      return "M " + a.x + " " + a.y + " C " + (a.x + c) + " " + a.y + ", " + (b.x - c) + " " + b.y + ", " + b.x + " " + b.y;
    }
    const rail = Math.max(a.x, b.x) + 42;
    const midY = (a.y + b.y) / 2;
    return "M " + a.x + " " + a.y +
      " C " + rail + " " + a.y + ", " + rail + " " + midY + ", " + rail + " " + midY +
      " C " + rail + " " + b.y + ", " + (b.x - 42) + " " + b.y + ", " + b.x + " " + b.y;
  }

  function renderEdges() {
    let html = "";
    state.edges.forEach((e) => {
      const from = nodeById(e.from), to = nodeById(e.to);
      if (!from || !to) return;
      const a = portOffset(from, e.fromPort, true);
      const b = portOffset(to, "in", false);
      const d = bezierPath(a, b);
      const cls = "edge" + (e.active ? " active" : "") + (e.err ? " err" : "") + (state.selectedEdge === e.id ? " sel" : "");
      html += '<path class="edge-hit" data-edge="' + e.id + '" d="' + d + '"></path>';
      html += '<path class="' + cls + '" id="path-' + e.id + '" d="' + d + '"></path>';
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 8;
      if (from.type === "router" || from.type === "retry") {
        html += '<text x="' + mx + '" y="' + my + '" fill="#8b95a8" font-size="10" text-anchor="middle">' + e.fromPort + "</text>";
      }
    });
    if (state.connecting) {
      const from = nodeById(state.connecting.from);
      if (from) {
        const a = portOffset(from, state.connecting.fromPort, true);
        const b = state.connecting.cursor;
        html += '<path class="edge active" d="' + bezierPath(a, b) + '"></path>';
      }
    }
    edgesSvg.innerHTML = html;
  }

  function renderNodes() {
    nodesEl.innerHTML = state.nodes.map((n) => {
      const meta = TYPE_META[n.type];
      const ports = outPorts(n).map((p, i, arr) => {
        const top = ((i + 1) / (arr.length + 1)) * 100;
        return '<div class="port out" data-node="' + n.id + '" data-port="' + p + '" style="top:' + top + '%;margin-top:-6px" title="' + p + '"></div>';
      }).join("");
      const inPort = n.type === "trigger" ? "" : '<div class="port in" data-node="' + n.id + '" data-port="in"></div>';
      let extra = "";
      if (n.type === "retry") {
        extra += '<div class="retry-row">' + [1, 2, 3].map((k) => '<span class="rb' + (n.retryLit >= k ? " on" : "") + '">Retry #' + k + "</span>").join("") + "</div>";
      }
      if (n.type === "delay") {
        const pct = n.delayTotal ? (1 - n.delayLeft / n.delayTotal) : 0;
        const dash = 2 * Math.PI * 11;
        extra += '<div class="tokens">tokens ' + Math.max(0, n.config.tokens | 0) + "/" + n.config.bucketSize + "</div>";
        extra += '<div class="ring-wrap"><svg width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="11" fill="none" stroke="#3a4150" stroke-width="3"/><circle cx="14" cy="14" r="11" fill="none" stroke="#f5b942" stroke-width="3" stroke-dasharray="' + dash + '" stroke-dashoffset="' + (dash * (1 - pct)) + '" transform="rotate(-90 14 14)"/></svg></div>';
      }
      const sub = nodeSubtitle(n);
      return '<div class="node ' + n.status + (state.selectedNode === n.id ? " sel" : "") + '" data-id="' + n.id + '" style="left:' + n.x + "px;top:" + n.y + "px;min-height:" + nodeHeight(n) + 'px">' +
        '<div class="count">' + n.count + "</div>" +
        '<div class="node-top"><span class="badge" style="background:' + meta.color + '">' + meta.badge + '</span><span class="light ' + n.status + '"></span></div>' +
        "<h3>" + escapeHtml(n.title) + "</h3>" +
        '<div class="sub">' + escapeHtml(sub) + "</div>" +
        extra +
        '<div class="dur">' + (n.duration ? n.duration + " ms" : "") + "</div>" +
        inPort + ports +
        "</div>";
    }).join("");
  }

  function nodeSubtitle(n) {
    if (n.type === "trigger") return n.config.mode === "cron" ? "Cron " + n.config.cron : "接收 JSON 事件";
    if (n.type === "transform") return (n.config.mappings || []).length + " 条映射 · 折扣 " + n.config.discountRate;
    if (n.type === "router") return (n.config.mode === "concurrent" ? "并发" : "排他") + " · " + (n.config.rules || []).length + " 条规则";
    if (n.type === "split") return "拆分 " + n.config.arrayPath + "[]";
    if (n.type === "aggregate") return "汇总件数与总价";
    if (n.type === "delay") return n.config.delayMs + " ms · 令牌桶 " + n.config.bucketSize;
    if (n.type === "retry") return "最多 " + n.config.maxRetries + " 次 · 基础 " + n.config.baseDelayMs + " ms";
    if (n.type === "action") return (n.config.channels || []).join(" + ");
    if (n.type === "error") return "DLQ 告警分支";
    return "";
  }

  function renderInspector() {
    const n = nodeById(state.selectedNode);
    if (!n) {
      inspector.innerHTML = '<div class="empty">点击画布节点，查看配置、Input JSON 与 Output JSON 字段 Diff。</div>';
      return;
    }
    inspector.innerHTML =
      "<h2>" + escapeHtml(n.title) + "</h2>" +
      '<div style="color:var(--muted);margin-bottom:8px">' + TYPE_META[n.type].badge + " · " + n.id + "</div>" +
      '<div class="tabs"><button class="tab on">Input / Output Diff</button></div>' +
      diffView(n.lastInput, n.lastOutput) +
      '<div class="panel-h" style="padding-left:0">节点配置</div>' +
      configForm(n) +
      '<div class="panel-h" style="padding-left:0">最近日志</div>' +
      state.logs.slice(-8).map((l) => '<div class="logline">' + escapeHtml(l) + "</div>").join("");
    bindConfigForm(n);
  }

  function configForm(n) {
    if (n.type === "trigger") {
      return '<label>模式</label><select data-k="mode"><option value="webhook"' + (n.config.mode === "webhook" ? " selected" : "") + '>Webhook</option><option value="cron"' + (n.config.mode === "cron" ? " selected" : "") + '>Cron</option></select>' +
        '<label>Cron 表达式</label><input type="text" data-k="cron" value="' + escapeHtml(n.config.cron) + '">' +
        '<label>下次触发预览</label><div class="tree">' + nextCronTimes(n.config.cron, 5).map(escapeHtml).join("<br>") + "</div>" +
        '<div style="margin-top:8px"><button class="btn" id="manualFire">手动注入当前 JSON</button></div>';
    }
    if (n.type === "transform") {
      const rows = (n.config.mappings || []).map((m, i) =>
        '<div class="rule"><div class="row2"><input data-map="' + i + '" data-f="from" value="' + escapeHtml(m.from) + '"><input data-map="' + i + '" data-f="to" value="' + escapeHtml(m.to) + '"></div>' +
        '<select data-map="' + i + '" data-f="op" style="margin-top:6px">' +
        ["none", "trim", "upper", "lower", "trimLower", "number"].map((op) => '<option' + (m.op === op ? " selected" : "") + ">" + op + "</option>").join("") +
        "</select></div>"
      ).join("");
      return rows +
        '<label>折扣率</label><input type="number" step="0.01" data-k="discountRate" value="' + n.config.discountRate + '">' +
        '<label>折扣条件（amount&gt;=N）</label><input type="text" data-k="discountWhen" value="' + escapeHtml(n.config.discountWhen) + '">' +
        '<button class="btn" id="addMap" style="margin-top:8px">添加映射</button>';
    }
    if (n.type === "router") {
      const rules = (n.config.rules || []).map((r, i) =>
        '<div class="rule"><input data-rule="' + i + '" data-f="name" value="' + escapeHtml(r.name) + '">' +
        '<div class="row2" style="margin-top:6px"><input data-rule="' + i + '" data-f="field" value="' + escapeHtml(r.field) + '"><select data-rule="' + i + '" data-f="op">' +
        ["==", "!=", ">", ">=", "<", "<=", "contains"].map((op) => '<option' + (r.op === op ? " selected" : "") + ">" + op + "</option>").join("") +
        '</select></div><div class="row2" style="margin-top:6px"><input data-rule="' + i + '" data-f="value" value="' + escapeHtml(r.value) + '"><select data-rule="' + i + '" data-f="port">' +
        ["vip", "cn", "default"].map((p) => '<option' + (r.port === p ? " selected" : "") + ">" + p + "</option>").join("") +
        "</select></div></div>"
      ).join("");
      return '<label>模式</label><select data-k="mode"><option value="exclusive"' + (n.config.mode === "exclusive" ? " selected" : "") + '>排他 first-match</option><option value="concurrent"' + (n.config.mode === "concurrent" ? " selected" : "") + ">并发 multi-match</option></select>" +
        rules + '<button class="btn" id="addRule">添加规则</button>';
    }
    if (n.type === "split") return '<label>数组路径</label><input type="text" data-k="arrayPath" value="' + escapeHtml(n.config.arrayPath) + '">';
    if (n.type === "delay") {
      return '<label>延迟毫秒</label><input type="number" data-k="delayMs" value="' + n.config.delayMs + '">' +
        '<label>令牌桶容量</label><input type="number" data-k="bucketSize" value="' + n.config.bucketSize + '">' +
        '<label>每秒补充</label><input type="number" data-k="refillPerSec" value="' + n.config.refillPerSec + '">';
    }
    if (n.type === "retry") {
      return '<label>最大重试次数</label><input type="number" data-k="maxRetries" value="' + n.config.maxRetries + '">' +
        '<label>基础退避间隔 ms</label><input type="number" data-k="baseDelayMs" value="' + n.config.baseDelayMs + '">';
    }
    if (n.type === "action") {
      return '<label>落地通道（逗号分隔 db,slack,email）</label><input type="text" data-k="channelsText" value="' + escapeHtml((n.config.channels || []).join(",")) + '">';
    }
    return '<div class="empty">此节点使用运行期策略，可在左侧修改标题相关行为。</div>';
  }

  function bindConfigForm(n) {
    inspector.querySelectorAll("[data-k]").forEach((el) => {
      el.addEventListener("change", () => {
        const k = el.getAttribute("data-k");
        let v = el.value;
        if (el.type === "number") v = Number(v);
        if (k === "channelsText") n.config.channels = v.split(",").map((s) => s.trim()).filter(Boolean);
        else n.config[k] = v;
        renderNodes(); renderInspector();
      });
    });
    inspector.querySelectorAll("[data-map]").forEach((el) => {
      el.addEventListener("change", () => {
        const i = Number(el.getAttribute("data-map"));
        n.config.mappings[i][el.getAttribute("data-f")] = el.value;
        renderNodes();
      });
    });
    inspector.querySelectorAll("[data-rule]").forEach((el) => {
      el.addEventListener("change", () => {
        const i = Number(el.getAttribute("data-rule"));
        n.config.rules[i][el.getAttribute("data-f")] = el.value;
        renderNodes();
      });
    });
    const addMap = document.getElementById("addMap");
    if (addMap) addMap.onclick = () => { n.config.mappings.push({ from: "orderId", to: "orderId", op: "none" }); renderInspector(); };
    const addRule = document.getElementById("addRule");
    if (addRule) addRule.onclick = () => { n.config.rules.push({ name: "新规则", field: "amount", op: ">=", value: "0", port: "default" }); renderInspector(); };
    const manual = document.getElementById("manualFire");
    if (manual) manual.onclick = () => startRun(clone(SAMPLE_REGULAR), "手动触发");
  }

  function valueClass(v) {
    if (typeof v === "string") return "s";
    if (typeof v === "number") return "n";
    if (typeof v === "boolean") return "b";
    return "";
  }

  function renderTree(obj, diffMap, path) {
    path = path || "";
    if (obj == null || typeof obj !== "object") {
      const mark = diffMap && diffMap[path] ? " " + diffMap[path] : "";
      return '<div class="' + mark + '"><span class="' + valueClass(obj) + '">' + escapeHtml(JSON.stringify(obj)) + "</span></div>";
    }
    const keys = Array.isArray(obj) ? obj.map((_, i) => i) : Object.keys(obj);
    return keys.map((k) => {
      const p = path ? (Array.isArray(obj) ? path + "[" + k + "]" : path + "." + k) : (Array.isArray(obj) ? "[" + k + "]" : String(k));
      const v = obj[k];
      const mark = diffMap && diffMap[p] ? diffMap[p] : "";
      if (v && typeof v === "object") {
        return '<div class="' + mark + '"><span class="fold">▾</span> <span class="k">' + escapeHtml(String(k)) + "</span>" + renderTree(v, diffMap, p) + "</div>";
      }
      return '<div class="' + mark + '"><span class="k">' + escapeHtml(String(k)) + '</span>: <span class="' + valueClass(v) + '">' + escapeHtml(JSON.stringify(v)) + "</span></div>";
    }).join("");
  }

  function diffView(input, output) {
    if (!input && !output) return '<div class="empty">该节点尚未执行。</div>';
    const a = flatten(input || {});
    const b = flatten(output || {});
    const inMarks = {}, outMarks = {};
    Object.keys(a).forEach((k) => {
      if (!(k in b)) inMarks[k] = "del";
      else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) inMarks[k] = "chg";
    });
    Object.keys(b).forEach((k) => {
      if (!(k in a)) outMarks[k] = "add";
      else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) outMarks[k] = "chg";
    });
    Object.keys(input || {}).forEach((k) => {
      if (output && JSON.stringify(input[k]) !== JSON.stringify(output[k]) && output[k] !== undefined && typeof input[k] === "object") inMarks[k] = inMarks[k] || "chg";
    });
    return '<div class="diff-wrap"><div><div class="panel-h" style="padding-left:0">Input JSON</div><div class="tree">' + renderTree(input || {}, inMarks, "") +
      '</div></div><div><div class="panel-h" style="padding-left:0">Output JSON</div><div class="tree">' + renderTree(output || {}, outMarks, "") + "</div></div></div>";
  }

  function renderHistory() {
    document.getElementById("histMeta").textContent = state.runs.length + " 次运行 · DB " + state.db.length + " · Slack " + state.slack.length + " · DLQ " + state.dlq.length;
    const body = document.getElementById("histBody");
    if (!state.histOpen) { body.innerHTML = ""; return; }
    if (!state.runs.length) { body.innerHTML = '<div class="empty" style="padding:12px">尚无执行记录。点击顶部按钮注入事件。</div>'; return; }
    body.innerHTML = "<table><thead><tr><th>时间</th><th>事件类型</th><th>最终状态</th><th>总耗时</th><th>重试</th><th>路由</th><th></th></tr></thead><tbody>" +
      state.runs.map((r) => {
        const tag = r.status === "成功" ? "ok" : r.status === "重试后成功" ? "retry" : "err";
        return "<tr><td>" + escapeHtml(r.time) + "</td><td>" + escapeHtml(r.eventType) + '</td><td><span class="tag ' + tag + '">' + escapeHtml(r.status) +
          "</span></td><td>" + r.duration + " ms</td><td>" + r.retries + "</td><td>" + escapeHtml(r.route || "-") +
          '</td><td><button class="btn" data-replay="' + r.id + '">回放快照</button></td></tr>';
      }).join("") + "</tbody></table>";
    body.querySelectorAll("[data-replay]").forEach((btn) => {
      btn.onclick = () => replayRun(btn.getAttribute("data-replay"));
    });
  }

  function renderSidePanels() {
    document.getElementById("slackBody").innerHTML = state.slack.length ? state.slack.map((m) =>
      '<div class="slack-msg"><div class="who">HookFlow Bot · ' + escapeHtml(m.time) + '</div><div class="txt">' + escapeHtml(m.text) + "</div></div>"
    ).join("") : '<div class="empty">频道还没有消息。</div>';
    document.getElementById("dbBody").innerHTML = state.db.length ?
      '<table class="dbtable"><thead><tr><th>流水号</th><th>订单</th><th>客户</th><th>金额</th><th>路由</th><th>件数</th></tr></thead><tbody>' +
      state.db.map((r) => "<tr><td>" + escapeHtml(r.serialNo) + "</td><td>" + escapeHtml(r.orderId) + "</td><td>" + escapeHtml(r.customerName || "") +
        "</td><td>" + escapeHtml(String(r.discountedAmount != null ? r.discountedAmount : r.amount)) + "</td><td>" + escapeHtml(r.route || "") +
        "</td><td>" + escapeHtml(String(r.totalQty != null ? r.totalQty : "")) + "</td></tr>").join("") + "</tbody></table>"
      : '<div class="empty">表中暂无记录。</div>';
    document.getElementById("mailBody").innerHTML = state.mail.length ? state.mail.map((m) =>
      '<div class="mail"><b>' + escapeHtml(m.subject) + "</b><div style='color:var(--muted);margin:4px 0'>" + escapeHtml(m.time) + "</div><div>" + escapeHtml(m.body) + "</div></div>"
    ).join("") : '<div class="empty">收件箱为空。</div>';
    document.getElementById("dlqBody").innerHTML = state.dlq.length ? state.dlq.map((d) =>
      '<div class="mail"><b>' + escapeHtml(d.orderId || "unknown") + "</b><div>" + escapeHtml(d.error) + "</div><pre class='tree'>" + escapeHtml(JSON.stringify(d.payload, null, 2)) + "</pre></div>"
    ).join("") : '<div class="empty">死信队列为空。</div>';
  }

  function renderAll() {
    applyCamera();
    renderNodes();
    renderEdges();
    renderInspector();
    renderHistory();
    renderSidePanels();
  }

  function screenToWorld(sx, sy) {
    const rect = viewport.getBoundingClientRect();
    return {
      x: (sx - rect.left - state.camera.x) / state.camera.zoom,
      y: (sy - rect.top - state.camera.y) / state.camera.zoom
    };
  }

  function fitView() {
    if (!state.nodes.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    state.nodes.forEach((n) => {
      minX = Math.min(minX, n.x); minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + 250); maxY = Math.max(maxY, n.y + 140);
    });
    const vw = viewport.clientWidth, vh = viewport.clientHeight;
    const zoom = Math.min(1.05, Math.max(0.55, Math.min((vw - 48) / (maxX - minX + 64), (vh - 48) / (maxY - minY + 64))));
    state.camera.zoom = zoom;
    state.camera.x = (vw - (maxX + minX) * zoom) / 2;
    state.camera.y = (vh - (maxY + minY) * zoom) / 2;
    applyCamera();
  }

  function autoLayout() {
    const incoming = {};
    state.nodes.forEach((n) => { incoming[n.id] = 0; });
    state.edges.forEach((e) => { incoming[e.to] = (incoming[e.to] || 0) + 1; });
    const layers = {};
    const q = state.nodes.filter((n) => !incoming[n.id]).map((n) => n.id);
    q.forEach((id) => { layers[id] = 0; });
    const seen = new Set(q);
    while (q.length) {
      const id = q.shift();
      state.edges.filter((e) => e.from === id).forEach((e) => {
        layers[e.to] = Math.max(layers[e.to] || 0, (layers[id] || 0) + 1);
        if (!seen.has(e.to)) { seen.add(e.to); q.push(e.to); }
      });
    }
    const buckets = {};
    state.nodes.forEach((n) => {
      const L = layers[n.id] || 0;
      (buckets[L] || (buckets[L] = [])).push(n);
    });
    Object.keys(buckets).forEach((L) => {
      buckets[L].forEach((n, i) => {
        n.x = 80 + Number(L) * 260;
        n.y = 90 + i * 150;
      });
    });
    renderAll();
    fitView();
  }

  function compare(left, op, right) {
    const ln = Number(left), rn = Number(right);
    const bothNum = left !== "" && right !== "" && !Number.isNaN(ln) && !Number.isNaN(rn) && String(left).trim() !== "" && !isNaN(ln);
    const a = bothNum ? ln : String(left);
    const b = bothNum ? rn : String(right);
    if (op === "==") return String(left) === String(right) || a === b;
    if (op === "!=") return !(String(left) === String(right) || a === b);
    if (op === ">") return a > b;
    if (op === ">=") return a >= b;
    if (op === "<") return a < b;
    if (op === "<=") return a <= b;
    if (op === "contains") return String(left).indexOf(String(right)) >= 0;
    return false;
  }

  function applyOp(value, op) {
    if (value == null) return value;
    if (op === "trim") return String(value).trim();
    if (op === "upper") return String(value).trim().toUpperCase();
    if (op === "lower") return String(value).trim().toLowerCase();
    if (op === "trimLower") return String(value).trim().toLowerCase();
    if (op === "number") return Number(value);
    return value;
  }

  function matchDiscount(payload, expr) {
    const m = String(expr || "").match(/amount\s*>=\s*(\d+(?:\.\d+)?)/);
    if (!m) return false;
    return Number(payload.amount) >= Number(m[1]);
  }

  async function flyPacket(edge, label, color) {
    const path = document.getElementById("path-" + edge.id);
    if (!path) { await sleep(180); return; }
    edge.active = true;
    renderEdges();
    const len = path.getTotalLength();
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c.setAttribute("r", "7");
    c.setAttribute("class", "packet");
    c.setAttribute("fill", color || "#7ad7ff");
    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("class", "packet-label");
    t.setAttribute("dx", "10");
    t.setAttribute("dy", "-8");
    t.textContent = label || "JSON";
    g.appendChild(c); g.appendChild(t);
    packetsSvg.appendChild(g);
    const dur = 360;
    const t0 = performance.now();
    await new Promise((resolve) => {
      function frame(now) {
        const p = Math.min(1, (now - t0) / dur);
        const pt = path.getPointAtLength(p * len);
        c.setAttribute("cx", pt.x); c.setAttribute("cy", pt.y);
        t.setAttribute("x", pt.x); t.setAttribute("y", pt.y);
        if (p < 1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
    g.remove();
    edge.active = false;
    renderEdges();
  }

  function refillTokens(node) {
    const cfg = node.config;
    const now = Date.now();
    const elapsed = (now - (cfg.lastRefill || now)) / 1000;
    cfg.tokens = Math.min(cfg.bucketSize, (cfg.tokens || 0) + elapsed * cfg.refillPerSec);
    cfg.lastRefill = now;
  }

  async function processNode(node, input, run) {
    const payload = clone(input);
    if (node.type === "trigger") {
      return { ...payload, _triggerAt: nowIso(), _eventType: run.eventType };
    }
    if (node.type === "transform") {
      const out = clone(payload);
      (node.config.mappings || []).forEach((m) => {
        const raw = getPath(payload, m.from);
        setPath(out, m.to, applyOp(raw, m.op));
      });
      const rate = Number(node.config.discountRate) || 0;
      const discounted = matchDiscount(out, node.config.discountWhen) ? Number(out.amount) * (1 - rate) : Number(out.amount);
      out.discountRate = matchDiscount(out, node.config.discountWhen) ? rate : 0;
      out.discountedAmount = Math.round(discounted * 100) / 100;
      out.serialNo = (node.config.serialPrefix || "HF") + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.floor(Math.random() * 900 + 100);
      out.cleaned = true;
      return out;
    }
    if (node.type === "router") {
      const hits = [];
      (node.config.rules || []).forEach((r) => {
        const left = getPath(payload, r.field);
        if (compare(left, r.op, r.value)) hits.push(r);
      });
      let ports;
      if (node.config.mode === "concurrent") ports = hits.length ? hits.map((h) => h.port) : [node.config.fallback || "default"];
      else ports = [hits.length ? hits[0].port : (node.config.fallback || "default")];
      const route = ports[0];
      run.route = (hits[0] && hits[0].name) || "常规通道";
      return { data: { ...payload, route, matchedRules: hits.map((h) => h.name) }, ports };
    }
    if (node.type === "split") {
      const arr = getPath(payload, node.config.arrayPath || "items");
      const items = Array.isArray(arr) ? arr : [payload];
      const splitId = uid("sp");
      return {
        split: true,
        items: items.map((item, i) => {
          const child = clone(payload);
          child.lineItem = clone(item);
          child._split = { id: splitId, index: i, total: items.length };
          return child;
        })
      };
    }
    if (node.type === "aggregate") {
      const key = (payload._split && payload._split.id) || "single";
      if (!run.agg[node.id]) run.agg[node.id] = {};
      if (!run.agg[node.id][key]) run.agg[node.id][key] = [];
      run.agg[node.id][key].push(clone(payload));
      const total = (payload._split && payload._split.total) || 1;
      if (run.agg[node.id][key].length < total) return { wait: true };
      const parts = run.agg[node.id][key];
      const items = parts.map((p) => clone(p.lineItem || p));
      const totalQty = items.reduce((s, it) => s + Number(it.qty || 1), 0);
      const totalPrice = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0);
      const out = clone(parts[0]);
      delete out.lineItem;
      delete out._split;
      out.items = items;
      out.totalQty = totalQty;
      out.totalPrice = Math.round(totalPrice * 100) / 100;
      out.aggregated = true;
      return out;
    }
    if (node.type === "delay") {
      refillTokens(node);
      while (node.config.tokens < 1) {
        node.status = "retry";
        renderNodes();
        await sleep(120);
        refillTokens(node);
      }
      node.config.tokens -= 1;
      const ms = Number(node.config.delayMs) || 0;
      node.delayTotal = ms;
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        node.delayLeft = Math.max(0, ms - (Date.now() - t0));
        renderNodes();
        await sleep(40);
      }
      node.delayLeft = 0;
      return { ...payload, delayedMs: ms, tokensLeft: Math.floor(node.config.tokens) };
    }
    if (node.type === "action") {
      run.actionAttempts = (run.actionAttempts || 0) + 1;
      const shouldFail = run.faultMode === "always" || (run.faultMode === "flaky" && run.actionAttempts <= 2);
      await sleep(180);
      if (shouldFail) {
        const err = new Error("外部 API 503 超时");
        err.code = 503;
        throw err;
      }
      const channels = node.config.channels || [];
      if (channels.indexOf("db") >= 0) {
        state.db.unshift({
          serialNo: payload.serialNo || uid("HF"),
          orderId: payload.orderId,
          customerName: payload.customerName,
          email: payload.email,
          amount: payload.amount,
          discountedAmount: payload.discountedAmount,
          totalQty: payload.totalQty,
          totalPrice: payload.totalPrice,
          route: payload.route,
          time: nowIso()
        });
      }
      if (channels.indexOf("slack") >= 0) {
        state.slack.unshift({
          time: nowIso(),
          text: "📦 订单 " + payload.orderId + " 已入账\n客户 " + (payload.customerName || "") + " · " + (payload.email || "") +
            "\n路由 " + (payload.route || "-") + " · 折后 " + (payload.discountedAmount != null ? payload.discountedAmount : payload.amount) +
            " · 件数 " + (payload.totalQty != null ? payload.totalQty : "-") + "\n流水号 " + (payload.serialNo || "")
        });
      }
      if (channels.indexOf("email") >= 0) {
        state.mail.unshift({ time: nowIso(), subject: "订单通知 " + payload.orderId, body: JSON.stringify(payload, null, 2) });
      }
      renderSidePanels();
      return { ...payload, delivered: true, channels, deliveredAt: nowIso() };
    }
    if (node.type === "error") {
      const rec = { time: nowIso(), orderId: payload.orderId, error: payload._error || "重试耗尽", payload: clone(payload) };
      state.dlq.unshift(rec);
      state.mail.unshift({
        time: nowIso(),
        subject: "【DLQ 告警】订单 " + (payload.orderId || "") + " 进入死信队列",
        body: "外部动作连续失败，已转入 Error Handler。\n错误: " + rec.error + "\n流水号: " + (payload.serialNo || "-")
      });
      renderSidePanels();
      return { ...payload, dlq: true, alerted: true };
    }
    return payload;
  }

  function outgoing(node, ports) {
    const allow = ports || outPorts(node);
    return state.edges.filter((e) => e.from === node.id && allow.indexOf(e.fromPort) >= 0);
  }

  async function executeFrom(node, input, run) {
    node.status = "running";
    renderNodes();
    const t0 = performance.now();
    let result;
    try {
      result = await processNode(node, input, run);
    } catch (err) {
      node.status = "error";
      node.duration = Math.round(performance.now() - t0);
      node.lastInput = clone(input);
      node.lastOutput = { error: err.message, code: err.code || 500 };
      node.count += 1;
      renderNodes();
      throw err;
    }
    node.duration = Math.round(performance.now() - t0);
    node.lastInput = clone(input);
    node.count += 1;

    if (result && result.wait) {
      node.lastOutput = { waiting: true, received: true };
      node.status = "running";
      renderNodes();
      return;
    }

    if (node.type === "retry") {
      await executeRetry(node, input, run);
      return;
    }

    node.lastOutput = result && result.split ? { splitCount: result.items.length, items: result.items.map((x) => x.lineItem) } : (result && result.data ? result.data : result);
    node.status = "success";
    renderNodes();
    if (state.selectedNode === node.id) renderInspector();

    if (result && result.split) {
      const edges = outgoing(node);
      for (let i = 0; i < result.items.length; i++) {
        for (const edge of edges) {
          await flyPacket(edge, "item " + (i + 1) + "/" + result.items.length, "#2dd4bf");
          const next = nodeById(edge.to);
          if (next) await executeFrom(next, result.items[i], run);
        }
      }
      return;
    }

    const ports = result && result.ports ? result.ports : outPorts(node);
    const data = result && result.data ? result.data : result;
    const edges = outgoing(node, ports);
    for (const edge of edges) {
      await flyPacket(edge, data && data.orderId ? data.orderId : "JSON", node.type === "error" ? "#ff5d6c" : "#7ad7ff");
      const next = nodeById(edge.to);
      if (next) await executeFrom(next, data, run);
    }
  }

  async function executeRetry(node, input, run) {
    const max = Number(node.config.maxRetries) || 3;
    const base = Number(node.config.baseDelayMs) || 400;
    const successEdges = outgoing(node, ["success"]);
    const errorEdges = outgoing(node, ["error"]);
    let lastErr = null;
    node.lastInput = clone(input);
    for (let attempt = 0; attempt <= max; attempt++) {
      if (attempt > 0) {
        node.retryLit = attempt;
        node.status = "retry";
        run.retries += 1;
        const wait = base * Math.pow(2, attempt - 1);
        log(node.title + " 退避 " + wait + "ms 后 Retry #" + attempt);
        node.delayTotal = wait;
        const t0 = Date.now();
        while (Date.now() - t0 < wait) {
          node.delayLeft = wait - (Date.now() - t0);
          renderNodes();
          await sleep(40);
        }
        renderNodes();
      }
      try {
        for (const edge of successEdges) {
          await flyPacket(edge, attempt ? "retry#" + attempt : "try", "#fb923c");
          const next = nodeById(edge.to);
          if (next) await executeFrom(next, input, run);
        }
        node.status = "success";
        node.lastOutput = { ok: true, attempts: attempt + 1, retries: attempt };
        node.retryLit = attempt;
        renderNodes();
        return;
      } catch (err) {
        lastErr = err;
        log("动作失败: " + err.message + " · attempt " + (attempt + 1));
        successEdges.forEach((e) => { e.err = true; });
        renderEdges();
        await sleep(120);
        successEdges.forEach((e) => { e.err = false; });
      }
    }
    node.status = "error";
    node.lastOutput = { ok: false, error: lastErr ? lastErr.message : "failed", retries: max };
    run.dlq = true;
    renderNodes();
    const failPayload = { ...clone(input), _error: lastErr ? lastErr.message : "retry exhausted", _retries: max };
    for (const edge of errorEdges) {
      edge.err = true;
      await flyPacket(edge, "DLQ", "#ff5d6c");
      const next = nodeById(edge.to);
      if (next) await executeFrom(next, failPayload, run);
      edge.err = false;
    }
  }

  function snapshotNodes() {
    return state.nodes.map((n) => ({
      id: n.id, status: n.status, count: n.count, duration: n.duration,
      lastInput: clone(n.lastInput), lastOutput: clone(n.lastOutput), retryLit: n.retryLit
    }));
  }

  function replayRun(id) {
    const run = state.runs.find((r) => r.id === id);
    if (!run) return;
    run.snapshots.forEach((s) => {
      const n = nodeById(s.id);
      if (!n) return;
      n.status = s.status; n.count = s.count; n.duration = s.duration;
      n.lastInput = clone(s.lastInput); n.lastOutput = clone(s.lastOutput); n.retryLit = s.retryLit || 0;
    });
    renderAll();
    runStatus.textContent = "已回放 " + run.eventType + " · " + run.status;
    runStatus.className = "status-pill " + (run.status === "死信失败" ? "err" : "ok");
  }

  async function startRun(payload, eventType, faultMode) {
    if (state.running) {
      runStatus.textContent = "引擎忙碌，请稍候";
      return;
    }
    state.running = true;
    runStatus.className = "status-pill run";
    runStatus.textContent = "运行中 · " + eventType;
    state.nodes.forEach((n) => { n.status = "idle"; n.retryLit = 0; n.delayLeft = 0; });
    const trigger = state.nodes.find((n) => n.type === "trigger") || state.nodes[0];
    const run = {
      id: uid("run"),
      time: nowIso(),
      eventType,
      status: "运行中",
      duration: 0,
      retries: 0,
      route: "",
      faultMode: faultMode || "none",
      actionAttempts: 0,
      agg: {},
      dlq: false,
      payload: clone(payload)
    };
    const t0 = performance.now();
    log("开始运行 " + eventType);
    try {
      await executeFrom(trigger, payload, run);
      run.status = run.dlq ? "死信失败" : (run.retries ? "重试后成功" : "成功");
    } catch (err) {
      run.status = "死信失败";
      log("运行失败 " + err.message);
    }
    run.duration = Math.round(performance.now() - t0);
    run.snapshots = snapshotNodes();
    state.runs.unshift(run);
    state.running = false;
    renderAll();
    runStatus.className = "status-pill " + (run.status === "死信失败" ? "err" : "ok");
    runStatus.textContent = run.status + " · " + run.duration + " ms · 重试 " + run.retries;
    closeDrawers();
    if (run.status !== "死信失败") {
      document.getElementById("drawerDb").classList.add("open");
    } else {
      document.getElementById("drawerDlq").classList.add("open");
    }
  }

  function closeDrawers() {
    document.querySelectorAll(".drawer").forEach((d) => d.classList.remove("open"));
  }

  function parseCronField(field, min, max) {
    if (field === "*") return null;
    const set = new Set();
    field.split(",").forEach((part) => {
      const stepMatch = part.match(/^(\*|\d+)(?:-(\d+))?\/(\d+)$/);
      if (part.indexOf("/") >= 0) {
        const [range, stepStr] = part.split("/");
        const step = Number(stepStr);
        let a = min, b = max;
        if (range !== "*") {
          const se = range.split("-");
          a = Number(se[0]); b = se[1] ? Number(se[1]) : max;
        }
        for (let i = a; i <= b; i += step) set.add(i);
      } else if (part.indexOf("-") >= 0) {
        const [a, b] = part.split("-").map(Number);
        for (let i = a; i <= b; i++) set.add(i);
      } else set.add(Number(part));
    });
    return set;
  }
  function cronMatch(expr, date) {
    const parts = String(expr || "").trim().split(/\s+/);
    if (parts.length !== 5) return false;
    const checks = [
      [parts[0], date.getMinutes(), 0, 59],
      [parts[1], date.getHours(), 0, 23],
      [parts[2], date.getDate(), 1, 31],
      [parts[3], date.getMonth() + 1, 1, 12],
      [parts[4], date.getDay(), 0, 6]
    ];
    return checks.every(([field, value, min, max]) => {
      const set = parseCronField(field, min, max);
      return !set || set.has(value);
    });
  }
  function nextCronTimes(expr, n) {
    const out = [];
    const d = new Date();
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() + 1);
    for (let i = 0; i < 60 * 24 * 2 && out.length < n; i++) {
      if (cronMatch(expr, d)) out.push(d.toLocaleString());
      d.setMinutes(d.getMinutes() + 1);
    }
    return out.length ? out : ["表达式无效或两天内无匹配"];
  }

  function toggleCron() {
    const trigger = state.nodes.find((n) => n.type === "trigger");
    if (!trigger) return;
    trigger.config.mode = "cron";
    state.cronOn = !state.cronOn;
    if (state.cronTimer) { clearInterval(state.cronTimer); state.cronTimer = null; }
    if (state.cronOn) {
      state.cronTimer = setInterval(() => {
        if (cronMatch(trigger.config.cron, new Date()) && !state.running) {
          startRun(clone(SAMPLE_REGULAR), "Cron " + trigger.config.cron);
        }
      }, 1000);
      runStatus.textContent = "Cron 已启动 · " + trigger.config.cron;
    } else runStatus.textContent = "Cron 已停止";
    renderInspector();
  }

  function exportWorkflow() {
    return JSON.stringify({ nodes: state.nodes, edges: state.edges }, null, 2);
  }
  function importWorkflow(text) {
    const data = JSON.parse(text);
    if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error("JSON 需包含 nodes 与 edges");
    state.nodes = data.nodes;
    state.edges = data.edges;
    renderAll();
    fitView();
  }

  viewport.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const old = state.camera.zoom;
    const next = Math.min(1.8, Math.max(0.28, old * (ev.deltaY > 0 ? 0.92 : 1.08)));
    const rect = viewport.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    const wx = (mx - state.camera.x) / old, wy = (my - state.camera.y) / old;
    state.camera.zoom = next;
    state.camera.x = mx - wx * next;
    state.camera.y = my - wy * next;
    applyCamera();
  }, { passive: false });

  let pan = null, dragNode = null;
  viewport.addEventListener("mousedown", (ev) => {
    const port = ev.target.closest(".port");
    const nodeEl = ev.target.closest(".node");
    const edgeHit = ev.target.closest("[data-edge]");
    if (port && port.classList.contains("out")) {
      const w = screenToWorld(ev.clientX, ev.clientY);
      state.connecting = { from: port.dataset.node, fromPort: port.dataset.port, cursor: w };
      ev.preventDefault();
      return;
    }
    if (edgeHit) {
      state.selectedEdge = edgeHit.getAttribute("data-edge");
      state.selectedNode = null;
      renderAll();
      return;
    }
    if (nodeEl) {
      const id = nodeEl.getAttribute("data-id");
      state.selectedNode = id;
      state.selectedEdge = null;
      closeDrawers();
      const n = nodeById(id);
      const w = screenToWorld(ev.clientX, ev.clientY);
      dragNode = { id, dx: w.x - n.x, dy: w.y - n.y };
      renderAll();
      return;
    }
    pan = { x: ev.clientX, y: ev.clientY, cx: state.camera.x, cy: state.camera.y };
    viewport.classList.add("panning");
  });
  window.addEventListener("mousemove", (ev) => {
    if (state.connecting) {
      state.connecting.cursor = screenToWorld(ev.clientX, ev.clientY);
      renderEdges();
    } else if (dragNode) {
      const n = nodeById(dragNode.id);
      const w = screenToWorld(ev.clientX, ev.clientY);
      n.x = w.x - dragNode.dx;
      n.y = w.y - dragNode.dy;
      renderNodes();
      renderEdges();
    } else if (pan) {
      state.camera.x = pan.cx + (ev.clientX - pan.x);
      state.camera.y = pan.cy + (ev.clientY - pan.y);
      applyCamera();
    }
  });
  window.addEventListener("mouseup", (ev) => {
    if (state.connecting) {
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const port = el && el.closest && el.closest(".port.in");
      if (port) {
        const to = port.dataset.node;
        if (to !== state.connecting.from) {
          state.edges.push({ id: uid("e"), from: state.connecting.from, to, fromPort: state.connecting.fromPort, toPort: "in" });
        }
      }
      state.connecting = null;
      renderEdges();
    }
    dragNode = null;
    pan = null;
    viewport.classList.remove("panning");
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Delete" || ev.key === "Backspace") {
      if (ev.target.matches("input,textarea,select")) return;
      if (state.selectedEdge) {
        state.edges = state.edges.filter((e) => e.id !== state.selectedEdge);
        state.selectedEdge = null;
        renderAll();
      } else if (state.selectedNode) {
        const id = state.selectedNode;
        state.nodes = state.nodes.filter((n) => n.id !== id);
        state.edges = state.edges.filter((e) => e.from !== id && e.to !== id);
        state.selectedNode = null;
        renderAll();
      }
    }
  });

  document.querySelectorAll(".pal-item").forEach((el) => {
    el.addEventListener("dragstart", (ev) => ev.dataTransfer.setData("text/type", el.dataset.type));
  });
  viewport.addEventListener("dragover", (ev) => ev.preventDefault());
  viewport.addEventListener("drop", (ev) => {
    ev.preventDefault();
    const type = ev.dataTransfer.getData("text/type");
    if (!type) return;
    const w = screenToWorld(ev.clientX, ev.clientY);
    const n = makeNode(type, w.x, w.y);
    state.nodes.push(n);
    state.selectedNode = n.id;
    renderAll();
  });

  document.getElementById("btnRegular").onclick = () => startRun(clone(SAMPLE_REGULAR), "常规电商订单");
  document.getElementById("btnVip").onclick = () => startRun(clone(SAMPLE_VIP), "VIP 大额多商品订单");
  document.getElementById("btnFault").onclick = () => startRun(clone(SAMPLE_FAULT), "故障注入测试", "flaky");
  document.getElementById("btnDlq").onclick = () => startRun(clone(SAMPLE_FAULT), "持续 503 死信演练", "always");
  document.getElementById("btnJson").onclick = () => {
    document.getElementById("jsonEditor").value = JSON.stringify(SAMPLE_REGULAR, null, 2);
    document.getElementById("jsonModal").classList.add("open");
  };
  document.getElementById("jsonCancel").onclick = () => document.getElementById("jsonModal").classList.remove("open");
  document.getElementById("jsonSend").onclick = () => {
    try {
      const payload = JSON.parse(document.getElementById("jsonEditor").value);
      document.getElementById("jsonModal").classList.remove("open");
      startRun(payload, "自定义 Webhook");
    } catch (err) { alert("JSON 解析失败: " + err.message); }
  };
  document.getElementById("btnCron").onclick = toggleCron;
  document.getElementById("btnLayout").onclick = autoLayout;
  document.getElementById("btnFit").onclick = fitView;
  document.getElementById("btnExport").onclick = () => {
    document.getElementById("ioTitle").textContent = "导出工作流 JSON";
    document.getElementById("ioEditor").value = exportWorkflow();
    document.getElementById("ioApply").style.display = "none";
    document.getElementById("ioModal").classList.add("open");
  };
  document.getElementById("btnImport").onclick = () => {
    document.getElementById("ioTitle").textContent = "导入工作流 JSON";
    document.getElementById("ioEditor").value = exportWorkflow();
    document.getElementById("ioApply").style.display = "";
    document.getElementById("ioModal").classList.add("open");
  };
  document.getElementById("ioCancel").onclick = () => document.getElementById("ioModal").classList.remove("open");
  document.getElementById("ioApply").onclick = () => {
    try { importWorkflow(document.getElementById("ioEditor").value); document.getElementById("ioModal").classList.remove("open"); }
    catch (err) { alert(err.message); }
  };
  document.getElementById("btnSlack").onclick = () => document.getElementById("drawerSlack").classList.add("open");
  document.getElementById("btnDb").onclick = () => document.getElementById("drawerDb").classList.add("open");
  document.getElementById("btnMail").onclick = () => document.getElementById("drawerMail").classList.add("open");
  document.getElementById("btnDlqView").onclick = () => document.getElementById("drawerDlq").classList.add("open");
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.onclick = () => document.getElementById(btn.getAttribute("data-close")).classList.remove("open");
  });
  document.getElementById("btnToggleHist").onclick = () => {
    state.histOpen = !state.histOpen;
    document.getElementById("app").style.gridTemplateRows = state.histOpen ? "72px 1fr 196px" : "72px 1fr 34px";
    renderHistory();
  };

  demoWorkflow();
  renderAll();
  fitView();
  window.addEventListener("resize", fitView);

  window.HookFlow = {
    getState: () => state,
    startRun,
    exportWorkflow,
    importWorkflow,
    SAMPLE_REGULAR, SAMPLE_VIP, SAMPLE_FAULT
  };
})();