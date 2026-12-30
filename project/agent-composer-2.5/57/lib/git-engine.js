/**
 * In-memory Git DAG engine (no DOM). Used by tests and bundled into index.html.
 */

function randomHash(existing) {
  const chars = "0123456789abcdef";
  for (let attempt = 0; attempt < 1000; attempt++) {
    let h = "";
    for (let i = 0; i < 7; i++) h += chars[(Math.random() * 16) | 0];
    if (!existing.has(h)) return h;
  }
  throw new Error("Could not generate unique commit hash");
}

export function createInitialState(seedCommits) {
  const commits = new Map();
  const branches = new Map();
  const tags = new Map();
  let head = { mode: "attached", branch: "main" };

  const addCommit = (message, parents, opts = {}) => {
    const hash = opts.hash || randomHash(commits);
    const c = {
      hash,
      message,
      parents: [...parents],
      timestamp: opts.timestamp ?? Date.now(),
      ghost: !!opts.ghost,
    };
    commits.set(hash, c);
    return hash;
  };

  if (seedCommits && seedCommits.length) {
    for (const s of seedCommits) {
      addCommit(s.message, s.parents || [], { hash: s.hash, timestamp: s.timestamp, ghost: s.ghost });
    }
  } else {
    addCommit("Initial commit", [], { hash: "a1b2c3d" });
  }

  const allHashes = [...commits.keys()];
  const root = seedCommits?.length
    ? allHashes.find((h) => commits.get(h).parents.length === 0) || allHashes[0]
    : "a1b2c3d";

  branches.set("main", root);
  if (seedCommits?.preset === "sandbox") {
    const c1 = addCommit("Add readme", [root], { hash: "b2c3d4e" });
    branches.set("main", c1);
    const c2 = addCommit("Start feature", [c1], { hash: "c3d4e5f" });
    branches.set("feature", c2);
    const c3 = addCommit("Update main", [c1], { hash: "d4e5f6a" });
    branches.set("main", c3);
    head = { mode: "attached", branch: "main" };
  }

  return {
    commits,
    branches,
    tags,
    head,
    undoStack: [],
    lastMessage: null,
  };
}

export function cloneState(state) {
  const commits = new Map();
  for (const [h, c] of state.commits) {
    commits.set(h, { ...c, parents: [...c.parents] });
  }
  return {
    commits,
    branches: new Map(state.branches),
    tags: new Map(state.tags),
    head: { ...state.head },
    undoStack: [...state.undoStack],
    lastMessage: state.lastMessage,
  };
}

export function pushUndo(state) {
  const snap = cloneState(state);
  snap.undoStack = [];
  state.undoStack.push(snap);
  if (state.undoStack.length > 100) state.undoStack.shift();
}

export function getHeadCommit(state) {
  if (state.head.mode === "attached") {
    const b = state.branches.get(state.head.branch);
    if (!b) throw new Error(`fatal: not a valid branch: '${state.head.branch}'`);
    return b;
  }
  return state.head.commit;
}

export function resolveRef(state, ref, nthParent = 1) {
  if (!ref) throw new Error("invalid ref");
  const r = ref.trim();

  if (r === "HEAD") {
    return getHeadCommit(state);
  }

  if (state.branches.has(r)) return state.branches.get(r);
  if (state.tags.has(r)) return state.tags.get(r);

  const tilde = r.match(/^(.+?)~(\d+)$/);
  if (tilde) {
    let cur = resolveRef(state, tilde[1]);
    let n = parseInt(tilde[2], 10);
    while (n > 0) {
      const c = state.commits.get(cur);
      if (!c || !c.parents.length) throw new Error(`fatal: invalid ancestor ref '${ref}'`);
      cur = c.parents[0];
      n--;
    }
    return cur;
  }

  const caret = r.match(/^(.+?)\^(\d*)$/);
  if (caret) {
    const base = resolveRef(state, caret[1]);
    const idx = caret[2] === "" ? 1 : parseInt(caret[2], 10);
    const c = state.commits.get(base);
    if (!c || idx < 1 || idx > c.parents.length) {
      throw new Error(`fatal: invalid parent ref '${ref}'`);
    }
    return c.parents[idx - 1];
  }


  const hash = findCommitByPrefix(state, r);
  if (hash) return hash;

  throw new Error(`fatal: invalid reference '${ref}'`);
}

function findCommitByPrefix(state, prefix) {
  const lower = prefix.toLowerCase();
  const matches = [...state.commits.keys()].filter((h) => h.startsWith(lower));
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) throw new Error(`fatal: ambiguous prefix '${prefix}'`);
  return null;
}

