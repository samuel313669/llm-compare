import { createInitialState, executeGitCommand, snapshotTopology } from "./git-engine.js";

export const CHALLENGES = [
  {
    id: 1,
    title: "创建分支并合并",
    description: "在 main 上创建 feature 分支，提交后切回 main 并快进合并 feature。",
    hint: "git checkout -b feature → git commit → git checkout main → git merge feature",
    setup(commands = []) {
      const s = createInitialState();
      executeGitCommand(s, 'git commit -m "base"');
      for (const c of commands) executeGitCommand(s, c);
      return s;
    },
    check(state) {
      const top = snapshotTopology(state);
      if (!top.branches.main || !top.branches.feature) return false;
      if (top.branches.main !== top.branches.feature) return false;
      if (top.head.mode !== "attached" || top.head.branch !== "main") return false;
      const mainTip = top.branches.main;
      const c = top.commits[mainTip];
      return c && c.parents.length >= 1;
    },
  },
  {
    id: 2,
    title: "线性整理 Rebase 变基",
    description: "将 feature 独有提交 rebase 到 main 顶端，形成线性历史。",
    setup() {
      const s = createInitialState();
      executeGitCommand(s, 'git commit -m "base"');
      executeGitCommand(s, "git branch feature");
      executeGitCommand(s, "git checkout feature");
      executeGitCommand(s, 'git commit -m "work"');
      executeGitCommand(s, "git checkout main");
      executeGitCommand(s, 'git commit -m "main moves"');
      executeGitCommand(s, "git checkout feature");
      return s;
    },
    check(state) {
      const top = snapshotTopology(state);
      const main = top.branches.main;
      const feat = top.branches.feature;
      if (!main || !feat) return false;
      if (main === feat) return false;
      let cur = feat;
      let steps = 0;
      while (top.commits[cur] && steps < 50) {
        if (cur === main) return true;
        const p = top.commits[cur].parents[0];
        if (!p) break;
        cur = p;
        steps++;
      }
      return false;
    },
  },
  {
    id: 3,
    title: "Cherry-pick 精准修 Bug",
    description: "在 bugfix 分支上的修复提交，通过 cherry-pick 摘到 main。",
    setup() {
      const s = createInitialState();
      executeGitCommand(s, 'git commit -m "base"');
      executeGitCommand(s, "git branch bugfix");
      executeGitCommand(s, "git checkout bugfix");
      executeGitCommand(s, 'git commit -m "fix typo"');
      executeGitCommand(s, "git checkout main");
      executeGitCommand(s, 'git commit -m "main only"');
      return s;
    },
    check(state) {
      const top = snapshotTopology(state);
      const tip = top.branches.main;
      if (!tip) return false;
      const msg = top.commits[tip]?.message;
      return msg === "fix typo";
    },
  },
  {
    id: 4,
    title: "Reset vs Revert 急救",
    description: "对错误提交使用 revert（不要用 reset），main 应包含反向提交。",
    setup() {
      const s = createInitialState();
      executeGitCommand(s, 'git commit -m "good"');
      executeGitCommand(s, 'git commit -m "bad change"');
      return s;
    },
    check(state) {
      const top = snapshotTopology(state);
      const tip = top.branches.main;
      if (!tip) return false;
      const msg = top.commits[tip]?.message || "";
      return msg.startsWith('Revert "bad change"');
    },
  },
];

export function initSandboxState() {
  return createInitialState({ preset: "sandbox" });
}