/**
 * Deterministic & Interactive Battle + Chain Burst Simulation Engine
 * Unifies choreographed auto-progression and real player keyboard/click combat.
 */

import { getCharacterById } from './data.js';

export const BATTLE_TOTAL_DURATION = 36.0;
export const ULT_CUTSCENE_START = 22.5;
export const ULT_CUTSCENE_END = 31.5;

const SCRIPTED_HITS = [
  { t: 3.85, kind: 'skill', slot: 0, dmg: 18420, type: 'normal', dx: -40, dy: -20, angle: -0.5, color: '#39e5a6' },
  { t: 4.35, kind: 'ai', dmg: 14280, type: 'weak', dx: 65, dy: 18, angle: 0.4, color: '#2ed3ff' },
  { t: 4.85, kind: 'ai', dmg: 11650, type: 'normal', dx: -80, dy: 30, angle: -0.9, color: '#ff5b36' },
  { t: 5.45, kind: 'skill', slot: 1, dmg: 34890, type: 'crit', dx: 20, dy: -45, angle: 0.2, color: '#39e5a6', heavy: true },
  { t: 6.15, kind: 'ai', dmg: 22410, type: 'weak', dx: 92, dy: -12, angle: 0.7, color: '#2ed3ff' },
  { t: 7.05, kind: 'skill', slot: 2, dmg: 16200, type: 'normal', dx: -25, dy: 10, angle: -0.2, color: '#39e5a6' },
  { t: 7.80, kind: 'ai', dmg: 28940, type: 'crit', dx: 48, dy: 35, angle: 1.1, color: '#e2a23b' },
  { t: 8.85, kind: 'skill', slot: 3, dmg: 46720, type: 'crit', dx: -15, dy: -32, angle: -0.7, color: '#39e5a6', heavy: true },
  { t: 9.85, kind: 'ai', dmg: 26300, type: 'weak', dx: 76, dy: -25, angle: 0.5, color: '#2ed3ff' },
  { t: 10.65, kind: 'skill', slot: 0, dmg: 29410, type: 'crit', dx: -54, dy: 14, angle: -0.4, color: '#39e5a6' },
  // Link Time burst
  { t: 12.10, kind: 'link', dmg: 52800, type: 'crit', dx: -30, dy: -28, angle: -0.6, color: '#39e5a6', heavy: true },
  { t: 12.85, kind: 'link', dmg: 44920, type: 'weak', dx: 82, dy: 10, angle: 0.3, color: '#2ed3ff', heavy: true },
  { t: 13.70, kind: 'link', dmg: 38640, type: 'normal', dx: -68, dy: 24, angle: 0.9, color: '#ff5b36' },
  { t: 14.55, kind: 'link', dmg: 59120, type: 'crit', dx: 18, dy: -50, angle: -0.3, color: '#ffe26a', heavy: true },
  { t: 15.40, kind: 'link', dmg: 48300, type: 'weak', dx: 60, dy: 28, angle: 0.8, color: '#2ed3ff' },
  { t: 16.35, kind: 'link', dmg: 54710, type: 'crit', dx: -40, dy: -16, angle: -0.8, color: '#39e5a6', heavy: true },
  // Overdrive exchange
  { t: 18.20, kind: 'od', dmg: 19450, type: 'normal', dx: 40, dy: -20, angle: 0.4, color: '#ff5b36' },
  { t: 19.30, kind: 'od', dmg: 33200, type: 'weak', dx: -55, dy: 18, angle: -0.5, color: '#2ed3ff' },
  { t: 20.40, kind: 'od', dmg: 41800, type: 'crit', dx: 24, dy: -36, angle: 0.2, color: '#ffe26a', heavy: true },
  { t: 21.40, kind: 'od', dmg: 29800, type: 'weak', dx: 78, dy: 12, angle: 0.6, color: '#2ed3ff' },
  // Post-Chain Break Finish
  { t: 31.85, kind: 'break', dmg: 88420, type: 'crit', dx: -20, dy: -30, angle: -0.6, color: '#2ed3ff', heavy: true },
  { t: 32.55, kind: 'break', dmg: 76310, type: 'weak', dx: 66, dy: -10, angle: 0.5, color: '#2ed3ff', heavy: true },
  { t: 33.25, kind: 'break', dmg: 94150, type: 'crit', dx: 0, dy: -46, angle: -0.2, color: '#ffe26a', heavy: true },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function piecewise(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const span = keys[i][0] - keys[i - 1][0] || 1;
      return lerp(keys[i - 1][1], keys[i][1], (t - keys[i - 1][0]) / span);
    }
  }
  return keys[keys.length - 1][1];
}

