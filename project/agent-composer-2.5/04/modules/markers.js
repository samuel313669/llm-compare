(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var CX = 250;
  var CY = 250;
  var R_TICK_OUT = 208;
  var R_TICK_IN_MIN = 200;
  var R_TICK_IN_MAJ = 192;
  var R_HOUR = 178;

  function polarDeg(deg, r) {
    var rad = ((deg - 90) * Math.PI) / 180;
    return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
  }

  function lineFromAngles(deg, r1, r2) {
    var a = polarDeg(deg, r1);
    var b = polarDeg(deg, r2);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }

  function mountDialMarkers(svgGroup) {
    var i;
    for (i = 0; i < 60; i++) {
      var deg = i * 6;
      var isHour = i % 5 === 0;
      var inner = isHour ? R_TICK_IN_MAJ : R_TICK_IN_MIN;
      var coords = lineFromAngles(deg, inner, R_TICK_OUT);
      var tick = document.createElementNS(SVG_NS, 'line');
      tick.setAttribute('class', 'minute-tick' + (isHour ? ' minute-tick-major' : ''));
      tick.setAttribute('data-angle-deg', String(deg));
      tick.setAttribute('x1', String(coords.x1));
      tick.setAttribute('y1', String(coords.y1));
      tick.setAttribute('x2', String(coords.x2));
      tick.setAttribute('y2', String(coords.y2));
      tick.setAttribute('stroke', isHour ? 'url(#hand-grad)' : 'rgba(201,162,106,0.55)');
      tick.setAttribute('stroke-width', isHour ? '2.2' : '1');
      tick.setAttribute('stroke-linecap', 'round');
      svgGroup.appendChild(tick);
    }

    for (i = 0; i < 12; i++) {
      var hDeg = i * 30;
      var pos = polarDeg(hDeg, R_HOUR);
      var marker = document.createElementNS(SVG_NS, 'rect');
      marker.setAttribute('class', 'hour-marker');
      marker.setAttribute('data-angle-deg', String(hDeg));
      marker.setAttribute('x', String(pos.x - 4));
      marker.setAttribute('y', String(pos.y - 7));
      marker.setAttribute('width', '8');
      marker.setAttribute('height', '14');
      marker.setAttribute('rx', '2');
      marker.setAttribute('fill', 'url(#hour-marker-fill)');
      marker.setAttribute('stroke', 'rgba(201,162,106,0.5)');
      marker.setAttribute('stroke-width', '0.5');
      marker.setAttribute(
        'transform',
        'rotate(' + hDeg + ' ' + pos.x + ' ' + pos.y + ')'
      );
      svgGroup.appendChild(marker);
    }
  }

  window.DialMarkers = { mountDialMarkers: mountDialMarkers };
})();