/** CPM 引擎：拓扑排序、前后推算、关键路径、资源冲突（与 index.html 内逻辑一致） */

function buildLeafAdjacency(tasks) {
  const leafById = new Map();
  const preds = new Map();
  const succs = new Map();

  for (const t of tasks) {
    if (t.type !== "group") {
      leafById.set(t.id, t);
      preds.set(t.id, []);
      succs.set(t.id, []);
    }
  }
  for (const t of tasks) {
    if (t.type === "group") continue;
    const validDeps = [];
    for (const pid of t.deps || []) {
      if (pid !== t.id && leafById.has(pid) && !validDeps.includes(pid)) {
        validDeps.push(pid);
        preds.get(t.id).push(pid);
        succs.get(pid).push(t.id);
      }
    }
    t.deps = validDeps;
  }
  return { leafById, preds, succs };
}

function findCycleIfLinked(tasks, fromId, toId) {
  if (fromId === toId) return [fromId, toId];
  const { leafById, succs } = buildLeafAdjacency(tasks);
  if (!leafById.has(fromId) || !leafById.has(toId)) return null;

  const parent = new Map([[toId, null]]);
  const queue = [toId];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const nxt of succs.get(cur) || []) {
      if (nxt === fromId) {
        const chain = [fromId];
        let trace = cur;
        while (trace !== null) {
          chain.unshift(trace);
          trace = parent.get(trace) ?? null;
        }
        chain.push(toId);
        return chain;
      }
      if (!parent.has(nxt)) {
        parent.set(nxt, cur);
        queue.push(nxt);
      }
    }
  }
  return null;
}

