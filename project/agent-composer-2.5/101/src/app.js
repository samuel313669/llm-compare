(function () {
  'use strict';
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const IDS = RAFT_CONST.NODE_IDS;
  const RING = { cx: 500, cy: 222, r: 144 };
  const NODE_ANGLES = { S1: -90, S2: -18, S3: 54, S4: 126, S5: 198 };
  const NODE_POS = {};
  for (const id of IDS) {
    const rad = NODE_ANGLES[id] * Math.PI / 180;
    NODE_POS[id] = { x: RING.cx + RING.r * Math.cos(rad), y: RING.cy + RING.r * Math.sin(rad) };
  }
  const RING_EDGES = new Set(['S1-S2', 'S2-S3', 'S3-S4', 'S4-S5', 'S5-S1']);
  const LINK_PAIRS = [
    ['S1', 'S2'], ['S2', 'S3'], ['S3', 'S4'], ['S4', 'S5'], ['S5', 'S1'],
    ['S1', 'S3'], ['S1', 'S4'], ['S2', 'S4'], ['S2', 'S5'], ['S3', 'S5']
  ];
  const ARC_RADIUS = 48;
  const ARC_CIRC = 2 * Math.PI * ARC_RADIUS;

  const PACKET_STYLES = {
    rv: { color: '#45d0ff', bg: 'rgba(15,86,122,.48)', text: '#ecfcff' },
    rvYes: { color: '#3ee08f', bg: 'rgba(14,104,64,.48)', text: '#f2fff8' },
    rvNo: { color: '#ff6b84', bg: 'rgba(114,30,48,.5)', text: '#ffe9ed' },
    append: { color: '#ff9a3c', bg: 'rgba(142,68,15,.52)', text: '#fff5ea' },
    ack: { color: '#f3f8ff', bg: 'rgba(122,148,174,.26)', text: '#ffffff' },
    nack: { color: '#ff5d78', bg: 'rgba(114,30,48,.5)', text: '#ffe9ed' },
    hb: { tiny: true, color: '#ffd34d', dotR: 3.6, labelAlpha: 0.68 },
    hbAck: { tiny: true, color: '#e8f2ff', dotR: 2.5, labelAlpha: 0.5 }
  };

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function escHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) el.setAttribute(k, attrs[k]);
    }
    return el;
  }
  function formatClock(t) {
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
  }
  function sig(entry) { return entry.term + ':' + entry.command; }

  const dom = {
    hdrTerm: $('hdrTerm'), hdrLeader: $('hdrLeader'), hdrLeaderCard: $('hdrLeaderCard'),
    hdrCommit: $('hdrCommit'), hdrConsistency: $('hdrConsistency'), hdrConsistencyCard: $('hdrConsistencyCard'),
    liveDot: $('liveDot'), runStateText: $('runStateText'), hdrSpeed: $('hdrSpeed'), simClock: $('simClock'),
    cmdInput: $('cmdInput'), targetSelect: $('targetSelect'), btnSubmit: $('btnSubmit'),
    btnPartition: $('btnPartition'), btnHeal: $('btnHeal'), btnReset: $('btnReset'),
    latencySlider: $('latencySlider'), latencyVal: $('latencyVal'),
    dropSlider: $('dropSlider'), dropVal: $('dropVal'),
    speedSlider: $('speedSlider'), speedVal: $('speedVal'),
    btnPause: $('btnPause'), pauseLabel: $('pauseLabel'), pauseGlyph: $('pauseGlyph'), btnStep: $('btnStep'),
    topologyPanel: $('topologyPanel'), topoSvg: $('topoSvg'), netStatusPill: $('netStatusPill'), netStatusText: $('netStatusText'),
    layerBg: $('layerBg'), layerLinks: $('layerLinks'), layerWall: $('layerWall'),
    layerGroupBadges: $('layerGroupBadges'), gGroupA: $('gGroupA'), gGroupB: $('gGroupB'),
    groupAStatus: $('groupAStatus'), groupBStatus: $('groupBStatus'),
    layerHub: $('layerHub'), hubMain: $('hubMain'), hubStatus: $('hubStatus'), hubVotes: $('hubVotes'),
    layerPackets: $('layerPackets'), layerNodes: $('layerNodes'),
    matrixScroll: $('matrixScroll'),
    eventList: $('eventList'), eventCount: $('eventCount'), btnClearLog: $('btnClearLog')
  };

  const sim = new RaftSimulator({ autoSample: true });
  const ui = {
    running: true,
    speed: 1,
    lastTs: 0,
    sessionId: sim.sessionId,
    lastEventId: 0,
    hiddenUpTo: 0,
    selectedTarget: null,
    targetPinnedId: null,
    leaderOptionsKey: '',
    matrixKey: '',
    lastMaxLogLen: 0,
    nodeEls: new Map(),
    linkEls: new Map(),
    packetEls: new Map(),
    hubDotEls: []
  };

  /* ---------------- Build SVG scaffolding ---------------- */

  function buildTicks() {
    for (let i = 0; i < 60; i++) {
      const a = i * 6 * Math.PI / 180;
      const inner = i % 5 === 0 ? 203 : 207;
      const outer = 212;
      dom.layerBg.appendChild(svgEl('line', {
        x1: (RING.cx + inner * Math.cos(a)).toFixed(2),
        y1: (RING.cy + inner * Math.sin(a)).toFixed(2),
        x2: (RING.cx + outer * Math.cos(a)).toFixed(2),
        y2: (RING.cy + outer * Math.sin(a)).toFixed(2),
        class: 'tick'
      }));
    }
  }

  function buildHubDots() {
    for (let i = 0; i < 5; i++) {
      const dot = svgEl('circle', { cx: 500 + (i - 2) * 11, cy: 261, r: 2.6, class: 'hub-dot' });
      dom.hubVotes.appendChild(dot);
      ui.hubDotEls.push(dot);
    }
  }

  function buildNodes() {
    for (const id of IDS) {
      const pos = NODE_POS[id];
      const g = svgEl('g', { class: 'node role-follower', 'data-node': id, transform: 'translate(' + pos.x.toFixed(2) + ' ' + pos.y.toFixed(2) + ')' });
      const title = svgEl('title');
      g.appendChild(title);
      g.appendChild(svgEl('circle', { class: 'node-halo', r: 58 }));
      g.appendChild(svgEl('circle', { class: 'timeout-track', r: ARC_RADIUS }));
      const arc = svgEl('circle', { class: 'timeout-arc', r: ARC_RADIUS, transform: 'rotate(-90)' });
      g.appendChild(arc);
      g.appendChild(svgEl('circle', { class: 'node-core', r: 37 }));
      g.appendChild(svgEl('ellipse', { class: 'node-hi', cx: -10, cy: -17, rx: 17, ry: 8, transform: 'rotate(-24 -10 -17)' }));

      const crown = svgEl('g', { class: 'crown' });
      crown.appendChild(svgEl('path', { d: 'M -15 -53 L -18.5 -68 L -7 -60.5 L 0 -73 L 7 -60.5 L 18.5 -68 L 15 -53 Z' }));
      crown.appendChild(svgEl('circle', { cx: 0, cy: -61.5, r: 2.3 }));
      g.appendChild(crown);

      const idText = svgEl('text', { class: 'node-id', y: -2 });
      idText.textContent = id;
      g.appendChild(idText);
      const roleText = svgEl('text', { class: 'node-role', y: 13 });
      roleText.textContent = 'FOLLOWER';
      g.appendChild(roleText);

      const offlineX = svgEl('g', { class: 'offline-x' });
      offlineX.appendChild(svgEl('line', { x1: -19, y1: -19, x2: 19, y2: 19 }));
      offlineX.appendChild(svgEl('line', { x1: 19, y1: -19, x2: -19, y2: 19 }));
      g.appendChild(offlineX);

      const powerBtn = svgEl('g', { class: 'power-btn', transform: 'translate(35 35)', tabindex: '0', role: 'button', 'data-power': id, 'aria-label': '杀死 ' + id });
      const powerTitle = svgEl('title');
      powerTitle.textContent = '杀死 ' + id + '（模拟宕机）';
      powerBtn.appendChild(powerTitle);
      powerBtn.appendChild(svgEl('circle', { class: 'power-bg', r: 12.5 }));
      powerBtn.appendChild(svgEl('path', { class: 'power-icon', d: 'M -2.4 -4.2 A 5.2 5.2 0 1 0 2.4 -4.2 M 0 -6.2 L 0 -0.8' }));
      powerBtn.appendChild(svgEl('circle', { class: 'power-hit', r: 18.5 }));
      g.appendChild(powerBtn);

      const plate = svgEl('g', { class: 'node-plate', transform: 'translate(-62 54)' });
      plate.appendChild(svgEl('rect', { width: 124, height: 20, rx: 7 }));
      const plateText = svgEl('text', { class: 'plate-text', x: 62, y: 13.8 });
      plateText.textContent = 'T0 · 日志 0 · 提交 0';
      plate.appendChild(plateText);
      g.appendChild(plate);

      dom.layerNodes.appendChild(g);
      ui.nodeEls.set(id, { g: g, arc: arc, roleText: roleText, plateText: plateText, title: title, powerBtn: powerBtn, powerTitle: powerTitle, cls: '' });
    }
  }

  function buildLinks() {
    for (const pair of LINK_PAIRS) {
      const a = pair[0], b = pair[1];
      const pa = NODE_POS[a], pb = NODE_POS[b];
      const dx = pb.x - pa.x, dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const x1 = pa.x + ux * 53, y1 = pa.y + uy * 53;
      const x2 = pb.x - ux * 53, y2 = pb.y - uy * 53;
      const pairName = a + '-' + b;
      const isRing = RING_EDGES.has(pairName);
      const g = svgEl('g', { class: 'link ' + (isRing ? 'link--ring' : 'link--diag'), 'data-link': pairName, 'data-pair-a': a, 'data-pair-b': b });
      const title = svgEl('title');
      title.textContent = '链路 ' + a + ' ↔ ' + b + ' · 正常，点击切断';
      g.appendChild(title);
      const base = svgEl('line', { class: 'link-base', x1: x1.toFixed(2), y1: y1.toFixed(2), x2: x2.toFixed(2), y2: y2.toFixed(2) });
      g.appendChild(base);
      let bx = (x1 + x2) / 2, by = (y1 + y2) / 2;
      if (Math.hypot(bx - RING.cx, by - RING.cy) < 76) {
        const tries = [];
        for (let t = 0.06; t <= 0.5; t += 0.02) tries.push(t);
        for (let t = 0.94; t >= 0.5; t -= 0.02) tries.push(t);
        for (const t of tries) {
          const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
          if (Math.hypot(px - RING.cx, py - RING.cy) >= 76 && Math.hypot(px - pa.x, py - pa.y) >= 64 && Math.hypot(px - pb.x, py - pb.y) >= 64) {
            bx = px; by = py; break;
          }
        }
      }
      const badge = svgEl('g', { class: 'link-cut-badge', transform: 'translate(' + bx.toFixed(2) + ' ' + by.toFixed(2) + ')' });
      badge.appendChild(svgEl('circle', { r: 8.5 }));
      const bt = svgEl('text', { y: 4 });
      bt.textContent = '×';
      badge.appendChild(bt);
      g.appendChild(badge);
      g.appendChild(svgEl('line', { class: 'link-hit', x1: x1.toFixed(2), y1: y1.toFixed(2), x2: x2.toFixed(2), y2: y2.toFixed(2) }));
      dom.layerLinks.appendChild(g);
      ui.linkEls.set(pairName, { g: g, base: base, badge: badge, title: title, cut: false });
    }
  }

  /* ---------------- Controls & API ---------------- */

  function updateSliderFill(el) {
    const min = Number(el.min), max = Number(el.max), val = Number(el.value);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--pct', pct.toFixed(1) + '%');
  }

  function setRunning(run) {
    ui.running = !!run;
    dom.btnPause.classList.toggle('is-active', !ui.running);
    dom.pauseLabel.textContent = ui.running ? '暂停' : '继续';
    if (ui.running) {
      dom.pauseGlyph.setAttribute('d', 'M5.2 3v10M10.8 3v10');
      dom.pauseGlyph.setAttribute('fill', 'none');
      dom.pauseGlyph.setAttribute('stroke', 'currentColor');
      dom.pauseGlyph.setAttribute('stroke-width', '2');
    } else {
      dom.pauseGlyph.setAttribute('d', 'M5 3.2 12 8l-7 4.8V3.2Z');
      dom.pauseGlyph.setAttribute('fill', 'currentColor');
      dom.pauseGlyph.setAttribute('stroke', 'none');
    }
    dom.liveDot.classList.toggle('is-paused', !ui.running);
    dom.runStateText.textContent = ui.running ? '运行中' : '已暂停';
  }

  function stepOnce() {
    setRunning(false);
    sim.step(0.1);
    renderAll();
  }

  function setSpeedValue(x) {
    ui.speed = clamp(Number(x) || 1, 0.25, 2);
    dom.speedSlider.value = String(ui.speed);
    updateSliderFill(dom.speedSlider);
    dom.speedVal.textContent = ui.speed.toFixed(2) + '×';
    dom.hdrSpeed.textContent = ui.speed.toFixed(2) + '×';
  }

  function setLatencyMs(ms, announce) {
    const v = clamp(Math.round(Number(ms) || 110), 30, 300);
    dom.latencySlider.value = String(v);
    updateSliderFill(dom.latencySlider);
    dom.latencyVal.textContent = v + ' ms';
    sim.setLatency(v / 1000);
    if (announce) sim._emit('INFO', '网络单向延迟调整为 ' + v + ' ms（往返约 ' + (v * 2) + ' ms）', { tone: 'gray' });
    return v;
  }

  function setDropRatePct(pct, announce) {
    const v = clamp(Math.round(Number(pct) || 0), 0, 40);
    dom.dropSlider.value = String(v);
    updateSliderFill(dom.dropSlider);
    dom.dropVal.textContent = v + '%';
    sim.setDropRate(v / 100);
    if (announce) sim._emit('INFO', '随机丢包率调整为 ' + v + '%（每个 RPC 发送时独立判定）', { tone: 'gray' });
    return v;
  }

  function submitFromUI() {
    const cmd = dom.cmdInput.value.trim();
    if (!cmd) {
      dom.cmdInput.classList.remove('is-invalid');
      void dom.cmdInput.offsetWidth;
      dom.cmdInput.classList.add('is-invalid');
      dom.cmdInput.focus();
      window.setTimeout(function () { dom.cmdInput.classList.remove('is-invalid'); }, 700);
      return { ok: false, reason: 'empty' };
    }
    const target = dom.targetSelect.value || null;
    const res = sim.clientSubmit(cmd, target);
    if (res.ok) {
      dom.cmdInput.classList.remove('is-invalid');
      dom.cmdInput.value = '';
      dom.cmdInput.focus();
      renderAll();
    } else {
      dom.cmdInput.classList.remove('is-invalid');
      void dom.cmdInput.offsetWidth;
      dom.cmdInput.classList.add('is-invalid');
      renderAll();
    }
    return res;
  }

  function resetCluster() {
    sim.reset({ autoSample: true });
    ui.targetPinnedId = null;
    ui.selectedTarget = null;
    ui.leaderOptionsKey = '';
    ui.matrixKey = '';
    ui.lastMaxLogLen = 0;
    ui.sessionId = sim.sessionId;
    ui.lastEventId = 0;
    ui.hiddenUpTo = 0;
    dom.eventList.innerHTML = '';
    dom.eventCount.textContent = '0 EVENTS';
    dom.cmdInput.value = '';
    dom.cmdInput.classList.remove('is-invalid');
    setRunning(true);
    renderAll();
  }

  const api = {
    toggleNode: function (id) { const r = sim.toggleNode(id); renderAll(); return r; },
    killNode: function (id) { const r = sim.killNode(id); renderAll(); return r; },
    restartNode: function (id) { const r = sim.restartNode(id); renderAll(); return r; },
    toggleLink: function (a, b) { const r = sim.toggleLink(a, b); renderAll(); return r; },
    applyPartition: function () { const r = sim.applyPartition(); renderAll(); return r; },
    healPartition: function () { const r = sim.healPartition(); renderAll(); return r; },
    submitCommand: function (cmd, target) {
      const r = sim.clientSubmit(cmd, target !== undefined ? target : (dom.targetSelect.value || null));
      renderAll();
      return r;
    },
    selectTarget: function (id) {
      const n = sim.nodes[id];
      if (!n || !n.alive || n.role !== 'Leader') return false;
      ui.targetPinnedId = id;
      ui.selectedTarget = id;
      dom.targetSelect.value = id;
      return true;
    },
    setSpeed: function (x) { setSpeedValue(x); renderAll(); return ui.speed; },
    setLatency: function (ms, announce) { const v = setLatencyMs(ms, announce !== false); renderAll(); return v; },
    setDropRate: function (pct, announce) { const v = setDropRatePct(pct, announce !== false); renderAll(); return v; },
    pause: function () { setRunning(false); renderAll(); },
    resume: function () { setRunning(true); renderAll(); },
    togglePause: function () { setRunning(!ui.running); renderAll(); },
    stepOnce: function () { stepOnce(); return sim.simTime; },
    reset: function () { resetCluster(); },
    clearLog: function () {
      ui.hiddenUpTo = ui.lastEventId;
      dom.eventList.innerHTML = '';
      dom.eventCount.textContent = '0 EVENTS';
    }
  };

  /* ---------------- Event stream ---------------- */

  function appendEvent(ev) {
    const list = dom.eventList;
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 90;
    const row = document.createElement('div');
    row.className = 'ev ev--' + ev.tone;
    row.dataset.kind = ev.kind;
    row.dataset.eventId = String(ev.id);
    row.innerHTML = '<div class="ev-top"><span class="ev-time">+' + ev.t.toFixed(2) + 's</span><span class="ev-term">T' + ev.term + '</span><span class="ev-kind">' + escHtml(ev.kind) + '</span></div><div class="ev-text">' + escHtml(ev.text) + '</div>';
    list.appendChild(row);
    while (list.children.length > 420) list.removeChild(list.firstChild);
    if (nearBottom || list.children.length <= 2) list.scrollTop = list.scrollHeight;
  }

  function syncEvents() {
    if (ui.sessionId !== sim.sessionId) {
      ui.sessionId = sim.sessionId;
      ui.lastEventId = 0;
      ui.hiddenUpTo = 0;
      dom.eventList.innerHTML = '';
      dom.eventCount.textContent = '0 EVENTS';
    }
    let added = false;
    for (const ev of sim.events) {
      if (ev.id <= ui.lastEventId) continue;
      ui.lastEventId = ev.id;
      if (ev.id <= ui.hiddenUpTo) continue;
      appendEvent(ev);
      added = true;
    }
    if (added) dom.eventCount.textContent = dom.eventList.children.length + ' EVENTS';
  }

  /* ---------------- SVG updates ---------------- */

  function updateHeader(summary) {
    dom.hdrTerm.textContent = 'T' + summary.maxTerm;
    const leaders = summary.leaders;
    if (leaders.length === 0) {
      dom.hdrLeader.textContent = '选举中…';
      dom.hdrLeaderCard.className = 'tele-card tele-leader is-elect';
    } else if (leaders.length === 1) {
      const ln = sim.nodes[leaders[0]];
      dom.hdrLeader.textContent = leaders[0] + ' · T' + ln.currentTerm;
      dom.hdrLeaderCard.className = 'tele-card tele-leader';
    } else {
      dom.hdrLeader.textContent = leaders.join(' / ') + ' ⚠';
      dom.hdrLeaderCard.className = 'tele-card tele-leader is-warn';
    }
    dom.hdrCommit.textContent = '#' + summary.maxCommit;
    const c = summary.consistency;
    dom.hdrConsistency.textContent = c.count + '/5 · ' + c.percent + '%';
    let cls = 'tele-card tele-consistency';
    if (c.allSame) cls += ' is-full';
    else if (c.count >= 3) cls += ' is-warn';
    else cls += ' is-bad';
    dom.hdrConsistencyCard.className = cls;
    dom.hdrSpeed.textContent = ui.speed.toFixed(2) + '×';
    dom.runStateText.textContent = ui.running ? '运行中' : '已暂停';
    dom.liveDot.classList.toggle('is-paused', !ui.running);
    dom.simClock.textContent = 'T+ ' + formatClock(sim.simTime);
  }

  function updateNetControls(summary) {
    let text = '网络正常';
    let cls = 'status-pill';
    if (summary.brainSplit) {
      text = '⚠ 脑裂告警 · ' + summary.leaders.length + ' 位 Leader';
      cls = 'status-pill is-alert';
    } else if (summary.partitionActive) {
      text = summary.leaders.length ? ('网络分区 · 多数派 ' + summary.leaders[0] + ' 在线') : '网络分区 · 多数派选举中';
      cls = 'status-pill is-alert';
    } else if (summary.anyCut) {
      text = '部分链路切断 · ' + summary.cutCount + ' 条';
      cls = 'status-pill is-warn';
    } else if (!summary.leaders.length) {
      text = '网络正常 · 选举中';
      cls = 'status-pill is-warn';
    } else {
      text = '网络正常 · ' + summary.aliveCount + '/5 在线';
    }
    dom.netStatusText.textContent = text;
    dom.netStatusPill.className = cls;
    dom.topologyPanel.classList.toggle('is-split', summary.partitionActive || summary.brainSplit);
    dom.btnPartition.classList.toggle('is-active', summary.partitionActive);
    dom.btnHeal.disabled = !summary.anyCut;
  }

  function updateHub(summary) {
    dom.hubMain.textContent = summary.aliveCount + '/5';
    let status = 'STABLE';
    let cls = 'hub';
    if (summary.brainSplit) { status = 'BRAIN SPLIT'; cls = 'hub is-split'; }
    else if (summary.partitionActive) { status = 'NET PARTITION'; cls = 'hub is-split'; }
    else if (!summary.leaders.length) { status = 'ELECTING'; cls = 'hub is-warn'; }
    else if (summary.aliveCount < 5) { status = 'DEGRADED'; cls = 'hub is-warn'; }
    else if (summary.anyCut) { status = 'LINK CUT'; cls = 'hub is-warn'; }
    if (dom.layerHub.getAttribute('class') !== cls) dom.layerHub.setAttribute('class', cls);
    if (dom.hubStatus.textContent !== status) dom.hubStatus.textContent = status;
    for (let i = 0; i < IDS.length; i++) {
      const n = sim.nodes[IDS[i]];
      let dc = 'hub-dot';
      if (!n.alive) dc += ' is-off';
      else if (n.role === 'Leader') dc += ' is-leader';
      else if (n.role === 'Candidate') dc += ' is-candidate';
      else dc += ' is-alive';
      const dot = ui.hubDotEls[i];
      if (dot.getAttribute('class') !== dc) dot.setAttribute('class', dc);
    }
  }

  function updateGroupBadges(summary) {
    const active = summary.partitionActive;
    dom.gGroupA.classList.toggle('is-active', active);
    dom.gGroupB.classList.toggle('is-active', active);
    if (!active) return;
    let leaderA = null, leaderB = null;
    for (const id of ['S1', 'S2']) {
      const n = sim.nodes[id];
      if (n.alive && n.role === 'Leader') leaderA = id;
    }
    for (const id of ['S3', 'S4', 'S5']) {
      const n = sim.nodes[id];
      if (n.alive && n.role === 'Leader') leaderB = id;
    }
    dom.groupAStatus.textContent = leaderA ? (leaderA + ' 旧主 · 可收脏写不可提交') : '2/5 少数派 · 无法凑齐多数';
    dom.groupBStatus.textContent = leaderB ? (leaderB + ' 新主 · 3/5 可提交日志') : '3/5 多数派 · 等待选举超时';
  }

  function syncLinks(summary) {
    for (const pair of LINK_PAIRS) {
      const name = pair[0] + '-' + pair[1];
      const info = ui.linkEls.get(name);
      const cut = sim.isLinkCut(pair[0], pair[1]);
      if (info.cut !== cut) {
        info.cut = cut;
        info.g.classList.toggle('is-cut', cut);
        info.title.textContent = '链路 ' + pair[0] + ' ↔ ' + pair[1] + (cut ? ' · 已切断，点击恢复' : ' · 正常，点击切断');
      }
    }
    dom.topoSvg.classList.toggle('partition-active', summary.partitionActive);
    dom.layerWall.classList.toggle('is-active', summary.partitionActive);
  }

  function syncNodes() {
    for (const id of IDS) {
      const n = sim.nodes[id];
      const refs = ui.nodeEls.get(id);
      let cls = 'node role-' + n.role.toLowerCase();
      if (!n.alive) cls += ' is-offline';
      let remaining = 0;
      if (!n.alive) {
        refs.arc.style.strokeDasharray = '4 7';
        refs.arc.style.strokeDashoffset = '0';
      } else if (n.role === 'Leader') {
        refs.arc.style.strokeDasharray = ARC_CIRC.toFixed(2) + ' ' + ARC_CIRC.toFixed(2);
        refs.arc.style.strokeDashoffset = '0';
      } else {
        remaining = clamp(1 - n.electionElapsed / n.electionTimeout, 0, 1);
        refs.arc.style.strokeDasharray = (ARC_CIRC * remaining).toFixed(2) + ' ' + ARC_CIRC.toFixed(2);
        refs.arc.style.strokeDashoffset = '0';
        if (n.role === 'Follower' && remaining < 0.3) cls += ' timeout-low';
      }
      if (refs.cls !== cls) {
        refs.cls = cls;
        refs.g.setAttribute('class', cls);
      }
      const roleLabel = n.alive ? n.role.toUpperCase() : 'OFFLINE';
      if (refs.roleText.textContent !== roleLabel) refs.roleText.textContent = roleLabel;
      const plate = 'T' + n.currentTerm + ' · 日志 ' + n.log.length + ' · 提交 ' + n.commitIndex;
      if (refs.plateText.textContent !== plate) refs.plateText.textContent = plate;
      let tip = id + ' · ' + (n.alive ? n.role : 'OFFLINE') + ' · term ' + n.currentTerm + ' · votedFor ' + (n.votedFor === null ? '∅' : n.votedFor) + ' · log ' + n.log.length + ' · commitIndex ' + n.commitIndex + ' · lastApplied ' + n.lastApplied;
      if (n.alive && n.role === 'Candidate') tip += ' · votes ' + n.votes.length + '/3 [' + n.votes.join(',') + ']';
      if (n.alive && n.role !== 'Leader') {
        tip += ' · 选举超时剩余 ' + Math.max(0, n.electionTimeout - n.electionElapsed).toFixed(2) + 's / ' + n.electionTimeout.toFixed(2) + 's';
      }
      tip += ' · 点击右下角电源键' + (n.alive ? '杀死节点' : '重启节点');
      refs.title.textContent = tip;
      const pDesc = (n.alive ? '杀死 ' : '重启 ') + id + '（模拟' + (n.alive ? '宕机' : '恢复') + '）';
      if (refs.powerBtn.getAttribute('aria-label') !== pDesc) refs.powerBtn.setAttribute('aria-label', pDesc);
      if (refs.powerTitle.textContent !== pDesc) refs.powerTitle.textContent = pDesc;
    }
  }

  function createPacketEl(pkt) {
    const st = PACKET_STYLES[pkt.kind] || PACKET_STYLES.hb;
    const g = svgEl('g', { class: 'pkt pkt--' + pkt.kind });
    if (st.tiny) {
      g.appendChild(svgEl('circle', { class: 'pkt-tiny-halo', r: (st.dotR * 2.4).toFixed(1), fill: st.color }));
      g.appendChild(svgEl('circle', { class: 'pkt-tiny-dot', r: st.dotR, fill: st.color }));
      const label = svgEl('text', { class: 'pkt-tiny-label', x: (st.dotR + 6).toFixed(1), y: 3, fill: st.color, opacity: st.labelAlpha });
      label.textContent = pkt.label;
      g.appendChild(label);
    } else {
      const w = Math.max(60, pkt.label.length * 6.0 + 30);
      g.appendChild(svgEl('rect', { class: 'pkt-capsule', x: (-w / 2).toFixed(1), y: -10, width: w.toFixed(1), height: 20, rx: 10, fill: st.bg, stroke: st.color, 'stroke-width': 1.25 }));
      g.appendChild(svgEl('circle', { class: 'pkt-inline-dot', cx: (-w / 2 + 11).toFixed(1), cy: 0, r: 2.8, fill: st.color }));
      const tag = svgEl('text', { class: 'pkt-tag', x: 4, y: 3.3, fill: st.text });
      tag.textContent = pkt.label;
      g.appendChild(tag);
      const x = svgEl('text', { class: 'pkt-x', x: (w / 2 + 9).toFixed(1), y: 4 });
      x.textContent = '×';
      g.appendChild(x);
    }
    return g;
  }

  function syncPackets() {
    const present = new Set();
    for (const pkt of sim.inflight) {
      present.add(pkt.id);
      let el = ui.packetEls.get(pkt.id);
      if (!el) {
        el = createPacketEl(pkt);
        dom.layerPackets.appendChild(el);
        ui.packetEls.set(pkt.id, el);
      }
      const p1 = NODE_POS[pkt.from], p2 = NODE_POS[pkt.to];
      const dx = p2.x - p1.x, dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const sx = p1.x + ux * 50, sy = p1.y + uy * 50;
      const ex = p2.x - ux * 50, ey = p2.y - uy * 50;
      let prog = (sim.simTime - pkt.sentAt) / (pkt.travel || 0.001);
      if (pkt.dropped && pkt.dropAt) {
        prog = Math.min(prog, (pkt.dropAt - pkt.sentAt) / (pkt.travel || 0.001));
      }
      prog = clamp(prog, 0, 1);
      const x = sx + (ex - sx) * prog;
      const y = sy + (ey - sy) * prog;
      el.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ')');
      let alpha = 1;
      if (pkt.dropped) {
        if (!el.classList.contains('is-dropped')) el.classList.add('is-dropped');
        alpha = 1 - clamp((prog - 0.22) / 0.38, 0, 1);
      }
      el.style.opacity = alpha.toFixed(3);
    }
    for (const entry of Array.from(ui.packetEls.entries())) {
      if (!present.has(entry[0])) {
        entry[1].remove();
        ui.packetEls.delete(entry[0]);
      }
    }
  }

  /* ---------------- Matrix ---------------- */

  function matrixStateKey() {
    const ref = sim.getAuthoritativeLeader();
    const parts = IDS.map(function (id) {
      const n = sim.nodes[id];
      return (n.alive ? 1 : 0) + n.role[0] + n.currentTerm + ':' + n.commitIndex + ':' + JSON.stringify(n.log.map(function (e) { return [e.term, e.command]; }));
    });
    return parts.join('|') + '#' + (ref ? ref.id + JSON.stringify(ref.log.map(function (e) { return [e.term, e.command]; })) : 'none');
  }

  function rebuildMatrix() {
    const scroll = dom.matrixScroll;
    const prevScroll = scroll.scrollLeft;
    const ref = sim.getAuthoritativeLeader();
    let maxLen = 0;
    for (const id of IDS) maxLen = Math.max(maxLen, sim.nodes[id].log.length);
    const cols = Math.max(4, maxLen + 1);
    let html = '<div class="m-grid" style="grid-template-columns: 162px repeat(' + cols + ', minmax(94px, 1fr));">';
    html += '<div class="m-head m-head-node">节点 / 状态</div>';
    for (let i = 1; i <= cols; i++) html += '<div class="m-head">#' + i + '</div>';

    for (const id of IDS) {
      const n = sim.nodes[id];
      const roleCls = !n.alive ? 'off' : (n.role === 'Leader' ? 'leader' : (n.role === 'Candidate' ? 'candidate' : 'follower'));
      const roleLabel = !n.alive ? 'OFFLINE' : n.role.toUpperCase();
      const authCls = ref && ref.id === id ? ' is-auth' : '';
      html += '<div class="m-node m-node--' + roleCls + authCls + '" data-row-node="' + id + '">' +
        '<div class="m-node-id"><span class="role-dot"></span><b>' + id + '</b><span class="m-role">' + roleLabel + '</span></div>' +
        '<div class="m-node-sub">T' + n.currentTerm + ' · commit #' + n.commitIndex + ' · log ' + n.log.length + '</div></div>';

      for (let i = 1; i <= cols; i++) {
        const e = n.log[i - 1];
        if (!e) {
          html += '<div class="slot slot--empty" data-slot-node="' + id + '" data-index="' + i + '" data-status="empty">—</div>';
          continue;
        }
        let conflict = false;
        if (ref) {
          if (i > ref.log.length) conflict = true;
          else {
            const re = ref.log[i - 1];
            conflict = !re || re.term !== e.term || re.command !== e.command;
          }
        } else {
          const counts = new Map();
          for (const oid of IDS) {
            const oe = sim.nodes[oid].log[i - 1];
            if (oe) { const s = sig(oe); counts.set(s, (counts.get(s) || 0) + 1); }
          }
          if (counts.size > 1) {
            const mine = sig(e);
            const mineCount = counts.get(mine) || 0;
            for (const pair of counts) {
              if (pair[0] !== mine && pair[1] >= mineCount) conflict = true;
            }
          }
        }
        const status = conflict ? 'conflict' : (i <= n.commitIndex ? 'committed' : 'pending');
        const isNoop = e.command === 'NOOP';
        const shownCmd = isNoop ? 'NOOP 就任屏障' : e.command;
        const statusDesc = conflict ? '冲突待覆盖：与权威 Leader 日志不一致，将被回滚覆写' : (status === 'committed' ? '已多数派提交（≥3 节点确认）' : '未提交：复制中 / 等待多数派确认');
        const title = id + ' 日志 #' + i + ' · term ' + e.term + ' · "' + e.command + '" · ' + statusDesc;
        html += '<div class="slot slot--' + status + (isNoop ? ' slot--noop' : '') + '" data-slot-node="' + id + '" data-index="' + i + '" data-status="' + status + '" data-term="' + e.term + '" data-cmd="' + escHtml(e.command) + '" title="' + escHtml(title) + '">' +
          '<span class="slot-top">T' + e.term + ' · #' + i + '</span><span class="slot-cmd">' + escHtml(shownCmd) + '</span></div>';
      }
    }
    html += '</div>';
    scroll.innerHTML = html;
    if (maxLen > ui.lastMaxLogLen) {
      scroll.scrollLeft = scroll.scrollWidth;
    } else {
      scroll.scrollLeft = prevScroll;
    }
    ui.lastMaxLogLen = maxLen;
  }

  /* ---------------- Target select ---------------- */

  function syncTargetSelect(summary) {
    const auth = sim.getAuthoritativeLeader();
    const leaders = IDS.map(function (id) { return sim.nodes[id]; })
      .filter(function (n) { return n.alive && n.role === 'Leader'; })
      .sort(function (a, b) { return (b.currentTerm - a.currentTerm) || (a.id < b.id ? -1 : 1); });
    const multiple = leaders.length > 1;
    const key = leaders.map(function (n) { return n.id + ':' + n.currentTerm + ':' + (auth && auth.id === n.id ? 'A' : 'O'); }).join('|') || 'none';
    if (key !== ui.leaderOptionsKey) {
      ui.leaderOptionsKey = key;
      if (!leaders.length) {
        dom.targetSelect.innerHTML = '<option value="">无可用 Leader</option>';
        dom.targetSelect.disabled = true;
        ui.selectedTarget = null;
      } else {
        dom.targetSelect.disabled = false;
        dom.targetSelect.innerHTML = leaders.map(function (n) {
          let label;
          if (multiple) label = n.id + ' · T' + n.currentTerm + (auth && auth.id === n.id ? ' · 新主' : ' · 旧主');
          else label = n.id + ' · T' + n.currentTerm + ' · Leader';
          return '<option value="' + n.id + '">' + label + '</option>';
        }).join('');
      }
    }
    if (!leaders.length) {
      ui.selectedTarget = null;
      return;
    }
    let chosen = null;
    if (ui.targetPinnedId && leaders.some(function (n) { return n.id === ui.targetPinnedId; })) chosen = ui.targetPinnedId;
    if (!chosen) {
      chosen = auth ? auth.id : leaders[0].id;
      ui.targetPinnedId = null;
    }
    ui.selectedTarget = chosen;
    if (dom.targetSelect.value !== chosen) dom.targetSelect.value = chosen;
  }

  function renderAll() {
    const summary = sim.getClusterSummary();
    updateHeader(summary);
    updateNetControls(summary);
    updateHub(summary);
    updateGroupBadges(summary);
    syncLinks(summary);
    syncNodes();
    syncPackets();
    syncEvents();
    syncTargetSelect(summary);
    const key = matrixStateKey();
    if (key !== ui.matrixKey) {
      ui.matrixKey = key;
      rebuildMatrix();
    }
  }

  /* ---------------- Bindings ---------------- */

  dom.topoSvg.addEventListener('click', function (e) {
    const power = e.target.closest ? e.target.closest('[data-power]') : null;
    if (power) {
      e.stopPropagation();
      api.toggleNode(power.getAttribute('data-power'));
      return;
    }
    const link = e.target.closest ? e.target.closest('[data-link]') : null;
    if (link) {
      e.stopPropagation();
      api.toggleLink(link.getAttribute('data-pair-a'), link.getAttribute('data-pair-b'));
    }
  });
  dom.topoSvg.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-power]')) {
      e.preventDefault();
      api.toggleNode(e.target.getAttribute('data-power'));
    }
  });

  dom.btnSubmit.addEventListener('click', submitFromUI);
  dom.cmdInput.addEventListener('input', function () { dom.cmdInput.classList.remove('is-invalid'); });
  dom.cmdInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); submitFromUI(); }
  });
  dom.targetSelect.addEventListener('change', function () {
    ui.targetPinnedId = dom.targetSelect.value || null;
    ui.selectedTarget = dom.targetSelect.value || null;
  });
  dom.btnPartition.addEventListener('click', function () { api.applyPartition(); });
  dom.btnHeal.addEventListener('click', function () { api.healPartition(); });
  dom.btnReset.addEventListener('click', function () { resetCluster(); });
  dom.btnPause.addEventListener('click', function () { setRunning(!ui.running); });
  dom.btnStep.addEventListener('click', function () { stepOnce(); });
  dom.btnClearLog.addEventListener('click', function () { api.clearLog(); });
  dom.latencySlider.addEventListener('input', function () { setLatencyMs(dom.latencySlider.value, false); });
  dom.latencySlider.addEventListener('change', function () { setLatencyMs(dom.latencySlider.value, true); });
  dom.dropSlider.addEventListener('input', function () { setDropRatePct(dom.dropSlider.value, false); });
  dom.dropSlider.addEventListener('change', function () { setDropRatePct(dom.dropSlider.value, true); });
  dom.speedSlider.addEventListener('input', function () { setSpeedValue(dom.speedSlider.value); });
  dom.speedSlider.addEventListener('change', function () {
    sim._emit('INFO', '时间倍速调整为 ' + ui.speed.toFixed(2) + '×' + (ui.speed < 1 ? '（慢动作观测）' : ''), { tone: 'gray' });
  });
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' || e.repeat) return;
    const t = e.target;
    const tag = (t && t.tagName ? t.tagName : '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
    if (t && t.closest && t.closest('[data-power]')) return;
    e.preventDefault();
    setRunning(!ui.running);
  });
  window.addEventListener('blur', function () { ui.lastTs = 0; });

  buildTicks();
  buildHubDots();
  buildNodes();
  buildLinks();

  setLatencyMs(110, false);
  setDropRatePct(0, false);
  setSpeedValue(1);
  setRunning(true);
  renderAll();

  let lastFrameSec = 0;
  function frame(ts) {
    const nowSec = ts / 1000;
    if (!lastFrameSec) lastFrameSec = nowSec;
    let realDt = nowSec - lastFrameSec;
    lastFrameSec = nowSec;
    if (realDt < 0) realDt = 0;
    if (realDt > 0.05) realDt = 0.05;
    if (ui.running) {
      const dt = realDt * ui.speed;
      if (dt > 0) sim.step(dt);
    }
    renderAll();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.RaftLab = {
    get sim() { return sim; },
    get ui() { return ui; },
    api: api,
    constants: RAFT_CONST,
    nodes: NODE_POS,
    state: function () {
      const snap = sim.snapshot();
      snap.running = ui.running;
      snap.speed = ui.speed;
      snap.selectedTarget = ui.selectedTarget;
      snap.latencyMs = Math.round(sim.latency * 1000);
      snap.dropPct = Math.round(sim.dropRate * 100);
      snap.runningState = ui.running ? 'running' : 'paused';
      snap.sessionId = sim.sessionId;
      return snap;
    }
  };
})();
