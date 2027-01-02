
(() => {
  "use strict";

  const STATUS_HELP = {
    strength: "力量：攻击伤害增加等同于层数的数值。",
    vulnerable: "易伤：受到的攻击伤害提高 50%。回合结束时层数 -1。",
    weak: "虚弱：造成的攻击伤害降低 25%。回合结束时层数 -1。",
    poison: "中毒：回合开始时失去等同于层数的生命（无视护盾），然后层数 -1。",
    thorns: "荆棘：被攻击时对攻击者造成等同于层数的伤害。",
    metallicize: "金属化：回合结束时获得等同于层数的护盾。"
  };

  const CARDS = {
    strike: { name: "打击", type: "attack", rarity: "basic", cost: 1, target: "enemy",
      desc: u => `造成 ${u ? 9 : 6} 点伤害。`,
      play(c, u, t) { dealAttack(c.player, t, u ? 9 : 6); } },
    defend: { name: "防御", type: "skill", rarity: "basic", cost: 1, target: "self",
      desc: u => `获得 ${u ? 8 : 5} 点护盾。`,
      play(c, u) { gainBlock(c.player, u ? 8 : 5); } },
    bash: { name: "重击", type: "attack", rarity: "basic", cost: 2, target: "enemy",
      desc: u => `造成 ${u ? 10 : 8} 点伤害。施加 ${u ? 3 : 2} 层易伤。`,
      play(c, u, t) { dealAttack(c.player, t, u ? 10 : 8); applyStatus(t, "vulnerable", u ? 3 : 2); } },
    tactics: { name: "战术", type: "skill", rarity: "basic", cost: 0, target: "self",
      desc: u => `抽 ${u ? 3 : 2} 张牌。`,
      play(c, u) { drawCards(u ? 3 : 2); } },
    twin_strike: { name: "连击", type: "attack", rarity: "common", cost: 1, target: "enemy",
      desc: u => `造成 ${u ? 7 : 5} 点伤害 2 次。`,
      play(c, u, t) { const d = u ? 7 : 5; dealAttack(c.player, t, d); dealAttack(c.player, t, d); } },
    cleave: { name: "顺劈", type: "attack", rarity: "common", cost: 1, target: "all",
      desc: u => `对所有敌人造成 ${u ? 11 : 8} 点伤害。`,
      play(c, u) { livingEnemies().forEach(e => dealAttack(c.player, e, u ? 11 : 8)); } },
    pommel: { name: "剑柄打击", type: "attack", rarity: "common", cost: 1, target: "enemy",
      desc: u => `造成 ${u ? 10 : 9} 点伤害。抽 ${u ? 2 : 1} 张牌。`,
      play(c, u, t) { dealAttack(c.player, t, u ? 10 : 9); drawCards(u ? 2 : 1); } },
    lightning: { name: "闪电箭", type: "attack", rarity: "common", cost: 0, target: "enemy",
      desc: u => `造成 ${u ? 6 : 4} 点伤害。`,
      play(c, u, t) { dealAttack(c.player, t, u ? 6 : 4); sfx("zap"); } },
    iron_wave: { name: "铁斩波", type: "attack", rarity: "common", cost: 1, target: "enemy",
      desc: u => `获得 ${u ? 7 : 5} 点护盾。造成 ${u ? 7 : 5} 点伤害。`,
      play(c, u, t) { gainBlock(c.player, u ? 7 : 5); dealAttack(c.player, t, u ? 7 : 5); } },
    shrug: { name: "耸肩无视", type: "skill", rarity: "common", cost: 1, target: "self",
      desc: u => `获得 ${u ? 11 : 8} 点护盾。抽 1 张牌。`,
      play(c, u) { gainBlock(c.player, u ? 11 : 8); drawCards(1); } },
    poison_stab: { name: "淬毒刺", type: "attack", rarity: "common", cost: 1, target: "enemy",
      desc: u => `造成 ${u ? 8 : 6} 点伤害。施加 ${u ? 4 : 3} 层中毒。`,
      play(c, u, t) { dealAttack(c.player, t, u ? 8 : 6); applyStatus(t, "poison", u ? 4 : 3); c.run.stats.poisonApplied += u ? 4 : 3; } },
    clothesline: { name: "锁喉", type: "attack", rarity: "common", cost: 2, target: "enemy",
      desc: u => `造成 ${u ? 14 : 12} 点伤害。施加 ${u ? 3 : 2} 层虚弱。`,
      play(c, u, t) { dealAttack(c.player, t, u ? 14 : 12); applyStatus(t, "weak", u ? 3 : 2); } },
    body_slam: { name: "全身撞击", type: "attack", rarity: "uncommon", cost: u => u ? 0 : 1, target: "enemy",
      desc: u => `造成等同于当前护盾的伤害。${u ? "费用变为 0。" : ""}`,
      play(c, u, t) { dealAttack(c.player, t, c.player.block); } },
    flame_barrier: { name: "火焰屏障", type: "skill", rarity: "uncommon", cost: 2, target: "self",
      desc: u => `获得 ${u ? 16 : 12} 点护盾。本场战斗获得 ${u ? 6 : 4} 层荆棘。`,
      play(c, u) { gainBlock(c.player, u ? 16 : 12); applyStatus(c.player, "thorns", u ? 6 : 4); } },
    deadly_poison: { name: "致命毒雾", type: "skill", rarity: "uncommon", cost: 1, target: "enemy",
      desc: u => `施加 ${u ? 7 : 5} 层中毒。`,
      play(c, u, t) { applyStatus(t, "poison", u ? 7 : 5); c.run.stats.poisonApplied += u ? 7 : 5; } },
    catalyst: { name: "触媒", type: "skill", rarity: "uncommon", cost: 1, target: "enemy", exhaust: u => !u,
      desc: u => `将目标的中毒层数${u ? "变为三倍" : "翻倍"}。${u ? "" : "消耗。"}`,
      play(c, u, t) { t.poison = (t.poison || 0) * (u ? 3 : 2); } },
    offering: { name: "祭品", type: "skill", rarity: "uncommon", cost: 0, target: "self", exhaust: () => true,
      desc: u => `失去 6 点生命。获得 2 点能量。抽 ${u ? 5 : 3} 张牌。消耗。`,
      play(c, u) { loseHp(c.player, 6); c.energy += 2; drawCards(u ? 5 : 3); } },
    bloodletting: { name: "放血", type: "skill", rarity: "uncommon", cost: 0, target: "self",
      desc: u => `失去 3 点生命。获得 ${u ? 3 : 2} 点能量。`,
      play(c, u) { loseHp(c.player, 3); c.energy += u ? 3 : 2; } },
    inflame: { name: "燃烧", type: "power", rarity: "uncommon", cost: 1, target: "self",
      desc: u => `获得 ${u ? 3 : 2} 点力量。`,
      play(c, u) { applyStatus(c.player, "strength", u ? 3 : 2); } },
    metallicize: { name: "金属化", type: "power", rarity: "uncommon", cost: 1, target: "self",
      desc: u => `每回合结束获得 ${u ? 4 : 3} 点护盾。`,
      play(c, u) { applyStatus(c.player, "metallicize", u ? 4 : 3); } },
    seeing_red: { name: "怒视", type: "skill", rarity: "uncommon", cost: u => u ? 0 : 1, target: "self", exhaust: () => true,
      desc: u => `获得 2 点能量。消耗。${u ? "费用变为 0。" : ""}`,
      play(c) { c.energy += 2; } },
    battle_trance: { name: "战斗专注", type: "skill", rarity: "uncommon", cost: 0, target: "self",
      desc: u => `抽 ${u ? 4 : 3} 张牌。本回合不能再抽牌。`,
      play(c, u) { drawCards(u ? 4 : 3); c.noDraw = true; } },
    demon_form: { name: "恶魔形态", type: "power", rarity: "rare", cost: 3, target: "self",
      desc: u => `每回合开始获得 ${u ? 3 : 2} 点力量。`,
      play(c, u) { c.player.demon = (c.player.demon || 0) + (u ? 3 : 2); } },
    bludgeon: { name: "重锤", type: "attack", rarity: "rare", cost: 3, target: "enemy",
      desc: u => `造成 ${u ? 42 : 32} 点伤害。`,
      play(c, u, t) { dealAttack(c.player, t, u ? 42 : 32); } },
    limit_break: { name: "突破极限", type: "skill", rarity: "rare", cost: 1, target: "self", exhaust: u => !u,
      desc: u => `将力量翻倍。${u ? "" : "消耗。"}`,
      play(c) { c.player.strength = (c.player.strength || 0) * 2; } },
    reaper: { name: "死亡收割", type: "attack", rarity: "rare", cost: 2, target: "all", exhaust: () => true,
      desc: u => `对所有敌人造成 ${u ? 5 : 4} 点伤害。回复未被格挡的伤害。消耗。`,
      play(c, u) {
        let heal = 0;
        livingEnemies().forEach(e => { heal += dealAttack(c.player, e, u ? 5 : 4).hpLoss; });
        if (heal) healPlayer(heal);
      } },
    noxious: { name: "毒雾弥漫", type: "power", rarity: "rare", cost: 1, target: "self",
      desc: u => `每回合结束时，对所有敌人施加 ${u ? 3 : 2} 层中毒。`,
      play(c, u) { c.player.noxious = (c.player.noxious || 0) + (u ? 3 : 2); } },
    shockwave: { name: "震荡波", type: "skill", rarity: "rare", cost: 2, target: "all", exhaust: () => true,
      desc: u => `给予所有敌人 ${u ? 5 : 3} 层虚弱与易伤。消耗。`,
      play(c, u) { livingEnemies().forEach(e => { applyStatus(e, "weak", u ? 5 : 3); applyStatus(e, "vulnerable", u ? 5 : 3); }); } },
    wound: { name: "伤口", type: "skill", rarity: "curse", cost: 99, target: "none", unplayable: true,
      desc: () => "不能被打出。", play() {} }
  };

  const RELICS = {
    prep: { name: "准备背包", desc: "每场战斗开始时额外抽 1 张牌。", icon: "bag" },
    nib: { name: "战意笔尖", desc: "每打出 3 张攻击牌，获得 1 点力量。", icon: "nib" },
    blood: { name: "燃烧之血", desc: "每场战斗结束后回复 6 点生命。", icon: "blood" },
    anchor: { name: "沉锚", desc: "每场战斗开始时获得 10 点护盾。", icon: "anchor" },
    vajra: { name: "金刚杵", desc: "战斗开始时获得 1 点力量。", icon: "vajra" },
    lantern: { name: "余烬灯笼", desc: "每场战斗的第一回合额外获得 1 点能量。", icon: "lantern" },
    flower: { name: "三瓣快乐花", desc: "每经过 3 个回合，额外获得 1 点能量。", icon: "flower" },
    scales: { name: "铜鳞甲", desc: "回合结束时若没有护盾，获得 6 点护盾。", icon: "scales" }
  };

  const ENEMY_DEFS = {
    cultist: { name: "低语教徒", sprite: "cultist", hp: [44, 50],
      intent(e) {
        if (e.turns === 0) return { kind: "buff", str: 3, text: "蓄力 +3" };
        return { kind: "attack", dmg: 6, text: "攻击" };
      } },
    slime: { name: "酸液史莱姆", sprite: "slime", hp: [30, 36],
      intent(e) {
        const p = e.turns % 3;
        if (p === 0) return { kind: "attack", dmg: 9, text: "攻击" };
        if (p === 1) return { kind: "debuff", poison: 3, text: "喷毒 3" };
        return { kind: "attackDefend", dmg: 6, block: 7, text: "攻击" };
      } },
    maw: { name: "裂颚虫", sprite: "maw", hp: [40, 46],
      intent(e) {
        const p = e.turns % 3;
        if (p === 0) return { kind: "attack", dmg: 11, text: "撕咬" };
        if (p === 1) return { kind: "defend", block: 8, str: 3, text: "咆哮 +3" };
        return { kind: "attack", dmg: 7, hits: 2, text: "连咬" };
      } },
    louse: { name: "尖刺虱", sprite: "louse", hp: [24, 30],
      intent(e) {
        if (e.turns % 2 === 0) return { kind: "attack", dmg: 6, text: "啃咬" };
        return { kind: "defend", block: 6, str: 3, text: "蜷缩 +3" };
      } },
    slaver: { name: "暗影奴隶主", sprite: "slaver", hp: [46, 52],
      intent(e) {
        if (e.turns % 3 === 1) return { kind: "attackDebuff", dmg: 8, weak: 2, text: "鞭笞" };
        return { kind: "attack", dmg: 12, text: "攻击" };
      } },
    sentinel: { name: "黑曜石卫", sprite: "sentinel", hp: [78, 86], elite: true,
      intent(e) {
        const p = e.turns % 3;
        if (p === 0) return { kind: "defend", block: 12, text: "铁壁 12" };
        if (p === 1) return { kind: "attackDebuff", dmg: 10, vuln: 2, text: "震击" };
        return { kind: "attack", dmg: 16, text: "重击" };
      } },
    boss: { name: "回响高塔守卫", sprite: "boss", hp: [168, 168], boss: true,
      intent(e) {
        const p = e.turns % 4;
        if (p === 0) return { kind: "buff", str: 3, text: "回响强化 +3" };
        if (p === 1) return { kind: "attack", dmg: 14, text: "攻击" };
        if (p === 2) return { kind: "attackDebuff", dmg: 9, vuln: 2, weak: 1, text: "裂魂" };
        return { kind: "attack", dmg: 8, hits: 3, text: "三重回响" };
      } }
  };

  const EVENTS = [
    { id: "shrine", title: "遗忘神龛", text: "石像眼中燃着余烬。你可以献上鲜血，或取走贡金。",
      choices: [
        { label: "献血：失去 8 生命，回复 18 生命", run(r) { r.hp = Math.max(1, r.hp - 8); r.hp = Math.min(r.maxHp, r.hp + 18); } },
        { label: "取金：获得 55 金币，失去 6 生命", run(r) { r.gold += 55; r.hp = Math.max(1, r.hp - 6); } },
        { label: "离开", run() {} }
      ] },
    { id: "smith", title: "流浪铁匠", text: "铁匠愿意免费为你强化一张牌。",
      choices: [
        { label: "锻造一张牌", run(r, api) { api.needUpgrade = true; } },
        { label: "婉拒并获得 20 金币", run(r) { r.gold += 20; } }
      ] },
    { id: "pact", title: "血之契约", text: "深渊低语：以生命换取禁忌力量。",
      choices: [
        { label: "签约：失去 12% 最大生命，获得一张稀有牌", run(r, api) { r.hp = Math.max(1, r.hp - Math.ceil(r.maxHp * 0.12)); api.needRare = true; } },
        { label: "拒绝：获得 1 张伤口，并回复 10 生命", run(r) { r.deck.push(makeCard("wound")); r.hp = Math.min(r.maxHp, r.hp + 10); } }
      ] },
    { id: "spring", title: "净化泉水", text: "清泉可洗去一张牌的痕迹。",
      choices: [
        { label: "移除一张牌", run(r, api) { api.needRemove = true; } },
        { label: "饮用：回复 12 生命", run(r) { r.hp = Math.min(r.maxHp, r.hp + 12); } }
      ] },
    { id: "chest", title: "上锁宝匣", text: "匣中有金光，也有不祥的锈味。",
      choices: [
        { label: "打开：获得 70 金币与一张伤口", run(r) { r.gold += 70; r.deck.push(makeCard("wound")); } },
        { label: "撬锁失败也罢，离开", run() {} }
      ] }
  ];

  const AudioFX = {
    ctx: null, muted: false,
    ensure() {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === "suspended") this.ctx.resume();
    },
    tone(freq, dur, type, gain, slide) {
      if (this.muted) return;
      this.ensure();
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
      g.gain.setValueAtTime(gain || 0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    noise(dur, gain, hp) {
      if (this.muted) return;
      this.ensure();
      const n = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource(); src.buffer = n;
      const f = this.ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp || 800;
      const g = this.ctx.createGain();
      const t = this.ctx.currentTime;
      g.gain.setValueAtTime(gain || 0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.ctx.destination);
      src.start();
    }
  };
  function sfx(name) {
    if (name === "draw") { AudioFX.noise(0.08, 0.035, 1200); AudioFX.tone(420, 0.06, "triangle", 0.03); }
    else if (name === "shuffle") { AudioFX.noise(0.18, 0.05, 600); AudioFX.noise(0.12, 0.03, 1400); }
    else if (name === "slash") { AudioFX.tone(180, 0.12, "sawtooth", 0.05, 70); AudioFX.noise(0.08, 0.04, 900); }
    else if (name === "block") { AudioFX.tone(140, 0.1, "square", 0.04, 80); AudioFX.noise(0.06, 0.03, 300); }
    else if (name === "zap") { AudioFX.tone(880, 0.1, "square", 0.04, 220); }
    else if (name === "victory") { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => AudioFX.tone(f, 0.22, "triangle", 0.05), i * 120)); }
    else if (name === "deny") { AudioFX.tone(110, 0.12, "square", 0.04, 70); }
    else if (name === "click") { AudioFX.tone(520, 0.05, "triangle", 0.03); }
    else if (name === "heal") { AudioFX.tone(660, 0.16, "sine", 0.04, 880); }
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function randSeed() {
    return Math.random().toString(36).slice(2, 8).toUpperCase();
  }

  let uidSeq = 1;
  function makeCard(id, upgraded) { return { uid: uidSeq++, id, upgraded: !!upgraded }; }
  function cardCost(card) {
    const def = CARDS[card.id];
    const c = def.cost;
    return typeof c === "function" ? c(card.upgraded) : c;
  }
  function cardExhaust(card) {
    const def = CARDS[card.id];
    if (!def.exhaust) return false;
    return typeof def.exhaust === "function" ? def.exhaust(card.upgraded) : def.exhaust;
  }
  function cardName(card) { return CARDS[card.id].name + (card.upgraded ? "+" : ""); }

  const state = {
    screen: "title",
    seed: randSeed(),
    rng: null,
    run: null,
    combat: null,
    selected: null,
    targeting: false,
    busy: false,
    drag: null
  };

  function newRun(seed) {
    uidSeq = 1;
    state.seed = seed || randSeed();
    state.rng = mulberry32(hashSeed(state.seed));
    const deck = [];
    for (let i = 0; i < 4; i++) deck.push(makeCard("strike"));
    for (let i = 0; i < 4; i++) deck.push(makeCard("defend"));
    deck.push(makeCard("bash"));
    deck.push(makeCard("tactics"));
    state.run = {
      hp: 72, maxHp: 72, gold: 99,
      deck, relics: ["blood"],
      map: generateMap(state.rng),
      floor: 0, nodeId: null,
      stats: { cardsPlayed: 0, damageDealt: 0, poisonApplied: 0, elites: 0, skipped: 0, perfectBlocks: 0, floors: 0 },
      attacksPlayed: 0, flowerTurns: 0
    };
    state.screen = "map";
    render();
  }

  function generateMap(rng) {
    const rows = 8;
    const nodes = [];
    let id = 0;
    const byRow = [];
    for (let r = 0; r < rows; r++) {
      const count = r === 7 ? 1 : r === 0 ? 3 : 3 + (rng() > 0.45 ? 1 : 0);
      const row = [];
      for (let i = 0; i < count; i++) {
        const x = count === 1 ? 0.5 : 0.14 + (i / (count - 1)) * 0.72;
        const y = 0.90 - r * 0.115;
        let type = "monster";
        if (r === 7) type = "boss";
        else if (r === 6) type = "rest";
        else if (r === 3 && i === Math.floor(count / 2)) type = "treasure";
        else if (r === 4 && i === 0) type = "elite";
        else if (r === 5 && i === count - 1) type = "elite";
        else if (r > 0) {
          const roll = rng();
          if (roll < 0.16) type = "event";
          else if (roll < 0.26) type = "rest";
          else if (roll < 0.34 && r >= 2) type = "elite";
          else if (roll < 0.40) type = "treasure";
          else type = "monster";
        }
        const node = { id: id++, row: r, col: i, x, y, type, next: [] };
        row.push(node); nodes.push(node);
      }
      byRow.push(row);
    }
    for (let r = 0; r < rows - 1; r++) {
      const a = byRow[r], b = byRow[r + 1];
      a.forEach((n, i) => {
        const t = a.length === 1 ? 0.5 : i / (a.length - 1);
        const j = Math.round(t * (b.length - 1));
        n.next.push(b[j].id);
        if (b[j + 1] && rng() > 0.45) n.next.push(b[j + 1].id);
        if (b[j - 1] && rng() > 0.55) n.next.push(b[j - 1].id);
        n.next = [...new Set(n.next)];
      });
      b.forEach(m => {
        if (!a.some(n => n.next.includes(m.id))) {
          const nearest = a.reduce((p, c) => Math.abs(c.x - m.x) < Math.abs(p.x - m.x) ? c : p, a[0]);
          nearest.next.push(m.id);
        }
      });
    }
    return { nodes, byRow };
  }

  function nodeById(id) { return state.run.map.nodes.find(n => n.id === id); }
  function reachableNodes() {
    const run = state.run;
    if (run.nodeId == null) return run.map.byRow[0];
    const cur = nodeById(run.nodeId);
    return cur.next.map(nodeById);
  }

  function startCombat(kind) {
    const run = state.run;
    const rng = state.rng;
    const floor = run.floor;
    let pack = [];
    if (kind === "boss") pack = ["boss"];
    else if (kind === "elite") pack = rng() > 0.5 ? ["sentinel"] : ["slaver", "louse"];
    else {
      const pool = floor <= 2 ? [["louse"], ["slime"], ["cultist"], ["louse", "louse"]]
        : floor <= 4 ? [["maw"], ["slaver"], ["cultist", "louse"], ["slime", "slime"]]
        : [["maw", "louse"], ["slaver", "slime"], ["cultist", "maw"]];
      pack = pool[Math.floor(rng() * pool.length)];
    }
    const enemies = pack.map((key, i) => {
      const def = ENEMY_DEFS[key];
      const hp = def.hp[0] + Math.floor(rng() * (def.hp[1] - def.hp[0] + 1)) + Math.floor(floor * 1.2);
      return {
        uid: "e" + i, key, name: def.name, sprite: def.sprite,
        hp, maxHp: hp, block: 0, strength: 0, vulnerable: 0, weak: 0, poison: 0,
        turns: 0, intent: null, elite: !!def.elite, boss: !!def.boss
      };
    });
    const draw = run.deck.map(c => ({ uid: c.uid, id: c.id, upgraded: c.upgraded }));
    shuffle(draw, rng);
    state.combat = {
      player: {
        hp: run.hp, maxHp: run.maxHp, block: 0,
        strength: 0, vulnerable: 0, weak: 0, poison: 0, thorns: 0, metallicize: 0,
        demon: 0, noxious: 0
      },
      enemies, draw, hand: [], discard: [], exhaust: [],
      energy: 0, turn: 0, noDraw: false, log: [], first: true, attacksPlayed: 0
    };
    if (run.relics.includes("vajra")) state.combat.player.strength += 1;
    if (run.relics.includes("anchor")) state.combat.player.block += 10;
    enemies.forEach(e => rollIntent(e));
    state.screen = "combat";
    beginPlayerTurn();
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function livingEnemies() { return state.combat.enemies.filter(e => e.hp > 0); }
  function log(msg) { if (state.combat) { state.combat.log.unshift(msg); state.combat.log = state.combat.log.slice(0, 8); } }

  function beginPlayerTurn() {
    const c = state.combat, p = c.player, run = state.run;
    c.turn += 1;
    run.flowerTurns += 1;
    if (p.poison > 0) {
      const dmg = p.poison;
      p.hp -= dmg;
      floatText("player", "-" + dmg, "psn");
      p.poison -= 1;
      log("你因中毒失去 " + dmg + " 生命");
      if (p.hp <= 0) return defeat();
    }
    if (!c.first) p.block = 0;
    c.first = false;
    if (p.demon) applyStatus(p, "strength", p.demon);
    c.energy = 3;
    if (c.turn === 1 && run.relics.includes("lantern")) c.energy += 1;
    if (run.relics.includes("flower") && run.flowerTurns % 3 === 0) c.energy += 1;
    c.noDraw = false;
    let n = 5;
    if (c.turn === 1 && run.relics.includes("prep")) n += 1;
    drawCards(n);
    state.busy = false;
    state.selected = null;
    state.targeting = false;
    render();
  }

  function drawCards(n) {
    const c = state.combat;
    if (c.noDraw) return;
    for (let i = 0; i < n; i++) {
      if (c.hand.length >= 10) break;
      if (c.draw.length === 0) {
        if (c.discard.length === 0) break;
        c.draw = shuffle(c.discard.splice(0), state.rng);
        sfx("shuffle");
        log("弃牌堆洗入抽牌堆");
      }
      c.hand.push(c.draw.pop());
      sfx("draw");
    }
  }

  function applyStatus(ent, key, n) { ent[key] = (ent[key] || 0) + n; }

  function calcAttack(base, atk, def) {
    let d = base + (atk.strength || 0);
    if (d < 0) d = 0;
    if (atk.weak > 0) d = Math.floor(d * 0.75);
    if (def.vulnerable > 0) d = Math.floor(d * 1.5);
    return d;
  }

  function gainBlock(ent, n) {
    ent.block += n;
    floatText(ent === state.combat.player ? "player" : ent.uid, "+" + n + " 盾", "blk");
    sfx("block");
  }

  function loseHp(ent, n) {
    ent.hp -= n;
    floatText(ent === state.combat.player ? "player" : ent.uid, "-" + n, "dmg");
    if (ent === state.combat.player) state.run.hp = Math.max(0, ent.hp);
  }

  function healPlayer(n) {
    const p = state.combat.player;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + n);
    state.run.hp = p.hp;
    floatText("player", "+" + (p.hp - before), "heal");
    sfx("heal");
  }

  function dealAttack(attacker, target, base) {
    if (!target || target.hp <= 0) return { hpLoss: 0, blocked: 0 };
    const dmg = calcAttack(base, attacker, target);
    const blocked = Math.min(target.block, dmg);
    const hpLoss = dmg - blocked;
    target.block -= blocked;
    target.hp -= hpLoss;
    const tid = target === state.combat.player ? "player" : target.uid;
    if (blocked) floatText(tid, "格挡 " + blocked, "blk");
    if (hpLoss) floatText(tid, "-" + hpLoss, "dmg");
    if (blocked && !hpLoss) {
      sfx("block");
      if (target === state.combat.player) state.run.stats.perfectBlocks += 1;
      markActor(tid, "block-break");
    } else sfx("slash");
    markActor(tid, "hit");
    if (attacker === state.combat.player) state.run.stats.damageDealt += hpLoss;
    if (target.thorns && attacker !== target) {
      attacker.hp -= target.thorns;
      floatText(attacker === state.combat.player ? "player" : attacker.uid, "-" + target.thorns, "dmg");
    }
    if (target.hp < 0) target.hp = 0;
    if (attacker.hp < 0) attacker.hp = 0;
    return { hpLoss, blocked, dmg };
  }

  function markActor(id, cls) {
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-actor="${id}"]`);
      if (!el) return;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), 320);
    });
  }

  function floatText(id, text, cls) {
    const el = document.querySelector(`[data-actor="${id}"]`);
    const layer = document.getElementById("float-layer");
    const f = document.createElement("div");
    f.className = "floater " + cls;
    f.textContent = text;
    const r = el ? el.getBoundingClientRect() : { left: window.innerWidth / 2, top: 180, width: 0 };
    f.style.left = (r.left + r.width / 2 - 10) + "px";
    f.style.top = (r.top + 20) + "px";
    layer.appendChild(f);
    setTimeout(() => f.remove(), 800);
  }

  function canPlay(card) {
    const def = CARDS[card.id];
    if (def.unplayable) return false;
    return state.combat.energy >= cardCost(card);
  }

  function tryPlay(uid, targetUid) {
    const c = state.combat;
    if (!c || state.busy || state.screen !== "combat") return;
    uid = Number(uid);
    const idx = c.hand.findIndex(x => x.uid === uid);
    if (idx < 0) return;
    const card = c.hand[idx];
    const def = CARDS[card.id];
    if (def.unplayable || c.energy < cardCost(card)) {
      denyCard(uid);
      return;
    }
    let target = null;
    if (def.target === "enemy") {
      target = c.enemies.find(e => e.uid === targetUid && e.hp > 0) || (livingEnemies().length === 1 ? livingEnemies()[0] : null);
      if (!target) {
        state.selected = uid;
        state.targeting = true;
        render();
        return;
      }
    }
    c.energy -= cardCost(card);
    c.hand.splice(idx, 1);
    const ctx = {
      player: c.player,
      run: state.run,
      get energy() { return c.energy; },
      set energy(v) { c.energy = v; },
      get noDraw() { return c.noDraw; },
      set noDraw(v) { c.noDraw = v; }
    };
    def.play(ctx, card.upgraded, target);
    if (def.type === "attack") markActor("player", "lunge");
    state.run.hp = Math.max(0, c.player.hp);
    state.run.stats.cardsPlayed += 1;
    if (def.type === "attack") {
      c.attacksPlayed += 1;
      if (state.run.relics.includes("nib") && c.attacksPlayed % 3 === 0) {
        applyStatus(c.player, "strength", 1);
        log("战意笔尖：力量 +1");
      }
    }
    if (def.type === "power") {
      /* powers leave combat */
    } else if (cardExhaust(card)) c.exhaust.push(card);
    else c.discard.push(card);
    log("打出 " + cardName(card));
    state.selected = null;
    state.targeting = false;
    if (c.player.hp <= 0) return defeat();
    if (livingEnemies().length === 0) return victoryCombat();
    render();
  }

  function denyCard(uid) {
    sfx("deny");
    const el = document.querySelector(`[data-card="${uid}"]`);
    if (el) { el.classList.add("shake"); setTimeout(() => el.classList.remove("shake"), 300); }
  }

  function endTurn() {
    const c = state.combat;
    if (!c || state.busy) return;
    state.busy = true;
    state.selected = null;
    c.hand.forEach(card => c.discard.push(card));
    c.hand = [];
    if (c.player.metallicize) gainBlock(c.player, c.player.metallicize);
    if (state.run.relics.includes("scales") && c.player.block === 0) gainBlock(c.player, 6);
    if (c.player.noxious) livingEnemies().forEach(e => { applyStatus(e, "poison", c.player.noxious); state.run.stats.poisonApplied += c.player.noxious; });
    tickDown(c.player);
    render();
    setTimeout(enemyPhase, 380);
  }

  function tickDown(ent) {
    if (ent.vulnerable > 0) ent.vulnerable -= 1;
    if (ent.weak > 0) ent.weak -= 1;
  }

  function rollIntent(e) {
    e.intent = ENEMY_DEFS[e.key].intent(e);
  }

  function intentLabel(e) {
    const it = e.intent;
    if (!it) return "";
    const p = state.combat.player;
    if (it.kind === "attack" || it.kind === "attackDefend" || it.kind === "attackDebuff") {
      const one = calcAttack(it.dmg, e, p);
      const hits = it.hits || 1;
      return (hits > 1 ? `${one}×${hits}` : String(one));
    }
    if (it.kind === "defend") return String(it.block);
    if (it.kind === "buff") return "+" + it.str;
    if (it.kind === "debuff") return String(it.poison || it.vuln || it.weak || "");
    return "";
  }

  function enemyPhase() {
    const c = state.combat;
    const list = livingEnemies();
    let i = 0;
    const step = () => {
      if (c.player.hp <= 0) return defeat();
      if (i >= list.length) {
        livingEnemies().forEach(e => { e.turns += 1; e.block = 0; rollIntent(e); tickDown(e); });
        beginPlayerTurn();
        return;
      }
      const e = list[i++];
      if (e.hp <= 0) return step();
      if (e.poison > 0) {
        const dmg = e.poison;
        e.hp -= dmg;
        floatText(e.uid, "-" + dmg, "psn");
        e.poison -= 1;
        log(e.name + " 因中毒失去 " + dmg + " 生命");
        if (e.hp <= 0) {
          e.hp = 0;
          if (livingEnemies().length === 0) return victoryCombat();
          render();
          return setTimeout(step, 280);
        }
      }
      e.block = 0;
      const it = e.intent;
      markActor(e.uid, "lunge");
      if (it.kind === "attack" || it.kind === "attackDefend" || it.kind === "attackDebuff") {
        const hits = it.hits || 1;
        for (let h = 0; h < hits; h++) dealAttack(e, c.player, it.dmg);
        if (it.block) { e.block += it.block; }
        if (it.weak) applyStatus(c.player, "weak", it.weak);
        if (it.vuln) applyStatus(c.player, "vulnerable", it.vuln);
      } else if (it.kind === "defend") {
        e.block += it.block || 0;
        if (it.str) applyStatus(e, "strength", it.str);
        floatText(e.uid, "+" + (it.block || 0) + " 盾", "blk");
        sfx("block");
      } else if (it.kind === "buff") {
        applyStatus(e, "strength", it.str || 0);
        log(e.name + " 获得力量");
      } else if (it.kind === "debuff") {
        if (it.poison) applyStatus(c.player, "poison", it.poison);
        if (it.weak) applyStatus(c.player, "weak", it.weak);
        if (it.vuln) applyStatus(c.player, "vulnerable", it.vuln);
      }
      state.run.hp = Math.max(0, c.player.hp);
      render();
      if (c.player.hp <= 0) return defeat();
      if (livingEnemies().length === 0) return victoryCombat();
      setTimeout(step, 420);
    };
    step();
  }

  function victoryCombat() {
    const run = state.run, c = state.combat;
    run.hp = c.player.hp;
    const node = nodeById(run.nodeId);
    let gold = 12 + Math.floor(state.rng() * 10);
    if (node.type === "elite") { gold = 28 + Math.floor(state.rng() * 10); run.stats.elites += 1; }
    if (node.type === "boss") gold = 100;
    run.gold += gold;
    if (run.relics.includes("blood")) {
      run.hp = Math.min(run.maxHp, run.hp + 6);
      sfx("heal");
    }
    sfx("victory");
    if (node.type === "boss") return winRun();
    state.screen = "reward";
    state.reward = { gold, cards: rollRewards(node.type === "elite"), picked: false };
    render();
  }

  function rollRewards(elite) {
    const rng = state.rng;
    const pool = Object.keys(CARDS).filter(id => {
      const r = CARDS[id].rarity;
      if (r === "basic" || r === "curse") return false;
      if (!elite && r === "rare" && rng() > 0.25) return false;
      return true;
    });
    const picks = [];
    while (picks.length < 3 && pool.length) {
      const id = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      picks.push(makeCard(id, false));
    }
    return picks;
  }

  function defeat() {
    if (state.combat) state.run.hp = 0;
    state.screen = "defeat";
    state.busy = false;
    render();
  }
  function winRun() {
    state.screen = "victory";
    state.busy = false;
    render();
  }

  function enterNode(id) {
    const run = state.run;
    const node = nodeById(id);
    run.nodeId = id;
    run.floor = node.row + 1;
    run.stats.floors = run.floor;
    sfx("click");
    if (node.type === "monster" || node.type === "elite" || node.type === "boss") startCombat(node.type);
    else if (node.type === "rest") { state.screen = "rest"; render(); }
    else if (node.type === "treasure") { state.screen = "treasure"; grantTreasure(); }
    else if (node.type === "event") { state.event = EVENTS[Math.floor(state.rng() * EVENTS.length)]; state.screen = "event"; render(); }
  }

  function grantTreasure() {
    const owned = new Set(state.run.relics);
    const left = Object.keys(RELICS).filter(k => !owned.has(k));
    const relic = left.length ? left[Math.floor(state.rng() * left.length)] : null;
    if (relic) state.run.relics.push(relic);
    state.run.gold += 25;
    state.treasure = relic;
    render();
  }

  function afterNode() {
    state.combat = null;
    state.screen = "map";
    render();
  }

  /* ---------- SVG ---------- */
  function spriteSVG(kind) {
    const common = `viewBox="0 0 120 140" width="100%" height="100%"`;
    if (kind === "player") return `<svg ${common}><defs><linearGradient id="pg" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#d9c48a"/><stop offset="1" stop-color="#6a5430"/></linearGradient></defs>
      <ellipse cx="60" cy="128" rx="28" ry="6" fill="#000" opacity=".35"/>
      <path d="M38 58 Q60 18 82 58 L88 112 Q60 124 32 112 Z" fill="#2a2238" stroke="#d4b15a" stroke-width="2"/>
      <path d="M46 40 Q60 22 74 40 L70 62 Q60 70 50 62 Z" fill="#1a1424"/>
      <circle cx="54" cy="48" r="2.2" fill="#f0d78c"/><circle cx="66" cy="48" r="2.2" fill="#f0d78c"/>
      <path d="M78 70 L108 42 L112 48 L84 78 Z" fill="url(#pg)" stroke="#f0d78c"/>
      <path d="M40 78 Q60 90 80 78" fill="none" stroke="#8d74d6" stroke-width="2"/></svg>`;
    if (kind === "cultist") return `<svg ${common}><ellipse cx="60" cy="128" rx="26" ry="6" fill="#000" opacity=".35"/>
      <path d="M40 50 Q60 16 80 50 L86 116 Q60 128 34 116 Z" fill="#3a1848" stroke="#c090e0"/>
      <path d="M48 46 Q60 30 72 46" fill="#1a0c22"/>
      <circle cx="54" cy="52" r="2" fill="#ff6b9a"/><circle cx="66" cy="52" r="2" fill="#ff6b9a"/>
      <path d="M60 70 L60 108" stroke="#d4b15a" stroke-width="3"/><circle cx="60" cy="68" r="6" fill="#d4b15a"/></svg>`;
    if (kind === "slime") return `<svg ${common}><ellipse cx="60" cy="128" rx="30" ry="6" fill="#000" opacity=".35"/>
      <path d="M24 96 Q20 60 60 48 Q100 60 96 96 Q90 120 60 122 Q30 120 24 96 Z" fill="#3d8a4a" stroke="#b6f08a"/>
      <circle cx="48" cy="82" r="6" fill="#102010"/><circle cx="72" cy="82" r="6" fill="#102010"/>
      <circle cx="50" cy="80" r="2" fill="#fff"/><circle cx="74" cy="80" r="2" fill="#fff"/>
      <path d="M50 100 Q60 108 70 100" fill="none" stroke="#102010" stroke-width="2"/></svg>`;
    if (kind === "maw") return `<svg ${common}><ellipse cx="60" cy="128" rx="30" ry="6" fill="#000" opacity=".35"/>
      <path d="M18 88 Q30 40 70 46 Q108 54 104 92 Q96 122 58 120 Q22 116 18 88 Z" fill="#6a3a28" stroke="#e0a070"/>
      <path d="M40 86 Q60 112 86 86 Q70 96 40 86 Z" fill="#2a1010"/>
      <path d="M46 88 L50 100 L54 88 M62 90 L66 104 L70 90 M76 88 L80 100 L84 88" stroke="#f3ead8" stroke-width="2"/>
      <circle cx="48" cy="68" r="4" fill="#ffcc66"/><circle cx="70" cy="66" r="4" fill="#ffcc66"/></svg>`;
    if (kind === "louse") return `<svg ${common}><ellipse cx="60" cy="128" rx="28" ry="6" fill="#000" opacity=".35"/>
      <ellipse cx="60" cy="86" rx="34" ry="24" fill="#5a4a28" stroke="#d4b15a"/>
      <path d="M30 80 L12 70 M30 92 L10 96 M90 80 L108 70 M90 92 L110 96" stroke="#d4b15a" stroke-width="3"/>
      <circle cx="50" cy="82" r="4" fill="#1a1208"/><circle cx="70" cy="82" r="4" fill="#1a1208"/>
      <path d="M60 62 L54 48 L66 48 Z" fill="#c4453c"/></svg>`;
    if (kind === "slaver") return `<svg ${common}><ellipse cx="60" cy="128" rx="26" ry="6" fill="#000" opacity=".35"/>
      <path d="M36 54 L84 54 L90 116 L30 116 Z" fill="#3a2420" stroke="#c07060"/>
      <circle cx="60" cy="40" r="16" fill="#5a3a32" stroke="#e0a090"/>
      <circle cx="54" cy="40" r="2" fill="#ffd0c0"/><circle cx="66" cy="40" r="2" fill="#ffd0c0"/>
      <path d="M86 70 Q112 60 108 96" fill="none" stroke="#d4b15a" stroke-width="3"/>
      <path d="M40 70 L28 100" stroke="#888" stroke-width="3"/></svg>`;
    if (kind === "sentinel") return `<svg ${common}><ellipse cx="60" cy="128" rx="28" ry="6" fill="#000" opacity=".35"/>
      <rect x="34" y="48" width="52" height="70" rx="6" fill="#2a2e38" stroke="#9ab"/>
      <rect x="42" y="28" width="36" height="28" rx="4" fill="#3a4050" stroke="#cde"/>
      <rect x="48" y="38" width="8" height="6" fill="#6cf"/><rect x="64" y="38" width="8" height="6" fill="#6cf"/>
      <path d="M34 70 L18 86 L34 90 Z" fill="#4a5568"/><path d="M86 70 L102 86 L86 90 Z" fill="#4a5568"/></svg>`;
    return `<svg ${common}><ellipse cx="60" cy="130" rx="32" ry="6" fill="#000" opacity=".4"/>
      <path d="M28 120 L36 50 L60 18 L84 50 L92 120 Z" fill="#241433" stroke="#d4b15a" stroke-width="2"/>
      <path d="M44 58 Q60 40 76 58 L72 86 Q60 96 48 86 Z" fill="#120814"/>
      <circle cx="54" cy="64" r="3" fill="#ff4d6d"/><circle cx="66" cy="64" r="3" fill="#ff4d6d"/>
      <path d="M20 70 Q8 40 30 36 M100 70 Q112 40 90 36" fill="none" stroke="#8d74d6" stroke-width="3"/>
      <circle cx="60" cy="100" r="8" fill="#8d74d6" opacity=".8"/></svg>`;
  }

  function intentSVG(kind) {
    if (kind === "attack" || kind === "attackDefend" || kind === "attackDebuff")
      return `<svg viewBox="0 0 24 24"><path d="M4 20 L14 4 L16 6 L8 20 Z" fill="#e8e0d0"/><path d="M13 5 L20 3 L18 10 Z" fill="#c4453c"/></svg>`;
    if (kind === "defend")
      return `<svg viewBox="0 0 24 24"><path d="M12 3 L20 6 V12 C20 17 16 20 12 22 C8 20 4 17 4 12 V6 Z" fill="#4aa3d8"/></svg>`;
    if (kind === "buff")
      return `<svg viewBox="0 0 24 24"><path d="M13 2 L4 14 H11 L9 22 L20 9 H13 Z" fill="#f0d78c"/></svg>`;
    return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#6fbf4a"/><path d="M12 7 V13" stroke="#102010" stroke-width="2"/><circle cx="12" cy="16" r="1.2" fill="#102010"/></svg>`;
  }

  function relicSVG(icon) {
    return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#3a2d4a" stroke="#d4b15a"/><text x="12" y="16" text-anchor="middle" font-size="10" fill="#f0d78c">${icon[0].toUpperCase()}</text></svg>`;
  }

  function nodeIcon(type) {
    const map = {
      monster: `<svg viewBox="0 0 24 24"><circle cx="12" cy="10" r="5" fill="#c07060"/><path d="M6 20 Q12 14 18 20" fill="#c07060"/></svg>`,
      elite: `<svg viewBox="0 0 24 24"><path d="M12 3 L15 9 L22 10 L17 15 L18 22 L12 18 L6 22 L7 15 L2 10 L9 9 Z" fill="#d4b15a"/></svg>`,
      event: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="#8d74d6" stroke-width="2"/><text x="12" y="16" text-anchor="middle" fill="#8d74d6" font-size="12">?</text></svg>`,
      rest: `<svg viewBox="0 0 24 24"><path d="M12 20 C12 20 4 14 4 9 A4 4 0 0 1 12 8 A4 4 0 0 1 20 9 C20 14 12 20 12 20 Z" fill="#e07070"/></svg>`,
      treasure: `<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="10" rx="2" fill="#d4b15a"/><path d="M4 10 Q12 4 20 10" fill="#f0d78c"/></svg>`,
      boss: `<svg viewBox="0 0 24 24"><path d="M4 18 L8 8 L12 14 L16 6 L20 18 Z" fill="#c4453c"/></svg>`
    };
    return map[type] || map.monster;
  }
  const NODE_LABEL = { monster: "战斗", elite: "精英", event: "事件", rest: "篝火", treasure: "宝箱", boss: "首领" };

  function cardHTML(card, extra) {
    const def = CARDS[card.id];
    const cost = def.unplayable ? "-" : cardCost(card);
    const rar = { basic: "基础", common: "普通", uncommon: "罕见", rare: "稀有", curse: "诅咒" }[def.rarity];
    const typeName = { attack: "攻击", skill: "技能", power: "能力" }[def.type];
    return `<div class="card ${def.type} ${def.unplayable ? "unplayable" : ""} ${extra || ""}" data-card="${card.uid}" data-id="${card.id}">
      <div class="cost">${cost}</div>
      <div class="ctype">${typeName}</div>
      <div class="art">${cardArt(def.type)}</div>
      <h3>${cardName(card)}</h3>
      <p>${def.desc(card.upgraded)}</p>
      <div class="rar">${rar}</div>
    </div>`;
  }
  function cardArt(type) {
    if (type === "attack") return `<svg width="54" height="54" viewBox="0 0 24 24"><path d="M4 20 L15 4 L18 6 L8 21 Z" fill="#f0d0c8"/><path d="M14 5 L21 3 L19 10" fill="#c4453c"/></svg>`;
    if (type === "power") return `<svg width="54" height="54" viewBox="0 0 24 24"><path d="M12 2 L15 9 L22 9 L16.5 13.5 L18.5 21 L12 16.8 L5.5 21 L7.5 13.5 L2 9 L9 9 Z" fill="#d8b4f0"/></svg>`;
    return `<svg width="54" height="54" viewBox="0 0 24 24"><path d="M12 3 L20 6 V12 C20 17 16 20 12 22 C8 20 4 17 4 12 V6 Z" fill="#9fd0f0"/></svg>`;
  }

  function buffsHTML(ent) {
    const bits = [];
    const add = (k, cls, label) => { if (ent[k]) bits.push(`<span class="buff ${cls}" data-tip="${STATUS_HELP[k] || label}（当前 ${ent[k]}）">${label} ${ent[k]}</span>`); };
    add("strength", "str", "力量");
    add("vulnerable", "vuln", "易伤");
    add("weak", "weak", "虚弱");
    add("poison", "psn", "中毒");
    add("thorns", "thorn", "荆棘");
    add("metallicize", "metal", "金属化");
    if (ent.demon) bits.push(`<span class="buff str" data-tip="恶魔形态：每回合开始获得力量。">恶魔 ${ent.demon}</span>`);
    if (ent.noxious) bits.push(`<span class="buff psn" data-tip="毒雾：回合结束对全体敌人施加中毒。">毒雾 ${ent.noxious}</span>`);
    return bits.join("");
  }

  /* ---------- RENDER ---------- */
  const stage = document.getElementById("stage");
  const overlay = document.getElementById("overlay");
  const topStats = document.getElementById("topStats");

  function renderTop() {
    const r = state.run;
    if (!r || state.screen === "title") {
      topStats.innerHTML = `<span>种子 <b>${state.seed}</b></span>`;
      return;
    }
    topStats.innerHTML = `
      <span>生命 <b>${r.hp}/${r.maxHp}</b></span>
      <span>金币 <b>${r.gold}</b></span>
      <span>层数 <b>${r.floor}</b></span>
      <span>种子 <b>${state.seed}</b></span>
      <div class="relics">${r.relics.map(id => `<div class="relic" data-tip="${RELICS[id].name}：${RELICS[id].desc}">${relicSVG(RELICS[id].icon)}</div>`).join("")}</div>`;
  }

  function render() {
    renderTop();
    overlay.classList.add("hidden");
    overlay.innerHTML = "";
    if (state.screen === "title") return renderTitle();
    if (state.screen === "map") return renderMap();
    if (state.screen === "combat") return renderCombat();
    if (state.screen === "reward") return renderReward();
    if (state.screen === "rest") return renderRest();
    if (state.screen === "event") return renderEvent();
    if (state.screen === "treasure") return renderTreasure();
    if (state.screen === "defeat" || state.screen === "victory") return renderEnd();
  }

  function renderTitle() {
    stage.innerHTML = `<div class="title-screen">
      <div class="hero-art">${spriteSVG("boss")}</div>
      <h2>回响高塔</h2>
      <p class="lead">攀登分支塔路，以卡组、遗物与意图预判击败高塔守卫。每一步都是构筑与计算。</p>
      <div class="seed-row">
        <input id="seedInput" value="${state.seed}" maxlength="16" />
        <button type="button" id="btnRand">随机种子</button>
      </div>
      <button class="primary" id="btnStart" type="button">开始攀登</button>
    </div>`;
    document.getElementById("btnRand").onclick = () => { state.seed = randSeed(); render(); };
    document.getElementById("btnStart").onclick = () => {
      AudioFX.ensure();
      const v = document.getElementById("seedInput").value.trim() || randSeed();
      newRun(v.toUpperCase());
    };
  }

  function renderMap() {
    const run = state.run;
    const reach = new Set(reachableNodes().map(n => n.id));
    const w = 920, h = 620;
    let paths = "";
    run.map.nodes.forEach(n => {
      n.next.forEach(id => {
        const m = nodeById(id);
        paths += `<line x1="${n.x * w}" y1="${n.y * h}" x2="${m.x * w}" y2="${m.y * h}" stroke="rgba(212,177,90,.35)" stroke-width="2"/>`;
      });
    });
    stage.innerHTML = `<div class="map-wrap">
      <p class="muted-note" style="text-align:center">选择发光节点前进。路线会分叉，精英更危险，篝火可回复或锻造。</p>
      <div class="map-board" id="mapBoard">
        <svg class="paths" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${paths}</svg>
        ${run.map.nodes.map(n => {
          const cls = ["map-node", reach.has(n.id) ? "reachable" : "", run.nodeId === n.id ? "current" : "", (run.nodeId != null && n.row < nodeById(run.nodeId).row) ? "done" : ""].join(" ");
          return `<button type="button" class="${cls}" data-node="${n.id}" style="left:${n.x * 100}%;top:${n.y * 100}%" ${reach.has(n.id) ? "" : "disabled"}>
            ${nodeIcon(n.type)}<span class="lbl">${NODE_LABEL[n.type]}</span></button>`;
        }).join("")}
      </div>
    </div>`;
    stage.querySelectorAll("[data-node]").forEach(btn => {
      btn.onclick = () => enterNode(+btn.dataset.node);
    });
  }

  function renderCombat() {
    const c = state.combat, p = c.player;
    const n = c.hand.length;
    stage.innerHTML = `<div class="combat ${state.targeting ? "targeting" : ""}" id="combatRoot">
      <div class="arena">
        <div class="log">${c.log.map(x => `<div>${x}</div>`).join("")}</div>
        <div class="floor-glow"></div>
        <div class="player-slot">
          <div class="actor player ${p.block ? "has-block" : ""}" data-actor="player" id="playerActor">
            <div class="shield-fx"></div>
            <div class="sprite">${spriteSVG("player")}</div>
            <div class="hpbar"><i style="width:${(p.hp / p.maxHp) * 100}%"></i></div>
            <div class="hptext">${p.hp}/${p.maxHp} ${p.block ? `<span class="block-badge">🛡 ${p.block}</span>` : ""}</div>
            <div class="buffs">${buffsHTML(p)}</div>
          </div>
        </div>
        <div class="enemies">
          ${c.enemies.filter(e => e.hp > 0).map(e => `
            <div class="actor enemy ${e.block ? "has-block" : ""}" data-actor="${e.uid}" data-enemy="${e.uid}">
              <div class="intent">${intentSVG(e.intent.kind)} <span>${e.intent.text} ${intentLabel(e)}</span></div>
              <div class="shield-fx"></div>
              <div class="sprite">${spriteSVG(e.sprite)}</div>
              <div class="hpbar"><i style="width:${(e.hp / e.maxHp) * 100}%"></i></div>
              <div class="hptext">${e.name} ${e.hp}/${e.maxHp} ${e.block ? `<span class="block-badge">🛡 ${e.block}</span>` : ""}</div>
              <div class="buffs">${buffsHTML(e)}</div>
            </div>`).join("")}
        </div>
      </div>
      <div class="hud-row">
        <div class="pile" id="pileDraw" title="查看抽牌堆"><div class="stack">${c.draw.length}</div><span>抽牌堆</span></div>
        <div class="energy-orb" title="能量">${c.energy}</div>
        <button class="primary end-turn" id="btnEnd" type="button" ${state.busy ? "disabled" : ""}>结束回合</button>
        <div class="pile" id="pileDiscard" title="查看弃牌堆"><div class="stack">${c.discard.length}</div><span>弃牌堆</span></div>
        <div class="pile" id="pileExhaust" title="查看消耗堆"><div class="stack">${c.exhaust.length}</div><span>消耗堆</span></div>
      </div>
      <div class="hand-wrap"><div class="hand" id="hand"></div></div>
    </div>`;
    const hand = document.getElementById("hand");
    c.hand.forEach((card, i) => {
      hand.insertAdjacentHTML("beforeend", cardHTML(card, state.selected === card.uid ? "selected" : ""));
      const el = hand.lastElementChild;
      const mid = (n - 1) / 2;
      const rot = (i - mid) * 7;
      const ty = Math.abs(i - mid) * 8;
      const tx = (i - mid) * Math.min(86, 520 / Math.max(n, 1));
      el.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg)`;
      el.style.zIndex = String(10 + i);
      el.dataset.tx = tx; el.dataset.ty = ty; el.dataset.rot = rot;
      if (!canPlay(card) && !CARDS[card.id].unplayable) el.style.filter = "brightness(.75)";
      bindCard(el, card);
      el.onmouseenter = () => {
        if (state.drag) return;
        el.style.transform = `translate(${tx}px, ${ty - 36}px) rotate(0deg) scale(1.16)`;
      };
      el.onmouseleave = () => {
        if (state.drag && state.drag.uid === card.uid) return;
        el.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg)`;
      };
    });
    document.getElementById("btnEnd").onclick = endTurn;
    document.getElementById("pileDraw").onclick = () => showPile("抽牌堆", [...c.draw].sort((a, b) => cardName(a).localeCompare(cardName(b), "zh")));
    document.getElementById("pileDiscard").onclick = () => showPile("弃牌堆", c.discard);
    document.getElementById("pileExhaust").onclick = () => showPile("消耗堆", c.exhaust);
    document.getElementById("playerActor").onclick = () => {
      if (state.selected != null) {
        const card = c.hand.find(x => x.uid === state.selected);
        if (card && CARDS[card.id].target !== "enemy") tryPlay(card.uid);
      }
    };
    stage.querySelectorAll("[data-enemy]").forEach(el => {
      el.onclick = () => { if (state.selected != null) tryPlay(state.selected, el.dataset.enemy); };
    });
  }

  function bindCard(el, card) {
    el.addEventListener("pointerdown", ev => {
      if (state.busy) return;
      ev.preventDefault();
      const startX = ev.clientX, startY = ev.clientY;
      state.drag = { uid: card.uid, moved: false, startX, startY };
      el.classList.add("dragging");
      el.setPointerCapture(ev.pointerId);
      const move = e2 => {
        const dx = e2.clientX - startX, dy = e2.clientY - startY;
        if (Math.hypot(dx, dy) > 8) state.drag.moved = true;
        el.style.transform = `translate(${+el.dataset.tx + dx}px, ${+el.dataset.ty + dy}px) rotate(0deg) scale(1.08)`;
      };
      const up = e2 => {
        el.releasePointerCapture(ev.pointerId);
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.classList.remove("dragging");
        const drag = state.drag; state.drag = null;
        if (!drag) return;
        if (!drag.moved) {
          if (!canPlay(card)) return denyCard(card.uid);
          const def = CARDS[card.id];
          if (def.target === "enemy" && livingEnemies().length > 1) {
            state.selected = card.uid; state.targeting = true; render();
          } else tryPlay(card.uid, livingEnemies()[0] && livingEnemies()[0].uid);
          return;
        }
        const target = document.elementFromPoint(e2.clientX, e2.clientY);
        const enemy = target && target.closest("[data-enemy]");
        const player = target && target.closest("#playerActor");
        const def = CARDS[card.id];
        if (!canPlay(card)) { denyCard(card.uid); render(); return; }
        if (def.target === "enemy" && enemy) tryPlay(card.uid, enemy.dataset.enemy);
        else if (def.target !== "enemy" && (player || enemy || target.closest(".arena"))) tryPlay(card.uid);
        else if (def.target === "all" || def.target === "self") tryPlay(card.uid);
        else render();
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
    });
  }

  function showPile(title, cards) {
    overlay.classList.remove("hidden");
    overlay.innerHTML = `<div class="modal"><h2>${title}（${cards.length}）</h2>
      <div class="card-grid">${cards.map(c => cardHTML(c)).join("") || "<p class='muted-note'>空空如也</p>"}</div>
      <div class="choice-row"><button type="button" id="closeModal">关闭</button></div></div>`;
    document.getElementById("closeModal").onclick = () => { overlay.classList.add("hidden"); };
    overlay.onclick = e => { if (e.target === overlay) overlay.classList.add("hidden"); };
  }

  function showDeck(mode) {
    const deck = state.run.deck;
    overlay.classList.remove("hidden");
    overlay.innerHTML = `<div class="modal"><h2>完整卡组（${deck.length}）</h2>
      <div class="card-grid">${deck.map(c => cardHTML(c)).join("")}</div>
      <div class="choice-row"><button type="button" id="closeModal">关闭</button></div></div>`;
    document.getElementById("closeModal").onclick = () => overlay.classList.add("hidden");
    if (mode === "upgrade") {
      overlay.querySelectorAll(".card").forEach(el => {
        el.onclick = () => {
          const card = deck.find(c => String(c.uid) === el.dataset.card);
          if (!card || card.upgraded || CARDS[card.id].rarity === "curse") return;
          card.upgraded = true;
          overlay.classList.add("hidden");
          afterNode();
        };
      });
    }
    if (mode === "remove") {
      overlay.querySelectorAll(".card").forEach(el => {
        el.onclick = () => {
          const idx = deck.findIndex(c => String(c.uid) === el.dataset.card);
          if (idx >= 0) deck.splice(idx, 1);
          overlay.classList.add("hidden");
          afterNode();
        };
      });
    }
  }

  function renderReward() {
    const rw = state.reward;
    stage.innerHTML = `<div class="panel-screen">
      <h2>战斗胜利</h2>
      <p>获得 ${rw.gold} 金币。选择一张牌加入卡组，或跳过以精简牌库。</p>
      <div class="card-grid">${rw.cards.map(c => cardHTML(c)).join("")}</div>
      <div class="choice-row">
        <button type="button" id="btnSkip">跳过奖励</button>
        <button type="button" id="btnShowDeck">查看我的完整卡组</button>
      </div>
    </div>`;
    stage.querySelectorAll(".card").forEach(el => {
      el.onclick = () => {
        const card = rw.cards.find(c => String(c.uid) === el.dataset.card);
        state.run.deck.push(card);
        afterNode();
      };
    });
    document.getElementById("btnSkip").onclick = () => { state.run.stats.skipped += 1; afterNode(); };
    document.getElementById("btnShowDeck").onclick = () => showDeck();
  }

  function renderRest() {
    stage.innerHTML = `<div class="panel-screen">
      <h2>篝火营地</h2>
      <p class="lead">火焰噼啪作响。你可以休整，或锻造一张牌。</p>
      <div class="choice-row">
        <div class="event-card"><h3>休息</h3><p>回复 30% 最大生命。</p><button class="primary" id="btnHeal" type="button">回血</button></div>
        <div class="event-card"><h3>锻造</h3><p>升级一张牌，名称变为 + 强化版。</p><button id="btnSmith" type="button">锻造</button></div>
      </div>
    </div>`;
    document.getElementById("btnHeal").onclick = () => {
      const heal = Math.ceil(state.run.maxHp * 0.3);
      state.run.hp = Math.min(state.run.maxHp, state.run.hp + heal);
      sfx("heal");
      afterNode();
    };
    document.getElementById("btnSmith").onclick = () => showDeck("upgrade");
  }

  function renderEvent() {
    const ev = state.event;
    stage.innerHTML = `<div class="panel-screen">
      <h2>${ev.title}</h2>
      <p class="lead">${ev.text}</p>
      <div class="choice-row">${ev.choices.map((ch, i) => `<button type="button" data-ch="${i}">${ch.label}</button>`).join("")}</div>
    </div>`;
    stage.querySelectorAll("[data-ch]").forEach(btn => {
      btn.onclick = () => {
        const api = {};
        ev.choices[+btn.dataset.ch].run(state.run, api);
        if (api.needUpgrade) return showDeck("upgrade");
        if (api.needRemove) return showDeck("remove");
        if (api.needRare) {
          const rares = Object.keys(CARDS).filter(id => CARDS[id].rarity === "rare");
          state.run.deck.push(makeCard(rares[Math.floor(state.rng() * rares.length)]));
        }
        afterNode();
      };
    });
  }

  function renderTreasure() {
    const id = state.treasure;
    stage.innerHTML = `<div class="panel-screen">
      <h2>遗物宝箱</h2>
      <p class="lead">${id ? `你获得了遗物「${RELICS[id].name}」：${RELICS[id].desc}` : "宝箱里只剩一些金币。"} 另获得 25 金币。</p>
      <button class="primary" id="btnGo" type="button">继续攀登</button>
    </div>`;
    document.getElementById("btnGo").onclick = afterNode;
  }

  function achievements() {
    const s = state.run.stats, r = state.run;
    const list = [];
    if (s.floors >= 3) list.push("初登高塔");
    if (s.elites >= 1) list.push("精英猎手");
    if (s.perfectBlocks >= 3) list.push("铜墙铁壁");
    if (s.poisonApplied >= 20) list.push("毒雾术士");
    if (s.skipped >= 3) list.push("精简牌库");
    if (state.screen === "victory") list.push("高塔回响终结者");
    if (r.deck.length <= 10) list.push("极简行者");
    if (!list.length) list.push("尚未留下传说");
    return list;
  }

  function renderEnd() {
    const win = state.screen === "victory";
    const s = state.run.stats;
    stage.innerHTML = `<div class="end-screen">
      <h2>${win ? "高塔回响止息" : "攀登止于黑暗"}</h2>
      <p class="lead">${win ? "守卫崩解，回响归于寂静。" : "你的身影被塔影吞没。"}</p>
      <p>爬塔层数 <b>${s.floors}</b> · 总出牌数 <b>${s.cardsPlayed}</b> · 造成伤害 <b>${s.damageDealt}</b></p>
      <p>击败精英 <b>${s.elites}</b> · 跳过奖励 <b>${s.skipped}</b> · 卡组 <b>${state.run.deck.length}</b> 张</p>
      <p>成就：${achievements().join(" · ")}</p>
      <p class="muted-note">本局种子 ${state.seed}</p>
      <div class="choice-row">
        <button class="primary" id="btnNew" type="button">全新随机种子挑战</button>
        <button type="button" id="btnSame">同一颗种子再战</button>
        <button type="button" id="btnShowDeckEnd">查看卡组</button>
      </div>
    </div>`;
    document.getElementById("btnNew").onclick = () => { AudioFX.ensure(); newRun(randSeed()); };
    document.getElementById("btnSame").onclick = () => { AudioFX.ensure(); newRun(state.seed); };
    document.getElementById("btnShowDeckEnd").onclick = () => showDeck();
  }

  document.getElementById("btnMute").onclick = () => {
    AudioFX.muted = !AudioFX.muted;
    document.getElementById("btnMute").textContent = AudioFX.muted ? "音效:关" : "音效:开";
  };
  document.getElementById("btnDeck").onclick = () => { if (state.run) showDeck(); };

  const tip = document.getElementById("tooltip");
  document.addEventListener("mouseover", e => {
    const t = e.target.closest("[data-tip]");
    if (!t) { tip.classList.add("hidden"); return; }
    tip.textContent = t.getAttribute("data-tip");
    tip.classList.remove("hidden");
  });
  document.addEventListener("mousemove", e => {
    if (tip.classList.contains("hidden")) return;
    tip.style.left = Math.min(window.innerWidth - 260, e.clientX + 14) + "px";
    tip.style.top = Math.min(window.innerHeight - 80, e.clientY + 14) + "px";
  });
  document.addEventListener("keydown", e => {
    if ((e.key === "e" || e.key === "E") && state.screen === "combat" && !state.busy) {
      e.preventDefault();
      endTurn();
    }
  });

  window.SpireOfEchoes = {
    state,
    newRun,
    tryPlay,
    endTurn,
    CARDS,
    RELICS
  };

  render();
})();
  