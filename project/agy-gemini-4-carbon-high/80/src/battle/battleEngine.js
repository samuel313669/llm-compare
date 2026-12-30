// Deterministic + Interactive Battle & Chain Burst Engine (Sections 4.4, 4.5, 5, 6)
// Evaluates complete ARPG HUD & presentation state at any battle timestamp `bt` (0..36s)
// while also layering live player keyboard/mouse skill & Ougi triggers in interactive mode.

import { CHAIN_FINISHERS, computeCharacterStats } from '../data/gameData.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

// Piecewise linear curve helper: [[t0, v0], [t1, v1], ...]
function sampleCurve(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 0; i < points.length - 1; i++) {
    const [t0, v0] = points[i];
    const [t1, v1] = points[i + 1];
    if (t <= t1) {
      const u = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * u;
    }
  }
  return points[points.length - 1][1];
}

export class BattleEngine {
  constructor() {
    this.duration = 36.0;
    this.squad = [];
    this.squadStats = [];
    this.lockOn = true;
    this.manualHits = [];
    this.manualCooldownOffsets = [0, 0, 0, 0];
    this.manualVfx = [];
    this.manualBonusDmg = 0;
    this.scriptedHits = this.buildScriptedHits();
    this.scriptedSkillCasts = [
      { slot: 0, time: 3.4 },
      { slot: 1, time: 5.0 },
      { slot: 2, time: 6.9 },
      { slot: 3, time: 10.8 },
      { slot: 0, time: 11.8 },
      { slot: 2, time: 15.6 },
      { slot: 1, time: 31.2 },
      { slot: 0, time: 32.1 },
    ];
  }

  setSquad(squadChars) {
    this.squad = squadChars;
    this.squadStats = squadChars.map((c) => computeCharacterStats(c));
  }

  reset() {
    this.lockOn = true;
    this.manualHits = [];
    this.manualCooldownOffsets = [-999, -999, -999, -999];
    this.manualVfx = [];
    this.manualBonusDmg = 0;
  }

  buildScriptedHits() {
    // Rich rhythm of Normal, Critical, and Water Weakness damage numbers + Ougi bursts
    const hits = [
      // Phase 2: Skirmish (3.1s - 8.5s)
      { t: 3.3, val: 1480, kind: 'normal', dx: -48, dy: -16, el: 'wind' },
      { t: 3.55, val: 3620, kind: 'crit', dx: 34, dy: -42, el: 'wind' },
      { t: 4.05, val: 1640, kind: 'normal', dx: -72, dy: 12, el: 'fire' },
      { t: 4.5, val: 4890, kind: 'weak', dx: 64, dy: -28, el: 'water' },
      { t: 5.1, val: 3940, kind: 'crit', dx: -22, dy: -56, el: 'wind' },
      { t: 5.55, val: 1820, kind: 'normal', dx: 78, dy: 18, el: 'earth' },
      { t: 6.1, val: 5320, kind: 'weak', dx: -58, dy: -34, el: 'water' },
      { t: 6.95, val: 4410, kind: 'crit', dx: 18, dy: -62, el: 'wind' },
      { t: 7.45, val: 1790, kind: 'normal', dx: -84, dy: -8, el: 'fire' },
      { t: 8.0, val: 5640, kind: 'weak', dx: 52, dy: -38, el: 'water' },

      // Phase 3: Link Time (8.5s - 14.0s) - high frequency empowered hits
      { t: 8.9, val: 4980, kind: 'crit', dx: -40, dy: -48, el: 'wind' },
      { t: 9.35, val: 6480, kind: 'weak', dx: 68, dy: -24, el: 'water' },
      { t: 9.8, val: 4720, kind: 'crit', dx: -75, dy: 6, el: 'fire' },
      { t: 10.3, val: 2560, kind: 'normal', dx: 30, dy: 22, el: 'earth' },
      { t: 10.85, val: 5520, kind: 'crit', dx: -14, dy: -66, el: 'wind' },
      { t: 11.4, val: 7120, kind: 'weak', dx: 76, dy: -44, el: 'water' },
      { t: 11.9, val: 5190, kind: 'crit', dx: -54, dy: -30, el: 'wind' },
      { t: 12.5, val: 2690, kind: 'normal', dx: 44, dy: 14, el: 'fire' },
      { t: 13.1, val: 6850, kind: 'weak', dx: -62, dy: -52, el: 'water' },
      { t: 13.65, val: 5340, kind: 'crit', dx: 24, dy: -38, el: 'earth' },

      // Phase 4: Boss Overdrive suppression (14.0s - 18.5s)
      { t: 14.7, val: 1950, kind: 'normal', dx: -45, dy: -15, el: 'wind' },
      { t: 15.65, val: 4680, kind: 'crit', dx: 38, dy: -50, el: 'wind' },
      { t: 16.35, val: 6150, kind: 'weak', dx: -66, dy: -32, el: 'water' },
      { t: 17.1, val: 4290, kind: 'crit', dx: 58, dy: -18, el: 'fire' },
      { t: 17.8, val: 2280, kind: 'normal', dx: -25, dy: 16, el: 'earth' },

      // Phase 6: Boss BREAK Shatter Barrage (30.6s - 34.0s)
      { t: 30.85, val: 9840, kind: 'crit', dx: -54, dy: -42, el: 'wind' },
      { t: 31.35, val: 12460, kind: 'weak', dx: 62, dy: -54, el: 'water' },
      { t: 31.85, val: 10520, kind: 'crit', dx: -20, dy: -68, el: 'fire' },
      { t: 32.35, val: 11280, kind: 'crit', dx: 48, dy: -26, el: 'wind' },
      { t: 32.9, val: 13950, kind: 'weak', dx: -68, dy: -46, el: 'water' },
      { t: 33.55, val: 15680, kind: 'crit', dx: 8, dy: -60, el: 'wind' },
    ];
    return hits;
  }