export function isAncestor(state, ancestor, descendant) {
  if (ancestor === descendant) return true;
  const seen = new Set();
  const stack = [descendant];
  while (stack.length) {
    const h = stack.pop();
    if (h === ancestor) return true;
    if (seen.has(h)) continue;
    seen.add(h);
    const c = state.commits.get(h);
    if (c) stack.push(...c.parents);
  }
  return false;
}

function commitsReachableFrom(state, start, exclude) {
  const out = new Set();
  const stack = [start];
  while (stack.length) {
    const h = stack.pop();
    if (exclude && exclude.has(h)) continue;
    if (out.has(h)) continue;
    out.add(h);
    const c = state.commits.get(h);
    if (c) stack.push(...c.parents);
  }
  return out;
}

function linearizeBranchCommits(state, tip, stopAt) {
  const list = [];
  let cur = tip;
  while (cur && cur !== stopAt) {
    list.push(cur);
    const c = state.commits.get(cur);
    if (!c || !c.parents.length) break;
    cur = c.parents[0];
  }
  return list.reverse();
}

export function executeGitCommand(state, input) {
  const line = input.trim();
  if (!line) return { ok: false, error: "empty command" };
  if (line === "undo") return undo(state);

  const parts = tokenize(line);
  if (parts[0] !== "git") return { ok: false, error: `unknown command: ${parts[0]}` };

  try {
    pushUndo(state);
    const result = dispatchGit(state, parts.slice(1));
    if (!result.ok) {
      state.undoStack.pop();
    }
    return result;
  } catch (e) {
    state.undoStack.pop();
    return { ok: false, error: e.message };
  }
}

function tokenize(line) {
  const parts = [];
  let cur = "";
  let inQuote = false;
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === quote) inQuote = false;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      inQuote = true;
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        parts.push(cur);
        cur = "";
      }
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

function undo(state) {
  if (!state.undoStack.length) return { ok: false, error: "nothing to undo" };
  const prev = state.undoStack.pop();
  state.commits = prev.commits;
  state.branches = prev.branches;
  state.tags = prev.tags;
  state.head = prev.head;
  state.lastMessage = prev.lastMessage;
  state.undoStack = prev.undoStack;
  return { ok: true, message: "Undid last command." };
}

function dispatchGit(state, args) {
  if (!args.length) return { ok: false, error: "usage: git <command>" };
  const cmd = args[0];

  if (cmd === "commit") return cmdCommit(state, args.slice(1));
  if (cmd === "branch") return cmdBranch(state, args.slice(1));
  if (cmd === "checkout") return cmdCheckout(state, args.slice(1));
  if (cmd === "switch") return cmdSwitch(state, args.slice(1));
  if (cmd === "merge") return cmdMerge(state, args.slice(1));
  if (cmd === "rebase") return cmdRebase(state, args.slice(1));
  if (cmd === "cherry-pick") return cmdCherryPick(state, args.slice(1));
  if (cmd === "reset") return cmdReset(state, args.slice(1));
  if (cmd === "revert") return cmdRevert(state, args.slice(1));
  if (cmd === "tag") return cmdTag(state, args.slice(1));

  return { ok: false, error: `unknown git command '${cmd}'` };
}

function cmdCommit(state, args) {
  let message = "Commit";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-m" && args[i + 1]) {
      message = args[++i];
    }
  }
  const parent = getHeadCommit(state);
  const hash = randomHash(state.commits);
  state.commits.set(hash, {
    hash,
    message,
    parents: [parent],
    timestamp: Date.now(),
    ghost: false,
  });
  if (state.head.mode === "attached") {
    state.branches.set(state.head.branch, hash);
  } else {
    state.head = { mode: "detached", commit: hash };
  }
  state.lastMessage = `Created commit ${hash}: ${message}`;
  return { ok: true, message: state.lastMessage, hash };
}

