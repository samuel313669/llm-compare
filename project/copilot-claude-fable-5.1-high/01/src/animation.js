(function () {
  'use strict';

  // ---- 几何常量（与 src/CONTRACT.md 一致）----
  var BB = { x: 515, y: 480 };        // 五通 / 曲柄中心
  var CRANK = 48;                     // 曲柄长度
  var WHEEL_R = 100;                  // 车轮半径
  var GEAR_RATIO = 40 / 16;           // 牙盘齿数 : 飞轮齿数 → 曲柄转一圈车轮转 2.5 圈
  var CADENCE = 0.55;                 // 曲柄转速（圈/秒）
  var HIP_NEAR = { x: 478, y: 338 };
  var HIP_FAR = { x: 470, y: 334 };
  var THIGH = 105, SHIN = 100;
  var FOOT_ABOVE_PEDAL = 6;           // 踝关节位于脚踏上方的高度

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    spins: document.querySelectorAll('.bk-spin'),
    crankNear: $('bk-crank-near'),
    crankFar: $('bk-crank-far'),
    pedalNear: $('bk-pedal-near'),
    pedalFar: $('bk-pedal-far'),
    thighNear: $('pl-thigh-near'), shinNear: $('pl-shin-near'), footNear: $('pl-foot-near'),
    thighFar: $('pl-thigh-far'), shinFar: $('pl-shin-far'), footFar: $('pl-foot-far'),
    body: $('pl-body')
  };

  var deg = function (rad) { return rad * 180 / Math.PI; };
  var fmt = function (n) { return Math.round(n * 100) / 100; };

  // 两段骨骼 IK：已知髋 h、踝 a，求膝 k；膝盖朝前（+x 方向）弯曲
  function solveKnee(h, a) {
    var dx = a.x - h.x, dy = a.y - h.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var reach = THIGH + SHIN - 0.5;
    if (d > reach) { // 超出可达范围则沿直线拉伸（契约几何下不会发生，保险起见）
      dx *= reach / d; dy *= reach / d; d = reach;
      a = { x: h.x + dx, y: h.y + dy };
    }
    if (d < Math.abs(THIGH - SHIN) + 0.5) d = Math.abs(THIGH - SHIN) + 0.5;
    // 余弦定理求髋到膝在髋-踝连线上的投影
    var p = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
    var hh = Math.sqrt(Math.max(THIGH * THIGH - p * p, 0));
    var ux = dx / d, uy = dy / d;
    // 法向量两解，选膝盖更靠前（x 更大）的一侧
    var k1 = { x: h.x + ux * p - uy * hh, y: h.y + uy * p + ux * hh };
    var k2 = { x: h.x + ux * p + uy * hh, y: h.y + uy * p - ux * hh };
    return { knee: k1.x >= k2.x ? k1 : k2, ankle: a };
  }

  function placeLeg(hip, pedalAngle, thigh, shin, foot) {
    var px = BB.x + CRANK * Math.cos(pedalAngle);
    var py = BB.y + CRANK * Math.sin(pedalAngle);
    var ankle = { x: px - 4, y: py - FOOT_ABOVE_PEDAL };
    var ik = solveKnee(hip, ankle);
    thigh.setAttribute('d', 'M' + fmt(hip.x) + ' ' + fmt(hip.y) + ' L' + fmt(ik.knee.x) + ' ' + fmt(ik.knee.y));
    shin.setAttribute('d', 'M' + fmt(ik.knee.x) + ' ' + fmt(ik.knee.y) + ' L' + fmt(ik.ankle.x) + ' ' + fmt(ik.ankle.y));
    // 脚蹼随踏板略微俯仰，模拟踝关节摆动
    var tilt = Math.sin(pedalAngle) * 10;
    foot.setAttribute('transform', 'translate(' + fmt(ik.ankle.x) + ' ' + fmt(ik.ankle.y) + ') rotate(' + fmt(tilt) + ')');
  }

  var start = null;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame(now) {
    if (start === null) start = now;
    var t = (now - start) / 1000;
    if (reduce) t = 0.35; // 尊重减少动态偏好：仅渲染静止姿态

    var crankTurns = t * CADENCE;
    var crankDeg = (crankTurns * 360) % 360;   // 顺时针（SVG y 向下，正角度即顺时针）
    var wheelDeg = (crankTurns * GEAR_RATIO * 360) % 360;

    for (var i = 0; i < el.spins.length; i++) {
      el.spins[i].setAttribute('transform', 'rotate(' + fmt(wheelDeg) + ')');
    }

    var base = 'translate(' + BB.x + ' ' + BB.y + ') ';
    el.crankNear.setAttribute('transform', base + 'rotate(' + fmt(crankDeg) + ')');
    el.crankFar.setAttribute('transform', base + 'rotate(' + fmt(crankDeg + 180) + ')');
    // 脚踏反向旋转保持水平
    el.pedalNear.setAttribute('transform', 'translate(' + CRANK + ' 0) rotate(' + fmt(-crankDeg) + ')');
    el.pedalFar.setAttribute('transform', 'translate(' + CRANK + ' 0) rotate(' + fmt(-(crankDeg + 180)) + ')');

    var a = crankDeg * Math.PI / 180;
    placeLeg(HIP_NEAR, a, el.thighNear, el.shinNear, el.footNear);
    placeLeg(HIP_FAR, a + Math.PI, el.thighFar, el.shinFar, el.footFar);

    // 身体随蹬踏轻微起伏
    if (el.body) {
      var bob = Math.sin(a * 2) * 1.6;
      el.body.setAttribute('transform', 'translate(0 ' + fmt(bob) + ')');
    }

    if (!reduce) requestAnimationFrame(frame);
  }

  // 暴露给测试：读取当前相位
  window.__pelicanBike = { BB: BB, CRANK: CRANK, GEAR_RATIO: GEAR_RATIO, WHEEL_R: WHEEL_R, solveKnee: solveKnee };

  requestAnimationFrame(frame);
})();