/**
 * Pure deterministic battle & ultimate evaluation for time tBattle ∈ [0, 36].
 */
export function evaluateChoreographedBattle(tBattle, partyIds, erinEquippedSkills) {
  const t = clamp(tBattle, 0, BATTLE_TOTAL_DURATION);
  const leader = getCharacterById(partyIds[0] || 'erin');
  const skills = (erinEquippedSkills || leader.equippedSkills).map(
    (sid) => leader.skills.find((s) => s.id === sid) || leader.skills[0]
  );

  // Boss HP across 4 layers (4.0 -> 0.0)
  const bossStocks = piecewise(t, [
    [0, 4.0],
    [3.5, 4.0],
    [11.5, 3.12],
    [17.5, 2.18],
    [22.5, 1.72],
    [31.5, 0.54],
    [34.1, 0.0],
    [36.0, 0.0],
  ]);

  const bossStocksLeft = bossStocks <= 0 ? 0 : Math.ceil(bossStocks);
  const bossCurrentLayerPct = bossStocks <= 0 ? 0 : (bossStocks % 1 === 0 ? 100 : (bossStocks % 1) * 100);

  // Boss Mode (normal -> overdrive -> break)
  let battleMode = 'normal';
  let modeGaugePct = 0;
  let breakRemain = 0;
  if (t < 17.5) {
    battleMode = 'normal';
    modeGaugePct = piecewise(t, [
      [0, 0],
      [3.5, 6],
      [11.5, 68],
      [17.5, 100],
    ]);
  } else if (t < 29.8) {
    battleMode = 'overdrive';
    modeGaugePct = piecewise(t, [
      [17.5, 100],
      [22.5, 86],
      [28.5, 42],
      [29.8, 0],
    ]);
  } else {
    battleMode = 'break';
    modeGaugePct = 0;
    breakRemain = Math.max(0, 10.0 - (t - 29.8));
  }

  // Link Gauge (0..100, reaches 100% at 11.5, drains to 0% by 17.5, recovers slowly afterward)
  let linkGauge = 0;
  let linkActive = false;
  if (t < 11.5) {
    linkGauge = piecewise(t, [
      [0, 22],
      [3.5, 30],
      [8.8, 78],
      [11.5, 100],
    ]);
  } else if (t < 17.5) {
    linkActive = true;
    linkGauge = piecewise(t, [
      [11.5, 100],
      [17.5, 0],
    ]);
  } else {
    linkGauge = piecewise(t, [
      [17.5, 0],
      [22.5, 38],
      [36.0, 64],
    ]);
  }

  // Party HP & Ultimates
  const partyMembers = partyIds.map((cid, idx) => {
    const ch = getCharacterById(cid);
    let ultPct = 0;
    if (t < 22.5) {
      const start = [28, 22, 34, 18][idx];
      const targetAt21 = 100;
      const reachTime = [20.6, 21.1, 21.4, 21.8][idx];
      ultPct = piecewise(t, [
        [0, start],
        [3.5, start + 6],
        [11.5, 62 + idx * 3],
        [17.5, 86],
        [reachTime, targetAt21],
        [22.5, 100],
      ]);
    } else if (t < 31.5) {
      const fireAt = [22.5, 24.0, 25.4, 26.8][idx];
      ultPct = t >= fireAt ? 0 : 100;
    } else {
      ultPct = piecewise(t, [
        [31.5, 8],
        [36.0, 32 + idx * 4],
      ]);
    }

    const hpPct = piecewise(t, [
      [0, 100],
      [11.5, 91 - idx * 2],
      [17.5, 95 - idx],
      [21.5, 79 - idx * 3],
      [31.5, 88 - idx * 2],
      [36.0, 92 - idx],
    ]);

    return {
      char: ch,
      isPlayer: idx === 0,
      hpPct,
      hpVal: Math.round((ch.baseStats.hp * hpPct) / 100),
      maxHp: ch.baseStats.hp,
      ultPct: Math.round(ultPct),
      ultReady: ultPct >= 100,
    };
  });

  // Skill Cooldowns (tracks scripted casts at t=3.8, 5.4, 7.0, 8.8, 10.6, 13.5, 15.2, 19.8, 31.8)
  const castSchedules = [
    [3.8, 10.6, 15.0, 20.4, 31.8],
    [5.4, 15.8, 32.1],
    [7.0, 21.0],
    [8.8, 32.4],
  ];

  const skillStates = skills.map((sk, idx) => {
    const casts = castSchedules[idx] || [];
    let lastCast = -999;
    for (const c of casts) {
      if (t >= c) lastCast = c;
    }
    const elapsed = t - lastCast;
    const remain = lastCast > -100 && elapsed < sk.cd ? sk.cd - elapsed : 0;
    const readyFlash = lastCast > -100 && elapsed >= sk.cd && elapsed < sk.cd + 0.8;
    return {
      skill: sk,
      keyLabel: String(idx + 1),
      remain,
      cdRatio: remain > 0 ? remain / sk.cd : 0,
      ready: remain <= 0,
      readyFlash,
      justCast: elapsed >= 0 && elapsed < 0.35,
    };
  });

  // Floating Damage Numbers & Slash Arcs
  const popups = [];
  const slashes = [];
  for (let i = 0; i < SCRIPTED_HITS.length; i++) {
    const h = SCRIPTED_HITS[i];
    const age = t - h.t;
    if (age >= 0 && age <= 1.25) {
      const rise = age * 72;
      const alpha = age < 0.12 ? age / 0.12 : age > 0.85 ? 1 - (age - 0.85) / 0.4 : 1;
      const scale = age < 0.1 ? lerp(1.38, 1.0, age / 0.1) : 1.0;
      popups.push({
        id: `hit-${i}`,
        dmg: h.dmg,
        type: h.type,
        x: 960 + h.dx * 2.2,
        y: 440 + h.dy * 1.6 - rise,
        alpha: clamp(alpha, 0, 1),
        scale,
      });
    }
    if (age >= 0 && age <= 0.55) {
      slashes.push(h);
    }
  }

  // Event Banners
  let banner = null;
  if (t >= 0.3 && t < 3.4) {
    banner = {
      kind: 'intro',
      sub: 'ANNIHILATION TARGET // 天渊兽降临',
      main: '焰冠龙 伊格瑞斯',
      alpha: t < 0.7 ? (t - 0.3) / 0.4 : t > 2.9 ? (3.4 - t) / 0.5 : 1,
    };
  } else if (t >= 11.5 && t < 13.7) {
    banner = {
      kind: 'link',
      sub: 'LINK GAUGE 100% // 全队连携强化',
      main: '连携时刻 LINK TIME!!',
      alpha: t < 11.8 ? (t - 11.5) / 0.3 : t > 13.2 ? (13.7 - t) / 0.5 : 1,
    };
  } else if (t >= 17.5 && t < 19.9) {
    banner = {
      kind: 'overdrive',
      sub: 'WARNING // 敌方能量突破临界',
      main: '首领进入超载 OVERDRIVE',
      alpha: t < 17.8 ? (t - 17.5) / 0.3 : t > 19.4 ? (19.9 - t) / 0.5 : 1,
    };
  } else if (t >= 31.5 && t < 33.4) {
    banner = {
      kind: 'break',
      sub: 'MODE GAUGE SHATTERED // 连锁破防成功',
      main: '首领破防 BREAK!!',
      alpha: t < 31.8 ? (t - 31.5) / 0.3 : t > 32.9 ? (33.4 - t) / 0.5 : 1,
    };
  } else if (t >= 34.15 && t <= 36.0) {
    banner = {
      kind: 'victory',
      sub: 'QUEST ACCOMPLISHED // 讨伐完成',
      main: '焰冠龙 伊格瑞斯 讨伐成功',
      alpha: t < 34.5 ? (t - 34.15) / 0.35 : 1,
    };
  }

  // Ultimate Cutscene Payload (when 22.5 <= t < 31.5)
  const inUltimateCutscene = t >= ULT_CUTSCENE_START && t < ULT_CUTSCENE_END;
  const ultState = evaluateUltimateAt(inUltimateCutscene ? t - ULT_CUTSCENE_START : 0, partyIds);

  return {
    t,
    inUltimateCutscene,
    ultState,
    bossStocksLeft,
    bossCurrentLayerPct,
    battleMode,
    modeGaugePct,
    breakRemain,
    linkGauge: Math.round(linkGauge),
    linkActive,
    partyMembers,
    skillStates,
    popups,
    slashes,
    banner,
  };
}

