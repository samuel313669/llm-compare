import { listJointPartSpecs } from "./joints-registry.js";

/**
 * Pure assembly attempt (mirrors browser attemptPush DAG + axis rules).
 * @returns {{ ok: true } | { ok: false, reason: string, kind: 'prereq' | 'axis' | 'state' }}
 */
export function attemptPush(jointId, state, partId, dir) {
  const parts = listJointPartSpecs(jointId);
  const part = parts.find((p) => p.id === partId);
  if (!part) return { ok: false, kind: "state", reason: "未知构件" };

  const installed = state.installed;
  if (installed.has(partId)) {
    return { ok: false, kind: "state", reason: "构件已落位" };
  }

  const missing = part.requires.filter((r) => !installed.has(r));
  if (missing.length > 0) {
    return {
      ok: false,
      kind: "prereq",
      reason: `须先安装依赖：${missing.join("、")}`,
    };
  }

  if (dir !== part.puzzleDir) {
    return {
      ok: false,
      kind: "axis",
      reason: `轴向错误，须沿 ${part.puzzleDir} 推入`,
    };
  }

  installed.add(partId);
  return { ok: true };
}

export function getNextLegalPart(jointId, installed) {
  const parts = listJointPartSpecs(jointId);
  return parts.find(
    (p) =>
      !installed.has(p.id) && p.requires.every((r) => installed.has(r))
  );
}

export function solveOrder(jointId) {
  const parts = listJointPartSpecs(jointId);
  const installed = new Set();
  const order = [];
  while (order.length < parts.length) {
    const next = getNextLegalPart(jointId, installed);
    if (!next) throw new Error(`DAG deadlock for ${jointId}`);
    const r = attemptPush(jointId, { installed }, next.id, next.puzzleDir);
    if (!r.ok) throw new Error(r.reason);
    order.push({ id: next.id, dir: next.puzzleDir });
  }
  return order;
}