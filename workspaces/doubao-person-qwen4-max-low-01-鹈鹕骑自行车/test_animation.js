// 鹈鹕骑自行车 · 动画断言（由 shot.py --eval-file 注入，async 环境）
const g = id => document.getElementById(id);
const rot = el => { const m = /rotate\(([-\d.]+)/.exec(el.getAttribute('transform') || ''); return m ? parseFloat(m[1]) : 0; };
const tr = el => { const m = /translate\(([-\d.]+)[, ]([-\d.]+)/.exec(el.getAttribute('transform') || ''); return m ? [parseFloat(m[1]), parseFloat(m[2])] : [0, 0]; };
const end = id => { const e = g(id); return [parseFloat(e.getAttribute('x2')), parseFloat(e.getAttribute('y2'))]; };
const nums = id => g(id).getAttribute('d').match(/-?\d+\.?\d*/g).map(Number);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const BB = [578, 548], CRANK = 52, L1 = 125, L2 = 122;

function sample() {
  return {
    wheelRear: rot(g('wheelRear')), wheelFront: rot(g('wheelFront')),
    pNear: end('crankNear'), pFar: end('crankFar'),
    pedalNear: tr(g('pedalNear')), pedalFar: tr(g('pedalFar')),
    footNear: tr(g('footNear')), footFar: tr(g('footFar')),
    thighN: nums('thighNear'), shinN: nums('shinNear'),
    chainOffset: parseFloat(g('chainDash').getAttribute('stroke-dashoffset') || '0'),
  };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

await sleep(400);
const s1 = sample();
await sleep(700);
const s2 = sample();
await sleep(700);
const s3 = sample();
const S = [s1, s2, s3];
const checks = [];
const add = (name, pass, detail) => checks.push({ name, pass: !!pass, detail: detail || '' });

add('车轮持续顺时针旋转', s1.wheelRear < s2.wheelRear && s2.wheelRear < s3.wheelRear,
    `${s1.wheelRear.toFixed(1)} -> ${s3.wheelRear.toFixed(1)} deg`);
add('前后轮同步', S.every(s => Math.abs(s.wheelFront - s.wheelRear) < 1e-6));
add('曲柄半径恒定=52', S.every(s => Math.abs(dist(s.pNear, BB) - CRANK) < 0.6 && Math.abs(dist(s.pFar, BB) - CRANK) < 0.6));
add('两脚踏相位差180°', S.every(s => dist([(s.pNear[0] + s.pFar[0]) / 2, (s.pNear[1] + s.pFar[1]) / 2], BB) < 0.6));
add('脚踏与曲柄端同点', S.every(s => dist(s.pNear, s.pedalNear) < 0.6 && dist(s.pFar, s.pedalFar) < 0.6));
add('脚蹼贴合脚踏', S.every(s => dist(s.footNear, [s.pedalNear[0], s.pedalNear[1] - 4]) < 0.6 && dist(s.footFar, [s.pedalFar[0], s.pedalFar[1] - 4]) < 0.6));
add('近腿大腿长≈125', S.every(s => Math.abs(dist(s.thighN.slice(0, 2), s.thighN.slice(-2)) - L1) < 4),
    S.map(s => dist(s.thighN.slice(0, 2), s.thighN.slice(-2)).toFixed(1)).join('/'));
add('近腿小腿长≈122', S.every(s => Math.abs(dist(s.shinN.slice(0, 2), s.shinN.slice(-2)) - L2) < 1.5),
    S.map(s => dist(s.shinN.slice(0, 2), s.shinN.slice(-2)).toFixed(1)).join('/'));
add('小腿末端=脚踏', S.every(s => dist(s.shinN.slice(-2), s.pNear) < 0.6));
add('膝盖朝前不反关节', S.every(s => s.thighN.slice(-2)[0] > s.thighN[0]));
add('链条在流动', s1.chainOffset !== s2.chainOffset && s2.chainOffset !== s3.chainOffset);
add('曲柄在旋转', dist(s1.pNear, s3.pNear) > 5);

return { pass: checks.every(c => c.pass), checks };