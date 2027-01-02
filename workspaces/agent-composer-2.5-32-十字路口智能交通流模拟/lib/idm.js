var TrafficLab = globalThis.TrafficLab;

TrafficLab.idm = {
  accel(v, vLead, gap, params) {
    const { v0, a, b, s0, T, delta } = params || TrafficLab.CONST.IDM;
    const dv = v - vLead;
    const sStar = s0 + Math.max(0, v * T + (v * dv) / (2 * Math.sqrt(a * b)));
    const free = 1 - Math.pow(v / v0, delta);
    const interact = -Math.pow(sStar / Math.max(gap, 0.5), 2);
    return a * (free + interact);
  },
};