var TrafficLab = globalThis.TrafficLab;

let _nextId = 1;

TrafficLab.Vehicle = class Vehicle {
  constructor(approach, movement, type) {
    this.id = _nextId++;
    this.approach = approach;
    this.movement = movement;
    this.type = type || 'car';
    this.path = TrafficLab.geom.buildLanePath(approach, movement);
    this.s = 0;
    this.v = 0;
    this.waitTime = 0;
    this.braking = false;
    this.blinkOn = true;
    this._blinkT = 0;
    this.done = false;
    this.hue = Math.floor(Math.random() * 360);
  }

  length() {
    return TrafficLab.CONST.TYPE_SIZE[this.type].l;
  }

  width() {
    return TrafficLab.CONST.TYPE_SIZE[this.type].w;
  }

  pastStopLine() {
    return this.s > this.path.stopS + 6;
  }

  update(dt, signals, leaders) {
    if (this.done) return;
    const pastStop = this.pastStopLine();
    const mayGo = signals.allows(this.approach, this.movement, this.s, this.path, pastStop);
    const stopS = this.path.stopS;
    let vDes = TrafficLab.CONST.IDM.v0;
    let gap = 1e6;
    let vLead = 0;

    if (leaders.length) {
      const lead = leaders[0];
      gap = lead.s - this.s - lead.length() * 0.55;
      vLead = lead.v;
    }

    let holdStop = false;
    if (!mayGo && this.s < this.path.approachLen && !pastStop) {
      const distStop = stopS - this.s;
      if (distStop < 90) {
        holdStop = true;
        vDes = Math.min(vDes, Math.max(0, distStop * 2.2));
        if (distStop < 3) vDes = 0;
      } else vDes = Math.min(vDes, distStop * 1.5);
    }

    if (gap < 120) {
      vDes = Math.min(vDes, Math.max(0, gap * 2));
    }

    if (this.s < stopS && !mayGo) this.waitTime += dt;

    let acc = TrafficLab.idm.accel(this.v, vLead, gap, TrafficLab.CONST.IDM);
    if (holdStop && this.s >= stopS - 1) {
      acc = Math.min(acc, -TrafficLab.CONST.IDM.b);
      if (this.s > stopS) this.s = stopS;
    }
    acc = Math.max(-TrafficLab.CONST.IDM.b, Math.min(TrafficLab.CONST.IDM.a, acc));
    if (vDes === 0 && this.v < 2) acc = Math.min(acc, -30);

    this.v = Math.max(0, this.v + acc * dt);
    if (this.v > vDes) this.v = Math.max(vDes, this.v - TrafficLab.CONST.IDM.b * dt * 0.5);

    const nextS = this.s + this.v * dt;
    const maxS = leaders.length ? leaders[0].s - leaders[0].length() * 0.5 - 2 : this.path.totalLen;
    this.s = Math.min(nextS, maxS);
    this.braking = acc < -8 || (holdStop && this.v > 1);

    if (this.movement !== 'straight') {
      this._blinkT += dt;
      if (this._blinkT > 0.35) {
        this._blinkT = 0;
        this.blinkOn = !this.blinkOn;
      }
    }

    if (this.s >= this.path.totalLen - 8) this.done = true;
  }

  posHeading() {
    const p = TrafficLab.geom.pointOnPath(this.path, this.s);
    const h = TrafficLab.geom.headingOnPath(this.path, this.s);
    return { x: p.x, y: p.y, h, inCurve: p.inCurve };
  }
};

TrafficLab.drawVehicle = function drawVehicle(ctx, v, now) {
  const { x, y, h } = v.posHeading();
  const { w, l } = TrafficLab.CONST.TYPE_SIZE[v.type];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(h);
  const body =
    v.type === 'bus'
      ? '#f0c14b'
      : v.type === 'ambulance'
        ? '#f5f5f5'
        : `hsl(${v.hue}, 55%, 48%)`;
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.2;
  const rx = l / 2;
  const ry = w / 2;
  ctx.beginPath();
  ctx.roundRect(-rx, -ry, l, w, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(180,210,255,0.75)';
  ctx.fillRect(-rx + 6, -ry + 3, l * 0.35, w - 6);

  if (v.type === 'ambulance') {
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-4, -ry - 2, 8, w + 4);
  }

  const blinkSide = v.movement === 'left' ? -1 : v.movement === 'right' ? 1 : 0;
  if (blinkSide && v.blinkOn) {
    ctx.fillStyle = '#ffb020';
    ctx.fillRect(blinkSide * (rx - 4), -ry + 2, 5, w - 4);
  }

  if (v.braking) {
    ctx.fillStyle = '#ff3030';
    ctx.shadowColor = '#ff3030';
    ctx.shadowBlur = 8;
    ctx.fillRect(-rx - 2, -ry + 3, 4, w - 6);
    ctx.fillRect(-rx - 2, ry - 7, 4, w - 6);
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = '#fff8d0';
    ctx.fillRect(rx - 6, -ry + 4, 5, 4);
    ctx.fillRect(rx - 6, ry - 8, 5, 4);
  }

  ctx.restore();
};