/* PipeOps — concurrent pipeline build engine */
(function (global) {
  'use strict';

  const JobStatus = {
    IDLE: 'IDLE',
    QUEUED: 'QUEUED',
    RUNNING: 'RUNNING',
    WAITING_MANUAL: 'WAITING_MANUAL',
    SUCCESS: 'SUCCESS',
    FAILED: 'FAILED',
    SKIPPED: 'SKIPPED',
    RETRYING: 'RETRYING',
  };

  const FaultMode = { NORMAL: 'normal', UNIT_FAIL: 'unit_fail', CANARY_FAIL: 'canary_fail' };

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function scaleMs(ms, fast) {
    return fast ? Math.max(8, Math.round(ms / 25)) : ms;
  }

  function depsSatisfied(job, states) {
    for (const d of job.needs) {
      const st = states[d];
      if (!st) return false;
      if (st.status === JobStatus.SUCCESS) continue;
      if (st.status === JobStatus.SKIPPED && job.allow_failure) continue;
      return false;
    }
    return true;
  }

  function anyUpstreamFailed(job, states, jobs) {
    for (const d of job.needs) {
      const st = states[d];
      if (st && (st.status === JobStatus.FAILED || st.status === JobStatus.SKIPPED)) {
        const up = jobs[d];
        if (up && !up.allow_failure && st.status === JobStatus.FAILED) return true;
        if (st.status === JobStatus.SKIPPED && !job.allow_failure) return true;
      }
    }
    return false;
  }

  function createRunner(yamlApi) {
    let buildNo = 100;
    let running = null;
    let listeners = new Set();

    function emit(ev) {
      for (const fn of listeners) fn(ev);
    }

    function initStates(jobs, reuse) {
      const states = {};
      for (const name of Object.keys(jobs)) {
        const prev = reuse && reuse[name];
        if (prev && prev.status === JobStatus.SUCCESS && prev.cached) {
          states[name] = { ...prev, status: JobStatus.SUCCESS, cached: true };
        } else {
          states[name] = {
            status: JobStatus.IDLE,
            attempt: 0,
            startedAt: null,
            endedAt: null,
            elapsed: 0,
            logs: [],
            cached: false,
          };
        }
      }
      return states;
    }

    function formatTs(d) {
      return d.toISOString().slice(11, 23);
    }

    function pushLog(state, line) {
      state.logs.push(line);
      emit({ type: 'log', job: state._name, line });
    }

    async function simulateJob(name, job, state, ctx) {
      state._name = name;
      state.status = JobStatus.RUNNING;
      state.startedAt = Date.now();
      state.attempt += 1;
      emit({ type: 'state', job: name, state: { ...state } });

      const fast = ctx.fast;
      pushLog(state, `\x1b[36m[${formatTs(new Date())}] ▶ Job ${name} (attempt ${state.attempt})\x1b[0m`);

      if (job.manual) {
        state.status = JobStatus.WAITING_MANUAL;
        emit({ type: 'state', job: name, state: { ...state } });
        pushLog(state, `\x1b[33m⏸ 等待人工审批 — 请点击「批准上线」\x1b[0m`);
        await new Promise((resolve, reject) => {
          ctx.manualWaiters[name] = { resolve, reject };
        });
        pushLog(state, `\x1b[32m✔ 已批准，开始执行 script\x1b[0m`);
        state.status = JobStatus.RUNNING;
        emit({ type: 'state', job: name, state: { ...state } });
      }

      const failUnit = ctx.fault === FaultMode.UNIT_FAIL && name === 'unit_tests';
      const failCanary = ctx.fault === FaultMode.CANARY_FAIL && name === 'canary_rollout';

      for (let si = 0; si < job.script.length; si++) {
        const cmd = job.script[si];
        pushLog(state, `\x1b[90m$ ${cmd}\x1b[0m`);
        await sleep(scaleMs(120 + si * 40, fast));
        if (failUnit && cmd.includes('vitest')) {
          pushLog(state, `\x1b[31m✖ FAIL  3 tests failed\x1b[0m`);
          state.endedAt = Date.now();
          state.elapsed = state.endedAt - state.startedAt;
          state.status = JobStatus.FAILED;
          emit({ type: 'state', job: name, state: { ...state } });
          return false;
        }
        if (failCanary && (cmd.includes('metrics check') || cmd.includes('health'))) {
          pushLog(state, `\x1b[33m⚠ WARN  SLO breach: 5xx=1.2% > 0.5%\x1b[0m`);
          pushLog(state, `\x1b[31m✖ FAIL  Canary health check failed\x1b[0m`);
          ctx.rollbackTriggered = true;
          pushLog(state, `\x1b[33m⟲ auto_rollback: reverting canary to 0%\x1b[0m`);
          state.endedAt = Date.now();
          state.elapsed = state.endedAt - state.startedAt;
          state.status = JobStatus.FAILED;
          emit({ type: 'state', job: name, state: { ...state } });
          emit({ type: 'alert', message: '灰度健康检查失败，已触发 auto_rollback' });
          return false;
        }
        pushLog(state, `\x1b[32m✔ PASS  step ${si + 1}/${job.script.length}\x1b[0m`);
      }
      pushLog(state, `\x1b[32m[${formatTs(new Date())}] ✓ Job ${name} succeeded\x1b[0m`);
      state.endedAt = Date.now();
      state.elapsed = state.endedAt - state.startedAt;
      state.status = JobStatus.SUCCESS;
      state.cached = true;
      emit({ type: 'state', job: name, state: { ...state } });
      return true;
    }

    async function runJobWithRetry(name, job, state, ctx) {
      let tries = 0;
      const max = job.retry + 1;
      while (tries < max) {
        const ok = await simulateJob(name, job, state, ctx);
        if (ok) return true;
        tries++;
        if (tries < max) {
          state.status = JobStatus.RETRYING;
          emit({ type: 'state', job: name, state: { ...state } });
          pushLog(state, `\x1b[33m↻ RETRY ${tries}/${job.retry} scheduled\x1b[0m`);
          await sleep(scaleMs(300, ctx.fast));
          state.logs = state.logs.slice();
        } else break;
      }
      return false;
    }

    async function executePipeline(model, options) {
      if (running) return { ok: false, error: '已有构建在运行' };
      const opts = options || {};
      const jobs = model.jobs;
      const fault = opts.fault || FaultMode.NORMAL;
      const fast = !!opts.fast;
      const retryFailedOnly = !!opts.retryFailedOnly;
      const reuse = opts.reuseStates;

      buildNo += 1;
      const states = initStates(jobs, retryFailedOnly ? reuse : null);
      const ctx = { fault, fast, manualWaiters: {}, rollbackTriggered: false };

      const runId = buildNo;
      running = { id: runId, states, ctx, model };
      emit({ type: 'build_start', id: runId });

      for (const name of Object.keys(states)) {
        if (states[name].status === JobStatus.SUCCESS && states[name].cached) {
          emit({ type: 'state', job: name, state: { ...states[name] } });
        }
      }

      const pending = new Set(Object.keys(jobs));
      const inFlight = new Map();

      async function schedule() {
        for (const name of [...pending]) {
          const job = jobs[name];
          const state = states[name];
          if (state.status === JobStatus.SUCCESS && state.cached && retryFailedOnly) {
            pending.delete(name);
            continue;
          }
          if (anyUpstreamFailed(job, states, jobs)) {
            state.status = JobStatus.SKIPPED;
            state.elapsed = 0;
            emit({ type: 'state', job: name, state: { ...state } });
            state._name = name;
            pushLog(state, `\x1b[90m⊘ SKIPPED — upstream failed\x1b[0m`);
            pending.delete(name);
            continue;
          }
          if (!depsSatisfied(job, states)) continue;
          if (inFlight.has(name)) continue;

          pending.delete(name);
          state.status = JobStatus.QUEUED;
          emit({ type: 'state', job: name, state: { ...state } });

          const p = (async () => {
            await sleep(scaleMs(50, fast));
            await runJobWithRetry(name, job, state, ctx);
          })().finally(() => inFlight.delete(name));
          inFlight.set(name, p);
        }
        if (inFlight.size) await Promise.race([...inFlight.values()]);
        if (pending.size || inFlight.size) return schedule();
      }

      try {
        await schedule();
      } catch (e) {
        emit({ type: 'error', message: e.message });
      }

      const history = {
        id: runId,
        pipeline: model.pipeline,
        startedAt: Date.now(),
        states: JSON.parse(JSON.stringify(states, (k, v) => (k === 'logs' ? undefined : v))),
        durations: {},
        fault,
        rollback: ctx.rollbackTriggered,
      };
      for (const [n, st] of Object.entries(states)) {
        history.durations[n] = st.elapsed || 0;
      }
      emit({ type: 'build_end', history, states });
      running = null;
      return { ok: true, history, states, ctx };
    }

    function approveManual(jobName) {
      if (!running) return false;
      const w = running.ctx.manualWaiters[jobName];
      if (!w) return false;
      w.resolve();
      delete running.ctx.manualWaiters[jobName];
      return true;
    }

    function getRunning() { return running; }

    function subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    return {
      JobStatus,
      FaultMode,
      executePipeline,
      approveManual,
      getRunning,
      subscribe,
      getNextBuildNo: () => buildNo + 1,
      setBuildNo: n => { buildNo = n; },
    };
  }

  const Engine = { createRunner, JobStatus, FaultMode };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Engine;
  }
  global.PipeOpsEngine = Engine;
})(typeof window !== 'undefined' ? window : global);