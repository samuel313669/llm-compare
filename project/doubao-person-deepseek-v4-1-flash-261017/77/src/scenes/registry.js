// Scene registry. Worlds are wired in as their phase is completed; placeholders keep
// early phases runnable and deterministic.
import { WORLD_META } from '../worlds/meta.js';
import { buildPlaceholderScene } from '../stage.js';
import { introScene } from './intro.js';
import { outroScene } from './outro.js';

export const SCENES = {
  intro: introScene,
  outro: outroScene,
};

WORLD_META.forEach((meta, i) => {
  SCENES[`w${i}`] = buildPlaceholderScene(meta, i);
});