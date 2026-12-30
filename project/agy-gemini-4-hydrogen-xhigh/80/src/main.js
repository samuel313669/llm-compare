import { BackdropRenderer } from './backdrop.js';
import {
  BATTLE_TOTAL_DURATION,
  evaluateChoreographedBattle,
  evaluateUltimateAt,
  InteractiveBattleSession,
  ULT_CUTSCENE_END,
  ULT_CUTSCENE_START,
} from './battleEngine.js';
import { getCharacterById, STORY_SCRIPT } from './data.js';
import { cursorPointerSvg } from './icons.js';
import { renderBattleScreen } from './screens/battle.js';
import { renderPartyScreen } from './screens/party.js';
import { renderQuestScreen } from './screens/quest.js';
import { renderResultScreen } from './screens/result.js';
import { renderStoryScreen } from './screens/story.js';
import { renderTitleScreen } from './screens/title.js';
import { renderUltimateScreen } from './screens/ultimate.js';
import { evaluateTourAt, TOUR_DURATION } from './tour.js';

const stageEl = document.getElementById('game-stage');
const bgCanvas = document.getElementById('bg-canvas');
const screenRoot = document.getElementById('screen-root');
const curtainEl = document.getElementById('transition-curtain');
const tourCursorEl = document.getElementById('tour-cursor');
const dirEl = document.getElementById('screen-directory');
const dirToggleBtn = document.getElementById('dir-toggle-btn');
const dirItems = document.querySelectorAll('.dir-item-btn');
const settingsDialog = document.getElementById('settings-dialog');
const liveAnnouncer = document.getElementById('live-announcer');

// Populate cursor SVG once
tourCursorEl.innerHTML = `<div class="tour-cursor-ring"></div>${cursorPointerSvg()}`;
const cursorRingEl = tourCursorEl.querySelector('.tour-cursor-ring');

const backdrop = new BackdropRenderer(bgCanvas);
let currentStageScale = 1;

function updateStageScale() {
  const vw = window.innerWidth || 1440;
  const vh = window.innerHeight || 900;
  currentStageScale = Math.min(vw / 1920, vh / 1080);
  stageEl.style.setProperty('--stage-scale', String(currentStageScale));
  backdrop.resizeForStage(currentStageScale);
}

window.addEventListener('resize', updateStageScale);
updateStageScale();

// Central Application State (Interactive Mode)
const appState = {
  screen: 'title',
  appTime: 0,
  exportMode: false,
  curtainTimer: 0,

  // Title
  title: {
    logoReveal: 0.3,
    menuExpanded: false,
    selectedItem: 'continue',
    pulsePhase: 0,
  },

  // Story
  story: {
    lineIdx: 0,
    typedChars: 0,
    charAccum: 0,
    autoWaitAccum: 0,
    activeLoreTerm: null,
    pinnedLoreTerm: null,
    autoMode: false,
    fastMode: false,
    showChapterCard: false,
    chapterAlpha: 0,
    chapterWaitAccum: 0,
  },

  // Quest & Party
  quest: {
    difficulty: 'extreme',
    selectedQuestId: 'q-ext-1',
  },
  partyIds: ['erin', 'rock', 'shea', 'bardo'],
  charCustomizations: {},
  swapSlot: null,
  detailCharId: null,
  activePicker: { kind: 'skill', slotIdx: 0 },
  previewSkillId: null,
  previewSigilId: null,

  // Ultimate standalone showcase timer
  ultLocalTime: 0,
  ultFromBattle: false,

  // Result interactive progression
  resultTimer: 0,
  resultSkipped: false,
  openedChests: {
    'chest-copper': false,
    'chest-silver': false,
    'chest-gold': false,
  },
};

const battleSim = new InteractiveBattleSession(
  appState.partyIds,
  getErinSkills(),
  () => {
    appState.ultLocalTime = 0;
    appState.ultFromBattle = true;
    navigateTo('ultimate', true);
  },
  () => {
    startResultScreen();
  }
);

