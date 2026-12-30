// Master Application Controller, Deterministic Clock, Input Router, 16:9 Scaler & window.videoExport
// 《浮空群岛传说》(Legend of the Floating Isles) — ARPG Core Game UI & Motion Prototype

import {
  INITIAL_CHARACTERS,
  STORY_SCRIPT,
  QUESTS,
  computeCharacterStats,
} from './data/gameData.js';
import { BackdropRenderer } from './canvas/backdropRenderer.js';
import { BattleEngine } from './battle/battleEngine.js';
import { TitleScreen } from './screens/titleScreen.js';
import { StoryScreen } from './screens/storyScreen.js';
import { QuestScreen } from './screens/questScreen.js';
import { PartyScreen } from './screens/partyScreen.js';
import { BattleScreen } from './screens/battleScreen.js';
import { ResultScreen } from './screens/resultScreen.js';
import { TourDirector, TOUR_DURATION } from './tour/tourDirector.js';
import { sfx } from './audio/soundEngine.js';

function cloneCharacters() {
  return JSON.parse(JSON.stringify(INITIAL_CHARACTERS));
}

class FloatingIslesUIApp {
  constructor() {
    this.stageEl = document.getElementById('game-stage');
    this.bgCanvas = document.getElementById('backdrop-canvas');
    this.screenHost = document.getElementById('screen-host');
    this.wipeEl = document.getElementById('screen-wipe');
    this.directoryEl = document.getElementById('screen-directory');
    this.cursorEl = document.getElementById('virtual-cursor');

    this.backdrop = new BackdropRenderer(this.bgCanvas);
    this.battleEngine = new BattleEngine();
    this.tourDirector = new TourDirector(this);

    this.screens = {
      title: new TitleScreen(this.createLayer('title'), this),
      story: new StoryScreen(this.createLayer('story'), this),
      quest: new QuestScreen(this.createLayer('quest'), this),
      party: new PartyScreen(this.createLayer('party'), this),
      battle: new BattleScreen(this.createLayer('battle'), this),
      result: new ResultScreen(this.createLayer('result'), this),
    };

    this.exportMode = false;
    this.exportFps = 60;
    this.liveTourPlaying = false;
    this.liveTourTime = 0;

    this.globalTime = 0;
    this.sceneTime = 0;
    this.transitionAlpha = 0;
    this.transitionTimer = 0;
    this.pendingScreen = null;
    this.pendingSceneStartOffset = 0;

    this.state = this.createDefaultState();
    this.syncBattleSquad();

    this.lastRafTs = null;
    this.rafId = null;

    this.buildDirectory();
    this.bindGlobalInputs();
    this.updateStageScale();
    window.addEventListener('resize', () => this.updateStageScale());

    this.renderCurrentFrame();
    this.startLoop();
  }

  createLayer(id) {
    const div = document.createElement('div');
    div.className = `screen-layer layer-${id}`;
    div.dataset.layer = id;
    this.screenHost.appendChild(div);
    return div;
  }

  createDefaultState() {
    return {
      currentScreen: 'title', // 'title' | 'story' | 'quest' | 'party' | 'battle' | 'result'
      activeDirectoryTag: 'title',
      characters: cloneCharacters(),
      // Canonical demo 4-person squad per Section 2.3: 艾琳 (1P), 罗克, 希娅, 巴尔多
      partyIds: ['eileen', 'roke', 'thea', 'baldo'],

      // 4.1 Title state
      titleMenuOpen: false,
      titleSelectedIdx: 0,
      settingsOpen: false,
      sfxEnabled: true,
      sfxVolume: 0.4,
      battleAutoPlay: true,

      // 4.7 Story state
      storyIndex: 0,
      storyLineStartTime: 0,
      storyRevealAll: false,
      storyAuto: false,
      storyFast: false,
      activeLoreTerm: null,
      storyShowChapter: false,
      chapterStartTime: 0,

      // 4.2 Quest Counter state
      questTier: 'extreme',
      selectedQuestId: 'q-ext-roar',

      // 4.3 Party & Character Growth state
      swapSlotIdx: null,
      growthCharId: null,
      growthMode: 'skills', // 'skills' | 'sigils'
      selectedSkillSlot: 0,
      selectedSigilSlot: 0,
      previewItemId: null,

      // 4.6 Result state
      resultSkipped: false,
    };
  }

