var TrafficLab = globalThis.TrafficLab;

TrafficLab.UI = class UI {
  constructor(sim, canvas) {
    this.sim = sim;
    this.canvas = canvas;
    this._bind();
  }

  _bind() {
    const $ = (id) => document.getElementById(id);
    $('mode-btns').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      document.querySelectorAll('#mode-btns button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      this.sim.signals.setMode(btn.dataset.mode);
    });

    const ew = $('ew-rate');
    const ns = $('ns-rate');
    const syncRates = () => {
      this.sim.rates.ew = parseFloat(ew.value);
      this.sim.rates.ns = parseFloat(ns.value);
      $('ew-val').textContent = `${this.sim.rates.ew.toFixed(1)}×`;
      $('ns-val').textContent = `${this.sim.rates.ns.toFixed(1)}×`;
    };
    ew.addEventListener('input', syncRates);
    ns.addEventListener('input', syncRates);
    syncRates();

    $('speed-btns').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speed]');
      if (!btn) return;
      const sp = parseInt(btn.dataset.speed, 10);
      this.sim.speedMul = sp;
      this.sim.paused = sp === 0;
      document.querySelectorAll('#speed-btns button').forEach((b) => b.classList.remove('active'));
      if (!this.sim.paused) btn.classList.add('active');
      else $('btn-pause').classList.add('active');
    });

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
      const sy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
      const w = this.sim.screenToWorld(this.canvas, sx, sy);
      const dir = this.sim.hitTestSignal(w.x, w.y);
      if (dir) this.sim.signals.toggleManualDir(dir);
    });
  }

  update() {
    const $ = (id) => document.getElementById(id);
    $('m-throughput').innerHTML = `${this.sim.metrics.throughput} <span>辆</span>`;
    const q = this.sim.metrics.currentQueue(this.sim.vehicles);
    $('m-queue').innerHTML = `${q} <span>辆</span>`;
    $('m-wait').innerHTML = `${this.sim.metrics.avgWait().toFixed(1)} <span>秒</span>`;
    $('phase-label').textContent = this.sim.signals.phase.name;

    const spark = document.getElementById('sparkline');
    if (spark) {
      const ctx = spark.getContext('2d');
      this.sim.metrics.drawSparkline(ctx, spark.width, spark.height);
    }
  }

  resizeSparkline() {
    const spark = document.getElementById('sparkline');
    if (!spark) return;
    spark.width = spark.clientWidth * devicePixelRatio;
    spark.height = spark.clientHeight * devicePixelRatio;
  }
};