function getErinSkills() {
  const erin = getCharacterById('erin');
  return (appState.charCustomizations.erin && appState.charCustomizations.erin.equippedSkills) || erin.equippedSkills;
}

function announce(msg) {
  if (liveAnnouncer) liveAnnouncer.textContent = msg;
}

function updateDirectoryActive() {
  dirItems.forEach((btn) => {
    const target = btn.getAttribute('data-jump-screen');
    if (target === appState.screen) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });
}

function navigateTo(screen, withCurtain = true) {
  if (appState.screen !== screen) {
    screenRoot.dataset.activeView = '';
  }
  appState.screen = screen;
  if (withCurtain) {
    appState.curtainTimer = 0.28;
  }
  updateDirectoryActive();
  dirEl.classList.remove('is-open');
  dirToggleBtn.setAttribute('aria-expanded', 'false');
  renderInteractive();
  scheduleInteractiveNext(true);
  announce(`已切换至${screen}`);
}

function startStoryScreen(reset = true) {
  if (reset) {
    appState.story = {
      lineIdx: 0,
      typedChars: 0,
      charAccum: 0,
      autoWaitAccum: 0,
      activeLoreTerm: null,
      pinnedLoreTerm: null,
      autoMode: false,
      fastMode: false,
      showChapterCard: false,
      chapterAlpha: 0,
      chapterWaitAccum: 0,
    };
  }
  navigateTo('story');
}

function startBattleScreen() {
  battleSim.reset(appState.partyIds, getErinSkills());
  navigateTo('battle');
}

function startResultScreen() {
  appState.resultTimer = 0;
  appState.resultSkipped = false;
  appState.openedChests = {
    'chest-copper': false,
    'chest-silver': false,
    'chest-gold': false,
  };
  navigateTo('result');
}

// Actions passed into interactive screens
const titleActions = {
  expandMenu() {
    appState.title.menuExpanded = true;
    renderInteractive();
  },
  continueGame() {
    startStoryScreen(true);
  },
  newGame() {
    startStoryScreen(true);
  },
  openSettings() {
    if (typeof settingsDialog.showModal === 'function') {
      settingsDialog.showModal();
    }
  },
};

const storyActions = {
  toggleAuto() {
    appState.story.autoMode = !appState.story.autoMode;
    renderInteractive();
    scheduleInteractiveNext(true);
  },
  toggleFast() {
    appState.story.fastMode = !appState.story.fastMode;
    renderInteractive();
    scheduleInteractiveNext(true);
  },
  triggerChapterCard() {
    appState.story.showChapterCard = true;
    appState.story.chapterAlpha = 1;
    appState.story.activeLoreTerm = null;
    appState.story.pinnedLoreTerm = null;
    renderInteractive();
  },
  advanceLine() {
    const line = STORY_SCRIPT[appState.story.lineIdx];
    if (appState.story.typedChars < line.text.length) {
      appState.story.typedChars = line.text.length;
    } else if (appState.story.lineIdx < STORY_SCRIPT.length - 1) {
      appState.story.lineIdx++;
      appState.story.typedChars = 0;
      appState.story.charAccum = 0;
      appState.story.activeLoreTerm = null;
      appState.story.pinnedLoreTerm = null;
    } else {
      appState.story.showChapterCard = true;
      appState.story.chapterAlpha = 1;
      appState.story.activeLoreTerm = null;
      appState.story.pinnedLoreTerm = null;
    }
    renderInteractive();
    scheduleInteractiveNext(true);
  },
  proceedToQuest() {
    navigateTo('quest');
  },
  toggleLore(term) {
    if (appState.story.pinnedLoreTerm === term) {
      appState.story.pinnedLoreTerm = null;
      appState.story.activeLoreTerm = null;
    } else {
      appState.story.pinnedLoreTerm = term;
      appState.story.activeLoreTerm = term;
    }
    renderInteractive();
  },
  hoverLore(term) {
    if (!appState.story.pinnedLoreTerm && appState.story.activeLoreTerm !== term) {
      appState.story.activeLoreTerm = term;
      renderInteractive();
    }
  },
};

