/**
 * Master SVG Stage Compositor
 *
 * Pure deterministic rendering at any time `t ∈ [0, 149]`:
 * - Static <defs> are mounted once for blazing 60fps performance up to 3840×2160.
 * - Routes each segment to its dedicated SVG scene module.
 * - Applies the unified Diagonal Postal-Envelope Fold Transition centered
 *   strictly on every musical downbeat (every 6.0s world boundary + Intro/Outro).
 */

import { getTimelineState, WORLDS, BEAT_SEC } from './timeline.js';
import { buildMasterDefs } from './svgDefs.js';
import { buildFoldTransition } from './motifs.js';
import { renderIntro } from '../scenes/intro.js';
import { renderOutro } from '../scenes/outro.js';
import {
  renderW01Collage,
  renderW02Railway,
  renderW03Fantasy,
  renderW04Campus,
  renderW05Galgame,
} from '../scenes/worldsA.js';
import {
  renderW06Chibi,
  renderW07Idol,
  renderW08RubberHose,
  renderW09Anime,
  renderW10Occult,
  renderW11Industrial,
} from '../scenes/worldsB.js';
import {
  renderW12Blueprint,
  renderW13Ink,
  renderW14Ukiyoe,
  renderW15PaperCut,
  renderW16Impressionism,
  renderW17PopArt,
} from '../scenes/worldsC.js';
import {
  renderW18Graffiti,
  renderW19Pixel,
  renderW20Cyberpunk,
  renderW21Vaporwave,
  renderW22Glitch,
} from '../scenes/worldsD.js';

const WORLD_RENDERERS = [
  renderW01Collage,
  renderW02Railway,
  renderW03Fantasy,
  renderW04Campus,
  renderW05Galgame,
  renderW06Chibi,
  renderW07Idol,
  renderW08RubberHose,
  renderW09Anime,
  renderW10Occult,
  renderW11Industrial,
  renderW12Blueprint,
  renderW13Ink,
  renderW14Ukiyoe,
  renderW15PaperCut,
  renderW16Impressionism,
  renderW17PopArt,
  renderW18Graffiti,
  renderW19Pixel,
  renderW20Cyberpunk,
  renderW21Vaporwave,
  renderW22Glitch,
];

function makeSegCtx(seg, t) {
  const u = Math.max(0, Math.min(seg.duration, t - seg.start));
  const p = seg.duration > 0 ? u / seg.duration : 0;
  const globalBeat = t / BEAT_SEC;
  const localBeat = u / BEAT_SEC;
  const bar = Math.floor(localBeat / 4);
  const beatInBar = localBeat % 4;
  const beatFrac = localBeat % 1;
  return {
    t,
    seg,
    u,
    p,
    globalBeat,
    localBeat,
    bar,
    beatInBar,
    beatFrac,
    beatPulse: Math.exp(-5.5 * beatFrac),
    strongPulse: Math.exp(-4.0 * beatInBar),
  };
}

function renderSegmentMarkup(seg, t) {
  const ctx = makeSegCtx(seg, t);
  if (seg.type === 'intro') return renderIntro(ctx);
  if (seg.type === 'outro') return renderOutro(ctx);
  const fn = WORLD_RENDERERS[seg.worldIndex];
  const world = WORLDS[seg.worldIndex];
  return fn ? fn(ctx, world) : '';
}

export class FilmRenderer {
  constructor(svgEl) {
    this.svg = svgEl;
    this.svg.setAttribute('viewBox', '0 0 1920 1080');
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    // Mount static master <defs> + persistent 3-layer compositor once
    this.svg.innerHTML = `
      <defs id="master-defs">${buildMasterDefs()}</defs>
      <defs id="trans-defs"></defs>
      <g id="layer-base"></g>
      <g id="layer-incoming"></g>
      <g id="layer-fx"></g>
    `;

    this.transDefs = this.svg.querySelector('#trans-defs');
    this.layerBase = this.svg.querySelector('#layer-base');
    this.layerIncoming = this.svg.querySelector('#layer-incoming');
    this.layerFx = this.svg.querySelector('#layer-fx');
    this.lastT = -1;
    this.interactiveBellRing = null; // { startMs, accent }
  }

  /** Trigger visual bell wave ripple in interactive playback mode (ignored in export mode) */
  triggerVisualBell(accent = '#E5B952') {
    this.interactiveBellRing = { startMs: performance.now(), accent };
  }

  /** Deterministically render the exact film frame at time `t` (seconds) */
  render(t, { exportMode = false } = {}) {
    const state = getTimelineState(t);
    this.lastT = state.t;

    if (state.transition) {
      const tr = state.transition;
      const { clipPathDef, creaseOverlay } = buildFoldTransition(
        tr.progress,
        tr.fromSeg.accent,
        tr.toSeg.accent
      );
      this.transDefs.innerHTML = clipPathDef;
      this.layerBase.innerHTML = renderSegmentMarkup(tr.fromSeg, state.t);
      this.layerIncoming.setAttribute('clip-path', 'url(#clip-fold-wipe)');
      this.layerIncoming.innerHTML = renderSegmentMarkup(tr.toSeg, state.t);
      this.layerFx.innerHTML = creaseOverlay;
    } else {
      if (this.transDefs.innerHTML) this.transDefs.innerHTML = '';
      if (this.layerIncoming.innerHTML) {
        this.layerIncoming.removeAttribute('clip-path');
        this.layerIncoming.innerHTML = '';
      }
      this.layerBase.innerHTML = renderSegmentMarkup(state.seg, state.t);

      // Optional subtle interactive bell visual ripple (strictly disabled in export mode)
      if (!exportMode && this.interactiveBellRing) {
        const elapsed = (performance.now() - this.interactiveBellRing.startMs) / 1000;
        if (elapsed < 0.7) {
          const p = elapsed / 0.7;
          const r = 35 + p * 260;
          const op = (1 - p) * 0.75;
          this.layerFx.innerHTML = `
            <g pointer-events="none">
              <circle cx="960" cy="540" r="${r.toFixed(1)}" fill="none" stroke="${this.interactiveBellRing.accent}" stroke-width="5" opacity="${op.toFixed(2)}"/>
              <circle cx="960" cy="540" r="${(r * 0.65).toFixed(1)}" fill="none" stroke="#FFFFFF" stroke-width="3" opacity="${(op * 0.85).toFixed(2)}"/>
            </g>
          `;
        } else {
          this.interactiveBellRing = null;
          this.layerFx.innerHTML = '';
        }
      } else if (this.layerFx.innerHTML) {
        this.layerFx.innerHTML = '';
      }
    }

    return state;
  }
}
