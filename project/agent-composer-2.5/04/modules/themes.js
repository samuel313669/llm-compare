(function () {
  'use strict';

  var THEMES = {
    'blue-gold': {
      label: '经典蓝金',
      bodyBg: '#0a0e1a',
      dial: ['#1a2848', '#0c1018'],
      accent: '#c9a26a',
      handMid: '#f0ddb0',
      second: '#d45a4a',
    },
    'night-steel': {
      label: '暗夜黑钢',
      bodyBg: '#050608',
      dial: ['#1a1c22', '#08090c'],
      accent: '#9aa8bc',
      handMid: '#d8e2ec',
      second: '#7eb8ff',
    },
    ivory: {
      label: '复古象牙白',
      bodyBg: '#e8e0d2',
      dial: ['#f4ede3', '#d9cfc0'],
      accent: '#6b5340',
      handMid: '#4a3828',
      second: '#9c4a3a',
    },
  };

  function setDialGradient(svg, stops) {
    var grad = svg.querySelector('#dial-bg');
    if (!grad) return;
    var s = grad.querySelectorAll('stop');
    if (s[0]) s[0].setAttribute('stop-color', stops[0]);
    if (s[1]) s[1].setAttribute('stop-color', stops[1]);
  }

  function setHandGradient(svg, accent, mid) {
    var grad = svg.querySelector('#hand-grad');
    if (!grad) return;
    var s = grad.querySelectorAll('stop');
    if (s[0]) s[0].setAttribute('stop-color', accent);
    if (s[1]) s[1].setAttribute('stop-color', mid);
    if (s[2]) s[2].setAttribute('stop-color', accent);
  }

  function applyTheme(themeId, svgRoot) {
    var t = THEMES[themeId] || THEMES['blue-gold'];
    document.body.style.background = t.bodyBg;
    document.body.style.color = themeId === 'ivory' ? '#2a2218' : '#e8e4dc';
    document.body.setAttribute('data-theme', themeId);
    var svg = svgRoot || document.getElementById('watch-face');
    if (svg) {
      setDialGradient(svg, t.dial);
      setHandGradient(svg, t.accent, t.handMid);
      var bezel = svg.querySelector('#bezel-ring');
      if (bezel) bezel.setAttribute('stroke', t.accent);
      var sec = svg.querySelector('#hand-second');
      if (sec) sec.setAttribute('stroke', t.second);
    }
    return t;
  }

  function populateThemeSelect(selectEl) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    Object.keys(THEMES).forEach(function (id) {
      var opt = document.createElement('option');
      opt.value = id;
      opt.textContent = THEMES[id].label;
      selectEl.appendChild(opt);
    });
  }

  window.WatchThemes = {
    THEMES: THEMES,
    applyTheme: applyTheme,
    populateThemeSelect: populateThemeSelect,
  };
})();