/**
 * Deterministic Ultimate & 4-Chain Burst evaluation (tUlt ∈ [0, 9.0s])
 */
export function evaluateUltimateAt(tUlt, partyIds) {
  const t = clamp(tUlt, 0, 9.0);
  const chainChars = (partyIds || ['erin', 'rock', 'shea', 'bardo']).map((id) => getCharacterById(id));
  const chainSteps = [
    { start: 0.0, dmg: 248500, label: 'CHAIN 1' },
    { start: 1.5, dmg: 216400, label: 'CHAIN 2' },
    { start: 2.9, dmg: 312800, label: 'CHAIN 3' },
    { start: 4.3, dmg: 198200, label: 'CHAIN 4' },
  ];

  let activeChainCount = 0;
  for (const s of chainSteps) {
    if (t >= s.start) activeChainCount++;
  }

  const fullBurst = t >= 5.65;
  const initiator = chainChars[0];
  const finisherName = initiator.ultimateFinisher || '终末风皇·万象穿空烈风破';
  const totalDamage = fullBurst
    ? Math.round(lerp(975900, 1284650, (t - 5.65) / 1.4))
    : chainSteps.slice(0, activeChainCount).reduce((acc, s) => acc + s.dmg, 0);

  const bossModeAfterPct = fullBurst ? Math.max(0, Math.round(lerp(42, 0, (t - 5.65) / 1.6))) : Math.round(lerp(86, 42, t / 5.65));
  const bossBroken = fullBurst && t >= 7.2;

  return {
    t,
    chainChars,
    chainSteps,
    activeChainCount,
    fullBurst,
    initiator,
    finisherName,
    totalDamage,
    bossModeAfterPct,
    bossBroken,
  };
}