function cmdBranch(state, args) {
  if (!args.length) {
    const current = state.head.mode === "attached" ? state.head.branch : null;
    const lines = [...state.branches.keys()].map((name) => {
      const mark = name === current ? "* " : "  ";
      return `${mark}${name}`;
    });
    state.lastMessage = lines.join("\n");
    return { ok: true, message: state.lastMessage };
  }
  if (args[0] === "-d") {
    const name = args[1];
    if (!name) return { ok: false, error: "branch name required" };
    if (!state.branches.has(name)) return { ok: false, error: `branch '${name}' not found` };
    if (state.head.mode === "attached" && state.head.branch === name) {
      return { ok: false, error: `cannot delete checked out branch '${name}'` };
    }
    const tip = state.branches.get(name);
    const headTip = getHeadCommit(state);
    if (!isAncestor(state, tip, headTip) && tip !== headTip) {
      return { ok: false, error: `branch '${name}' is not fully merged` };
    }
    state.branches.delete(name);
    state.lastMessage = `Deleted branch ${name}`;
    return { ok: true, message: state.lastMessage };
  }
  if (args[0] === "-f") {
    const name = args[1];
    const target = args[2];
    if (!name || !target) return { ok: false, error: "usage: git branch -f <name> <target>" };
    const hash = resolveRef(state, target);
    state.branches.set(name, hash);
    state.lastMessage = `Branch '${name}' forced to ${hash.slice(0, 7)}`;
    return { ok: true, message: state.lastMessage };
  }
  const name = args[0];
  if (state.branches.has(name)) return { ok: false, error: `branch '${name}' already exists` };
  const at = getHeadCommit(state);
  state.branches.set(name, at);
  state.lastMessage = `Created branch '${name}' at ${at.slice(0, 7)}`;
  return { ok: true, message: state.lastMessage };
}

function cmdCheckout(state, args) {
  if (args[0] === "-b") {
    const name = args[1];
    if (!name) return { ok: false, error: "usage: git checkout -b <name>" };
    if (state.branches.has(name)) return { ok: false, error: `branch '${name}' already exists` };
    const at = getHeadCommit(state);
    state.branches.set(name, at);
    state.head = { mode: "attached", branch: name };
    state.lastMessage = `Switched to a new branch '${name}'`;
    return { ok: true, message: state.lastMessage };
  }
  const ref = args.join(" ");
  if (!ref) return { ok: false, error: "ref required" };
  return checkoutRef(state, ref);
}

function cmdSwitch(state, args) {
  if (args[0] === "-c") {
    const name = args[1];
    return cmdCheckout(state, ["-b", name]);
  }
  const ref = args[0];
  if (!ref) return { ok: false, error: "ref required" };
  return checkoutRef(state, ref);
}

function checkoutRef(state, ref) {
  if (state.branches.has(ref)) {
    state.head = { mode: "attached", branch: ref };
    state.lastMessage = `Switched to branch '${ref}'`;
    return { ok: true, message: state.lastMessage };
  }
  const hash = resolveRef(state, ref);
  state.head = { mode: "detached", commit: hash };
  state.lastMessage = `HEAD detached at ${hash.slice(0, 7)}`;
  return { ok: true, message: state.lastMessage, detached: true };
}

function cmdMerge(state, args) {
  const branchName = args[0];
  if (!branchName) return { ok: false, error: "usage: git merge <branch>" };
  if (state.head.mode !== "attached") {
    return { ok: false, error: "merge not allowed in detached HEAD" };
  }
  if (!state.branches.has(branchName)) {
    return { ok: false, error: `branch '${branchName}' not found` };
  }
  const current = state.head.branch;
  const ourTip = state.branches.get(current);
  const theirTip = state.branches.get(branchName);
  if (ourTip === theirTip) {
    state.lastMessage = "Already up to date.";
    return { ok: true, message: state.lastMessage, mergeType: "none" };
  }
  if (isAncestor(state, ourTip, theirTip)) {
    state.branches.set(current, theirTip);
    state.lastMessage = `Fast-forward merge: '${current}' now at ${theirTip.slice(0, 7)}`;
    return { ok: true, message: state.lastMessage, mergeType: "fast-forward" };
  }
  if (isAncestor(state, theirTip, ourTip)) {
    state.lastMessage = "Already up to date.";
    return { ok: true, message: state.lastMessage, mergeType: "none" };
  }
  const hash = randomHash(state.commits);
  state.commits.set(hash, {
    hash,
    message: `Merge branch '${branchName}' into ${current}`,
    parents: [ourTip, theirTip],
    timestamp: Date.now(),
    ghost: false,
  });
  state.branches.set(current, hash);
  state.lastMessage = `Merge commit created (${hash.slice(0, 7)}): merge branch '${branchName}'`;
  return { ok: true, message: state.lastMessage, mergeType: "merge-commit", hash };
}