function computeCPM(tasks) {
  const { leafById, preds, succs } = buildLeafAdjacency(tasks);
  const leafIds = Array.from(leafById.keys());

  const inDeg = new Map();
  for (const id of leafIds) inDeg.set(id, (preds.get(id) || []).length);
  const queue = leafIds.filter((id) => inDeg.get(id) === 0);
  const topoOrder = [];
  while (queue.length > 0) {
    const u = queue.shift();
    topoOrder.push(u);
    for (const v of succs.get(u) || []) {
      const nextDeg = inDeg.get(v) - 1;
      inDeg.set(v, nextDeg);
      if (nextDeg === 0) queue.push(v);
    }
  }
  if (topoOrder.length < leafIds.length) {
    for (const id of leafIds) {
      if (!topoOrder.includes(id)) topoOrder.push(id);
    }
  }

  const metrics = new Map();
  for (const id of topoOrder) {
    const task = leafById.get(id);
    const pList = preds.get(id) || [];
    const predEF = pList.length > 0 ? Math.max(...pList.map((pid) => metrics.get(pid)?.ef ?? 0)) : 0;
    const es =
      task.manualStart !== null && task.manualStart !== undefined
        ? Math.max(Number(task.manualStart), predEF)
        : predEF;
    const dur = task.type === "milestone" ? 0 : Math.max(1, Math.round(Number(task.duration) || 1));
    const ef = es + dur;
    metrics.set(id, {
      id,
      es,
      ef,
      predEF,
      duration: dur,
      ls: 0,
      lf: 0,
      totalFloat: 0,
      freeFloat: 0,
      isCritical: false,
      hasConflict: false,
      conflictWith: [],
    });
  }

  const projectDuration = leafIds.length > 0 ? Math.max(0, ...leafIds.map((id) => metrics.get(id).ef)) : 0;

  for (let i = topoOrder.length - 1; i >= 0; i--) {
    const id = topoOrder[i];
    const m = metrics.get(id);
    const sList = succs.get(id) || [];
    const lf = sList.length > 0 ? Math.min(...sList.map((sid) => metrics.get(sid)?.ls ?? projectDuration)) : projectDuration;
    const ls = lf - m.duration;
    const totalFloat = Math.max(0, ls - m.es);
    const minSuccES = sList.length > 0 ? Math.min(...sList.map((sid) => metrics.get(sid)?.es ?? projectDuration)) : projectDuration;
    const freeFloat = Math.max(0, minSuccES - m.ef);
    m.lf = lf;
    m.ls = ls;
    m.totalFloat = totalFloat;
    m.freeFloat = freeFloat;
    m.isCritical = projectDuration > 0 ? totalFloat === 0 : false;
  }

  const childrenByGroup = new Map();
  for (const t of tasks) {
    if (t.parentId) {
      if (!childrenByGroup.has(t.parentId)) childrenByGroup.set(t.parentId, []);
      childrenByGroup.get(t.parentId).push(t);
    }
  }

  function computeGroupMetric(groupTask) {
    if (metrics.has(groupTask.id)) return metrics.get(groupTask.id);
    const children = childrenByGroup.get(groupTask.id) || [];
    if (children.length === 0) {
      const emptyM = {
        id: groupTask.id,
        es: 0,
        ef: 0,
        ls: 0,
        lf: 0,
        duration: 0,
        totalFloat: 0,
        freeFloat: 0,
        isCritical: false,
        computedProgress: 0,
        hasConflict: false,
        conflictWith: [],
      };
      metrics.set(groupTask.id, emptyM);
      return emptyM;
    }
    const childMetrics = children.map((c) => (c.type === "group" ? computeGroupMetric(c) : metrics.get(c.id)));
    const es = Math.min(...childMetrics.map((cm) => cm.es));
    const ef = Math.max(...childMetrics.map((cm) => cm.ef));
    const ls = Math.min(...childMetrics.map((cm) => cm.ls));
    const lf = Math.max(...childMetrics.map((cm) => cm.lf));
    const totalFloat = Math.min(...childMetrics.map((cm) => cm.totalFloat));
    const isCritical = childMetrics.some((cm) => cm.isCritical);
    let weightedSum = 0;
    let weightTotal = 0;
    for (let i = 0; i < children.length; i++) {
      const c = children[i];
      const cm = childMetrics[i];
      const w = Math.max(1, cm.duration);
      const p = c.type === "group" ? cm.computedProgress : Number(c.progress) || 0;
      weightedSum += w * p;
      weightTotal += w;
    }
    const computedProgress = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : 0;
    const hasConflict = childMetrics.some((cm) => cm.hasConflict);
    const gm = {
      id: groupTask.id,
      es,
      ef,
      ls,
      lf,
      duration: ef - es,
      totalFloat,
      freeFloat: totalFloat,
      isCritical,
      computedProgress,
      hasConflict,
      conflictWith: [],
    };
    metrics.set(groupTask.id, gm);
    return gm;
  }

  const assigneeTasks = new Map();
  for (const id of leafIds) {
    const t = leafById.get(id);
    const m = metrics.get(id);
    const person = (t.assignee || "").trim();
    if (!person || m.duration <= 0) continue;
    if (!assigneeTasks.has(person)) assigneeTasks.set(person, []);
    assigneeTasks.get(person).push({ task: t, m });
  }

  const workloadByAssignee = new Map();
  let totalConflictPairs = 0;
  let overloadedAssignees = 0;

  for (const [person, list] of assigneeTasks.entries()) {
    const dailyLoad = new Map();
    let totalPersonDays = 0;
    for (const { task, m } of list) {
      totalPersonDays += m.duration;
      for (let d = m.es; d < m.ef; d++) {
        if (!dailyLoad.has(d)) dailyLoad.set(d, []);
        dailyLoad.get(d).push(task.id);
      }
    }
    let peak = 0;
    let overloadDays = 0;
    for (const arr of dailyLoad.values()) {
      if (arr.length > peak) peak = arr.length;
      if (arr.length > 1) overloadDays++;
    }
    if (overloadDays > 0) overloadedAssignees++;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const overlapStart = Math.max(a.m.es, b.m.es);
        const overlapEnd = Math.min(a.m.ef, b.m.ef);
        if (overlapStart < overlapEnd) {
          a.m.hasConflict = true;
          b.m.hasConflict = true;
          totalConflictPairs++;
        }
      }
    }
    workloadByAssignee.set(person, { assignee: person, taskCount: list.length, totalPersonDays, peak, overloadDays, dailyLoad });
  }

  for (const t of tasks) {
    if (t.type === "group") computeGroupMetric(t);
  }

  const visibleRows = [];
  const wbsById = new Map();
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const childrenOrdered = new Map([[null, []]]);
  for (const t of tasks) {
    const p = t.parentId && taskById.has(t.parentId) ? t.parentId : null;
    if (!childrenOrdered.has(p)) childrenOrdered.set(p, []);
    childrenOrdered.get(p).push(t);
  }

  function traverseTree(parentId, prefix, depth, ancestorCollapsed) {
    const kids = childrenOrdered.get(parentId) || [];
    kids.forEach((task, idx) => {
      const wbs = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
      wbsById.set(task.id, wbs);
      if (!ancestorCollapsed) visibleRows.push({ task, wbs, depth, metric: metrics.get(task.id) });
      if (task.type === "group") traverseTree(task.id, wbs, depth + 1, ancestorCollapsed || Boolean(task.collapsed));
    });
  }
  traverseTree(null, "", 0, false);

  const criticalEdges = new Set();
  const criticalLeafCount = leafIds.filter((id) => metrics.get(id).isCritical).length;
  for (const id of leafIds) {
    const sM = metrics.get(id);
    for (const pid of preds.get(id) || []) {
      const pM = metrics.get(pid);
      if (pM.isCritical && sM.isCritical && pM.ef === sM.es) criticalEdges.add(`${pid}->${id}`);
    }
  }

  return {
    metrics,
    wbsById,
    visibleRows,
    preds,
    succs,
    topoOrder,
    projectDuration,
    criticalLeafCount,
    leafCount: leafIds.length,
    criticalEdges,
    workloadByAssignee,
    totalConflictPairs,
    overloadedAssignees,
  };
}

