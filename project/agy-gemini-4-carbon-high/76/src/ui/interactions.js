/**
 * Direct-Manipulation Experiential Interactions & Keyboard Controller (§3.5).
 * Supports interruptible spring-damped gestures, cross-chapter state persistence,
 * and accessible keyboard operation with clear focus-visible affordances.
 */

import { clamp } from '../core/math.js';
import { CHAPTERS } from '../core/timeline.js';
import { MOTIF_NAMES } from '../core/state.js';

export class ExperientialInteractions {
  constructor(stageEl, state, soundscape) {
    this.stageEl = stageEl;
    this.state = state;
    this.soundscape = soundscape;

    this.btnExplode = document.getElementById('btn-explode');
    this.btnSection = document.getElementById('btn-section');
    this.btnTide = document.getElementById('btn-tide');
    this.btnMotif = document.getElementById('btn-motif');
    this.btnAudio = document.getElementById('btn-audio');
    this.toolbarEl = document.getElementById('tactile-toolbar');

    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.dragDistance = 0;

    this.bindEvents();
    this.syncToolbarLabels();
  }

  bindEvents() {
    const state = this.state;

    // Interrupt programmatic navigation glide immediately on manual scroll input
    window.addEventListener('wheel', () => state.interruptNavGlide(), { passive: true });
    window.addEventListener('touchstart', () => state.interruptNavGlide(), { passive: true });

    // Pointer gestures on the visual stage
    this.stageEl.addEventListener('pointerdown', (e) => {
      if (state.exportMode || e.button !== 0) return;
      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.dragDistance = 0;
      state.pointerActive = true;
      this.updatePointerNormalized(e.clientX, e.clientY);
      try {
        this.stageEl.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    window.addEventListener('pointermove', (e) => {
      if (state.exportMode) return;
      state.pointerActive = true;
      this.updatePointerNormalized(e.clientX, e.clientY);

      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.dragDistance += Math.hypot(dx, dy);

      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);

      if (state.sectionActive || e.shiftKey) {
        // Horizontal drag sweeps the solid 3D cross-section plane across the B200 package!
        state.nudgeSectionSlice((dx / vw) * 2.6);
      } else {
        // Orbit & tilt the 3D sculpture with spring-damped inertia
        const nextYaw = clamp(state.dragOrbitYaw.target - (dx / vw) * 2.2, -1.15, 1.15);
        const nextPitch = clamp(state.dragOrbitPitch.target + (dy / vh) * 1.4, -0.45, 0.55);
        state.dragOrbitYaw.setTarget(nextYaw);
        state.dragOrbitPitch.setTarget(nextPitch);
      }
      this.syncToolbarLabels();
    });

    const endDrag = (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      try {
        this.stageEl.releasePointerCapture(e.pointerId);
      } catch (_) {}

      // If pointer barely moved, treat as an experiential tap/click on the artwork!
      if (this.dragDistance < 6 && !state.exportMode) {
        this.handleStageClick();
      }
    };

    this.stageEl.addEventListener('pointerup', endDrag);
    this.stageEl.addEventListener('pointercancel', endDrag);

    // Tactile Accessible Buttons
    if (this.btnExplode) {
      this.btnExplode.addEventListener('click', () => {
        state.toggleExplode();
        this.chime(587.33);
        this.syncToolbarLabels();
      });
    }

    if (this.btnSection) {
      this.btnSection.addEventListener('click', () => {
        state.toggleSectionSlice();
        this.chime(659.25);
        this.syncToolbarLabels();
      });
    }

    if (this.btnTide) {
      this.btnTide.addEventListener('click', () => {
        state.cycleTideMode();
        this.chime(state.userTideMode === 'flood' ? 783.99 : 392.0);
        this.syncToolbarLabels();
      });
    }

    if (this.btnMotif) {
      this.btnMotif.addEventListener('click', () => {
        state.toggleLoupeOrMotif(state.activeChapter);
        this.chime(880.0);
        this.syncToolbarLabels();
      });
    }

    if (this.btnAudio) {
      this.btnAudio.addEventListener('click', () => {
        if (this.soundscape) {
          state.audioEnabled = this.soundscape.toggle();
          this.syncToolbarLabels();
        }
      });
    }

    // Keyboard operation (§3.5)
    window.addEventListener('keydown', (e) => {
      if (state.exportMode || e.ctrlKey || e.metaKey || e.altKey) return;

      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
        state.interruptNavGlide();
      }

      // Number keys 1..8 glide smoothly to chapters I..VIII
      if (e.key >= '1' && e.key <= '8') {
        const idx = Number(e.key) - 1;
        if (CHAPTERS[idx]) {
          state.startNavGlide(CHAPTERS[idx].anchor);
          this.chime(440 + idx * 45);
        }
        return;
      }

      const k = e.key.toLowerCase();
      if (k === 'e') {
        state.toggleExplode();
        this.chime(587.33);
        this.syncToolbarLabels();
      } else if (k === 'c') {
        state.toggleSectionSlice();
        this.chime(659.25);
        this.syncToolbarLabels();
      } else if (e.key === '[') {
        state.nudgeSectionSlice(-0.12);
        this.syncToolbarLabels();
      } else if (e.key === ']') {
        state.nudgeSectionSlice(0.12);
        this.syncToolbarLabels();
      } else if (k === 'f') {
        state.cycleTideMode();
        this.chime(state.userTideMode === 'flood' ? 783.99 : 392.0);
        this.syncToolbarLabels();
      } else if (k === 'l') {
        state.toggleLoupeOrMotif(state.activeChapter);
        this.chime(880.0);
        this.syncToolbarLabels();
      } else if (k === 'm') {
        if (this.soundscape) {
          state.audioEnabled = this.soundscape.toggle();
          this.syncToolbarLabels();
        }
      } else if (e.key === 'ArrowLeft' && (state.activeChapter === 4 || state.userLoupePinned)) {
        state.loupeNormX.setTarget(clamp(state.loupeNormX.target - 0.06, 0.1, 0.9));
      } else if (e.key === 'ArrowRight' && (state.activeChapter === 4 || state.userLoupePinned)) {
        state.loupeNormX.setTarget(clamp(state.loupeNormX.target + 0.06, 0.1, 0.9));
      }
    });
  }

  updatePointerNormalized(clientX, clientY) {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const nx = (clientX / vw) * 2 - 1;
    const ny = 1 - (clientY / vh) * 2;
    this.state.pointerNdcX.setTarget(clamp(nx, -1, 1));
    this.state.pointerNdcY.setTarget(clamp(ny, -1, 1));
    this.state.loupeNormX.setTarget(clamp(clientX / vw, 0.08, 0.92));
    this.state.loupeNormY.setTarget(clamp(clientY / vh, 0.08, 0.92));
  }

  handleStageClick() {
    const ch = this.state.activeChapter;
    if (ch === 0 || ch === 1 || ch === 7) {
      this.state.toggleExplode();
      this.chime(587.33);
    } else if (ch === 2 || ch === 3) {
      this.state.cycleTideMode();
      this.chime(this.state.userTideMode === 'flood' ? 783.99 : 392.0);
    } else if (ch === 4) {
      this.state.toggleLoupeOrMotif(4);
      this.chime(740.0);
    } else if (ch === 5) {
      this.state.cycleMotif();
      this.chime(880.0);
    } else {
      this.state.dragOrbitYaw.setTarget(clamp(-this.state.dragOrbitYaw.target + 0.35, -0.9, 0.9));
      this.chime(523.25);
    }
    this.syncToolbarLabels();
  }

  chime(freq) {
    if (this.soundscape) {
      this.soundscape.triggerChime(freq, 0.06);
    }
  }

  syncToolbarLabels() {
    const s = this.state;
    if (this.btnExplode) {
      const exploded = s.userExplodeChoice !== null && s.userExplodeChoice > 0.4;
      this.btnExplode.setAttribute('aria-pressed', String(exploded));
      this.btnExplode.querySelector('.tool-label').textContent = exploded ? '合拢封装' : '拆解层叠';
    }
    if (this.btnSection) {
      this.btnSection.setAttribute('aria-pressed', String(s.sectionActive));
      this.btnSection.querySelector('.tool-label').textContent = s.sectionActive ? '移开剖面' : '实心剖切';
    }
    if (this.btnTide) {
      const isManual = s.userTideMode !== null;
      this.btnTide.setAttribute('aria-pressed', String(isManual));
      const label = s.userTideMode === 'flood'
        ? '洪流满载'
        : s.userTideMode === 'starve'
          ? '断流待哺'
          : '显存潮汐';
      this.btnTide.querySelector('.tool-label').textContent = label;
    }
    if (this.btnMotif) {
      const active = s.userLoupePinned || s.activeChapter === 5;
      this.btnMotif.setAttribute('aria-pressed', String(s.userLoupePinned));
      const motifTitle = MOTIF_NAMES[s.motifIndex];
      this.btnMotif.querySelector('.tool-label').textContent =
        s.activeChapter === 4 || s.userLoupePinned ? '微缩透镜' : `意象·${motifTitle}`;
      if (active) this.btnMotif.dataset.motif = motifTitle;
    }
    if (this.btnAudio) {
      this.btnAudio.setAttribute('aria-pressed', String(s.audioEnabled));
      this.btnAudio.querySelector('.tool-label').textContent = s.audioEnabled ? '声景已启' : '硅晶声景';
    }
  }

  updateVisibilityForEnding(progress) {
    if (!this.toolbarEl) return;
    // Gently dim peripheral toolbar at final resting frame (p > 0.97) so the B200 frame breathes cleanly
    const fade = progress > 0.97 ? Math.max(0.28, 1 - (progress - 0.97) * 20) : 1;
    this.toolbarEl.style.opacity = fade.toFixed(3);
  }
}
