/* 《浮空群岛传说》 Main Orchestrator, Router, Keyboard/Pointer Controller & window.videoExport API */
import { createInitialState } from './state.js';
import { SkyCanvasEngine } from './canvas.js';
import { QUESTS, QUEST_TIERS } from './data.js';
import { compassIcon, cursorSvg } from './icons.js';
import { audio } from './audio.js';

import { renderTitleMarkup, bindTitleEvents, updateTitleVisuals } from './screens/title.js';
import { renderStoryMarkup, bindStoryEvents, updateStoryVisuals, advanceStoryLine, getDialoguePlainLength } from './screens/story.js';
import { renderQuestMarkup, bindQuestEvents, updateQuestVisuals } from './screens/quest.js';
import { renderFormationMarkup, bindFormationEvents, updateFormationVisuals } from './screens/formation.js';
import { renderBattleMarkup, BattleController, ULT_START_TIME } from './screens/battle.js';
import { renderResultMarkup, bindResultEvents, updateResultVisuals, getResultFxEvents } from './screens/result.js';
import { TOUR_DURATION, applyTourFrame, updateTourOverlay } from './tour.js';

const DIR_ITEMS = [
  { id: 'title',     num: '01', label: '标题画面' },
  { id: 'story',     num: '02', label: '剧情画面' },
  { id: 'quest',     num: '03', label: '任务柜台' },
  { id: 'formation', num: '04', label: '编队与养成' },
  { id: 'battle',    num: '05', label: '战斗画面' },
  { id: 'ultimate',  num: '06', label: '奥义演出' },
  { id: 'result',    num: '07', label: '结算画面' },
];

class FloatingIslesApp {
  constructor() {
    this.state = createInitialState();
    this.virtualTime = 0;
    this.screenEnteredAt = 0;
    this.transitionFlash = 0;
    this.lastFrameTs = null;
    this.rafId = null;
    this._tourDynamicTarget = null;
    this.tourPreviewPlaying = false;
    this.tourPreviewTime = 0;

    this.stageEl = document.querySelector('#stage');
    this.canvasEngine = new SkyCanvasEngine(
      document.querySelector('#bg-canvas'),
      document.querySelector('#vfx-canvas')
    );

    this.screens = {};
    this.mountAllScreens();
    this.mountDirectory();
    this.mountSettingsModal();
    this.mountTourCursor();

    this.battle = new BattleController(this.screens.battle, this);

    this.bindScaling();
    this.bindKeyboard();
    this.setupVideoExport();

    // Start cleanly on Title
    this.applyActiveScreenDOM();
    this.renderFrame(0);
    this.startLoop();
  }

  mountAllScreens() {
    const container = document.querySelector('#screens');
    const defs = [
      ['title', renderTitleMarkup],
      ['story', renderStoryMarkup],
      ['quest', renderQuestMarkup],
      ['formation', renderFormationMarkup],
      ['battle', renderBattleMarkup],
      ['result', renderResultMarkup],
    ];
    for (const [id, fn] of defs) {
      const sec = document.createElement('section');
      sec.id = `screen-${id}`;
      sec.className = 'screen';
      sec.innerHTML = fn();
      container.appendChild(sec);
      this.screens[id] = sec;
    }

    bindTitleEvents(this.screens.title, this);
    bindStoryEvents(this.screens.story, this);
    bindQuestEvents(this.screens.quest, this);
    bindFormationEvents(this.screens.formation, this);
    bindResultEvents(this.screens.result, this);
  }

