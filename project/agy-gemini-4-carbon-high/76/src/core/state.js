/**
 * Persistent application & experiential interaction state.
 * Uses second-order damped springs so any new user gesture interrupts ongoing
 * motion smoothly from current position & velocity, and preserves choices across chapters.
 */

import { SpringValue, clamp } from './math.js';

export const MOTIF_NAMES = ['星璇晶格', '汉字「光」', '飞羽棱镜'];

export class ExperienceState {
  constructor() {
    // Scroll state (0..1 normalized across total scrollable height)
    this.rawScroll = 0;
    this.smoothScroll = new SpringValue(0, 140, 24);
    this.scrollVelocity = 0;

    // Programmatic smooth navigation glide (interruptible immediately by wheel/key/drag)
    this.navGlideActive = false;
    this.navGlideTarget = 0;

    // Persistent user experiential choices (§3.5)
    // 1. Package structural peel / explode override: null = follow chapter choreography, number 0..1 = user choice
    this.userExplodeChoice = null;
    this.explodeOffsetSpring = new SpringValue(0, 130, 20);

    // 2. Solid 3D cross-section plane position (-1.2 = inactive/outside, -0.85..+0.85 = active cut across silicon)
    this.sectionActive = false;
    this.sectionTargetPos = 1.65;
    this.sectionPosSpring = new SpringValue(1.65, 145, 22);

    // 3. HBM Bandwidth Tide Gate choice: null = auto story contrast, 'flood' = full load, 'starve' = dark wait
    this.userTideMode = null;
    this.tideBiasSpring = new SpringValue(0, 110, 19);

    // 4. Precision Microscaling Loupe (active in Ch V or toggled anytime via [L])
    this.userLoupePinned = false;
    this.loupeBoostSpring = new SpringValue(0, 160, 22);
    this.loupeNormX = new SpringValue(0.54, 180, 24);
    this.loupeNormY = new SpringValue(0.48, 180, 24);

    // 5. Inference motif index (0, 1, 2) & Tensor Loom pluck shockwave
    this.motifIndex = 1; // Default to calligraphic '光' glyph
    this.loomPluckSpring = new SpringValue(0, 210, 14);

    // 6. Interactive camera orbit nudge & magnetic cursor grazing light
    this.dragOrbitYaw = new SpringValue(0, 120, 18);
    this.dragOrbitPitch = new SpringValue(0, 120, 18);
    this.pointerNdcX = new SpringValue(0.15, 140, 22);
    this.pointerNdcY = new SpringValue(0.12, 140, 22);
    this.pointerActive = false;

    // 7. Audio state
    this.audioEnabled = false;

    // 8. Deterministic Video Export lock
    this.exportMode = false;
    this.exportTime = 0;
    this.exportScroll = 0;

    // Active chapter index (0..7)
    this.activeChapter = 0;
    this.hasInteracted = false;
  }

  interruptNavGlide() {
    this.navGlideActive = false;
  }

  startNavGlide(targetProgress) {
    this.navGlideActive = true;
    this.navGlideTarget = clamp(targetProgress, 0, 1);
  }

  toggleExplode() {
    this.hasInteracted = true;
    if (this.userExplodeChoice === null) {
      this.userExplodeChoice = 0.92;
    } else if (this.userExplodeChoice > 0.45) {
      this.userExplodeChoice = 0.0;
    } else {
      this.userExplodeChoice = null;
    }
  }

  toggleSectionSlice() {
    this.hasInteracted = true;
    this.sectionActive = !this.sectionActive;
    this.sectionTargetPos = this.sectionActive ? 0.08 : 1.65;
    this.sectionPosSpring.setTarget(this.sectionTargetPos);
  }

  nudgeSectionSlice(delta) {
    this.hasInteracted = true;
    this.sectionActive = true;
    this.sectionTargetPos = clamp(
      (this.sectionTargetPos > 1.2 ? 0.15 : this.sectionTargetPos) + delta,
      -0.95,
      0.95
    );
    this.sectionPosSpring.setTarget(this.sectionTargetPos);
  }

  cycleTideMode() {
    this.hasInteracted = true;
    if (this.userTideMode === null || this.userTideMode === 'starve') {
      this.userTideMode = 'flood';
      this.tideBiasSpring.setTarget(1.0);
    } else if (this.userTideMode === 'flood') {
      this.userTideMode = 'starve';
      this.tideBiasSpring.setTarget(-1.0);
    }
  }

  resetTideAuto() {
    this.userTideMode = null;
    this.tideBiasSpring.setTarget(0);
  }

  toggleLoupeOrMotif(currentChapter) {
    this.hasInteracted = true;
    if (currentChapter === 4) {
      this.userLoupePinned = !this.userLoupePinned;
      this.loupeBoostSpring.setTarget(this.userLoupePinned ? 1 : 0);
    } else if (currentChapter === 5) {
      this.cycleMotif();
    } else {
      this.userLoupePinned = !this.userLoupePinned;
      this.loupeBoostSpring.setTarget(this.userLoupePinned ? 1 : 0);
      this.cycleMotif();
    }
  }

  cycleMotif() {
    this.hasInteracted = true;
    this.motifIndex = (this.motifIndex + 1) % MOTIF_NAMES.length;
    this.loomPluckSpring.snap(1.0);
    this.loomPluckSpring.setTarget(0.0);
  }

  pluckLoom(strength = 0.85) {
    this.hasInteracted = true;
    this.loomPluckSpring.value = Math.min(1.3, this.loomPluckSpring.value + strength);
    this.loomPluckSpring.setTarget(0.0);
  }

  step(dt, currentRawScroll) {
    if (this.exportMode) {
      return;
    }
    this.rawScroll = clamp(currentRawScroll, 0, 1);

    if (this.navGlideActive) {
      const diff = this.navGlideTarget - this.rawScroll;
      if (Math.abs(diff) < 0.0008) {
        this.navGlideActive = false;
        window.scrollTo(0, this.navGlideTarget * Math.max(1, document.documentElement.scrollHeight - window.innerHeight));
        this.rawScroll = this.navGlideTarget;
      } else {
        const stepFrac = diff * Math.min(1, dt * 6.5);
        const nextScroll = clamp(this.rawScroll + stepFrac, 0, 1);
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo(0, nextScroll * maxScroll);
        this.rawScroll = nextScroll;
      }
    }

    const prevSmooth = this.smoothScroll.value;
    this.smoothScroll.setTarget(this.rawScroll);
    this.smoothScroll.step(dt);
    this.scrollVelocity = dt > 1e-5 ? (this.smoothScroll.value - prevSmooth) / dt : 0;

    if (this.userExplodeChoice !== null) {
      this.explodeOffsetSpring.setTarget(this.userExplodeChoice);
    } else {
      this.explodeOffsetSpring.setTarget(0);
    }
    this.explodeOffsetSpring.step(dt);
    this.sectionPosSpring.step(dt);
    this.tideBiasSpring.step(dt);
    this.loupeBoostSpring.step(dt);
    this.loupeNormX.step(dt);
    this.loupeNormY.step(dt);
    this.loomPluckSpring.step(dt);
    this.dragOrbitYaw.step(dt);
    this.dragOrbitPitch.step(dt);
    this.pointerNdcX.step(dt);
    this.pointerNdcY.step(dt);
  }
}