function cmdRebase(state, args) {
  const ontoRef = args[0];
  if (!ontoRef) return { ok: false, error: "usage: git rebase <onto>" };
  if (state.head.mode !== "attached") {
    return { ok: false, error: "rebase not allowed in detached HEAD" };
  }
  const branch = state.head.branch;
  const tip = state.branches.get(branch);
  const onto = resolveRef(state, ontoRef);
  if (tip === onto) {
    state.lastMessage = "Current branch is up to date.";
    return { ok: true, message: state.lastMessage };
  }

  const ontoAncestors = commitsReachableFrom(state, onto);
  const toReplay = [];
  let cur = tip;
  while (cur && !ontoAncestors.has(cur)) {
    toReplay.push(cur);
    const c = state.commits.get(cur);
    if (!c || !c.parents.length) break;
    cur = c.parents[0];
  }
  toReplay.reverse();

  for (const oldHash of toReplay) {
    const old = state.commits.get(oldHash);
    old.ghost = true;
  }

  let parent = onto;
  const newHashes = [];
  for (const oldHash of toReplay) {
    const old = state.commits.get(oldHash);
    const hash = randomHash(state.commits);
    state.commits.set(hash, {
      hash,
      message: old.message,
      parents: [parent],
      timestamp: Date.now(),
      ghost: false,
      rebasedFrom: oldHash,
    });
    parent = hash;
    newHashes.push(hash);
  }

  if (newHashes.length) state.branches.set(branch, parent);
  state.lastMessage = `Rebased '${branch}' onto ${onto.slice(0, 7)} (${toReplay.length} commits replayed)`;
  return { ok: true, message: state.lastMessage, replayed: toReplay.length };
}

function cmdCherryPick(state, args) {
  const ref = args[0];
  if (!ref) return { ok: false, error: "usage: git cherry-pick <commit>" };
  const src = resolveRef(state, ref);
  const srcCommit = state.commits.get(src);
  const parent = getHeadCommit(state);
  const hash = randomHash(state.commits);
  state.commits.set(hash, {
    hash,
    message: srcCommit.message,
    parents: [parent],
    timestamp: Date.now(),
    ghost: false,
    cherryPickedFrom: src,
  });
  if (state.head.mode === "attached") {
    state.branches.set(state.head.branch, hash);
  } else {
    state.head = { mode: "detached", commit: hash };
  }
  state.lastMessage = `Cherry-pick ${src.slice(0, 7)} → ${hash.slice(0, 7)}`;
  return { ok: true, message: state.lastMessage, hash };
}

function cmdReset(state, args) {
  if (args[0] !== "--hard") {
    return { ok: false, error: "only 'git reset --hard <ref>' is supported in this playground" };
  }
  const ref = args[1];
  if (!ref) return { ok: false, error: "ref required" };
  const hash = resolveRef(state, ref);
  if (state.head.mode === "attached") {
    state.branches.set(state.head.branch, hash);
  } else {
    state.head = { mode: "detached", commit: hash };
  }
  state.lastMessage = `HEAD is now at ${hash.slice(0, 7)}`;
  return { ok: true, message: state.lastMessage };
}

function cmdRevert(state, args) {
  const ref = args[0];
  if (!ref) return { ok: false, error: "usage: git revert <commit>" };
  const src = resolveRef(state, ref);
  const parent = getHeadCommit(state);
  const hash = randomHash(state.commits);
  state.commits.set(hash, {
    hash,
    message: `Revert "${state.commits.get(src).message}"`,
    parents: [parent],
    timestamp: Date.now(),
    ghost: false,
    reverts: src,
  });
  if (state.head.mode === "attached") {
    state.branches.set(state.head.branch, hash);
  } else {
    state.head = { mode: "detached", commit: hash };
  }
  state.lastMessage = `Reverted ${src.slice(0, 7)} as new commit ${hash.slice(0, 7)}`;
  return { ok: true, message: state.lastMessage, hash };
}

function cmdTag(state, args) {
  const name = args[0];
  if (!name) return { ok: false, error: "usage: git tag <name>" };
  if (state.tags.has(name)) return { ok: false, error: `tag '${name}' already exists` };
  const at = getHeadCommit(state);
  state.tags.set(name, at);
  state.lastMessage = `Tagged '${name}' at ${at.slice(0, 7)}`;
  return { ok: true, message: state.lastMessage };
}

/** Serialize topology for challenge checks: branches + head + commit parent map */
export function snapshotTopology(state) {
  const commits = {};
  for (const [h, c] of state.commits) {
    if (!c.ghost) {
      commits[h] = { parents: [...c.parents], message: c.message };
    }
  }
  return {
    head: { ...state.head, commit: state.head.mode === "detached" ? state.head.commit : undefined },
    headCommit: getHeadCommit(state),
    branches: Object.fromEntries(state.branches),
    tags: Object.fromEntries(state.tags),
    commits,
    ghosts: [...state.commits.entries()].filter(([, c]) => c.ghost).map(([h]) => h),
  };
}