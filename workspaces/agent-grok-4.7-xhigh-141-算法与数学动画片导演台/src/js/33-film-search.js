/* 《二分查找与快排的分治之美》 */
(function (MA) {
  const C = MA.colors;
  const DEFAULT_ARRAY = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const PERM12 = [6, 2, 10, 0, 8, 4, 11, 1, 7, 3, 9, 5];

  function clone(arr) {
    return arr.slice();
  }

  function parseArrayText(text) {
    const fallback = clone(DEFAULT_ARRAY);
    if (text == null) return fallback;
    const raw = String(text).trim();
    if (!raw) return fallback;
    const parts = raw.split(/[,，;；\s]+/).filter((s) => s.length);
    if (parts.length < 2 || parts.length > 16) return fallback;
    const nums = [];
    for (let i = 0; i < parts.length; i++) {
      if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(parts[i])) return fallback;
      const n = Number(parts[i]);
      if (!isFinite(n)) return fallback;
      nums.push(n);
    }
    return nums;
  }

  function parseTarget(value) {
    const n = Number(value);
    return isFinite(n) ? n : 8;
  }

  function isSortedAsc(arr) {
    for (let i = 1; i < arr.length; i++) {
      if (arr[i] < arr[i - 1]) return false;
    }
    return true;
  }

  function permuteIndices(n) {
    if (n === 12) return clone(PERM12);
    const idx = [];
    for (let i = 0; i < n; i++) idx.push(i);
    if (n < 2) return idx;
    const k = (Math.floor(n / 3) + 1) % n || 1;
    const rot = idx.slice(k).concat(idx.slice(0, k));
    for (let i = 0; i + 1 < n; i += 2) {
      const t = rot[i];
      rot[i] = rot[i + 1];
      rot[i + 1] = t;
    }
    const h = Math.floor(n / 2);
    return rot.slice(0, h).reverse().concat(rot.slice(h));
  }

  function unsortedFrom(parsed) {
    const perm = permuteIndices(parsed.length);
    let out = perm.map((i) => parsed[i]);
    if (parsed.length > 1 && isSortedAsc(out)) out = clone(parsed).reverse();
    return { values: out, perm: perm };
  }

  function withIds(values) {
    return values.map((value, id) => ({ id: id, value: value }));
  }

  function sortedItems(items) {
    return items.slice().sort((a, b) => a.value - b.value || a.id - b.id);
  }

  function permuteItems(items, perm) {
    return perm.map((i) => items[i]);
  }

  function binarySearchSteps(sorted, target) {
    const steps = [];
    let lo = 0;
    let hi = sorted.length - 1;
    let comps = 0;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const value = sorted[mid].value;
      comps += 1;
      const step = {
        lo: lo,
        hi: hi,
        mid: mid,
        value: value,
        target: target,
        comps: comps,
        remain: hi - lo + 1,
        found: false,
        nextLo: lo,
        nextHi: hi,
        weight: 1,
      };
      if (value === target) {
        step.found = true;
        step.cmp = "=";
        steps.push(step);
        return { steps: steps, foundIndex: mid, comps: comps };
      }
      if (value < target) {
        step.cmp = "<";
        lo = mid + 1;
      } else {
        step.cmp = ">";
        hi = mid - 1;
      }
      step.nextLo = lo;
      step.nextHi = hi;
      steps.push(step);
    }
    return { steps: steps, foundIndex: -1, comps: comps };
  }

  function snapshotItems(items) {
    return items.map((it) => ({ id: it.id, value: it.value }));
  }

  function collectBrackets(history, activeLo, activeHi) {
    return history.map((iv) => ({
      lo: iv.lo,
      hi: iv.hi,
      depth: iv.depth,
      active: !iv.done && iv.lo === activeLo && iv.hi === activeHi,
      done: !!iv.done,
    }));
  }

  function quicksortEvents(sourceItems) {
    const items = snapshotItems(sourceItems);
    const events = [];
    const locked = {};
    const history = [];
    let comps = 0;
    let swaps = 0;

    function markLocked(i) {
      locked[i] = true;
    }

    function lockedList() {
      const out = [];
      for (let i = 0; i < items.length; i++) out.push(!!locked[i]);
      return out;
    }

    function pushEvent(ev) {
      ev.arr = snapshotItems(items);
      ev.comps = comps;
      ev.swaps = swaps;
      ev.locked = lockedList();
      ev.brackets = collectBrackets(history, ev.lo, ev.hi);
      events.push(ev);
    }

    function partition(lo, hi, depth) {
      const pivotVal = items[lo].value;
      const pivotId = items[lo].id;
      pushEvent({
        type: "call",
        lo: lo,
        hi: hi,
        depth: depth,
        pivot: lo,
        pivotVal: pivotVal,
        pivotId: pivotId,
        i: lo,
        j: hi,
        iFrom: lo,
        iTo: lo,
        jFrom: hi,
        jTo: hi,
        weight: depth === 0 ? 1.35 : 0.72,
      });
      let i = lo - 1;
      let j = hi + 1;
      let iPrev = lo;
      let jPrev = hi;
      while (true) {
        do {
          i += 1;
          comps += 1;
        } while (i <= hi && items[i].value < pivotVal);
        do {
          j -= 1;
          comps += 1;
        } while (j >= lo && items[j].value > pivotVal);
        pushEvent({
          type: "stop",
          lo: lo,
          hi: hi,
          depth: depth,
          pivot: lo,
          pivotVal: pivotVal,
          pivotId: pivotId,
          i: i,
          j: j,
          iFrom: iPrev,
          iTo: i,
          jFrom: jPrev,
          jTo: j,
          leftVal: items[MA.clamp(i, 0, items.length - 1)].value,
          rightVal: items[MA.clamp(j, 0, items.length - 1)].value,
          weight: depth === 0 ? 1.05 : 0.58,
        });
        iPrev = i;
        jPrev = j;
        if (i >= j) {
          pushEvent({
            type: "split",
            lo: lo,
            hi: hi,
            depth: depth,
            pivot: lo,
            pivotVal: pivotVal,
            pivotId: pivotId,
            i: i,
            j: j,
            p: j,
            iFrom: i,
            iTo: i,
            jFrom: j,
            jTo: j,
            weight: depth === 0 ? 1.15 : 0.62,
          });
          return j;
        }
        const tmp = items[i];
        items[i] = items[j];
        items[j] = tmp;
        swaps += 1;
        pushEvent({
          type: "swap",
          lo: lo,
          hi: hi,
          depth: depth,
          pivot: items[lo].id === pivotId ? lo : items[hi].id === pivotId ? hi : lo,
          pivotVal: pivotVal,
          pivotId: pivotId,
          i: i,
          j: j,
          iFrom: i,
          iTo: i,
          jFrom: j,
          jTo: j,
          swapA: i,
          swapB: j,
          weight: depth === 0 ? 1.7 : 0.95,
        });
      }
    }

    function qs(lo, hi, depth) {
      if (lo > hi) return;
      const rec = { lo: lo, hi: hi, depth: depth, done: false };
      history.push(rec);
      if (lo === hi) {
        markLocked(lo);
        rec.done = true;
        pushEvent({
          type: "lock",
          lo: lo,
          hi: hi,
          depth: depth,
          pivot: lo,
          i: lo,
          j: lo,
          weight: 0.28,
        });
        return;
      }
      const p = partition(lo, hi, depth);
      rec.done = true;
      qs(lo, p, depth + 1);
      qs(p + 1, hi, depth + 1);
    }

    qs(0, items.length - 1, 0);
    for (let i = 0; i < items.length; i++) locked[i] = true;
    pushEvent({
      type: "done",
      lo: 0,
      hi: items.length - 1,
      depth: 0,
      weight: 1.4,
    });
    return { events: events, comps: comps, swaps: swaps, sorted: snapshotItems(items) };
  }

  function modelOf(params) {
    const parsed = parseArrayText(params && params.arrayText);
    const target = parseTarget(params && params.target);
    const parsedItems = withIds(parsed);
    const sorted = sortedItems(parsedItems);
    const unsortedPack = unsortedFrom(parsed);
    const qsItems = permuteItems(parsedItems, unsortedPack.perm);
    if (parsed.length > 1 && isSortedAsc(qsItems.map((it) => it.value))) {
      qsItems.reverse();
    }
    const bs = binarySearchSteps(sorted, target);
    const qs = quicksortEvents(qsItems);
    const maxVal = Math.max.apply(
      null,
      parsed.map((v) => Math.abs(v)).concat([1])
    );
    const minVal = Math.min.apply(null, parsed.concat([0]));
    return {
      parsed: parsed,
      parsedItems: parsedItems,
      sorted: sorted,
      qsItems: qsItems,
      perm: unsortedPack.perm,
      unsortedValues: qsItems.map((it) => it.value),
      target: target,
      bs: bs,
      qs: qs,
      n: parsed.length,
      maxVal: maxVal,
      minVal: minVal,
      parsedSorted: isSortedAsc(parsed),
    };
  }

  function locateWeighted(weights, u) {
    const n = weights.length;
    if (!n) return { index: 0, local: 1 };
    let total = 0;
    for (let i = 0; i < n; i++) total += weights[i];
    if (total <= 0) total = n;
    let t = MA.clamp(u, 0, 1) * total;
    if (u >= 1) return { index: n - 1, local: 1 };
    for (let i = 0; i < n; i++) {
      const w = weights[i] || 1;
      if (t <= w || i === n - 1) {
        return { index: i, local: w <= 0 ? 1 : MA.clamp(t / w, 0, 1) };
      }
      t -= w;
    }
    return { index: n - 1, local: 1 };
  }

  function stageBox(f) {
    const L = f.layout;
    const plot = L.plot;
    const bottom = Math.min(plot.y + plot.h, L.subtitleY - 18);
    return {
      x: plot.x,
      y: L.portrait ? plot.y : plot.y + 8,
      w: plot.w,
      h: bottom - (L.portrait ? plot.y : plot.y + 8),
      portrait: L.portrait,
    };
  }

  function barMetrics(box, n, model) {
    const padX = box.portrait ? 8 : 18;
    const innerW = box.w - padX * 2;
    const pitch = innerW / n;
    const gap = Math.max(4, pitch * (box.portrait ? 0.16 : 0.18));
    const barW = Math.max(8, pitch - gap);
    const topReserve = box.portrait ? 118 : 108;
    const botReserve = box.portrait ? 248 : 214;
    const base = box.y + box.h - botReserve;
    const room = Math.max(160, base - (box.y + topReserve) - 30);
    const maxH = Math.min(box.portrait ? 860 : 500, room);
    const minV = Math.min(model.minVal, 0);
    const span = Math.max(model.maxVal - minV, 1e-6);
    return {
      padX: padX,
      x0: box.x + padX,
      pitch: pitch,
      barW: barW,
      gap: gap,
      maxH: maxH,
      base: base,
      minV: minV,
      span: span,
      n: n,
    };
  }

  function slotX(metrics, slot) {
    return metrics.x0 + slot * metrics.pitch + (metrics.pitch - metrics.barW) / 2;
  }

  function barHeight(metrics, value) {
    const h = ((value - metrics.minV) / metrics.span) * metrics.maxH;
    return Math.max(10, h);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, Math.abs(h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawGlowBar(ctx, x, y, w, h, color, alpha, glow) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    ctx.fillStyle = color;
    roundRectPath(ctx, x, y, w, h, Math.min(10, w * 0.22));
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha + 0.1);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow * 0.7;
    roundRectPath(ctx, x, y, w, h, Math.min(10, w * 0.22));
    ctx.stroke();
    ctx.restore();
  }

  function hexAlpha(hex, a) {
    const h = hex.replace("#", "");
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
  }

  function drawSpotlight(ctx, metrics, lo, hi, u, color) {
    if (hi < lo) return;
    const x1 = slotX(metrics, lo) - 10;
    const x2 = slotX(metrics, hi) + metrics.barW + 10;
    const y1 = metrics.base - metrics.maxH - 28;
    const y2 = metrics.base + 6;
    const fade = MA.clamp(u, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.16 * fade;
    ctx.fillStyle = color || C.gold;
    roundRectPath(ctx, x1, y1, x2 - x1, y2 - y1, 16);
    ctx.fill();
    ctx.restore();
    MA.strokePoly(
      ctx,
      MA.rectPoly(x1, y1, x2 - x1, y2 - y1),
      { color: color || C.gold, width: 2.2, glow: 14, close: true }
    );
  }

  function drawBracket(ctx, metrics, lo, hi, y, color, glow) {
    const x1 = slotX(metrics, lo) + 2;
    const x2 = slotX(metrics, hi) + metrics.barW - 2;
    const h = 11;
    MA.StrokeDraw(
      ctx,
      [
        { x: x1, y: y + h },
        { x: x1, y: y },
        { x: x2, y: y },
        { x: x2, y: y + h },
      ],
      1,
      { color: color, width: 2.1, glow: glow == null ? 10 : glow }
    );
  }

  function valueLabel(v) {
    return MA.formatNum(v, 2);
  }

  function drawFilmTitle(ctx, f, text, u, color) {
    const L = f.layout;
    MA.WriteText(ctx, text, f.width / 2, L.titleY + (L.portrait ? 36 : 30), u, {
      size: L.portrait ? 40 : 34,
      color: color || C.ink,
      glow: 12,
    });
  }

  function drawHudLine(ctx, text, x, y, u, color, size, align) {
    MA.WriteText(ctx, text, x, y, u, {
      size: size,
      color: color,
      align: align || "left",
      glow: 6,
    });
  }

  function colorForBar(role) {
    if (role === "found" || role === "sorted") return C.emerald;
    if (role === "pivot" || role === "mid") return C.gold;
    if (role === "compare" || role === "pointer") return C.coral;
    return C.cyan;
  }

  function drawBars(ctx, f, metrics, bars, opt) {
    const portrait = f.layout.portrait;
    const n = bars.length;
    const showIndex = !(opt && opt.hideIndex) && (!portrait || n <= 10);
    const valueSize = portrait ? (n > 12 ? 16 : 20) : n > 12 ? 18 : 22;
    const indexSize = portrait ? 16 : 16;
    for (let k = 0; k < bars.length; k++) {
      const b = bars[k];
      const h = barHeight(metrics, b.value) * (b.grow == null ? 1 : b.grow);
      const x = b.x;
      const y = metrics.base - h;
      const color = colorForBar(b.role);
      const dim = b.dim ? 0.28 : 1;
      const alpha = (b.alpha == null ? 0.88 : b.alpha) * dim;
      drawGlowBar(ctx, x, y, metrics.barW, h, color, alpha, b.role === "idle" ? 10 : 16);
      if (b.grow == null || b.grow > 0.55) {
        MA.WriteText(ctx, valueLabel(b.value), x + metrics.barW / 2, y - 16, MA.clamp(((b.grow == null ? 1 : b.grow) - 0.55) / 0.45, 0, 1), {
          size: valueSize,
          color: color,
          glow: 8,
        });
      }
      if (showIndex && (b.grow == null || b.grow > 0.7)) {
        MA.WriteText(ctx, String((b.slot == null ? k : b.slot) + 1), x + metrics.barW / 2, metrics.base + 20, 1, {
          size: indexSize,
          color: C.muted,
        });
      }
      if (b.indicate) {
        MA.Indicate(ctx, MA.rectPoly(x, y, metrics.barW, h), b.indicate, { color: C.emerald, cycles: 2.1 });
      }
    }
    MA.strokePoly(
      ctx,
      [
        { x: metrics.x0 - 6, y: metrics.base },
        { x: metrics.x0 + metrics.n * metrics.pitch + 6, y: metrics.base },
      ],
      { color: hexAlpha(C.cyan, 0.55), width: 2, glow: 8 }
    );
    if (opt && opt.caption) {
      MA.WriteText(ctx, opt.caption, f.width / 2, metrics.base + (showIndex ? 48 : 28), 1, {
        size: portrait ? 20 : 18,
        color: C.muted,
      });
    }
  }

  function barsFromItems(items, metrics, roleFn, extra) {
    return items.map((it, slot) => {
      const role = roleFn(it, slot);
      return {
        id: it.id,
        value: it.value,
        slot: slot,
        x: extra && extra.xOf ? extra.xOf(it, slot) : slotX(metrics, slot),
        role: role,
        dim: extra && extra.dimFn ? extra.dimFn(slot) : false,
        grow: extra && extra.growFn ? extra.growFn(slot) : 1,
        indicate: extra && extra.indicateFn ? extra.indicateFn(it, slot) : 0,
      };
    });
  }

  function remainingBar(ctx, f, metrics, remain, n, u) {
    const w = metrics.n * metrics.pitch;
    const x = metrics.x0;
    const y = metrics.base - metrics.maxH - (f.layout.portrait ? 78 : 64);
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = C.cyan;
    roundRectPath(ctx, x, y, w, 10, 5);
    ctx.fill();
    ctx.restore();
    const rw = w * MA.clamp(remain / n, 0, 1);
    drawGlowBar(ctx, x, y, Math.max(8, rw), 10, C.gold, 0.9 * u, 12);
    MA.WriteText(
      ctx,
      "剩余空间  " + remain + " / " + n,
      x + w,
      y - 16,
      u,
      { size: f.layout.portrait ? 22 : 20, color: C.gold, align: "right", glow: 8 }
    );
  }

  function sceneStrip(ctx, f) {
    const model = modelOf(f.params);
    const box = stageBox(f);
    const metrics = barMetrics(box, model.n, model);
    const u = f.u;
    drawFilmTitle(ctx, f, "二分查找与快排的分治之美", MA.clamp(u / 0.22, 0, 1), C.cyan);

    const growAll = model.sorted.map((_, i) => MA.easeOut(MA.clamp((u - i * 0.018) / 0.28, 0, 1)));
    const spotU = MA.clamp((u - 0.48) / 0.32, 0, 1);
    const hiSpot = MA.lerp(-0.2, model.n - 1, MA.easeInOut(spotU));
    if (spotU > 0) drawSpotlight(ctx, metrics, 0, Math.max(0, hiSpot), spotU, C.gold);

    const bars = barsFromItems(
      model.sorted,
      metrics,
      function () {
        return "idle";
      },
      {
        growFn: function (slot) {
          return growAll[slot];
        },
      }
    );
    drawBars(ctx, f, metrics, bars);

    const hudU = MA.clamp((u - 0.62) / 0.28, 0, 1);
    const note = model.parsedSorted
      ? "有序数组条带就绪，聚光灯锁定完整搜索区间"
      : "二分查找使用升序副本，聚光灯锁定完整搜索区间";
    drawHudLine(ctx, note, f.width / 2, box.y + (box.portrait ? 78 : 58), hudU, C.muted, box.portrait ? 24 : 22, "center");
    drawHudLine(
      ctx,
      "区间  [1, " + model.n + "]    目标  " + valueLabel(model.target),
      f.width / 2,
      box.y + (box.portrait ? 112 : 88),
      hudU,
      C.gold,
      box.portrait ? 26 : 24,
      "center"
    );
    if (spotU > 0.2) {
      drawBracket(ctx, metrics, 0, model.n - 1, metrics.base + (box.portrait ? 42 : 48), C.gold, 12);
    }
  }

  function binaryBeatState(model, u) {
    const steps = model.bs.steps;
    if (!steps.length) {
      return {
        lo: 0,
        hi: model.n - 1,
        mid: -1,
        found: false,
        comps: 0,
        remain: model.n,
        phase: 1,
        step: null,
        local: 1,
        done: true,
      };
    }
    const weights = steps.map(function (s, i) {
      return i === steps.length - 1 ? 1.35 : 1;
    });
    const loc = locateWeighted(weights, u);
    const step = steps[loc.index];
    const local = loc.local;
    let lo = step.lo;
    let hi = step.hi;
    let remain = step.remain;
    if (local > 0.78 && !step.found) {
      const e = MA.easeInOut((local - 0.78) / 0.22);
      lo = MA.lerp(step.lo, Math.max(step.nextLo, 0), e);
      hi = MA.lerp(step.hi, Math.min(step.nextHi, model.n - 1), e);
      remain = MA.lerp(step.remain, Math.max(0, step.nextHi - step.nextLo + 1), e);
    }
    return {
      lo: lo,
      hi: hi,
      mid: step.mid,
      found: step.found,
      comps: step.comps,
      remain: remain,
      phase: local,
      step: step,
      local: local,
      index: loc.index,
      done: loc.index === steps.length - 1 && local > 0.82,
    };
  }

  function sceneBinary(ctx, f) {
    const model = modelOf(f.params);
    const box = stageBox(f);
    const metrics = barMetrics(box, model.n, model);
    const st = binaryBeatState(model, f.u);
    const step = st.step;
    drawFilmTitle(ctx, f, "二分查找：每次砍半搜索空间", MA.clamp(f.u / 0.12, 0, 1), C.gold);

    const loI = Math.round(st.lo);
    const hiI = Math.round(st.hi);
    drawSpotlight(ctx, metrics, MA.clamp(st.lo, 0, model.n - 1), MA.clamp(st.hi, 0, model.n - 1), 1, C.gold);

    const showMid = st.local > 0.22;
    const showCmp = st.local > 0.48;
    const bars = barsFromItems(
      model.sorted,
      metrics,
      function (it, slot) {
        if (st.found && st.done && slot === model.bs.foundIndex) return "found";
        if (showMid && slot === st.mid) return st.found && st.local > 0.7 ? "found" : "mid";
        if (showCmp && slot === st.mid) return "compare";
        return "idle";
      },
      {
        dimFn: function (slot) {
          return slot < loI || slot > hiI;
        },
        indicateFn: function (it, slot) {
          return st.found && st.done && slot === model.bs.foundIndex ? MA.clamp((st.local - 0.7) / 0.3, 0, 1) : 0;
        },
      }
    );
    drawBars(ctx, f, metrics, bars);

    if (showMid && st.mid >= 0) {
      const mx = slotX(metrics, st.mid) + metrics.barW / 2;
      const top = metrics.base - barHeight(metrics, model.sorted[st.mid].value) - 36;
      MA.drawArrow(ctx, { x: mx, y: top - 28 }, { x: mx, y: top }, MA.clamp((st.local - 0.22) / 0.2, 0, 1), {
        color: C.gold,
        width: 3,
        head: 12,
      });
      MA.WriteText(ctx, "mid", mx, top - 44, 1, { size: box.portrait ? 20 : 18, color: C.gold, glow: 8 });
    }

    const loX = slotX(metrics, MA.clamp(loI, 0, model.n - 1)) + metrics.barW / 2;
    const hiX = slotX(metrics, MA.clamp(hiI, 0, model.n - 1)) + metrics.barW / 2;
    MA.WriteText(ctx, "lo", loX, metrics.base + 42, 1, { size: 18, color: C.cyan, glow: 6 });
    MA.WriteText(ctx, "hi", hiX, metrics.base + (loI === hiI ? 60 : 42), 1, { size: 18, color: C.cyan, glow: 6 });
    drawBracket(ctx, metrics, MA.clamp(loI, 0, model.n - 1), MA.clamp(hiI, 0, model.n - 1), metrics.base + 74, C.cyan, 10);

    remainingBar(ctx, f, metrics, Math.max(0, Math.round(st.remain)), model.n, 1);

    const hudY = box.y + (box.portrait ? 28 : 16);
    const size = box.portrait ? 24 : 22;
    drawHudLine(ctx, "目标  " + valueLabel(model.target), box.x + 8, hudY, 1, C.ink, size, "left");
    drawHudLine(
      ctx,
      "比较次数  " + st.comps,
      f.width / 2,
      hudY,
      1,
      C.coral,
      size,
      "center"
    );
    const olog = MA.M.row(MA.M.t("O("), MA.M.t("log", { italic: true }), MA.M.t(" n)"));
    MA.drawMath(ctx, olog, box.x + box.w - 8, hudY + 8, 1, {
      size: box.portrait ? 28 : 26,
      color: C.gold,
      align: "right",
    });

    if (step && showCmp) {
      let msg;
      if (step.found) {
        msg = "a[mid] = " + valueLabel(step.value) + "  =  " + valueLabel(model.target) + "    命中";
      } else if (step.cmp === "<") {
        msg =
          "a[mid] = " +
          valueLabel(step.value) +
          "  <  " +
          valueLabel(model.target) +
          "    丢弃左半，区间收到 [" +
          (step.nextLo + 1) +
          ", " +
          (step.nextHi + 1) +
          "]";
      } else {
        msg =
          "a[mid] = " +
          valueLabel(step.value) +
          "  >  " +
          valueLabel(model.target) +
          "    丢弃右半，区间收到 [" +
          (step.nextLo + 1) +
          ", " +
          (step.nextHi + 1) +
          "]";
      }
      if (!step.found && step.nextLo > step.nextHi) {
        msg = "a[mid] = " + valueLabel(step.value) + "    区间为空，未找到目标";
      }
      MA.WriteText(ctx, msg, f.width / 2, metrics.base + (box.portrait ? 108 : 112), MA.clamp((st.local - 0.48) / 0.2, 0, 1), {
        size: box.portrait ? 24 : 22,
        color: step.found ? C.emerald : C.ink,
        glow: 8,
      });
    }

    if (!model.bs.steps.length || (model.bs.foundIndex < 0 && f.u > 0.92)) {
      MA.WriteText(ctx, "未找到目标值  " + valueLabel(model.target), f.width / 2, metrics.base + 140, 1, {
        size: 24,
        color: C.coral,
        glow: 8,
      });
    }
  }

  function slotOfId(items, id) {
    for (let i = 0; i < items.length; i++) if (items[i].id === id) return i;
    return 0;
  }

  function sceneBridge(ctx, f) {
    const model = modelOf(f.params);
    const box = stageBox(f);
    const metrics = barMetrics(box, model.n, model);
    const u = f.u;
    drawFilmTitle(ctx, f, "同一分治思想，转入快速排序", MA.clamp(u / 0.16, 0, 1), C.violet);

    const fly = MA.easeInOut(MA.clamp((u - 0.18) / 0.62, 0, 1));
    const foundFade = 1 - MA.clamp(u / 0.22, 0, 1);
    const items = fly < 0.5 ? model.sorted : model.qsItems;
    const bars = model.sorted.map(function (it) {
      const from = slotOfId(model.sorted, it.id);
      const to = slotOfId(model.qsItems, it.id);
      const x = MA.lerp(slotX(metrics, from), slotX(metrics, to), fly);
      const found = model.bs.foundIndex >= 0 && from === model.bs.foundIndex && foundFade > 0.05;
      return {
        id: it.id,
        value: it.value,
        slot: fly < 0.5 ? from : to,
        x: x,
        role: found ? "found" : "idle",
        dim: false,
        grow: 1,
        indicate: found ? foundFade : 0,
      };
    });
    if (fly < 0.98) drawSpotlight(ctx, metrics, 0, model.n - 1, 0.55 + 0.45 * fly, C.cyan);
    else drawSpotlight(ctx, metrics, 0, model.n - 1, 1, C.gold);
    drawBars(ctx, f, metrics, bars, { hideIndex: fly > 0.02 && fly < 0.98 });

    const left = u < 0.45 ? "有序条带完成查找" : "条带重排为未排序序列";
    MA.WriteText(ctx, left, f.width / 2, box.y + 20, 1, {
      size: box.portrait ? 24 : 22,
      color: C.muted,
    });
    MA.WriteText(
      ctx,
      fly < 1 ? "元素按身份平滑迁到新位置" : "准备划分：基准、左右指针、递归区间",
      f.width / 2,
      metrics.base + 78,
      MA.clamp((u - 0.2) / 0.3, 0, 1),
      { size: box.portrait ? 22 : 20, color: C.gold, glow: 8 }
    );
    void items;
  }

  function qsState(model, u) {
    const events = model.qs.events;
    const weights = events.map(function (e) {
      return e.weight || 1;
    });
    const loc = locateWeighted(weights, u);
    const ev = events[loc.index];
    const prev = loc.index > 0 ? events[loc.index - 1] : ev;
    return { ev: ev, prev: prev, local: loc.local, index: loc.index };
  }

  function pivotSlotOf(items, pivotId, fallback) {
    const s = slotOfId(items, pivotId);
    return s < 0 ? fallback : s;
  }

  function sceneQuick(ctx, f) {
    const model = modelOf(f.params);
    const box = stageBox(f);
    const metrics = barMetrics(box, model.n, model);
    const st = qsState(model, f.u);
    const ev = st.ev;
    const local = st.local;
    drawFilmTitle(ctx, f, "快速排序：划分、交换与递归区间", MA.clamp(f.u / 0.1, 0, 1), C.emerald);

    let items = ev.arr;
    const xOverride = {};
    if (ev.type === "swap") {
      const before = st.prev.arr;
      const after = ev.arr;
      const e = MA.easeInOut(local);
      items = before;
      for (let s = 0; s < before.length; s++) {
        const id = before[s].id;
        const to = slotOfId(after, id);
        xOverride[id] = MA.lerp(slotX(metrics, s), slotX(metrics, to), e);
      }
      if (local > 0.98) items = after;
    }

    const lo = ev.lo;
    const hi = ev.hi;
    const iNow = MA.lerp(ev.iFrom == null ? ev.i : ev.iFrom, ev.iTo == null ? ev.i : ev.iTo, MA.easeInOut(local));
    const jNow = MA.lerp(ev.jFrom == null ? ev.j : ev.jFrom, ev.jTo == null ? ev.j : ev.jTo, MA.easeInOut(local));
    const pivotId = ev.pivotId;
    const pivotSlot = pivotId == null ? -1 : pivotSlotOf(items, pivotId, ev.pivot);
    const done = ev.type === "done" || f.u > 0.985;

    if (!done && lo != null && hi != null && hi >= lo) {
      drawSpotlight(ctx, metrics, lo, hi, 1, C.gold);
    }

    const bars = items.map(function (it, slot) {
      let role = "idle";
      if (done || (ev.locked && ev.locked[slot])) role = "sorted";
      else if (pivotSlot === slot && ev.type !== "lock") role = "pivot";
      else if (ev.type === "swap" && (slot === ev.swapA || slot === ev.swapB)) role = "compare";
      else if ((ev.type === "stop" || ev.type === "split") && (slot === ev.i || slot === ev.j)) role = "pointer";
      const x = xOverride[it.id] != null ? xOverride[it.id] : slotX(metrics, slot);
      return {
        id: it.id,
        value: it.value,
        slot: slot,
        x: x,
        role: role,
        dim: !done && lo != null && (slot < lo || slot > hi) && !(ev.locked && ev.locked[slot]),
        grow: 1,
        indicate: done ? MA.clamp((f.u - 0.92) / 0.08, 0, 1) * (slot === 0 || slot === model.n - 1 ? 1 : 0) : 0,
      };
    });
    drawBars(ctx, f, metrics, bars, { hideIndex: ev.type === "swap" && local < 0.98 });

    if (!done && ev.type !== "lock") {
      const iSlot = MA.clamp(Math.round(iNow), 0, model.n - 1);
      const jSlot = MA.clamp(Math.round(jNow), 0, model.n - 1);
      const iy = metrics.base + 42;
      MA.WriteText(ctx, "i", slotX(metrics, iSlot) + metrics.barW / 2, iy, 1, {
        size: 18,
        color: C.coral,
        glow: 8,
      });
      MA.WriteText(ctx, "j", slotX(metrics, jSlot) + metrics.barW / 2, iy + (iSlot === jSlot ? 18 : 0), 1, {
        size: 18,
        color: C.violet,
        glow: 8,
      });
      if (pivotId != null) {
        const pivotItem = items.filter(function (it) {
          return it.id === pivotId;
        })[0];
        const pxBase = xOverride[pivotId] != null ? xOverride[pivotId] : slotX(metrics, Math.max(0, pivotSlot));
        const px = pxBase + metrics.barW / 2;
        const pVal = pivotItem ? pivotItem.value : ev.pivotVal;
        const top = metrics.base - barHeight(metrics, pVal) - 34;
        MA.WriteText(ctx, "pivot", px, top - 8, 1, { size: box.portrait ? 18 : 16, color: C.gold, glow: 8 });
      }
    }

    const brackets = ev.brackets || [];
    const maxDepthShow = box.portrait ? 5 : 6;
    const bracketStep = box.portrait ? 16 : 18;
    const baseY = metrics.base + (box.portrait ? 58 : 78);
    for (let b = 0; b < brackets.length; b++) {
      const br = brackets[b];
      if (br.depth > maxDepthShow) continue;
      if (br.hi < br.lo) continue;
      const y = baseY + br.depth * bracketStep;
      const col = br.active ? C.gold : br.done ? C.emerald : C.cyan;
      drawBracket(ctx, metrics, br.lo, br.hi, y, col, br.active ? 12 : 7);
    }

    const compsShown = Math.round(MA.lerp(st.prev.comps || 0, ev.comps || 0, local));
    const hudY = box.y + (box.portrait ? 26 : 14);
    const size = box.portrait ? 24 : 22;
    drawHudLine(ctx, "比较次数  " + compsShown, box.x + 8, hudY, 1, C.coral, size, "left");
    drawHudLine(ctx, "交换次数  " + (ev.swaps || 0), f.width / 2, hudY, 1, C.violet, size, "center");
    const onlog = MA.M.row(
      MA.M.t("O("),
      MA.M.t("n"),
      MA.M.t(" "),
      MA.M.t("log", { italic: true }),
      MA.M.t(" n)")
    );
    MA.drawMath(ctx, onlog, box.x + box.w - 8, hudY + 8, 1, {
      size: box.portrait ? 28 : 26,
      color: C.gold,
      align: "right",
    });

    let msg = "选择基准，左右指针向中间扫描";
    if (ev.type === "call") msg = "进入区间 [" + (lo + 1) + ", " + (hi + 1) + "]，基准 = " + valueLabel(ev.pivotVal);
    if (ev.type === "stop") {
      msg =
        "左指针停在 " +
        valueLabel(ev.leftVal) +
        "，右指针停在 " +
        valueLabel(ev.rightVal) +
        (ev.i < ev.j ? "，准备交换" : "，指针相遇");
    }
    if (ev.type === "swap") msg = "交换位置 " + (ev.swapA + 1) + " 与 " + (ev.swapB + 1) + "，条带平滑变形";
    if (ev.type === "split") msg = "划分完成，分割点在 " + (ev.p + 1) + "，左右子区间继续递归";
    if (ev.type === "lock") msg = "单元区间就位，元素 " + valueLabel(ev.arr[ev.lo].value) + " 已排序";
    if (done) msg = "全部就位    比较 " + model.qs.comps + " 次    平均复杂度 O(n log n)";
    const msgY = Math.min(
      box.y + box.h - 10,
      baseY + (maxDepthShow + 1) * bracketStep + 24
    );
    MA.WriteText(ctx, msg, f.width / 2, msgY, 1, {
      size: box.portrait ? 22 : 20,
      color: done ? C.emerald : C.ink,
      glow: 8,
    });
  }

  MA.films.search = {
    id: "search",
    title: "分治之美",
    defaultParams: {
      target: 8,
      arrayText: "1,2,3,4,5,6,7,8,9,10,11,12",
    },
    paramFields: [
      { key: "target", label: "二分查找目标值", type: "number", min: 1, max: 12, step: 1 },
      { key: "arrayText", label: "数组（逗号分隔）", type: "text" },
    ],
    build: function (params, aspect) {
      void aspect;
      void params;
      return {
        scenes: [
          {
            id: "strip",
            title: "数组条带",
            duration: 3.4,
            caption: "发光数组条带展开，聚光灯锁定当前搜索区间，准备开始分治。",
            render: sceneStrip,
          },
          {
            id: "binary",
            title: "二分查找",
            duration: 6.6,
            caption: "二分查找每次取中点比较，搜索空间对半收缩，复杂度为 O(log n)。",
            render: sceneBinary,
          },
          {
            id: "bridge",
            title: "分治过渡",
            duration: 2.8,
            caption: "同一组分治思想转向排序：条带按元素身份重排为未排序序列。",
            render: sceneBridge,
          },
          {
            id: "quick",
            title: "快速排序",
            duration: 7.2,
            caption: "快速排序选定基准，左右指针扫描交换，递归区间如括号树展开，复杂度 O(n log n)。",
            render: sceneQuick,
          },
        ],
      };
    },
  };
})(window.MathAnimCore);
