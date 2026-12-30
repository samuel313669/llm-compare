import {
  TOTAL_DURATION, TRANSITION_HALF, locate, nearestBoundary, clamp,
} from './timeline.js';
import { easeInOutCubic, easeOutCubic } from './lib/anim.js';

const NS = 'http://www.w3.org/2000/svg';

function buildTransitionMarkup() {
  return `
  <defs>
    <clipPath id="tv-clip">
      <circle id="tv-circle" cx="960" cy="540" r="0"/>
    </clipPath>
    <radialGradient id="tv-seal-grad" cx="38%" cy="32%" r="80%">
      <stop offset="0" stop-color="#d9483b"/>
      <stop offset="0.55" stop-color="#b3261e"/>
      <stop offset="1" stop-color="#7d1612"/>
    </radialGradient>
  </defs>
  <g id="tv-layer" clip-path="url(#tv-clip)" style="display:none">
    <rect x="0" y="0" width="1920" height="1080" fill="#f3ebd7"/>
    <rect x="0" y="0" width="1920" height="1080" fill="none" stroke="#d9cba9" stroke-width="2"/>
    <path d="M0 0 L960 618 L1920 0" fill="none" stroke="#cdbc98" stroke-width="3"/>
    <path d="M0 1080 L960 618 L1920 1080" fill="none" stroke="#cdbc98" stroke-width="3"/>
    <path d="M0 0 L520 356 M1920 0 L1400 356 M0 1080 L520 724 M1920 1080 L1400 724"
          fill="none" stroke="#e0d4b9" stroke-width="2" stroke-dasharray="10 12"/>
    <g id="tv-seal" transform="translate(960 540)">
      <circle r="118" fill="rgba(0,0,0,0.14)" transform="translate(6 10)"/>
      <circle r="112" fill="url(#tv-seal-grad)" stroke="#6e1310" stroke-width="5"/>
      <circle r="94" fill="none" stroke="#f6d9c8" stroke-width="2.5" stroke-dasharray="3 7"/>
      <g id="tv-seal-inner">
        <path d="M-54 20 Q-30 44 0 44 Q30 44 54 20 Q36 28 22 22 Q0 36 -22 22 Q-36 28 -54 20 Z" fill="#f6d9c8"/>
        <path d="M-6 20 Q-4 -18 16 -34 Q22 -24 10 -8 Q24 -10 34 2 Q18 6 8 18 Z" fill="#f6d9c8"/>
        <circle cx="12" cy="-26" r="3.2" fill="#9b2119"/>
        <path d="M20 -26 L46 -19 L22 -16 Z" fill="#f6d9c8"/>
        <path d="M-26 -4 L26 -4" stroke="#f6d9c8" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 10"/>
      </g>
      <text y="84" text-anchor="middle" font-family="'Noto Serif SC','SimSun',serif" font-size="15"
            letter-spacing="5" fill="#f6d9c8">鹈鹕邮政</text>
      <text y="-80" text-anchor="middle" font-family="Georgia, serif" font-size="10"
            letter-spacing="4" fill="#f3c9b9">POSTE · 22</text>
    </g>
    <circle id="tv-ring" cx="960" cy="540" r="0" fill="none" stroke="#e6c36b" stroke-width="4" opacity="0.8"/>
  </g>`;
}

/**
 * Renders deterministic SVG scenes through the film timeline and drives the shared
 * strong-beat envelope-seal transition.
 */
export class FilmStage {
  constructor({ svg, sceneRoot, transitionRoot, registry }) {
    this.svg = svg;
    this.sceneRoot = sceneRoot;
    this.transitionRoot = transitionRoot;
    this.registry = registry;
    this.cache = new Map();
    this.currentKey = null;
    this.currentNode = null;
    this.currentUpdate = null;
    this.lastTime = -1;

    this.transitionRoot.innerHTML = buildTransitionMarkup();
    this.tvCircle = transitionRoot.querySelector('#tv-circle');
    this.tvLayer = transitionRoot.querySelector('#tv-layer');
    this.tvSeal = transitionRoot.querySelector('#tv-seal');
    this.tvSealInner = transitionRoot.querySelector('#tv-seal-inner');
    this.tvRing = transitionRoot.querySelector('#tv-ring');
  }

