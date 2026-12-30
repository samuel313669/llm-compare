(function () {
  'use strict';

  var CX = 250;
  var CY = 355;
  var CAGE_PERIOD_SEC = 60;
  var BALANCE_HZ = 4;
  var BALANCE_SWING_DEG = 32;

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function svg(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    var k;
    for (k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k)) {
        el.setAttribute(k, attrs[k]);
      }
    }
    return el;
  }

  function cageFramePoints(n, rOuter, rInner) {
    var pts = [];
    var i;
    for (i = 0; i < n; i++) {
      var aOut = ((i * 360) / n - 90) * (Math.PI / 180);
      var aIn = (((i + 0.5) * 360) / n - 90) * (Math.PI / 180);
      pts.push(
        (rOuter * Math.cos(aOut)).toFixed(2) + ',' + (rOuter * Math.sin(aOut)).toFixed(2)
      );
      pts.push(
        (rInner * Math.cos(aIn)).toFixed(2) + ',' + (rInner * Math.sin(aIn)).toFixed(2)
      );
    }
    return pts.join(' ');
  }

  function mountTourbillon(svgGroup) {
    var root = svg('g', { id: 'tourbillon-assembly', transform: 'translate(' + CX + ',' + CY + ')' });

    var plate = svg('circle', {
      cx: '0',
      cy: '0',
      r: '38',
      fill: 'url(#tourbillon-plate-fill)',
      stroke: 'url(#tourbillon-gold-stroke)',
      'stroke-width': '1.2',
      opacity: '0.92',
    });
    root.appendChild(plate);

    var cage = svg('g', { id: 'tourbillon-cage' });

    var cageRing = svg('circle', {
      cx: '0',
      cy: '0',
      r: '28',
      fill: 'none',
      stroke: 'url(#tourbillon-gold-stroke)',
      'stroke-width': '2',
    });
    cage.appendChild(cageRing);

    var cagePoly = svg('polygon', {
      points: cageFramePoints(3, 26, 10),
      fill: 'rgba(12, 18, 32, 0.35)',
      stroke: 'url(#tourbillon-gold-stroke)',
      'stroke-width': '1.4',
      'stroke-linejoin': 'round',
    });
    cage.appendChild(cagePoly);

    var i;
    for (i = 0; i < 3; i++) {
      var spokeAng = i * 120;
      var spoke = svg('line', {
        x1: '0',
        y1: '0',
        x2: String(24 * Math.cos(((spokeAng - 90) * Math.PI) / 180)),
        y2: String(24 * Math.sin(((spokeAng - 90) * Math.PI) / 180)),
        stroke: 'url(#tourbillon-gold-stroke)',
        'stroke-width': '1.2',
        'stroke-linecap': 'round',
      });
      cage.appendChild(spoke);
    }

    var jewel = svg('circle', {
      cx: '0',
      cy: '0',
      r: '3.5',
      fill: '#5ec8ff',
      stroke: '#9ee4ff',
      'stroke-width': '0.6',
    });
    cage.appendChild(jewel);

    var balance = svg('g', { id: 'tourbillon-balance' });

    var hairspring = svg('circle', {
      cx: '0',
      cy: '0',
      r: '14',
      fill: 'none',
      stroke: '#c9a86a',
      'stroke-width': '0.9',
      'stroke-dasharray': '2.5 2.2',
      opacity: '0.85',
    });
    balance.appendChild(hairspring);

    var wheel = svg('circle', {
      cx: '0',
      cy: '0',
      r: '11',
      fill: 'url(#tourbillon-balance-fill)',
      stroke: 'url(#tourbillon-gold-stroke)',
      'stroke-width': '1.3',
    });
    balance.appendChild(wheel);

    for (i = 0; i < 8; i++) {
      var ba = (i * 45 * Math.PI) / 180;
      balance.appendChild(
        svg('line', {
          x1: '0',
          y1: '0',
          x2: String(10 * Math.cos(ba)),
          y2: String(10 * Math.sin(ba)),
          stroke: '#2a1a08',
          'stroke-width': '0.9',
          'stroke-linecap': 'round',
        })
      );
    }

    var timingWeight = svg('rect', {
      x: '-2.5',
      y: '-13',
      width: '5',
      height: '4',
      rx: '0.8',
      fill: 'url(#tourbillon-gold-stroke)',
    });
    balance.appendChild(timingWeight);

    var escapement = svg('g', { id: 'tourbillon-escapement' });
    var fork = svg('path', {
      d: 'M-6,-18 L0,-8 L6,-18 M0,-8 L0,2',
      fill: 'none',
      stroke: 'url(#tourbillon-gold-stroke)',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    escapement.appendChild(fork);

    var palletJewelL = svg('circle', { cx: '-6', cy: '-18', r: '1.8', fill: '#ff6b8a' });
    var palletJewelR = svg('circle', { cx: '6', cy: '-18', r: '1.8', fill: '#6bffcf' });
    escapement.appendChild(palletJewelL);
    escapement.appendChild(palletJewelR);

    var escapeWheel = svg('circle', {
      cx: '0',
      cy: '-24',
      r: '5',
      fill: 'none',
      stroke: '#8a9ab8',
      'stroke-width': '1',
    });
    escapement.appendChild(escapeWheel);

    cage.appendChild(balance);
    cage.appendChild(escapement);
    root.appendChild(cage);
    svgGroup.appendChild(root);

    return {
      tourbillonCageAngle: 0,
      balanceAngle: 0,
      _tourbillonCageEl: cage,
      _tourbillonBalanceEl: balance,
      _tourbillonEscapeEl: escapement,
    };
  }

  function updateTourbillon(state, elapsedSec) {
    if (!state) {
      state = { tourbillonCageAngle: 0, balanceAngle: 0 };
    }

    var t = typeof elapsedSec === 'number' ? elapsedSec : 0;
    var cageAngle = (t / CAGE_PERIOD_SEC) * 360;
    var balanceAngle = BALANCE_SWING_DEG * Math.sin(2 * Math.PI * BALANCE_HZ * t);

    state.tourbillonCageAngle = ((cageAngle % 360) + 360) % 360;
    state.balanceAngle = balanceAngle;

    if (state._tourbillonCageEl) {
      state._tourbillonCageEl.setAttribute('transform', 'rotate(' + cageAngle + ')');
    }
    if (state._tourbillonBalanceEl) {
      state._tourbillonBalanceEl.setAttribute(
        'transform',
        'rotate(' + balanceAngle + ')'
      );
    }
    if (state._tourbillonEscapeEl) {
      var forkNudge = balanceAngle * 0.35;
      state._tourbillonEscapeEl.setAttribute(
        'transform',
        'rotate(' + forkNudge + ')'
      );
    }

    return state;
  }

  window.Tourbillon = {
    mountTourbillon: mountTourbillon,
    updateTourbillon: updateTourbillon,
  };
})();