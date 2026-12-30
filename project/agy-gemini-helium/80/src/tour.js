/* Deterministic 92.0s 'tour' Choreography & Visible Simulated Cursor for Video Export */
import { easeInOutCubic } from './state.js';
import { getDialoguePlainLength } from './screens/story.js';

export const TOUR_DURATION = 92.0; // seconds (battle + chain = 37.0s = 40.2%)

function smoothCursor(t, waypoints) {
  // waypoints: [{ t, x, y }]
  if (!waypoints.length) return { x: 960, y: 540 };
  if (t <= waypoints[0].t) return { x: waypoints[0].x, y: waypoints[0].y };
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (t >= a.t && t <= b.t) {
      const p = b.t === a.t ? 1 : easeInOutCubic((t - a.t) / (b.t - a.t));
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    }
  }
  const last = waypoints[waypoints.length - 1];
  return { x: last.x, y: last.y };
}

function getElCenterInStage(selector) {
  const el = document.querySelector(selector);
  const stage = document.querySelector('#stage');
  if (!el || !stage) return null;
  const er = el.getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  if (!er.width || !er.height || !sr.width) return null;
  const scale = sr.width / 1920;
  return {
    x: (er.left - sr.left + er.width * 0.5) / scale,
    y: (er.top - sr.top + er.height * 0.5) / scale,
  };
}

/**
 * Compute deterministic app state, transition veil, cursor state, and hover/press target at tour time t.
 * Mutates `app.state` cleanly to match the exact snapshot for time `t`.
 */