  _ensure(key) {
    if (this.cache.has(key)) return this.cache.get(key);
    const entry = this.registry[key];
    if (!entry) throw new Error(`Unknown scene key: ${key}`);
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('data-scene', key);
    const update = entry.build(g, { key });
    const item = { g, update: typeof update === 'function' ? update : update.update };
    this.cache.set(key, item);
    return item;
  }

  _updateTransition(time) {
    const nb = nearestBoundary(time);
    if (nb.abs >= TRANSITION_HALF) {
      if (this.tvLayer.style.display !== 'none') {
        this.tvLayer.style.display = 'none';
        this.tvCircle.setAttribute('r', '0');
      }
      return;
    }
    const p = clamp(1 - nb.abs / TRANSITION_HALF, 0, 1);
    // Radius eases so the wipe lands firmly on the downbeat.
    const grow = easeInOutCubic(clamp(p * 0.96 + 0.04));
    const r = 1135 * grow;
    this.tvLayer.style.display = '';
    this.tvCircle.setAttribute('r', r.toFixed(2));
    const sealScale = 0.55 + 0.45 * easeOutCubic(clamp((p - 0.25) / 0.75));
    const sealRot = (time - nb.boundary) * 28;
    this.tvSeal.setAttribute('transform', `translate(960 540) scale(${sealScale.toFixed(3)}) rotate(${sealRot.toFixed(2)})`);
    const innerRot = Math.sin(time * 3.1) * 2.4;
    this.tvSealInner.setAttribute('transform', `rotate(${innerRot.toFixed(2)})`);
    this.tvRing.setAttribute('r', (160 + 960 * p).toFixed(1));
    this.tvRing.setAttribute('opacity', (0.85 * p).toFixed(3));
  }

  /** Render the film at global time t (seconds). Pure function of t. */
  renderAt(t) {
    const time = clamp(Number.isFinite(t) ? t : 0, 0, TOTAL_DURATION);
    const loc = locate(time);
    const item = this._ensure(loc.key);

    if (this.currentKey !== loc.key) {
      if (this.currentNode && this.currentNode.parentNode === this.sceneRoot) {
        this.sceneRoot.removeChild(this.currentNode);
      }
      this.sceneRoot.appendChild(item.g);
      this.currentKey = loc.key;
      this.currentNode = item.g;
      this.currentUpdate = item.update;
    }

    item.update(loc.local, loc);
    this._updateTransition(time);
    this.lastTime = time;
    return loc;
  }
}

export function buildPlaceholderScene(meta, index) {
  return {
    build(root) {
      root.innerHTML = `
        <rect x="0" y="0" width="1920" height="1080" fill="${meta.uiColor}"/>
        <rect x="60" y="60" width="1800" height="960" fill="none" stroke="#fff" stroke-width="4" opacity=".5"/>
        <text x="960" y="490" text-anchor="middle" font-size="72" font-family="'Noto Serif SC',serif" fill="#fff">${String(index + 1).padStart(2, '0')} · ${meta.zh}</text>
        <text x="960" y="570" text-anchor="middle" font-size="36" font-family="Georgia,serif" fill="#fff">${meta.en}</text>
        <text data-role="placeholder-time" x="960" y="650" text-anchor="middle" font-size="28" font-family="Consolas,monospace" fill="#fff"></text>`;
      const timeEl = root.querySelector('[data-role="placeholder-time"]');
      return (local) => {
        timeEl.textContent = `local ${local.toFixed(2)}s`;
      };
    },
  };
}