/**
 * Interactive Playable Battle Session (for player key 1/2/3/4/R/Space inputs)
 */
export class InteractiveBattleSession {
  constructor(partyIds, erinEquippedSkills, onTriggerUltimate, onBattleComplete) {
    this.partyIds = partyIds;
    this.erinEquippedSkills = erinEquippedSkills;
    this.onTriggerUltimate = onTriggerUltimate;
    this.onBattleComplete = onBattleComplete;

    this.autoChoreography = true;
    this.tBattle = 0;
    this.manualMode = false;

    // Manual override buffers when player casts skills/ult
    this.manualCooldowns = [0, 0, 0, 0];
    this.manualPopups = [];
    this.manualSlashes = [];
    this.manualBossDamage = 0;
    this.manualUltGain = 0;
    this.manualLinkGain = 0;
    this.manualBanner = null;
    this.manualBannerTimer = 0;
    this.hitCounter = 0;
  }

  reset(partyIds, erinEquippedSkills) {
    this.partyIds = partyIds;
    this.erinEquippedSkills = erinEquippedSkills;
    this.tBattle = 0;
    this.manualMode = false;
    this.autoChoreography = true;
    this.manualCooldowns = [0, 0, 0, 0];
    this.manualPopups = [];
    this.manualSlashes = [];
    this.manualBossDamage = 0;
    this.manualUltGain = 0;
    this.manualLinkGain = 0;
    this.manualBanner = null;
    this.manualBannerTimer = 0;
  }