const questActions = {
  setDifficulty(tier) {
    appState.quest.difficulty = tier;
    const first = { normal: 'q-norm-1', hard: 'q-hard-1', extreme: 'q-ext-1', legend: 'q-leg-1' }[tier];
    appState.quest.selectedQuestId = first;
    renderInteractive();
  },
  selectQuest(qid) {
    appState.quest.selectedQuestId = qid;
    renderInteractive();
  },
  departQuest(qid) {
    appState.quest.selectedQuestId = qid;
    appState.detailCharId = null;
    appState.swapSlot = null;
    navigateTo('party');
  },
  backToStory() {
    startStoryScreen(false);
  },
};

const partyActions = {
  openDetail(charId) {
    appState.detailCharId = charId;
    appState.activePicker = { kind: 'skill', slotIdx: 0 };
    appState.previewSkillId = null;
    appState.previewSigilId = null;
    renderInteractive();
  },
  closeDetail() {
    appState.detailCharId = null;
    appState.previewSkillId = null;
    appState.previewSigilId = null;
    renderInteractive();
  },
  selectSwapSlot(idx) {
    appState.swapSlot = appState.swapSlot === idx ? null : idx;
    renderInteractive();
  },
  pickRosterChar(charId) {
    const slot = appState.swapSlot ?? 3;
    const existing = appState.partyIds.indexOf(charId);
    if (existing >= 0) {
      const tmp = appState.partyIds[slot];
      appState.partyIds[slot] = charId;
      appState.partyIds[existing] = tmp;
    } else {
      appState.partyIds[slot] = charId;
    }
    appState.swapSlot = null;
    renderInteractive();
  },
  selectPicker(kind, slotIdx) {
    appState.activePicker = { kind, slotIdx };
    appState.previewSkillId = null;
    appState.previewSigilId = null;
    renderInteractive();
  },
  previewSkill(sid) {
    if (appState.previewSkillId !== sid) {
      appState.previewSkillId = sid;
      renderInteractive();
    }
  },
  previewSigil(sgId) {
    if (appState.previewSigilId !== sgId) {
      appState.previewSigilId = sgId;
      renderInteractive();
    }
  },
  equipSkill(sid) {
    const cid = appState.detailCharId;
    const char = getCharacterById(cid);
    const cur = (appState.charCustomizations[cid]?.equippedSkills || char.equippedSkills).slice();
    const slotIdx = appState.activePicker.slotIdx;
    const oldIdx = cur.indexOf(sid);
    if (oldIdx >= 0 && oldIdx !== slotIdx) {
      cur[oldIdx] = cur[slotIdx];
    }
    cur[slotIdx] = sid;
    appState.charCustomizations[cid] = {
      ...(appState.charCustomizations[cid] || {}),
      equippedSkills: cur,
    };
    appState.previewSkillId = null;
    renderInteractive();
  },
  equipSigil(sgId) {
    const cid = appState.detailCharId;
    const char = getCharacterById(cid);
    const cur = (appState.charCustomizations[cid]?.equippedSigils || char.equippedSigils).slice();
    cur[appState.activePicker.slotIdx] = sgId;
    appState.charCustomizations[cid] = {
      ...(appState.charCustomizations[cid] || {}),
      equippedSigils: cur,
    };
    appState.previewSigilId = null;
    renderInteractive();
  },
  backToQuest() {
    navigateTo('quest');
  },
  sortieBattle() {
    startBattleScreen();
  },
};

const battleActions = {
  castSkill(idx) {
    battleSim.castSkill(idx);
    renderInteractive();
  },
  castUltimate() {
    battleSim.castUltimate();
  },
  replayBattle() {
    battleSim.reset(appState.partyIds, getErinSkills());
    renderInteractive();
  },
  backToParty() {
    navigateTo('party');
  },
};

