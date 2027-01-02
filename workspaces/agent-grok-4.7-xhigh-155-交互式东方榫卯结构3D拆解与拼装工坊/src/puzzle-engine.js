import { listJointPartSpecs } from "./joints-registry.js";

const AXIS_HINT = {
  "+X": "+X",
  "-X": "-X",
  "+Y": "+Y",
  "-Y": "-Y",
  "+Z": "+Z",
  "-Z": "-Z",
};

/**
 * Pure assembly attempt (DAG prerequisites + unique legal axis).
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
    const names = missing
      .map((id) => parts.find((p) => p.id === id)?.name || id)
      .join("、");
    return {
      ok: false,
      kind: "prereq",
      reason: `被前序构件阻挡：须先装入 ${names}，否则后续通道无法对齐。`,
    };
  }

  if (dir !== part.puzzleDir) {
    return {
      ok: false,
      kind: "axis",
      reason: `轴向错误：木肩或立壁阻挡，须沿 ${AXIS_HINT[part.puzzleDir]} 推入。`,
    };
  }

  installed.add(partId);
  return { ok: true };
}

export function getNextLegalPart(jointId, installed) {
  const parts = listJointPartSpecs(jointId);
  return parts.find(
    (p) => !installed.has(p.id) && p.requires.every((r) => installed.has(r))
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