  // Interactive player skill trigger
  triggerSkill(slotIdx, currentBt) {
    const leader = this.squad[0];
    const stats = this.squadStats[0];
    if (!leader || !stats) return false;
    const sk = stats.activeSkills[slotIdx];
    if (!sk) return false;

    // Check current cooldown
    const cdState = this.computeSkillState(slotIdx, sk, currentBt);
    if (cdState.remaining > 0.08) return false;

    this.manualCooldownOffsets[slotIdx] = currentBt;
    const dmg = Math.round(stats.atk * 2.15 + slotIdx * 420);
    const isCrit = slotIdx % 2 === 0;
    this.manualBonusDmg = Math.min(28, this.manualBonusDmg + 3.5);
    this.manualHits.push({
      t: currentBt,
      val: isCrit ? Math.round(dmg * 1.55) : dmg,
      kind: isCrit ? 'crit' : 'normal',
      dx: (slotIdx - 1.5) * 46,
      dy: -35 - (slotIdx % 2) * 24,
      el: leader.element,
      label: sk.name,
    });
    this.manualVfx.push({
      t0: currentBt,
      dur: 0.55,
      kind: 'slash',
      element: leader.element,
      angle: -0.6 + slotIdx * 0.42,
    });
    return true;
  }

  toggleLockOn() {
    this.lockOn = !this.lockOn;
    return this.lockOn;
  }

  computeSkillState(slotIdx, sk, bt) {
    const cd = sk.cd || 8.0;
    let lastCast = -999;
    for (const c of this.scriptedSkillCasts) {
      if (c.slot === slotIdx && c.time <= bt) {
        lastCast = Math.max(lastCast, c.time);
      }
    }
    if (this.manualCooldownOffsets[slotIdx] <= bt) {
      lastCast = Math.max(lastCast, this.manualCooldownOffsets[slotIdx]);
    }

    const elapsed = bt - lastCast;
    const remaining = lastCast < 0 || elapsed >= cd ? 0 : Math.max(0, cd - elapsed);
    const justCast = lastCast >= 0 && elapsed >= 0 && elapsed < 0.42;
    const readyFlash = lastCast >= 0 && elapsed >= cd && elapsed < cd + 0.85;

    return {
      id: sk.id,
      name: sk.name,
      icon: sk.icon,
      cd,
      remaining,
      ratio: remaining > 0 ? remaining / cd : 0,
      justCast,
      readyFlash,
    };
  }

