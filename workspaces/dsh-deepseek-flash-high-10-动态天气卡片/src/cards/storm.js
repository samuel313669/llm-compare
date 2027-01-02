/* Storm: batch-generates the slanted rain streak layer into .storm-rain.
   Lightning timing, flashes and cloud churn are pure CSS keyframes (no JS timing here).
   Deterministic via a seeded mulberry32 PRNG, guarded and idempotent. */
(function () {
  'use strict';

  var card = document.getElementById('card-storm');
  if (!card) return;

  var rain = card.querySelector('.storm-rain');
  if (!rain) return;

  // Idempotent: drop any previously generated drops before rebuilding.
  while (rain.firstChild) rain.removeChild(rain.firstChild);

  // mulberry32: small fast PRNG with a fixed local seed so every load looks identical.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var random = mulberry32(0x571c0de);
  var DROP_COUNT = 70;
  var fragment = document.createDocumentFragment();

  for (var i = 0; i < DROP_COUNT; i += 1) {
    // depth: 0 = far (thin, dim, slower), 1 = near (thick, bright, faster)
    var depth = random();
    var width = 0.28 + 0.52 * Math.pow(depth, 1.7); // 0.28 .. 0.80 cqw
    var height = 6 + 9 * depth; // 6 .. 15 cqw
    var opacity = 0.26 + 0.7 * Math.pow(depth, 1.3); // 0.26 .. 0.96
    var duration = 0.7 - 0.29 * depth + (random() - 0.5) * 0.06; // 0.38 .. 0.73 s
    // Start x is a flow-line coordinate: drops drift left as they fall, so the range
    // reaches past 100cqw to keep the lower-right of the card as dense as the rest.
    var startX = 1 + random() * 166; // cqw
    var delay = -(0.03 + 0.97 * random()) * duration; // negative, phase-shifted

    var drop = document.createElement('i');
    drop.className = 'storm-drop';
    drop.style.setProperty('--x', startX.toFixed(2) + 'cqw');
    drop.style.setProperty('--w', width.toFixed(2) + 'cqw');
    drop.style.setProperty('--h', height.toFixed(2) + 'cqw');
    drop.style.setProperty('--o', opacity.toFixed(2));
    drop.style.setProperty('--d', duration.toFixed(2) + 's');
    drop.style.setProperty('--delay', delay.toFixed(2) + 's');
    fragment.appendChild(drop);
  }

  rain.appendChild(fragment);
})();
