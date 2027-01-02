export const COLS = 45;
export const ROWS = 25;

export const CELL_EMPTY = 0;
export const CELL_WALL = 1;
export const CELL_MUD = 2;

export const COST_NORMAL = 1;
export const COST_MUD = 5;
export const COST_WALL = Infinity;

export const ALGORITHMS = {
  ASTAR: 'astar',
  DIJKSTRA: 'dijkstra',
  BFS: 'bfs',
  DFS: 'dfs',
  GREEDY: 'greedy',
};

export const HEURISTICS = {
  MANHATTAN: 'manhattan',
  EUCLIDEAN: 'euclidean',
};