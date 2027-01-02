(function (W) {
  "use strict";

  var DIFFICULTIES = {
    beginner: {
      id: "beginner",
      label: "初级 (9×9)",
      rows: 9,
      cols: 9,
      mines: 10,
      cellSize: 24,
      winWidth: 244,
      winHeight: 334,
    },
    intermediate: {
      id: "intermediate",
      label: "中级 (16×16)",
      rows: 16,
      cols: 16,
      mines: 40,
      cellSize: 22,
      winWidth: 382,
      winHeight: 476,
    },
  };

  var FACE_SVGS = {
    smile:
      '<svg viewBox="0 0 18 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="5" y="1" width="8" height="1" fill="#000"/>' +
      '<rect x="3" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="2" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="1" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="16" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="2" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="3" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="5" y="16" width="8" height="1" fill="#000"/>' +
      '<rect x="5" y="2" width="8" height="14" fill="#ffff00"/>' +
      '<rect x="3" y="3" width="12" height="12" fill="#ffff00"/>' +
      '<rect x="2" y="5" width="14" height="8" fill="#ffff00"/>' +
      '<rect x="5" y="6" width="2" height="2" fill="#000"/>' +
      '<rect x="11" y="6" width="2" height="2" fill="#000"/>' +
      '<rect x="5" y="11" width="1" height="1" fill="#000"/>' +
      '<rect x="12" y="11" width="1" height="1" fill="#000"/>' +
      '<rect x="6" y="12" width="6" height="1" fill="#000"/>' +
      "</svg>",
    wow:
      '<svg viewBox="0 0 18 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="5" y="1" width="8" height="1" fill="#000"/>' +
      '<rect x="3" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="2" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="1" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="16" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="2" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="3" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="5" y="16" width="8" height="1" fill="#000"/>' +
      '<rect x="5" y="2" width="8" height="14" fill="#ffff00"/>' +
      '<rect x="3" y="3" width="12" height="12" fill="#ffff00"/>' +
      '<rect x="2" y="5" width="14" height="8" fill="#ffff00"/>' +
      '<rect x="5" y="5" width="2" height="2" fill="#000"/>' +
      '<rect x="11" y="5" width="2" height="2" fill="#000"/>' +
      '<rect x="8" y="10" width="2" height="1" fill="#000"/>' +
      '<rect x="7" y="11" width="1" height="2" fill="#000"/>' +
      '<rect x="10" y="11" width="1" height="2" fill="#000"/>' +
      '<rect x="8" y="13" width="2" height="1" fill="#000"/>' +
      "</svg>",
    cool:
      '<svg viewBox="0 0 18 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="5" y="1" width="8" height="1" fill="#000"/>' +
      '<rect x="3" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="2" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="1" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="16" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="2" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="3" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="5" y="16" width="8" height="1" fill="#000"/>' +
      '<rect x="5" y="2" width="8" height="14" fill="#ffff00"/>' +
      '<rect x="3" y="3" width="12" height="12" fill="#ffff00"/>' +
      '<rect x="2" y="5" width="14" height="8" fill="#ffff00"/>' +
      '<rect x="2" y="6" width="14" height="1" fill="#000"/>' +
      '<rect x="4" y="6" width="4" height="3" fill="#000"/>' +
      '<rect x="10" y="6" width="4" height="3" fill="#000"/>' +
      '<rect x="5" y="7" width="1" height="1" fill="#808080"/>' +
      '<rect x="11" y="7" width="1" height="1" fill="#808080"/>' +
      '<rect x="5" y="11" width="1" height="1" fill="#000"/>' +
      '<rect x="12" y="11" width="1" height="1" fill="#000"/>' +
      '<rect x="6" y="12" width="6" height="1" fill="#000"/>' +
      "</svg>",
    dead:
      '<svg viewBox="0 0 18 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="5" y="1" width="8" height="1" fill="#000"/>' +
      '<rect x="3" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="2" width="2" height="1" fill="#000"/>' +
      '<rect x="2" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="3" width="1" height="2" fill="#000"/>' +
      '<rect x="1" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="16" y="5" width="1" height="8" fill="#000"/>' +
      '<rect x="2" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="15" y="13" width="1" height="2" fill="#000"/>' +
      '<rect x="3" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="13" y="15" width="2" height="1" fill="#000"/>' +
      '<rect x="5" y="16" width="8" height="1" fill="#000"/>' +
      '<rect x="5" y="2" width="8" height="14" fill="#ffff00"/>' +
      '<rect x="3" y="3" width="12" height="12" fill="#ffff00"/>' +
      '<rect x="2" y="5" width="14" height="8" fill="#ffff00"/>' +
      '<rect x="4" y="5" width="1" height="1" fill="#000"/>' +
      '<rect x="6" y="5" width="1" height="1" fill="#000"/>' +
      '<rect x="5" y="6" width="1" height="1" fill="#000"/>' +
      '<rect x="4" y="7" width="1" height="1" fill="#000"/>' +
      '<rect x="6" y="7" width="1" height="1" fill="#000"/>' +
      '<rect x="11" y="5" width="1" height="1" fill="#000"/>' +
      '<rect x="13" y="5" width="1" height="1" fill="#000"/>' +
      '<rect x="12" y="6" width="1" height="1" fill="#000"/>' +
      '<rect x="11" y="7" width="1" height="1" fill="#000"/>' +
      '<rect x="13" y="7" width="1" height="1" fill="#000"/>' +
      '<rect x="6" y="11" width="6" height="1" fill="#000"/>' +
      '<rect x="5" y="12" width="1" height="1" fill="#000"/>' +
      '<rect x="12" y="12" width="1" height="1" fill="#000"/>' +
      "</svg>",
  };

  var FLAG_SVG =
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="7" y="2" width="2" height="2" fill="#ff0000"/>' +
    '<rect x="5" y="3" width="4" height="3" fill="#ff0000"/>' +
    '<rect x="3" y="4" width="6" height="2" fill="#ff0000"/>' +
    '<rect x="5" y="6" width="4" height="1" fill="#ff0000"/>' +
    '<rect x="8" y="2" width="1" height="10" fill="#000"/>' +
    '<rect x="5" y="11" width="7" height="1" fill="#000"/>' +
    '<rect x="3" y="12" width="10" height="2" fill="#000"/>' +
    "</svg>";

  var MINE_SVG =
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="7" y="1" width="2" height="14" fill="#000"/>' +
    '<rect x="1" y="7" width="14" height="2" fill="#000"/>' +
    '<rect x="3" y="3" width="2" height="2" fill="#000"/>' +
    '<rect x="11" y="3" width="2" height="2" fill="#000"/>' +
    '<rect x="3" y="11" width="2" height="2" fill="#000"/>' +
    '<rect x="11" y="11" width="2" height="2" fill="#000"/>' +
    '<rect x="4" y="5" width="8" height="6" fill="#000"/>' +
    '<rect x="5" y="4" width="6" height="8" fill="#000"/>' +
    '<rect x="6" y="6" width="2" height="2" fill="#fff"/>' +
    "</svg>";

  var WRONG_FLAG_SVG =
    '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="7" y="1" width="2" height="14" fill="#000"/>' +
    '<rect x="1" y="7" width="14" height="2" fill="#000"/>' +
    '<rect x="3" y="3" width="2" height="2" fill="#000"/>' +
    '<rect x="11" y="3" width="2" height="2" fill="#000"/>' +
    '<rect x="3" y="11" width="2" height="2" fill="#000"/>' +
    '<rect x="11" y="11" width="2" height="2" fill="#000"/>' +
    '<rect x="4" y="5" width="8" height="6" fill="#000"/>' +
    '<rect x="5" y="4" width="6" height="8" fill="#000"/>' +
    '<rect x="6" y="6" width="2" height="2" fill="#fff"/>' +
    '<path d="M2 2 L14 14 M14 2 L2 14" stroke="#ff0000" stroke-width="2"/>' +
    "</svg>";

  function formatLed(value) {
    var num = Math.max(-99, Math.min(999, Math.round(value)));
    if (num < 0) {
      var abs = String(Math.abs(num));
      return "-" + (abs.length < 2 ? "0" + abs : abs);
    }
    var s = String(num);
    while (s.length < 3) s = "0" + s;
    return s;
  }

  function createLedDisplay(role, initialText) {
    var wrap = document.createElement("div");
    wrap.className = "w95-mine-led";

    var bg = document.createElement("span");
    bg.className = "w95-mine-led-bg";
    bg.setAttribute("aria-hidden", "true");
    bg.textContent = "888";

    var val = document.createElement("span");
    val.className = "w95-mine-led-value";
    val.dataset.role = role;
    val.textContent = initialText;

    wrap.appendChild(bg);
    wrap.appendChild(val);
    return { wrap: wrap, valEl: val };
  }

  function launch(ctx) {
    var currentDiff = DIFFICULTIES.beginner;
    var rows = currentDiff.rows;
    var cols = currentDiff.cols;
    var mineCount = currentDiff.mines;

    var status = "idle";
    var face = "smile";
    var elapsed = 0;
    var timerId = null;
    var minesPlaced = false;
    var revealedCount = 0;
    var flaggedCount = 0;
    var pointerDownOnBoard = false;
    var depressedEl = null;

    var grid = [];
    var cellEls = [];

    function stopTimer() {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function startTimer() {
      stopTimer();
      timerId = setInterval(function () {
        if (status !== "playing") {
          stopTimer();
          return;
        }
        if (elapsed < 999) {
          elapsed += 1;
          timerLed.valEl.textContent = formatLed(elapsed);
        } else {
          stopTimer();
        }
      }, 1000);
    }

    function syncFace(nextFace) {
      face = nextFace;
      shell.dataset.face = face;
      boardEl.dataset.face = face;
      smileyBtn.dataset.face = face;
      smileyBtn.innerHTML = FACE_SVGS[face] || FACE_SVGS.smile;
    }

    function syncStatus(nextStatus) {
      status = nextStatus;
      shell.dataset.gameStatus = status;
      boardEl.dataset.gameStatus = status;
    }

    function syncMineCounter() {
      mineLed.valEl.textContent = formatLed(mineCount - flaggedCount);
    }

    function clearDepressed() {
      if (depressedEl) {
        depressedEl.classList.remove("is-depressed");
        depressedEl = null;
      }
    }

    function inBounds(r, c) {
      return r >= 0 && r < rows && c >= 0 && c < cols;
    }

    function forEachNeighbor(r, c, fn) {
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          var nr = r + dr;
          var nc = c + dc;
          if (inBounds(nr, nc)) fn(nr, nc);
        }
      }
    }

    function placeMines(safeRow, safeCol) {
      var candidates = [];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (r === safeRow && c === safeCol) continue;
          candidates.push([r, c]);
        }
      }
      for (var i = candidates.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }
      for (var k = 0; k < mineCount && k < candidates.length; k++) {
        var pos = candidates[k];
        grid[pos[0]][pos[1]].mine = true;
      }
      for (var rr = 0; rr < rows; rr++) {
        for (var cc = 0; cc < cols; cc++) {
          if (grid[rr][cc].mine) {
            grid[rr][cc].adj = -1;
            continue;
          }
          var count = 0;
          forEachNeighbor(rr, cc, function (nr, nc) {
            if (grid[nr][nc].mine) count += 1;
          });
          grid[rr][cc].adj = count;
        }
      }
      minesPlaced = true;
    }

    function renderCellRevealed(r, c) {
      var cell = grid[r][c];
      var el = cellEls[r][c];
      el.dataset.state = "revealed";
      el.classList.remove("is-depressed");
      for (var n = 1; n <= 8; n++) {
        el.classList.remove("w95-mine-n" + n);
      }
      if (cell.adj > 0) {
        el.textContent = String(cell.adj);
        el.classList.add("w95-mine-n" + cell.adj);
        el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，周围 " + cell.adj + " 个雷");
      } else {
        el.textContent = "";
        el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，空白");
      }
    }

    function triggerLoss(hitRow, hitCol) {
      stopTimer();
      clearDepressed();
      pointerDownOnBoard = false;
      syncStatus("lost");
      syncFace("dead");

      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var cell = grid[r][c];
          var el = cellEls[r][c];
          if (r === hitRow && c === hitCol) {
            el.dataset.state = "mine-hit";
            el.innerHTML = MINE_SVG;
            el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，踩到地雷");
          } else if (cell.mine && !cell.flagged) {
            el.dataset.state = "mine";
            el.innerHTML = MINE_SVG;
            el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，地雷");
          } else if (!cell.mine && cell.flagged) {
            el.dataset.state = "wrong-flag";
            el.innerHTML = WRONG_FLAG_SVG;
            el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，标错旗帜");
          }
        }
      }
    }

    function checkWin() {
      var safeTotal = rows * cols - mineCount;
      if (revealedCount < safeTotal || status === "won" || status === "lost") return;

      stopTimer();
      clearDepressed();
      pointerDownOnBoard = false;
      syncStatus("won");
      syncFace("cool");

      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var cell = grid[r][c];
          if (cell.mine && !cell.flagged) {
            cell.flagged = true;
            var el = cellEls[r][c];
            el.dataset.state = "flagged";
            el.innerHTML = FLAG_SVG;
            el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，已标旗");
          }
        }
      }
      flaggedCount = mineCount;
      syncMineCounter();
    }

    function revealFrom(startRow, startCol) {
      if (status === "won" || status === "lost") return;
      if (!inBounds(startRow, startCol)) return;

      var startCell = grid[startRow][startCol];
      if (startCell.revealed || startCell.flagged) return;

      if (!minesPlaced) {
        placeMines(startRow, startCol);
        syncStatus("playing");
        startTimer();
      }

      if (startCell.mine) {
        triggerLoss(startRow, startCol);
        return;
      }

      var queue = [[startRow, startCol]];
      var head = 0;
      while (head < queue.length) {
        var cur = queue[head++];
        var r = cur[0];
        var c = cur[1];
        var cell = grid[r][c];
        if (cell.revealed || cell.flagged || cell.mine) continue;

        cell.revealed = true;
        revealedCount += 1;
        renderCellRevealed(r, c);

        if (cell.adj === 0) {
          forEachNeighbor(r, c, function (nr, nc) {
            var nb = grid[nr][nc];
            if (!nb.revealed && !nb.flagged && !nb.mine) {
              queue.push([nr, nc]);
            }
          });
        }
      }

      checkWin();
    }

    function toggleFlag(r, c) {
      if (status === "won" || status === "lost") return;
      if (!inBounds(r, c)) return;
      var cell = grid[r][c];
      if (cell.revealed) return;

      var el = cellEls[r][c];
      if (cell.flagged) {
        cell.flagged = false;
        flaggedCount -= 1;
        el.dataset.state = "hidden";
        el.innerHTML = "";
        el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，未翻开");
      } else {
        cell.flagged = true;
        flaggedCount += 1;
        el.dataset.state = "flagged";
        el.innerHTML = FLAG_SVG;
        el.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，已标旗");
      }
      syncMineCounter();
    }

    function chordReveal(r, c) {
      if (status !== "playing") return;
      if (!inBounds(r, c)) return;
      var cell = grid[r][c];
      if (!cell.revealed || cell.adj <= 0) return;

      var adjFlags = 0;
      var hiddenNeighbors = [];
      forEachNeighbor(r, c, function (nr, nc) {
        var nb = grid[nr][nc];
        if (nb.flagged) adjFlags += 1;
        else if (!nb.revealed) hiddenNeighbors.push([nr, nc]);
      });

      if (adjFlags !== cell.adj) return;

      for (var i = 0; i < hiddenNeighbors.length; i++) {
        if (status !== "playing") break;
        revealFrom(hiddenNeighbors[i][0], hiddenNeighbors[i][1]);
      }
    }

    function buildBoard() {
      grid = [];
      cellEls = [];
      boardEl.innerHTML = "";
      boardEl.dataset.difficulty = currentDiff.id;
      boardEl.style.setProperty("--w95-mine-cell-size", currentDiff.cellSize + "px");
      boardEl.style.gridTemplateColumns = "repeat(" + cols + ", " + currentDiff.cellSize + "px)";
      boardEl.style.gridTemplateRows = "repeat(" + rows + ", " + currentDiff.cellSize + "px)";

      var frag = document.createDocumentFragment();
      for (var r = 0; r < rows; r++) {
        var rowData = [];
        var rowEls = [];
        for (var c = 0; c < cols; c++) {
          rowData.push({ mine: false, adj: 0, revealed: false, flagged: false });

          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "w95-mine-cell";
          btn.dataset.row = String(r);
          btn.dataset.col = String(c);
          btn.dataset.state = "hidden";
          btn.setAttribute("aria-label", "行 " + (r + 1) + " 列 " + (c + 1) + "，未翻开");
          rowEls.push(btn);
          frag.appendChild(btn);
        }
        grid.push(rowData);
        cellEls.push(rowEls);
      }
      boardEl.appendChild(frag);
    }

    function resetGame() {
      stopTimer();
      clearDepressed();
      pointerDownOnBoard = false;
      rows = currentDiff.rows;
      cols = currentDiff.cols;
      mineCount = currentDiff.mines;
      elapsed = 0;
      minesPlaced = false;
      revealedCount = 0;
      flaggedCount = 0;

      syncStatus("idle");
      syncFace("smile");
      syncMineCounter();
      timerLed.valEl.textContent = formatLed(0);
      buildBoard();
    }

    function setDifficulty(diffId) {
      var next = DIFFICULTIES[diffId];
      if (!next) return;
      currentDiff = next;
      ctx.resizeTo(currentDiff.winWidth, currentDiff.winHeight);
      resetGame();
    }

    function showHelp() {
      W.dialogs.alert(
        "扫雷玩法说明：\n" +
          "• 左键点击：翻开格子（首次点击保证安全，空白区域自动连片展开）。\n" +
          "• 右键点击：插红旗标记 / 取消标记怀疑有地雷的格子。\n" +
          "• 双击已翻开的数字：当周围标旗数等于该数字时，自动翻开其余未标旗邻格。\n" +
          "• 点击上方黄色笑脸或按 F2：重新开局。\n" +
          "• 翻开所有非地雷格子即可获胜！",
        "扫雷 - 玩法说明",
        "info"
      );
    }

    // Build menu bar
    var menuBar = W.wm.createMenuBar([
      {
        label: "游戏(G)",
        items: function () {
          return [
            { label: "开局 (N)", shortcut: "F2", onClick: resetGame },
            { sep: true },
            {
              label: "初级 (9×9)",
              checked: currentDiff.id === "beginner",
              onClick: function () {
                setDifficulty("beginner");
              },
            },
            {
              label: "中级 (16×16)",
              checked: currentDiff.id === "intermediate",
              onClick: function () {
                setDifficulty("intermediate");
              },
            },
            { sep: true },
            {
              label: "退出",
              onClick: function () {
                ctx.close();
              },
            },
          ];
        },
      },
      {
        label: "帮助(H)",
        items: [
          { label: "玩法说明", onClick: showHelp },
        ],
      },
    ]);

    // Build game shell
    var shell = document.createElement("div");
    shell.className = "w95-mine-shell";

    var frame = document.createElement("div");
    frame.className = "w95-mine-frame";

    var hud = document.createElement("div");
    hud.className = "w95-mine-hud bevel-inset";

    var mineLed = createLedDisplay("mine-counter", formatLed(mineCount));
    var timerLed = createLedDisplay("timer", formatLed(0));

    var smileyBtn = document.createElement("button");
    smileyBtn.type = "button";
    smileyBtn.className = "w95-mine-smiley";
    smileyBtn.dataset.role = "smiley-btn";
    smileyBtn.title = "重新开局 (F2)";
    smileyBtn.setAttribute("aria-label", "重新开局");

    hud.appendChild(mineLed.wrap);
    hud.appendChild(smileyBtn);
    hud.appendChild(timerLed.wrap);

    var boardEl = document.createElement("div");
    boardEl.className = "w95-mine-board bevel-inset";
    boardEl.dataset.role = "mine-board";

    frame.appendChild(hud);
    frame.appendChild(boardEl);
    shell.appendChild(frame);

    ctx.body.appendChild(menuBar);
    ctx.body.appendChild(shell);

    // Event handlers
    function getCellFromEvent(e) {
      var target = e.target.closest(".w95-mine-cell");
      if (!target || !boardEl.contains(target)) return null;
      return {
        el: target,
        r: parseInt(target.dataset.row, 10),
        c: parseInt(target.dataset.col, 10),
      };
    }

    function onDocumentMouseUp() {
      if (!pointerDownOnBoard) return;
      pointerDownOnBoard = false;
      clearDepressed();
      if (status === "idle" || status === "playing") {
        syncFace("smile");
      }
    }

    smileyBtn.addEventListener("click", function () {
      resetGame();
    });

    boardEl.addEventListener("contextmenu", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var info = getCellFromEvent(e);
      if (!info) return;
      toggleFlag(info.r, info.c);
    });

    boardEl.addEventListener("mousedown", function (e) {
      if (e.button !== 0) return;
      if (status === "won" || status === "lost") return;
      var info = getCellFromEvent(e);
      if (!info) return;
      pointerDownOnBoard = true;
      syncFace("wow");
      var cell = grid[info.r][info.c];
      if (!cell.revealed && !cell.flagged) {
        clearDepressed();
        depressedEl = info.el;
        depressedEl.classList.add("is-depressed");
      }
    });

    boardEl.addEventListener("mousemove", function (e) {
      if (!pointerDownOnBoard) return;
      if (status === "won" || status === "lost") return;
      var info = getCellFromEvent(e);
      clearDepressed();
      if (info) {
        var cell = grid[info.r][info.c];
        if (!cell.revealed && !cell.flagged) {
          depressedEl = info.el;
          depressedEl.classList.add("is-depressed");
        }
      }
    });

    boardEl.addEventListener("mouseleave", function () {
      clearDepressed();
    });

    boardEl.addEventListener("click", function (e) {
      if (e.button !== 0) return;
      var info = getCellFromEvent(e);
      if (!info) return;
      revealFrom(info.r, info.c);
    });

    boardEl.addEventListener("dblclick", function (e) {
      if (e.button !== 0) return;
      var info = getCellFromEvent(e);
      if (!info) return;
      chordReveal(info.r, info.c);
    });

    document.addEventListener("mouseup", onDocumentMouseUp);

    ctx.setOnKeyDown(function (e) {
      if (e.key === "F2") {
        e.preventDefault();
        resetGame();
      }
    });

    ctx.setOnClose(function () {
      stopTimer();
      document.removeEventListener("mouseup", onDocumentMouseUp);
      return true;
    });

    resetGame();
  }

  W.registerApp({
    id: "minesweeper",
    title: "扫雷",
    icon: "minesweeper",
    width: 244,
    height: 334,
    minWidth: 244,
    minHeight: 334,
    resizable: false,
    singleton: true,
    launch: launch,
  });
})(window.Win95 = window.Win95 || {});
