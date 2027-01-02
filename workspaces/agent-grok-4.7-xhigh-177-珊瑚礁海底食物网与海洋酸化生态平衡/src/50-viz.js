(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  const NODES = [
    { i: 0, x: 200, y: 52, label: '浮游/虫黄藻' },
    { i: 1, x: 200, y: 148, label: '造礁珊瑚' },
    { i: 2, x: 72, y: 148, label: '大型藻类' },
    { i: 3, x: 72, y: 258, label: '海胆' },
    { i: 4, x: 200, y: 258, label: '鹦嘴鱼' },
    { i: 5, x: 328, y: 258, label: '礁鲨' },
    { i: 6, x: 200, y: 358, label: '分解者' }
  ];

  const EDGES = [
    { key: 'pToC', from: 0, to: 1 },
    { key: 'algaeToF', from: 2, to: 4 },
    { key: 'algaeToU', from: 2, to: 3 },
    { key: 'coralToU', from: 1, to: 3 },
    { key: 'fToS', from: 4, to: 5 },
    { key: 'uToS', from: 3, to: 5 },
    { key: 'pToF', from: 0, to: 4 },
    { key: 'habitatCF', from: 1, to: 4 },
    { key: 'detritusToD', from: 1, to: 6 },
    { key: 'detritusToD', from: 2, to: 6, dup: true },
    { key: 'detritusToD', from: 4, to: 6, dup: true },
    { key: 'dToP', from: 6, to: 0 }
  ];

  RI.FoodWebViz = class FoodWebViz {
    constructor(svg) {
      this.svg = svg;
      this.t = 0;
      this._built = false;
    }

    _build() {
      const ns = 'http://www.w3.org/2000/svg';
      while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
      const defs = document.createElementNS(ns, 'defs');
      defs.innerHTML = `
        <marker id="arrowGlow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#9be7ff"></path>
        </marker>`;
      this.svg.appendChild(defs);
      this.edgeEls = [];
      EDGES.forEach((e, idx) => {
        const a = NODES.find((n) => n.i === e.from);
        const b = NODES.find((n) => n.i === e.to);
        const path = document.createElementNS(ns, 'path');
        const mx = (a.x + b.x) / 2 + (e.dup ? 18 : 0);
        const my = (a.y + b.y) / 2;
        path.setAttribute('d', `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`);
        path.setAttribute('class', 'food-edge');
        path.setAttribute('fill', 'none');
        path.setAttribute('marker-end', 'url(#arrowGlow)');
        path.dataset.key = e.key;
        this.svg.appendChild(path);
        this.edgeEls.push({ el: path, spec: e, idx });
      });
      this.nodeEls = [];
      NODES.forEach((n) => {
        const g = document.createElementNS(ns, 'g');
        g.setAttribute('class', 'food-node');
        g.setAttribute('data-species', String(n.i));
        g.setAttribute('transform', `translate(${n.x},${n.y})`);
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('r', '18');
        c.setAttribute('fill', RI.SPECIES_COLORS[n.i]);
        c.setAttribute('fill-opacity', '0.9');
        const t = document.createElementNS(ns, 'text');
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('y', '34');
        t.setAttribute('fill', '#d7eef4');
        t.setAttribute('font-size', '11');
        t.textContent = n.label;
        g.appendChild(c);
        g.appendChild(t);
        this.svg.appendChild(g);
        this.nodeEls.push({ g, c, n });
      });
      this._built = true;
    }

    update(flows, biomass) {
      if (!this._built) this._build();
      this.t += 0.08;
      const maxB = Math.max(...biomass, 0.2);
      this.edgeEls.forEach((item) => {
        const rate = flows[item.spec.key] || 0;
        const src = biomass[item.spec.from] || 0;
        const alive = src > 0.06 && rate > 0.0004;
        const width = alive ? RI.clamp(1.2 + rate * 90, 1.2, 7.5) : 0.6;
        item.el.setAttribute('stroke', alive ? '#8cecff' : '#34505c');
        item.el.setAttribute('stroke-width', String(width));
        item.el.setAttribute('stroke-opacity', alive ? '0.9' : '0.18');
        item.el.setAttribute('stroke-dasharray', alive ? '7 9' : '2 10');
        item.el.setAttribute('stroke-dashoffset', String(-(this.t * (8 + rate * 40) + item.idx * 6)));
      });
      this.nodeEls.forEach((item) => {
        const b = biomass[item.n.i] || 0;
        const r = 13 + 8 * RI.clamp(b / maxB, 0.15, 1);
        item.c.setAttribute('r', String(r));
        item.c.setAttribute('fill-opacity', String(0.35 + 0.6 * RI.clamp(b / 0.8, 0, 1)));
      });
    }
  };

  RI.ChartViz = class ChartViz {
    constructor(series, phase, legend) {
      this.series = series;
      this.phase = phase;
      this.legend = legend;
      this.sctx = series.getContext('2d');
      this.pctx = phase.getContext('2d');
      this.history = [];
      this.phasePair = 'coral_algae';
      this._legend();
    }

    _legend() {
      if (!this.legend) return;
      this.legend.innerHTML = RI.SPECIES.map((name, i) =>
        `<span class="lg"><i style="background:${RI.SPECIES_COLORS[i]}"></i>${name}</span>`
      ).join('');
    }

    setPhasePair(v) {
      this.phasePair = v;
    }

    pushSample(days, biomass) {
      this.history.push({ days, y: biomass.slice() });
      if (this.history.length > 420) this.history.shift();
    }

    resize() {
      const fit = (canvas) => {
        const parent = canvas.parentElement;
        const extra = canvas.id === 'phaseCanvas' ? 42 : 52;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(240, Math.floor(parent.clientWidth - 8));
        const h = Math.max(220, Math.floor(parent.clientHeight - extra));
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { w, h, ctx };
      };
      this.sFit = fit(this.series);
      this.pFit = fit(this.phase);
    }

    draw() {
      this._drawSeries();
      this._drawPhase();
    }

    _normSeries() {
      const maxes = [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4];
      this.history.forEach((pt) => {
        for (let i = 0; i < 7; i++) maxes[i] = Math.max(maxes[i], pt.y[i]);
      });
      return maxes.map((m) => m * 1.12);
    }

    _drawSeries() {
      if (!this.sFit) this.resize();
      const { w, h, ctx } = this.sFit;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#071824';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(140,190,210,0.15)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const y = (h - 24) * (i / 4) + 8;
        ctx.beginPath();
        ctx.moveTo(28, y);
        ctx.lineTo(w - 8, y);
        ctx.stroke();
      }
      if (this.history.length < 2) return;
      const t0 = this.history[0].days;
      const t1 = this.history[this.history.length - 1].days;
      const span = Math.max(1, t1 - t0);
      const maxes = this._normSeries();
      for (let s = 0; s < 7; s++) {
        ctx.beginPath();
        ctx.strokeStyle = RI.SPECIES_COLORS[s];
        ctx.lineWidth = 1.8;
        this.history.forEach((pt, idx) => {
          const x = 28 + ((pt.days - t0) / span) * (w - 40);
          const nv = pt.y[s] / maxes[s];
          const y = h - 18 - RI.clamp(nv, 0, 1) * (h - 36);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(200,230,240,0.7)';
      ctx.font = '10px sans-serif';
      ctx.fillText('归一化生物量', 8, 12);
    }

    _drawPhase() {
      if (!this.pFit) this.resize();
      const { w, h, ctx } = this.pFit;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#071824';
      ctx.fillRect(0, 0, w, h);
      const pair = this.phasePair === 'shark_fish' ? [5, 4] : [1, 2];
      const labels = this.phasePair === 'shark_fish' ? ['鹦嘴鱼 F', '礁鲨 S'] : ['大型藻 A', '造礁珊瑚 C'];
      ctx.strokeStyle = 'rgba(140,190,210,0.25)';
      ctx.beginPath();
      ctx.moveTo(32, 10);
      ctx.lineTo(32, h - 24);
      ctx.lineTo(w - 10, h - 24);
      ctx.stroke();
      ctx.fillStyle = 'rgba(200,230,240,0.7)';
      ctx.font = '10px sans-serif';
      ctx.fillText(labels[0], w - 86, h - 8);
      ctx.fillText(labels[1], 36, 14);
      if (this.history.length < 2) return;
      let maxX = 0.4, maxY = 0.4;
      this.history.forEach((pt) => {
        maxX = Math.max(maxX, pt.y[pair[1]]);
        maxY = Math.max(maxY, pt.y[pair[0]]);
      });
      ctx.beginPath();
      this.history.forEach((pt, idx) => {
        const x = 32 + (pt.y[pair[1]] / maxX) * (w - 48);
        const y = h - 24 - (pt.y[pair[0]] / maxY) * (h - 40);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#7ee0ff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const last = this.history[this.history.length - 1];
      const lx = 32 + (last.y[pair[1]] / maxX) * (w - 48);
      const ly = h - 24 - (last.y[pair[0]] / maxY) * (h - 40);
      ctx.fillStyle = '#ffd27a';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
})();
