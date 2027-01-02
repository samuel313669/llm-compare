/* Topology canvas: pan, zoom, nodes, edge particles */
(function (global) {
  "use strict";

  const TRAFFIC_COLORS = {
    normal: "#22d3ee",
    probe: "#fbbf24",
    attack: "#f43f5e",
    block: "#94a3b8",
    honeypot: "#fde047",
  };

  let canvas, ctx, view = { x: 0, y: 0, scale: 1 };
  let dragging = false;
  let dragLast = { x: 0, y: 0 };
  let focusHost = null;
  let particles = [];

  function hostPos(state, id) {
    if (id === "internet") return { x: 40, y: 200 };
    const h = CRNetwork.hostById(state.topo, id);
    return h ? { x: h.x, y: h.y } : { x: 0, y: 0 };
  }

  function spawnParticle(from, to, kind) {
    const col = TRAFFIC_COLORS[kind] || TRAFFIC_COLORS.normal;
    particles.push({
      from,
      to,
      kind,
      color: col,
      t: 0,
      speed: 0.012 + Math.random() * 0.01,
    });
    if (particles.length > 120) particles.shift();
  }

  function drawZoneBands(state) {
    const zones = [
      { id: "dmz", x: 80, y: 60, w: 280, h: 200 },
      { id: "corp", x: 360, y: 140, w: 280, h: 300 },
      { id: "core", x: 660, y: 80, w: 320, h: 280 },
      { id: "deception", x: 360, y: 360, w: 200, h: 120 },
    ];
    zones.forEach((z) => {
      const meta = state.topo.zones.find((zz) => zz.id === z.id);
      ctx.fillStyle = meta ? meta.color : "#111";
      ctx.globalAlpha = 0.55;
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#334155";
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px system-ui, sans-serif";
      ctx.fillText(meta ? meta.label : z.id, z.x + 8, z.y + 16);
    });
  }

  function drawEdge(a, b, highlight) {
    const pa = hostPos(CRCore.getState(), a);
    const pb = hostPos(CRCore.getState(), b);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = highlight ? "#f43f5e" : "#1e293b";
    ctx.lineWidth = highlight ? 2.2 : 1.2;
    ctx.stroke();
  }

  function drawHost(h, state) {
    const r = 26;
    const compromised = state.compromised.has(h.id);
    const isolated = state.isolated.has(h.id);
    const isPlayer = state.playerAt === h.id;
    const isFocus = focusHost === h.id;

    ctx.beginPath();
    ctx.arc(h.x, h.y, r, 0, Math.PI * 2);
    let fill = "#0f172a";
    if (isolated) fill = "#475569";
    else if (compromised) fill = "#7f1d1d";
    else if (h.zone === "deception") fill = "#3f3a10";
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = isFocus ? "#fbbf24" : isPlayer ? "#22d3ee" : "#334155";
    ctx.lineWidth = isFocus ? 2.5 : 1.5;
    ctx.stroke();

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(h.name, h.x, h.y + r + 12);
    ctx.fillStyle = "#64748b";
    ctx.fillText(h.ip, h.x, h.y + r + 24);
    ctx.textAlign = "left";
  }

  function drawParticles(state) {
    particles.forEach((p) => {
      p.t += p.speed;
      if (p.t > 1) {
        p.t = 0;
      }
      const a = hostPos(state, p.from);
      const b = hostPos(state, p.to);
      const x = a.x + (b.x - a.x) * p.t;
      const y = a.y + (b.y - a.y) * p.t;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  function render() {
    if (!canvas || !ctx) return;
    const state = CRCore.getState();
    const w = canvas.width;
    const h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#060d18";
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawZoneBands(state);
    state.topo.edges.forEach((e) => drawEdge(e.from, e.to, focusHost && (e.from === focusHost || e.to === focusHost)));
    drawInternet();
    state.topo.hosts.forEach((host) => drawHost(host, state));
    drawParticles(state);

    CRCore.emit("topo-frame", null);
    if (!CRCore.getState().paused) {
      requestAnimationFrame(render);
    }
  }

  function drawInternet() {
    const p = hostPos(CRCore.getState(), "internet");
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(p.x - 20, p.y - 18, 40, 36);
    ctx.strokeStyle = "#475569";
    ctx.strokeRect(p.x - 20, p.y - 18, 40, 36);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("Internet", p.x, p.y + 4);
    ctx.textAlign = "left";
  }

  function screenToWorld(sx, sy) {
    return { x: (sx - view.x) / view.scale, y: (sy - view.y) / view.scale };
  }

  function hitTest(wx, wy) {
    const state = CRCore.getState();
  for (const h of state.topo.hosts) {
      const dx = wx - h.x;
      const dy = wy - h.y;
      if (dx * dx + dy * dy <= 26 * 26) return h.id;
    }
    return null;
  }

  function bindCanvas(el) {
    canvas = el;
    ctx = canvas.getContext("2d");
    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      canvas.width = Math.floor(rect.width * devicePixelRatio);
      canvas.height = Math.floor(rect.height * devicePixelRatio);
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    };
    resize();
    global.addEventListener("resize", resize);

    canvas.addEventListener("mousedown", (e) => {
      dragging = true;
      dragLast = { x: e.clientX, y: e.clientY };
    });
    global.addEventListener("mouseup", () => {
      dragging = false;
    });
    global.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      view.x += e.clientX - dragLast.x;
      view.y += e.clientY - dragLast.y;
      dragLast = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.92 : 1.08;
      view.scale = Math.min(2.5, Math.max(0.45, view.scale * factor));
    });
    canvas.addEventListener("click", (e) => {
      const rect = canvas.getBoundingClientRect();
      const wx = (e.clientX - rect.left - view.x) / view.scale;
      const wy = (e.clientY - rect.top - view.y) / view.scale;
      const id = hitTest(wx, wy);
      if (id) {
        focusHost = id;
        CRCore.emit("host-select", { hostId: id });
        showHostPanel(id);
      }
    });

    CRCore.on("traffic", ({ from, to, kind }) => spawnParticle(from, to, kind));
    CRCore.on("reset", () => {
      particles = [];
      focusHost = null;
      view = { x: 20, y: 20, scale: 1 };
    });
    CRCore.on("focus-host", ({ hostId }) => {
      focusHost = hostId;
    });

    // ambient normal traffic
    CRCore.regInterval(
      setInterval(() => {
        const st = CRCore.getState();
        if (st.paused || st.gameOver) return;
        const pairs = [
          ["internet", "waf-01"],
          ["waf-01", "web-01"],
          ["dc-01", "db-core"],
        ];
        const pick = pairs[Math.floor(Math.random() * pairs.length)];
        spawnParticle(pick[0], pick[1], "normal");
      }, 900)
    );

    requestAnimationFrame(render);
  }

  function showHostPanel(hostId) {
    const state = CRCore.getState();
    const h = CRNetwork.hostById(state.topo, hostId);
    const panel = document.getElementById("host-inspect");
    if (!panel || !h) return;
    const vulnTxt = h.vulns.length
      ? h.vulns.map((v) => v.id + " (" + v.severity + ")").join(", ")
      : "无已知弱点";
    panel.innerHTML =
      "<h3>" +
      h.name +
      " <span class='mono'>" +
      h.ip +
      "</span></h3>" +
      "<p><strong>开放端口</strong>：" +
      h.ports.map((p) => p.p + "/" + p.svc + " " + p.ver).join("; ") +
      "</p>" +
      "<p><strong>弱点/补丁</strong>：" +
      vulnTxt +
      " · 补丁：" +
      (h.patched ? "已打" : "缺失") +
      "</p>" +
      "<p><strong>权限</strong>：" +
      h.priv +
      " · <strong>隔离</strong>：" +
      (state.isolated.has(h.id) ? "是" : "否") +
      "</p>" +
      "<p><strong>数据资产价值</strong>：" +
      h.dataValue +
      "/10 · SLA 权重 " +
      Math.round(h.slaWeight * 100) +
      "%</p>";
  }

  global.CRTopology = {
    bindCanvas,
    spawnParticle,
    TRAFFIC_COLORS,
    setFocus: (id) => {
      focusHost = id;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);