function createDemoTasks() {
  return [
    { id: "g1", type: "group", parentId: null, name: "需求规划与架构设计", duration: 0, progress: 0, assignee: "", deps: [], manualStart: null, collapsed: false },
    { id: "t1", type: "task", parentId: "g1", name: "业务需求评审与PRD冻结", duration: 3, progress: 100, assignee: "林微", deps: [], manualStart: null, collapsed: false },
    { id: "t2", type: "task", parentId: "g1", name: "核心系统架构与接口契约", duration: 3, progress: 100, assignee: "张伟", deps: ["t1"], manualStart: null, collapsed: false },
    { id: "t3", type: "task", parentId: "g1", name: "UI/UX 交互与视觉规范", duration: 3, progress: 100, assignee: "苏菲", deps: ["t1"], manualStart: null, collapsed: false },
    { id: "g2", type: "group", parentId: null, name: "核心研发并行冲刺", duration: 0, progress: 0, assignee: "", deps: [], manualStart: null, collapsed: false },
    { id: "t4", type: "task", parentId: "g2", name: "订单与支付后端微服务开发", duration: 7, progress: 55, assignee: "赵凯", deps: ["t2"], manualStart: null, collapsed: false },
    { id: "t5", type: "task", parentId: "g2", name: "数据迁移脚本与缓存中间件", duration: 2, progress: 100, assignee: "张伟", deps: ["t2"], manualStart: null, collapsed: false },
    { id: "t6", type: "task", parentId: "g2", name: "前端交易工作台与状态管理", duration: 5, progress: 65, assignee: "陈辰", deps: ["t3"], manualStart: null, collapsed: false },
    { id: "t7", type: "task", parentId: "g2", name: "运营后台配置与监控看板", duration: 4, progress: 40, assignee: "陈辰", deps: ["t3"], manualStart: null, collapsed: false },
    { id: "g3", type: "group", parentId: null, name: "集成联调与质量验证", duration: 0, progress: 0, assignee: "", deps: [], manualStart: null, collapsed: false },
    { id: "t8", type: "task", parentId: "g3", name: "自动化测试与压测环境搭建", duration: 3, progress: 35, assignee: "周敏", deps: ["t5"], manualStart: null, collapsed: false },
    { id: "t9", type: "task", parentId: "g3", name: "前后端全链路集成测试", duration: 5, progress: 0, assignee: "周敏", deps: ["t4", "t6", "t8"], manualStart: null, collapsed: false },
    { id: "t10", type: "task", parentId: "g3", name: "安全渗透审计与UAT验收", duration: 3, progress: 0, assignee: "李想", deps: ["t7", "t9"], manualStart: null, collapsed: false },
    { id: "g4", type: "group", parentId: null, name: "灰度发布与正式上线", duration: 0, progress: 0, assignee: "", deps: [], manualStart: null, collapsed: false },
    { id: "t11", type: "task", parentId: "g4", name: "线上灰度放量与可观测巡检", duration: 3, progress: 0, assignee: "赵凯", deps: ["t10"], manualStart: null, collapsed: false },
    { id: "t12", type: "milestone", parentId: "g4", name: "正式全量发布上线", duration: 0, progress: 0, assignee: "林微", deps: ["t11"], manualStart: null, collapsed: false },
  ];
}

module.exports = { buildLeafAdjacency, findCycleIfLinked, computeCPM, createDemoTasks };