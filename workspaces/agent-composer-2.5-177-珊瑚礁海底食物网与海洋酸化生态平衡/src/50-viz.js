(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  const WEB_NODES = [
    { id: 'P', label: '浮游/虫黄藻', x: 200, y: 55, i: RI.P },
    { id: 'C', label: '造礁珊瑚', x: 200, y: 130, i: RI.C },
    { id: 'A', label: '大型藻', x: 80, y: 130, i: RI.A },
    { id: 'U', label: '海胆', x: 80, y: 210, i: RI.U },
    { id: 'F', label: '鹦嘴鱼', x: 200, y: 210, i: RI.F },
    { id: 'S', label: '礁鲨', x: 320, y: 210, i: RI.S },
    { id: 'D', label: '分解者', x: 200, y: 310, i: RI.D }
  ];
  const WEB_EDGES = [
    ['P', 'C'], ['P', 'F'], ['C', 'U'], ['A', 'U'], ['A', 'F'],
    ['F', 'S'], ['U', 'F'], ['C', 'D'], ['A', 'D'], ['F', 'D'], ['D', 'P']
  ];

  RI.FoodWebViz = class FoodWebViz {
    constructor(svg) {
      this.svg = svg;
      this.ns = 'http://www.w3.org/2000/svg';
      this._build();
    }

    _build() {
      const s = this.svg;
      while (s.firstChild) s.removeChild(s.firstChild);
      this.edgeEls = [];
      this.flowEls = [];
      const defs = document.createElementNS(this.ns, 'defs');
      defs.innerHTML = '<filter id="glow"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
      s.appendChild(defs);
      const gEdges = document.createElementNS(this.ns, 'g');
      gEdges.setAttribute('id', 'webEdges');
      s.appendChild(gEdges);
      const nodeBy = {};
      for (const e of WEB_EDGES) {
        const line = document.createElementNS(this.ns, 'path');
        line.setAttribute('class', 'food-edge');
        gEdges.appendChild(line);
        this.edgeEls.push({ el: line, e });
        const flow = document.createElementNS(this.ns, 'path');
        flow.setAttribute('class', 'food-edge-flow');
        gEdges.appendChild(flow);
        this.flowEls.push({ el: flow, e });
      }
      const gNodes = document.createElementNS(this.ns, 'g');
      gNodes.setAttribute('id', 'webNodes');
      s.appendChild(gNodes);
      for (const n of WEB_NODES) {
        nodeBy[n.id] = n;
        const g = document.createElementNS(this.ns, 'g');
        g.setAttribute('class', 'food-node');
        g.dataset.species = String(n.i);
        const c = document.createElementNS(this.ns, 'circle');
        c.setAttribute('r', 28);
        c.setAttribute('fill', RI.SPECIES_COLORS[n.i]);
        g.appendChild(c);
        const t1 = document.createElementNS(this.ns, 'text');
        t1.setAttribute('y', 4);
        t1.textContent = n.id;
        g.appendChild(t1);
        const t2 = document.createElementNS(this.ns, 'text');
        t2.setAttribute('y', 18);
        t2.setAttribute('font-size', '9');
        t2.textContent = n.label;
        g.appendChild(t2);
        g.setAttribute('transform', `translate(${n.x},${n.y})`);
        gNodes.appendChild(g);
      }
      this.nodeBy = nodeBy;
    }

    update(flows, biomass) {
      const flowMap = {
        'P-C': flows.pToC,
        'P-F': biomass[RI.P] * biomass[RI.F] * 0.05 * RI.EFFICIENCY,
        'C-U': biomass[RI.C] * biomass[RI.U] * 0.04 * RI.EFFICIENCY,
        'A-U': flows.algaeToUF * 0.5,
        'A-F': flows.algaeToUF * 0.5,
        'F-S': flows.fToS,
        'U-F': biomass[RI.U] * biomass[RI.F] * 0.02,
        'C-D': flows.detritusToD * 0.4,
        'A-D': flows.detritusToD * 0.3,
        'F-D': flows.detritusToD * 0.3,
        'D-P': flows.dToP
      };
      const maxF = Math.max(0.001, ...Object.values(flowMap));
      this.edgeEls.forEach(({ el, e }) => {
        const a = this.nodeBy[e[0]];
        const b = this.nodeBy[e[1]];
        const key = `${e[0]}-${e[1]}`;
        const f = flowMap[key] || 0;
        const w = 0.5 + (f / maxF) * 5;
        const op = RI.clamp(f / maxF, 0.08, 1);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 - 20;
        const d = `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`;
        el.setAttribute('d', d);
        el.setAttribute('stroke', `rgba(62,232,214,${op})`);
        el.setAttribute('stroke-width', String(w));
      });
      this.flowEls.forEach(({ el, e }, idx) => {
        const a = this.nodeBy[e[0]];
        const b = this.nodeBy[e[1]];
        const d = `M${a.x},${a.y} L${b.x},${b.y}`;
        el.setAttribute('d', d);
        el.style.animationDuration = `${1.4 - (idx % 5) * 0.1}s`;
      });
    }
  };

  RI.ChartViz = class ChartViz {
    constructor(biomassCanvas, phaseCanvas, legendEl) {
      this.bc = biomassCanvas;
      this.pc = phaseCanvas;
      this.legend = legendEl;
      this.bctx = biomassCanvas.getContext('2d');
      this.pctx = phaseCanvas.getContext('2d');
      this.history = [];
      this.phasePair = 'coral_algae';
      this._buildLegend();
    }

    _buildLegend() {
      this.legend.innerHTML = RI.SPECIES.slice(0, 7).map((name, i) =>
        `<span style="--c:${RI.SPECIES_COLORS[i]}">${name}</span>`
      ).join('');
      for (const sp of this.legend.querySelectorAll('span')) {
        sp.style.setProperty('--legend', sp.style.getPropertyValue('--c'));
        const c = RI.SPECIES_COLORS[[...this.legend.children].indexOf(sp)];
        sp.querySelector?.('::before');
        sp.innerHTML = `<i style="display:inline-block;width:8px;height:8px;background:${c};border-radius:2px;margin-right:4px"></i>${sp.textContent}`;
      }
      this.legend.innerHTML = RI.SPECIES.map((name, i) =>
        `<span><i style="display:inline-block;width:8px;height:8px;background:${RI.SPECIES_COLORS[i]};border-radius:2px;margin-right:4px;vertical-align:middle"></i>${name}</span>`
      ).join('');
    }

    setPhasePair(pair) { this.phasePair = pair; }

    pushSample(day, y) {
      this.history.push({ day, y: y.slice() });
      if (this.history.length > 400) this.history.shift();
    }

    resize() {
      for (const c of [this.bc, this.pc]) {
        const r = c.parentElement.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        c.width = Math.floor(r.width * dpr);
        c.height = Math.floor(Math.max(160, r.height - (c === this.bc ? 40 : 30)) * dpr);
        c.style.width = `${r.width}px`;
        c.style.height = `${c.height / dpr}px`;
      }
    }

    draw() {
      this._drawBiomass();
      this._drawPhase();
    }

    _drawBiomass() {
      const ctx = this.bctx;
      const w = this.bc.width;
      const h = this.bc.height;
      const dpr = w / parseFloat(this.bc.style.width || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const lw = parseFloat(this.bc.style.width);
      const lh = this.bc.height / dpr;
      ctx.fillStyle = 'rgba(0,14,24,0.85)';
      ctx.fillRect(0, 0, lw, lh);
      const hist = this.history;
      if (hist.length < 2) return;
      const t0 = hist[0].day;
      const t1 = hist[hist.length - 1].day || t0 + 1;
      const maxY = Math.max(0.5, ...hist.flatMap((s) => s.y));
      const pad = 28;
      for (let sp = 0; sp < 7; sp++) {
        ctx.strokeStyle = RI.SPECIES_COLORS[sp];
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        hist.forEach((s, i) => {
          const x = pad + ((s.day - t0) / (t1 - t0 || 1)) * (lw - pad * 2);
          const y = lh - pad - (s.y[sp] / maxY) * (lh - pad * 2);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(140,180,200,0.6)';
      ctx.font = '10px sans-serif';
      ctx.fillText('归一化生物量 · 洛特卡-沃尔泰拉 RK4', pad, 14);
    }

    _drawPhase() {
      const ctx = this.pctx;
      const dpr = this.pc.width / parseFloat(this.pc.style.width || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const lw = parseFloat(this.pc.style.width);
      const lh = this.pc.height / dpr;
      ctx.fillStyle = 'rgba(0,14,24,0.85)';
      ctx.fillRect(0, 0, lw, lh);
      const hist = this.history;
      if (hist.length < 3) return;
      const [i, j] = this.phasePair === 'shark_fish' ? [RI.S, RI.F] : [RI.C, RI.A];
      const maxA = Math.max(0.3, ...hist.map((s) => s.y[i]));
      const maxB = Math.max(0.3, ...hist.map((s) => s.y[j]));
      const pad = 32;
      ctx.strokeStyle = '#3ee8d6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      hist.forEach((s, k) => {
        const x = pad + (s.y[i] / maxA) * (lw - pad * 2);
        const y = lh - pad - (s.y[j] / maxB) * (lh - pad * 2);
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.fillStyle = 'rgba(140,180,200,0.7)';
      ctx.font = '10px sans-serif';
      ctx.fillText(`${RI.SPECIES[i]} vs ${RI.SPECIES[j]}`, pad, 14);
    }
  };

  RI.ReefAudio = class ReefAudio {
    constructor() {
      this.ctx = null;
      this.on = false;
    }
    setEnabled(v) {
      this.on = v;
      if (v && !this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this._startAmbience();
      }
      if (!v && this.ctx) {
        this.ctx.close();
        this.ctx = null;
      }
    }
    _startAmbience() {
      const ac = this.ctx;
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.08;
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filt = ac.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 420;
      const gain = ac.createGain();
      gain.gain.value = 0.04;
      src.connect(filt);
      filt.connect(gain);
      gain.connect(ac.destination);
      src.start();
      this._bubble(ac, gain);
    }
    _bubble(ac, dest) {
      if (!this.on) return;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.value = 180 + Math.random() * 120;
      g.gain.value = 0;
      o.connect(g);
      g.connect(dest);
      o.start();
      g.gain.linearRampToValueAtTime(0.015, ac.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.25);
      o.stop(ac.currentTime + 0.3);
      setTimeout(() => this._bubble(ac, dest), 800 + Math.random() * 2200);
    }
  };
})();