  mountDirectory() {
    const dir = document.querySelector('#screen-dir');
    dir.innerHTML = `
      <button type="button" class="dir-toggle" id="dir-toggle" aria-expanded="false" aria-controls="dir-menu">
        ${compassIcon(16)}
        <span>界面目录</span>
      </button>
      <nav class="dir-menu" id="dir-menu" aria-label="快捷界面切换">
        ${DIR_ITEMS.map((item) => `
          <button type="button" class="dir-item" data-jump="${item.id}">
            <span><span class="dir-idx">${item.num}</span>${item.label}</span>
            <span>›</span>
          </button>
        `).join('')}
        <div class="dir-divider"></div>
        <button type="button" class="dir-item" id="dir-play-tour" style="color:var(--gold-bright);font-weight:700;">
          <span><span class="dir-idx">▶</span>播放演示录像</span>
        </button>
      </nav>
    `;

    dir.querySelector('#dir-toggle').addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.dirOpen = !this.state.dirOpen;
      dir.classList.toggle('is-open', this.state.dirOpen);
      dir.querySelector('#dir-toggle').setAttribute('aria-expanded', String(this.state.dirOpen));
      audio.click();
    });

    dir.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump]');
      if (jump) {
        const target = jump.dataset.jump;
        this.stopTourPreview();
        this.state.dirOpen = false;
        dir.classList.remove('is-open');
        audio.confirm();
        if (target === 'battle') {
          this.startBattle('auto', 0);
        } else if (target === 'ultimate') {
          this.startBattle('auto', ULT_START_TIME);
        } else if (target === 'result') {
          this.state.resultSkipped = false;
          this.state.resultTime = 0;
          this.goTo('result');
        } else {
          if (target === 'story') {
            this.state.storyMode = 'dialogue';
            this.state.storyLineIdx = 0;
            this.state.storyCharProgress = 999;
          }
          if (target === 'formation') {
            this.state.detailHeroId = null;
            this.state.swapSlotIdx = null;
          }
          this.goTo(target);
        }
      }
      if (e.target.closest('#dir-play-tour')) {
        this.state.dirOpen = false;
        dir.classList.remove('is-open');
        this.startTourPreview();
      }
    });

    document.addEventListener('click', (e) => {
      if (this.state.dirOpen && !dir.contains(e.target)) {
        this.state.dirOpen = false;
        dir.classList.remove('is-open');
      }
    });
  }

  mountSettingsModal() {
    const overlay = document.querySelector('#overlay-layer');
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'settings-modal-backdrop';
    modal.innerHTML = `<div class="sky-panel settings-modal" id="settings-modal" role="dialog" aria-label="系统设置"></div>`;
    overlay.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('#btn-settings-close')) {
        this.state.settingsOpen = false;
        audio.back();
        this.renderSettings();
        return;
      }
      const bgm = e.target.closest('[data-set-bgm]');
      if (bgm) {
        this.state.settings.bgm = Number(bgm.dataset.setBgm);
        audio.click();
        this.renderSettings();
      }
      const sfx = e.target.closest('[data-set-sfx]');
      if (sfx) {
        this.state.settings.sfx = Number(sfx.dataset.setSfx);
        audio.volume = this.state.settings.sfx / 300;
        audio.click();
        this.renderSettings();
      }
      const motion = e.target.closest('[data-set-motion]');
      if (motion) {
        this.state.settings.motion = motion.dataset.setMotion;
        audio.click();
        this.renderSettings();
      }
    });
  }

  renderSettings() {
    const back = document.querySelector('#settings-modal-backdrop');
    back.classList.toggle('is-open', this.state.settingsOpen);
    if (!this.state.settingsOpen) return;
    const st = this.state.settings;
    back.querySelector('#settings-modal').innerHTML = `
      <div class="settings-header">
        <h2>系统设置</h2>
        <span class="num" style="color:var(--ink-muted);letter-spacing:0.18em;">SYSTEM OPTIONS</span>
      </div>
      <div class="setting-row">
        <span>背景音乐音量</span>
        <div class="setting-control">
          <div class="setting-slider"><div class="setting-slider-fill" style="width:${st.bgm}%;"></div></div>
          <span class="num" style="min-width:46px;text-align:right;">${st.bgm}%</span>
          <button type="button" class="setting-pill${st.bgm === 50 ? ' is-on' : ''}" data-set-bgm="50">50</button>
          <button type="button" class="setting-pill${st.bgm === 78 ? ' is-on' : ''}" data-set-bgm="78">78</button>
          <button type="button" class="setting-pill${st.bgm === 100 ? ' is-on' : ''}" data-set-bgm="100">100</button>
        </div>
      </div>
      <div class="setting-row">
        <span>战斗音效音量</span>
        <div class="setting-control">
          <div class="setting-slider"><div class="setting-slider-fill" style="width:${st.sfx}%;"></div></div>
          <span class="num" style="min-width:46px;text-align:right;">${st.sfx}%</span>
          <button type="button" class="setting-pill${st.sfx === 40 ? ' is-on' : ''}" data-set-sfx="40">40</button>
          <button type="button" class="setting-pill${st.sfx === 85 ? ' is-on' : ''}" data-set-sfx="85">85</button>
          <button type="button" class="setting-pill${st.sfx === 0 ? ' is-on' : ''}" data-set-sfx="0">静音</button>
        </div>
      </div>
      <div class="setting-row">
        <span>演出动效强度</span>
        <div class="setting-control">
          <button type="button" class="setting-pill${st.motion === 'full' ? ' is-on' : ''}" data-set-motion="full">完整演出</button>
          <button type="button" class="setting-pill${st.motion === 'light' ? ' is-on' : ''}" data-set-motion="light">柔和</button>
        </div>
      </div>
      <div style="margin-top:26px;display:flex;justify-content:flex-end;">
        <button type="button" class="g-btn g-btn-gold" id="btn-settings-close" style="padding:10px 36px;font-size:20px;">保存并返回</button>
      </div>
    `;
  }

  mountTourCursor() {
    const el = document.createElement('div');
    el.id = 'tour-cursor';
    el.innerHTML = `<div id="tour-cursor-ring"></div>${cursorSvg()}`;
    this.stageEl.appendChild(el);
  }

  bindScaling() {
    const resize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scale = Math.min(vw / 1920, vh / 1080);
      this.stageEl.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(5)})`;
    };
    window.addEventListener('resize', resize);
    resize();
  }

  goTo(screenId) {
    if (this.state.screen !== screenId) {
      this.state.prevScreen = this.state.screen;
      this.state.screen = screenId;
      this.screenEnteredAt = this.virtualTime;
      if (!this.state.exportMode) this.transitionFlash = 0.72;
      if (screenId === 'result') {
        this.state.resultTime = 0;
        this.state.resultSkipped = false;
      }
      this.applyActiveScreenDOM();
    }
  }

  startBattle(mode = 'auto', startTime = 0) {
    this.battle.reset(startTime);
    this.battle.autoPlaying = mode === 'auto';
    this.goTo('battle');
  }

  applyActiveScreenDOM() {
    const activeId = this.state.screen === 'ultimate' ? 'battle' : this.state.screen;
    for (const [id, el] of Object.entries(this.screens)) {
      el.classList.toggle('is-active', id === activeId);
    }
    // Highlight current directory item
    const dirKey = activeId === 'battle' && this.battle?.t >= ULT_START_TIME && this.battle?.t < 33.4 ? 'ultimate' : activeId;
    document.querySelectorAll('#screen-dir [data-jump]').forEach((btn) => {
      btn.classList.toggle('is-current', btn.dataset.jump === dirKey);
    });
  }

  startTourPreview() {
    this.tourPreviewPlaying = true;
    this.tourPreviewTime = 0;
    audio.confirm();
  }

  stopTourPreview() {
    if (!this.tourPreviewPlaying) return;
    this.tourPreviewPlaying = false;
    document.querySelector('#tour-cursor')?.classList.remove('is-visible');
    document.querySelector('#transition-veil').style.opacity = '0';
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.state.exportMode) return;
      if (this.tourPreviewPlaying && (e.key === 'Escape' || e.key === ' ')) {
        this.stopTourPreview();
        return;
      }
      audio.unlock();
      const s = this.state;

      if (s.settingsOpen) {
        if (e.key === 'Escape') {
          s.settingsOpen = false;
          this.renderSettings();
          audio.back();
        }
        return;
      }

      if (s.screen === 'title') {
        if (!s.titleMenuOpen) {
          s.titleMenuOpen = true;
          audio.confirm();
          return;
        }
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          s.titleSelectedIdx = (s.titleSelectedIdx + 2) % 3;
          audio.hover();
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          s.titleSelectedIdx = (s.titleSelectedIdx + 1) % 3;
          audio.hover();
        } else if (e.key === 'Enter' || e.key === ' ') {
          const id = ['continue', 'new', 'settings'][s.titleSelectedIdx];
          if (id === 'settings') { s.settingsOpen = true; this.renderSettings(); }
          else {
            s.storyMode = id === 'new' ? 'chapter' : 'dialogue';
            s.storyLineIdx = 0;
            s.storyCharProgress = 0;
            s.storyChapterProgress = 0;
            this.goTo('story');
          }
          audio.confirm();
        }
      } else if (s.screen === 'story') {
        if (e.key === 'Escape') { this.goTo('title'); audio.back(); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advanceStoryLine(this); }
        else if (e.key === 'a' || e.key === 'A') { s.storyAuto = !s.storyAuto; audio.click(); }
      } else if (s.screen === 'quest') {
        if (e.key === 'Escape') { this.goTo('story'); audio.back(); }
        else if (e.key === 'Enter') { this.goTo('formation'); audio.confirm(); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const idx = QUEST_TIERS.findIndex((t) => t.id === s.questTier);
          const next = QUEST_TIERS[(idx + (e.key === 'ArrowRight' ? 1 : 3)) % 4];
          s.questTier = next.id;
          const first = QUESTS.find((q) => q.tier === next.id);
          if (first) s.selectedQuestId = first.id;
          audio.click();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          const list = QUESTS.filter((q) => q.tier === s.questTier);
          const idx = list.findIndex((q) => q.id === s.selectedQuestId);
          s.selectedQuestId = list[(idx + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].id;
          audio.hover();
        }
      } else if (s.screen === 'formation') {
        if (e.key === 'Escape') {
          audio.back();
          if (s.detailHeroId) { s.detailHeroId = null; s.detailHoverCandidateId = null; }
          else if (s.swapSlotIdx !== null) { s.swapSlotIdx = null; }
          else this.goTo('quest');
        } else if (e.key === 'Enter' && !s.detailHeroId && s.swapSlotIdx === null) {
          this.startBattle('auto');
          audio.confirm();
        }
      } else if (s.screen === 'battle') {
        if (['1', '2', '3', '4'].includes(e.key)) this.battle.triggerSkill(Number(e.key) - 1);
        else if (e.key === 'q' || e.key === 'Q') this.battle.triggerUltimate();
        else if (e.key === 'c' || e.key === 'C') { this.battle.t = ULT_START_TIME; this.battle.autoPlaying = true; audio.ult(); }
        else if (e.key === 'p' || e.key === 'P') { this.battle.autoPlaying = !this.battle.autoPlaying; audio.click(); }
        else if (e.key === ' ') { e.preventDefault(); this.battle.triggerDodge(); }
        else if (e.key === 'Tab') { e.preventDefault(); this.battle.locked = !this.battle.locked; audio.click(); }
        else if (e.key === 'Enter') this.battle.finishToResult();
        else if (e.key === 'Escape') { this.goTo('formation'); audio.back(); }
      } else if (s.screen === 'result') {
        if (e.key === ' ') { e.preventDefault(); s.resultSkipped = true; s.resultTime = 20; audio.click(); }
        else if (e.key === 'Enter') { this.startBattle('auto'); audio.confirm(); }
        else if (e.key === 'Escape') { this.goTo('quest'); audio.back(); }
      }
    });
  }

  /** Render exact deterministic frame at virtual clock */
  renderFrame(t, options = {}) {
    const s = this.state;
    const screen = s.screen;
    let fxState = {};

    if (screen === 'title') {
      const introP = options.introProgress ?? Math.min(1, (t - this.screenEnteredAt) / 1.4);
      updateTitleVisuals(this.screens.title, s, t, introP);
    } else if (screen === 'story') {
      updateStoryVisuals(this.screens.story, s, t);
    } else if (screen === 'quest') {
      updateQuestVisuals(this.screens.quest, s);
    } else if (screen === 'formation') {
      updateFormationVisuals(this.screens.formation, s);
    } else if (screen === 'battle' || screen === 'ultimate') {
      const bt = options.battleTime ?? this.battle.t;
      this.battle.render(bt);
      fxState = this.battle.getFxState(bt);
    } else if (screen === 'result') {
      updateResultVisuals(this.screens.result, s, t);
      fxState = { events: getResultFxEvents(s.resultTime), vfxTime: s.resultTime };
    }

    // Canvas backdrop & foreground VFX (use local effect time if provided)
    const canvasTime = fxState.vfxTime !== undefined ? fxState.vfxTime : t;
    if (screen === 'battle' || screen === 'ultimate') {
      this.canvasEngine.render(canvasTime, screen, fxState);
    } else if (screen === 'result') {
      this.canvasEngine.render(t, 'result', { events: fxState.events.map((e) => ({ ...e, start: t - s.resultTime + e.start })) });
    } else {
      this.canvasEngine.render(t, screen, fxState);
    }

    // Interactive transition veil decay (disabled in export mode where tour.js controls it directly)
    if (!s.exportMode && !this.tourPreviewPlaying) {
      const veil = document.querySelector('#transition-veil');
      if (veil) veil.style.opacity = this.transitionFlash.toFixed(3);
    }
  }

  startLoop() {
    const tick = (ts) => {
      if (this.lastFrameTs === null) this.lastFrameTs = ts;
      const dt = Math.min(0.05, (ts - this.lastFrameTs) / 1000);
      this.lastFrameTs = ts;

      if (!this.state.exportMode) {
        if (this.tourPreviewPlaying) {
          this.tourPreviewTime += dt;
          if (this.tourPreviewTime >= TOUR_DURATION) {
            this.stopTourPreview();
            this.goTo('title');
          } else {
            const meta = applyTourFrame(this, this.tourPreviewTime);
            this.applyActiveScreenDOM();
            this.renderFrame(this.tourPreviewTime, {
              battleTime: meta.battleTime,
              introProgress: meta.introProgress,
            });
            updateTourOverlay(this, meta);
          }
        } else {
          this.virtualTime += dt;
          this.transitionFlash = Math.max(0, this.transitionFlash - dt * 2.8);

          // Advance active screen interactive timers
          if (this.state.screen === 'story') {
            if (this.state.storyMode === 'dialogue') {
              const rate = this.state.storyFast ? 200 : 28;
              const full = getDialoguePlainLength(this.state.storyLineIdx);
              if (this.state.storyCharProgress < full) {
                this.state.storyCharProgress = Math.min(full, this.state.storyCharProgress + dt * rate);
              } else if (this.state.storyAuto && !this.state.storyGlossaryTerm) {
                this._autoHold = (this._autoHold || 0) + dt;
                if (this._autoHold > 2.2) {
                  this._autoHold = 0;
                  advanceStoryLine(this);
                }
              }
            } else {
              this.state.storyChapterProgress = Math.min(1, this.state.storyChapterProgress + dt * 0.9);
            }
          } else if (this.state.screen === 'battle') {
            this.battle.step(dt);
          } else if (this.state.screen === 'result' && !this.state.resultSkipped) {
            this.state.resultTime += dt;
          }

          this.applyActiveScreenDOM();
          this.renderFrame(this.virtualTime);
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  /** Section 6: Exact Video Export API */
  setupVideoExport() {
    const app = this;
    window.videoExport = {
      runs: ['tour'],
      _fps: 60,
      _savedState: null,

      async begin(runId = 'tour', opts = {}) {
        if (runId !== 'tour') throw new Error(`Unknown run: ${runId}`);
        this._fps = opts.fps || 60;
        this._savedState = JSON.stringify(app.state);
        app.stopTourPreview();
        app.state.exportMode = true;
        document.documentElement.dataset.exportMode = '1';
        const frames = Math.round(TOUR_DURATION * this._fps);
        await this.frame(0);
        return { frames };
      },

      async frame(i) {
        const t = i / this._fps;
        const meta = applyTourFrame(app, t);
        app.virtualTime = t;
        app.applyActiveScreenDOM();
        app.renderFrame(t, {
          battleTime: meta.battleTime,
          introProgress: meta.introProgress,
        });
        updateTourOverlay(app, meta);
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      },

      end() {
        app.state.exportMode = false;
        delete document.documentElement.dataset.exportMode;
        document.querySelector('#tour-cursor')?.classList.remove('is-visible');
        document.querySelector('#transition-veil').style.opacity = '0';
        document.querySelectorAll('.is-hover, .is-press').forEach((el) => el.classList.remove('is-hover', 'is-press'));
        if (this._savedState) {
          try {
            app.state = JSON.parse(this._savedState);
            app.state.exportMode = false;
          } catch {
            app.state = createInitialState();
          }
          this._savedState = null;
        }
        app.lastFrameTs = null;
        app.applyActiveScreenDOM();
        app.renderFrame(app.virtualTime);
      },
    };
  }
}

window.__app = new FloatingIslesApp();
