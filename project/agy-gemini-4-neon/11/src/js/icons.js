(function () {
  window.Win95 = window.Win95 || {};

  function svgWrap(viewBox, content, size) {
    const s = size || 32;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${s}" height="${s}" shape-rendering="crispEdges" aria-hidden="true">${content}</svg>`;
  }

  const ICONS = {
    'win95-flag': (s) => svgWrap('0 0 16 16', `
      <rect x="1" y="4" width="2" height="2" fill="#000"/>
      <rect x="2" y="7" width="1" height="2" fill="#ff0000"/>
      <rect x="1" y="10" width="2" height="2" fill="#0000ff"/>
      <rect x="4" y="3" width="5" height="5" fill="#ff0000"/>
      <rect x="10" y="2" width="5" height="5" fill="#00a800"/>
      <rect x="4" y="9" width="5" height="5" fill="#0000ff"/>
      <rect x="10" y="8" width="5" height="5" fill="#ffff00"/>
      <rect x="4" y="3" width="5" height="1" fill="#ff8080"/>
      <rect x="10" y="2" width="5" height="1" fill="#80ff80"/>
      <rect x="9" y="2" width="1" height="11" fill="#000"/>
      <rect x="4" y="8" width="11" height="1" fill="#000"/>
    `, s),

    'computer': (s) => svgWrap('0 0 32 32', `
      <rect x="4" y="3" width="24" height="17" fill="#000"/>
      <rect x="5" y="4" width="22" height="15" fill="#dfdfdf"/>
      <rect x="6" y="5" width="20" height="13" fill="#808080"/>
      <rect x="7" y="6" width="18" height="11" fill="#008080"/>
      <rect x="8" y="7" width="5" height="1" fill="#80ffff"/>
      <rect x="8" y="9" width="8" height="1" fill="#00ffff"/>
      <rect x="11" y="20" width="10" height="2" fill="#808080"/>
      <rect x="2" y="22" width="28" height="7" fill="#000"/>
      <rect x="3" y="23" width="26" height="5" fill="#c0c0c0"/>
      <rect x="3" y="23" width="26" height="1" fill="#ffffff"/>
      <rect x="17" y="25" width="8" height="2" fill="#808080"/>
      <rect x="18" y="25" width="6" height="1" fill="#000"/>
      <rect x="6" y="25" width="3" height="2" fill="#00a800"/>
    `, s),

    'recycle-empty': (s) => svgWrap('0 0 32 32', `
      <rect x="7" y="5" width="18" height="3" fill="#000"/>
      <rect x="8" y="6" width="16" height="2" fill="#ffffff"/>
      <rect x="12" y="3" width="8" height="2" fill="#808080"/>
      <rect x="6" y="8" width="20" height="20" fill="#000"/>
      <rect x="7" y="9" width="18" height="18" fill="#c0c0c0"/>
      <rect x="8" y="9" width="16" height="18" fill="#dfdfdf"/>
      <rect x="10" y="11" width="2" height="14" fill="#808080"/>
      <rect x="15" y="11" width="2" height="14" fill="#808080"/>
      <rect x="20" y="11" width="2" height="14" fill="#808080"/>
      <rect x="13" y="15" width="6" height="6" fill="#008080"/>
      <rect x="14" y="16" width="4" height="4" fill="#dfdfdf"/>
      <rect x="15" y="14" width="2" height="2" fill="#00a800"/>
      <rect x="12" y="19" width="2" height="2" fill="#00a800"/>
      <rect x="18" y="19" width="2" height="2" fill="#00a800"/>
    `, s),

    'recycle-full': (s) => svgWrap('0 0 32 32', `
      <rect x="8" y="3" width="6" height="5" fill="#ffffff"/>
      <rect x="9" y="4" width="4" height="3" fill="#ffff80"/>
      <rect x="15" y="2" width="7" height="6" fill="#ffffff"/>
      <rect x="16" y="3" width="5" height="4" fill="#c0e0ff"/>
      <rect x="6" y="8" width="20" height="20" fill="#000"/>
      <rect x="7" y="9" width="18" height="18" fill="#c0c0c0"/>
      <rect x="8" y="9" width="16" height="18" fill="#dfdfdf"/>
      <rect x="10" y="11" width="2" height="14" fill="#808080"/>
      <rect x="15" y="11" width="2" height="14" fill="#808080"/>
      <rect x="20" y="11" width="2" height="14" fill="#808080"/>
      <rect x="13" y="15" width="6" height="6" fill="#008000"/>
      <rect x="14" y="16" width="4" height="4" fill="#dfdfdf"/>
    `, s),

    'notepad': (s) => svgWrap('0 0 32 32', `
      <rect x="6" y="4" width="18" height="24" fill="#000"/>
      <rect x="7" y="5" width="16" height="22" fill="#008080"/>
      <rect x="9" y="3" width="2" height="4" fill="#808080"/>
      <rect x="13" y="3" width="2" height="4" fill="#808080"/>
      <rect x="17" y="3" width="2" height="4" fill="#808080"/>
      <rect x="21" y="3" width="2" height="4" fill="#808080"/>
      <rect x="9" y="8" width="16" height="20" fill="#000"/>
      <rect x="10" y="9" width="14" height="18" fill="#ffffff"/>
      <rect x="12" y="12" width="10" height="1" fill="#000080"/>
      <rect x="12" y="15" width="10" height="1" fill="#000080"/>
      <rect x="12" y="18" width="8" height="1" fill="#000080"/>
      <rect x="12" y="21" width="10" height="1" fill="#808080"/>
      <rect x="21" y="13" width="6" height="3" fill="#ffff00" transform="rotate(-35 24 15)"/>
    `, s),

    'textfile': (s) => svgWrap('0 0 32 32', `
      <rect x="6" y="3" width="15" height="26" fill="#000"/>
      <rect x="21" y="8" width="5" height="21" fill="#000"/>
      <rect x="7" y="4" width="13" height="24" fill="#ffffff"/>
      <rect x="20" y="9" width="5" height="19" fill="#ffffff"/>
      <rect x="20" y="4" width="5" height="5" fill="#c0c0c0"/>
      <rect x="20" y="3" width="1" height="6" fill="#000"/>
      <rect x="20" y="8" width="6" height="1" fill="#000"/>
      <rect x="10" y="11" width="12" height="1" fill="#808080"/>
      <rect x="10" y="14" width="12" height="1" fill="#808080"/>
      <rect x="10" y="17" width="10" height="1" fill="#808080"/>
      <rect x="10" y="20" width="12" height="1" fill="#808080"/>
      <rect x="10" y="23" width="8" height="1" fill="#808080"/>
    `, s),

    'imagefile': (s) => svgWrap('0 0 32 32', `
      <rect x="6" y="3" width="20" height="26" fill="#000"/>
      <rect x="7" y="4" width="18" height="24" fill="#ffffff"/>
      <rect x="9" y="7" width="14" height="12" fill="#008080"/>
      <rect x="11" y="9" width="4" height="4" fill="#ffff00"/>
      <rect x="15" y="12" width="6" height="5" fill="#ff0000"/>
      <rect x="10" y="14" width="6" height="4" fill="#00ff00"/>
      <rect x="9" y="22" width="14" height="2" fill="#000080"/>
    `, s),

    'calculator': (s) => svgWrap('0 0 32 32', `
      <rect x="6" y="3" width="20" height="26" fill="#000"/>
      <rect x="7" y="4" width="18" height="24" fill="#c0c0c0"/>
      <rect x="7" y="4" width="18" height="1" fill="#ffffff"/>
      <rect x="9" y="6" width="14" height="5" fill="#000"/>
      <rect x="10" y="7" width="12" height="3" fill="#008080"/>
      <rect x="17" y="8" width="4" height="1" fill="#ffffff"/>
      <rect x="9" y="13" width="3" height="3" fill="#0000ff"/>
      <rect x="13" y="13" width="3" height="3" fill="#0000ff"/>
      <rect x="17" y="13" width="3" height="3" fill="#0000ff"/>
      <rect x="21" y="13" width="2" height="3" fill="#ff0000"/>
      <rect x="9" y="17" width="3" height="3" fill="#0000ff"/>
      <rect x="13" y="17" width="3" height="3" fill="#0000ff"/>
      <rect x="17" y="17" width="3" height="3" fill="#0000ff"/>
      <rect x="21" y="17" width="2" height="3" fill="#ff0000"/>
      <rect x="9" y="21" width="3" height="3" fill="#0000ff"/>
      <rect x="13" y="21" width="3" height="3" fill="#0000ff"/>
      <rect x="17" y="21" width="3" height="3" fill="#0000ff"/>
      <rect x="21" y="21" width="2" height="5" fill="#800000"/>
      <rect x="9" y="25" width="7" height="2" fill="#0000ff"/>
      <rect x="17" y="25" width="3" height="2" fill="#808080"/>
    `, s),

    'paint': (s) => svgWrap('0 0 32 32', `
      <rect x="8" y="14" width="15" height="13" fill="#000"/>
      <rect x="9" y="15" width="13" height="11" fill="#ffffff"/>
      <rect x="9" y="15" width="13" height="3" fill="#c0c0c0"/>
      <rect x="11" y="6" width="2" height="9" fill="#804000"/>
      <rect x="10" y="3" width="4" height="3" fill="#ff0000"/>
      <rect x="15" y="5" width="2" height="10" fill="#808000"/>
      <rect x="14" y="2" width="4" height="3" fill="#0000ff"/>
      <rect x="19" y="7" width="2" height="8" fill="#804000"/>
      <rect x="18" y="4" width="4" height="3" fill="#00a800"/>
      <rect x="4" y="20" width="14" height="8" fill="#000"/>
      <rect x="5" y="21" width="12" height="6" fill="#ffff80"/>
      <rect x="6" y="22" width="2" height="2" fill="#ff0000"/>
      <rect x="9" y="22" width="2" height="2" fill="#0000ff"/>
      <rect x="12" y="22" width="2" height="2" fill="#00a800"/>
      <rect x="7" y="25" width="2" height="2" fill="#ff00ff"/>
      <rect x="11" y="25" width="2" height="2" fill="#00ffff"/>
    `, s),

    'minesweeper': (s) => svgWrap('0 0 32 32', `
      <rect x="4" y="4" width="24" height="24" fill="#c0c0c0"/>
      <rect x="4" y="4" width="24" height="2" fill="#ffffff"/>
      <rect x="4" y="4" width="2" height="24" fill="#ffffff"/>
      <rect x="4" y="26" width="24" height="2" fill="#808080"/>
      <rect x="26" y="4" width="2" height="24" fill="#808080"/>
      <rect x="15" y="7" width="2" height="18" fill="#000"/>
      <rect x="7" y="15" width="18" height="2" fill="#000"/>
      <rect x="9" y="9" width="2" height="2" fill="#000"/>
      <rect x="21" y="9" width="2" height="2" fill="#000"/>
      <rect x="9" y="21" width="2" height="2" fill="#000"/>
      <rect x="21" y="21" width="2" height="2" fill="#000"/>
      <rect x="11" y="10" width="10" height="12" fill="#000"/>
      <rect x="10" y="11" width="12" height="10" fill="#000"/>
      <rect x="12" y="12" width="3" height="3" fill="#ffffff"/>
      <rect x="20" y="7" width="1" height="7" fill="#000"/>
      <rect x="21" y="7" width="4" height="3" fill="#ff0000"/>
    `, s),

    'dos': (s) => svgWrap('0 0 32 32', `
      <rect x="3" y="4" width="26" height="24" fill="#000"/>
      <rect x="4" y="5" width="24" height="22" fill="#c0c0c0"/>
      <rect x="5" y="6" width="22" height="3" fill="#000080"/>
      <rect x="5" y="10" width="22" height="16" fill="#000"/>
      <rect x="7" y="13" width="3" height="1" fill="#ffffff"/>
      <rect x="7" y="14" width="1" height="4" fill="#ffffff"/>
      <rect x="7" y="18" width="3" height="1" fill="#ffffff"/>
      <rect x="11" y="15" width="1" height="1" fill="#ffffff"/>
      <rect x="11" y="17" width="1" height="1" fill="#ffffff"/>
      <rect x="13" y="13" width="1" height="2" fill="#ffffff"/>
      <rect x="14" y="15" width="1" height="2" fill="#ffffff"/>
      <rect x="15" y="17" width="1" height="2" fill="#ffffff"/>
      <rect x="18" y="18" width="5" height="2" fill="#c0c0c0"/>
    `, s),

    'folder': (s) => svgWrap('0 0 32 32', `
      <rect x="3" y="7" width="10" height="4" fill="#000"/>
      <rect x="4" y="8" width="8" height="3" fill="#ffff80"/>
      <rect x="3" y="10" width="26" height="17" fill="#000"/>
      <rect x="4" y="11" width="24" height="15" fill="#e6c84f"/>
      <rect x="4" y="11" width="24" height="2" fill="#ffff80"/>
      <rect x="4" y="24" width="24" height="2" fill="#a08020"/>
    `, s),

    'folder-open': (s) => svgWrap('0 0 32 32', `
      <rect x="3" y="7" width="10" height="4" fill="#000"/>
      <rect x="4" y="8" width="8" height="3" fill="#ffff80"/>
      <rect x="3" y="10" width="23" height="16" fill="#000"/>
      <rect x="4" y="11" width="21" height="14" fill="#c8a830"/>
      <rect x="6" y="14" width="23" height="12" fill="#000"/>
      <rect x="7" y="15" width="21" height="10" fill="#ffff80"/>
      <rect x="7" y="17" width="21" height="8" fill="#e6c84f"/>
    `, s),

    'drive-c': (s) => svgWrap('0 0 32 32', `
      <rect x="3" y="11" width="26" height="11" fill="#000"/>
      <rect x="4" y="12" width="24" height="9" fill="#c0c0c0"/>
      <rect x="4" y="12" width="24" height="2" fill="#ffffff"/>
      <rect x="4" y="19" width="24" height="2" fill="#808080"/>
      <rect x="6" y="15" width="14" height="2" fill="#808080"/>
      <rect x="23" y="15" width="3" height="2" fill="#00a800"/>
    `, s),

    'control-panel': (s) => svgWrap('0 0 32 32', `
      <rect x="3" y="7" width="10" height="4" fill="#000"/>
      <rect x="4" y="8" width="8" height="3" fill="#ffff80"/>
      <rect x="3" y="10" width="26" height="17" fill="#000"/>
      <rect x="4" y="11" width="24" height="15" fill="#e6c84f"/>
      <rect x="8" y="13" width="16" height="11" fill="#000"/>
      <rect x="9" y="14" width="14" height="9" fill="#c0c0c0"/>
      <rect x="11" y="16" width="4" height="5" fill="#000080"/>
      <rect x="17" y="16" width="4" height="2" fill="#ff0000"/>
      <rect x="17" y="19" width="4" height="2" fill="#008080"/>
    `, s),

    'programs': (s) => svgWrap('0 0 32 32', `
      <rect x="3" y="6" width="18" height="14" fill="#000"/>
      <rect x="4" y="7" width="16" height="12" fill="#ffffff"/>
      <rect x="4" y="7" width="16" height="3" fill="#000080"/>
      <rect x="11" y="12" width="18" height="14" fill="#000"/>
      <rect x="12" y="13" width="16" height="12" fill="#dfdfdf"/>
      <rect x="12" y="13" width="16" height="3" fill="#008080"/>
      <rect x="14" y="18" width="5" height="4" fill="#ff0000"/>
      <rect x="21" y="18" width="5" height="4" fill="#ffff00"/>
    `, s),

    'documents': (s) => svgWrap('0 0 32 32', `
      <rect x="4" y="8" width="20" height="18" fill="#000"/>
      <rect x="5" y="9" width="18" height="16" fill="#e6c84f"/>
      <rect x="11" y="4" width="14" height="18" fill="#000"/>
      <rect x="12" y="5" width="12" height="16" fill="#ffffff"/>
      <rect x="14" y="8" width="8" height="1" fill="#000080"/>
      <rect x="14" y="11" width="8" height="1" fill="#000080"/>
      <rect x="14" y="14" width="6" height="1" fill="#808080"/>
    `, s),

    'settings': (s) => svgWrap('0 0 32 32', `
      <rect x="6" y="6" width="20" height="20" fill="#000"/>
      <rect x="7" y="7" width="18" height="18" fill="#c0c0c0"/>
      <rect x="10" y="10" width="12" height="3" fill="#000080"/>
      <rect x="10" y="15" width="12" height="2" fill="#808080"/>
      <rect x="16" y="14" width="3" height="4" fill="#ff0000"/>
      <rect x="10" y="20" width="12" height="2" fill="#808080"/>
      <rect x="12" y="19" width="3" height="4" fill="#008080"/>
    `, s),

    'run': (s) => svgWrap('0 0 32 32', `
      <rect x="4" y="6" width="24" height="18" fill="#000"/>
      <rect x="5" y="7" width="22" height="16" fill="#c0c0c0"/>
      <rect x="5" y="7" width="22" height="4" fill="#000080"/>
      <rect x="8" y="14" width="16" height="5" fill="#ffffff"/>
      <rect x="10" y="16" width="6" height="1" fill="#000"/>
      <rect x="2" y="20" width="8" height="2" fill="#008080"/>
      <rect x="4" y="23" width="6" height="2" fill="#008080"/>
    `, s),

    'shutdown': (s) => svgWrap('0 0 32 32', `
      <rect x="5" y="4" width="22" height="17" fill="#000"/>
      <rect x="6" y="5" width="20" height="15" fill="#c0c0c0"/>
      <rect x="8" y="7" width="16" height="11" fill="#000"/>
      <rect x="14" y="9" width="4" height="7" fill="#ff8000"/>
      <rect x="10" y="22" width="12" height="5" fill="#808080"/>
      <rect x="7" y="26" width="18" height="2" fill="#000"/>
    `, s),

    'speaker': (s) => svgWrap('0 0 16 16', `
      <rect x="2" y="6" width="3" height="4" fill="#000"/>
      <rect x="5" y="4" width="2" height="8" fill="#000"/>
      <rect x="7" y="2" width="2" height="12" fill="#000"/>
      <rect x="3" y="7" width="2" height="2" fill="#ffff00"/>
      <rect x="6" y="5" width="2" height="6" fill="#c0c0c0"/>
      <rect x="11" y="5" width="1" height="6" fill="#000080"/>
      <rect x="13" y="3" width="1" height="10" fill="#000080"/>
    `, s),

    'speaker-mute': (s) => svgWrap('0 0 16 16', `
      <rect x="2" y="6" width="3" height="4" fill="#808080"/>
      <rect x="5" y="4" width="2" height="8" fill="#808080"/>
      <rect x="7" y="2" width="2" height="12" fill="#808080"/>
      <rect x="10" y="5" width="2" height="2" fill="#ff0000"/>
      <rect x="12" y="7" width="2" height="2" fill="#ff0000"/>
      <rect x="14" y="5" width="1" height="2" fill="#ff0000"/>
      <rect x="10" y="9" width="2" height="2" fill="#ff0000"/>
      <rect x="14" y="9" width="1" height="2" fill="#ff0000"/>
    `, s),

    'info': (s) => svgWrap('0 0 32 32', `
      <rect x="8" y="4" width="16" height="24" fill="#000"/>
      <rect x="4" y="8" width="24" height="16" fill="#000"/>
      <rect x="6" y="6" width="20" height="20" fill="#000"/>
      <rect x="8" y="6" width="16" height="20" fill="#ffffff"/>
      <rect x="6" y="8" width="20" height="16" fill="#ffffff"/>
      <rect x="14" y="9" width="4" height="4" fill="#0000ff"/>
      <rect x="14" y="15" width="4" height="9" fill="#0000ff"/>
    `, s),

    'warning': (s) => svgWrap('0 0 32 32', `
      <polygon points="16,3 29,27 3,27" fill="#ffff00" stroke="#000" stroke-width="2"/>
      <rect x="15" y="10" width="2" height="9" fill="#000"/>
      <rect x="15" y="21" width="2" height="3" fill="#000"/>
    `, s),

    'error': (s) => svgWrap('0 0 32 32', `
      <rect x="8" y="4" width="16" height="24" fill="#000"/>
      <rect x="4" y="8" width="24" height="16" fill="#000"/>
      <rect x="6" y="6" width="20" height="20" fill="#ff0000"/>
      <rect x="10" y="10" width="3" height="3" fill="#ffffff"/>
      <rect x="13" y="13" width="3" height="3" fill="#ffffff"/>
      <rect x="16" y="16" width="3" height="3" fill="#ffffff"/>
      <rect x="19" y="19" width="3" height="3" fill="#ffffff"/>
      <rect x="19" y="10" width="3" height="3" fill="#ffffff"/>
      <rect x="16" y="13" width="3" height="3" fill="#ffffff"/>
      <rect x="13" y="16" width="3" height="3" fill="#ffffff"/>
      <rect x="10" y="19" width="3" height="3" fill="#ffffff"/>
    `, s),

    'ctrl-min': (s) => svgWrap('0 0 10 10', `<rect x="1" y="7" width="7" height="2" fill="#000"/>`, s || 10),
    'ctrl-max': (s) => svgWrap('0 0 10 10', `
      <rect x="1" y="1" width="8" height="2" fill="#000"/>
      <rect x="1" y="1" width="1" height="8" fill="#000"/>
      <rect x="8" y="1" width="1" height="8" fill="#000"/>
      <rect x="1" y="8" width="8" height="1" fill="#000"/>
    `, s || 10),
    'ctrl-restore': (s) => svgWrap('0 0 10 10', `
      <rect x="3" y="1" width="6" height="2" fill="#000"/>
      <rect x="8" y="1" width="1" height="6" fill="#000"/>
      <rect x="3" y="1" width="1" height="2" fill="#000"/>
      <rect x="1" y="3" width="6" height="2" fill="#000"/>
      <rect x="1" y="3" width="1" height="6" fill="#000"/>
      <rect x="6" y="3" width="1" height="6" fill="#000"/>
      <rect x="1" y="8" width="6" height="1" fill="#000"/>
    `, s || 10),
    'ctrl-close': (s) => svgWrap('0 0 10 10', `
      <rect x="1" y="1" width="2" height="2" fill="#000"/>
      <rect x="3" y="3" width="2" height="2" fill="#000"/>
      <rect x="5" y="5" width="2" height="2" fill="#000"/>
      <rect x="7" y="7" width="2" height="2" fill="#000"/>
      <rect x="7" y="1" width="2" height="2" fill="#000"/>
      <rect x="5" y="3" width="2" height="2" fill="#000"/>
      <rect x="3" y="5" width="2" height="2" fill="#000"/>
      <rect x="1" y="7" width="2" height="2" fill="#000"/>
    `, s || 10)
  };

  window.Win95.icons = {
    get(name, size) {
      const fn = ICONS[name] || ICONS['textfile'];
      return fn(size || 32);
    },
    list() {
      return Object.keys(ICONS);
    }
  };
})();