  resetCanonicalStateForTour() {
    this.state.characters = cloneCharacters();
    this.state.partyIds = ['eileen', 'roke', 'thea', 'baldo'];
    this.state.titleMenuOpen = false;
    this.state.titleSelectedIdx = 0;
    this.state.settingsOpen = false;
    this.state.storyIndex = 0;
    this.state.storyLineStartTime = 0;
    this.state.storyRevealAll = false;
    this.state.storyAuto = false;
    this.state.storyFast = false;
    this.state.activeLoreTerm = null;
    this.state.storyShowChapter = false;
    this.state.chapterStartTime = 0;
    this.state.questTier = 'extreme';
    this.state.selectedQuestId = 'q-ext-roar';
    this.state.swapSlotIdx = null;
    this.state.growthCharId = null;
    this.state.growthMode = 'skills';
    this.state.selectedSkillSlot = 0;
    this.state.selectedSigilSlot = 0;
    this.state.previewItemId = null;
    this.state.resultSkipped = false;
    this.battleEngine.reset();
    this.syncBattleSquad();
  }

  syncBattleSquad() {
    const squad = this.state.partyIds
      .map((id) => this.state.characters.find((c) => c.id === id))
      .filter(Boolean);
    this.battleEngine.setSquad(squad);
  }

  getTotalSquadPower() {
    return this.state.partyIds.reduce((sum, id) => {
      const ch = this.state.characters.find((c) => c.id === id);
      return sum + (ch ? computeCharacterStats(ch).power : 0);
    }, 0);
  }

