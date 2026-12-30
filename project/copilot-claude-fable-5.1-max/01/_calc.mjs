// scratch helper: prints path "d" strings for feather blades (root -> tip, half-width w, tip radius r, bow = sideways bulge)
const f = (v) => +v.toFixed(1);
export function blade(R, T, w, r, bow = 0) {
  const dx = T[0] - R[0], dy = T[1] - R[1], L = Math.hypot(dx, dy);
  const u = [dx / L, dy / L], n = [-u[1], u[0]];
  const A = [R[0] + w * n[0], R[1] + w * n[1]];
  const B = [R[0] - w * n[0], R[1] - w * n[1]];
  const TA = [T[0] + r * n[0] - r * u[0] * 0.2, T[1] + r * n[1] - r * u[1] * 0.2];
  const TB = [T[0] - r * n[0] - r * u[0] * 0.2, T[1] - r * n[1] - r * u[1] * 0.2];
  const m = 0.55;
  const CA = [R[0] + dx * m + (w * 0.9 + bow) * n[0], R[1] + dy * m + (w * 0.9 + bow) * n[1]];
  const CB = [R[0] + dx * m - (w * 0.9 - bow) * n[0], R[1] + dy * m - (w * 0.9 - bow) * n[1]];
  return `M ${f(A[0])} ${f(A[1])} Q ${f(CA[0])} ${f(CA[1])} ${f(TA[0])} ${f(TA[1])} A ${r} ${r} 0 0 1 ${f(TB[0])} ${f(TB[1])} Q ${f(CB[0])} ${f(CB[1])} ${f(B[0])} ${f(B[1])} Z`;
}
const list = JSON.parse(process.argv[2]);
for (const [name, R, T, w, r, bow] of list) console.log(name, '=>', blade(R, T, w, r, bow || 0));
