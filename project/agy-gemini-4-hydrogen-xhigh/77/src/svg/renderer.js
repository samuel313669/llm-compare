import { el, populateGlobalDefs, setAttrs } from './defs.js';
import { getSceneAt } from '../timeline.js';
import { createIntroScene } from './scenes/intro.js';
import { createOutroScene } from './scenes/outro.js';
import { createTransitionOverlay } from './scenes/transition.js';
import {
  createWorld01, createWorld02, createWorld03,
  createWorld04, createWorld05, createWorld06,
} from './scenes/worlds_01_06.js';
import {
  createWorld07, createWorld08, createWorld09,
  createWorld10, createWorld11, createWorld12,
} from './scenes/worlds_07_12.js';
import {
  createWorld13, createWorld14, createWorld15,
  createWorld16, createWorld17, createWorld18,
} from './scenes/worlds_13_18.js';
import {
  createWorld19, createWorld20, createWorld21, createWorld22,
} from './scenes/worlds_19_22.js';

const WORLD_FACTORIES = [
  createWorld01, createWorld02, createWorld03, createWorld04, createWorld05, createWorld06,
  createWorld07, createWorld08, createWorld09, createWorld10, createWorld11, createWorld12,
  createWorld13, createWorld14, createWorld15, createWorld16, createWorld17, createWorld18,
  createWorld19, createWorld20, createWorld21, createWorld22,
];

export function createSvgRenderer(svgElement) {
  const defs = el('defs');
  populateGlobalDefs(defs);

  const sceneLayer = el('g', { id: 'scene-layer' });
  const transitionOverlay = createTransitionOverlay();

  // Interactive bell Easter-egg visual chime ring (strictly hidden in export mode)
  const interactiveBellRing = el('g', { id: 'interactive-bell-ring', opacity: '0', 'pointer-events': 'none' }, [
    el('circle', { cx: '960', cy: '540', r: '60', fill: 'none', stroke: '#FFD166', 'stroke-width': '6' }),
    el('circle', { cx: '960', cy: '540', r: '95', fill: 'none', stroke: '#FF6B6B', 'stroke-width': '3' }),
  ]);

  svgElement.replaceChildren(defs, sceneLayer, transitionOverlay.root, interactiveBellRing);

  const cache = new Map();
  let activeKey = null;
  let activeScene = null;
  let bellPulseRemaining = 0;

  function getOrBuildScene(info) {
    if (cache.has(info.key)) {
      return cache.get(info.key);
    }
    let inst;
    if (info.kind === 'intro') {
      inst = createIntroScene();
    } else if (info.kind === 'outro') {
      inst = createOutroScene();
    } else {
      const factory = WORLD_FACTORIES[info.worldIndex];
      inst = factory();
    }
    cache.set(info.key, inst);
    return inst;
  }

  function renderAtTime(t, opts = {}) {
    const info = getSceneAt(t);
    if (info.key !== activeKey) {
      activeScene = getOrBuildScene(info);
      activeKey = info.key;
      sceneLayer.replaceChildren(activeScene.root);
    }

    activeScene.update(info.localT, info.beat, info);
    transitionOverlay.update(info.transition);

    if (opts.exportMode) {
      setAttrs(interactiveBellRing, { opacity: '0' });
    } else if (bellPulseRemaining > 0) {
      const p = 1 - bellPulseRemaining;
      const sc = 0.6 + p * 3.8;
      setAttrs(interactiveBellRing, {
        opacity: bellPulseRemaining.toFixed(2),
        transform: `translate(960, 540) scale(${sc.toFixed(2)}) translate(-960, -540)`,
      });
    } else {
      setAttrs(interactiveBellRing, { opacity: '0' });
    }

    return info;
  }

  function setBellPulse(amount) {
    bellPulseRemaining = Math.max(0, Math.min(1, amount));
  }

  return {
    renderAtTime,
    setBellPulse,
    clearCache() {
      cache.clear();
      activeKey = null;
      activeScene = null;
    },
  };
}
