(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var TAU = Math.PI * 2;

  function fmt(n) {
    return (Math.round(n * 1000) / 1000).toString();
  }

  function polar(cx, cy, r, a) {
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }

  function createInvoluteGearPath(cx, cy, moduleRadius, teeth, toothDepth) {
    var n = Math.max(3, Math.floor(teeth) || 12);
    var outerR = Math.max(1, moduleRadius);
    var depth = toothDepth > 0 ? toothDepth : outerR * 0.18;
    var innerR = Math.max(outerR * 0.32, outerR - depth);
    var pitch = TAU / n;
    var topSpan = pitch * 0.34;
    var flankInset = pitch * 0.08;
    var d = [];
    var startAngle = -Math.PI / 2;

    for (var i = 0; i < n; i++) {
      var toothCenter = startAngle + i * pitch;
      var aTipL = toothCenter - topSpan * 0.5;
      var aTipR = toothCenter + topSpan * 0.5;
      var aRootL = toothCenter + pitch * 0.5 - flankInset;
      var aRootR = toothCenter - pitch * 0.5 + flankInset;
      if (aRootR < aTipR) aRootR = toothCenter + pitch * 0.5;

      var tipL = polar(cx, cy, outerR, aTipL);
      var tipR = polar(cx, cy, outerR, aTipR);
      var rootR = polar(cx, cy, innerR, aRootR);
      var rootL = polar(cx, cy, innerR, aRootL);

      if (i === 0) {
        d.push('M', fmt(tipL[0]), fmt(tipL[1]));
      } else {
        d.push('L', fmt(tipL[0]), fmt(tipL[1]));
      }

      d.push(
        'A', fmt(outerR), fmt(outerR), '0', '0', '1',
        fmt(tipR[0]), fmt(tipR[1])
      );
      d.push('L', fmt(rootR[0]), fmt(rootR[1]));
      d.push(
        'A', fmt(innerR), fmt(innerR), '0', '0', '0',
        fmt(rootL[0]), fmt(rootL[1])
      );
      d.push('L', fmt(tipL[0]), fmt(tipL[1]));
    }

    d.push('Z');
    return d.join(' ');
  }

  function resolveGears(config) {
    if (!config) return [];
    if (Array.isArray(config)) return config;
    if (Array.isArray(config.gears)) return config.gears;
    return [];
  }

  function mountGearTrain(svgGroup, config) {
    if (!svgGroup || typeof svgGroup.appendChild !== 'function') {
      return [];
    }

    var gears = resolveGears(config);
    var defaultDepth =
      config && typeof config.toothDepth === 'number' ? config.toothDepth : null;
    var groups = [];

    for (var i = 0; i < gears.length; i++) {
      var spec = gears[i] || {};
      var teeth = Math.floor(spec.teeth) || 12;
      var radius = spec.radius > 0 ? spec.radius : 20;
      var depth =
        typeof spec.toothDepth === 'number'
          ? spec.toothDepth
          : defaultDepth != null
            ? defaultDepth
            : Math.max(2, radius * 0.16);

      var group = document.createElementNS(SVG_NS, 'g');
      group.setAttribute('class', 'gear-train-gear');
      group.setAttribute('data-gear-index', String(i));
      group.setAttribute('data-teeth', String(teeth));
      group.setAttribute(
        'transform',
        'translate(' + fmt(spec.x || 0) + ',' + fmt(spec.y || 0) + ')'
      );

      var rot = document.createElementNS(SVG_NS, 'g');
      rot.setAttribute('id', 'gear-rot-' + i);

      var outline = document.createElementNS(SVG_NS, 'path');
      outline.setAttribute(
        'd',
        createInvoluteGearPath(0, 0, radius, teeth, depth)
      );
      outline.setAttribute('class', 'gear-outline');
      outline.setAttribute('fill', 'rgba(32, 42, 58, 0.92)');
      outline.setAttribute('stroke', '#c9a26a');
      outline.setAttribute('stroke-width', '0.65');
      outline.setAttribute('stroke-linejoin', 'round');

      var hub = document.createElementNS(SVG_NS, 'circle');
      hub.setAttribute('cx', '0');
      hub.setAttribute('cy', '0');
      hub.setAttribute('r', fmt(Math.max(2, radius * 0.14)));
      hub.setAttribute('class', 'gear-hub');
      hub.setAttribute('fill', '#121820');
      hub.setAttribute('stroke', 'rgba(201,162,106,0.45)');
      hub.setAttribute('stroke-width', '0.5');

      var bore = document.createElementNS(SVG_NS, 'circle');
      bore.setAttribute('cx', '0');
      bore.setAttribute('cy', '0');
      bore.setAttribute('r', fmt(Math.max(1, radius * 0.05)));
      bore.setAttribute('fill', '#0a0e14');

      rot.appendChild(outline);
      rot.appendChild(hub);
      rot.appendChild(bore);
      group.appendChild(rot);
      svgGroup.appendChild(group);
      groups.push(group);
    }

    return groups;
  }

  window.GearTrain = {
    createInvoluteGearPath: createInvoluteGearPath,
    mountGearTrain: mountGearTrain,
  };
})();