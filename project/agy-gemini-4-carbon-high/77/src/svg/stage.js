// Master 16:9 Pure SVG Stage Orchestrator & Unified Strong-Beat Postal Transition
import {
  clamp,
  easeInOutCubic,
  getSegmentAtTime,
  getTransitionAtTime,
  f1,
} from '../data/timeline.js';
import { buildMasterDefs } from './defs.js';
import { renderIntro, renderOutro } from '../worlds/introOutro.js';
import {
  renderWorld01,
  renderWorld02,
  renderWorld03,
  renderWorld04,
  renderWorld05,
  renderWorld06,
} from '../worlds/worlds01to06.js';
import {
  renderWorld07,
  renderWorld08,
  renderWorld09,
  renderWorld10,
  renderWorld11,
  renderWorld12,
} from '../worlds/worlds07to12.js';
import {
  renderWorld13,
  renderWorld14,
  renderWorld15,
  renderWorld16,
  renderWorld17,
} from '../worlds/worlds13to17.js';
import {
  renderWorld18,
  renderWorld19,
  renderWorld20,
  renderWorld21,
  renderWorld22,
} from '../worlds/worlds18to22.js';

const WORLD_RENDERERS = [
  null,
  renderWorld01,
  renderWorld02,
  renderWorld03,
  renderWorld04,
  renderWorld05,
  renderWorld06,
  renderWorld07,
  renderWorld08,
  renderWorld09,
  renderWorld10,
  renderWorld11,
  renderWorld12,
  renderWorld13,
  renderWorld14,
  renderWorld15,
  renderWorld16,
  renderWorld17,
  renderWorld18,
  renderWorld19,
  renderWorld20,
  renderWorld21,
  renderWorld22,
];

export function renderSegmentMarkup(seg, u) {
  const localU = clamp(u, 0, seg.duration);
  if (seg.type === 'intro') {
    return renderIntro(localU);
  }
  if (seg.type === 'outro') {
    return renderOutro(localU);
  }
  const fn = WORLD_RENDERERS[seg.index];
  return fn ? fn(localU) : '';
}

export class FilmStage {
  constructor(svgElement) {
    this.svg = svgElement;
    this.svg.setAttribute('viewBox', '0 0 1920 1080');
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.svg.innerHTML = `
      <defs id="master-defs">${buildMasterDefs()}</defs>
      <g id="layer-primary"></g>
      <g id="layer-incoming" clip-path="url(#postal-wipe-clip)"></g>
      <g id="layer-transition-fx" pointer-events="none"></g>
    `;
    this.layerPrimary = this.svg.querySelector('#layer-primary');
    this.layerIncoming = this.svg.querySelector('#layer-incoming');
    this.layerFx = this.svg.querySelector('#layer-transition-fx');
    this.wipePath = this.svg.querySelector('#postal-wipe-path');
    this.wasTransitioning = false;
  }

  /**
   * Pure deterministic render at exact timestamp t in [0, 149.0].
   * Same timestamp ALWAYS produces the exact same SVG DOM state.
   */
  renderAtTime(t) {
    const tr = getTransitionAtTime(t);
    if (!tr.active) {
      const { seg, u } = getSegmentAtTime(t);
      this.layerPrimary.innerHTML = renderSegmentMarkup(seg, u);
      if (this.wasTransitioning) {
        this.layerIncoming.innerHTML = '';
        this.layerFx.innerHTML = '';
        this.wasTransitioning = false;
      }
      return seg;
    }

    // Unified Strong-Beat Postal Envelope Perforated Wipe Transition!
    // Sweeps from left to right across 1920x1080, passing center x = 960 right ON the strong downbeat!
    this.wasTransitioning = true;
    this.layerPrimary.innerHTML = renderSegmentMarkup(tr.fromSeg, tr.fromU);
    this.layerIncoming.innerHTML = renderSegmentMarkup(tr.toSeg, tr.toU);

    const easeP = easeInOutCubic(tr.progress);
    const slant = 240; // Crisp 12.5-degree airmail envelope flap slant
    const leadX = -slant + easeP * (1920 + slant * 2);
    const topX = leadX;
    const botX = leadX - slant;

    this.wipePath.setAttribute(
      'd',
      `M -20,0 L ${f1(topX)},0 L ${f1(botX)},1080 L -20,1080 Z`
    );

    // Draw perforated postage-stamp teeth & airmail ribbon right along the moving seam,
    // pulsing brightly on the exact strong downbeat (tr.beatFlash)!
    let teeth = '';
    const dx = botX - topX;
    const dy = 1080;
    for (let k = 0; k <= 14; k++) {
      const f = k / 14;
      const cx = topX + dx * f;
      const cy = dy * f;
      teeth += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="15" fill="#fbf8f1" stroke="#23201d" stroke-width="3" />`;
    }

    const midX = (topX + botX) * 0.5;
    this.layerFx.innerHTML = `
      <g>
        <polygon points="${f1(topX - 18)},0 ${f1(topX + 18)},0 ${f1(botX + 18)},1080 ${f1(botX - 18)},1080"
                 fill="url(#pat-airmail)" stroke="#1d1a17" stroke-width="4" />
        ${teeth}
        <!-- Strong-Beat Postmark Emblem Ring Flash Right on Beat 1! -->
        ${
          tr.beatFlash > 0.04
            ? `<g transform="translate(${f1(midX)}, 540) scale(${f1(0.85 + tr.beatFlash * 0.35)})" opacity="${f1(tr.beatFlash * 0.92)}">
                 <circle cx="0" cy="0" r="64" fill="#fbf8f1" stroke="#d93829" stroke-width="5" />
                 <circle cx="0" cy="0" r="52" fill="none" stroke="#1f4e8c" stroke-width="2" stroke-dasharray="8 5" />
                 <text x="0" y="9" text-anchor="middle" font-size="26" font-weight="900" fill="#1d1a17" font-family="serif">
                   ${tr.toSeg.type === 'world' ? `NO.${String(tr.toSeg.index).padStart(2, '0')}` : '送达'}
                 </text>
               </g>`
            : ''
        }
      </g>`;

    return tr.progress >= 0.5 ? tr.toSeg : tr.fromSeg;
  }
}
