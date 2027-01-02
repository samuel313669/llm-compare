/* ===== OS_ENGINE_START ===== */
(function () {
  'use strict';

  const OS_CONST = Object.freeze({
    DEFAULT_PROCESSES: [
      { id: 'P0', arrival: 0, burst: 8, priority: 3 },
      { id: 'P1', arrival: 1, burst: 4, priority: 1 },
      { id: 'P2', arrival: 2, burst: 9, priority: 4 },
      { id: 'P3', arrival: 3, burst: 5, priority: 2 },
      { id: 'P4', arrival: 4, burst: 3, priority: 5 },
      { id: 'P5', arrival: 5, burst: 2, priority: 6 },
    ],
    BELADY_SEQUENCE: [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5],
    MLFQ_QUANTA: [1, 2, 4],
    PAGE_SIZE: 4096,
    DEFAULT_EMAT: { tlbHit: 1, tlbMiss: 10, mem: 100, pageFault: 1000 },
  });

  function osClamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function osCreateRng(seed) {
    let a = (seed >>> 0) || 0xabc12345;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeProcesses(procs) {
    return (procs || [])
      .map((p, i) => ({
        id: String(p.id != null ? p.id : `P${i}`),
        arrival: Math.max(0, Number(p.arrival) || 0),
        burst: Math.max(1, Number(p.burst) || 1),
        priority: Number(p.priority) || 0,
      }))
      .sort((a, b) => a.arrival - b.arrival || a.id.localeCompare(b.id));
  }

  function mergeAdjacentSegments(segments) {
    if (!segments.length) return [];
    const out = [{ pid: segments[0].pid, start: segments[0].start, end: segments[0].end }];
    for (let i = 1; i < segments.length; i++) {
      const s = segments[i];
      const last = out[out.length - 1];
      if (last.pid === s.pid && last.end === s.start) last.end = s.end;
      else out.push({ pid: s.pid, start: s.start, end: s.end });
    }
    return out;
  }

  function computeScheduleMetrics(processes, segments, contextSwitches) {
    const completion = new Map();
    for (const s of segments) {
      if (s.pid != null) completion.set(s.pid, s.end);
    }
    const n = processes.length;
    let sumTa = 0;
    let sumWt = 0;
    let sumWta = 0;
    let busy = 0;
    let makespan = 0;
    for (const seg of segments) {
      if (seg.pid != null) busy += seg.end - seg.start;
      makespan = Math.max(makespan, seg.end);
    }
    for (const p of processes) {
      const ct = completion.get(p.id) ?? makespan;
      const ta = ct - p.arrival;
      const wt = ta - p.burst;
      sumTa += ta;
      sumWt += wt;
      sumWta += ta / p.burst;
    }
    const cpuUtil = makespan > 0 ? busy / makespan : 0;
    return {
      makespan,
      avgTurnaround: n ? sumTa / n : 0,
      avgWaiting: n ? sumWt / n : 0,
      avgWeightedTurnaround: n ? sumWta / n : 0,
      cpuUtilization: cpuUtil,
      contextSwitches: contextSwitches || 0,
      perProcess: processes.map((p) => {
        const ct = completion.get(p.id) ?? makespan;
        const ta = ct - p.arrival;
        return { id: p.id, turnaround: ta, waiting: ta - p.burst, weighted: ta / p.burst, completion: ct };
      }),
    };
  }

  function scheduleFCFS(processes) {
    const procs = normalizeProcesses(processes);
    const segments = [];
    let t = 0;
    let switches = 0;
    let prev = null;
    for (const p of procs) {
      const start = Math.max(t, p.arrival);
      if (prev != null && prev !== p.id) switches++;
      segments.push({ pid: p.id, start, end: start + p.burst });
      t = start + p.burst;
      prev = p.id;
    }
    const merged = mergeAdjacentSegments(segments);
    return { algorithm: 'FCFS', segments: merged, metrics: computeScheduleMetrics(procs, merged, switches) };
  }

  function scheduleSJF(processes) {
    const procs = normalizeProcesses(processes);
    const rem = new Map(procs.map((p) => [p.id, p.burst]));
    const done = new Set();
    const segments = [];
    let t = 0;
    let switches = 0;
    let prev = null;
    while (done.size < procs.length) {
      const arrived = procs.filter((p) => p.arrival <= t && !done.has(p.id));
      if (!arrived.length) {
        const nextArr = Math.min(...procs.filter((p) => !done.has(p.id)).map((p) => p.arrival));
        if (prev != null) switches++;
        if (t < nextArr) segments.push({ pid: null, start: t, end: nextArr });
        t = nextArr;
        prev = null;
        continue;
      }
      arrived.sort((a, b) => rem.get(a.id) - rem.get(b.id) || a.arrival - b.arrival);
      const p = arrived[0];
      const burst = rem.get(p.id);
      const start = Math.max(t, p.arrival);
      if (prev != null && prev !== p.id) switches++;
      segments.push({ pid: p.id, start, end: start + burst });
      done.add(p.id);
      t = start + burst;
      prev = p.id;
    }
    const merged = mergeAdjacentSegments(segments);
    return { algorithm: 'SJF', segments: merged, metrics: computeScheduleMetrics(procs, merged, switches) };
  }

  function scheduleSRTF(processes) {
    const procs = normalizeProcesses(processes);
    const rem = new Map(procs.map((p) => [p.id, p.burst]));
    const done = new Set();
    const segments = [];
    let t = 0;
    let cur = null;
    let switches = 0;
    const totalBurst = procs.reduce((s, p) => s + p.burst, 0);
    const horizon = procs.reduce((m, p) => Math.max(m, p.arrival), 0) + totalBurst + 5;

    function pickShortest(time) {
      const cands = procs.filter((p) => p.arrival <= time && !done.has(p.id));
      if (!cands.length) return null;
      cands.sort((a, b) => rem.get(a.id) - rem.get(b.id) || a.arrival - b.arrival);
      return cands[0].id;
    }

    while (t < horizon && done.size < procs.length) {
      const next = pickShortest(t);
      if (!next) {
        const future = procs.filter((p) => !done.has(p.id) && p.arrival > t);
        if (!future.length) break;
        const na = Math.min(...future.map((p) => p.arrival));
        if (cur != null) switches++;
        if (cur != null && segments.length && segments[segments.length - 1].pid === cur && segments[segments.length - 1].end === t) {
          segments[segments.length - 1].end = na;
        } else if (cur != null) segments.push({ pid: cur, start: t, end: na });
        else segments.push({ pid: null, start: t, end: na });
        t = na;
        cur = pickShortest(t);
        if (cur && (segments.length === 0 || segments[segments.length - 1].pid !== cur || segments[segments.length - 1].end !== t)) {
          if (segments.length && segments[segments.length - 1].pid === cur && segments[segments.length - 1].end === t) {
            /* extend */
          } else {
            if (segments.length && segments[segments.length - 1].end === t && segments[segments.length - 1].pid !== cur) switches++;
            segments.push({ pid: cur, start: t, end: t + 1 });
          }
        }
        continue;
      }
      if (cur !== next) {
        if (cur != null) switches++;
        cur = next;
      }
      const r = rem.get(cur);
      rem.set(cur, r - 1);
      if (segments.length && segments[segments.length - 1].pid === cur && segments[segments.length - 1].end === t) {
        segments[segments.length - 1].end = t + 1;
      } else {
        segments.push({ pid: cur, start: t, end: t + 1 });
      }
      if (rem.get(cur) === 0) {
        done.add(cur);
        cur = null;
      }
      t++;
    }
    const merged = mergeAdjacentSegments(segments);
    return { algorithm: 'SRTF', segments: merged, metrics: computeScheduleMetrics(procs, merged, switches) };
  }

  function scheduleRR(processes, quantum) {
    const q = osClamp(Math.round(quantum) || 1, 1, 64);
    const procs = normalizeProcesses(processes);
    const rem = new Map(procs.map((p) => [p.id, p.burst]));
    const ready = [];
    const segments = [];
    let t = 0;
    let idx = 0;
    let cur = null;
    let sliceLeft = 0;
    let switches = 0;
    const arrivals = procs.map((p) => ({ t: p.arrival, id: p.id })).sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));

    function enqueueArrivals(time) {
      while (idx < arrivals.length && arrivals[idx].t <= time) {
        if (rem.get(arrivals[idx].id) > 0) ready.push(arrivals[idx].id);
        idx++;
      }
    }

    enqueueArrivals(0);
  let guard = 0;
    while (rem.size && guard++ < 200000) {
      enqueueArrivals(t);
      if (!ready.length && !cur) {
        const future = arrivals.filter((a, i) => i >= idx);
        if (!future.length) break;
        const na = future[0].t;
        if (segments.length === 0 || segments[segments.length - 1].end < na) {
          segments.push({ pid: null, start: t, end: na });
        }
        t = na;
        enqueueArrivals(t);
        continue;
      }
      if (!cur) {
        cur = ready.shift();
        sliceLeft = q;
        continue;
      }
      const run = Math.min(sliceLeft, rem.get(cur));
      const start = t;
      const end = t + run;
      if (segments.length && segments[segments.length - 1].pid === cur && segments[segments.length - 1].end === start) {
        segments[segments.length - 1].end = end;
      } else {
        if (segments.length && segments[segments.length - 1].pid !== cur && segments[segments.length - 1].pid != null) switches++;
        segments.push({ pid: cur, start, end });
      }
      rem.set(cur, rem.get(cur) - run);
      t = end;
      sliceLeft -= run;
      enqueueArrivals(t);
      if (rem.get(cur) === 0) {
        rem.delete(cur);
        cur = null;
        continue;
      }
      if (sliceLeft === 0) {
        ready.push(cur);
        cur = null;
        switches++;
      }
    }
    const merged = mergeAdjacentSegments(segments);
    return { algorithm: 'RR', quantum: q, segments: merged, metrics: computeScheduleMetrics(procs, merged, switches) };
  }

  function scheduleMLFQ(processes) {
    const quanta = OS_CONST.MLFQ_QUANTA;
    const procs = normalizeProcesses(processes);
    const rem = new Map(procs.map((p) => [p.id, p.burst]));
    const level = new Map(procs.map((p) => [p.id, 0]));
    const queues = [[], [], []];
    const segments = [];
    let t = 0;
    let switches = 0;
    let cur = null;
    let sliceLeft = 0;
    let idx = 0;
    const arrivals = procs.map((p) => ({ t: p.arrival, id: p.id }));
    const mlfqLog = [];

    function enqueueArr(time) {
      while (idx < arrivals.length && arrivals[idx].t <= time) {
        const id = arrivals[idx].id;
        if (rem.has(id)) {
          level.set(id, 0);
          queues[0].push(id);
          mlfqLog.push({ t: time, type: 'arrive', pid: id, queue: 0 });
        }
        idx++;
      }
    }

    function pickNext() {
      for (let l = 0; l < 3; l++) if (queues[l].length) return { id: queues[l].shift(), level: l };
      return null;
    }

    enqueueArr(0);
    let guard = 0;
    while (rem.size && guard++ < 200000) {
      enqueueArr(t);
      if (!cur) {
        const n = pickNext();
        if (!n) {
          const future = arrivals.filter((_, i) => i >= idx);
          if (!future.length) break;
          const na = future[0].t;
          segments.push({ pid: null, start: t, end: na });
          t = na;
          continue;
        }
        cur = n.id;
        sliceLeft = quanta[n.level];
        continue;
      }
      const run = Math.min(sliceLeft, rem.get(cur));
      const start = t;
      const end = t + run;
      if (segments.length && segments[segments.length - 1].pid === cur && segments[segments.length - 1].end === start) {
        segments[segments.length - 1].end = end;
      } else {
        if (segments.length && segments[segments.length - 1].pid !== cur) switches++;
        segments.push({ pid: cur, start, end });
      }
      rem.set(cur, rem.get(cur) - run);
      t = end;
      sliceLeft -= run;
      enqueueArr(t);
      if (rem.get(cur) === 0) {
        rem.delete(cur);
        mlfqLog.push({ t, type: 'finish', pid: cur });
        cur = null;
        continue;
      }
      if (sliceLeft === 0) {
        const lv = Math.min(2, level.get(cur) + 1);
        level.set(cur, lv);
        queues[lv].push(cur);
        mlfqLog.push({ t, type: 'demote', pid: cur, queue: lv });
        cur = null;
        switches++;
      }
    }
    const merged = mergeAdjacentSegments(segments);
    return {
      algorithm: 'MLFQ',
      segments: merged,
      mlfqLog,
      metrics: computeScheduleMetrics(procs, merged, switches),
    };
  }

  function compareAllSchedulers(processes, quantum) {
    const algos = ['FCFS', 'SJF', 'SRTF', 'RR', 'MLFQ'];
    const results = {};
    results.FCFS = scheduleFCFS(processes);
    results.SJF = scheduleSJF(processes);
    results.SRTF = scheduleSRTF(processes);
    results.RR = scheduleRR(processes, quantum);
    results.MLFQ = scheduleMLFQ(processes);
    return { algorithms: algos, results };
  }

  const DEFAULT_BANKER = {
    names: ['P0', 'P1', 'P2', 'P3', 'P4'],
    allocation: [
      [0, 1, 0],
      [2, 0, 0],
      [3, 0, 2],
      [2, 1, 1],
      [0, 0, 2],
    ],
    max: [
      [7, 5, 3],
      [3, 2, 2],
      [9, 0, 2],
      [2, 2, 2],
      [4, 3, 3],
    ],
    available: [3, 3, 2],
  };

  function bankerNeed(allocation, max) {
    return allocation.map((row, i) => row.map((a, j) => max[i][j] - a));
  }

  function bankerCanAllocate(needRow, work) {
    return needRow.every((n, i) => n <= work[i]);
  }

  function bankerFindSafeSequence(allocation, max, available) {
    const n = allocation.length;
    const need = bankerNeed(allocation, max);
    const work = available.slice();
    const finish = new Array(n).fill(false);
    const sequence = [];
    const steps = [];
    let progress = true;
    while (sequence.length < n && progress) {
      progress = false;
      for (let i = 0; i < n; i++) {
        if (finish[i]) continue;
        if (!bankerCanAllocate(need[i], work)) {
          steps.push({ type: 'skip', index: i, work: work.slice(), finish: finish.slice() });
          continue;
        }
        progress = true;
        finish[i] = true;
        for (let j = 0; j < work.length; j++) work[j] += allocation[i][j];
        sequence.push(i);
        steps.push({ type: 'select', index: i, work: work.slice(), finish: finish.slice() });
      }
    }
    const safe = sequence.length === n;
    return { safe, sequence, steps, need, work: available.slice() };
  }

  function bankerTryRequest(state, pidIndex, request) {
    const { allocation, max, available, names } = state;
    const need = bankerNeed(allocation, max);
    const req = request.slice();
    if (req.some((r, i) => r > need[pidIndex][i])) {
      return { ok: false, reason: 'request-exceeds-need', safe: false };
    }
    if (req.some((r, i) => r > available[i])) {
      return { ok: false, reason: 'insufficient-available', safe: false };
    }
    const newAvail = available.map((a, i) => a - req[i]);
    const newAlloc = allocation.map((row, i) =>
      i === pidIndex ? row.map((v, j) => v + req[j]) : row.slice()
    );
    const sim = bankerFindSafeSequence(newAlloc, max, newAvail);
    return {
      ok: sim.safe,
      reason: sim.safe ? 'granted-safe' : 'denied-unsafe',
      safe: sim.safe,
      sequence: sim.sequence,
      steps: sim.steps,
      preview: { allocation: newAlloc, available: newAvail, need: bankerNeed(newAlloc, max) },
      names,
    };
  }

  function parsePageReferences(input) {
    if (Array.isArray(input)) return input.map((x) => Number(x)).filter((x) => Number.isFinite(x));
    return String(input || '')
      .split(/[\s,;]+/)
      .map((s) => parseInt(s.trim(), 10))
      .filter((x) => Number.isFinite(x));
  }

  function simulatePaging(refs, frames, algorithm) {
    const reference = parsePageReferences(refs);
    const frameCount = osClamp(Math.round(frames) || 3, 1, 32);
    const slots = new Array(frameCount).fill(null);
    const steps = [];
    let faults = 0;
    let hits = 0;

    function snapshot(page, event) {
      steps.push({
        index: steps.length,
        page,
        frames: slots.slice(),
        fault: event === 'fault',
        hit: event === 'hit',
        event,
      });
    }

    for (let i = 0; i < reference.length; i++) {
      const page = reference[i];
      const pos = slots.indexOf(page);
      if (pos !== -1) {
        hits++;
        if (algorithm === 'LRU') {
          slots.splice(pos, 1);
          slots.push(page);
        }
        snapshot(page, 'hit');
        continue;
      }
      faults++;
      let replaced = null;
      if (algorithm === 'FIFO') {
        if (slots.includes(null)) {
          const empty = slots.indexOf(null);
          slots[empty] = page;
        } else {
          replaced = slots.shift();
          slots.push(page);
        }
      } else if (algorithm === 'LRU') {
        if (slots.includes(null)) {
          slots[slots.indexOf(null)] = page;
        } else {
          replaced = slots.shift();
          slots.push(page);
        }
      } else if (algorithm === 'OPT') {
        if (slots.includes(null)) {
          slots[slots.indexOf(null)] = page;
        } else {
          let best = 0;
          let bestDist = -1;
          for (let f = 0; f < frameCount; f++) {
            let dist = Infinity;
            for (let j = i + 1; j < reference.length; j++) {
              if (reference[j] === slots[f]) {
                dist = j - i;
                break;
              }
            }
            if (dist === Infinity) dist = 100000 + f;
            if (dist > bestDist) {
              bestDist = dist;
              best = f;
            }
          }
          replaced = slots[best];
          slots[best] = page;
        }
      }
      snapshot(page, 'fault');
      if (steps.length) steps[steps.length - 1].replaced = replaced;
    }

    const total = reference.length;
    const faultRate = total ? faults / total : 0;
    const hitRate = total ? hits / total : 0;
    const emat = computeEMAT(hitRate, faultRate, OS_CONST.DEFAULT_EMAT);
    return { algorithm, frames: frameCount, reference, faults, hits, faultRate, hitRate, emat, steps };
  }

  function comparePagingAlgorithms(refs, frames) {
    return {
      FIFO: simulatePaging(refs, frames, 'FIFO'),
      LRU: simulatePaging(refs, frames, 'LRU'),
      OPT: simulatePaging(refs, frames, 'OPT'),
    };
  }

  function computeEMAT(hitRate, faultRate, costs) {
    const c = costs || OS_CONST.DEFAULT_EMAT;
    const tlbMissRate = 1 - hitRate;
    const pfGivenMem = faultRate;
    return (
      hitRate * c.tlbHit +
      tlbMissRate * (c.mem + pfGivenMem * c.pageFault)
    );
  }

  function pagingEMATFromSim(sim, tlbHitRate, costs) {
    const c = costs || OS_CONST.DEFAULT_EMAT;
    const memHitRate = sim.hitRate;
    const pf = sim.faultRate;
    return c.tlbHit * tlbHitRate + (1 - tlbHitRate) * (c.mem + pf * c.pageFault);
  }

  function beladyFifoHighlight(refs, frames3, frames4) {
    const f3 = simulatePaging(refs, frames3, 'FIFO');
    const f4 = simulatePaging(refs, frames4, 'FIFO');
    const anomaly = f4.faults > f3.faults;
    return {
      fifo3: f3.faults,
      fifo4: f4.faults,
      anomaly,
      message: anomaly
        ? `Belady 异常：FIFO 帧数从 ${frames3} 增至 ${frames4}，缺页从 ${f3.faults} 次反升至 ${f4.faults} 次`
        : null,
    };
  }

  function splitVirtualAddress(va, pageBits) {
    const pb = pageBits != null ? pageBits : 12;
    const mask = (1 << pb) - 1;
    const vpn = va >>> pb;
    const offset = va & mask;
    return { vpn, offset, pageBits: pb, va };
  }

  function createMemorySystem(opts) {
    opts = opts || {};
    const pageTable = new Map();
    const tlb = [];
    const tlbCapacity = osClamp(opts.tlbSize != null ? opts.tlbSize : 4, 1, 16);
    const frameCount = osClamp(opts.frames != null ? opts.frames : 3, 1, 16);
    let physical = [];
    let freeFrames = [];

    function reset() {
      pageTable.clear();
      tlb.length = 0;
      physical = new Array(frameCount).fill(null);
      freeFrames = [];
      for (let i = 0; i < frameCount; i++) freeFrames.push(i);
    }

    reset();

    function tlbLookup(vpn) {
      const idx = tlb.findIndex((e) => e.vpn === vpn);
      if (idx === -1) return { hit: false };
      const entry = tlb.splice(idx, 1)[0];
      tlb.push(entry);
      return { hit: true, pfn: entry.pfn };
    }

    function tlbInsert(vpn, pfn) {
      const exist = tlb.findIndex((e) => e.vpn === vpn);
      if (exist !== -1) tlb.splice(exist, 1);
      tlb.push({ vpn, pfn });
      while (tlb.length > tlbCapacity) tlb.shift();
    }

    function translateStep(va, pager) {
      const { vpn, offset } = splitVirtualAddress(va, opts.pageBits || 12);
      const trace = [];
      trace.push({ stage: 'split', vpn, offset, va });
      const tlbRes = tlbLookup(vpn);
      if (tlbRes.hit) {
        trace.push({ stage: 'tlb-hit', vpn, pfn: tlbRes.pfn });
        trace.push({ stage: 'done', physical: tlbRes.pfn * OS_CONST.PAGE_SIZE + offset, hit: true });
        return { trace, pageFault: false };
      }
      trace.push({ stage: 'tlb-miss', vpn });
      const pte = pageTable.get(vpn);
      if (pte && pte.valid) {
        trace.push({ stage: 'page-valid', vpn, pfn: pte.pfn });
        tlbInsert(vpn, pte.pfn);
        trace.push({ stage: 'tlb-fill', vpn, pfn: pte.pfn });
        trace.push({ stage: 'done', physical: pte.pfn * OS_CONST.PAGE_SIZE + offset, hit: false });
        return { trace, pageFault: false };
      }
      trace.push({ stage: 'page-fault', vpn });
      const pf = pager ? pager(vpn, physical, freeFrames) : { pfn: freeFrames.length ? freeFrames.shift() : 0 };
      const pfn = pf.pfn;
      physical[pfn] = vpn;
      pageTable.set(vpn, { valid: true, pfn });
      if (pf.replacedVpn != null) pageTable.delete(pf.replacedVpn);
      tlbInsert(vpn, pfn);
      trace.push({ stage: 'replace', vpn, pfn, replaced: pf.replacedVpn ?? null });
      trace.push({ stage: 'tlb-fill', vpn, pfn });
      trace.push({ stage: 'done', physical: pfn * OS_CONST.PAGE_SIZE + offset, hit: false, pageFault: true });
      return { trace, pageFault: true };
    }

    return { reset, translateStep, getState: () => ({ pageTable: new Map(pageTable), tlb: tlb.slice(), physical: physical.slice() }) };
  }

  function generateWorkloadSequences(kind, rng) {
    const r = rng || osCreateRng(42);
    if (kind === 'belady') return OS_CONST.BELADY_SEQUENCE.slice();
    if (kind === 'locality') {
      const core = [1, 2, 3, 4, 5];
      const seq = [];
      for (let w = 0; w < 4; w++) {
        for (let k = 0; k < 6; k++) seq.push(core[Math.floor(r() * 3)]);
        seq.push(core[3 + Math.floor(r() * 2)]);
      }
      return seq;
    }
    const seq = [];
    for (let i = 0; i < 20; i++) seq.push(1 + Math.floor(r() * 8));
    return seq;
  }

  function generateRandomProcesses(rng, count) {
    const r = rng || osCreateRng(99);
    const n = count != null ? count : 5 + Math.floor(r() * 3);
    const out = [];
    let arr = 0;
    for (let i = 0; i < n; i++) {
      arr += Math.floor(r() * 3);
      out.push({
        id: `P${i}`,
        arrival: arr,
        burst: 1 + Math.floor(r() * 10),
        priority: 1 + Math.floor(r() * 9),
      });
    }
    return out;
  }

  function shortJobBurstPreset() {
    return [
      { id: 'P0', arrival: 0, burst: 12, priority: 2 },
      { id: 'P1', arrival: 1, burst: 3, priority: 1 },
      { id: 'P2', arrival: 2, burst: 3, priority: 1 },
      { id: 'P3', arrival: 3, burst: 10, priority: 3 },
      { id: 'P4', arrival: 4, burst: 2, priority: 1 },
    ];
  }

  globalThis.__OS_ENGINE_EXPORT__ = {
    OS_CONST,
    normalizeProcesses,
    scheduleFCFS,
    scheduleSJF,
    scheduleSRTF,
    scheduleRR,
    scheduleMLFQ,
    compareAllSchedulers,
    DEFAULT_BANKER,
    bankerNeed,
    bankerFindSafeSequence,
    bankerTryRequest,
    parsePageReferences,
    simulatePaging,
    comparePagingAlgorithms,
    computeEMAT,
    pagingEMATFromSim,
    beladyFifoHighlight,
    splitVirtualAddress,
    createMemorySystem,
    generateWorkloadSequences,
    generateRandomProcesses,
    shortJobBurstPreset,
    osCreateRng,
  };
})();
/* ===== OS_ENGINE_END ===== */