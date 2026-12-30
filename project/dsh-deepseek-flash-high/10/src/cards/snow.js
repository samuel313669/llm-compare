/* Snow module runtime: deterministically generates snowflakes into .snow-field.
   No timers, no dependencies; all motion is driven by CSS keyframes. */
(function () {
  'use strict';

  var card = document.getElementById('card-snow');
  if (!card) return;

  var field = card.querySelector('.snow-field');
  if (!field) return;

  /* Seeded PRNG (mulberry32) so the flake layout is identical on every load. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var rng = mulberry32(0x5a0f1e7);

  function between(min, max) {
    return min + (max - min) * rng();
  }

  function pick(list) {
    return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  }

  function round(value, digits) {
    var p = Math.pow(10, digits);
    return Math.round(value * p) / p;
  }

  /* Idempotent: clear any flakes left by a previous run. */
  while (field.firstChild) field.removeChild(field.firstChild);

  /* Depth profiles:
     far  = tiny, soft-blurred, dim, slowest;
     mid  = medium size, light blur, moderate speed;
     near = larger, crisp, bright, a little quicker. */
  var DEPTHS = [
    {
      name: 'far',
      count: 16,
      size: [3.0, 4.5],
      opacity: [0.36, 0.5],
      blur: [1.05, 1.25, 1.45],
      fall: [13.6, 17.0],
      sway: [1.2, 2.4],
      swayDur: [4.6, 6.0],
      z: 1
    },
    {
      name: 'mid',
      count: 14,
      size: [5.2, 7.0],
      opacity: [0.56, 0.72],
      blur: [0.45, 0.6, 0.75],
      fall: [10.4, 13.0],
      sway: [2.0, 3.2],
      swayDur: [3.4, 4.8],
      z: 2
    },
    {
      name: 'near',
      count: 8,
      size: [8.2, 10.8],
      opacity: [0.84, 0.98],
      blur: [0],
      fall: [7.8, 9.9],
      sway: [2.6, 3.8],
      swayDur: [2.6, 3.8],
      z: 3
    }
  ];

  /* Build a shuffled depth order so near/mid/far flakes are mixed throughout. */
  var order = [];
  var d;
  var c;
  for (d = 0; d < DEPTHS.length; d += 1) {
    for (c = 0; c < DEPTHS[d].count; c += 1) order.push(d);
  }
  for (var i = order.length - 1; i > 0; i -= 1) {
    var j = Math.floor(rng() * (i + 1));
    var swap = order[i];
    order[i] = order[j];
    order[j] = swap;
  }

  var total = order.length;
  var frag = document.createDocumentFragment();

  for (var k = 0; k < total; k += 1) {
    var depth = DEPTHS[order[k]];

    var size = round(between(depth.size[0], depth.size[1]), 1);
    var opacity = round(between(depth.opacity[0], depth.opacity[1]), 2);
    var blur = pick(depth.blur);
    var fallDur = round(between(depth.fall[0], depth.fall[1]), 2);
    /* Negative delays place every flake mid-fall at load, spread across the card. */
    var fallDelay = round(between(0.8, fallDur - 0.6), 2);
    var sway = round(between(depth.sway[0], depth.sway[1]), 1);
    var swayDur = round(between(depth.swayDur[0], depth.swayDur[1]), 2);
    var swayDelay = round(between(0.2, swayDur - 0.2), 2);
    /* Stratified horizontal placement with jitter: even coverage, no grid feel. */
    var left = ((k + between(0.15, 0.85)) / total) * 94 + 2;
    /* Slight highlight offset per flake so dots are not perfectly identical. */
    var gx = Math.round(between(28, 46));
    var gy = Math.round(between(24, 42));

    var flake = document.createElement('div');
    flake.className = 'snowflake snowflake--' + depth.name;
    flake.style.left = round(left, 2) + '%';
    flake.style.zIndex = String(depth.z);
    flake.style.setProperty('--size', size.toFixed(1) + 'px');
    flake.style.setProperty('--fall-dur', fallDur.toFixed(2) + 's');
    flake.style.setProperty('--fall-delay', (-fallDelay).toFixed(2) + 's');
    flake.style.setProperty('--sway-a', (-sway).toFixed(1) + 'cqw');
    flake.style.setProperty('--sway-b', sway.toFixed(1) + 'cqw');
    flake.style.setProperty('--sway-dur', swayDur.toFixed(2) + 's');
    flake.style.setProperty('--sway-delay', (-swayDelay).toFixed(2) + 's');
    flake.style.setProperty('--gx', gx + '%');
    flake.style.setProperty('--gy', gy + '%');

    var dot = document.createElement('span');
    dot.className = 'snowflake-dot';
    dot.style.opacity = opacity.toFixed(2);
    dot.style.filter = blur > 0 ? 'blur(' + blur.toFixed(2) + 'px)' : 'blur(0px)';

    flake.appendChild(dot);
    frag.appendChild(flake);
  }

  field.appendChild(frag);
})();