  getSnapshot(bt) {
    const t = clamp(bt, 0, this.duration);
    const squad = this.squad;
    const leader = squad[0];
    const finisherDef = CHAIN_FINISHERS[leader ? leader.element : 'wind'] || CHAIN_FINISHERS.wind;

    // 1. Boss Multi-Layer HP (400 = 4 full layers of 100 each)
    const rawBossUnits = sampleCurve(
      [
        [0.0, 400],
        [3.0, 400],
        [8.5, 282],
        [14.0, 188],
        [18.5, 152],
        [19.6, 124],
        [21.5, 96],
        [23.4, 64],
        [25.4, 38],
        [28.0, 14],
        [30.5, 14],
        [34.0, 0],
        [36.0, 0],
      ],
      t
    );
    const bossUnits = t >= 33.9 ? 0 : Math.max(1, rawBossUnits - this.manualBonusDmg * (t < 30 ? 1 : 0.2));
    const delayedUnits = sampleCurve(
      [
        [0.0, 400],
        [3.4, 400],
        [8.9, 288],
        [14.4, 194],
        [18.9, 155],
        [20.1, 128],
        [22.0, 100],
        [23.9, 68],
        [25.9, 42],
        [28.6, 16],
        [30.9, 14],
        [34.4, 0],
        [36.0, 0],
      ],
      t
    );

    const remainingLayers = bossUnits <= 0 ? 0 : Math.ceil(bossUnits / 100);
    const currentLayerPct =
      bossUnits <= 0 ? 0 : bossUnits % 100 === 0 ? 100 : bossUnits % 100;
    const delayedLayerPct =
      delayedUnits <= 0 || Math.ceil(delayedUnits / 100) > remainingLayers
        ? 100
        : Math.max(currentLayerPct, delayedUnits % 100 === 0 ? 100 : delayedUnits % 100);

    // 2. Boss Mode State & Gauge: normal -> overdrive (14.0..28.1) -> break (28.1..36.0)
    let bossMode = 'normal';
    let modePct = 0;
    if (t < 14.0) {
      bossMode = 'normal';
      modePct = sampleCurve(
        [
          [0.0, 10],
          [3.0, 12],
          [8.5, 68],
          [14.0, 100],
        ],
        t
      );
    } else if (t < 28.1) {
      bossMode = 'overdrive';
      modePct = sampleCurve(
        [
          [14.0, 100],
          [18.5, 62],
          [19.6, 48],
          [21.5, 34],
          [23.4, 18],
          [25.4, 7],
          [28.1, 0],
        ],
        t
      );
    } else {
      bossMode = 'break';
      // Break stun recovery bar (drains down during break window)
      modePct = sampleCurve(
        [
          [28.1, 100],
          [34.2, 18],
          [36.0, 0],
        ],
        t
      );
    }

    // 3. Link Gauge & Link Time (reaches 100% at 8.5s, drains during Link Time 8.5..14.0s, rebuilds slightly after)
    const linkActive = t >= 8.5 && t < 14.0;
    const linkPct = sampleCurve(
      [
        [0.0, 46],
        [3.0, 48],
        [8.5, 100],
        [14.0, 0],
        [18.5, 36],
        [28.5, 84],
        [34.0, 96],
      ],
      t
    );

    // 4. Squad HP & Ougi Gauges (4 members)
    const ougiReleaseTimes = [18.6, 20.5, 22.4, 24.3];
    const baseOugiStarts = [62, 56, 65, 53];
    const squadHud = squad.map((ch, idx) => {
      const st = this.squadStats[idx] || { hp: 6500 };
      const maxHp = st.hp;
      // Slight damage dip around 15.2s (Overdrive shockwave), healed by Thea at 16.6s
      const hpRatio = sampleCurve(
        [
          [0.0, 1.0],
          [6.0, 0.96 - idx * 0.01],
          [14.8, 0.93 - idx * 0.015],
          [15.3, 0.72 - idx * 0.03],
          [16.8, 0.95 - idx * 0.01],
          [36.0, 0.95 - idx * 0.01],
        ],
        t
      );
      const delayedHpRatio = sampleCurve(
        [
          [0.0, 1.0],
          [15.3, 0.93 - idx * 0.015],
          [16.1, 0.72 - idx * 0.03],
          [17.0, 0.95 - idx * 0.01],
          [36.0, 0.95 - idx * 0.01],
        ],
        t
      );

      let ougiPct = 0;
      const relT = ougiReleaseTimes[idx];
      if (t < relT) {
        ougiPct = sampleCurve(
          [
            [0.0, baseOugiStarts[idx]],
            [3.0, baseOugiStarts[idx]],
            [8.5, 78 + idx * 2],
            [14.0, 96],
            [16.2 + idx * 0.25, 100],
            [relT, 100],
          ],
          t
        );
      } else {
        ougiPct = sampleCurve(
          [
            [relT, 100],
            [relT + 0.35, 0],
            [30.5, 8],
            [34.5, 34 + idx * 4],
          ],
          t
        );
      }

      return {
        id: ch.id,
        name: ch.name,
        en: ch.en,
        level: ch.level,
        element: ch.element,
        weaponType: ch.weaponType,
        isLeader: idx === 0,
        hp: Math.round(maxHp * hpRatio),
        maxHp,
        hpPct: hpRatio * 100,
        delayedHpPct: Math.max(hpRatio * 100, delayedHpRatio * 100),
        ougiPct: Math.round(clamp(ougiPct, 0, 100)),
        ougiReady: ougiPct >= 99.5,
        buffed: linkActive || (t >= 18.5 && t <= 30.5),
      };
    });

    // 5. Leader 4 Skills Cooldown States
    const leaderSkills = (this.squadStats[0] ? this.squadStats[0].activeSkills : []).map((sk, idx) =>
      this.computeSkillState(idx, sk, t)
    );

    // 6. Ougi & Chain Burst Presentation State (4.5: 18.5s .. 30.5s)
    let ougiCutin = null;
    const c0 = squad[0];
    const c1 = squad[1] || squad[0];
    const c2 = squad[2] || squad[0];
    const c3 = squad[3] || squad[0];
    const totalChainDmg =
      (c0 ? c0.ougi.damage : 52400) +
      (c1 ? c1.ougi.damage : 56800) +
      (c2 ? c2.ougi.damage : 68900) +
      (c3 ? c3.ougi.damage : 61200) +
      finisherDef.damage;

    const chainSteps = [
      { start: 18.5, end: 20.5, chain: 1, char: c0 },
      { start: 20.5, end: 22.4, chain: 2, char: c1 },
      { start: 22.4, end: 24.3, chain: 3, char: c2 },
      { start: 24.3, end: 26.3, chain: 4, char: c3 },
    ];

    for (const stp of chainSteps) {
      if (t >= stp.start && t < stp.end && stp.char) {
        const localP = (t - stp.start) / (stp.end - stp.start);
        ougiCutin = {
          mode: 'caster',
          chainCount: stp.chain,
          isFullChainTrigger: stp.chain === 4,
          casterName: stp.char.name,
          casterEn: stp.char.en,
          casterTitle: stp.char.title,
          element: stp.char.element,
          ougiName: stp.char.ougi.name,
          ougiEn: stp.char.ougi.en,
          damage: stp.char.ougi.damage,
          isWeakness: stp.char.element === 'water',
          showDamage: localP >= 0.46,
          progress: localP,
        };
        break;
      }
    }

    if (t >= 26.3 && t < 30.5) {
      const localP = (t - 26.3) / (30.5 - 26.3);
      ougiCutin = {
        mode: 'finisher',
        chainCount: 4,
        firstCasterName: c0 ? c0.name : '艾琳',
        element: finisherDef.element,
        finisherLabel: finisherDef.label,
        ougiName: finisherDef.name,
        ougiEn: finisherDef.en,
        finisherDamage: finisherDef.damage,
        totalChainDamage: totalChainDmg,
        showFinisherDamage: localP >= 0.36,
        showTotalDamage: localP >= 0.52,
        progress: localP,
      };
    }

    // 7. Battle Presentation Banners (Boss Intro, Link Time, Overdrive Warning, Break, Victory)
    let callout = null;
    if (t >= 0.15 && t < 3.05) {
      callout = {
        kind: 'boss-intro',
        sub: '苏醒的天渊兽 · 熔炉霸主',
        title: '焰冠龙 伊格瑞斯',
        en: 'ABYSSAL WYRM · IGRIS',
        progress: (t - 0.15) / 2.9,
      };
    } else if (t >= 8.5 && t < 10.65) {
      callout = {
        kind: 'link-time',
        sub: 'LINK TIME ACTIVATED · 全队连携 100%',
        title: '连携时刻',
        desc: '敌方行动迟缓 · 全队攻击 / 暴击 / 冷却加速强化！',
        progress: (t - 8.5) / 2.15,
      };
    } else if (t >= 14.0 && t < 16.35) {
      callout = {
        kind: 'overdrive',
        sub: 'DANGER · 天渊以太暴走',
        title: '首领进入超载 · OVERDRIVE',
        desc: '攻势大幅激化！集中火力或发动连锁奥义将其打入破防！',
        progress: (t - 14.0) / 2.35,
      };
    } else if (t >= 30.5 && t < 32.65) {
      callout = {
        kind: 'break',
        sub: 'OVERDRIVE SHATTERED · 超载击碎',
        title: '首领破防 · BREAK!',
        desc: '焰冠龙 伊格瑞斯 陷入失衡无法行动 · 全伤害暴击加成！',
        progress: (t - 30.5) / 2.15,
      };
    } else if (t >= 34.15) {
      callout = {
        kind: 'victory',
        sub: 'QUEST OBJECTIVE ACCOMPLISHED',
        title: '讨伐成功',
        en: 'SUBJUGATION COMPLETE',
        progress: clamp((t - 34.15) / 1.85, 0, 1),
      };
    }

    // 8. Active Floating Damage Numbers (scripted + manual + Ougi impacts)
    const popups = [];
    const popupLife = 1.05;
    const allHits = [...this.scriptedHits, ...this.manualHits];
    for (let i = 0; i < allHits.length; i++) {
      const h = allHits[i];
      const age = t - h.t;
      if (age >= 0 && age <= popupLife) {
        popups.push({
          key: `hit-${i}`,
          val: h.val,
          kind: h.kind, // 'normal' | 'crit' | 'weak'
          dx: h.dx,
          dy: h.dy - easeOutQuad(age / popupLife) * 34,
          progress: age / popupLife,
        });
      }
    }

    // 9. Canvas VFX list (slashes, ougi beams, finisher vortex, break shatter)
    const vfxList = [];
    for (const sc of this.scriptedSkillCasts) {
      const age = t - sc.time;
      if (age >= 0 && age <= 0.52) {
        vfxList.push({
          kind: 'slash',
          element: leader ? leader.element : 'wind',
          angle: -0.55 + (sc.slot % 3) * 0.5,
          progress: age / 0.52,
        });
      }
    }
    for (const mv of this.manualVfx) {
      const age = t - mv.t0;
      if (age >= 0 && age <= mv.dur) {
        vfxList.push({
          kind: mv.kind,
          element: mv.element,
          angle: mv.angle,
          progress: age / mv.dur,
        });
      }
    }
    if (ougiCutin && ougiCutin.mode === 'caster') {
      vfxList.push({
        kind: 'ougi',
        element: ougiCutin.element,
        progress: ougiCutin.progress,
      });
    } else if (ougiCutin && ougiCutin.mode === 'finisher') {
      vfxList.push({
        kind: 'finisher',
        element: ougiCutin.element,
        progress: ougiCutin.progress,
      });
    }
    if (t >= 30.45 && t <= 31.65) {
      vfxList.push({
        kind: 'shatter',
        element: 'water',
        progress: (t - 30.45) / 1.2,
      });
    }

    return {
      t,
      finished: t >= this.duration,
      lockOn: this.lockOn,
      boss: {
        name: '焰冠龙 伊格瑞斯',
        title: '天渊兽',
        level: 65,
        element: 'fire',
        weakness: 'water',
        remainingLayers,
        maxLayers: 4,
        currentLayerPct,
        delayedLayerPct,
        totalPct: clamp((bossUnits / 400) * 100, 0, 100),
      },
      bossMode, // 'normal' | 'overdrive' | 'break'
      modePct: clamp(modePct, 0, 100),
      linkActive,
      linkPct: Math.round(clamp(linkPct, 0, 100)),
      squadHud,
      leaderSkills,
      ougiCutin,
      callout,
      popups,
      vfxList,
    };
  }
}

function easeOutQuad(x) {
  const c = clamp(x, 0, 1);
  return 1 - (1 - c) * (1 - c);
}
