/* ===== Application state, interaction & UI ===== */
'use strict';

(function main() {
  buildCatalogModel();
  for (const c of A.constellations) CON_ZH_BY_ID[c.id] = c.zh;

  const $ = sel => document.querySelector(sel);
  const el = {
    sky: $('#sky'), epCanvas: $('#epCanvas'), ep: $('#eyepiece'),
    topSite: $('#topSite'), topClock: $('#topClock'), topTwilight: $('#topTwilight'),
    epToggleTop: $('#epToggleTop'), themeToggle: $('#themeToggle'), panelToggleTop: $('#panelToggleTop'),
    panel: $('#panel'), panelCollapse: $('#panelCollapse'), panelReopen: $('#panelReopen'),
    siteSelect: $('#siteSelect'), siteCoords: $('#siteCoords'), siteTz: $('#siteTz'),
    dateInput: $('#dateInput'), timeInput: $('#timeInput'), tzSeg: $('#tzSeg'), clockLabel: $('#clockLabel'),
    clockBig: $('#clockBig'), clockSub: $('#clockSub'), playBtn: $('#playBtn'), playIcon: $('#playIcon'),
    playLabel: $('#playLabel'), rateSelect: $('#rateSelect'), nowBtn: $('#nowBtn'), tonightBtn: $('#tonightBtn'),
    projSeg: $('#projSeg'), fovRange: $('#fovRange'), fovValue: $('#fovValue'),
    tgLines: $('#tgLines'), tgNames: $('#tgNames'), tgEqGrid: $('#tgEqGrid'), tgEcliptic: $('#tgEcliptic'),
    tgHorizGrid: $('#tgHorizGrid'), tgMilkyWay: $('#tgMilkyWay'), tgDSO: $('#tgDSO'), tgLabels: $('#tgLabels'),
    tgRefraction: $('#tgRefraction'),
    bortleRange: $('#bortleRange'), bortleName: $('#bortleName'), bortleNum: $('#bortleNum'),
    limitMag: $('#limitMag'), visibleCount: $('#visibleCount'), mwVis: $('#mwVis'),
    epToggle: $('#epToggle'), epMags: $('#epMags'), epMagBtns: $('#epMagBtns'),
    epFovReadout: $('#epFovReadout'), epFovBadge: $('#epFovBadge'), epTarget: $('#epTarget'),
    searchInput: $('#searchInput'), searchResults: $('#searchResults'),
    archive: $('#archive'), archiveClose: $('#archiveClose'), arEyebrow: $('#arEyebrow'), arSymbol: $('#arSymbol'),
    arTitle: $('#arTitle'), arSubtitle: $('#arSubtitle'), arTags: $('#arTags'), arGrid: $('#arGrid'),
    arNote: $('#arNote'), arEyepiece: $('#arEyepiece'), arCenter: $('#arCenter'),
    hudAltAz: $('#hudAltAz'), hudRaDec: $('#hudRaDec'), hudFov: $('#hudFov'), hudRate: $('#hudRate'),
    hudProjection: $('#hudProjection'), hudCompass: $('.hud-compass'), resetView: $('#resetView'),
    tooltip: $('#tooltip'), toast: $('#toast'),
  };

  /* ---------- default observing moment: tonight 21:30 at the site ---------- */
  function tonightAt(site, h = 21, mi = 30) {
    const p = zonedParts(Date.now(), site.tz);
    return wallTimeToUtc(p.y, p.mo, p.d, h, mi, site.tz);
  }
  const initSite = SITE_PRESETS.shanghai;
  const state = {
    siteId: 'shanghai', site: initSite,
    simTime: tonightAt(initSite), rate: 60, lastRate: 60,
    tzMode: 'local',
    cam: { alt: 36, az: 158 }, targetCam: { alt: 36, az: 160 }, fov: 72, targetFov: 72,
    projection: 'stereo',
    layers: { lines: true, names: true, eqGrid: false, ecliptic: true, horizGrid: false, milkyway: true, dso: true, labels: true },
    refraction: true, bortle: 3,
    selected: null, hovered: null,
    eyepiece: { open: false, mag: 30, x: window.innerWidth * 0.64, y: window.innerHeight * 0.55, locked: false, left: null, top: null },
    theme: 'blue', panelCollapsed: false,
  };
  // Point the opening camera toward Orion / winter sky rather than a fixed azimuth.
  // Orion is the winter showcase; refine using real alt/az at the default moment.
  {
    const jd = julianDate(state.simTime);
    const lst = lstDeg(jd, initSite.lon);
    const ori = raDecToHoriz(83.8, -3.5, initSite.lat, lst);
    // Keep Orion in the upper-middle sky while the dark mountain horizon stays visible at the bottom.
    state.cam.alt = clamp(ori.alt - 17.5, 24, 37);
    state.cam.az = norm360(ori.az + 6.0);
    state.targetCam.alt = state.cam.alt; state.targetCam.az = state.cam.az;
  }

  const engine = new SkyEngine(el.sky, el.epCanvas);
  engine.state = state;

  /* ---------- UI helpers ---------- */
  let toastTimer = 0;
  function toast(msg, ms = 2600) {
    el.toast.innerHTML = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
  }
  const RATE_LABEL = {
    '-86400': '−1 天/秒', '-3600': '−1 小时/秒', '-600': '−10 分钟/秒', '-60': '−1 分钟/秒',
    '0': '暂停', '1': '实时 ×1', '60': '+1 分钟/秒', '600': '+10 分钟/秒', '3600': '+1 小时/秒', '86400': '+1 天/秒',
  };
  function rateLabel(r) { return RATE_LABEL[String(r)] || `${r} 秒/秒`; }
  function tfovFor(mag) { return 68 / mag; }

  function syncSiteOptions() {
    el.siteSelect.innerHTML = SITE_ORDER.map(id => `<option value="${id}">${SITE_PRESETS[id].name}</option>`).join('');
    el.siteSelect.value = state.siteId;
  }
  function syncLabels() {
    const site = state.site;
    el.siteCoords.textContent = fmtLatLon(site.lat, site.lon);
    el.siteTz.textContent = `${zoneOffsetLabel(state.simTime, site.tz)} · ${site.tz.split('/').pop().replace('_', ' ')}`;
    el.topSite.innerHTML = `<b>${site.short}</b>`;
    el.fovValue.textContent = `${Math.round(state.targetFov)}°`;
    el.hudFov.textContent = `${Math.round(state.targetFov)}°`;
    el.hudProjection.textContent = state.projection === 'stereo' ? '立体投影' : '等距方位';
    el.hudRate.textContent = state.rate === 0 ? '❚❚ 暂停' : `${state.rate < 0 ? '◀' : '▶'} ${rateLabel(state.rate)}`;
    const b = BORTLE[state.bortle];
    el.bortleName.textContent = `${b.level} 级 · ${b.name}`;
    el.bortleNum.textContent = String(b.level);
    el.limitMag.innerHTML = `${b.limit.toFixed(1)}<sup>m</sup>`;
    el.mwVis.textContent = b.mw <= 0.005 ? '不可见' : b.mw >= 0.9 ? '极佳' : b.mw >= 0.6 ? '清晰' : b.mw >= 0.3 ? '微弱' : '近乎隐没';
    el.bortleRange.title = b.desc;
  }
  function updateInputsFromState() {
    const st = state, utc = st.tzMode === 'utc';
    if (document.activeElement !== el.dateInput) el.dateInput.value = dateInputValue(st.simTime, st.site.tz, utc);
    if (document.activeElement !== el.timeInput) el.timeInput.value = timeInputValue(st.simTime, st.site.tz, utc);
    el.clockLabel.textContent = utc ? `UTC · ${zoneOffsetLabel(st.simTime, 'UTC')}` : `${zoneOffsetLabel(st.simTime, st.site.tz)} · ${st.site.tz.split('/').pop().replace('_', ' ')}`;
  }
  function syncPlayUI() {
    if (state.rate === 0) {
      el.playIcon.innerHTML = '<path d="M8 5l11 7-11 7z"/>';
      el.playLabel.textContent = '继续';
    } else {
      el.playIcon.innerHTML = '<rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/>';
      el.playLabel.textContent = '暂停';
    }
    el.rateSelect.value = String(state.rate);
    syncLabels();
  }
  function syncEyepieceUI() {
    const open = state.eyepiece.open, mag = state.eyepiece.mag;
    el.ep.classList.toggle('hidden', !open);
    el.ep.classList.toggle('free', open && !state.eyepiece.locked);
    document.body.classList.toggle('ep-open', open);
    el.epToggleTop.classList.toggle('active', open);
    el.epToggle.textContent = open ? '关闭目镜' : '开启目镜';
    el.epToggle.classList.toggle('active', open);
    document.querySelectorAll('#epMags button, #epMagBtns button').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.mag) === mag);
    });
    const tf = tfovFor(mag);
    el.epFovReadout.textContent = `${tf.toFixed(2)}°`;
    el.epFovBadge.textContent = `TFOV ${tf.toFixed(2)}°`;
    if (open) positionEyepiece();
  }
  function positionEyepiece() {
    const ep = state.eyepiece;
    if (!ep.open) return;
    const w = el.ep.offsetWidth || 322, h = el.ep.offsetHeight || 380;
    let left, top;
    if (ep.locked) {
      if (ep.left === null) {
        if (window.innerWidth <= 860) {
          left = (window.innerWidth - w) / 2;
          top = window.innerHeight - h - 46;
        } else {
          const rightSafe = 372;
          left = window.innerWidth - rightSafe - w;
          top = 104;
        }
      } else { left = ep.left; top = ep.top; }
    } else {
      // Free patrol: keep the loupe offset beside the pointer so the cursor stays on open sky
      // (every move keeps driving the glass), while entering the loupe stops it so its
      // magnification buttons can be clicked normally.
      const offX = 36, offY = 34;
      let lx = ep.x + offX;
      if (lx + w > window.innerWidth - 8) lx = ep.x - offX - w;
      let ty = ep.y - Math.max(96, h * 0.58);
      if (ty < 72) ty = ep.y + offY;
      if (ty + h > window.innerHeight - 44) ty = ep.y - h - offY;
      left = lx; top = ty;
    }
    left = clamp(left, 8, Math.max(8, window.innerWidth - w - 8));
    top = clamp(top, 72, Math.max(72, window.innerHeight - h - 44));
    ep.left = left; ep.top = top;
    el.ep.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }
  function openEyepiece(lockTarget = false) {
    state.eyepiece.open = true;
    state.eyepiece.locked = !!(lockTarget && state.selected) || !!state.selected;
    if (!state.eyepiece.locked) state.eyepiece.left = null;
    else state.eyepiece.left = null;
    syncEyepieceUI();
    positionEyepiece();
    if (state.selected && state.eyepiece.locked) {
      toast(`目镜已锁定 · <b>${engine.infoFor(state.selected)?.title || ''}</b> · ${state.eyepiece.mag}× · TFOV ${tfovFor(state.eyepiece.mag).toFixed(2)}°`);
    } else {
      toast(`高倍目镜已开启 · ${state.eyepiece.mag}× · 移动鼠标巡天，点击天体可锁定`);
    }
  }
  function closeEyepiece() {
    state.eyepiece.open = false;
    state.eyepiece.locked = false;
    syncEyepieceUI();
  }
  function setMag(mag) {
    if (!tfovFor(mag)) return;
    state.eyepiece.mag = mag;
    syncEyepieceUI();
  }

  /* ---------- archive card ---------- */
  let archiveInfo = null, archiveBelowShown = false;
  function renderArchive(info) {
    if (!info) return;
    archiveInfo = info;
    archiveBelowShown = info.below;
    el.arEyebrow.textContent = info.eyebrow;
    el.arSymbol.textContent = info.symbol;
    el.arTitle.textContent = info.title;
    el.arSubtitle.textContent = info.subtitle;
    el.arTags.innerHTML = info.tags.map(t => `<span class="tag${/型 ·/.test(t) ? ' accent' : ''}">${t}</span>`).join('') +
      `<span class="tag warn" id="arBelowTag" style="${info.below ? '' : 'display:none'}">地平线以下</span>`;
    el.arGrid.innerHTML = info.fields.map(f => `<div class="ar-cell"><small>${f[0]}</small><b>${f[1]}</b></div>`).join('');
    el.arNote.textContent = info.note;
    el.archive.classList.remove('hidden');
  }
  function updateArchiveLive() {
    if (!state.selected || !archiveInfo) return;
    const info = engine.infoFor(state.selected);
    if (!info) return;
    archiveInfo = info;
    const cells = el.arGrid.querySelectorAll('.ar-cell b');
    for (let i = 0; i < cells.length && i < info.fields.length; i++) {
      if (cells[i].textContent !== info.fields[i][1]) cells[i].textContent = info.fields[i][1];
    }
    const belowTag = document.getElementById('arBelowTag');
    if (belowTag) {
      if (info.below && archiveBelowShown) { /* already shown */ }
      if (info.below !== archiveBelowShown) {
        belowTag.style.display = info.below ? '' : 'none';
        archiveBelowShown = info.below;
      }
    }
  }
  function selectRef(ref, fly = true) {
    if (!ref) return;
    state.selected = ref;
    if (state.eyepiece.open) state.eyepiece.locked = true;
    let info = engine.infoFor(ref);
    if (fly) {
      info = engine.flyToRef(ref) || info;
      setFov(state.targetFov);
    }
    if (!info) return;
    renderArchive(info);
    if (fly && info.below) {
      toast(`<b>${info.title}</b> 目前位于地平线以下（高度 ${fmtDeg(info.alt)}），已转向其方位`);
    } else if (fly) {
      toast(`已锁定 <b>${info.title}</b> · 滚轮缩放可继续靠近`);
    }
    if (state.eyepiece.open) positionEyepiece();
    closeSearchList();
  }
  function clearSelection() {
    state.selected = null; archiveInfo = null;
    el.archive.classList.add('hidden');
    if (state.eyepiece.locked) { state.eyepiece.locked = false; state.eyepiece.left = null; positionEyepiece(); }
  }

  /* ---------- search ---------- */
  let searchIndex = [], searchActive = -1, searchItems = [];
  function buildSearchIndex() {
    const idx = [];
    const bodyDefs = [
      { id: 'sun', zh: '太阳', en: 'Sun', sym: '☉', extra: 'sun 太阳 恒星' },
      { id: 'moon', zh: '月球', en: 'Moon', sym: '☾', extra: 'moon 月亮 月相 月球' },
      { id: 'mercury', zh: '水星', en: 'Mercury', sym: '☿', extra: 'mercury 水星 行星' },
      { id: 'venus', zh: '金星', en: 'Venus', sym: '♀', extra: 'venus 金星 启明星 长庚星 行星' },
      { id: 'mars', zh: '火星', en: 'Mars', sym: '♂', extra: 'mars 火星 荧惑 行星' },
      { id: 'jupiter', zh: '木星', en: 'Jupiter', sym: '♃', extra: 'jupiter 木星 岁星 行星' },
      { id: 'saturn', zh: '土星', en: 'Saturn', sym: '♄', extra: 'saturn 土星 镇星 行星' },
    ];
    for (const b of bodyDefs) idx.push({ ref: { type: 'planet', id: b.id }, icon: b.sym, group: '太阳系', title: b.zh, sub: b.en, hay: `${b.zh} ${b.extra}`.toLowerCase(), base: b });
    for (const c of A.constellations) {
      const extras = c.id === 'UMa' ? '北斗 北斗七星 big dipper' : c.id === 'Cru' ? '南十字 southern cross' : c.id === 'Ori' ? '猎户 orion' : '';
      idx.push({ ref: { type: 'constellation', idx: c.idx }, icon: '✧', group: '星座', title: c.zh, sub: `${c.en} · ${c.id}`, hay: `${c.searchText} ${extras}`.toLowerCase(), base: c });
    }
    for (const d of A.dso) {
      let aliases = '';
      if (d.id === 'M31') aliases = '仙女座大星系 仙女星系 andromeda galaxy';
      if (d.id === 'M42') aliases = '猎户大星云 猎户座星云 orion nebula';
      if (d.id === 'M45') aliases = '七姐妹 昴宿 蓝星团 pleiades seven sisters';
      if (d.id === 'M13') aliases = '武仙座大星团 hercules cluster';
      if (d.id === 'M57') aliases = '天琴座环状星云 ring nebula';
      idx.push({ ref: { type: 'dso', idx: d.idx }, icon: d.id.replace('M', 'M'), group: '梅西耶天体', title: `${d.id} · ${d.zh}`, sub: `${d.typeZh} · ${d.en}`, hay: `${d.searchText} ${aliases}`.toLowerCase(), base: d });
    }
    const bestByProper = new Map();
    for (const s of A.stars) {
      if (!s.proper) continue;
      const k = s.proper.toLowerCase();
      const prev = bestByProper.get(k);
      if (!prev || s.mag < prev.mag) bestByProper.set(k, s);
    }
    for (const s of A.stars) {
      if (!(s.proper || s.zh || s.bayer)) continue;
      if (s.proper && bestByProper.get(s.proper.toLowerCase()) !== s) continue;
      idx.push({ ref: { type: 'star', idx: s.idx }, icon: s.letter, group: '恒星', title: s.display, sub: `${s.proper || s.bayerFmt || s.label} · ${s.con} · ${fmtMag(s.mag)} 等`, hay: s.searchText, base: s });
    }
    searchIndex = idx;
  }
  function searchQuery(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const terms = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const it of searchIndex) {
      if (!terms.every(t => it.hay.includes(t))) continue;
      let score = 0;
      const base = it.base || {};
      const names = [it.title, base.zh, base.proper, base.id].filter(Boolean).map(x => String(x).toLowerCase());
      if (names.some(n => n === q)) score += 100;
      else if (names.some(n => n.startsWith(q))) score += 62;
      else if (names.some(n => n.includes(q))) score += 34;
      const hay = it.hay;
      const p = hay.indexOf(q);
      if (p >= 0) score += Math.max(0, 20 - Math.floor(p / 6));
      if (it.ref.type === 'dso' || it.ref.type === 'planet') score += 4;
      if (it.base && it.base.mag !== undefined) score += clamp(4 - it.base.mag, 0, 4);
      scored.push({ it, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 10).map(x => x.it);
  }
  function renderSearchResults(items) {
    searchItems = items; searchActive = items.length ? 0 : -1;
    if (!items.length) {
      el.searchResults.innerHTML = `<div class="search-empty">未找到匹配天体 · 试试「M42」「猎户」「火星」</div>`;
      el.searchResults.classList.remove('hidden');
      return;
    }
    let html = '', lastGroup = '';
    items.forEach((it, i) => {
      if (it.group !== lastGroup) { html += `<div class="sr-group-label">${it.group}</div>`; lastGroup = it.group; }
      html += `<button type="button" class="sr-item${i === searchActive ? ' active' : ''}" data-i="${i}" role="option">
        <span class="sr-icon">${it.icon}</span>
        <span class="sr-main"><b>${it.title}</b><small>${it.sub}</small></span>
        <span class="sr-meta">${it.group === '恒星' ? fmtMag(it.base.mag) + ' 等' : it.group === '星座' ? it.base.id : ''}</span>
      </button>`;
    });
    el.searchResults.innerHTML = html;
    el.searchResults.classList.remove('hidden');
  }
  function closeSearchList() { el.searchResults.classList.add('hidden'); searchActive = -1; }
  function runSearch() {
    const q = el.searchInput.value;
    if (!q.trim()) { closeSearchList(); return; }
    renderSearchResults(searchQuery(q));
  }
  function moveSearchActive(d) {
    if (!searchItems.length) return;
    searchActive = (searchActive + d + searchItems.length) % searchItems.length;
    el.searchResults.querySelectorAll('.sr-item').forEach((b, i) => b.classList.toggle('active', i === searchActive));
    const active = el.searchResults.querySelector('.sr-item.active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }
  function chooseSearchIndex(i) {
    const it = searchItems[i];
    if (!it) return;
    el.searchInput.value = it.title;
    closeSearchList();
    selectRef(it.ref, true);
  }

  /* ---------- time controls ---------- */
  function setRate(r) {
    state.rate = r;
    if (r !== 0) state.lastRate = r;
    syncPlayUI();
  }
  function togglePlay() {
    if (state.rate === 0) setRate(state.lastRate || 60);
    else { state.lastRate = state.rate; setRate(0); }
  }
  function applyDateTimeInputs(source) {
    const d = el.dateInput.value, t = el.timeInput.value;
    if (!d || !t) return;
    const utc = state.tzMode === 'utc';
    const ms = inputToUtc(d, t, state.site.tz, utc);
    if (ms === null || !Number.isFinite(ms)) return;
    state.simTime = ms;
    syncLabels(); updateInputsFromState();
    if (archiveInfo) updateArchiveLive();
  }
  function setSite(id) {
    const s = SITE_PRESETS[id];
    if (!s) return;
    state.siteId = id; state.site = s;
    el.siteSelect.value = id;
    syncLabels(); updateInputsFromState();
    if (state.selected) { engine.flyToRef(state.selected, state.targetFov); updateArchiveLive(); }
    toast(`观测站已切换至 <b>${s.name}</b> · ${s.desc}`);
  }
  el.siteSelect.addEventListener('change', () => setSite(el.siteSelect.value));
  el.dateInput.addEventListener('change', () => applyDateTimeInputs('date'));
  el.timeInput.addEventListener('change', () => applyDateTimeInputs('time'));
  el.tzSeg.addEventListener('click', e => {
    const b = e.target.closest('button[data-tz]'); if (!b) return;
    state.tzMode = b.dataset.tz;
    el.tzSeg.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
    updateInputsFromState();
    updateLiveUI(true);
    toast(state.tzMode === 'utc' ? '时间制式：UTC 协调世界时' : '时间制式：观测站本地时间');
  });
  el.playBtn.addEventListener('click', togglePlay);
  el.rateSelect.addEventListener('change', () => setRate(Number(el.rateSelect.value)));
  el.nowBtn.addEventListener('click', () => {
    state.simTime = Date.now();
    state.rate = 1; state.lastRate = 1;
    syncPlayUI(); updateInputsFromState(); updateLiveUI(true);
    toast('已回到真实此刻 · 时间流速切换为实时 ×1');
  });
  el.tonightBtn.addEventListener('click', () => {
    state.simTime = tonightAt(state.site);
    state.rate = 60; state.lastRate = 60;
    syncPlayUI(); updateInputsFromState(); updateLiveUI(true);
    toast(`已定格至今晚 21:30 · ${state.site.short} · +1 分钟/秒`);
  });

  /* ---------- layer / projection / bortle controls ---------- */
  const toggleMap = [
    ['tgLines', 'lines'], ['tgNames', 'names'], ['tgEqGrid', 'eqGrid'], ['tgEcliptic', 'ecliptic'],
    ['tgHorizGrid', 'horizGrid'], ['tgMilkyWay', 'milkyway'], ['tgDSO', 'dso'], ['tgLabels', 'labels'],
  ];
  for (const [id, key] of toggleMap) {
    el[id].addEventListener('change', () => { state.layers[key] = el[id].checked; syncLabels(); });
  }
  el.tgRefraction.addEventListener('change', () => {
    state.refraction = el.tgRefraction.checked;
    toast(state.refraction ? '低仰角大气折射修正：开启' : '低仰角大气折射修正：关闭');
    if (archiveInfo) updateArchiveLive();
  });
  el.projSeg.addEventListener('click', e => {
    const b = e.target.closest('button[data-proj]'); if (!b) return;
    state.projection = b.dataset.proj;
    el.projSeg.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
    syncLabels();
    toast(state.projection === 'stereo' ? '天球投影：立体投影（保持角度与圆）' : '天球投影：等距方位投影（保持原点距离）');
  });
  function setFov(target, fromSlider = false) {
    state.targetFov = clamp(target, 5, 180);
    if (!fromSlider && document.activeElement !== el.fovRange) el.fovRange.value = String(Math.round(state.targetFov));
    else if (fromSlider) el.fovRange.value = String(Math.round(state.targetFov));
    el.fovValue.textContent = `${Math.round(state.targetFov)}°`;
    el.hudFov.textContent = `${Math.round(state.targetFov)}°`;
  }
  el.fovRange.addEventListener('input', () => setFov(Number(el.fovRange.value), true));
  el.bortleRange.addEventListener('input', () => {
    state.bortle = clamp(Number(el.bortleRange.value), 1, 9);
    syncLabels();
  });
  el.bortleRange.addEventListener('change', () => {
    const b = BORTLE[state.bortle];
    toast(`Bortle ${b.level} 级 · ${b.name} · 极限星等 ${b.limit.toFixed(1)} 等 · ${b.desc}`);
  });

  /* ---------- panel / theme ---------- */
  function togglePanel(force) {
    state.panelCollapsed = typeof force === 'boolean' ? force : !state.panelCollapsed;
    document.body.classList.toggle('panel-collapsed', state.panelCollapsed);
    el.panelToggleTop.setAttribute('aria-expanded', String(!state.panelCollapsed));
  }
  el.panelCollapse.addEventListener('click', () => togglePanel(true));
  el.panelReopen.addEventListener('click', () => togglePanel(false));
  el.panelToggleTop.addEventListener('click', () => togglePanel());
  el.themeToggle.addEventListener('click', () => {
    state.theme = state.theme === 'blue' ? 'red' : 'blue';
    document.body.dataset.theme = state.theme;
    toast(state.theme === 'blue' ? '护眼配色：深蓝观测模式' : '护眼配色：暗红夜视模式');
  });

  /* ---------- eyepiece controls ---------- */
  el.epToggleTop.addEventListener('click', () => { state.eyepiece.open ? closeEyepiece() : openEyepiece(true); });
  el.epToggle.addEventListener('click', () => { state.eyepiece.open ? closeEyepiece() : openEyepiece(true); });
  document.querySelectorAll('#epMags button, #epMagBtns button').forEach(b => {
    b.addEventListener('click', e => { e.stopPropagation(); setMag(Number(b.dataset.mag)); });
  });
  el.ep.addEventListener('pointerdown', e => e.stopPropagation());
  el.ep.addEventListener('mousedown', e => e.stopPropagation());
  el.ep.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  el.ep.addEventListener('dblclick', e => e.stopPropagation());

  /* ---------- archive actions ---------- */
  el.archiveClose.addEventListener('click', clearSelection);
  el.arCenter.addEventListener('click', () => {
    if (!state.selected) return;
    const info = engine.flyToRef(state.selected);
    if (info) {
      updateArchiveLive();
      toast(info.below ? `<b>${info.title}</b> 仍在地平线以下（${fmtDeg(info.alt)}）` : `已转向 <b>${info.title}</b>`);
    }
  });
  el.arEyepiece.addEventListener('click', () => {
    if (!state.selected) return;
    state.eyepiece.open = true; state.eyepiece.locked = true; state.eyepiece.left = null;
    syncEyepieceUI(); positionEyepiece();
    const info = engine.infoFor(state.selected);
    toast(`目镜已锁定 <b>${info?.title || ''}</b> · ${state.eyepiece.mag}× · TFOV ${tfovFor(state.eyepiece.mag).toFixed(2)}°`);
  });

  /* ---------- search events ---------- */
  el.searchInput.addEventListener('input', runSearch);
  el.searchInput.addEventListener('focus', () => { if (el.searchInput.value.trim()) runSearch(); });
  el.searchInput.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveSearchActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSearchActive(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (searchActive >= 0) chooseSearchIndex(searchActive); else { const q = searchQuery(el.searchInput.value); if (q.length) chooseSearchIndex(0); } }
    else if (e.key === 'Escape') { closeSearchList(); el.searchInput.blur(); }
  });
  el.searchResults.addEventListener('mousedown', e => e.preventDefault());
  el.searchResults.addEventListener('click', e => {
    const b = e.target.closest('.sr-item'); if (!b) return;
    chooseSearchIndex(Number(b.dataset.i));
  });
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.search-wrap')) closeSearchList();
  });

  /* ---------- view controls ---------- */
  el.hudCompass.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'resetView') {
      const ori = (() => {
        const lst = lstDeg(julianDate(state.simTime), state.site.lon);
        return raDecToHoriz(83.8, -3.5, state.site.lat, lst);
      })();
      let fov = 72;
      if (state.site.lat > 75) {
        // North Pole: every direction is south; look up into the circumpolar dome
        state.targetCam.alt = 64; state.targetCam.az = 180; fov = 108;
      } else if (state.site.lat < -10) {
        // southern hemisphere opening view: Crux / Carina region
        const lst = lstDeg(julianDate(state.simTime), state.site.lon);
        const c = raDecToHoriz(187.5, -58, state.site.lat, lst);
        state.targetCam.alt = clamp(c.alt - 12, 6, 60); state.targetCam.az = c.az;
      } else {
        state.targetCam.alt = clamp(ori.alt - 17.5, 20, 46); state.targetCam.az = norm360(ori.az + 6);
      }
      state.targetFov = fov; setFov(fov);
      toast(`视角已复位 · FOV ${fov}°`);
      return;
    }
    const look = b.dataset.look;
    if (!look) return;
    if (look === 'Z') { state.targetCam.alt = 86; setFov(132); toast('转向天顶 · FOV 132°'); }
    else {
      const az = { N: 0, E: 90, S: 180, W: 270 }[look];
      state.targetCam.alt = 34; state.targetCam.az = az;
      if (state.targetFov < 55) setFov(72);
    }
  });

  /* ---------- canvas drag / hover / click ---------- */
  let drag = null;
  let lastHoverT = 0;
  function updateLoupePointer(x, y) {
    const ep = state.eyepiece;
    ep.x = x; ep.y = y;
  }
  function tooltipFor(ref) {
    if (!ref) return '';
    if (ref.type === 'star') {
      const s = A.stars[ref.idx];
      return `<b>${s.zh || s.proper || s.bayerFmt || s.label}</b><small>${fmtMag(s.mag)} 等 · ${s.letter} 型</small>`;
    }
    if (ref.type === 'dso') {
      const d = A.dso[ref.idx];
      return `<b>${d.id} · ${d.zh}</b><small>${d.typeZh} · ${fmtMag(d.mag)} 等</small>`;
    }
    if (ref.type === 'constellation') {
      const c = A.constellations[ref.idx];
      return `<b>${c.zh}</b><small>${c.en} · ${c.id}</small>`;
    }
    if (ref.type === 'planet') {
      const b = engine._lastEphem?.bodies.find(x => x.id === ref.id);
      return b ? `<b>${b.zh} ${b.sym}</b><small>${b.en} · ${fmtMag(b.mag)} 等</small>` : '';
    }
    return '';
  }
  function setHover(ref, x, y) {
    const same = JSON.stringify(ref) === JSON.stringify(state.hovered);
    if (!same) state.hovered = ref;
    el.sky.classList.toggle('pointing', !!ref);
    if (ref) {
      el.tooltip.innerHTML = tooltipFor(ref);
      el.tooltip.classList.remove('hidden');
      const tw = el.tooltip.offsetWidth || 160, th = 30;
      el.tooltip.style.left = clamp(x + 16, 8, window.innerWidth - tw - 8) + 'px';
      el.tooltip.style.top = clamp(y + 18, 66, window.innerHeight - th - 12) + 'px';
    } else {
      el.tooltip.classList.add('hidden');
    }
  }
  function handleHover(x, y) {
    const ref = engine.pick(x, y);
    setHover(ref, x, y);
  }
  el.sky.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, downX: e.clientX, downY: e.clientY, moved: false, t: performance.now() };
    try { el.sky.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
    el.sky.classList.add('dragging');
    setHover(null, e.clientX, e.clientY);
  });
  el.sky.addEventListener('pointermove', e => {
    const x = e.clientX, y = e.clientY;
    updateLoupePointer(x, y);
    if (drag && drag.id === e.pointerId) {
      const dx = x - drag.x, dy = y - drag.y;
      if (Math.abs(x - drag.downX) + Math.abs(y - drag.downY) > 4) drag.moved = true;
      if (drag.moved) {
        const degPerPx = state.targetFov / Math.min(window.innerWidth, window.innerHeight) * 1.08;
        state.targetCam.az = norm360(state.targetCam.az - dx * degPerPx);
        state.targetCam.alt = clamp(state.targetCam.alt + dy * degPerPx, -12, 88);
        // keep actual camera responsive during drag
        state.cam.az = norm360(state.cam.az - dx * degPerPx * 0.72);
        state.cam.alt = clamp(state.cam.alt + dy * degPerPx * 0.72, -12, 88);
        drag.x = x; drag.y = y;
      }
      return;
    }
    if (state.eyepiece.open && !state.eyepiece.locked) positionEyepiece();
    const now = performance.now();
    if (now - lastHoverT > 28) { lastHoverT = now; handleHover(x, y); }
  });
  function endDrag(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const wasMoved = drag.moved, t = drag.t;
    drag = null;
    el.sky.classList.remove('dragging');
    try { el.sky.releasePointerCapture(e.pointerId); } catch (_) { /* noop */ }
    if (!wasMoved && performance.now() - t < 650) {
      const ref = engine.pick(e.clientX, e.clientY);
      if (ref) selectRef(ref, true);
      else setHover(null, e.clientX, e.clientY);
    }
  }
  el.sky.addEventListener('pointerup', endDrag);
  el.sky.addEventListener('pointercancel', e => { if (drag && drag.id === e.pointerId) { drag = null; el.sky.classList.remove('dragging'); } });
  el.sky.addEventListener('pointerleave', () => { if (!drag) { setHover(null, 0, 0); } });
  el.sky.addEventListener('wheel', e => {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    setFov(state.targetFov * Math.exp(clamp(delta, -240, 240) * 0.00115));
  }, { passive: false });
  el.sky.addEventListener('dblclick', e => {
    const hv = engine._unproject(e.clientX, e.clientY);
    const aa = vecToAltAz(hv);
    state.targetCam.alt = clamp(aa.alt, -10, 88);
    state.targetCam.az = aa.az;
    toast(`已转向方位 ${aa.az.toFixed(0)}° · 高度 ${fmtDeg(aa.alt)}`);
  });

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'select' || tag === 'textarea';
    if (e.key === 'Escape') {
      if (!el.searchResults.classList.contains('hidden')) { closeSearchList(); el.searchInput.blur(); return; }
      if (!el.archive.classList.contains('hidden')) { clearSelection(); return; }
      if (state.eyepiece.open) { closeEyepiece(); return; }
    }
    if (typing) return;
    if (e.key === '/' ) { e.preventDefault(); el.searchInput.focus(); el.searchInput.select(); return; }
    if (e.key === ' ') { e.preventDefault(); togglePlay(); return; }
    if (e.key === 'e' || e.key === 'E') { e.preventDefault(); state.eyepiece.open ? closeEyepiece() : openEyepiece(true); return; }
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePanel(); return; }
    const pan = state.targetFov * 0.085;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft': case 'a': case 'A': state.targetCam.az = norm360(state.targetCam.az - pan); break;
      case 'ArrowRight': case 'd': case 'D': state.targetCam.az = norm360(state.targetCam.az + pan); break;
      case 'ArrowUp': case 'w': case 'W': state.targetCam.alt = clamp(state.targetCam.alt + pan, -12, 88); break;
      case 'ArrowDown': case 's': case 'S': state.targetCam.alt = clamp(state.targetCam.alt - pan, -12, 88); break;
      case '+': case '=': setFov(state.targetFov * 0.86); break;
      case '-': case '_': setFov(state.targetFov / 0.86); break;
      case '[': setMag([10, 30, 60, 120][Math.max(0, [10, 30, 60, 120].indexOf(state.eyepiece.mag) - 1)]); break;
      case ']': setMag([10, 30, 60, 120][Math.min(3, [10, 30, 60, 120].indexOf(state.eyepiece.mag) + 1)]); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  });

  /* ---------- live UI ---------- */
  let lastLiveUi = 0;
  function updateLiveUI(force = false) {
    const now = performance.now();
    if (!force && now - lastLiveUi < 110) return;
    lastLiveUi = now;
    const st = state, site = st.site, utc = st.tzMode === 'utc';
    const scene = engine.scene;
    const timeStr = hmFromMs(st.simTime, site.tz, utc);
    el.topClock.textContent = `${timeStr} · ${utc ? 'UTC' : '本地'}`;
    el.clockBig.textContent = timeStr;
    const p = utc ? timeParts(st.simTime, true) : zonedParts(st.simTime, site.tz);
    const hh = p.h;
    const dayWord = hh >= 18 || hh < 5 ? '今晚' : hh >= 5 && hh < 8 ? '清晨' : hh >= 8 && hh < 12 ? '上午' : hh >= 12 && hh < 18 ? '午后' : '夜晚';
    el.clockSub.textContent = `${dayWord} · ${scene ? scene.twilight.label : '—'}`;
    if (scene) {
      const nightF = scene.nightVis;
      el.topTwilight.textContent = `${scene.twilight.short} · 太阳 ${fmtDeg(scene.sunAlt)}`;
      el.visibleCount.textContent = nightF < 0.04 ? '白昼 · 0 颗' : `约 ${fmtNumber(Math.round(scene.visibleStars * (nightF < 0.98 ? nightF : 1)))} 颗`;
      const b = BORTLE[state.bortle];
      if (nightF < 0.04) el.mwVis.textContent = '白昼隐没';
      else el.mwVis.textContent = b.mw <= 0.005 ? '不可见' : b.mw >= 0.9 ? '极佳' : b.mw >= 0.6 ? '清晰' : b.mw >= 0.3 ? '微弱' : '近乎隐没';
      el.hudAltAz.textContent = `ALT ${fmtDeg(st.cam.alt)} · AZ ${fmtAz(st.cam.az)}`;
      const jd = scene.jd, lstR = scene.lst * DEG;
      const hv = altAzToVec(st.cam.alt, st.cam.az);
      const eq = horizVecToEq(hv, site.lat * DEG, lstR);
      const rd = vecEqToRaDec(eq);
      el.hudRaDec.textContent = `RA ${fmtRA(rd.ra, true)} · DEC ${fmtDec(rd.dec, true)}`;
    }
    updateInputsFromState();
    if (state.selected) updateArchiveLive();
    // eyepiece free-target label updates in renderEyepiece; target pos
    if (state.eyepiece.open && !state.eyepiece.locked) positionEyepiece();
  }

  /* ---------- boot ---------- */
  syncSiteOptions();
  el.siteSelect.value = state.siteId;
  el.tgLines.checked = state.layers.lines; el.tgNames.checked = state.layers.names;
  el.tgEqGrid.checked = state.layers.eqGrid; el.tgEcliptic.checked = state.layers.ecliptic;
  el.tgHorizGrid.checked = state.layers.horizGrid; el.tgMilkyWay.checked = state.layers.milkyway;
  el.tgDSO.checked = state.layers.dso; el.tgLabels.checked = state.layers.labels;
  el.tgRefraction.checked = state.refraction;
  el.fovRange.value = String(Math.round(state.targetFov));
  el.bortleRange.value = String(state.bortle);
  syncLabels(); syncPlayUI(); updateInputsFromState();
  buildSearchIndex();
  syncEyepieceUI();
  if (window.innerWidth <= 760) togglePanel(true);

  let lastT = performance.now();
  function loop(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.1);
    lastT = now;
    if (state.rate !== 0) state.simTime += dt * 1000 * state.rate;
    engine.state = state;
    engine.render(now, dt);
    updateLiveUI();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.addEventListener('resize', () => {
    engine.resize();
    if (state.eyepiece.open) positionEyepiece();
  });
  document.addEventListener('visibilitychange', () => { lastT = performance.now(); });

  // public test / debug hook (no UI impact)
  window.__planetarium = {
    state, engine, A, selectRef, clearSelection, openEyepiece, closeEyepiece, setMag, setRate, togglePlay,
    setFov, setSite, updateLiveUI, flyToRef: ref => engine.flyToRef(ref), infoFor: ref => engine.infoFor(ref),
    now: () => Date.now(),
  };
  window.__planetariumReady = true;

  if (window.innerWidth > 760) {
    setTimeout(() => {
      toast('拖拽环视 · 滚轮缩放 · 点击恒星 / 星座 / M42 打开档案 · 按 <b>E</b> 开启高倍目镜', 5200);
    }, 700);
  }
})();