  step(dt) {
    if (this.autoChoreography && !this.manualMode) {
      this.tBattle += dt;
      if (this.tBattle >= BATTLE_TOTAL_DURATION) {
        this.tBattle = BATTLE_TOTAL_DURATION;
        if (this.onBattleComplete) this.onBattleComplete();
      }
    } else {
      // Gentle idle tick in manual mode so gauges stay responsive
      this.tBattle = Math.min(BATTLE_TOTAL_DURATION - 3, this.tBattle + dt * 0.45);
    }

    for (let i = 0; i < 4; i++) {
      if (this.manualCooldowns[i] > 0) {
        this.manualCooldowns[i] = Math.max(0, this.manualCooldowns[i] - dt);
      }
    }
    this.manualPopups = this.manualPopups
      .map((p) => ({ ...p, age: p.age + dt }))
      .filter((p) => p.age < 1.25);
    this.manualSlashes = this.manualSlashes.filter((s) => this.tBattle - s.t < 0.65);

    if (this.manualBannerTimer > 0) {
      this.manualBannerTimer = Math.max(0, this.manualBannerTimer - dt);
      if (this.manualBannerTimer === 0) this.manualBanner = null;
    }
  }

  castSkill(slotIdx) {
    const leader = getCharacterById(this.partyIds[0] || 'erin');
    const skills = this.erinEquippedSkills.map(
      (sid) => leader.skills.find((s) => s.id === sid) || leader.skills[0]
    );
    const sk = skills[slotIdx];
    if (!sk) return false;

    this.manualMode = true;
    this.autoChoreography = false;
    if (this.manualCooldowns[slotIdx] > 0) return false;

    this.manualCooldowns[slotIdx] = sk.cd;
    this.hitCounter++;
    const isCrit = slotIdx % 2 === 1 || this.hitCounter % 3 === 0;
    const isWeak = sk.icon === 'whirlwind' || this.hitCounter % 4 === 0;
    const dmgType = isWeak ? 'weak' : isCrit ? 'crit' : 'normal';
    const dmg = Math.round(sk.powerMod * (isCrit ? 115 : 74) + (this.hitCounter % 7) * 430);

    this.manualBossDamage += 0.14;
    this.manualUltGain = Math.min(100, this.manualUltGain + 24);
    this.manualLinkGain = Math.min(100, this.manualLinkGain + 18);

    const dx = ((this.hitCounter % 5) - 2) * 62;
    const dy = ((this.hitCounter % 3) - 1) * 38;
    this.manualPopups.push({
      id: `man-${this.hitCounter}`,
      dmg,
      type: dmgType,
      baseX: 960 + dx,
      baseY: 440 + dy,
      age: 0,
    });
    this.manualSlashes.push({
      t: this.tBattle,
      dx: dx * 0.4,
      dy: dy * 0.4,
      angle: ((this.hitCounter % 4) - 1.5) * 0.45,
      color: dmgType === 'weak' ? '#2ed3ff' : '#39e5a6',
      heavy: isCrit,
    });

    this.manualBanner = {
      kind: 'skill',
      sub: `SKILL ACTIVATED // 技能发动`,
      main: `${leader.name} · ${sk.name}`,
      alpha: 1,
    };
    this.manualBannerTimer = 1.1;
    return true;
  }