const ultimateActions = {
  replayUltimate() {
    appState.ultLocalTime = 0;
    renderInteractive();
  },
  finishUltimate() {
    battleSim.reset(appState.partyIds, getErinSkills());
    battleSim.tBattle = ULT_CUTSCENE_END;
    navigateTo('battle');
  },
};

const resultActions = {
  skipResult() {
    appState.resultSkipped = true;
    appState.resultTimer = 12;
    appState.openedChests = {
      'chest-copper': true,
      'chest-silver': true,
      'chest-gold': true,
    };
    renderInteractive();
  },
  openChest(cid) {
    appState.openedChests[cid] = true;
    renderInteractive();
  },
  replayBattle() {
    startBattleScreen();
  },
  returnQuest() {
    navigateTo('quest');
  },
};

function computeInteractiveResultView() {
  const tRes = appState.resultSkipped ? 12 : appState.resultTimer;
  const ranks = ['C', 'B', 'A', 'S', 'S+'];
  const rankStep = Math.min(4, Math.floor(tRes / 0.34));
  const rankLanded = tRes >= 1.45;
  return {
    rankDisplay: ranks[rankStep],
    rankLanded,
    rankScale: rankLanded ? 1 : 1.32 - ((tRes % 0.34) / 0.34) * 0.25,
    expProgress: Math.min(1, Math.max(0, (tRes - 1.5) / 1.6)),
    contribProgress: Math.min(1, Math.max(0, (tRes - 1.2) / 1.4)),
    openedChests: {
      'chest-copper': appState.openedChests['chest-copper'] || tRes >= 4.2,
      'chest-silver': appState.openedChests['chest-silver'] || tRes >= 5.2,
      'chest-gold': appState.openedChests['chest-gold'] || tRes >= 6.2,
    },
    skipped: appState.resultSkipped,
  };
}

function renderInteractive() {
  if (appState.exportMode) return;

  const curtainAlpha = appState.curtainTimer > 0 ? Math.min(1, appState.curtainTimer / 0.28) : 0;
  curtainEl.style.opacity = curtainAlpha.toFixed(3);

  let bgState = { screen: appState.screen };

  if (appState.screen === 'title') {
    renderTitleScreen(screenRoot, appState, titleActions);
  } else if (appState.screen === 'story') {
    renderStoryScreen(screenRoot, appState, storyActions);
  } else if (appState.screen === 'quest') {
    renderQuestScreen(screenRoot, { ...appState, selectedQuestId: appState.quest.selectedQuestId }, questActions);
  } else if (appState.screen === 'party') {
    renderPartyScreen(screenRoot, { ...appState, selectedQuestId: appState.quest.selectedQuestId }, partyActions);
  } else if (appState.screen === 'battle') {
    const bSnap = battleSim.getSnapshot();
    if (!battleSim.manualMode && bSnap.inUltimateCutscene) {
      appState.ultLocalTime = battleSim.tBattle - ULT_CUTSCENE_START;
      appState.ultFromBattle = true;
      appState.screen = 'ultimate';
      updateDirectoryActive();
      renderUltimateScreen(
        screenRoot,
        { isExport: false, battleState: bSnap },
        ultimateActions
      );
      bgState = { screen: 'ultimate', ultElement: getCharacterById(appState.partyIds[0]).element };
    } else {
      renderBattleScreen(
        screenRoot,
        {
          isExport: false,
          selectedQuestId: appState.quest.selectedQuestId,
          manualBattleMode: battleSim.manualMode,
          battleState: bSnap,
        },
        battleActions
      );
      bgState = {
        screen: 'battle',
        battleMode: bSnap.battleMode,
        battleLinkActive: bSnap.linkActive,
        slashes: bSnap.slashes,
      };
    }
  } else if (appState.screen === 'ultimate') {
    const uState = evaluateUltimateAt(appState.ultLocalTime, appState.partyIds);
    renderUltimateScreen(
      screenRoot,
      { isExport: false, battleState: { ultState: uState } },
      ultimateActions
    );
    bgState = { screen: 'ultimate', ultElement: uState.initiator.element };
  } else if (appState.screen === 'result') {
    renderResultScreen(screenRoot, { result: computeInteractiveResultView() }, resultActions);
  }

  backdrop.render(appState.appTime, bgState);
}

