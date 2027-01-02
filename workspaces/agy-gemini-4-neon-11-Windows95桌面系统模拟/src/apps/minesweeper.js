(function () {
  'use strict';

  window.Win95 = window.Win95 || {};

  const DIFFICULTIES = {
    beginner: {
      id: 'beginner',
      label: '初级 (9×9)',
      rows: 9,
      cols: 9,
      mines: 10,
      cellSize: 22,
      fontSize: 14,
      iconSize: 15,
      winWidth: 242,
      winHeight: 314
    },
    intermediate: {
      id: 'intermediate',
      label: '中级 (16×16)',
      rows: 16,
      cols: 16,
      mines: 40,
      cellSize: 19,
      fontSize: 13,
      iconSize: 13,
      winWidth: 348,
      winHeight: 432
    },
    expert: {
      id: 'expert',
      label: '高级 (16×30)',
      rows: 16,
      cols: 30,
      mines: 99,
      cellSize: 19,
      fontSize: 13,
      iconSize: 13,
      winWidth: 614,
      winHeight: 432
    }
  };

  const NEIGHBORS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1]
  ];

  // Shared 16x16 pixel-art yellow circle inside 18x18 viewBox
  const SMILEY_BASE = `
    <rect x="6" y="1" width="6" height="1" fill="#000"/>
    <rect x="4" y="2" width="2" height="1" fill="#000"/>
    <rect x="12" y="2" width="2" height="1" fill="#000"/>
    <rect x="3" y="3" width="1" height="1" fill="#000"/>
    <rect x="14" y="3" width="1" height="1" fill="#000"/>
    <rect x="2" y="4" width="1" height="2" fill="#000"/>
    <rect x="15" y="4" width="1" height="2" fill="#000"/>
    <rect x="1" y="6" width="1" height="6" fill="#000"/>
    <rect x="16" y="6" width="1" height="6" fill="#000"/>
    <rect x="2" y="12" width="1" height="2" fill="#000"/>
    <rect x="15" y="12" width="1" height="2" fill="#000"/>
    <rect x="3" y="14" width="1" height="1" fill="#000"/>
    <rect x="14" y="14" width="1" height="1" fill="#000"/>
    <rect x="4" y="15" width="2" height="1" fill="#000"/>
    <rect x="12" y="15" width="2" height="1" fill="#000"/>
    <rect x="6" y="16" width="6" height="1" fill="#000"/>
    <rect x="6" y="2" width="6" height="14" fill="#ffff00"/>
    <rect x="4" y="3" width="10" height="12" fill="#ffff00"/>
    <rect x="3" y="4" width="12" height="10" fill="#ffff00"/>
    <rect x="2" y="6" width="14" height="6" fill="#ffff00"/>
  `;

  function makeSvg(viewBox, inner) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" shape-rendering="crispEdges" aria-hidden="true">${inner}</svg>`;
  }

  const SMILEY_SVGS = {
    normal: makeSvg('0 0 18 18', SMILEY_BASE + `
      <rect x="6" y="6" width="2" height="2" fill="#000"/>
      <rect x="10" y="6" width="2" height="2" fill="#000"/>
      <rect x="5" y="11" width="1" height="1" fill="#000"/>
      <rect x="6" y="12" width="6" height="1" fill="#000"/>
      <rect x="12" y="11" width="1" height="1" fill="#000"/>
    `),
    worried: makeSvg('0 0 18 18', SMILEY_BASE + `
      <rect x="6" y="6" width="2" height="2" fill="#000"/>
      <rect x="10" y="6" width="2" height="2" fill="#000"/>
      <rect x="8" y="10" width="2" height="1" fill="#000"/>
      <rect x="7" y="11" width="1" height="2" fill="#000"/>
      <rect x="10" y="11" width="1" height="2" fill="#000"/>
      <rect x="8" y="13" width="2" height="1" fill="#000"/>
    `),
    win: makeSvg('0 0 18 18', SMILEY_BASE + `
      <rect x="2" y="6" width="14" height="1" fill="#000"/>
      <rect x="4" y="6" width="4" height="3" fill="#000"/>
      <rect x="5" y="9" width="2" height="1" fill="#000"/>
      <rect x="10" y="6" width="4" height="3" fill="#000"/>
      <rect x="11" y="9" width="2" height="1" fill="#000"/>
      <rect x="5" y="7" width="1" height="1" fill="#808080"/>
      <rect x="11" y="7" width="1" height="1" fill="#808080"/>
      <rect x="5" y="11" width="1" height="1" fill="#000"/>
      <rect x="6" y="12" width="6" height="1" fill="#000"/>
      <rect x="12" y="11" width="1" height="1" fill="#000"/>
    `),
    dead: makeSvg('0 0 18 18', SMILEY_BASE + `
      <rect x="5" y="5" width="1" height="1" fill="#000"/>
      <rect x="7" y="5" width="1" height="1" fill="#000"/>
      <rect x="6" y="6" width="1" height="1" fill="#000"/>
      <rect x="5" y="7" width="1" height="1" fill="#000"/>
      <rect x="7" y="7" width="1" height="1" fill="#000"/>
      <rect x="10" y="5" width="1" height="1" fill="#000"/>
      <rect x="12" y="5" width="1" height="1" fill="#000"/>
      <rect x="11" y="6" width="1" height="1" fill="#000"/>
      <rect x="10" y="7" width="1" height="1" fill="#000"/>
      <rect x="12" y="7" width="1" height="1" fill="#000"/>
      <rect x="5" y="13" width="1" height="1" fill="#000"/>
      <rect x="6" y="12" width="6" height="1" fill="#000"/>
      <rect x="12" y="13" width="1" height="1" fill="#000"/>
    `)
  };

  const MINE_BODY = `
    <rect x="7" y="1" width="2" height="14" fill="#000"/>
    <rect x="1" y="7" width="14" height="2" fill="#000"/>
    <rect x="3" y="3" width="2" height="2" fill="#000"/>
    <rect x="11" y="3" width="2" height="2" fill="#000"/>
    <rect x="3" y="11" width="2" height="2" fill="#000"/>
    <rect x="11" y="11" width="2" height="2" fill="#000"/>
    <rect x="5" y="3" width="6" height="10" fill="#000"/>
    <rect x="3" y="5" width="10" height="6" fill="#000"/>
    <rect x="4" y="4" width="8" height="8" fill="#000"/>
    <rect x="5" y="5" width="2" height="2" fill="#ffffff"/>
  `;

  const CELL_SVGS = {
    flag: makeSvg('0 0 16 16', `
      <rect x="7" y="2" width="2" height="5" fill="#ff0000"/>
      <rect x="5" y="3" width="2" height="3" fill="#ff0000"/>
      <rect x="4" y="4" width="1" height="1" fill="#ff0000"/>
      <rect x="8" y="7" width="1" height="4" fill="#000"/>
      <rect x="6" y="11" width="5" height="1" fill="#000"/>
      <rect x="4" y="12" width="9" height="2" fill="#000"/>
    `),
    mine: makeSvg('0 0 16 16', MINE_BODY),
    mineWrong: makeSvg('0 0 16 16', MINE_BODY + `
      <rect x="2" y="2" width="2" height="2" fill="#ff0000"/>
      <rect x="4" y="4" width="2" height="2" fill="#ff0000"/>
      <rect x="6" y="6" width="2" height="2" fill="#ff0000"/>
      <rect x="8" y="8" width="2" height="2" fill="#ff0000"/>
      <rect x="10" y="10" width="2" height="2" fill="#ff0000"/>
      <rect x="12" y="12" width="2" height="2" fill="#ff0000"/>
      <rect x="12" y="2" width="2" height="2" fill="#ff0000"/>
      <rect x="10" y="4" width="2" height="2" fill="#ff0000"/>
      <rect x="8" y="6" width="2" height="2" fill="#ff0000"/>
      <rect x="6" y="8" width="2" height="2" fill="#ff0000"/>
      <rect x="4" y="10" width="2" height="2" fill="#ff0000"/>
      <rect x="2" y="12" width="2" height="2" fill="#ff0000"/>
    `)
  };

  function formatLed(value) {
    const n = Math.max(-99, Math.min(999, Math.trunc(value)));
    if (n < 0) {
      return '-' + String(Math.abs(n)).padStart(2, '0');
    }
    return String(n).padStart(3, '0');
  }

  function getViewportSize() {
    const layer = document.getElementById('windows-layer');
    if (layer) {
      const rect = layer.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { width: rect.width, height: rect.height };
      }
    }
    return {
      width: window.innerWidth,
      height: Math.max(200, window.innerHeight - 30)
    };
  }

  function launchMinesweeper(params) {
    const p = params || {};
    let difficulty = DIFFICULTIES[p.difficulty] ? p.difficulty : 'beginner';
    let marksEnabled = true;

    // Game runtime state
    let rows = 0;
    let cols = 0;
    let totalMines = 0;
    let grid = [];
    let status = 'ready'; // 'ready' | 'playing' | 'won' | 'lost'
    let minesPlaced = false;
    let flagCount = 0;
    let revealedSafeCount = 0;
    let elapsedSeconds = 0;
    let timerId = null;
    let isBoardMouseDown = false;
    let pressedBtn = null;
    let win = null;

    // Build root UI
    const rootEl = document.createElement('div');
    rootEl.className = 'mine-root';

    const frameEl = document.createElement('div');
    frameEl.className = 'mine-frame';

    const innerEl = document.createElement('div');
    innerEl.className = 'mine-inner';

    const headerEl = document.createElement('div');
    headerEl.className = 'mine-header';

    const counterEl = document.createElement('div');
    counterEl.className = 'mine-led';
    counterEl.setAttribute('data-mine-counter', '');
    counterEl.setAttribute('aria-label', '剩余雷数');

    const smileyBtn = document.createElement('button');
    smileyBtn.type = 'button';
    smileyBtn.className = 'mine-smiley';
    smileyBtn.setAttribute('data-mine-smiley', '');
    smileyBtn.title = '重新开始 (F2)';
    smileyBtn.setAttribute('aria-label', '重新开始');

    const timerEl = document.createElement('div');
    timerEl.className = 'mine-led';
    timerEl.setAttribute('data-mine-timer', '');
    timerEl.setAttribute('aria-label', '已用时间');

    headerEl.appendChild(counterEl);
    headerEl.appendChild(smileyBtn);
    headerEl.appendChild(timerEl);

    const boardEl = document.createElement('div');
    boardEl.className = 'mine-board';
    boardEl.setAttribute('data-mine-board', '');

    innerEl.appendChild(headerEl);
    innerEl.appendChild(boardEl);
    frameEl.appendChild(innerEl);

    const menuBar = window.Win95.ui.createMenuBar([
      {
        id: 'game',
        label: '游戏(G)',
        items: () => [
          {
            label: '开局(N)',
            actionId: 'mine-new',
            shortcut: 'F2',
            onClick: () => newGame()
          },
          { separator: true },
          {
            label: '初级 (9×9)',
            actionId: 'mine-beginner',
            checked: difficulty === 'beginner',
            onClick: () => setDifficulty('beginner')
          },
          {
            label: '中级 (16×16)',
            actionId: 'mine-intermediate',
            checked: difficulty === 'intermediate',
            onClick: () => setDifficulty('intermediate')
          },
          {
            label: '高级 (16×30)',
            actionId: 'mine-expert',
            checked: difficulty === 'expert',
            onClick: () => setDifficulty('expert')
          },
          { separator: true },
          {
            label: '标记 (?)(M)',
            actionId: 'mine-marks',
            checked: marksEnabled,
            onClick: () => {
              marksEnabled = !marksEnabled;
            }
          },
          { separator: true },
          {
            label: '退出(X)',
            actionId: 'mine-exit',
            onClick: () => {
              if (win) win.close();
            }
          }
        ]
      },
      {
        id: 'help',
        label: '帮助(H)',
        items: [
          {
            label: '玩法说明(H)',
            actionId: 'mine-help',
            onClick: () => showHelp()
          },
          {
            label: '关于扫雷(A)',
            actionId: 'mine-about',
            onClick: () => showAbout()
          }
        ]
      }
    ]);

    rootEl.appendChild(menuBar);
    rootEl.appendChild(frameEl);

    function showHelp() {
      if (!window.Win95.dialog) return;
      window.Win95.dialog.alert({
        title: '扫雷玩法说明',
        icon: 'minesweeper',
        message: [
          '目标：在不触发任何地雷的情况下揭开所有安全方格。',
          '',
          '操作方式：',
          '• 左键单击：揭开方格（首次点击必安全，空白区域自动展开）。',
          '• 右键单击：循环标记 红旗 / 问号(?) / 取消标记。',
          '• 双击数字：当周围红旗数量等于该数字时，自动揭开其余相邻方格。',
          '• 笑脸按钮或 F2：随时重新开局。'
        ].join('\n')
      });
    }

    function showAbout() {
      if (!window.Win95.dialog) return;
      window.Win95.dialog.about({
        title: '关于扫雷',
        appName: '扫雷 (Minesweeper)',
        icon: 'minesweeper',
        lines: [
          'Microsoft Windows 95 经典附件游戏',
          '支持初级 (9×9)、中级 (16×16)、高级 (16×30)',
          '纯原生 HTML + CSS + JavaScript 复刻'
        ]
      });
    }

    function setSmiley(face) {
      smileyBtn.dataset.face = face;
      smileyBtn.innerHTML = SMILEY_SVGS[face] || SMILEY_SVGS.normal;
    }

    function updateCounter() {
      counterEl.textContent = formatLed(totalMines - flagCount);
    }

    function updateTimerDisplay() {
      timerEl.textContent = formatLed(elapsedSeconds);
    }

    function stopTimer() {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function startTimer() {
      stopTimer();
      timerId = setInterval(() => {
        if (status !== 'playing') {
          stopTimer();
          return;
        }
        if (elapsedSeconds < 999) {
          elapsedSeconds += 1;
          updateTimerDisplay();
        } else {
          stopTimer();
        }
      }, 1000);
    }

    function clearPressedCell() {
      if (pressedBtn) {
        pressedBtn.classList.remove('mine-cell-pressed');
        pressedBtn = null;
      }
    }

    function applyWindowSize() {
      if (!win || !win.el) return;
      const cfg = DIFFICULTIES[difficulty];
      const vp = getViewportSize();
      const targetW = Math.min(cfg.winWidth, Math.max(220, Math.floor(vp.width - 16)));
      const targetH = Math.min(cfg.winHeight, Math.max(240, Math.floor(vp.height - 16)));

      win.el.style.width = targetW + 'px';
      win.el.style.height = targetH + 'px';

      const curLeft = parseInt(win.el.style.left, 10) || 0;
      const curTop = parseInt(win.el.style.top, 10) || 0;
      const maxLeft = Math.max(0, Math.floor(vp.width - targetW));
      const maxTop = Math.max(0, Math.floor(vp.height - targetH));

      if (curLeft > maxLeft) {
        win.el.style.left = maxLeft + 'px';
      }
      if (curTop > maxTop) {
        win.el.style.top = maxTop + 'px';
      }
    }

    function renderCell(cell) {
      const btn = cell.el;
      btn.className = 'mine-cell';
      btn.dataset.state = cell.state;
      btn.removeAttribute('data-adjacent');
      btn.removeAttribute('data-mine');

      if (cell.state === 'hidden') {
        btn.textContent = '';
        return;
      }

      if (cell.state === 'flagged') {
        btn.innerHTML = CELL_SVGS.flag;
        return;
      }

      if (cell.state === 'question') {
        btn.textContent = '?';
        return;
      }

      // cell.state === 'revealed'
      if (cell.revealKind === 'hit') {
        btn.classList.add('mine-hit');
        btn.dataset.mine = 'hit';
        btn.innerHTML = CELL_SVGS.mine;
      } else if (cell.revealKind === 'mine') {
        btn.classList.add('mine-revealed-mine');
        btn.dataset.mine = 'true';
        btn.innerHTML = CELL_SVGS.mine;
      } else if (cell.revealKind === 'wrong') {
        btn.classList.add('mine-wrong');
        btn.dataset.mine = 'wrong';
        btn.innerHTML = CELL_SVGS.mineWrong;
      } else {
        btn.dataset.adjacent = String(cell.adjacent);
        if (cell.adjacent > 0) {
          btn.classList.add('mine-num-' + cell.adjacent);
          btn.textContent = String(cell.adjacent);
        } else {
          btn.textContent = '';
        }
      }
    }

    function inBounds(r, c) {
      return r >= 0 && r < rows && c >= 0 && c < cols;
    }

    function placeMines(safeRow, safeCol) {
      const candidates = [];
      const fallbackCandidates = [];

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (r === safeRow && c === safeCol) continue;
          fallbackCandidates.push([r, c]);
          if (Math.abs(r - safeRow) <= 1 && Math.abs(c - safeCol) <= 1) continue;
          candidates.push([r, c]);
        }
      }

      // Prefer excluding full 3x3 neighborhood so first click opens cleanly; fall back to excluding only clicked cell
      const pool = candidates.length >= totalMines ? candidates : fallbackCandidates;

      // Fisher-Yates partial shuffle for unbiased uniform placement
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }

      const count = Math.min(totalMines, pool.length);
      for (let i = 0; i < count; i += 1) {
        const [mr, mc] = pool[i];
        grid[mr][mc].isMine = true;
      }

      // Compute adjacent mine counts for all cells
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (grid[r][c].isMine) {
            grid[r][c].adjacent = -1;
            continue;
          }
          let adj = 0;
          for (let k = 0; k < NEIGHBORS.length; k += 1) {
            const nr = r + NEIGHBORS[k][0];
            const nc = c + NEIGHBORS[k][1];
            if (inBounds(nr, nc) && grid[nr][nc].isMine) {
              adj += 1;
            }
          }
          grid[r][c].adjacent = adj;
        }
      }
    }

    function handleWin() {
      stopTimer();
      status = 'won';
      boardEl.dataset.status = 'won';
      clearPressedCell();
      isBoardMouseDown = false;

      // Auto-flag all remaining unflagged mines
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cell = grid[r][c];
          if (cell.isMine && cell.state !== 'flagged') {
            cell.state = 'flagged';
            renderCell(cell);
          }
        }
      }

      flagCount = totalMines;
      updateCounter();
      setSmiley('win');
    }

    function handleLoss(hitRow, hitCol) {
      stopTimer();
      status = 'lost';
      boardEl.dataset.status = 'lost';
      clearPressedCell();
      isBoardMouseDown = false;

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cell = grid[r][c];
          if (r === hitRow && c === hitCol) {
            cell.state = 'revealed';
            cell.revealKind = 'hit';
            renderCell(cell);
          } else if (cell.isMine && cell.state !== 'flagged') {
            cell.state = 'revealed';
            cell.revealKind = 'mine';
            renderCell(cell);
          } else if (!cell.isMine && cell.state === 'flagged') {
            cell.state = 'revealed';
            cell.revealKind = 'wrong';
            renderCell(cell);
          }
        }
      }

      setSmiley('dead');
    }

    function checkWin() {
      const totalSafe = rows * cols - totalMines;
      if (revealedSafeCount >= totalSafe) {
        handleWin();
        return true;
      }
      return false;
    }

    function revealCell(startR, startC) {
      if (status === 'won' || status === 'lost') return;
      if (!inBounds(startR, startC)) return;

      const startCell = grid[startR][startC];
      if (startCell.state === 'revealed' || startCell.state === 'flagged') return;

      if (!minesPlaced) {
        placeMines(startR, startC);
        minesPlaced = true;
        status = 'playing';
        boardEl.dataset.status = 'playing';
        startTimer();
      }

      if (startCell.isMine) {
        handleLoss(startR, startC);
        return;
      }

      // Iterative queue BFS flood-fill
      const queue = [[startR, startC]];
      let head = 0;

      startCell.state = 'revealed';
      startCell.revealKind = 'safe';
      revealedSafeCount += 1;
      renderCell(startCell);

      while (head < queue.length) {
        const [r, c] = queue[head++];
        const curr = grid[r][c];
        if (curr.adjacent !== 0) continue;

        for (let k = 0; k < NEIGHBORS.length; k += 1) {
          const nr = r + NEIGHBORS[k][0];
          const nc = c + NEIGHBORS[k][1];
          if (!inBounds(nr, nc)) continue;

          const nb = grid[nr][nc];
          if (nb.isMine || nb.state === 'revealed' || nb.state === 'flagged') continue;

          nb.state = 'revealed';
          nb.revealKind = 'safe';
          revealedSafeCount += 1;
          renderCell(nb);

          if (nb.adjacent === 0) {
            queue.push([nr, nc]);
          }
        }
      }

      checkWin();
    }

    function toggleFlag(r, c) {
      if (status === 'won' || status === 'lost') return;
      if (!inBounds(r, c)) return;

      const cell = grid[r][c];
      if (cell.state === 'revealed') return;

      if (cell.state === 'hidden') {
        cell.state = 'flagged';
        flagCount += 1;
      } else if (cell.state === 'flagged') {
        flagCount -= 1;
        cell.state = marksEnabled ? 'question' : 'hidden';
      } else if (cell.state === 'question') {
        cell.state = 'hidden';
      }

      renderCell(cell);
      updateCounter();
    }

    function chordCell(r, c) {
      if (status !== 'playing') return;
      if (!inBounds(r, c)) return;

      const cell = grid[r][c];
      if (cell.state !== 'revealed' || cell.adjacent <= 0) return;

      let surroundingFlags = 0;
      const targets = [];

      for (let k = 0; k < NEIGHBORS.length; k += 1) {
        const nr = r + NEIGHBORS[k][0];
        const nc = c + NEIGHBORS[k][1];
        if (!inBounds(nr, nc)) continue;

        const nb = grid[nr][nc];
        if (nb.state === 'flagged') {
          surroundingFlags += 1;
        } else if (nb.state !== 'revealed') {
          targets.push([nr, nc]);
        }
      }

      if (surroundingFlags !== cell.adjacent) return;

      for (let i = 0; i < targets.length; i += 1) {
        if (status !== 'playing') break;
        revealCell(targets[i][0], targets[i][1]);
      }
    }

    function newGame() {
      stopTimer();
      clearPressedCell();
      isBoardMouseDown = false;

      const cfg = DIFFICULTIES[difficulty];
      rows = cfg.rows;
      cols = cfg.cols;
      totalMines = cfg.mines;
      status = 'ready';
      minesPlaced = false;
      flagCount = 0;
      revealedSafeCount = 0;
      elapsedSeconds = 0;

      boardEl.style.setProperty('--mine-rows', String(rows));
      boardEl.style.setProperty('--mine-cols', String(cols));
      boardEl.style.setProperty('--mine-cell-size', cfg.cellSize + 'px');
      boardEl.style.setProperty('--mine-font-size', cfg.fontSize + 'px');
      boardEl.style.setProperty('--mine-icon-size', cfg.iconSize + 'px');
      boardEl.dataset.difficulty = difficulty;
      boardEl.dataset.status = 'ready';

      grid = [];
      boardEl.innerHTML = '';
      const frag = document.createDocumentFragment();

      for (let r = 0; r < rows; r += 1) {
        const rowArr = [];
        for (let c = 0; c < cols; c += 1) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mine-cell';
          btn.dataset.row = String(r);
          btn.dataset.col = String(c);
          btn.dataset.state = 'hidden';
          btn.setAttribute('aria-label', `第${r + 1}行第${c + 1}列`);

          const cell = {
            row: r,
            col: c,
            isMine: false,
            adjacent: 0,
            state: 'hidden',
            revealKind: null,
            el: btn
          };
          rowArr.push(cell);
          frag.appendChild(btn);
        }
        grid.push(rowArr);
      }

      boardEl.appendChild(frag);
      updateCounter();
      updateTimerDisplay();
      setSmiley('normal');
      applyWindowSize();
    }

    function setDifficulty(nextDiff) {
      if (!DIFFICULTIES[nextDiff]) return;
      difficulty = nextDiff;
      newGame();
    }

    function getCellFromEvent(e) {
      const btn = e.target && e.target.closest ? e.target.closest('.mine-cell') : null;
      if (!btn || !boardEl.contains(btn)) return null;
      const r = parseInt(btn.dataset.row, 10);
      const c = parseInt(btn.dataset.col, 10);
      if (!inBounds(r, c)) return null;
      return grid[r][c];
    }

    // Smiley reset button
    smileyBtn.addEventListener('click', () => {
      newGame();
    });

    // Prevent browser / desktop context menu across entire game frame
    frameEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    // Board interactions
    boardEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const cell = getCellFromEvent(e);
      if (cell) {
        toggleFlag(cell.row, cell.col);
      }
    });

    boardEl.addEventListener('mousedown', (e) => {
      if (status !== 'ready' && status !== 'playing') return;
      if (e.button === 1) {
        const cell = getCellFromEvent(e);
        if (cell && cell.state === 'revealed' && cell.adjacent > 0) {
          e.preventDefault();
        }
        return;
      }
      if (e.button !== 0) return;

      const cell = getCellFromEvent(e);
      if (!cell) return;
      if (cell.state === 'hidden' || cell.state === 'question') {
        isBoardMouseDown = true;
        clearPressedCell();
        pressedBtn = cell.el;
        pressedBtn.classList.add('mine-cell-pressed');
        setSmiley('worried');
      }
    });

    boardEl.addEventListener('mouseover', (e) => {
      if (!isBoardMouseDown || (status !== 'ready' && status !== 'playing')) return;
      const cell = getCellFromEvent(e);
      clearPressedCell();
      if (cell && (cell.state === 'hidden' || cell.state === 'question')) {
        pressedBtn = cell.el;
        pressedBtn.classList.add('mine-cell-pressed');
      }
    });

    boardEl.addEventListener('mouseleave', () => {
      if (isBoardMouseDown) {
        clearPressedCell();
      }
    });

    boardEl.addEventListener('click', (e) => {
      const cell = getCellFromEvent(e);
      if (cell) {
        revealCell(cell.row, cell.col);
      }
    });

    boardEl.addEventListener('dblclick', (e) => {
      const cell = getCellFromEvent(e);
      if (cell) {
        chordCell(cell.row, cell.col);
      }
    });

    boardEl.addEventListener('auxclick', (e) => {
      if (e.button !== 1) return;
      e.preventDefault();
      const cell = getCellFromEvent(e);
      if (cell) {
        chordCell(cell.row, cell.col);
      }
    });

    function onDocMouseUp() {
      if (!isBoardMouseDown) return;
      isBoardMouseDown = false;
      clearPressedCell();
      if (status === 'ready' || status === 'playing') {
        setSmiley('normal');
      }
    }

    function onKeyDown(e) {
      if (!win || !win.isActive()) return;
      const modalLayer = document.getElementById('modal-layer');
      if (modalLayer && modalLayer.children.length > 0) return;
      if (e.key === 'F2') {
        e.preventDefault();
        newGame();
      }
    }

    function onViewportResize() {
      applyWindowSize();
    }

    document.addEventListener('mouseup', onDocMouseUp);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportResize);

    const initCfg = DIFFICULTIES[difficulty];
    win = window.Win95.wm.open({
      appId: 'minesweeper',
      title: '扫雷',
      icon: 'minesweeper',
      width: initCfg.winWidth,
      height: initCfg.winHeight,
      minWidth: 220,
      minHeight: 240,
      resizable: false,
      maximizable: false,
      minimizable: true,
      bodyClass: 'mine-window-body',
      contentEl: rootEl,
      onClose() {
        stopTimer();
        menuBar._cleanup();
        document.removeEventListener('mouseup', onDocMouseUp);
        document.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onViewportResize);
      }
    });

    newGame();
    return win;
  }

  window.Win95.registerApp({
    id: 'minesweeper',
    name: '扫雷',
    icon: 'minesweeper',
    launch: launchMinesweeper
  });
})();
