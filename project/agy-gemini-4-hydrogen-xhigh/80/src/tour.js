/**
 * Deterministic 90-second Video Export Tour Script (`runs: ['tour']`)
 * Every frame at time t ∈ [0, 90] is computed purely as a function of t,
 * ensuring identical output at fps=3 and fps=60.
 */

import { STORY_SCRIPT } from './data.js';
import { evaluateChoreographedBattle, ULT_CUTSCENE_START, ULT_CUTSCENE_END } from './battleEngine.js';

export const TOUR_DURATION = 90.0;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeInOutCubic(x) {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Waypoints for simulated player cursor across 90 seconds
const CURSOR_WAYPOINTS = [
  { t: 0.0, target: null, x: 1520, y: 880, visible: false },
  { t: 1.6, target: 'title-press-any', x: 960, y: 780, visible: true },
  { t: 2.8, target: 'title-press-any', x: 960, y: 780, visible: true, click: true },
  { t: 4.1, target: 'title-menu-new', x: 960, y: 770, visible: true },
  { t: 5.5, target: 'title-menu-continue', x: 960, y: 696, visible: true },
  { t: 6.9, target: 'title-menu-continue', x: 960, y: 696, visible: true, click: true },

  // Story
  { t: 8.4, target: 'story-box', x: 760, y: 880, visible: true },
  { t: 10.6, target: 'lore-空行者', x: 1120, y: 885, visible: true },
  { t: 11.0, target: 'lore-空行者', x: 1120, y: 885, visible: true, click: true },
  { t: 13.7, target: 'story-auto-btn', x: 1560, y: 64, visible: true },
  { t: 14.3, target: 'story-auto-btn', x: 1560, y: 64, visible: true, click: true },
  { t: 15.8, target: null, x: 1620, y: 880, visible: false },

  // Quest Counter
  { t: 20.1, target: 'tier-normal', x: 240, y: 120, visible: true },
  { t: 21.2, target: 'tier-hard', x: 410, y: 120, visible: true, click: true },
  { t: 22.8, target: 'tier-extreme', x: 580, y: 120, visible: true, click: true },
  { t: 23.9, target: 'quest-q-ext-1', x: 480, y: 270, visible: true, click: true },
  { t: 27.8, target: 'quest-depart-btn', x: 1680, y: 940, visible: true },
  { t: 29.2, target: 'quest-depart-btn', x: 1680, y: 940, visible: true, click: true },

  // Party & Development
  { t: 31.0, target: 'slot-swap-3', x: 860, y: 830, visible: true, click: true },
  { t: 32.2, target: 'roster-viola', x: 1640, y: 660, visible: true, click: true },
  { t: 33.3, target: 'roster-bardo', x: 1640, y: 500, visible: true, click: true },
  { t: 34.4, target: 'slot-detail-0', x: 460, y: 450, visible: true, click: true },
  { t: 35.6, target: 'erin-skill-slot-2', x: 880, y: 510, visible: true, click: true },
  { t: 36.8, target: 'picker-skill-erin-s5', x: 1580, y: 420, visible: true, click: true },
  { t: 38.2, target: 'erin-sigil-slot-2', x: 760, y: 760, visible: true, click: true },
  { t: 39.2, target: 'picker-sigil-sig-gale-5', x: 1580, y: 360, visible: true },
  { t: 40.0, target: 'picker-sigil-sig-gale-5', x: 1580, y: 360, visible: true, click: true },
  { t: 41.6, target: 'char-detail-back', x: 170, y: 990, visible: true, click: true },
  { t: 43.1, target: 'party-sortie-btn', x: 1690, y: 930, visible: true, click: true },

  // Battle
  { t: 45.2, target: null, x: 960, y: 520, visible: false },
  { t: 47.6, target: 'battle-skill-0', x: 1120, y: 960, visible: true },
  { t: 47.8, target: 'battle-skill-0', x: 1120, y: 960, visible: true, click: true },
  { t: 49.4, target: 'battle-skill-1', x: 1300, y: 960, visible: true, click: true },
  { t: 51.0, target: 'battle-skill-2', x: 1480, y: 960, visible: true, click: true },
  { t: 52.8, target: 'battle-skill-3', x: 1660, y: 960, visible: true, click: true },
  { t: 56.5, target: null, x: 1480, y: 820, visible: false },
  { t: 65.8, target: 'battle-ult-btn', x: 1800, y: 950, visible: true },
  { t: 66.3, target: 'battle-ult-btn', x: 1800, y: 950, visible: true, click: true },
  { t: 66.8, target: null, x: 1600, y: 860, visible: false },

  // Result
  { t: 81.0, target: null, x: 1300, y: 650, visible: false },
  { t: 84.8, target: 'chest-chest-copper', x: 1080, y: 540, visible: true },
  { t: 85.4, target: 'chest-chest-copper', x: 1080, y: 540, visible: true, click: true },
  { t: 86.6, target: 'chest-chest-silver', x: 1340, y: 540, visible: true, click: true },
  { t: 87.8, target: 'chest-chest-gold', x: 1600, y: 540, visible: true, click: true },
  { t: 89.4, target: 'result-replay-btn', x: 1480, y: 985, visible: true },
];

function evaluateCursor(t) {
  let prev = CURSOR_WAYPOINTS[0];
  let next = CURSOR_WAYPOINTS[CURSOR_WAYPOINTS.length - 1];
  for (let i = 0; i < CURSOR_WAYPOINTS.length - 1; i++) {
    if (t >= CURSOR_WAYPOINTS[i].t && t <= CURSOR_WAYPOINTS[i + 1].t) {
      prev = CURSOR_WAYPOINTS[i];
      next = CURSOR_WAYPOINTS[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, next.t - prev.t);
  const progress = easeInOutCubic((t - prev.t) / span);

  // Check if any click occurred within [w.t - 0.04, w.t + 0.35]
  let clickPulse = 0;
  let pressedTarget = null;
  for (const w of CURSOR_WAYPOINTS) {
    if (w.click && t >= w.t - 0.03 && t <= w.t + 0.34) {
      clickPulse = clamp((t - (w.t - 0.03)) / 0.37, 0, 1);
      if (t <= w.t + 0.14) pressedTarget = w.target;
    }
  }

  const hoverTarget = Math.abs(t - next.t) < 0.45 ? next.target : Math.abs(t - prev.t) < 0.45 ? prev.target : next.target;
  const visible = prev.visible || next.visible ? (progress < 0.5 ? prev.visible : next.visible) : false;

  return {
    visible,
    progress,
    from: prev,
    to: next,
    hoverTarget: visible ? hoverTarget : null,
    pressedTarget,
    clickPulse,
  };
}

export function evaluateTourAt(rawTime) {
  const t = clamp(rawTime, 0, TOUR_DURATION);
  const cursor = evaluateCursor(t);

  // Transition curtain alpha between major screens
  let curtainAlpha = 0;
  const transitions = [7.7, 19.7, 29.7, 43.7, 79.7];
  for (const tr of transitions) {
    const dist = Math.abs(t - tr);
    if (dist < 0.34) {
      curtainAlpha = Math.max(curtainAlpha, 1 - dist / 0.34);
    }
  }

  // 1. TITLE SCREEN (0 - 8s)
  if (t < 7.7) {
    return {
      t,
      screen: 'title',
      curtainAlpha,
      cursor,
      title: {
        logoReveal: clamp(t / 1.8, 0, 1),
        menuExpanded: t >= 2.8,
        selectedItem: t < 5.0 ? 'new' : 'continue',
        pulsePhase: t,
      },
    };
  }

  // 2. STORY SCREEN (7.7 - 19.7s)
  if (t < 19.7) {
    const lineIdx = t < 13.5 ? 0 : 1;
    const lineStart = lineIdx === 0 ? 8.0 : 13.5;
    const lineText = STORY_SCRIPT[lineIdx].text;
    const typedChars = Math.floor(clamp((t - lineStart) / 2.2, 0, 1) * lineText.length);
    const activeLoreTerm = t >= 11.0 && t < 13.5 ? '空行者' : null;
    const autoMode = t >= 14.3;
    const showChapterCard = t >= 15.6;
    const chapterAlpha = showChapterCard ? clamp((t - 15.6) / 0.55, 0, 1) : 0;

    return {
      t,
      screen: 'story',
      curtainAlpha,
      cursor,
      story: {
        lineIdx,
        typedChars,
        activeLoreTerm,
        autoMode,
        fastMode: false,
        showChapterCard,
        chapterAlpha,
      },
    };
  }

  // 3. QUEST COUNTER (19.7 - 29.7s)
  if (t < 29.7) {
    let difficulty = 'normal';
    let selectedQuestId = 'q-norm-1';
    if (t >= 21.2 && t < 22.8) {
      difficulty = 'hard';
      selectedQuestId = 'q-hard-1';
    } else if (t >= 22.8) {
      difficulty = 'extreme';
      selectedQuestId = 'q-ext-1';
    }
    return {
      t,
      screen: 'quest',
      curtainAlpha,
      cursor,
      quest: {
        difficulty,
        selectedQuestId,
      },
      partyIds: ['erin', 'rock', 'shea', 'bardo'],
      charCustomizations: {},
    };
  }

  // 4. PARTY & DEVELOPMENT (29.7 - 43.7s)
  if (t < 43.7) {
    let partyIds = ['erin', 'rock', 'shea', 'bardo'];
    if (t >= 32.2 && t < 33.3) {
      partyIds = ['erin', 'rock', 'shea', 'viola'];
    }
    const swapSlot = t >= 31.0 && t < 33.35 ? 3 : null;
    const detailCharId = t >= 34.4 && t < 41.6 ? 'erin' : null;

    const equippedSkills = t >= 36.8
      ? ['erin-s1', 'erin-s2', 'erin-s5', 'erin-s4']
      : ['erin-s1', 'erin-s2', 'erin-s3', 'erin-s4'];
    const equippedSigils = t >= 40.0
      ? ['sig-crit-5', 'sig-gale-4', 'sig-gale-5', 'sig-ult-5']
      : ['sig-crit-5', 'sig-gale-4', 'sig-atk-4', 'sig-ult-5'];

    let activePicker = null;
    let previewSkillId = null;
    let previewSigilId = null;

    if (t >= 35.6 && t < 37.9) {
      activePicker = { kind: 'skill', slotIdx: 2 };
      if (t >= 36.0 && t < 36.8) previewSkillId = 'erin-s5';
    } else if (t >= 38.2 && t < 41.2) {
      activePicker = { kind: 'sigil', slotIdx: 2 };
      if (t >= 38.8 && t < 40.0) previewSigilId = 'sig-gale-5';
    }

    return {
      t,
      screen: 'party',
      curtainAlpha,
      cursor,
      partyIds,
      swapSlot,
      detailCharId,
      activePicker,
      previewSkillId,
      previewSigilId,
      charCustomizations: {
        erin: { equippedSkills, equippedSigils },
      },
      selectedQuestId: 'q-ext-1',
    };
  }

  // 5 & 6. BATTLE + ULTIMATE CHAIN BURST (43.7 - 79.7s, exact 36s = 40% of 90s)
  if (t < 79.7) {
    const tBattle = clamp(t - 43.7, 0, 36.0);
    const partyIds = ['erin', 'rock', 'shea', 'bardo'];
    const erinSkills = ['erin-s1', 'erin-s2', 'erin-s5', 'erin-s4'];
    const battleState = evaluateChoreographedBattle(tBattle, partyIds, erinSkills);
    const isUlt = tBattle >= ULT_CUTSCENE_START && tBattle < ULT_CUTSCENE_END;

    return {
      t,
      screen: isUlt ? 'ultimate' : 'battle',
      curtainAlpha,
      cursor,
      partyIds,
      charCustomizations: {
        erin: {
          equippedSkills: erinSkills,
          equippedSigils: ['sig-crit-5', 'sig-gale-4', 'sig-gale-5', 'sig-ult-5'],
        },
      },
      battleState,
      ultElement: 'wind',
      battleMode: battleState.battleMode,
      battleLinkActive: battleState.linkActive,
      slashes: battleState.slashes,
    };
  }

  // 7. RESULT SCREEN (79.7 - 90.0s)
  const tRes = t - 79.7;
  const ranks = ['C', 'B', 'A', 'S', 'S+'];
  const rankStep = Math.min(4, Math.floor(tRes / 0.36));
  const rankDisplay = ranks[rankStep];
  const rankLanded = tRes >= 1.5;
  const expProgress = clamp((tRes - 1.7) / 1.8, 0, 1);
  const contribProgress = clamp((tRes - 1.4) / 1.6, 0, 1);
  const openedChests = {
    'chest-copper': t >= 85.4,
    'chest-silver': t >= 86.6,
    'chest-gold': t >= 87.8,
  };

  return {
    t,
    screen: 'result',
    curtainAlpha,
    cursor,
    result: {
      rankDisplay,
      rankLanded,
      rankScale: rankLanded ? 1 : 1.35 - ((tRes % 0.36) / 0.36) * 0.3,
      expProgress,
      contribProgress,
      openedChests,
      skipped: false,
    },
  };
}
