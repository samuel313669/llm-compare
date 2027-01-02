/* ============================================================================
 * GitGraph Playground · 预设仓库与 4 个闯关关卡（阶段三）
 * 每个关卡提供：
 *   - setup()  -> { repo, ctx }   初始仓库与关键提交哈希
 *   - checks(repo, ctx) -> [{label, done}]  实时拓扑检查清单（全部完成即过关）
 *   - goalSpec -> 用于右侧“目标拓扑”缩略图的符号化仓库
 * ========================================================================== */
(function (root) {
  'use strict';

  const GG = (root.GG = root.GG || {});
  const BASE = Date.UTC(2026, 11, 18, 1, 0, 0); // 2026-12-18 09:00 CST，预设提交的基准时间

  function build(spec) {
    return GG.buildRepoFromSpec(Object.assign({ baseTime: BASE }, spec));
  }

  function commitOf(repo, hash) {
    return hash && repo.commits[hash] ? repo.commits[hash] : null;
  }

  /* ------------------------------ 自由沙盒预设 ------------------------------ */

  const SANDBOX_SPEC = {
    commits: [
      { key: 'init', message: 'chore: 初始化项目', parents: [], branch: 'main' },
      { key: 'layout', message: 'feat: 搭建首页布局', parents: ['init'], branch: 'main' },
      { key: 'nav', message: 'feat: 实现顶部导航栏', parents: ['layout'], branch: 'main' },
      { key: 'login', message: 'feat: 新增登录表单', parents: ['layout'], branch: 'feature/login' },
      { key: 'validate', message: 'fix: 校验手机号格式', parents: ['login'], branch: 'feature/login' }
    ],
    branches: { main: 'nav', 'feature/login': 'validate' },
    tags: { 'v0.1.0': 'layout' },
    head: { branch: 'main' }
  };

  /* ------------------------------ 第 1 关：创建分支并合并 ------------------------------ */

  const level1 = {
    id: 1,
    short: '分支合并',
    icon: '⑂',
    title: '创建分支并合并',
    eyebrow: '第 1 关 · 共 4 关',
    story: '你刚接手一个刚起步的项目：main 上只有一次「初始化项目」提交。现在要并行推进两件事——在 feature 分支上开发新功能，main 上也有一个小改动要提交，最后把功能分支合回 main。',
    objective: '从 main 创建 feature 分支并在其上提交一次；切回 main 也提交一次；最后把 feature 合并进 main，得到一个双父节点的合并提交。',
    hints: [
      'git checkout -b feature',
      'git commit -m "feat: 开发新功能"',
      'git checkout main',
      'git commit -m "chore: main 侧的小改动"',
      'git merge feature'
    ],
    encouragement: '第一关轻松拿下！你已经掌握了分支的创建、切换与合并——这是所有 Git 协作的起点。',
    goalSpec: {
      commits: [
        { key: 'root', message: '初始化项目', parents: [], branch: 'main' },
        { key: 'm1', message: 'main 侧提交', parents: ['root'], branch: 'main' },
        { key: 'f1', message: 'feature 提交', parents: ['root'], branch: 'feature' },
        { key: 'mg', message: 'Merge feature', parents: ['m1', 'f1'], branch: 'main' }
      ],
      branches: { main: 'mg', feature: 'f1' },
      head: { branch: 'main' }
    },
    setup() {
      const built = build({
        commits: [
          { key: 'root', message: 'chore: 初始化项目', parents: [], branch: 'main' }
        ],
        branches: { main: 'root' },
        head: { branch: 'main' }
      });
      return { repo: built.repo, ctx: { root: built.map.root } };
    },
    checks(repo, ctx) {
      const F = repo.branches.feature;
      const M = repo.branches.main;
      const fCommit = commitOf(repo, F);
      const mCommit = commitOf(repo, M);
      // main 侧的新提交：合并前是 M 本身；合并后是合并提交的第一父
      const mainSide = mCommit && mCommit.parents.length === 2 ? mCommit.parents[0] : M;
      const mainSideCommit = commitOf(repo, mainSide);
      const featureOk = !!(F && F !== ctx.root && fCommit &&
        fCommit.parents.length === 1 && fCommit.parents[0] === ctx.root);
      const mainOk = !!(M && M !== ctx.root && mainSideCommit &&
        mainSideCommit.parents.length === 1 && mainSideCommit.parents[0] === ctx.root &&
        mainSide !== F);
      const mergeOk = !!(M && fCommit && mCommit &&
        mCommit.parents.length === 2 &&
        mCommit.parents[0] === mainSide && mCommit.parents[1] === F &&
        mainSideCommit && mainSideCommit.parents.length === 1 && mainSideCommit.parents[0] === ctx.root &&
        fCommit.parents.length === 1 && fCommit.parents[0] === ctx.root);
      return [
        { label: '创建 feature 分支，并指向一个基于初始提交的新提交', done: featureOk },
        { label: 'main 上也有一个基于初始提交的新提交', done: mainOk },
        { label: '把 feature 合并进 main，产生双父节点合并提交', done: mergeOk }
      ];
    }
  };

  /* ------------------------------ 第 2 关：线性整理 Rebase 变基 ------------------------------ */

  const level2 = {
    id: 2,
    short: 'Rebase 变基',
    icon: '⤴',
    title: '线性整理：Rebase 变基',
    eyebrow: '第 2 关 · 共 4 关',
    story: 'feature 分支从「搭建首页布局」分叉后提交了两次；与此同时 main 已经往前推进了「实现顶部导航栏」。现在希望 feature 的历史接到 main 最新提交之后，让提交图变成一条干净的直线。',
    objective: '切到 feature，把它的两个独有提交按顺序重放到 main 之上。原来的两个提交会灰显为悬空历史——这正是 Rebase “复制重写”的本质。',
    hints: [
      'git checkout feature',
      'git rebase main',
      '观察图中灰显的旧提交：分支指针已经移到复制出的新提交上'
    ],
    encouragement: '漂亮！Rebase 把分叉历史整理成了一条干净的直线，旧提交灰显的瞬间就是你理解“复制重写”的时刻。',
    goalSpec: {
      commits: [
        { key: 'c1', message: '初始化项目', parents: [], branch: 'main' },
        { key: 'c2', message: '搭建首页布局', parents: ['c1'], branch: 'main' },
        { key: 'c3', message: '实现顶部导航栏', parents: ['c2'], branch: 'main' },
        { key: 'f1', message: '新增登录表单', parents: ['c2'], branch: 'feature' },
        { key: 'f2', message: '校验手机号格式', parents: ['f1'], branch: 'feature' },
        { key: 'g1', message: '新增登录表单', parents: ['c3'], branch: 'feature' },
        { key: 'g2', message: '校验手机号格式', parents: ['g1'], branch: 'feature' }
      ],
      branches: { main: 'c3', feature: 'g2' },
      head: { branch: 'feature' }
    },
    setup() {
      const built = build({
        commits: [
          { key: 'c1', message: 'chore: 初始化项目', parents: [], branch: 'main' },
          { key: 'c2', message: 'feat: 搭建首页布局', parents: ['c1'], branch: 'main' },
          { key: 'c3', message: 'feat: 实现顶部导航栏', parents: ['c2'], branch: 'main' },
          { key: 'f1', message: 'feat: 新增登录表单', parents: ['c2'], branch: 'feature' },
          { key: 'f2', message: 'fix: 校验手机号格式', parents: ['f1'], branch: 'feature' }
        ],
        branches: { main: 'c3', feature: 'f2' },
        head: { branch: 'feature' }
      });
      const m = built.map;
      return {
        repo: built.repo,
        ctx: { c1: m.c1, c2: m.c2, c3: m.c3, f1: m.f1, f2: m.f2 }
      };
    },
    checks(repo, ctx) {
      const F = repo.branches.feature;
      const fTip = commitOf(repo, F);
      const p1 = fTip && fTip.parents.length === 1 ? fTip.parents[0] : null;
      const first = commitOf(repo, p1);
      const reach = GG.getReachable(repo);
      const mainOk = repo.branches.main === ctx.c3;
      const linearOk = !!(F && F !== ctx.c3 && fTip && first &&
        fTip.parents.length === 1 && first.parents.length === 1 &&
        first.parents[0] === ctx.c3 &&
        fTip.message === 'fix: 校验手机号格式' &&
        first.message === 'feat: 新增登录表单');
      const danglingOk = !reach.has(ctx.f1) && !reach.has(ctx.f2) &&
        !!repo.commits[ctx.f1] && !!repo.commits[ctx.f2];
      return [
        { label: 'main 保持在「实现顶部导航栏」不动', done: mainOk },
        { label: 'feature 的两个提交按序接到 main 之后，历史成一条直线', done: linearOk },
        { label: '旧的 feature 提交变为灰色悬空历史（旧提交对象仍保留）', done: danglingOk }
      ];
    }
  };

  /* ------------------------------ 第 3 关：Cherry-pick 精准修 Bug ------------------------------ */

  const level3 = {
    id: 3,
    short: 'Cherry-pick',
    icon: '✂',
    title: 'Cherry-pick 精准修 Bug',
    eyebrow: '第 3 关 · 共 4 关',
    story: 'feature/exp 是实验分支，里面塞满了实验性改动，但夹着一个宝贵的修复「fix: 修复支付回调 Bug」。main 已经发布了 v1.0，现在只想把这一条修复摘到 main 上，绝不能把实验代码带进来。',
    objective: '切回 main，用 cherry-pick 只摘取「fix: 修复支付回调 Bug」这个提交，接在 v1.0 之上；feature/exp 分支必须保持原样。',
    hints: [
      'git checkout main',
      '在画布上点击「fix: 修复支付回调 Bug」节点，把它的短哈希填入终端（或 git log 查看）',
      'git cherry-pick <修复提交的短哈希>',
      'feature/exp 应保持原样不动'
    ],
    encouragement: '精准制导！Cherry-pick 只摘取需要的提交，干净利落，丝毫不污染主分支。',
    goalSpec: {
      commits: [
        { key: 'c1', message: '初始化项目', parents: [], branch: 'main' },
        { key: 'c2', message: '首页布局', parents: ['c1'], branch: 'main' },
        { key: 'c3', message: '发布 v1.0', parents: ['c2'], branch: 'main' },
        { key: 'e1', message: '尝试新缓存方案', parents: ['c3'], branch: 'feature/exp' },
        { key: 'e2', message: '修复支付回调 Bug', parents: ['e1'], branch: 'feature/exp' },
        { key: 'e3', message: '缓存原型收尾', parents: ['e2'], branch: 'feature/exp' },
        { key: 'pick', message: '修复支付回调 Bug', parents: ['c3'], branch: 'main' }
      ],
      branches: { main: 'pick', 'feature/exp': 'e3' },
      head: { branch: 'main' }
    },
    setup() {
      const built = build({
        commits: [
          { key: 'c1', message: 'chore: 初始化项目', parents: [], branch: 'main' },
          { key: 'c2', message: 'feat: 首页布局', parents: ['c1'], branch: 'main' },
          { key: 'c3', message: 'release: 发布 v1.0', parents: ['c2'], branch: 'main' },
          { key: 'e1', message: 'experiment: 尝试新缓存方案', parents: ['c3'], branch: 'feature/exp' },
          { key: 'e2', message: 'fix: 修复支付回调 Bug', parents: ['e1'], branch: 'feature/exp' },
          { key: 'e3', message: 'experiment: 缓存原型收尾', parents: ['e2'], branch: 'feature/exp' }
        ],
        branches: { main: 'c3', 'feature/exp': 'e3' },
        head: { branch: 'feature/exp' }
      });
      const m = built.map;
      return {
        repo: built.repo,
        ctx: { c1: m.c1, c2: m.c2, c3: m.c3, e1: m.e1, e2: m.e2, e3: m.e3 }
      };
    },
    checks(repo, ctx) {
      const M = repo.branches.main;
      const mc = commitOf(repo, M);
      const expTip = repo.branches['feature/exp'];
      const e3 = commitOf(repo, ctx.e3);
      const e2 = commitOf(repo, ctx.e2);
      const e1 = commitOf(repo, ctx.e1);
      const pickOk = !!(M && M !== ctx.c3 && mc && mc.message === 'fix: 修复支付回调 Bug');
      const baseOk = !!(mc && mc.parents.length === 1 && mc.parents[0] === ctx.c3);
      const expOk = !!(expTip === ctx.e3 && e3 && e2 && e1 &&
        e3.parents.length === 1 && e3.parents[0] === ctx.e2 &&
        e2.parents.length === 1 && e2.parents[0] === ctx.e1 &&
        e1.parents.length === 1 && e1.parents[0] === ctx.c3);
      return [
        { label: 'main 顶端新增了「fix: 修复支付回调 Bug」提交', done: pickOk },
        { label: '该修复提交直接基于 v1.0，没有带入实验性改动', done: baseOk },
        { label: 'feature/exp 分支保持原样，没有被移动或改写', done: expOk }
      ];
    }
  };

  /* ------------------------------ 第 4 关：Reset vs Revert 急救 ------------------------------ */

  const level4 = {
    id: 4,
    short: 'Reset vs Revert',
    icon: '↩',
    title: 'Reset vs Revert 急救',
    eyebrow: '第 4 关 · 共 4 关',
    story: 'main 顶端刚刚误提交了「debug: 临时加入调试日志」，而 wip 分支也停留在同一个提交上。团队约定：共享的 main 不能改写历史，要用 revert 追加反向提交；而本地未共享的 wip 可以直接用 reset 把分支指针回退。',
    objective: '在 main 上 revert 误提交；把 wip 分支 reset --hard 回退到「feat: 订单列表」；最后让 HEAD 停留在 main。',
    hints: [
      '当前已在 main：git revert HEAD（或点击「临时加入调试日志」节点后 git revert <短哈希>）',
      'git checkout wip',
      'git reset --hard HEAD~1（或 git reset --hard <订单列表提交的短哈希>）',
      'git checkout main，让 HEAD 回到 main'
    ],
    encouragement: '急救成功！Reset 改写指针、Revert 追加反向提交——何时用哪一个，你已经心里有数了。',
    goalSpec: {
      commits: [
        { key: 'c1', message: '初始化项目', parents: [], branch: 'main' },
        { key: 'c2', message: '用户中心', parents: ['c1'], branch: 'main' },
        { key: 'c3', message: '订单列表', parents: ['c2'], branch: 'main' },
        { key: 'c4', message: '临时加入调试日志', parents: ['c3'], branch: 'main' },
        { key: 'rev', message: 'Revert 调试日志', parents: ['c4'], branch: 'main' }
      ],
      branches: { main: 'rev', wip: 'c3' },
      head: { branch: 'main' }
    },
    setup() {
      const built = build({
        commits: [
          { key: 'c1', message: 'chore: 初始化项目', parents: [], branch: 'main' },
          { key: 'c2', message: 'feat: 用户中心', parents: ['c1'], branch: 'main' },
          { key: 'c3', message: 'feat: 订单列表', parents: ['c2'], branch: 'main' },
          { key: 'c4', message: 'debug: 临时加入调试日志', parents: ['c3'], branch: 'main' }
        ],
        branches: { main: 'c4', wip: 'c4' },
        head: { branch: 'main' }
      });
      const m = built.map;
      return {
        repo: built.repo,
        ctx: { c1: m.c1, c2: m.c2, c3: m.c3, c4: m.c4 }
      };
    },
    checks(repo, ctx) {
      const M = repo.branches.main;
      const mc = commitOf(repo, M);
      const c4 = commitOf(repo, ctx.c4);
      const c3 = commitOf(repo, ctx.c3);
      const c2 = commitOf(repo, ctx.c2);
      const c1 = commitOf(repo, ctx.c1);
      const revertOk = !!(M && M !== ctx.c4 && mc && mc.parents.length === 1 &&
        mc.parents[0] === ctx.c4 && /^Revert "/.test(mc.message));
      const targetOk = !!(mc && mc.message.indexOf('临时加入调试日志') !== -1 &&
        (mc.revertOf === ctx.c4 || mc.sourceHash === ctx.c4 || mc.message === 'Revert "debug: 临时加入调试日志"'));
      const wipOk = repo.branches.wip === ctx.c3;
      const headOk = repo.head.type === 'branch' && repo.head.name === 'main';
      const historyOk = !!(c4 && c3 && c2 && c1 &&
        c4.parents.length === 1 && c4.parents[0] === ctx.c3 &&
        c3.parents.length === 1 && c3.parents[0] === ctx.c2 &&
        c2.parents.length === 1 && c2.parents[0] === ctx.c1 &&
        c1.parents.length === 0);
      return [
        { label: '在 main 上追加了 Revert 反向提交（没有改写 main 历史）', done: revertOk },
        { label: '反向提交撤销的是误提交「debug: 临时加入调试日志」', done: targetOk },
        { label: 'wip 分支被 reset --hard 回退到「feat: 订单列表」', done: wipOk },
        { label: 'HEAD 回到 main，原有提交链 c1 → c2 → c3 → c4 完整保留', done: headOk && historyOk && repo.branches.main === M }
      ];
    }
  };

  const LEVELS = [level1, level2, level3, level4];

  GG.SANDBOX = {
    spec: SANDBOX_SPEC,
    build() {
      return build(SANDBOX_SPEC).repo;
    }
  };
  GG.LEVELS = LEVELS;
  GG.getLevel = function (id) {
    return LEVELS.find(function (l) { return l.id === Number(id); }) || null;
  };
  GG.buildGoalRepo = function (level) {
    return build(level.goalSpec).repo;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);