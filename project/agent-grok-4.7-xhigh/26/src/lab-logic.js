(function (root) {
  "use strict";

  const CELL = Object.freeze({ EMPTY: 0, WALL: 1, MUD: 2 });

  function idx(grid, x, y) {
    return y * grid.cols + x;
  }

  function inBounds(grid, x, y) {
    return x >= 0 && y >= 0 && x < grid.cols && y < grid.rows;
  }

  function samePoint(a, b) {
    return !!a && !!b && a.x === b.x && a.y === b.y;
  }

  function isTerminal(grid, x, y) {
    return samePoint(grid.start, { x, y }) || samePoint(grid.end, { x, y });
  }

  function getCell(grid, x, y) {
    if (!inBounds(grid, x, y)) return CELL.WALL;
    return grid.cells[idx(grid, x, y)];
  }

  function isWalkable(grid, x, y) {
    return inBounds(grid, x, y) && getCell(grid, x, y) !== CELL.WALL;
  }

  function hitTerminal(grid, x, y) {
    if (samePoint(grid.start, { x, y })) return "start";
    if (samePoint(grid.end, { x, y })) return "end";
    return null;
  }

  function paintBrush(grid, x, y, brush) {
    if (!inBounds(grid, x, y)) return false;
    if (isTerminal(grid, x, y)) return false;
    if (brush === "wall") grid.cells[idx(grid, x, y)] = CELL.WALL;
    else if (brush === "mud") grid.cells[idx(grid, x, y)] = CELL.MUD;
    else if (brush === "erase") grid.cells[idx(grid, x, y)] = CELL.EMPTY;
    else return false;
    return true;
  }

  function moveTerminal(grid, which, x, y) {
    if (!isWalkable(grid, x, y)) return false;
    if (which === "start") {
      if (samePoint(grid.end, { x, y })) return false;
      grid.start = { x, y };
      return true;
    }
    if (which === "end") {
      if (samePoint(grid.start, { x, y })) return false;
      grid.end = { x, y };
      return true;
    }
    return false;
  }

  function applyMazeStep(grid, step) {
    if (!step || !inBounds(grid, step.x, step.y)) return;
    if (step.type === "wall") grid.cells[idx(grid, step.x, step.y)] = CELL.WALL;
    else if (step.type === "carve" || step.type === "erase") grid.cells[idx(grid, step.x, step.y)] = CELL.EMPTY;
    else if (step.type === "mud") grid.cells[idx(grid, step.x, step.y)] = CELL.MUD;
    else if (step.type === "start") {
      grid.start = { x: step.x, y: step.y };
      grid.cells[idx(grid, step.x, step.y)] = CELL.EMPTY;
    } else if (step.type === "end") {
      grid.end = { x: step.x, y: step.y };
      grid.cells[idx(grid, step.x, step.y)] = CELL.EMPTY;
    }
  }

  function resetGrid(grid) {
    grid.cells.fill(CELL.EMPTY);
    grid.start = { x: 1, y: Math.floor(grid.rows / 2) };
    grid.end = { x: grid.cols - 2, y: Math.floor(grid.rows / 2) };
  }

  function cloneGrid(grid) {
    return {
      cols: grid.cols,
      rows: grid.rows,
      cells: new Uint8Array(grid.cells),
      start: { x: grid.start.x, y: grid.start.y },
      end: { x: grid.end.x, y: grid.end.y },
    };
  }

  function createSearchPlayer(result) {
    return {
      result,
      index: 0,
      open: new Set(),
      closed: new Set(),
      done: false,
    };
  }

  function key(x, y) {
    return x + "," + y;
  }

  function advancePlayer(player, count) {
    const events = player.result.events || [];
    let applied = 0;
    while (applied < count && player.index < events.length) {
      const event = events[player.index++];
      const k = key(event.x, event.y);
      if (event.type === "open") {
        if (!player.closed.has(k)) player.open.add(k);
      } else if (event.type === "close") {
        player.open.delete(k);
        player.closed.add(k);
      }
      applied += 1;
    }
    if (player.index >= events.length) player.done = true;
    return player;
  }

  function finishPlayer(player) {
    return advancePlayer(player, (player.result.events || []).length);
  }

  function playerSnapshot(player) {
    return {
      open: Array.from(player.open),
      closed: Array.from(player.closed),
      done: player.done,
      path: player.done && player.result.found ? player.result.path : [],
      found: player.done ? player.result.found : false,
    };
  }

  function stepsPerTick(speed) {
    const s = Math.max(1, Math.min(100, Number(speed) || 1));
    if (s >= 98) return 800;
    if (s >= 90) return 80;
    if (s >= 75) return 24;
    if (s >= 55) return 8;
    if (s >= 35) return 3;
    return 1;
  }

  function tickIntervalMs(speed) {
    const s = Math.max(1, Math.min(100, Number(speed) || 1));
    if (s >= 75) return 16;
    if (s >= 40) return 24;
    return 48;
  }

  function speedLabel(speed) {
    const s = Math.max(1, Math.min(100, Number(speed) || 1));
    if (s >= 85) return "极速展示";
    if (s >= 45) return "标准";
    return "慢速教学";
  }

  function formatCost(cost) {
    if (!Number.isFinite(cost)) return "—";
    return (Math.round(cost * 100) / 100).toString();
  }

  function usesHeuristic(algorithm) {
    return algorithm === "astar" || algorithm === "greedy";
  }

  function shouldInstantRecompute(status) {
    return status === "done";
  }

  root.LabLogic = {
    CELL,
    hitTerminal,
    paintBrush,
    moveTerminal,
    applyMazeStep,
    resetGrid,
    cloneGrid,
    createSearchPlayer,
    advancePlayer,
    finishPlayer,
    playerSnapshot,
    stepsPerTick,
    tickIntervalMs,
    speedLabel,
    formatCost,
    usesHeuristic,
    shouldInstantRecompute,
    isWalkable,
    getCell,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
