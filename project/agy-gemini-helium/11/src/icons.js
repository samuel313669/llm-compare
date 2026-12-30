(function (W) {
  "use strict";

  var SVGS = {
    // Classic 4-color Windows 95 flag
    winflag:
      '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="1" y="3" width="2" height="2" fill="#000"/>' +
      '<rect x="1" y="6" width="2" height="2" fill="#000"/>' +
      '<rect x="1" y="9" width="2" height="2" fill="#000"/>' +
      '<rect x="3" y="2" width="1" height="1" fill="#000"/>' +
      '<rect x="4" y="2" width="4" height="5" fill="#ff0000"/>' +
      '<rect x="4" y="8" width="4" height="5" fill="#0000ff"/>' +
      '<rect x="9" y="3" width="5" height="5" fill="#008000"/>' +
      '<rect x="9" y="9" width="5" height="5" fill="#ffff00"/>' +
      '<rect x="4" y="2" width="4" height="1" fill="#800000"/>' +
      '<rect x="9" y="3" width="5" height="1" fill="#004000"/>' +
      '<rect x="8" y="2" width="1" height="12" fill="#000"/>' +
      '<rect x="3" y="7" width="11" height="1" fill="#000"/>' +
      '<rect x="14" y="3" width="1" height="11" fill="#000"/>' +
      '<rect x="4" y="13" width="5" height="1" fill="#000"/>' +
      '<rect x="9" y="14" width="5" height="1" fill="#000"/>' +
      '</svg>',

    // My Computer (CRT Monitor + PC desktop case)
    computer:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="4" y="3" width="22" height="16" fill="#000"/>' +
      '<rect x="5" y="4" width="20" height="14" fill="#c0c0c0"/>' +
      '<rect x="5" y="4" width="19" height="1" fill="#fff"/>' +
      '<rect x="5" y="4" width="1" height="13" fill="#fff"/>' +
      '<rect x="24" y="5" width="1" height="13" fill="#808080"/>' +
      '<rect x="6" y="17" width="19" height="1" fill="#808080"/>' +
      '<rect x="7" y="6" width="16" height="10" fill="#008080"/>' +
      '<rect x="7" y="6" width="16" height="1" fill="#000080"/>' +
      '<rect x="7" y="6" width="1" height="10" fill="#000080"/>' +
      '<rect x="9" y="8" width="6" height="4" fill="#fff"/>' +
      '<rect x="10" y="9" width="4" height="2" fill="#00ffff"/>' +
      '<rect x="21" y="16" width="2" height="1" fill="#00ff00"/>' +
      '<rect x="9" y="19" width="12" height="2" fill="#808080"/>' +
      '<rect x="10" y="19" width="10" height="1" fill="#c0c0c0"/>' +
      '<rect x="2" y="21" width="26" height="8" fill="#000"/>' +
      '<rect x="3" y="22" width="24" height="6" fill="#c0c0c0"/>' +
      '<rect x="3" y="22" width="23" height="1" fill="#fff"/>' +
      '<rect x="3" y="22" width="1" height="5" fill="#fff"/>' +
      '<rect x="4" y="27" width="23" height="1" fill="#808080"/>' +
      '<rect x="16" y="24" width="8" height="2" fill="#404040"/>' +
      '<rect x="17" y="24" width="6" height="1" fill="#000"/>' +
      '<rect x="25" y="24" width="1" height="1" fill="#00ff00"/>' +
      '<rect x="5" y="24" width="8" height="1" fill="#808080"/>' +
      '<rect x="5" y="26" width="8" height="1" fill="#808080"/>' +
      '</svg>',

    // Notepad (Blue spiral pad with white lined paper)
    notepad:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="5" y="3" width="20" height="26" fill="#000"/>' +
      '<rect x="6" y="4" width="18" height="24" fill="#c0c0c0"/>' +
      '<rect x="6" y="4" width="18" height="4" fill="#008080"/>' +
      '<rect x="7" y="8" width="16" height="19" fill="#ffffff"/>' +
      '<rect x="8" y="2" width="2" height="4" fill="#000"/>' +
      '<rect x="12" y="2" width="2" height="4" fill="#000"/>' +
      '<rect x="16" y="2" width="2" height="4" fill="#000"/>' +
      '<rect x="20" y="2" width="2" height="4" fill="#000"/>' +
      '<rect x="9" y="11" width="12" height="1" fill="#008080"/>' +
      '<rect x="9" y="14" width="12" height="1" fill="#808080"/>' +
      '<rect x="9" y="17" width="10" height="1" fill="#808080"/>' +
      '<rect x="9" y="20" width="12" height="1" fill="#808080"/>' +
      '<rect x="9" y="23" width="8" height="1" fill="#808080"/>' +
      '<polygon points="24,10 28,14 19,23 15,23 15,19" fill="#ffff00" stroke="#000" stroke-width="1"/>' +
      '<rect x="15" y="22" width="2" height="2" fill="#000"/>' +
      '<rect x="25" y="10" width="3" height="2" fill="#ff8080"/>' +
      '</svg>',

    // Calculator
    calculator:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="5" y="2" width="22" height="28" fill="#000"/>' +
      '<rect x="6" y="3" width="20" height="26" fill="#008080"/>' +
      '<rect x="6" y="3" width="19" height="1" fill="#00ffff"/>' +
      '<rect x="6" y="3" width="1" height="25" fill="#00ffff"/>' +
      '<rect x="8" y="5" width="16" height="6" fill="#000"/>' +
      '<rect x="9" y="6" width="14" height="4" fill="#ffffff"/>' +
      '<rect x="18" y="7" width="4" height="2" fill="#000080"/>' +
      '<rect x="8" y="13" width="3" height="3" fill="#ff0000"/>' +
      '<rect x="12" y="13" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="16" y="13" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="21" y="13" width="3" height="3" fill="#000080"/>' +
      '<rect x="8" y="17" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="12" y="17" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="16" y="17" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="21" y="17" width="3" height="3" fill="#000080"/>' +
      '<rect x="8" y="21" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="12" y="21" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="16" y="21" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="21" y="21" width="3" height="6" fill="#ffff00"/>' +
      '<rect x="8" y="25" width="7" height="2" fill="#c0c0c0"/>' +
      '<rect x="16" y="25" width="3" height="2" fill="#c0c0c0"/>' +
      '</svg>',

    // MS Paint (Cup with paintbrushes)
    paint:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="4" y="16" width="18" height="12" fill="#000"/>' +
      '<rect x="5" y="17" width="16" height="10" fill="#c0c0c0"/>' +
      '<rect x="5" y="17" width="16" height="2" fill="#ffffff"/>' +
      '<rect x="6" y="19" width="14" height="7" fill="#dfdfdf"/>' +
      '<rect x="8" y="20" width="3" height="4" fill="#ff0000"/>' +
      '<rect x="12" y="21" width="3" height="4" fill="#0000ff"/>' +
      '<rect x="16" y="20" width="3" height="3" fill="#ffff00"/>' +
      '<rect x="7" y="6" width="3" height="13" fill="#800000"/>' +
      '<rect x="8" y="6" width="1" height="11" fill="#ff8000"/>' +
      '<rect x="7" y="3" width="3" height="4" fill="#0000ff"/>' +
      '<rect x="13" y="4" width="3" height="15" fill="#008000"/>' +
      '<rect x="13" y="2" width="3" height="3" fill="#ff0000"/>' +
      '<rect x="18" y="8" width="10" height="10" fill="#000"/>' +
      '<rect x="19" y="9" width="8" height="8" fill="#ffff00"/>' +
      '<rect x="20" y="10" width="3" height="3" fill="#ff0000"/>' +
      '<rect x="24" y="10" width="2" height="2" fill="#0000ff"/>' +
      '<rect x="20" y="14" width="3" height="2" fill="#008000"/>' +
      '<rect x="24" y="14" width="2" height="2" fill="#800080"/>' +
      '</svg>',

    // Minesweeper (Classic black mine)
    minesweeper:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="2" y="2" width="28" height="28" fill="#c0c0c0"/>' +
      '<rect x="2" y="2" width="28" height="2" fill="#fff"/>' +
      '<rect x="2" y="2" width="2" height="28" fill="#fff"/>' +
      '<rect x="28" y="2" width="2" height="28" fill="#808080"/>' +
      '<rect x="2" y="28" width="28" height="2" fill="#808080"/>' +
      '<rect x="15" y="5" width="2" height="22" fill="#000"/>' +
      '<rect x="5" y="15" width="22" height="2" fill="#000"/>' +
      '<rect x="8" y="8" width="16" height="16" fill="#000"/>' +
      '<rect x="7" y="11" width="18" height="10" fill="#000"/>' +
      '<rect x="11" y="7" width="10" height="18" fill="#000"/>' +
      '<rect x="7" y="7" width="3" height="3" fill="#000"/>' +
      '<rect x="22" y="7" width="3" height="3" fill="#000"/>' +
      '<rect x="7" y="22" width="3" height="3" fill="#000"/>' +
      '<rect x="22" y="22" width="3" height="3" fill="#000"/>' +
      '<rect x="11" y="11" width="4" height="4" fill="#fff"/>' +
      '<rect x="12" y="12" width="2" height="2" fill="#ff0000"/>' +
      '</svg>',

    // MS-DOS Prompt
    dos:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="2" y="4" width="28" height="24" fill="#000"/>' +
      '<rect x="3" y="5" width="26" height="22" fill="#c0c0c0"/>' +
      '<rect x="3" y="5" width="26" height="4" fill="#000080"/>' +
      '<rect x="25" y="6" width="3" height="2" fill="#c0c0c0"/>' +
      '<rect x="4" y="10" width="24" height="16" fill="#000000"/>' +
      '<rect x="6" y="12" width="6" height="2" fill="#ffff00"/>' +
      '<rect x="6" y="12" width="2" height="8" fill="#ffff00"/>' +
      '<rect x="6" y="18" width="6" height="2" fill="#ffff00"/>' +
      '<rect x="14" y="12" width="2" height="8" fill="#ffffff"/>' +
      '<rect x="17" y="12" width="2" height="2" fill="#ffffff"/>' +
      '<rect x="18" y="14" width="2" height="2" fill="#ffffff"/>' +
      '<rect x="17" y="16" width="2" height="2" fill="#ffffff"/>' +
      '<rect x="16" y="18" width="2" height="2" fill="#ffffff"/>' +
      '<rect x="20" y="19" width="5" height="2" fill="#c0c0c0"/>' +
      '</svg>',

    // Text Document (.txt)
    textfile:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M6 2 H20 L26 8 V30 H6 Z" fill="#fff" stroke="#000" stroke-width="2"/>' +
      '<path d="M20 2 V8 H26" fill="#c0c0c0" stroke="#000" stroke-width="1.5"/>' +
      '<rect x="9" y="11" width="14" height="2" fill="#000080"/>' +
      '<rect x="9" y="15" width="14" height="1" fill="#808080"/>' +
      '<rect x="9" y="18" width="14" height="1" fill="#808080"/>' +
      '<rect x="9" y="21" width="11" height="1" fill="#808080"/>' +
      '<rect x="9" y="24" width="13" height="1" fill="#808080"/>' +
      '</svg>',

    // Folder
    folder:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="2" y="6" width="11" height="4" fill="#000"/>' +
      '<rect x="3" y="7" width="9" height="3" fill="#ffff00"/>' +
      '<rect x="2" y="9" width="28" height="18" fill="#000"/>' +
      '<rect x="3" y="10" width="26" height="16" fill="#ffff00"/>' +
      '<rect x="3" y="10" width="25" height="2" fill="#ffff80"/>' +
      '<rect x="3" y="24" width="26" height="2" fill="#c0a000"/>' +
      '<rect x="3" y="13" width="26" height="1" fill="#c0a000"/>' +
      '</svg>',

    // Open folder
    folderOpen:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="2" y="6" width="11" height="4" fill="#000"/>' +
      '<rect x="3" y="7" width="9" height="3" fill="#c0a000"/>' +
      '<rect x="2" y="9" width="24" height="17" fill="#000"/>' +
      '<rect x="3" y="10" width="22" height="15" fill="#c0a000"/>' +
      '<polygon points="2,26 7,15 30,15 26,26" fill="#ffff00" stroke="#000" stroke-width="1.5"/>' +
      '</svg>',

    // Hard drive (C:)
    drive:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="3" y="11" width="26" height="13" fill="#000"/>' +
      '<rect x="4" y="12" width="24" height="7" fill="#dfdfdf"/>' +
      '<rect x="4" y="19" width="24" height="4" fill="#808080"/>' +
      '<rect x="6" y="20" width="14" height="2" fill="#000"/>' +
      '<rect x="22" y="20" width="4" height="2" fill="#00ff00"/>' +
      '<rect x="5" y="14" width="22" height="1" fill="#c0c0c0"/>' +
      '</svg>',

    // Floppy drive (A:)
    floppy:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="4" y="4" width="24" height="24" fill="#000"/>' +
      '<rect x="5" y="5" width="22" height="22" fill="#000080"/>' +
      '<rect x="9" y="5" width="14" height="9" fill="#c0c0c0"/>' +
      '<rect x="17" y="6" width="4" height="7" fill="#000"/>' +
      '<rect x="8" y="16" width="16" height="10" fill="#ffffff"/>' +
      '<rect x="10" y="19" width="12" height="1" fill="#808080"/>' +
      '<rect x="10" y="22" width="12" height="1" fill="#808080"/>' +
      '</svg>',

    // Control Panel / Settings
    settings:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="4" y="4" width="24" height="24" fill="#000"/>' +
      '<rect x="5" y="5" width="22" height="22" fill="#c0c0c0"/>' +
      '<rect x="5" y="5" width="22" height="3" fill="#000080"/>' +
      '<rect x="8" y="11" width="16" height="12" fill="#008080"/>' +
      '<rect x="10" y="13" width="4" height="4" fill="#ff0000"/>' +
      '<rect x="15" y="13" width="4" height="4" fill="#ffff00"/>' +
      '<rect x="20" y="13" width="2" height="4" fill="#00ff00"/>' +
      '<rect x="10" y="18" width="12" height="3" fill="#ffffff"/>' +
      '</svg>',

    // Executable program
    exe:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="3" y="4" width="26" height="24" fill="#000"/>' +
      '<rect x="4" y="5" width="24" height="22" fill="#c0c0c0"/>' +
      '<rect x="4" y="5" width="24" height="5" fill="#000080"/>' +
      '<rect x="23" y="6" width="3" height="3" fill="#c0c0c0"/>' +
      '<rect x="6" y="12" width="20" height="13" fill="#ffffff"/>' +
      '<rect x="8" y="14" width="6" height="4" fill="#ff0000"/>' +
      '<rect x="16" y="14" width="6" height="4" fill="#008000"/>' +
      '<rect x="8" y="19" width="14" height="4" fill="#0000ff"/>' +
      '</svg>',

    // Run dialog icon
    run:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="4" y="6" width="20" height="16" fill="#000"/>' +
      '<rect x="5" y="7" width="18" height="14" fill="#c0c0c0"/>' +
      '<rect x="5" y="7" width="18" height="4" fill="#000080"/>' +
      '<rect x="7" y="13" width="14" height="6" fill="#fff"/>' +
      '<rect x="18" y="18" width="10" height="8" fill="#008080"/>' +
      '<rect x="20" y="20" width="6" height="4" fill="#ffff00"/>' +
      '</svg>',

    // Help book
    help:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="5" y="4" width="22" height="24" fill="#000"/>' +
      '<rect x="6" y="5" width="20" height="22" fill="#ffff00"/>' +
      '<rect x="6" y="5" width="4" height="22" fill="#008000"/>' +
      '<rect x="14" y="8" width="6" height="2" fill="#000080"/>' +
      '<rect x="18" y="10" width="2" height="4" fill="#000080"/>' +
      '<rect x="15" y="14" width="3" height="3" fill="#000080"/>' +
      '<rect x="15" y="19" width="3" height="3" fill="#000080"/>' +
      '</svg>',

    // Shut down
    shutdown:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="4" y="4" width="24" height="18" fill="#000"/>' +
      '<rect x="5" y="5" width="22" height="16" fill="#c0c0c0"/>' +
      '<rect x="7" y="7" width="18" height="12" fill="#000080"/>' +
      '<rect x="15" y="9" width="2" height="6" fill="#ff0000"/>' +
      '<rect x="12" y="11" width="2" height="5" fill="#ff0000"/>' +
      '<rect x="18" y="11" width="2" height="5" fill="#ff0000"/>' +
      '<rect x="13" y="16" width="6" height="2" fill="#ff0000"/>' +
      '<rect x="10" y="23" width="12" height="4" fill="#808080"/>' +
      '</svg>',

    // Info icon
    info:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="16" cy="16" r="13" fill="#fff" stroke="#000" stroke-width="2"/>' +
      '<rect x="14" y="7" width="4" height="4" fill="#0000ff"/>' +
      '<rect x="14" y="13" width="4" height="12" fill="#0000ff"/>' +
      '</svg>',

    // Warning triangle
    warning:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<polygon points="16,3 30,28 2,28" fill="#ffff00" stroke="#000" stroke-width="2"/>' +
      '<rect x="14" y="10" width="4" height="10" fill="#000"/>' +
      '<rect x="14" y="22" width="4" height="4" fill="#000"/>' +
      '</svg>',

    // Error icon
    error:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="16" cy="16" r="13" fill="#ff0000" stroke="#000" stroke-width="2"/>' +
      '<path d="M10 10 L22 22 M22 10 L10 22" stroke="#fff" stroke-width="4"/>' +
      '</svg>',

    // Question icon
    question:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="16" cy="16" r="13" fill="#fff" stroke="#000" stroke-width="2"/>' +
      '<rect x="12" y="7" width="8" height="3" fill="#0000ff"/>' +
      '<rect x="18" y="10" width="3" height="5" fill="#0000ff"/>' +
      '<rect x="14" y="14" width="4" height="4" fill="#0000ff"/>' +
      '<rect x="14" y="20" width="4" height="4" fill="#0000ff"/>' +
      '</svg>',

    // System tray speaker icon
    speaker:
      '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="2" y="6" width="3" height="4" fill="#808080"/>' +
      '<polygon points="5,6 9,3 9,13 5,10" fill="#c0c0c0" stroke="#000" stroke-width="1"/>' +
      '<rect x="11" y="6" width="1" height="4" fill="#000080"/>' +
      '<rect x="13" y="4" width="1" height="8" fill="#000080"/>' +
      '</svg>',

    // Recycle Bin (full/interactive dialog)
    recycle:
      '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="7" y="5" width="18" height="3" fill="#000"/>' +
      '<rect x="8" y="6" width="16" height="2" fill="#c0c0c0"/>' +
      '<rect x="13" y="3" width="6" height="2" fill="#000"/>' +
      '<polygon points="8,8 24,8 22,28 10,28" fill="#dfdfdf" stroke="#000" stroke-width="2"/>' +
      '<rect x="12" y="11" width="2" height="14" fill="#808080"/>' +
      '<rect x="16" y="11" width="2" height="14" fill="#808080"/>' +
      '<rect x="19" y="11" width="2" height="14" fill="#808080"/>' +
      '<rect x="11" y="21" width="10" height="4" fill="#008000"/>' +
      '</svg>',

    // Window caption button SVGs (pixel crisp!)
    btnMin:
      '<svg viewBox="0 0 10 10" width="10" height="10" shape-rendering="crispEdges"><rect x="1" y="7" width="6" height="2" fill="#000"/></svg>',
    btnMax:
      '<svg viewBox="0 0 10 10" width="10" height="10" shape-rendering="crispEdges"><rect x="1" y="1" width="8" height="2" fill="#000"/><path d="M1 1 H9 V9 H1 Z" fill="none" stroke="#000" stroke-width="1"/></svg>',
    btnRestore:
      '<svg viewBox="0 0 10 10" width="10" height="10" shape-rendering="crispEdges"><rect x="3" y="1" width="6" height="2" fill="#000"/><path d="M3 1 H9 V6 H3 Z" fill="none" stroke="#000" stroke-width="1"/><rect x="1" y="3" width="6" height="2" fill="#000"/><path d="M1 3 H7 V9 H1 Z" fill="#c0c0c0" stroke="#000" stroke-width="1"/></svg>',
    btnClose:
      '<svg viewBox="0 0 10 10" width="10" height="10" shape-rendering="crispEdges"><path d="M2 2 L8 8 M8 2 L2 8" stroke="#000" stroke-width="1.6"/></svg>',
  };

  function getIcon(name, fallback) {
    return SVGS[name] || SVGS[fallback || "exe"] || "";
  }

  W.icons = {
    SVGS: SVGS,
    get: getIcon,
  };
})(window.Win95 = window.Win95 || {});
