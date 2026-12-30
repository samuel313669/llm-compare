/* PipeOps — lightweight YAML subset for CI pipelines (no external deps) */
(function (global) {
  'use strict';

  function trimEnd(s) { return s.replace(/\s+$/, ''); }

  function parseFlowSeq(s) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map(p => {
      const t = p.trim();
      const sc = parseScalar(t, 0);
      return sc.value;
    });
  }

  function parseScalar(raw, lineNo) {
    const s = trimEnd(raw);
    if (!s || s === 'null') return { value: null, lineNo };
    if (s === 'true') return { value: true, lineNo };
    if (s === 'false') return { value: false, lineNo };
    if (/^-?\d+$/.test(s)) return { value: parseInt(s, 10), lineNo };
    if (/^-?\d+\.\d+$/.test(s)) return { value: parseFloat(s), lineNo };
    if (s.startsWith('[') && s.endsWith(']')) return { value: parseFlowSeq(s), lineNo };
    const dq = s.match(/^"(.*)"$/);
    if (dq) return { value: dq[1].replace(/\\"/g, '"'), lineNo };
    const sq = s.match(/^'(.*)'$/);
    if (sq) return { value: sq[1], lineNo };
    return { value: s, lineNo };
  }

  function countIndent(line) {
    const m = line.match(/^(\s*)/);
    return m ? m[1].length : 0;
  }

  function stripComment(line) {
    let inS = false;
    let inD = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"' && !inS) inD = !inD;
      else if (c === "'" && !inD) inS = !inS;
      else if (c === '#' && !inS && !inD) return line.slice(0, i);
    }
    return line;
  }

  /** @returns {{ value: any, next: number, lineNo: number } | { error: string, line: number }} */
  function parseBlock(lines, start, baseIndent) {
    let i = start;
    while (i < lines.length) {
      const raw = lines[i];
      const lineNo = i + 1;
      const content = trimEnd(stripComment(raw));
      if (!content.trim()) { i++; continue; }
      const ind = countIndent(content);
      if (ind < baseIndent) break;
      if (ind > baseIndent) {
        return { error: '缩进不一致', line: lineNo };
      }
      const body = content.trim();
      if (body.startsWith('- ')) {
        return parseSeq(lines, i, baseIndent);
      }
      return parseMap(lines, i, baseIndent);
    }
    return { value: null, next: i, lineNo: start + 1 };
  }

  function parseSeq(lines, start, baseIndent) {
    const arr = [];
    let i = start;
    while (i < lines.length) {
      const raw = lines[i];
      const lineNo = i + 1;
      const content = trimEnd(stripComment(raw));
      if (!content.trim()) { i++; continue; }
      const ind = countIndent(content);
      if (ind < baseIndent) break;
      if (ind !== baseIndent || !content.trim().startsWith('- ')) break;
      const rest = content.trim().slice(2);
      if (rest.includes(':') && !rest.startsWith('"') && !rest.startsWith("'")) {
        const colon = rest.indexOf(':');
        const key = rest.slice(0, colon).trim();
        const after = rest.slice(colon + 1).trim();
        if (!after) {
          const child = parseBlock(lines, i + 1, baseIndent + 2);
          if (child.error) return child;
          arr.push({ [key]: child.value });
          i = child.next;
          continue;
        }
        arr.push({ [key]: parseScalar(after, lineNo).value });
        i++;
        continue;
      }
      if (!rest) {
        const child = parseBlock(lines, i + 1, baseIndent + 2);
        if (child.error) return child;
        arr.push(child.value);
        i = child.next;
        continue;
      }
      arr.push(parseScalar(rest, lineNo).value);
      i++;
    }
    return { value: arr, next: i, lineNo: start + 1 };
  }

  function parseMap(lines, start, baseIndent) {
    const map = {};
    let i = start;
    while (i < lines.length) {
      const raw = lines[i];
      const lineNo = i + 1;
      const content = trimEnd(stripComment(raw));
      if (!content.trim()) { i++; continue; }
      const ind = countIndent(content);
      if (ind < baseIndent) break;
      if (ind !== baseIndent) break;
      const body = content.trim();
      const colon = body.indexOf(':');
      if (colon < 0) return { error: '缺少冒号的映射项', line: lineNo };
      const key = body.slice(0, colon).trim();
      const after = body.slice(colon + 1).trim();
      if (!after) {
        const peek = lines[i + 1];
        if (peek && countIndent(trimEnd(stripComment(peek))) > baseIndent) {
          const childInd = countIndent(trimEnd(stripComment(peek)));
          const child = parseBlock(lines, i + 1, childInd);
          if (child.error) return child;
          map[key] = child.value;
          i = child.next;
          continue;
        }
        map[key] = null;
        i++;
        continue;
      }
      if (after === '|' || after === '>') {
        map[key] = after;
        i++;
        continue;
      }
      map[key] = parseScalar(after, lineNo).value;
      i++;
    }
    return { value: map, next: i, lineNo: start + 1 };
  }

  function parseYaml(text) {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const root = parseBlock(lines, 0, 0);
    if (root.error) return { ok: false, error: root.error, line: root.line };
    return { ok: true, data: root.value || {} };
  }

  function needsToArray(v) {
    if (v == null) return [];
    if (Array.isArray(v)) return v.map(String);
    return [String(v)];
  }

  function normalizeJob(name, raw, stages) {
    const j = raw && typeof raw === 'object' ? raw : {};
    const stage = j.stage != null ? String(j.stage) : (stages[0] || 'build');
    return {
      name,
      stage,
      needs: needsToArray(j.needs),
      manual: !!j.manual,
      retry: Math.max(0, parseInt(j.retry, 10) || 0),
      timeout: j.timeout != null ? String(j.timeout) : '30m',
      allow_failure: !!j.allow_failure,
      script: Array.isArray(j.script) ? j.script.map(String) : (j.script ? [String(j.script)] : []),
    };
  }

  function parsePipelineYaml(text) {
    const parsed = parseYaml(text);
    if (!parsed.ok) return { ok: false, error: parsed.error, line: parsed.line };
    const data = parsed.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, error: '根节点必须是映射', line: 1 };
    }
    const pipeline = data.pipeline != null ? String(data.pipeline) : 'Untitled Pipeline';
    const stages = Array.isArray(data.stages) ? data.stages.map(String) : [];
    const jobsRaw = data.jobs;
    if (!jobsRaw || typeof jobsRaw !== 'object' || Array.isArray(jobsRaw)) {
      return { ok: false, error: 'jobs 必须是映射', line: findKeyLine(text, 'jobs') || 1 };
    }
    const jobs = {};
    for (const name of Object.keys(jobsRaw)) {
      jobs[name] = normalizeJob(name, jobsRaw[name], stages);
    }
    const jobNames = new Set(Object.keys(jobs));
    for (const [name, job] of Object.entries(jobs)) {
      for (const dep of job.needs) {
        if (!jobNames.has(dep)) {
          return {
            ok: false,
            error: `Job "${name}" 的 needs 引用未知依赖 "${dep}"`,
            line: findNeedsLine(text, name, dep) || findKeyLine(text, name) || 1,
          };
        }
      }
      if (stages.length && job.stage && !stages.includes(job.stage)) {
        return {
          ok: false,
          error: `Job "${name}" 的 stage "${job.stage}" 不在 stages 列表中`,
          line: findKeyLine(text, name) || 1,
        };
      }
    }
    const cycle = detectCycle(jobs);
    if (cycle) {
      return {
        ok: false,
        error: `检测到循环依赖: ${cycle.join(' → ')}`,
        line: findKeyLine(text, cycle[0]) || 1,
      };
    }
    return { ok: true, pipeline: { pipeline, stages, jobs } };
  }

  function findKeyLine(text, key) {
    const re = new RegExp('^\\s*' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:', 'm');
    const m = text.match(re);
    if (!m) return null;
    return text.slice(0, m.index).split('\n').length;
  }

  function findNeedsLine(text, job, dep) {
    const blockRe = new RegExp('^\\s*' + job.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:[\\s\\S]*?', 'm');
    const bm = text.match(blockRe);
    if (!bm) return null;
    const sub = bm[0];
    const needsRe = new RegExp('needs:\\s*\\[[^\\]]*' + dep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const nm = sub.match(needsRe);
    if (nm) return text.slice(0, bm.index + (nm.index || 0)).split('\n').length;
    return null;
  }

  function detectCycle(jobs) {
    const names = Object.keys(jobs);
    const state = {};
    const stack = [];
    function dfs(n) {
      state[n] = 1;
      stack.push(n);
      for (const d of jobs[n].needs || []) {
        if (!jobs[d]) continue;
        if (state[d] === 1) {
          const idx = stack.indexOf(d);
          return stack.slice(idx).concat([d]);
        }
        if (!state[d]) {
          const c = dfs(d);
          if (c) return c;
        }
      }
      stack.pop();
      state[n] = 2;
      return null;
    }
    for (const n of names) {
      if (!state[n]) {
        const c = dfs(n);
        if (c) return c;
      }
    }
    return null;
  }

  function escStr(s) {
    if (/[:#{}[\],&*?]|^\s|\s$/.test(s) || s === '') return JSON.stringify(s);
    return s;
  }

  function serializePipeline(model) {
    const lines = [];
    lines.push(`pipeline: ${escStr(model.pipeline)}`);
    lines.push('stages:');
    for (const st of model.stages) lines.push(`  - ${st}`);
    lines.push('');
    lines.push('jobs:');
    const jobNames = Object.keys(model.jobs).sort((a, b) => {
      const sa = model.stages.indexOf(model.jobs[a].stage);
      const sb = model.stages.indexOf(model.jobs[b].stage);
      if (sa !== sb) return sa - sb;
      return a.localeCompare(b);
    });
    for (const name of jobNames) {
      const j = model.jobs[name];
      lines.push(`  ${name}:`);
      lines.push(`    stage: ${j.stage}`);
      if (j.needs.length) {
        lines.push(`    needs: [${j.needs.join(', ')}]`);
      }
      if (j.manual) lines.push('    manual: true');
      if (j.retry > 0) lines.push(`    retry: ${j.retry}`);
      if (j.timeout && j.timeout !== '30m') lines.push(`    timeout: ${j.timeout}`);
      if (j.allow_failure) lines.push('    allow_failure: true');
      lines.push('    script:');
      const scripts = j.script.length ? j.script : ['echo "no script"'];
      for (const cmd of scripts) lines.push(`      - ${escStr(cmd)}`);
      lines.push('');
    }
    return lines.join('\n').replace(/\n+$/, '\n');
  }

  function topoLayers(jobs) {
    const names = Object.keys(jobs);
    const depth = {};
    function depDepth(n, seen) {
      if (depth[n] != null) return depth[n];
      if (seen.has(n)) return 0;
      seen.add(n);
      const nd = jobs[n].needs.length
        ? Math.max(...jobs[n].needs.map(d => depDepth(d, seen) + 1))
        : 0;
      depth[n] = nd;
      seen.delete(n);
      return nd;
    }
  const layers = {};
    for (const n of names) {
      const d = depDepth(n, new Set());
      if (!layers[d]) layers[d] = [];
      layers[d].push(n);
    }
    return layers;
  }

  const YamlApi = {
    parseYaml,
    parsePipelineYaml,
    serializePipeline,
    detectCycle,
    topoLayers,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = YamlApi;
  }
  global.PipeOpsYaml = YamlApi;
})(typeof window !== 'undefined' ? window : global);