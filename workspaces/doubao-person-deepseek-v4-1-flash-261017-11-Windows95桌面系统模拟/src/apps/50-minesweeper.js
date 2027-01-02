/* ============================================================
   App: 扫雷 (minesweeper / WinMine)
   - 9 × 9 棋盘，10 颗地雷（经典初级）
   - 左键翻开、空白格洪泛展开、右键插小红旗
   - 地雷计数 / 计时器（LED 数码管风格）、笑脸重开、胜负判定
   - 首次点击安全（随机布雷时避开首击格及周围 8 格）
   ============================================================ */
(function () {
  'use strict';
  const W = window.Win95;
  const { registerApp, addStyles, el, iconEl, dialog } = W;

  addStyles('minesweeper', `
    .mine-root { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; background: #c0c0c0; }
    .mine-stage { flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 4px; }
    .mine-frame { display: flex; flex-direction: column; gap: 6px; padding: 6px; background: #c0c0c0; }
    .mine-header { display: flex; align-items: center; justify-content: space-between; height: 36px; padding: 4px 5px; }
    .mine-lcd {
      width: 46px; height: 24px; background: #000000; color: #ff0000;
      font-family: "Fixedsys", "Courier New", monospace; font-weight: bold;
      font-size: 19px; line-height: 24px; text-align: center; letter-spacing: 1px;
      -webkit-user-select: none; user-select: none;
      box-shadow: inset 1px 1px 0 #808080, inset -1px -1px 0 #ffffff;
      overflow: hidden;
    }
    .mine-face {
      width: 28px; height: 28px; padding: 0; border: 0; border-radius: 0;
      display: inline-flex; align-items: center; justify-content: center;
      background: #c0c0c0; outline: none;
      box-shadow: inset -1px -1px 0 #0a0a0a, inset 1px 1px 0 #ffffff,
                  inset -2px -2px 0 #808080, inset 2px 2px 0 #dfdfdf;
    }
    .mine-face:active, .mine-face.pressed {
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #0a0a0a,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #808080;
      padding: 1px 0 0 1px;
    }
    .mine-face svg { width: 20px; height: 20px; display: block; pointer-events: none; }
    .mine-board { display: grid; grid-template-columns: repeat(9, 22px); grid-template-rows: repeat(9, 22px); background: #c0c0c0; }
    .mine-cell {
      width: 22px; height: 22px; padding: 0; border: 0; border-radius: 0;
      display: inline-flex; align-items: center; justify-content: center;
      background: #c0c0c0; color: #000000; outline: none;
      font-family: "Fixedsys", "Courier New", monospace; font-weight: bold; font-size: 14px; line-height: 1;
      box-shadow: inset -1px -1px 0 #0a0a0a, inset 1px 1px 0 #ffffff,
                  inset -2px -2px 0 #808080, inset 2px 2px 0 #dfdfdf;
      overflow: hidden; cursor: default;
    }
    .mine-cell svg { width: 15px; height: 15px; display: block; pointer-events: none; }
    .mine-cell.revealed {
      box-shadow: inset 1px 1px 0 #808080, inset -1px -1px 0 #dfdfdf;
      background: #c0c0c0;
    }
    .mine-cell.flagged { }
    .mine-cell.exploded { background: #ff0000; box-shadow: inset 1px 1px 0 #808080; }
    .mine-cell.wrong-flag { background: #c0c0c0; box-shadow: inset 1px 1px 0 #808080; }
    .mine-cell.n1 { color: #0000ff; }
    .mine-cell.n2 { color: #008000; }
    .mine-cell.n3 { color: #ff0000; }
    .mine-cell.n4 { color: #000080; }
    .mine-cell.n5 { color: #800000; }
    .mine-cell.n6 { color: #008080; }
    .mine-cell.n7 { color: #000000; }
    .mine-cell.n8 { color: #808080; }
    .mine-about { display: flex; align-items: flex-start; gap: 12px; line-height: 1.6; }
    .mine-about-icon { flex: none; width: 32px; height: 32px; }
    .mine-about-icon .icon { width: 32px; height: 32px; }
  `);

  const ROWS = 9;
  const COLS = 9;
  const MINE_COUNT = 10;

  const FLAG_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true">' +
    '<path d="M5 2.5 V13.5" stroke="#000" stroke-width="1.6"/>' +
    '<path d="M5.6 2.6 H12.4 L10.2 5 L12.4 7.4 H5.6 Z" fill="#ff0000" stroke="#000" stroke-width="0.8"/>' +
    '<rect x="3" y="12.4" width="8" height="2" fill="#000"/></svg>';

  const MINE_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true">' +
    '<g stroke="#000" stroke-width="1.6"><path d="M8 1.4 V14.6 M1.4 8 H14.6 M3.3 3.3 L12.7 12.7 M12.7 3.3 L3.3 12.7"/></g>' +
    '<circle cx="8" cy="8" r="4.3" fill="#000"/><rect x="5.2" y="5.2" width="2" height="2" fill="#ffffff"/></svg>';

  const WRONG_FLAG_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true">' +
    '<path d="M5 2.5 V13.5" stroke="#000" stroke-width="1.4"/>' +
    '<path d="M5.6 2.6 H11.6 L9.6 5 L11.6 7.4 H5.6 Z" fill="#ff0000" stroke="#000" stroke-width="0.8"/>' +
    '<path d="M2 2 L14 14 M14 2 L2 14" stroke="#ff0000" stroke-width="1.8"/></svg>';

  const FACES = {
    happy: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="#ffff00" stroke="#000" stroke-width="1.1"/><circle cx="5.6" cy="6.4" r="1" fill="#000"/><circle cx="10.4" cy="6.4" r="1" fill="#000"/><path d="M4.6 9.4 Q8 12.8 11.4 9.4" fill="none" stroke="#000" stroke-width="1.2" stroke-linecap="round"/></svg>',
    ooh: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="#ffff00" stroke="#000" stroke-width="1.1"/><circle cx="5.6" cy="6.4" r="1" fill="#000"/><circle cx="10.4" cy="6.4" r="1" fill="#000"/><circle cx="8" cy="10.4" r="1.7" fill="#000"/></svg>',
    dead: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="#ffff00" stroke="#000" stroke-width="1.1"/><path d="M4.4 4.9 L6.6 7.1 M6.6 4.9 L4.4 7.1 M9.4 4.9 L11.6 7.1 M11.6 4.9 L9.4 7.1" stroke="#000" stroke-width="1.2"/><path d="M5 11.6 Q8 8.8 11 11.6" fill="none" stroke="#000" stroke-width="1.2" stroke-linecap="round"/></svg>',
    cool: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="#ffff00" stroke="#000" stroke-width="1.1"/><path d="M3.2 5.4 H12.8 L11.9 8.2 H9.2 L8 6.8 L6.8 8.2 H4.1 Z" fill="#000"/><path d="M4.8 10.4 Q8 13.2 11.2 10.4" fill="none" stroke="#000" stroke-width="1.2" stroke-linecap="round"/></svg>',
  };

  function pad3(n) {
    if (n < 0) return '-' + String(Math.min(99, Math.abs(n))).padStart(2, '0');
    return String(Math.min(999, n)).padStart(3, '0');
  }

  function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  function forEachNeighbor(r, c, fn) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (inBounds(rr, cc)) fn(rr, cc);
      }
    }
  }

  registerApp({
    id: 'minesweeper',
    name: '扫雷',
    icon: 'mine',
    width: 236,
    height: 322,
    minWidth: 236,
    minHeight: 322,
    singleton: true,
    resizable: false,
    maximizable: false,
    minimizable: true,
    create: function (win) {
      let cells = [];
      let state = 'playing'; // playing | won | lost
      let flags = 0;
      let started = false;
      let elapsed = 0;
      let timerId = null;
      let face = 'happy';
      let presetMines = false;

      const root = el('div', { class: 'app-root mine-root' });
      const menubar = W.buildMenuBar([
        {
          label: '游戏(&G)',
          items: [
            { label: '开局(&N)', accel: 'F2', action: function () { newGame(); } },
            { separator: true },
            { label: '初级(&B)', checked: true, action: function () {} },
            { separator: true },
            { label: '退出(&X)', action: function () { win.close(); } },
          ],
        },
        {
          label: '帮助(&H)',
          items: [
            {
              label: '关于扫雷(&A)',
              action: function () {
                const box = el('div', { class: 'mine-about' });
                const ic = el('div', { class: 'mine-about-icon' });
                ic.appendChild(iconEl('mine', 32));
                box.appendChild(ic);
                box.appendChild(el('div', {
                  html: '<b>扫雷</b><br>版本 4.00.950<br>初级：9 × 9 方格，10 颗地雷<br>' +
                    '<span style="color:#404040">左键翻开方格，右键插旗标记地雷；翻开所有非雷方格即获胜。</span>',
                }));
                dialog({
                  title: '关于扫雷',
                  width: 360,
                  content: box,
                  buttons: [{ label: '确定', value: 'ok', default: true }],
                });
              },
            },
          ],
        },
      ]);

      const stage = el('div', { class: 'mine-stage' });
      const frame = el('div', { class: 'mine-frame bevel-field' });
      const header = el('div', { class: 'mine-header bevel-field' });
      const mineLcd = el('div', { class: 'mine-lcd', 'data-role': 'mine-count', text: pad3(MINE_COUNT), title: '剩余地雷数' });
      const faceBtn = el('button', { type: 'button', class: 'mine-face', 'aria-label': '重新开始', title: '重新开始', dataset: { mood: 'happy' } });
      faceBtn.innerHTML = FACES.happy;
      const timeLcd = el('div', { class: 'mine-lcd', 'data-role': 'timer', text: '000', title: '已用时间（秒）' });
      header.appendChild(mineLcd);
      header.appendChild(faceBtn);
      header.appendChild(timeLcd);
      const board = el('div', { class: 'mine-board', role: 'grid', 'aria-label': '扫雷棋盘' });
      frame.appendChild(header);
      frame.appendChild(board);
      stage.appendChild(frame);
      root.appendChild(menubar);
      root.appendChild(stage);
      win.body.appendChild(root);

      /* ---------- 模型 ---------- */
      function createEmptyCells() {
        cells = [];
        for (let r = 0; r < ROWS; r++) {
          const row = [];
          for (let c = 0; c < COLS; c++) {
            row.push({ mine: false, revealed: false, flagged: false, adjacent: 0, exploded: false, wrongFlag: false });
          }
          cells.push(row);
        }
      }

      function computeAdjacent() {
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const cell = cells[r][c];
            let count = 0;
            if (!cell.mine) {
              forEachNeighbor(r, c, function (rr, cc) {
                if (cells[rr][cc].mine) count++;
              });
            }
            cell.adjacent = count;
          }
        }
      }

      function placeRandomMines(safeR, safeC) {
        const candidates = [];
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
            candidates.push([r, c]);
          }
        }
        /* Fisher–Yates 洗牌后取前 MINE_COUNT 个 */
        for (let i = candidates.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = candidates[i];
          candidates[i] = candidates[j];
          candidates[j] = tmp;
        }
        for (let k = 0; k < MINE_COUNT && k < candidates.length; k++) {
          const pos = candidates[k];
          cells[pos[0]][pos[1]].mine = true;
        }
        computeAdjacent();
      }

      function setFace(mood) {
        face = mood;
        faceBtn.dataset.mood = mood;
        faceBtn.innerHTML = FACES[mood] || FACES.happy;
      }

      function updateLcd() {
        mineLcd.textContent = pad3(MINE_COUNT - flags);
        timeLcd.textContent = pad3(elapsed);
      }

      function stopTimer() {
        if (timerId !== null) {
          window.clearInterval(timerId);
          timerId = null;
        }
      }

      function startTimer() {
        if (timerId !== null) return;
        timerId = window.setInterval(function () {
          if (state !== 'playing') { stopTimer(); return; }
          elapsed = Math.min(999, elapsed + 1);
          timeLcd.textContent = pad3(elapsed);
          if (elapsed >= 999) stopTimer();
        }, 1000);
      }

      function newGame(config) {
        stopTimer();
        createEmptyCells();
        flags = 0;
        started = false;
        elapsed = 0;
        presetMines = false;
        state = 'playing';
        setFace('happy');
        if (config && Array.isArray(config.mines)) {
          const used = new Set();
          let ok = true;
          config.mines.forEach(function (pos) {
            if (!Array.isArray(pos) || pos.length < 2) { ok = false; return; }
            const r = pos[0];
            const c = pos[1];
            if (!inBounds(r, c) || used.has(r + ',' + c)) { ok = false; return; }
            used.add(r + ',' + c);
            cells[r][c].mine = true;
          });
          if (ok && used.size === config.mines.length) {
            presetMines = true;
            computeAdjacent();
          } else {
            createEmptyCells();
          }
        }
        updateLcd();
        render();
      }

      function countRevealedSafe() {
        let total = 0;
        let revealed = 0;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (!cells[r][c].mine) {
              total++;
              if (cells[r][c].revealed) revealed++;
            }
          }
        }
        return { total: total, revealed: revealed };
      }

      function lose(hitR, hitC) {
        state = 'lost';
        stopTimer();
        setFace('dead');
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const cell = cells[r][c];
            if (cell.mine && cell === cells[hitR][hitC]) {
              cell.exploded = true;
              cell.revealed = true;
            } else if (cell.mine && !cell.flagged) {
              cell.revealed = true;
            } else if (!cell.mine && cell.flagged) {
              cell.wrongFlag = true;
            }
          }
        }
        render();
      }

      function winGame() {
        state = 'won';
        stopTimer();
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (cells[r][c].mine && !cells[r][c].flagged) {
              cells[r][c].flagged = true;
              flags++;
            }
          }
        }
        setFace('cool');
        updateLcd();
        render();
      }

      function checkWin() {
        const stat = countRevealedSafe();
        if (stat.revealed === stat.total) {
          winGame();
          return true;
        }
        return false;
      }

      function ensureStarted(firstR, firstC) {
        if (started) return;
        started = true;
        if (!presetMines) placeRandomMines(firstR, firstC);
        startTimer();
      }

      function floodReveal(r0, c0) {
        const stack = [[r0, c0]];
        while (stack.length) {
          const pos = stack.pop();
          const r = pos[0];
          const c = pos[1];
          const cell = cells[r][c];
          if (!cell || cell.revealed || cell.flagged || cell.mine) continue;
          cell.revealed = true;
          if (cell.adjacent === 0) {
            forEachNeighbor(r, c, function (rr, cc) {
              const n = cells[rr][cc];
              if (!n.revealed && !n.flagged && !n.mine) stack.push([rr, cc]);
            });
          }
        }
      }

      function reveal(r, c) {
        if (state !== 'playing') return false;
        const cell = cells[r] && cells[r][c];
        if (!cell || cell.revealed || cell.flagged) return false;
        ensureStarted(r, c);
        if (cell.mine) {
          lose(r, c);
          return true;
        }
        floodReveal(r, c);
        if (!checkWin()) render();
        return true;
      }

      function toggleFlag(r, c) {
        if (state !== 'playing') return false;
        const cell = cells[r] && cells[r][c];
        if (!cell || cell.revealed) return false;
        cell.flagged = !cell.flagged;
        flags += cell.flagged ? 1 : -1;
        updateLcd();
        render();
        return cell.flagged;
      }

      /* ---------- 渲染 ---------- */
      function render() {
        board.innerHTML = '';
        const frag = document.createDocumentFragment();
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const cell = cells[r][c];
            let cls = 'mine-cell';
            let content = '';
            if (cell.revealed) {
              cls += ' revealed';
              if (cell.mine) {
                cls += ' mine';
                if (cell.exploded) cls += ' exploded';
                content = MINE_SVG;
              } else if (cell.adjacent > 0) {
                cls += ' n' + cell.adjacent;
                content = String(cell.adjacent);
              }
            } else if (cell.wrongFlag) {
              cls += ' revealed wrong-flag';
              content = WRONG_FLAG_SVG;
            } else if (cell.flagged) {
              cls += ' flagged';
              content = FLAG_SVG;
            }
            const b = document.createElement('button');
            b.type = 'button';
            b.className = cls;
            b.dataset.row = String(r);
            b.dataset.col = String(c);
            b.setAttribute('role', 'gridcell');
            b.setAttribute('aria-label', '第 ' + (r + 1) + ' 行 第 ' + (c + 1) + ' 列');
            if (content) b.innerHTML = content;
            frag.appendChild(b);
          }
        }
        board.appendChild(frag);
        faceBtn.dataset.mood = face;
      }

      /* ---------- 交互 ---------- */
      board.addEventListener('click', function (e) {
        const btn = e.target.closest ? e.target.closest('.mine-cell') : null;
        if (!btn) return;
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        reveal(r, c);
      });
      board.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        const btn = e.target.closest ? e.target.closest('.mine-cell') : null;
        if (!btn) return;
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        toggleFlag(r, c);
      });
      board.addEventListener('pointerdown', function (e) {
        if (e.button === 0 && state === 'playing') {
          const btn = e.target.closest ? e.target.closest('.mine-cell') : null;
          if (btn && !btn.classList.contains('revealed') && !btn.classList.contains('flagged')) {
            setFace('ooh');
          }
        }
      });
      function onDocPointerUp() {
        if (state === 'playing' && face === 'ooh') setFace('happy');
      }
      document.addEventListener('pointerup', onDocPointerUp);

      faceBtn.addEventListener('click', function () { newGame(); });

      function onKeyDown(e) {
        if (e.key === 'F2') {
          e.preventDefault();
          newGame();
        }
      }
      win.el.addEventListener('keydown', onKeyDown);

      win.onClose = function () {
        stopTimer();
        document.removeEventListener('pointerup', onDocPointerUp);
      };

      newGame();

      return {
        win: win,
        newGame: newGame,
        reset: function () { newGame(); },
        reveal: reveal,
        toggleFlag: toggleFlag,
        getBoard: function () {
          return cells.map(function (row) {
            return row.map(function (cell) {
              return {
                mine: cell.mine, revealed: cell.revealed, flagged: cell.flagged,
                adjacent: cell.adjacent, exploded: cell.exploded, wrongFlag: cell.wrongFlag,
              };
            });
          });
        },
        getState: function () {
          return {
            state: state, flags: flags, minesLeft: MINE_COUNT - flags, elapsed: elapsed,
            started: started, face: face, rows: ROWS, cols: COLS, mines: MINE_COUNT,
          };
        },
        getElapsed: function () { return elapsed; },
        isWon: function () { return state === 'won'; },
        isLost: function () { return state === 'lost'; },
        getMineCount: function () { return MINE_COUNT; },
        stopTimer: stopTimer,
      };
    },
  });
})();