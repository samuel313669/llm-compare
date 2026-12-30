/* ==========================================================================
   Main Application Orchestrator, 16:9 Stage Scaler, Router & window.videoExport
   ========================================================================== */

import { createInitialState } from './state.js';
import { BackdropRenderer } from './backdrop.js';
import { audio } from './audio.js';
import { TitleScreen } from './screens/title.js';
import { StoryScreen } from './screens/story.js';
import { QuestScreen } from './screens/quest.js';
import { PartyScreen } from './screens/party.js';
import { BattleScreen } from './screens/battle.js';
import { ResultsScreen } from './screens/results.js';
import { TourController, TOUR_DURATION } from './tour.js';

const FIXED_DT = 1 / 60;

class FloatingIslesApp {
  constructor() {
    this.stage = document.getElementById('stage');
    this.screenRoot = document.getElementById('screen-root');
    this.transitionEl = document.getElementById('transition-overlay');
    this.wingLeft = this.transitionEl.querySelector('.transition-wing.left');
    this.wingRight = this.transitionEl.querySelector('.transition-wing.right');
    this.transEmblem = this.transitionEl.querySelector('.transition-emblem');

    this.backdrop = new BackdropRenderer(
      document.getElementById('bg-canvas'),
      document.getElementById('fx-canvas')
    );

    this.state = createInitialState();
    this.screens = {
      title:   new TitleScreen(this),
      story:   new StoryScreen(this),
      quest:   new QuestScreen(this),
      party:   new PartyScreen(this),
      battle:  new BattleScreen(this),
      results: new ResultsScreen(this),
    };

    this.activeScreenName = 'title';
    this.activeScreen = null;
    this.simTime = 0;
    this.lastRaf = 0;
    this.rafId = null;

    // Deterministic transition state (driven strictly by dt!)
    this.transition = null; // { age, dur, swapped, target, opts }

    // Video Export Mode state
    this.exportMode = false;
    this.exportFps = 60;
    this.exportCurTime = 0;

    this.tour = new TourController(this);

    this._bindStageScaling();
    this._bindQuickNav();
    this._bindKeyboard();
    this._setupVideoExportApi();

    this.navigateImmediate('title');
    this._startLoop();
  }

  resetGameState() {
    const prevSettings = { ...this.state.settings };
    this.state = createInitialState();
    this.state.settings = prevSettings;
  }

  isExportMode() {
    return this.exportMode;
  }

  isTourPlaying() {
    return this.tour.active;
  }

  _bindStageScaling() {
    const updateScale = () => {
      const vp = document.getElementById('viewport');
      const vw = (vp && vp.clientWidth) || window.innerWidth || 1920;
      const vh = (vp && vp.clientHeight) || window.innerHeight || 1080;
      this._lastVw = vw;
      this._lastVh = vh;
      const scale = Math.min(vw / 1920, vh / 1080);
      this.stage.style.transform = `scale(${scale.toFixed(6)})`;
      this.backdrop.resize(scale, this.exportMode || scale >= 1.5);
    };
    this._updateScale = updateScale;
    window.addEventListener('resize', updateScale);
    if (typeof ResizeObserver !== 'undefined') {
      const vp = document.getElementById('viewport');
      if (vp) new ResizeObserver(updateScale).observe(vp);
    }
    updateScale();
  }