export function applyTourFrame(app, t) {
  const s = app.state;
  const T = Math.max(0, Math.min(TOUR_DURATION, t));

  // Default baseline for tour
  s.dirOpen = false;
  s.settingsOpen = false;
  s.storyAuto = false;
  s.storyFast = false;
  s.storyGlossaryTerm = null;
  s.swapSlotIdx = null;
  s.detailHeroId = null;
  s.detailHoverCandidateId = null;
  s.resultSkipped = false;

  // Always reset loadouts to known deterministic state before applying tour mutations
  const eileenLo = s.loadouts.eileen;
  eileenLo.skills = ['ek1', 'ek2', 'ek3', 'ek4'];
  eileenLo.sigils = ['sg1', 'sg2', 'sg4', 'sg6', 'sg8'];

  let hoverId = null;
  let pressId = null;
  let cursorVisible = true;
  let cursorPos = { x: 960, y: 540 };
  let clickAt = -1;
  let veil = 0;
  let battleTime = null;
  let introProgress = 1;

  // Cross-fade iris wipe helper around section transitions
  const wipeCenters = [8.5, 20.5, 30.0, 42.5, 79.5];
  for (const wc of wipeCenters) {
    const dist = Math.abs(T - wc);
    if (dist < 0.36) {
      veil = Math.max(veil, 1 - dist / 0.36);
    }
  }

  if (T < 8.5) {
    // ================= 1. TITLE SCREEN (0.0 – 8.5s) =================
    s.screen = 'title';
    introProgress = Math.min(1, T / 2.2);
    s.titleMenuOpen = T >= 3.4;
    if (T >= 5.0 && T < 6.1) s.titleSelectedIdx = 1; // Briefly inspect New Game
    else s.titleSelectedIdx = 0; // Continue

    if (T >= 2.2 && T < 3.4) hoverId = 'title-start';
    if (T >= 3.25 && T < 3.45) { pressId = 'title-start'; clickAt = 3.25; }
    if (T >= 5.0 && T < 6.1) hoverId = 'title-new';
    if (T >= 6.4 && T < 8.0) hoverId = 'title-continue';
    if (T >= 7.5 && T < 7.8) { pressId = 'title-continue'; clickAt = 7.5; }

    cursorPos = smoothCursor(T, [
      { t: 0.0, x: 1320, y: 840 },
      { t: 2.4, x: 960, y: 745 },
      { t: 3.5, x: 960, y: 745 },
      { t: 5.0, x: 960, y: 752 },
      { t: 6.4, x: 960, y: 675 },
      { t: 8.4, x: 960, y: 675 },
    ]);
  } else if (T < 20.5) {
    // ================= 2. STORY SCREEN (8.5 – 20.5s) =================
    s.screen = 'story';
    const st = T - 8.5; // 0..12
    if (st < 2.2) {
      s.storyMode = 'dialogue';
      s.storyLineIdx = 0;
      s.storyCharProgress = Math.min(getDialoguePlainLength(0), st * 28);
      hoverId = 'story-dialogue';
      cursorPos = smoothCursor(st, [{ t: 0, x: 960, y: 700 }, { t: 2.0, x: 1200, y: 870 }]);
      if (st > 1.9 && st < 2.15) clickAt = 8.5 + 1.9;
    } else if (st < 6.8) {
      s.storyMode = 'dialogue';
      s.storyLineIdx = 1; // contains 天渊兽!
      s.storyCharProgress = Math.min(getDialoguePlainLength(1), (st - 2.2) * 34);
      if (st >= 3.6 && st < 6.4) {
        s.storyGlossaryTerm = '天渊兽';
        hoverId = 'term-天渊兽';
      }
      if (st >= 3.45 && st < 3.7) { pressId = 'term-天渊兽'; clickAt = 8.5 + 3.45; }
      cursorPos = { x: 640, y: 840 };
      app._tourDynamicTarget = st >= 3.0 && st < 6.6 ? '[data-tour-id="term-天渊兽"]' : null;
    } else if (st < 8.4) {
      s.storyMode = 'dialogue';
      s.storyLineIdx = 2;
      s.storyCharProgress = Math.min(getDialoguePlainLength(2), (st - 6.8) * 42);
      cursorPos = { x: 1220, y: 870 };
      if (st > 8.1) clickAt = 8.5 + 8.1;
    } else {
      // Chapter Title Card (16.9 – 20.5s)
      s.storyMode = 'chapter';
      s.storyChapterProgress = Math.min(1, (st - 8.4) / 1.4);
      cursorVisible = false;
    }
  } else if (T < 30.0) {
    // ================= 3. QUEST COUNTER (20.5 – 30.0s) =================
    s.screen = 'quest';
    const qt = T - 20.5; // 0..9.5
    if (qt < 1.8) {
      s.questTier = 'normal';
      s.selectedQuestId = 'q-n1';
      hoverId = 'tier-hard';
      app._tourDynamicTarget = qt > 1.0 ? '[data-tour-id="tier-hard"]' : null;
      if (qt > 1.65) clickAt = 20.5 + 1.65;
    } else if (qt < 3.5) {
      s.questTier = 'hard';
      s.selectedQuestId = 'q-h1';
      hoverId = 'tier-extreme';
      app._tourDynamicTarget = qt > 2.5 ? '[data-tour-id="tier-extreme"]' : null;
      if (qt > 3.35) clickAt = 20.5 + 3.35;
    } else if (qt < 7.8) {
      s.questTier = 'extreme';
      s.selectedQuestId = qt < 4.5 ? 'q-e2' : 'q-e1';
      hoverId = 'quest-q-e1';
      app._tourDynamicTarget = '[data-tour-id="quest-q-e1"]';
      if (qt > 4.4 && qt < 4.65) clickAt = 20.5 + 4.4;
    } else {
      s.questTier = 'extreme';
      s.selectedQuestId = 'q-e1';
      hoverId = 'quest-depart';
      app._tourDynamicTarget = '[data-tour-id="quest-depart"]';
      if (qt > 8.6 && qt < 8.95) { pressId = 'quest-depart'; clickAt = 20.5 + 8.6; }
    }
    cursorPos = { x: 960, y: 400 };
  } else if (T < 42.5) {
    // ================= 4. FORMATION & GROWTH (30.0 – 42.5s) =================
    s.screen = 'formation';
    const ft = T - 30.0; // 0..12.5
    if (ft < 3.6) {
      // Start with Rin in Slot 4, swap in Bardo to lock canonical squad!
      s.party = ['eileen', 'rock', 'thea', 'rin'];
      if (ft >= 1.2 && ft < 3.0) {
        s.swapSlotIdx = 3;
        hoverId = 'roster-bardo';
        app._tourDynamicTarget = '[data-tour-id="roster-bardo"]';
        if (ft > 2.75 && ft < 2.98) { pressId = 'roster-bardo'; clickAt = 30.0 + 2.75; }
      } else if (ft >= 3.0) {
        s.party = ['eileen', 'rock', 'thea', 'bardo'];
        hoverId = 'slot-detail-0';
        app._tourDynamicTarget = '[data-tour-id="slot-detail-0"]';
      } else {
        hoverId = 'slot-swap-3';
        app._tourDynamicTarget = '[data-tour-id="slot-swap-3"]';
        if (ft > 1.0 && ft < 1.22) clickAt = 30.0 + 1.0;
      }
    } else if (ft < 9.9) {
      // Open Eileen's Growth Detail!
      s.party = ['eileen', 'rock', 'thea', 'bardo'];
      s.detailHeroId = 'eileen';
      if (ft < 6.8) {
        s.detailPickMode = 'skill';
        s.detailSlotIdx = 1;
        if (ft >= 4.4 && ft < 5.7) {
          // Hover preview ek5 -> shows green ATK/CRIT deltas live!
          s.detailHoverCandidateId = 'ek5';
          hoverId = 'pick-skill-ek5';
          app._tourDynamicTarget = '[data-tour-id="pick-skill-ek5"]';
        } else if (ft >= 5.7) {
          // Equipped!
          eileenLo.skills = ['ek1', 'ek5', 'ek3', 'ek4'];
          hoverId = 'dv-sigil-2';
          app._tourDynamicTarget = '[data-tour-id="dv-sigil-2"]';
          if (ft >= 5.7 && ft < 5.95) clickAt = 30.0 + 5.7;
        } else {
          app._tourDynamicTarget = '[data-tour-id="dv-skill-1"]';
        }
      } else {
        // Equip gold sigil sg7 (奥义加速 Lv.15) into slot 2 with live preview!
        eileenLo.skills = ['ek1', 'ek5', 'ek3', 'ek4'];
        s.detailPickMode = 'sigil';
        s.detailSlotIdx = 2;
        if (ft >= 7.1 && ft < 8.6) {
          s.detailHoverCandidateId = 'sg7';
          hoverId = 'pick-sigil-sg7';
          app._tourDynamicTarget = '[data-tour-id="pick-sigil-sg7"]';
        } else if (ft >= 8.6) {
          eileenLo.sigils = ['sg1', 'sg2', 'sg7', 'sg6', 'sg8'];
          hoverId = 'fmt-back';
          app._tourDynamicTarget = '[data-tour-id="fmt-back"]';
          if (ft >= 8.6 && ft < 8.85) clickAt = 30.0 + 8.6;
        } else {
          app._tourDynamicTarget = '[data-tour-id="dv-sigil-2"]';
        }
      }
    } else {
      // Back to lineup & click Sortie!
      s.party = ['eileen', 'rock', 'thea', 'bardo'];
      eileenLo.skills = ['ek1', 'ek5', 'ek3', 'ek4'];
      eileenLo.sigils = ['sg1', 'sg2', 'sg7', 'sg6', 'sg8'];
      s.detailHeroId = null;
      hoverId = 'fmt-sortie';
      app._tourDynamicTarget = '[data-tour-id="fmt-sortie"]';
      if (ft > 11.4 && ft < 11.75) { pressId = 'fmt-sortie'; clickAt = 30.0 + 11.4; }
    }
  } else if (T < 79.5) {
    // ================= 5. BATTLE + FULL CHAIN BURST (42.5 – 79.5s = 37.0s = 40.2%!) =================
    s.screen = 'battle';
    s.party = ['eileen', 'rock', 'thea', 'bardo'];
    eileenLo.skills = ['ek1', 'ek5', 'ek3', 'ek4'];
    eileenLo.sigils = ['sg1', 'sg2', 'sg7', 'sg6', 'sg8'];
    battleTime = T - 42.5;
    cursorVisible = false;
  } else {
    // ================= 6. RESULT SCREEN (79.5 – 92.0s) =================
    s.screen = 'result';
    s.party = ['eileen', 'rock', 'thea', 'bardo'];
    s.resultTime = T - 79.5;
    s.lastClearTime = 198.42;
    s.lastRank = 'S+';
    s.lastContrib = [
      { heroId: 'eileen', share: 0.384, dmg: 1016832, xpGain: 48, leveledUp: true },
      { heroId: 'rock',   share: 0.236, dmg: 624928,  xpGain: 34, leveledUp: false },
      { heroId: 'thea',   share: 0.208, dmg: 550784,  xpGain: 38, leveledUp: true },
      { heroId: 'bardo',  share: 0.172, dmg: 455456,  xpGain: 34, leveledUp: false },
    ];
    cursorVisible = false;
  }

  return {
    hoverId,
    pressId,
    cursorVisible,
    cursorPos,
    clickAt,
    veil,
    battleTime,
    introProgress,
    globalTime: T,
  };
}

