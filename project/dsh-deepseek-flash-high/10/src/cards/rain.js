/* Rain module runtime: deterministic, DOM-only particle generation.
   Builds the rain curtain (.raindrop), water rings (.ripple) and tiny
   impact flecks (.spray) from fixed-seed PRNGs. No timers, no external deps.
   Safe to run more than once: every container is cleared before it is filled. */
(function () {
  'use strict';

  var card = document.getElementById('card-rain');
  if (!card) return;

  var dropHost = card.querySelector('.rain-drops');
  var rippleHost = card.querySelector('.rain-ripples');
  var splashHost = card.querySelector('.rain-splashes');

  /* Seeded PRNG (mulberry32): identical layout on every load. */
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

  function between(rnd, min, max) {
    return min + (max - min) * rnd();
  }

  function cqw(value, digits) {
    return value.toFixed(digits) + 'cqw';
  }

  /* ---------------------------------------------------------------------
     1. Rain curtain - 53 streaks in three depth layers.
        far : thin, dim, slow, short        (19)
        mid : balanced                      (21)
        near: long, bright, fast, thicker   (13)
     Vertical travel is always -36cqw -> 168cqw (204cqw span) so every streak
     sits fully outside the 133.33cqw-tall card at both loop boundaries.
     Horizontal drift follows each layer's lean so streaks fall along their
     own slant; start X spans [0, 100 + drift] so the card stays covered.
     --------------------------------------------------------------------- */
  if (dropHost) {
    var dropRnd = mulberry32(0x51a7c0de);
    var fallSpan = 204;
    var layers = [
      { depth: 'far', count: 19, dur: [1.3, 1.68], len: [6.5, 9.5], w: [0.3, 0.4], o: [0.2, 0.32], lean: 11 },
      { depth: 'mid', count: 21, dur: [0.94, 1.22], len: [11, 15.5], w: [0.46, 0.6], o: [0.36, 0.5], lean: 13.5 },
      { depth: 'near', count: 13, dur: [0.62, 0.86], len: [17, 23], w: [0.64, 0.84], o: [0.54, 0.74], lean: 16 }
    ];

    dropHost.textContent = '';

    for (var li = 0; li < layers.length; li += 1) {
      var layer = layers[li];
      var drift = fallSpan * Math.tan((layer.lean * Math.PI) / 180);
      for (var di = 0; di < layer.count; di += 1) {
        var dur = between(dropRnd, layer.dur[0], layer.dur[1]);
        var phase = dropRnd();
        var x = dropRnd() * (100 + drift) - 1;
        var len = between(dropRnd, layer.len[0], layer.len[1]);
        var wid = between(dropRnd, layer.w[0], layer.w[1]);
        var op = between(dropRnd, layer.o[0], layer.o[1]);

        var drop = document.createElement('i');
        drop.classList.add('raindrop');
        drop.setAttribute('data-depth', layer.depth);
        drop.style.setProperty('--x', cqw(x, 2));
        drop.style.setProperty('--len', cqw(len, 2));
        drop.style.setProperty('--w', cqw(wid, 2));
        drop.style.setProperty('--o', op.toFixed(2));
        drop.style.setProperty('--lean', layer.lean + 'deg');
        drop.style.setProperty('--dur', dur.toFixed(3) + 's');
        drop.style.setProperty('--delay', (-dur * phase).toFixed(3) + 's');
        dropHost.appendChild(drop);
      }
    }
  }

  /* ---------------------------------------------------------------------
     2. Ripples (9 rings in three perspective rows) + splash flecks.
        back : near the horizon (y ~100-102cqw), small and dim
        mid  : y ~107-110cqw
        near : y ~114-118cqw, large and bright
        Every ripple shares its negative delay (cycle offset) with its flecks
        so the spray pops exactly when a ring is born.
     --------------------------------------------------------------------- */
  if (rippleHost) {
    var rippleRnd = mulberry32(0x2b1a9f3c);
    var rows = [
      {
        row: 'back', k: 0.24, dur: [4.9, 5.7], flecks: 1, fleckSize: 0.5, fleckSpread: 2.4, fleckY: 1.0,
        slots: [
          { x: 16, y: 100.4, size: 11.5, phase: 0.08 },
          { x: 49, y: 102.1, size: 13.5, phase: 0.42 },
          { x: 81, y: 101.1, size: 10.5, phase: 0.74 }
        ]
      },
      {
        row: 'mid', k: 0.3, dur: [4.0, 4.7], flecks: 2, fleckSize: 0.72, fleckSpread: 5.5, fleckY: 1.4,
        slots: [
          { x: 27, y: 107, size: 20, phase: 0.22 },
          { x: 61, y: 110.2, size: 23, phase: 0.55 },
          { x: 86, y: 108.4, size: 18, phase: 0.88 }
        ]
      },
      {
        row: 'near', k: 0.34, dur: [3.3, 4.0], flecks: 2, fleckSize: 0.9, fleckSpread: 9.0, fleckY: 2.0,
        slots: [
          { x: 21, y: 114, size: 33, phase: 0.04 },
          { x: 50, y: 118.4, size: 36, phase: 0.36 },
          { x: 79, y: 115.6, size: 29, phase: 0.68 }
        ]
      }
    ];

    rippleHost.textContent = '';
    if (splashHost) splashHost.textContent = '';

    for (var ri = 0; ri < rows.length; ri += 1) {
      var row = rows[ri];
      for (var rj = 0; rj < row.slots.length; rj += 1) {
        var slot = row.slots[rj];
        var rDur = between(rippleRnd, row.dur[0], row.dur[1]);
        var rDelay = -rDur * slot.phase;
        var rx = slot.x + (rippleRnd() - 0.5) * 5;
        var ry = slot.y + (rippleRnd() - 0.5) * 1.2;
        var rSize = slot.size + (rippleRnd() - 0.5) * 2.4;
        var rK = row.k + (rippleRnd() - 0.5) * 0.03;

        var ring = document.createElement('i');
        ring.classList.add('ripple');
        ring.setAttribute('data-row', row.row);
        ring.style.setProperty('--x', cqw(rx, 2));
        ring.style.setProperty('--y', cqw(ry, 2));
        ring.style.setProperty('--size', cqw(rSize, 2));
        ring.style.setProperty('--k', rK.toFixed(3));
        ring.style.setProperty('--dur', rDur.toFixed(3) + 's');
        ring.style.setProperty('--delay', rDelay.toFixed(3) + 's');
        rippleHost.appendChild(ring);

        if (splashHost) {
          for (var fi = 0; fi < row.flecks; fi += 1) {
            var fw = row.fleckSize * between(rippleRnd, 0.8, 1.25);
            var fx = rx + (rippleRnd() - 0.5) * row.fleckSpread;
            var fy = ry + (rippleRnd() - 0.5) * row.fleckY - 0.3;

            var fleck = document.createElement('i');
            fleck.classList.add('spray');
            fleck.setAttribute('data-row', row.row);
            fleck.style.setProperty('--x', cqw(fx, 2));
            fleck.style.setProperty('--y', cqw(fy, 2));
            fleck.style.setProperty('--w', cqw(fw, 2));
            fleck.style.setProperty('--h', cqw(fw * 1.4, 2));
            fleck.style.setProperty('--dur', rDur.toFixed(3) + 's');
            fleck.style.setProperty('--delay', rDelay.toFixed(3) + 's');
            splashHost.appendChild(fleck);
          }
        }
      }
    }
  }
})();
