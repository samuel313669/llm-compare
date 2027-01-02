(function () {
  'use strict';

  const { TcpFlowSimulator, TCP_CONST } = globalThis.__TCP_ENGINE_EXPORT__;
  const linkCanvas = document.getElementById('linkCanvas');
  const chartCanvas = document.getElementById('chartCanvas');
  const linkCtx = linkCanvas.getContext('2d');
  const chartCtx = chartCanvas.getContext('2d');

  const sim = new TcpFlowSimulator({ seed: 102, algorithm: 'reno', autoRun: true });

  const particles = [];
  let hoverUid = null;
  let lastTputTick = { t: 0, acked: 0 };
  let displayTput = 0;

  const els = {
    cwnd: document.getElementById('statCwnd'),
    ssthresh: document.getElementById('statSsthresh'),
    phase: document.getElementById('statPhase'),
    tput: document.getElementById('statTput'),
    retx: document.getElementById('statRetx'),
    foot: document.getElementById('footStats'),
    lblRtt: document.getElementById('lblRtt'),
    lblBw: document.getElementById('lblBw'),
    lblQueue: document.getElementById('lblQueue'),
    lblDrop: document.getElementById('lblDrop'),
    compareBanner: document.getElementById('compareBanner'),
    btnPause: document.getElementById('btnPause'),
  };

  function phaseLabel(p) {
    return { ss: 'SS', ca: 'CA', fr: 'FR' }[p] || p.toUpperCase();
  }

  function bindControls() {
    document.querySelectorAll('#algoSeg .seg-btn[data-algo]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const a = btn.getAttribute('data-algo');
        if (a === 'compare') {
          els.compareBanner.hidden = !els.compareBanner.hidden;
          return;
        }
        document.querySelectorAll('#algoSeg .seg-btn[data-algo]').forEach(function (b) {
          if (b.getAttribute('data-algo') !== 'compare') b.classList.toggle('is-on', b === btn);
        });
        sim.setAlgorithm(a);
      });
    });

    const rngRtt = document.getElementById('rngRtt');
    const rngBw = document.getElementById('rngBw');
    const rngQueue = document.getElementById('rngQueue');
    const rngDrop = document.getElementById('rngDrop');

    function syncSliders() {
      sim.configure({
        rtt: Number(rngRtt.value) / 1000,
        bandwidth: Number(rngBw.value),
        queueMax: Number(rngQueue.value),
        randomDrop: Number(rngDrop.value) / 100,
      });
      els.lblRtt.textContent = rngRtt.value + 'ms';
      els.lblBw.textContent = rngBw.value + ' pkt/s';
      els.lblQueue.textContent = rngQueue.value;
      els.lblDrop.textContent = rngDrop.value + '%';
    }
    [rngRtt, rngBw, rngQueue, rngDrop].forEach(function (el) {
      el.addEventListener('input', syncSliders);
    });
    syncSliders();

    document.getElementById('btnBurst').addEventListener('click', function () {
      sim.burstCongestion();
    });

    els.btnPause.addEventListener('click', function () {
      sim.configure({ paused: !sim.paused });
      els.btnPause.textContent = sim.paused ? '继续' : '暂停';
    });

    document.getElementById('btnStep').addEventListener('click', function () {
      const was = sim.paused;
      sim.configure({ paused: false });
      sim.step(1 / 30);
      sim.configure({ paused: true });
      if (!was) sim.configure({ paused: false });
    });

    document.querySelectorAll('#speedSeg .seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('#speedSeg .seg-btn').forEach(function (b) {
          b.classList.toggle('is-on', b === btn);
        });
        sim.configure({ timeScale: Number(btn.getAttribute('data-speed')) });
      });
    });
  }

  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [linkCanvas, chartCanvas]) {
      const rect = c.getBoundingClientRect();
      const w = Math.max(640, Math.floor(rect.width * dpr));
      const h = Math.floor((c === linkCanvas ? 420 : 220) * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
    }
  }

  function packetScreenPositions() {
    const w = linkCanvas.width;
    const h = linkCanvas.height;
    const yData = h * 0.52;
    const yAck = h * 0.72;
    const x0 = w * 0.08;
    const xR = w * 0.42;
    const x2 = w * 0.58;
    const x3 = w * 0.92;
    const hits = [];

    for (const p of sim.visualPackets) {
      if (p.killed && p.lostFx) continue;
      let x = x0;
      let y = p.kind === 'data' ? yData : yAck;
      if (p.kind === 'data') {
        if (p.leg === 'fwd') x = x0 + (xR - x0) * tcpClamp01(p.x);
        else if (p.leg === 'mid') x = xR + (x2 - xR) * tcpClamp01(p.x);
        else if (p.leg === 'done') x = x2;
        else x = x0 + (xR - x0) * tcpClamp01(p.x);
      } else {
        x = x3 - (x3 - x0) * tcpClamp01(p.x);
      }
      hits.push({ uid: p.uid, x: x, y: y, kind: p.kind, pkt: p });
    }
    return hits;
  }

  function tcpClamp01(v) {
    return Math.min(1, Math.max(0, v || 0));
  }

  function spawnLostFx(x, y) {
    for (let i = 0; i < 14; i++) {
      particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 120,
        vy: (Math.random() - 0.5) * 120 - 40,
        life: 0.9,
        text: i === 0 ? 'LOST!' : null,
      });
    }
  }

  function drawLink() {
    const ctx = linkCtx;
    const w = linkCanvas.width;
    const h = linkCanvas.height;
    ctx.fillStyle = '#060a0f';
    ctx.fillRect(0, 0, w, h);

    const cols = { sender: w * 0.06, router: w * 0.43, recv: w * 0.78 };
    ctx.font = `${Math.floor(h * 0.045)}px Segoe UI, sans-serif`;
    ctx.fillStyle = '#8aa0b8';
    ctx.fillText('发送端 Sender', cols.sender, h * 0.1);
    ctx.fillText('瓶颈路由器 FIFO', cols.router, h * 0.1);
    ctx.fillText('接收端 Receiver', cols.recv, h * 0.1);

    drawSeqWindow(ctx, w, h);

    const qy = h * 0.28;
    const qh = h * 0.12;
    ctx.strokeStyle = 'rgba(120,170,210,0.35)';
    ctx.strokeRect(w * 0.38, qy, w * 0.24, qh);
    const slotW = (w * 0.24) / sim.queueMax;
    for (let i = 0; i < sim.queueMax; i++) {
      const sx = w * 0.38 + i * slotW;
      ctx.strokeRect(sx, qy, slotW, qh);
      if (i < sim.routerQueue.length) {
        ctx.fillStyle = 'rgba(72,176,255,0.45)';
        ctx.fillRect(sx + 1, qy + 1, slotW - 2, qh - 2);
      }
    }
    if (sim.routerQueue.length >= sim.queueMax) {
      ctx.fillStyle = '#ff5c6c';
      ctx.fillText('TAIL DROP!', w * 0.38, qy - 6);
    }

  const bufY = h * 0.18;
    for (let i = 0; i < 6; i++) {
      const bx = cols.recv + i * (w * 0.035);
      ctx.strokeStyle = 'rgba(120,170,210,0.25)';
      ctx.strokeRect(bx, bufY, w * 0.03, h * 0.06);
      const seq = sim.receiverNext + 1 + i;
      if (sim.receiverBuffer.has(seq)) {
        ctx.fillStyle = 'rgba(255,184,77,0.5)';
        ctx.fillRect(bx + 1, bufY + 1, w * 0.03 - 2, h * 0.06 - 2);
      }
    }
    ctx.fillStyle = '#6a8098';
    ctx.font = `${Math.floor(h * 0.032)}px monospace`;
    ctx.fillText('乱序槽', cols.recv, bufY - 4);

    const hits = packetScreenPositions();
    for (const hitem of hits) {
      drawPacket(ctx, hitem.x, hitem.y, hitem.pkt, hitem.uid === hoverUid);
    }

    for (const pt of particles) {
      if (pt.text) {
        ctx.fillStyle = '#ff5c6c';
        ctx.font = `bold ${Math.floor(h * 0.05)}px sans-serif`;
        ctx.fillText(pt.text, pt.x, pt.y);
      }
      ctx.strokeStyle = '#ff5c6c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pt.x - 8, pt.y - 8);
      ctx.lineTo(pt.x + 8, pt.y + 8);
      ctx.moveTo(pt.x + 8, pt.y - 8);
      ctx.lineTo(pt.x - 8, pt.y + 8);
      ctx.stroke();
    }

    if (hoverUid != null) {
      const ht = hits.find(function (x) {
        return x.uid === hoverUid;
      });
      if (ht) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1;
        const s = 14;
        ctx.beginPath();
        ctx.moveTo(ht.x - s, ht.y);
        ctx.lineTo(ht.x + s, ht.y);
        ctx.moveTo(ht.x, ht.y - s);
        ctx.lineTo(ht.x, ht.y + s);
        ctx.stroke();
      }
    }
  }

  function drawPacket(ctx, x, y, p, hot) {
    const r = hot ? 16 : 13;
    ctx.fillStyle = p.kind === 'data' ? '#48b0ff' : '#3fd4a8';
    if (p.isRetx) ctx.fillStyle = '#ff7a8a';
    ctx.beginPath();
    ctx.roundRect(x - r, y - r * 0.65, r * 2, r * 1.3, 6);
    ctx.fill();
    ctx.fillStyle = '#041018';
    ctx.font = 'bold 11px monospace';
  const label = p.kind === 'data' ? 'Data #' + p.seq : p.isDup ? 'DupACK×' + (p.dupOrdinal || 1) : 'ACK ' + p.ackNum;
    ctx.fillText(label, x - r + 2, y + 4);
  }

  function drawSeqWindow(ctx, w, h) {
    const cells = sim.windowState();
    const y = h * 0.86;
    const size = Math.min(28, (w * 0.55) / Math.max(cells.length, 1));
    let x = w * 0.06;
    for (const c of cells) {
      const colors = {
        acked: '#2fd67a',
        flight: '#48b0ff',
        ready: '#3a4455',
        locked: '#1a202a',
        retx: '#ff4d5e',
      };
      ctx.fillStyle = colors[c.state] || '#333';
      if (c.state === 'retx' && Math.sin(sim.time * 20) > 0) ctx.fillStyle = '#ff9aa6';
      ctx.fillRect(x, y, size - 2, size - 2);
      ctx.fillStyle = '#e8f0f8';
      ctx.font = '9px monospace';
      ctx.fillText('#' + c.seq, x + 2, y + size - 6);
      x += size;
    }
  }

  const tagColors = { SS: '#3fd4a8', CA: '#48b0ff', FR: '#ffb84d', RTO: '#ff5c6c', init: '#666' };

  function drawChart() {
    const ctx = chartCtx;
    const w = chartCanvas.width;
    const h = chartCanvas.height;
    ctx.fillStyle = '#070b10';
    ctx.fillRect(0, 0, w, h);
    const pts = sim.chart;
    if (pts.length < 2) return;
    const t0 = pts[0].t;
    const t1 = pts[pts.length - 1].t;
    const span = Math.max(0.5, t1 - t0);
    const maxY = Math.max(8, ...pts.map(function (p) {
      return Math.max(p.cwnd, p.ssthresh);
    }));
    function tx(t) {
      return ((t - t0) / span) * (w - 40) + 30;
    }
    function ty(v) {
      return h - 20 - (v / maxY) * (h - 40);
    }
    ctx.strokeStyle = 'rgba(120,170,210,0.15)';
    for (let i = 0; i <= 4; i++) {
      const yy = 20 + ((h - 40) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(30, yy);
      ctx.lineTo(w - 10, yy);
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#ffb84d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    pts.forEach(function (p, i) {
      const x = tx(p.t);
      const y = ty(p.ssthresh);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#3fd4a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(function (p, i) {
      const x = tx(p.t);
      const y = ty(p.cwnd);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    pts.forEach(function (p) {
      if (!p.tag) return;
      const x = tx(p.t);
      const y = ty(p.cwnd);
      ctx.fillStyle = tagColors[p.tag] || '#fff';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '9px sans-serif';
      ctx.fillText(p.tag, x + 5, y - 5);
    });
    ctx.fillStyle = '#8aa0b8';
    ctx.font = '11px sans-serif';
    ctx.fillText('cwnd', 8, 14);
    ctx.fillStyle = '#ffb84d';
    ctx.fillText('ssthresh', 50, 14);
  }

  function updateHud() {
    const st = sim.stats;
    els.cwnd.textContent = sim.cwnd.toFixed(1);
    els.ssthresh.textContent = sim.ssthresh.toFixed(1);
    els.phase.textContent = phaseLabel(sim.ccPhase);
    const dt = sim.time - lastTputTick.t;
    if (dt > 0.4) {
      displayTput = (st.acked - lastTputTick.acked) / dt;
      lastTputTick = { t: sim.time, acked: st.acked };
    }
    els.tput.textContent = displayTput.toFixed(1);
    const retxRate = st.sent > 0 ? (st.retx / st.sent) * 100 : 0;
    els.retx.textContent = retxRate.toFixed(1) + '%';
    els.foot.textContent =
      '已发 ' + st.sent + ' · 已确认 ' + st.acked + ' · 丢失 ' + st.lost + ' · DupACK ' + st.dupAcks;
  }

  function pointerToCanvas(ev, canvas) {
    const r = canvas.getBoundingClientRect();
    const sx = canvas.width / r.width;
    const sy = canvas.height / r.height;
    return { x: (ev.clientX - r.left) * sx, y: (ev.clientY - r.top) * sy };
  }

  linkCanvas.addEventListener('mousemove', function (ev) {
    const pt = pointerToCanvas(ev, linkCanvas);
    let found = null;
    for (const h of packetScreenPositions()) {
      if (Math.hypot(h.x - pt.x, h.y - pt.y) < 20) found = h.uid;
    }
    hoverUid = found;
    linkCanvas.style.cursor = found != null ? 'pointer' : 'crosshair';
  });

  linkCanvas.addEventListener('mouseleave', function () {
    hoverUid = null;
  });

  linkCanvas.addEventListener('click', function (ev) {
    const pt = pointerToCanvas(ev, linkCanvas);
    for (const h of packetScreenPositions()) {
      if (Math.hypot(h.x - pt.x, h.y - pt.y) < 22) {
        if (sim.killPacket(h.uid)) spawnLostFx(h.x, h.y);
        break;
      }
    }
  });

  let last = performance.now();
  function frame(now) {
    layout();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!sim.paused) sim.step(dt);
    particles.forEach(function (p) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    });
    for (let i = particles.length - 1; i >= 0; i--) {
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    drawLink();
    drawChart();
    updateHud();
    requestAnimationFrame(frame);
  }

  bindControls();
  layout();
  window.addEventListener('resize', layout);

  window.TCPFlowLab = {
    sim: sim,
    state: function () {
      return sim.snapshot();
    },
  };

  requestAnimationFrame(frame);
})();