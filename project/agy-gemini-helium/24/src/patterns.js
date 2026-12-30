(function (global) {
  'use strict';

  /**
   * Convert ASCII pattern lines into normalized [dx, dy] cell coordinates
   * shifted so minX = 0 and minY = 0.
   *
   * @param {string[] | string} lines
   * @returns {Array<[number, number]>}
   */
  function asciiToCells(lines) {
    const rows = Array.isArray(lines) ? lines : String(lines).split(/\r?\n/);
    const raw = [];
    let minX = Infinity;
    let minY = Infinity;

    for (let y = 0; y < rows.length; y += 1) {
      const row = rows[y];
      for (let x = 0; x < row.length; x += 1) {
        const ch = row[x];
        if (ch === 'O' || ch === 'o' || ch === '#' || ch === '*' || ch === '1') {
          raw.push([x, y]);
          if (x < minX) minX = x;
          if (y < minY) minY = y;
        }
      }
    }

    if (raw.length === 0) {
      return [];
    }

    return raw.map(function (pair) {
      return [pair[0] - minX, pair[1] - minY];
    });
  }

  /**
   * Compute bounding box dimensions for normalized coordinates.
   *
   * @param {Array<[number, number]>} cells
   * @returns {{ width: number, height: number }}
   */
  function measureBounds(cells) {
    if (cells.length === 0) {
      return { width: 0, height: 0 };
    }
    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < cells.length; i += 1) {
      const x = cells[i][0];
      const y = cells[i][1];
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    return { width: maxX + 1, height: maxY + 1 };
  }

  /**
   * Rotate cells clockwise by quarterTurns * 90 degrees (screen coordinates: +x right, +y down),
   * normalized so minX = 0 and minY = 0.
   *
   * @param {Array<[number, number]>} cells
   * @param {number} [quarterTurns=0]
   * @returns {{ cells: Array<[number, number]>, width: number, height: number }}
   */
  function rotateCells(cells, quarterTurns) {
    const turns = (((quarterTurns || 0) % 4) + 4) % 4;
    if (!Array.isArray(cells) || cells.length === 0) {
      return { cells: [], width: 0, height: 0 };
    }

    let minX = Infinity;
    let minY = Infinity;
    const rotated = new Array(cells.length);

    for (let i = 0; i < cells.length; i += 1) {
      const x = cells[i][0];
      const y = cells[i][1];
      let nx = x;
      let ny = y;

      if (turns === 1) {
        nx = -y;
        ny = x;
      } else if (turns === 2) {
        nx = -x;
        ny = -y;
      } else if (turns === 3) {
        nx = y;
        ny = -x;
      }

      rotated[i] = [nx, ny];
      if (nx < minX) minX = nx;
      if (ny < minY) minY = ny;
    }

    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < rotated.length; i += 1) {
      const nx = rotated[i][0] - minX;
      const ny = rotated[i][1] - minY;
      rotated[i][0] = nx;
      rotated[i][1] = ny;
      if (nx > maxX) maxX = nx;
      if (ny > maxY) maxY = ny;
    }

    return {
      cells: rotated,
      width: maxX + 1,
      height: maxY + 1,
    };
  }

  /**
   * Build a canonical pattern metadata entry from ASCII lines.
   */
  function createPattern(spec) {
    const cells = asciiToCells(spec.ascii);
    const bounds = measureBounds(cells);
    return {
      id: spec.id,
      name: spec.name,
      enName: spec.enName,
      category: spec.category,
      period: spec.period,
      width: bounds.width,
      height: bounds.height,
      population: cells.length,
      description: spec.description,
      cells: cells,
    };
  }

  const PATTERNS = [
    createPattern({
      id: 'glider',
      name: '滑翔机',
      enName: 'Glider',
      category: 'spaceship',
      period: 4,
      description: '最经典的最小飞船，每 4 代向右下斜移 (+1, +1)。',
      ascii: [
        '.O.',
        '..O',
        'OOO',
      ],
    }),
    createPattern({
      id: 'gosper_glider_gun',
      name: '高斯帕滑翔机枪',
      enName: 'Gosper Glider Gun',
      category: 'gun',
      period: 30,
      description: '首个被发现的有限增长结构，每 30 代向右下方持续发射一架滑翔机。',
      ascii: [
        '........................O...........',
        '......................O.O...........',
        '............OO......OO............OO',
        '...........O...O....OO............OO',
        'OO........O.....O...OO..............',
        'OO........O...O.OO....O.O...........',
        '..........O.....O.......O...........',
        '...........O...O....................',
        '............OO......................',
      ],
    }),
    createPattern({
      id: 'pulsar',
      name: '脉冲星',
      enName: 'Pulsar',
      category: 'oscillator',
      period: 3,
      description: '高度对称的三周期振荡器，如呼吸般有节奏地扩展与收缩。',
      ascii: [
        '..OOO...OOO..',
        '.............',
        'O....O.O....O',
        'O....O.O....O',
        'O....O.O....O',
        '..OOO...OOO..',
        '.............',
        '..OOO...OOO..',
        'O....O.O....O',
        'O....O.O....O',
        'O....O.O....O',
        '.............',
        '..OOO...OOO..',
      ],
    }),
    createPattern({
      id: 'lwss',
      name: '轻型飞船',
      enName: 'LWSS',
      category: 'spaceship',
      period: 4,
      description: '最轻的正交飞船，每 4 代水平向左平移 (-2, 0)。',
      ascii: [
        '.O..O',
        'O....',
        'O...O',
        'OOOO.',
      ],
    }),
    createPattern({
      id: 'r_pentomino',
      name: 'R-五格骨牌',
      enName: 'R-pentomino',
      category: 'methuselah',
      period: null,
      description: '仅 5 个活细胞的经典玛土撒拉图案，演化 1103 代后才趋于稳定。',
      ascii: [
        '.OO',
        'OO.',
        '.O.',
      ],
    }),
  ];

  /**
   * Look up a pattern by its id.
   *
   * @param {string} id
   * @returns {object | null}
   */
  function getById(id) {
    for (let i = 0; i < PATTERNS.length; i += 1) {
      if (PATTERNS[i].id === id) {
        return PATTERNS[i];
      }
    }
    return null;
  }

  /**
   * Return a copy of the pattern rotated clockwise by quarterTurns * 90 degrees.
   *
   * @param {string | object} patternOrId
   * @param {number} [quarterTurns=0]
   * @returns {object | null}
   */
  function getTransformed(patternOrId, quarterTurns) {
    const turns = (((quarterTurns === undefined ? 0 : quarterTurns) % 4) + 4) % 4;
    const pattern = typeof patternOrId === 'string' ? getById(patternOrId) : patternOrId;
    if (!pattern) {
      return null;
    }

    const rotated = rotateCells(pattern.cells, turns);
    return Object.assign({}, pattern, {
      cells: rotated.cells,
      width: rotated.width,
      height: rotated.height,
      quarterTurns: turns,
    });
  }

  const api = {
    PATTERNS: PATTERNS,
    getById: getById,
    asciiToCells: asciiToCells,
    rotateCells: rotateCells,
    getTransformed: getTransformed,
  };

  if (typeof global !== 'undefined') {
    global.LifePatterns = api;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