// Screen Directory Interactions
dirToggleBtn.addEventListener('click', () => {
  const open = dirEl.classList.toggle('is-open');
  dirToggleBtn.setAttribute('aria-expanded', String(open));
});

dirItems.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-jump-screen');
    if (target === 'title') {
      appState.title.logoReveal = 1;
      navigateTo('title');
    } else if (target === 'story') {
      startStoryScreen(true);
    } else if (target === 'quest') {
      navigateTo('quest');
    } else if (target === 'party') {
      appState.detailCharId = null;
      appState.swapSlot = null;
      navigateTo('party');
    } else if (target === 'battle') {
      startBattleScreen();
    } else if (target === 'ultimate') {
      appState.ultLocalTime = 0;
      appState.ultFromBattle = false;
      navigateTo('ultimate');
    } else if (target === 'result') {
      startResultScreen();
    }
  });
});

// Settings Dialog (Modern Web Guidance compliant native dialog + fallback)
document.getElementById('settings-close-btn')?.addEventListener('click', () => closeTopLayer(settingsDialog));
settingsDialog?.querySelectorAll('.choice-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    const group = pill.parentElement;
    group.querySelectorAll('.choice-pill').forEach((p) => p.setAttribute('aria-pressed', 'false'));
    pill.setAttribute('aria-pressed', 'true');
  });
});

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