  // Proportional 16:9 Stage Scaling (supports arbitrary viewports up to 3840x2160 4K)
  updateStageScale() {
    const vw = Math.max(320, window.innerWidth || 1920);
    const vh = Math.max(180, window.innerHeight || 1080);
    const scale = Math.min(vw / 1920, vh / 1080);
    this.currentScale = scale;
    if (this.stageEl) {
      this.stageEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(5)})`;
    }
    this.backdrop.resize(scale);
  }

  // Compact 7-Screen Directory (Section 5: jumps directly to any of Section 4's 7 interfaces; hidden in videoExport)
  buildDirectory() {
    const items = [
      { tag: 'title', label: '标题', target: 'title' },
      { tag: 'story', label: '剧情', target: 'story' },
      { tag: 'quest', label: '任务', target: 'quest' },
      { tag: 'party', label: '编队养成', target: 'party' },
      { tag: 'battle', label: '战斗', target: 'battle' },
      { tag: 'ougi', label: '奥义演出', target: 'ougi' },
      { tag: 'result', label: '结算', target: 'result' },
    ];

    this.directoryEl.innerHTML = `
      <div class="dir-pill-bar">
        <span class="dir-caption">◆ 界面目录</span>
        ${items
          .map(
            (it) => `
              <button type="button" class="dir-jump-btn" data-dir-tag="${it.tag}">
                ${it.label}
              </button>
            `
          )
          .join('')}
        <button type="button" class="dir-tour-btn" data-action="toggle-live-tour" title="播放/停止内置演示录像">
          ▶ 演示
        </button>
      </div>
    `;

    this.directoryEl.querySelectorAll('[data-dir-tag]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.stopLiveTour();
        sfx.select();
        const tag = btn.dataset.dirTag;
        this.jumpViaDirectory(tag);
      });
    });

    this.directoryEl.querySelector('[data-action="toggle-live-tour"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.confirm();
      if (this.liveTourPlaying) {
        this.stopLiveTour();
      } else {
        this.startLiveTour();
      }
    });
  }

  updateDirectoryHighlight() {
    if (!this.directoryEl) return;
    let activeTag = this.state.currentScreen;
    if (activeTag === 'battle' && this.sceneTime >= 18.2 && this.sceneTime <= 30.6) {
      activeTag = 'ougi';
    }
    this.directoryEl.querySelectorAll('[data-dir-tag]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.dirTag === activeTag);
    });
    const tourBtn = this.directoryEl.querySelector('[data-action="toggle-live-tour"]');
    if (tourBtn) {
      tourBtn.classList.toggle('is-playing', this.liveTourPlaying);
      tourBtn.textContent = this.liveTourPlaying ? '■ 停止演示' : '▶ 演示';
    }
  }

  jumpViaDirectory(tag) {
    this.state.activeDirectoryTag = tag;
    if (tag === 'title') {
      this.state.settingsOpen = false;
      this.navigateTo('title', 0.8);
    } else if (tag === 'story') {
      this.state.storyIndex = 0;
      this.state.storyLineStartTime = 0;
      this.state.storyRevealAll = false;
      this.state.storyShowChapter = false;
      this.state.activeLoreTerm = null;
      this.navigateTo('story', 0);
    } else if (tag === 'quest') {
      this.state.questTier = 'extreme';
      this.state.selectedQuestId = 'q-ext-roar';
      this.navigateTo('quest', 0);
    } else if (tag === 'party') {
      this.state.growthCharId = null;
      this.state.swapSlotIdx = null;
      this.navigateTo('party', 0);
    } else if (tag === 'battle') {
      this.battleEngine.reset();
      this.syncBattleSquad();
      this.navigateTo('battle', 0);
    } else if (tag === 'ougi') {
      // Jump straight into 4.5 Ougi & 4-Person Full Chain Wind Finisher choreography!
      this.battleEngine.reset();
      this.syncBattleSquad();
      this.navigateTo('battle', 18.35);
      sfx.ougi();
    } else if (tag === 'result') {
      this.state.resultSkipped = false;
      this.screens.result.resetChimes();
      this.navigateTo('result', 0);
    }
  }

  startLiveTour() {
    this.liveTourPlaying = true;
    this.liveTourTime = 0;
    this.updateDirectoryHighlight();
  }

  stopLiveTour() {
    if (!this.liveTourPlaying) return;
    this.liveTourPlaying = false;
    if (this.cursorEl) this.cursorEl.style.opacity = '0';
    this.stageEl.querySelectorAll('.tour-hovered, .tour-pressed').forEach((el) => {
      el.classList.remove('tour-hovered', 'tour-pressed');
    });
    this.transitionAlpha = 0;
    this.updateDirectoryHighlight();
  }

  // Smooth Screen Transitions
  navigateTo(screenId, startOffset = 0) {
    if (this.exportMode) {
      this.state.currentScreen = screenId;
      this.sceneTime = startOffset;
      return;
    }
    this.pendingScreen = screenId;
    this.pendingSceneStartOffset = startOffset;
    this.transitionTimer = 0.001;
  }

  goBack() {
    const cur = this.state.currentScreen;
    if (cur === 'title') {
      if (this.state.settingsOpen) {
        this.state.settingsOpen = false;
      } else if (this.state.titleMenuOpen) {
        this.state.titleMenuOpen = false;
      }
      return;
    }
    if (cur === 'story') {
      if (this.state.activeLoreTerm) {
        this.state.activeLoreTerm = null;
      } else if (this.state.storyShowChapter) {
        this.state.storyShowChapter = false;
      } else {
        this.navigateTo('title', 1.5);
      }
      return;
    }
    if (cur === 'quest') {
      this.state.storyShowChapter = false;
      this.navigateTo('story', 0);
      return;
    }
    if (cur === 'party') {
      if (this.state.growthCharId) {
        this.closeCharacterGrowth();
      } else if (this.state.swapSlotIdx !== null) {
        this.state.swapSlotIdx = null;
      } else {
        this.navigateTo('quest', 0);
      }
      return;
    }
    if (cur === 'battle') {
      this.navigateTo('party', 0);
      return;
    }
    if (cur === 'result') {
      this.navigateTo('quest', 0);
    }
  }

  // Screen Action Helpers
  openTitleMenu() {
    this.state.titleMenuOpen = true;
    this.state.titleSelectedIdx = 0;
  }

  triggerTitleAction(actionId) {
    if (actionId === 'continue' || actionId === 'newgame') {
      sfx.confirm();
      this.state.storyIndex = 0;
      this.state.storyLineStartTime = 0;
      this.state.storyRevealAll = false;
      this.state.storyShowChapter = false;
      this.state.activeLoreTerm = null;
      this.navigateTo('story', 0);
    } else if (actionId === 'settings') {
      sfx.select();
      this.state.settingsOpen = true;
    }
  }

  setLoreTerm(term) {
    this.state.activeLoreTerm = term;
  }

  handleStoryClick() {
    if (this.state.storyShowChapter) {
      this.navigateTo('quest', 0);
      return;
    }
    const line = STORY_SCRIPT[this.state.storyIndex];
    const plainLen = line.text.replace(/\[\[|\]\]/g, '').length;
    const elapsed = this.sceneTime - this.state.storyLineStartTime;
    const cps = this.state.storyFast ? 95 : 28;
    if (!this.state.storyRevealAll && elapsed * cps < plainLen) {
      this.state.storyRevealAll = true;
      return;
    }
    this.advanceStory();
  }

  advanceStory() {
    this.state.activeLoreTerm = null;
    if (this.state.storyIndex < STORY_SCRIPT.length - 1) {
      this.state.storyIndex += 1;
      this.state.storyLineStartTime = this.sceneTime;
      this.state.storyRevealAll = false;
    } else {
      this.openChapterCard();
    }
  }

  openChapterCard() {
    this.state.activeLoreTerm = null;
    this.state.storyShowChapter = true;
    this.state.chapterStartTime = this.sceneTime;
  }

  selectQuestTier(tierId) {
    this.state.questTier = tierId;
    const first = QUESTS.find((q) => q.tier === tierId);
    if (first) this.state.selectedQuestId = first.id;
  }

  selectQuest(questId) {
    this.state.selectedQuestId = questId;
  }

  toggleSwapSlot(slotIdx) {
    this.state.swapSlotIdx = this.state.swapSlotIdx === slotIdx ? null : slotIdx;
  }

  assignPartySlot(slotIdx, charId) {
    if (slotIdx === null || slotIdx < 0 || slotIdx > 3) return;
    const existingIdx = this.state.partyIds.indexOf(charId);
    const next = [...this.state.partyIds];
    if (existingIdx !== -1 && existingIdx !== slotIdx) {
      const tmp = next[slotIdx];
      next[slotIdx] = charId;
      next[existingIdx] = tmp;
    } else {
      next[slotIdx] = charId;
    }
    this.state.partyIds = next;
    this.state.swapSlotIdx = null;
    this.syncBattleSquad();
  }

  openCharacterGrowth(charId) {
    this.state.growthCharId = charId;
    this.state.swapSlotIdx = null;
    this.state.previewItemId = null;
  }

  closeCharacterGrowth() {
    this.state.growthCharId = null;
    this.state.previewItemId = null;
  }

  selectGrowthSlot(mode, slotIdx) {
    this.state.growthMode = mode;
    if (mode === 'skills') {
      this.state.selectedSkillSlot = slotIdx;
    } else {
      this.state.selectedSigilSlot = slotIdx;
    }
    this.state.previewItemId = null;
  }

  setPreviewItem(itemId) {
    this.state.previewItemId = itemId;
  }

  equipSkillToSlot(charId, slotIdx, skillId) {
    const ch = this.state.characters.find((c) => c.id === charId);
    if (!ch) return;
    const existingIdx = ch.equippedSkills.indexOf(skillId);
    if (existingIdx !== -1 && existingIdx !== slotIdx) {
      const prev = ch.equippedSkills[slotIdx];
      ch.equippedSkills[slotIdx] = skillId;
      ch.equippedSkills[existingIdx] = prev;
    } else {
      ch.equippedSkills[slotIdx] = skillId;
    }
    this.state.previewItemId = null;
    this.syncBattleSquad();
  }

  equipSigilToSlot(charId, slotIdx, sigilId) {
    const ch = this.state.characters.find((c) => c.id === charId);
    if (!ch) return;
    const existingIdx = ch.equippedSigils.indexOf(sigilId);
    if (existingIdx !== -1 && existingIdx !== slotIdx) {
      const prev = ch.equippedSigils[slotIdx];
      ch.equippedSigils[slotIdx] = sigilId;
      ch.equippedSigils[existingIdx] = prev;
    } else {
      ch.equippedSigils[slotIdx] = sigilId;
    }
    this.state.previewItemId = null;
    this.syncBattleSquad();
  }

  startBattleSortie() {
    this.battleEngine.reset();
    this.syncBattleSquad();
    this.navigateTo('battle', 0);
  }

  triggerBattleSkill(slotIdx) {
    if (this.state.currentScreen !== 'battle') return;
    const ok = this.battleEngine.triggerSkill(slotIdx, this.sceneTime);
    if (ok) {
      sfx.skill();
    } else {
      sfx.back();
    }
  }

  triggerBattleOugi() {
    if (this.state.currentScreen !== 'battle') return;
    sfx.ougi();
    // Jump into the full 4-character Ougi & Wind Finisher Chain Burst if not currently playing it
    if (this.sceneTime < 18.4 || this.sceneTime > 30.5) {
      this.sceneTime = 18.5;
    }
  }

  skipResultAnimation() {
    this.state.resultSkipped = true;
  }

  // Keyboard & Click Routing
  bindGlobalInputs() {
    // Clicking anywhere on Title Screen before menu opens expands the Main Menu
    this.stageEl.addEventListener('click', (e) => {
      if (this.exportMode) return;
      if (this.liveTourPlaying) {
        if (!e.target.closest('#screen-directory')) {
          this.stopLiveTour();
        }
        return;
      }
      if (this.state.currentScreen === 'title' && !this.state.titleMenuOpen) {
        sfx.confirm();
        this.openTitleMenu();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.exportMode) return;
      if (this.liveTourPlaying) {
        this.stopLiveTour();
      }

      const scr = this.state.currentScreen;

      if (scr === 'title') {
        if (!this.state.titleMenuOpen) {
          sfx.confirm();
          this.openTitleMenu();
          return;
        }
        if (this.state.settingsOpen) {
          if (e.key === 'Escape' || e.key === 'Enter') {
            sfx.back();
            this.state.settingsOpen = false;
          }
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          sfx.hover();
          this.state.titleSelectedIdx = (this.state.titleSelectedIdx + 1) % 3;
        } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          sfx.hover();
          this.state.titleSelectedIdx = (this.state.titleSelectedIdx + 2) % 3;
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const ids = ['continue', 'newgame', 'settings'];
          this.triggerTitleAction(ids[this.state.titleSelectedIdx]);
        } else if (e.key === 'Escape') {
          sfx.back();
          this.goBack();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        sfx.back();
        this.goBack();
        return;
      }

      if (scr === 'story') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          sfx.select();
          this.handleStoryClick();
        } else if (e.key === 'a' || e.key === 'A') {
          sfx.select();
          this.state.storyAuto = !this.state.storyAuto;
        } else if (e.key === 'f' || e.key === 'F') {
          sfx.select();
          this.state.storyFast = !this.state.storyFast;
        }
        return;
      }

      if (scr === 'quest') {
        const tiers = ['normal', 'hard', 'extreme', 'legend'];
        if (e.key === 'ArrowRight') {
          const i = (tiers.indexOf(this.state.questTier) + 1) % tiers.length;
          sfx.select();
          this.selectQuestTier(tiers[i]);
        } else if (e.key === 'ArrowLeft') {
          const i = (tiers.indexOf(this.state.questTier) + tiers.length - 1) % tiers.length;
          sfx.select();
          this.selectQuestTier(tiers[i]);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const list = QUESTS.filter((q) => q.tier === this.state.questTier);
          const curIdx = Math.max(0, list.findIndex((q) => q.id === this.state.selectedQuestId));
          const nxt = e.key === 'ArrowDown' ? (curIdx + 1) % list.length : (curIdx + list.length - 1) % list.length;
          if (list[nxt]) {
            sfx.hover();
            this.selectQuest(list[nxt].id);
          }
        } else if (e.key === 'Enter') {
          sfx.confirm();
          this.navigateTo('party', 0);
        }
        return;
      }

      if (scr === 'party') {
        if (!this.state.growthCharId && e.key === 'Enter') {
          sfx.confirm();
          this.startBattleSortie();
        } else if (!this.state.growthCharId && ['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          const cid = this.state.partyIds[idx];
          if (cid) {
            sfx.confirm();
            this.openCharacterGrowth(cid);
          }
        }
        return;
      }

      if (scr === 'battle') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          this.triggerBattleSkill(Number(e.key) - 1);
        } else if (e.key === 'q' || e.key === 'Q') {
          e.preventDefault();
          this.triggerBattleOugi();
        } else if (e.key === 'Tab') {
          e.preventDefault();
          sfx.select();
          this.battleEngine.toggleLockOn();
        }
        return;
      }

      if (scr === 'result') {
        if (e.key === ' ') {
          e.preventDefault();
          sfx.select();
          this.skipResultAnimation();
        } else if (e.key === 'r' || e.key === 'R') {
          sfx.confirm();
          this.startBattleSortie();
        } else if (e.key === 'Enter') {
          sfx.confirm();
          this.navigateTo('quest', 0);
        }
      }
    });
  }

  // Interactive Animation Loop
  startLoop() {
    const tick = (ts) => {
      if (this.exportMode) {
        this.lastRafTs = null;
        this.rafId = requestAnimationFrame(tick);
        return;
      }

      if (this.lastRafTs === null) this.lastRafTs = ts;
      const dt = Math.min(0.08, Math.max(0.001, (ts - this.lastRafTs) / 1000));
      this.lastRafTs = ts;

      this.globalTime += dt;

      if (this.liveTourPlaying) {
        this.liveTourTime += dt;
        if (this.liveTourTime >= TOUR_DURATION) {
          this.stopLiveTour();
        } else {
          this.tourDirector.applyAtTime(this.liveTourTime);
          this.updateDirectoryHighlight();
          this.rafId = requestAnimationFrame(tick);
          return;
        }
      }

      // Advance screen wipe transition if active
      if (this.transitionTimer > 0) {
        const dur = 0.44;
        this.transitionTimer += dt;
        const p = Math.min(1, this.transitionTimer / dur);
        if (this.pendingScreen && p >= 0.5) {
          this.state.currentScreen = this.pendingScreen;
          this.sceneTime = this.pendingSceneStartOffset;
          if (this.pendingScreen === 'result') {
            this.state.resultSkipped = false;
            this.screens.result.resetChimes();
          }
          this.pendingScreen = null;
        }
        this.transitionAlpha = Math.sin(p * Math.PI);
        if (p >= 1) {
          this.transitionTimer = 0;
          this.transitionAlpha = 0;
        }
      } else {
        const speed = this.state.currentScreen === 'battle' && !this.state.battleAutoPlay ? 0.25 : 1.0;
        this.sceneTime += dt * speed;
      }

      // Auto-advance from Battle completion into Result Screen
      if (
        this.state.currentScreen === 'battle' &&
        !this.pendingScreen &&
        this.sceneTime >= this.battleEngine.duration
      ) {
        this.navigateTo('result', 0);
      }

      this.renderCurrentFrame();
      this.updateDirectoryHighlight();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  renderCurrentFrame() {
    const activeId = this.state.currentScreen;

    // Toggle visible screen layer
    Object.keys(this.screens).forEach((id) => {
      const layer = this.screens[id].root;
      const isAct = id === activeId;
      layer.classList.toggle('is-active', isAct);
    });

    let battleSnap = null;
    if (activeId === 'battle') {
      battleSnap = this.battleEngine.getSnapshot(this.sceneTime);
      this.screens.battle.render(this.state, battleSnap);
    } else if (activeId === 'title') {
      this.screens.title.render(this.state, this.sceneTime);
    } else if (activeId === 'story') {
      this.screens.story.render(this.state, this.sceneTime);
    } else if (activeId === 'quest') {
      this.screens.quest.render(this.state, this.sceneTime);
    } else if (activeId === 'party') {
      this.screens.party.render(this.state, this.sceneTime);
    } else if (activeId === 'result') {
      this.screens.result.render(this.state, this.sceneTime);
    }

    // Render deterministic sky/volcano backdrop & battle VFX
    const bgClock = this.exportMode ? this.exportCurrentTime || this.sceneTime : this.globalTime;
    this.backdrop.render(bgClock, activeId, battleSnap);

    // Update golden astrolabe screen wipe veil
    if (this.wipeEl) {
      if (this.transitionAlpha > 0.01) {
        this.wipeEl.style.opacity = this.transitionAlpha.toFixed(3);
        this.wipeEl.style.pointerEvents = 'auto';
      } else {
        this.wipeEl.style.opacity = '0';
        this.wipeEl.style.pointerEvents = 'none';
      }
    }
  }
}

// Bootstrap Application & Expose Deterministic `window.videoExport` Interface (Section 6)
const app = new FloatingIslesUIApp();

window.videoExport = {
  runs: ['tour'],

  async begin(runId = 'tour', options = {}) {
    if (runId !== 'tour') {
      throw new Error(`Unknown videoExport run: ${runId}`);
    }
    const fps = Number(options.fps) > 0 ? Number(options.fps) : 60;
    app.stopLiveTour();
    app.exportMode = true;
    app.exportFps = fps;
    app.exportCurrentTime = 0;
    document.body.classList.add('export-mode');
    sfx.setExportMuted(true);

    app.updateStageScale();
    app.tourDirector.applyAtTime(0);

    const frames = Math.max(1, Math.round(TOUR_DURATION * fps));
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    return { frames };
  },

  async frame(i) {
    const idx = Math.max(0, Number(i) || 0);
    const t = idx / app.exportFps;
    app.exportCurrentTime = t;
    app.updateStageScale();
    app.tourDirector.applyAtTime(t);
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  },

  end() {
    app.exportMode = false;
    document.body.classList.remove('export-mode');
    sfx.setExportMuted(false);
    if (app.cursorEl) app.cursorEl.style.opacity = '0';
    app.stageEl.querySelectorAll('.tour-hovered, .tour-pressed').forEach((el) => {
      el.classList.remove('tour-hovered', 'tour-pressed');
    });
    app.transitionAlpha = 0;
    app.resetCanonicalStateForTour();
    app.state.currentScreen = 'title';
    app.sceneTime = 1.6;
    app.lastRafTs = null;
    app.renderCurrentFrame();
    app.updateDirectoryHighlight();
  },
};