  basicStrike() {
    this.manualMode = true;
    this.autoChoreography = false;
    this.hitCounter++;
    const dmgType = this.hitCounter % 4 === 0 ? 'crit' : 'normal';
    const dmg = dmgType === 'crit' ? 21450 : 11840 + (this.hitCounter % 5) * 610;
    this.manualBossDamage += 0.05;
    this.manualUltGain = Math.min(100, this.manualUltGain + 12);
    this.manualLinkGain = Math.min(100, this.manualLinkGain + 10);

    const dx = ((this.hitCounter % 5) - 2) * 52;
    const dy = ((this.hitCounter % 3) - 1) * 30;
    this.manualPopups.push({
      id: `atk-${this.hitCounter}`,
      dmg,
      type: dmgType,
      baseX: 960 + dx,
      baseY: 455 + dy,
      age: 0,
    });
    this.manualSlashes.push({
      t: this.tBattle,
      dx: dx * 0.35,
      dy: dy * 0.35,
      angle: (this.hitCounter % 2 === 0 ? -0.5 : 0.5),
      color: '#39e5a6',
      heavy: dmgType === 'crit',
    });
  }

  castUltimate() {
    this.manualMode = true;
    this.autoChoreography = false;
    this.manualUltGain = 0;
    if (this.onTriggerUltimate) this.onTriggerUltimate();
  }

  getSnapshot() {
    const base = evaluateChoreographedBattle(this.tBattle, this.partyIds, this.erinEquippedSkills);
    if (!this.manualMode) return base;

    const leader = getCharacterById(this.partyIds[0] || 'erin');
    const skills = this.erinEquippedSkills.map(
      (sid) => leader.skills.find((s) => s.id === sid) || leader.skills[0]
    );

    const mergedSkills = skills.map((sk, idx) => {
      const rem = this.manualCooldowns[idx];
      return {
        skill: sk,
        keyLabel: String(idx + 1),
        remain: rem,
        cdRatio: rem > 0 ? rem / sk.cd : 0,
        ready: rem <= 0,
        readyFlash: false,
        justCast: rem > sk.cd - 0.3,
      };
    });

    const manualExtraPopups = this.manualPopups.map((p) => ({
      id: p.id,
      dmg: p.dmg,
      type: p.type,
      x: p.baseX,
      y: p.baseY - p.age * 74,
      alpha: p.age > 0.85 ? Math.max(0, 1 - (p.age - 0.85) / 0.4) : 1,
      scale: p.age < 0.1 ? 1.3 : 1.0,
    }));

    const adjustedStocks = Math.max(0.18, base.bossStocksLeft - 1 + base.bossCurrentLayerPct / 100 - this.manualBossDamage);
    const partyMembers = base.partyMembers.map((m, i) => {
      const ult = Math.min(100, Math.round(m.ultPct + this.manualUltGain * (i === 0 ? 1.4 : 1.0)));
      return { ...m, ultPct: ult, ultReady: ult >= 100 };
    });

    return {
      ...base,
      bossStocksLeft: Math.ceil(adjustedStocks),
      bossCurrentLayerPct: (adjustedStocks % 1 === 0 ? 100 : (adjustedStocks % 1) * 100),
      linkGauge: Math.min(100, base.linkGauge + this.manualLinkGain),
      partyMembers,
      skillStates: mergedSkills,
      popups: [...base.popups, ...manualExtraPopups],
      slashes: [...base.slashes, ...this.manualSlashes],
      banner: this.manualBanner || base.banner,
    };
  }
}