async function closeTopLayer(dialog) {
  if (!dialog.open) return;
  if (!(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay())) {
    dialog.setAttribute('data-closing', '');
    const anims = dialog.getAnimations({ subtree: true });
    if (anims.length > 0) {
      await Promise.race([
        Promise.allSettled(anims.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

settingsDialog?.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeTopLayer(settingsDialog);
});

if (!('closedBy' in HTMLDialogElement.prototype) && settingsDialog) {
  let pressedOut = false;
  const outside = (e) => {
    const r = settingsDialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  settingsDialog.addEventListener('pointerdown', (e) => { pressedOut = outside(e); });
  settingsDialog.addEventListener('pointerup', (e) => { if (pressedOut && outside(e)) closeTopLayer(settingsDialog); });
}

// Keyboard Navigation & Combat Controls
window.addEventListener('keydown', (e) => {
  if (appState.exportMode || settingsDialog?.open) return;

  if (appState.screen === 'title') {
    if (!appState.title.menuExpanded) {
      if (e.key !== 'Tab') {
        e.preventDefault();
        titleActions.expandMenu();
      }
      return;
    }
    const items = ['continue', 'new', 'settings'];
    const idx = items.indexOf(appState.title.selectedItem);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      appState.title.selectedItem = items[(idx + 1) % items.length];
      renderInteractive();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      appState.title.selectedItem = items[(idx + items.length - 1) % items.length];
      renderInteractive();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (appState.title.selectedItem === 'settings') titleActions.openSettings();
      else titleActions.continueGame();
    } else if (e.key === 'Escape') {
      appState.title.menuExpanded = false;
      renderInteractive();
    }
    return;
  }

  if (appState.screen === 'story') {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (appState.story.showChapterCard) storyActions.proceedToQuest();
      else storyActions.advanceLine();
    } else if (e.key.toLowerCase() === 'a') {
      storyActions.toggleAuto();
    } else if (e.key.toLowerCase() === 'f') {
      storyActions.toggleFast();
    } else if (e.key === 'Escape') {
      navigateTo('title');
    }
    return;
  }

  if (appState.screen === 'quest') {
    const tiers = ['normal', 'hard', 'extreme', 'legend'];
    if (['1', '2', '3', '4'].includes(e.key)) {
      questActions.setDifficulty(tiers[Number(e.key) - 1]);
    } else if (e.key === 'Enter') {
      questActions.departQuest(appState.quest.selectedQuestId);
    } else if (e.key === 'Escape') {
      questActions.backToStory();
    }
    return;
  }

  if (appState.screen === 'party') {
    if (e.key === 'Escape') {
      if (appState.detailCharId) partyActions.closeDetail();
      else partyActions.backToQuest();
    }
    return;
  }

  if (appState.screen === 'battle') {
    if (['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      battleSim.castSkill(Number(e.key) - 1);
      renderInteractive();
    } else if (e.key === ' ') {
      e.preventDefault();
      battleSim.basicStrike();
      renderInteractive();
    } else if (e.key.toLowerCase() === 'r') {
      e.preventDefault();
      battleSim.castUltimate();
    } else if (e.key === 'Escape') {
      battleActions.backToParty();
    }
    return;
  }

  if (appState.screen === 'ultimate') {
    if (e.key === 'Escape') {
      navigateTo('battle');
    } else if (e.key === ' ' || e.key === 'Enter') {
      ultimateActions.finishUltimate();
    }
    return;
  }

  if (appState.screen === 'result') {
    if (e.key === ' ') {
      e.preventDefault();
      resultActions.skipResult();
    } else if (e.key === 'Escape') {
      resultActions.returnQuest();
    }
  }
});

// Interactive Main Loop (60fps rAF when actively animating/battling; gentle 280ms idle drift on settled menus; halted in exportMode)
let lastRafTs = 0;
let lastBackdropTs = 0;
let interactiveRafId = 0;
let interactiveTimerId = 0;

function cancelInteractiveLoop() {
  if (interactiveRafId) {
    cancelAnimationFrame(interactiveRafId);
    interactiveRafId = 0;
  }
  if (interactiveTimerId) {
    clearTimeout(interactiveTimerId);
    interactiveTimerId = 0;
  }
}

function scheduleInteractiveNext(needsFastRaf) {
  cancelInteractiveLoop();
  if (appState.exportMode || !needsFastRaf) return;
  interactiveRafId = requestAnimationFrame(interactiveLoop);
}

function drawBackdropThrottled(bgState, nowMs, intervalMs = 50) {
  if (nowMs - lastBackdropTs >= intervalMs) {
    lastBackdropTs = nowMs;
    backdrop.render(appState.appTime, bgState);
  }
}

function interactiveLoop(ts) {
  interactiveRafId = 0;
  if (appState.exportMode) {
    lastRafTs = 0;
    return;
  }

  const dt = lastRafTs ? Math.min(0.15, (ts - lastRafTs) / 1000) : 0.016;
  lastRafTs = ts;
  appState.appTime += dt;
  if (appState.curtainTimer > 0) {
    appState.curtainTimer = Math.max(0, appState.curtainTimer - dt);
    curtainEl.style.opacity = (appState.curtainTimer / 0.28).toFixed(3);
  } else if (curtainEl.style.opacity !== '0') {
    curtainEl.style.opacity = '0';
  }

  let needsFastRaf = appState.curtainTimer > 0;

  if (appState.screen === 'title') {
    const prevReveal = appState.title.logoReveal;
    appState.title.logoReveal = Math.min(1, appState.title.logoReveal + dt * 1.4);
    appState.title.pulsePhase = appState.appTime;
    if (prevReveal < 1) {
      renderTitleScreen(screenRoot, appState, titleActions);
      drawBackdropThrottled({ screen: 'title' }, ts, 60);
      needsFastRaf = true;
    } else if (!appState.title.menuExpanded) {
      renderTitleScreen(screenRoot, appState, titleActions);
      needsFastRaf = true;
    }
  } else if (appState.screen === 'story') {
    const st = appState.story;
    const line = STORY_SCRIPT[st.lineIdx];
    let dirty = false;
    if (!st.showChapterCard) {
      if (st.typedChars < line.text.length) {
        const cps = st.fastMode ? 96 : 42;
        st.charAccum += dt * cps;
        if (st.charAccum >= 1) {
          const step = Math.floor(st.charAccum);
          st.charAccum -= step;
          st.typedChars = Math.min(line.text.length, st.typedChars + step);
          dirty = true;
        }
        needsFastRaf = true;
      } else if (st.autoMode || st.fastMode) {
        st.autoWaitAccum += dt;
        const threshold = st.fastMode ? 0.5 : 1.8;
        if (st.autoWaitAccum >= threshold) {
          st.autoWaitAccum = 0;
          storyActions.advanceLine();
          dirty = false;
        }
        needsFastRaf = true;
      }
    }
    if (dirty) {
      renderStoryScreen(screenRoot, appState, storyActions);
    }
  } else if (appState.screen === 'battle') {
    battleSim.step(dt);
    renderInteractive();
    needsFastRaf = true;
  } else if (appState.screen === 'ultimate') {
    appState.ultLocalTime += dt;
    if (appState.ultFromBattle && appState.ultLocalTime >= 9.0) {
      appState.ultFromBattle = false;
      battleSim.tBattle = ULT_CUTSCENE_END;
      navigateTo('battle', false);
    } else {
      if (appState.ultLocalTime > 10.5) appState.ultLocalTime = 0;
      renderInteractive();
    }
    needsFastRaf = true;
  } else if (appState.screen === 'result') {
    if (!appState.resultSkipped && appState.resultTimer < 7.0) {
      appState.resultTimer += dt;
      renderResultScreen(screenRoot, { result: computeInteractiveResultView() }, resultActions);
      needsFastRaf = true;
    }
  }

  scheduleInteractiveNext(needsFastRaf);
}

// ============================================================
// DETERMINISTIC VIDEO EXPORT API (`window.videoExport`)
// ============================================================
let exportFps = 60;
let exportTotalFrames = Math.round(TOUR_DURATION * exportFps);
let fontsAwaited = false;

function resolveTargetCenter(targetId, fallbackX, fallbackY) {
  if (!targetId) return { x: fallbackX, y: fallbackY };
  const el = screenRoot.querySelector(`[data-tour-target="${targetId}"]`);
  if (!el) return { x: fallbackX, y: fallbackY };
  const stageRect = stageEl.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  if (!elRect.width || !elRect.height || !currentStageScale) {
    return { x: fallbackX, y: fallbackY };
  }
  return {
    x: (elRect.left + elRect.width * 0.5 - stageRect.left) / currentStageScale,
    y: (elRect.top + elRect.height * 0.5 - stageRect.top) / currentStageScale,
  };
}

function applyTourFrameState(frameState) {
  // Ensure clean screen skeleton swaps
  if (screenRoot.dataset.lastExportScreen !== frameState.screen) {
    screenRoot.dataset.activeView = '';
    screenRoot.dataset.lastExportScreen = frameState.screen;
  }

  curtainEl.style.opacity = (frameState.curtainAlpha || 0).toFixed(3);

  if (frameState.screen === 'title') {
    renderTitleScreen(screenRoot, frameState, null);
  } else if (frameState.screen === 'story') {
    renderStoryScreen(screenRoot, frameState, null);
  } else if (frameState.screen === 'quest') {
    renderQuestScreen(screenRoot, { ...frameState, selectedQuestId: frameState.quest.selectedQuestId }, null);
  } else if (frameState.screen === 'party') {
    renderPartyScreen(screenRoot, frameState, null);
  } else if (frameState.screen === 'battle') {
    renderBattleScreen(
      screenRoot,
      {
        isExport: true,
        selectedQuestId: 'q-ext-1',
        manualBattleMode: false,
        battleState: frameState.battleState,
      },
      null
    );
  } else if (frameState.screen === 'ultimate') {
    renderUltimateScreen(
      screenRoot,
      { isExport: true, battleState: frameState.battleState },
      null
    );
  } else if (frameState.screen === 'result') {
    renderResultScreen(screenRoot, frameState, null);
  }

  // Highlight hovered & pressed target elements + position simulated cursor
  const c = frameState.cursor;
  screenRoot.querySelectorAll('.is-hovered, .is-pressed').forEach((el) => {
    el.classList.remove('is-hovered', 'is-pressed');
  });

  if (c && c.visible) {
    if (c.hoverTarget) {
      screenRoot.querySelector(`[data-tour-target="${c.hoverTarget}"]`)?.classList.add('is-hovered');
    }
    if (c.pressedTarget) {
      screenRoot.querySelector(`[data-tour-target="${c.pressedTarget}"]`)?.classList.add('is-pressed');
    }
    const p1 = resolveTargetCenter(c.from.target, c.from.x, c.from.y);
    const p2 = resolveTargetCenter(c.to.target, c.to.x, c.to.y);
    const cx = p1.x + (p2.x - p1.x) * c.progress;
    const cy = p1.y + (p2.y - p1.y) * c.progress;
    const clickScale = c.pressedTarget ? 0.86 : 1;

    tourCursorEl.style.opacity = '1';
    tourCursorEl.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) scale(${clickScale})`;

    if (c.clickPulse > 0) {
      cursorRingEl.style.opacity = (1 - c.clickPulse).toFixed(3);
      cursorRingEl.style.transform = `scale(${(0.45 + c.clickPulse * 1.45).toFixed(3)})`;
    } else {
      cursorRingEl.style.opacity = '0';
    }
  } else {
    tourCursorEl.style.opacity = '0';
  }

  backdrop.render(frameState.t, frameState);
}

window.videoExport = {
  runs: ['tour'],

  async begin(runName = 'tour', options = {}) {
    if (runName !== 'tour') {
      throw new Error(`Unknown videoExport run: ${runName}`);
    }
    if (settingsDialog?.open) settingsDialog.close();
    cancelInteractiveLoop();

    exportFps = Number(options.fps) > 0 ? Number(options.fps) : 60;
    exportTotalFrames = Math.round(TOUR_DURATION * exportFps);

    appState.exportMode = true;
    document.documentElement.setAttribute('data-export-mode', 'true');
    dirEl.classList.remove('is-open');
    screenRoot.dataset.lastExportScreen = '';

    if (!fontsAwaited) {
      await document.fonts.ready;
      fontsAwaited = true;
    }

    updateStageScale();
    const firstState = evaluateTourAt(0);
    applyTourFrameState(firstState);
    await new Promise((r) => requestAnimationFrame(r));

    return { frames: exportTotalFrames };
  },

  async frame(i) {
    if (!appState.exportMode) return;
    const idx = Math.max(0, Math.min(exportTotalFrames - 1, Number(i) || 0));
    const t = idx / exportFps;
    const frameState = evaluateTourAt(t);
    applyTourFrameState(frameState);
    await new Promise((r) => requestAnimationFrame(r));
  },

  end() {
    appState.exportMode = false;
    document.documentElement.removeAttribute('data-export-mode');
    tourCursorEl.style.opacity = '0';
    curtainEl.style.opacity = '0';
    screenRoot.dataset.activeView = '';
    screenRoot.dataset.lastExportScreen = '';
    navigateTo(appState.screen, false);
    lastRafTs = 0;
    scheduleInteractiveNext(true);
  },
};

// Boot interactive experience on Title Screen
updateDirectoryActive();
renderInteractive();
interactiveRafId = requestAnimationFrame(interactiveLoop);
