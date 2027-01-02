// World assembly: builds every section and exposes a single deterministic setTime(t).
import * as THREE from 'three';
import { createSky } from './sky.js';
import { createClouds } from './clouds.js';

export function buildWorld({ scene, renderer, materials, textures, quality }) {
  const world = {
    scene,
    sections: {},
    updaters: [],
  };

  // ---- sky, lights, clouds
  const sky = createSky({ scene, renderer, textures, quality });
  world.sky = sky;
  world.sections.sky = true;
  world.updaters.push(sky.update);

  const clouds = createClouds({ scene, textures, quality });
  world.clouds = clouds;
  world.sections.clouds = true;
  world.updaters.push(clouds.update);

  let exportMode = false;
  world.setExportMode = (on) => {
    exportMode = on;
  };
  world.isExportMode = () => exportMode;

  let currentT = 0;
  world.setTime = (t) => {
    currentT = t;
    world.time = t;
    for (let i = 0; i < world.updaters.length; i++) world.updaters[i](t);
  };
  world.addUpdater = (fn) => {
    world.updaters.push(fn);
    return fn;
  };

  world.sectionNames = () => Object.keys(world.sections).filter((k) => world.sections[k]);
  world.debugInfo = () => ({
    time: currentT,
    sections: world.sectionNames(),
    updaters: world.updaters.length,
  });

  world.setTime(0);
  return world;
}