  _bindQuickNav() {
    document.querySelectorAll('.qnav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.tour.active) this.tour.stop();
        const jump = btn.dataset.jump;
        audio.playClick();
        if (jump === 'ougi') {
          this.navigate('battle', { startAtOugi: true });
        } else {
          this.navigate(jump);
        }
      });
    });

    const tourBtn = document.getElementById('qnav-tour-btn');
    tourBtn.addEventListener('click', () => {
      if (this.tour.active) {
        this.tour.stop();
      } else {
        this.tour.start();
      }
    });

    document.getElementById('tour-hud-stop')?.addEventListener('click', () => {
      this.tour.stop();
    });

    const audioBtn = document.getElementById('qnav-audio-btn');
    audioBtn.addEventListener('click', () => {
      this.state.settings.audio = !this.state.settings.audio;
      audio.enabled = this.state.settings.audio;
      if (audio.enabled) audio.playClick();
      this.syncQuickNav();
    });

    this.syncQuickNav();
  }

  syncQuickNav() {
    const active = this.activeScreenName;
    document.querySelectorAll('.qnav-btn').forEach((btn) => {
      const jump = btn.dataset.jump;
      const isActive =
        jump === active ||
        (jump === 'ougi' && active === 'battle' && this.activeScreen?.ougiState);
      btn.classList.toggle('active', !!isActive);
    });
    const tourBtn = document.getElementById('qnav-tour-btn');
    if (tourBtn) {
      tourBtn.classList.toggle('active', this.tour.active);
      tourBtn.textContent = this.tour.active ? '■ 停止' : '▶ 演示';
    }
    const audioBtn = document.getElementById('qnav-audio-btn');
    if (audioBtn) {
      audioBtn.textContent = this.state.settings.audio ? '♪ 音效开' : '♪ 静音';
      audioBtn.classList.toggle('active', this.state.settings.audio);
    }
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (this.exportMode) return;
      if (this.tour.active && e.key === 'Escape') {
        this.tour.stop();
        return;
      }
      if (this.transition) return;
      this.activeScreen?.onKeyDown?.(e);
    });
  }

  navigate(screenName, opts = {}) {
    if (!this.screens[screenName]) return;
    if (this.transition) {
      this.navigateImmediate(screenName, opts);
      return;
    }
    audio.playTransition();
    this.transition = {
      age: 0,
      dur: 0.36,
      swapped: false,
      target: screenName,
      opts,
    };
  }

  navigateImmediate(screenName, opts = {}) {
    if (!this.screens[screenName]) return;
    if (this.activeScreen) {
      this.activeScreen.unmount();
    }
    this.screenRoot.innerHTML = '';
    this.activeScreenName = screenName;
    this.state.screen = screenName;
    this.stage.dataset.screen = screenName;
    this.activeScreen = this.screens[screenName];
    this.activeScreen.mount(this.screenRoot, opts);
    this.syncQuickNav();
  }

  _updateTransition(dt) {
    if (!this.transition) {
      this.transitionEl.style.opacity = '0';
      return;
    }
    const tr = this.transition;
    tr.age += dt;
    const half = tr.dur * 0.5;

    if (!tr.swapped && tr.age >= half) {
      tr.swapped = true;
      this.navigateImmediate(tr.target, tr.opts);
    }

    let cover = 0;
    if (tr.age < half) {
      const p = tr.age / half;
      cover = 1 - Math.pow(1 - p, 3);
    } else {
      const p = Math.min(1, (tr.age - half) / half);
      cover = 1 - p * p * p;
    }

    this.transitionEl.style.opacity = cover > 0.01 ? '1' : '0';
    const shift = (1 - cover) * 65;
    this.wingLeft.style.left = `${(-shift - 4).toFixed(2)}%`;
    this.wingRight.style.right = `${(-shift - 4).toFixed(2)}%`;
    this.transEmblem.style.opacity = (cover * 1.1).toFixed(2);
    this.transEmblem.style.transform = `translate(-50%, -50%) scale(${(0.65 + cover * 0.42).toFixed(3)}) rotate(${(tr.age * 160).toFixed(1)}deg)`;

    if (tr.age >= tr.dur) {
      this.transition = null;
      this.transitionEl.style.opacity = '0';
    }
  }

  stepFrame(dt, renderVisuals = true, transitionDt = null) {
    this.simTime += dt;
    if (this.tour.active) {
      this.tour.step(dt);
    }
    this._updateTransition(transitionDt !== null ? transitionDt : dt);
    this.activeScreen?.update?.(dt, this.simTime, !renderVisuals);
    if (renderVisuals) {
      this.renderVisuals();
    }
  }

  renderVisuals() {
    const vp = document.getElementById('viewport');
    const vw = (vp && vp.clientWidth) || window.innerWidth || 1920;
    const vh = (vp && vp.clientHeight) || window.innerHeight || 1080;
    if (vw !== this._lastVw || vh !== this._lastVh) {
      this._updateScale();
    }
    this.activeScreen?.update?.(0, this.simTime, false);
    const fxState = this.activeScreen?.getFxState ? this.activeScreen.getFxState() : {};
    this.backdrop.render(this.simTime, this.activeScreenName, fxState);
  }

  _startLoop() {
    this.lastRaf = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.exportMode) return;
      const rawDt = Math.max(0, (now - this.lastRaf) / 1000);
      this.lastRaf = now;
      const simDt = Math.min(0.1, rawDt);
      const transDt = Math.min(0.5, rawDt);
      this.stepFrame(simDt, true, transDt);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  /* ========================================================================
     Video Export Interface (docs/plan.md §6)
     ======================================================================== */
  _setupVideoExportApi() {
    const app = this;

    const resetTourToZero = () => {
      app.simTime = 0;
      app.exportCurTime = 0;
      app.transition = null;
      app.transitionEl.style.opacity = '0';
      app.tour.start();
    };

    window.videoExport = {
      runs: ['tour'],

      async begin(runName = 'tour', options = {}) {
        if (runName !== 'tour') {
          throw new Error(`Unknown videoExport run: ${runName}`);
        }
        const fps = Math.max(1, Number(options.fps) || 60);
        app.exportMode = true;
        app.exportFps = fps;
        audio.mutedByExport = true;
        document.body.classList.add('export-mode');
        app._updateScale();
        resetTourToZero();
        app.renderVisuals();

        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
        const frames = Math.round(TOUR_DURATION * fps);
        return { frames };
      },

      async frame(i) {
        if (!app.exportMode) {
          await this.begin('tour', { fps: 60 });
        }
        const targetTime = Math.max(0, Number(i) / app.exportFps);
        if (targetTime < app.exportCurTime - 1e-6) {
          resetTourToZero();
        }
        // Step simulation deterministically at fixed 1/60s sub-steps without redundant canvas paints
        let remaining = targetTime - app.exportCurTime;
        while (remaining > 1e-6) {
          const step = Math.min(FIXED_DT, remaining);
          app.stepFrame(step, false);
          app.exportCurTime += step;
          remaining -= step;
        }
        // Paint DOM + Canvas exactly once at exact targetTime
        app.renderVisuals();
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      },

      end() {
        app.exportMode = false;
        audio.mutedByExport = false;
        document.body.classList.remove('export-mode');
        app.tour.stop();
        app.transition = null;
        app.transitionEl.style.opacity = '0';
        app.resetGameState();
        app._updateScale();
        app.navigateImmediate('title');
        app.lastRaf = performance.now();
        app.syncQuickNav();
      },
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__floatingIslesApp = new FloatingIslesApp();
});
