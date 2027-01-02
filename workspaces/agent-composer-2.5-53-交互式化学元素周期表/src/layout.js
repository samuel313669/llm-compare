/**
 * IUPAC 18-column periodic table grid (0-based row/col).
 * Main block: periods 1–7; separate rows for lanthanides (57–71) and actinides (89–103).
 */
const MAIN = new Map();

function set(z, row, col) {
  MAIN.set(z, { row, col, block: 'main' });
}

// Period 1
set(1, 0, 0);
set(2, 0, 17);
// Period 2
[3, 4].forEach((z, i) => set(z, 1, i));
[5, 6, 7, 8, 9, 10].forEach((z, i) => set(z, 1, 12 + i));
// Period 3
[11, 12].forEach((z, i) => set(z, 2, i));
[13, 14, 15, 16, 17, 18].forEach((z, i) => set(z, 2, 12 + i));
// Periods 4–5 (full 18 columns)
for (let col = 0; col < 18; col++) {
  set(19 + col, 3, col);
  set(37 + col, 4, col);
}
// Period 6: Cs, Ba, La placeholder, Hf..Rn
set(55, 5, 0);
set(56, 5, 1);
set(57, 5, 2);
for (let col = 3; col < 18; col++) set(72 + (col - 3), 5, col);
// Period 7: Fr, Ra, Ac placeholder, Rf..Og
set(87, 6, 0);
set(88, 6, 1);
set(89, 6, 2);
for (let col = 3; col < 18; col++) set(104 + (col - 3), 6, col);

const F_BLOCK = new Map();
for (let i = 0; i < 15; i++) {
  F_BLOCK.set(58 + i, { row: 8, col: 3 + i, block: 'lanthanide' });
  F_BLOCK.set(90 + i, { row: 9, col: 3 + i, block: 'actinide' });
}

/** @returns {{ row: number, col: number, block: 'main'|'lanthanide'|'actinide' } | null} */
export function getGridPosition(z) {
  if (MAIN.has(z)) return { ...MAIN.get(z) };
  if (F_BLOCK.has(z)) return { ...F_BLOCK.get(z) };
  return null;
}

export function gridDimensions() {
  return { rows: 10, cols: 18 };
}

/** All Z with positions (118 elements). */
export function allGridCells() {
  const cells = [];
  for (let z = 1; z <= 118; z++) {
    const pos = getGridPosition(z);
    if (!pos) throw new Error(`Missing grid for Z=${z}`);
    cells.push({ z, ...pos });
  }
  return cells;
}