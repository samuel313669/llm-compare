export function makeEmptyMatrix(rows, cols, fill = 0) {
  return Array.from({ length: rows }, () => new Uint8Array(cols).fill(fill));
}

export function cloneMatrix(mat) {
  return mat.map((row) => row.slice());
}