/** Update visual tour cursor + highlight hovered/pressed target AFTER DOM renders */
export function updateTourOverlay(app, frameMeta) {
  const cursor = document.querySelector('#tour-cursor');
  const ring = document.querySelector('#tour-cursor-ring');
  const veil = document.querySelector('#transition-veil');

  // Clear previous fake hover/press
  document.querySelectorAll('.is-hover, .is-press').forEach((el) => {
    el.classList.remove('is-hover', 'is-press');
  });

  if (veil) {
    veil.style.opacity = frameMeta.veil.toFixed(3);
  }

  if (frameMeta.hoverId) {
    const hEl = document.querySelector(`[data-tour-id="${frameMeta.hoverId}"]`);
    if (hEl) hEl.classList.add('is-hover');
  }
  if (frameMeta.pressId) {
    const pEl = document.querySelector(`[data-tour-id="${frameMeta.pressId}"]`);
    if (pEl) pEl.classList.add('is-press');
  }

  if (!cursor) return;
  if (!frameMeta.cursorVisible) {
    cursor.classList.remove('is-visible');
    app._tourDynamicTarget = null;
    return;
  }
  cursor.classList.add('is-visible');

  let { x, y } = frameMeta.cursorPos;
  if (app._tourDynamicTarget) {
    const found = getElCenterInStage(app._tourDynamicTarget);
    if (found) {
      x = found.x;
      y = found.y;
    }
  }
  app._tourDynamicTarget = null;

  cursor.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;

  if (ring) {
    const age = frameMeta.clickAt >= 0 ? frameMeta.globalTime - frameMeta.clickAt : -1;
    if (age >= 0 && age < 0.45) {
      const p = age / 0.45;
      ring.style.opacity = (1 - p).toFixed(2);
      ring.style.transform = `scale(${(0.5 + p * 1.4).toFixed(2)})`;
    } else {
      ring.style.opacity = '0';
    }
  }
}
