import * as THREE from 'three';
import { LIGHTING_PRESETS } from '../config.js';

function _light_clonePresetState(preset) {
  return {
    skyZenith: new THREE.Color(preset.skyZenith),
    skyMid: new THREE.Color(preset.skyMid),
    skyHorizon: new THREE.Color(preset.skyHorizon),
    skyGlow: new THREE.Color(preset.skyGlow),
    sunDirection: new THREE.Vector3(...preset.sunDirection).normalize(),
    sunColor: new THREE.Color(preset.sunColor),
    sunIntensity: preset.sunIntensity,
    sunDiscColor: new THREE.Color(preset.sunDiscColor),
    hemiSky: new THREE.Color(preset.hemiSky),
    hemiGround: new THREE.Color(preset.hemiGround),
    hemiIntensity: preset.hemiIntensity,
    ambientColor: new THREE.Color(preset.ambientColor),
    ambientIntensity: preset.ambientIntensity,
    fillColor: new THREE.Color(preset.fillColor),
    fillIntensity: preset.fillIntensity,
    fogColor: new THREE.Color(preset.fogColor),
    baseFogDensity: preset.baseFogDensity,
    fogLayerColor: new THREE.Color(preset.fogLayerColor),
    fogLayerOpacity: preset.fogLayerOpacity,
    waterDeep: new THREE.Color(preset.waterDeep),
    waterShallow: new THREE.Color(preset.waterShallow),
    waterSunColor: new THREE.Color(preset.waterSunColor),
    waterSunStrength: preset.waterSunStrength,
    starIntensity: preset.starIntensity,
    bridgeLightsIntensity: preset.bridgeLightsIntensity,
    trafficGlowScale: preset.trafficGlowScale,
    cityGlow: preset.cityGlow,
    exposure: preset.exposure,
    bloomStrength: preset.bloomStrength,
    bloomThreshold: preset.bloomThreshold,
    bloomRadius: preset.bloomRadius,
  };
}

/**
 * Smoothly blends scene lights, sky, bay ocean shader, marine fog layers,
 * bridge architectural illumination, traffic glow, and UnrealBloomPass across
 * Golden Sunset, Morning Mist, and Starry Night presets.
 */
export function createLightingController(core, state, modules) {
  let targetMoodId = state.mood in LIGHTING_PRESETS ? state.mood : 'sunset';
  let targetFogMultiplier = state.fogMultiplier;

  const current = _light_clonePresetState(LIGHTING_PRESETS[targetMoodId]);
  let target = _light_clonePresetState(LIGHTING_PRESETS[targetMoodId]);
  let currentFogMultiplier = targetFogMultiplier;

  const _sunPosVec = new THREE.Vector3();

  function _applyToScene() {
    const { scene, renderer, bloomPass, lights } = core;
    const { sunLight, hemiLight, ambientLight, fillLight } = lights;

    // 1. Directional Sun / Moon light + opposite-side atmospheric fill light
    _sunPosVec.copy(current.sunDirection).multiplyScalar(920);
    sunLight.position.copy(_sunPosVec);
    sunLight.color.copy(current.sunColor);
    sunLight.intensity = current.sunIntensity;

    fillLight.position.set(
      -current.sunDirection.x * 640,
      360,
      -current.sunDirection.z * 640
    );
    fillLight.color.copy(current.fillColor);
    fillLight.intensity = current.fillIntensity;

    hemiLight.color.copy(current.hemiSky);
    hemiLight.groundColor.copy(current.hemiGround);
    hemiLight.intensity = current.hemiIntensity;

    ambientLight.color.copy(current.ambientColor);
    ambientLight.intensity = current.ambientIntensity;

    // 2. Scene background & exponential aerial fog
    const fogDensity = current.baseFogDensity * (0.12 + currentFogMultiplier * 1.65);
    scene.background.copy(current.skyHorizon);
    if (scene.fog) {
      scene.fog.color.copy(current.fogColor);
      scene.fog.density = fogDensity;
    }

    // 3. Tone mapping exposure & selective bloom
    renderer.toneMappingExposure = current.exposure;
    if (bloomPass) {
      bloomPass.strength = current.bloomStrength;
      bloomPass.threshold = current.bloomThreshold;
      bloomPass.radius = current.bloomRadius;
    }

    // 4. Bridge lights & emissive fixtures
    state.bridgeLightsIntensity = current.bridgeLightsIntensity;

    // 5. Synchronize custom shaders & living modules
    const sharedAtmosphere = {
      skyZenith: current.skyZenith,
      skyMid: current.skyMid,
      skyHorizon: current.skyHorizon,
      skyGlow: current.skyGlow,
      sunDirection: current.sunDirection,
      sunDiscColor: current.sunDiscColor,
      starIntensity: current.starIntensity,
      fogColor: current.fogColor,
      fogDensity,
      fogLayerColor: current.fogLayerColor,
      fogLayerOpacity: current.fogLayerOpacity,
      fogMultiplier: currentFogMultiplier,
      waterDeep: current.waterDeep,
      waterShallow: current.waterShallow,
      waterSunColor: current.waterSunColor,
      waterSunStrength: current.waterSunStrength,
      bridgeLightsIntensity: current.bridgeLightsIntensity,
      trafficGlowScale: current.trafficGlowScale,
      cityGlow: current.cityGlow,
    };

    if (modules.water && modules.water.applyAtmosphere) {
      modules.water.applyAtmosphere(sharedAtmosphere);
    }
    if (modules.envSky && modules.envSky.applyAtmosphere) {
      modules.envSky.applyAtmosphere(sharedAtmosphere);
    }
    if (modules.traffic && modules.traffic.applyAtmosphere) {
      modules.traffic.applyAtmosphere(sharedAtmosphere);
    }
  }

  function _snapToTarget() {
    const p = _light_clonePresetState(LIGHTING_PRESETS[targetMoodId]);
    Object.keys(current).forEach((key) => {
      if (current[key] instanceof THREE.Color || current[key] instanceof THREE.Vector3) {
        current[key].copy(p[key]);
      } else {
        current[key] = p[key];
      }
    });
    currentFogMultiplier = targetFogMultiplier;
    _applyToScene();
  }

  function setMood(moodId, instant = false) {
    if (!(moodId in LIGHTING_PRESETS)) return false;
    targetMoodId = moodId;
    state.mood = moodId;
    target = _light_clonePresetState(LIGHTING_PRESETS[moodId]);
    if (instant) {
      _snapToTarget();
    }
    return true;
  }

  function setFogMultiplier(val, instant = false) {
    const clamped = THREE.MathUtils.clamp(Number(val), 0, 1);
    targetFogMultiplier = clamped;
    state.fogMultiplier = clamped;
    if (instant) {
      currentFogMultiplier = clamped;
      _applyToScene();
    }
    return clamped;
  }

  function update(dt) {
    const alpha = 1 - Math.exp(-dt * 2.8);
    const fogAlpha = 1 - Math.exp(-dt * 6.5);

    current.skyZenith.lerp(target.skyZenith, alpha);
    current.skyMid.lerp(target.skyMid, alpha);
    current.skyHorizon.lerp(target.skyHorizon, alpha);
    current.skyGlow.lerp(target.skyGlow, alpha);

    current.sunDirection.lerp(target.sunDirection, alpha).normalize();
    current.sunColor.lerp(target.sunColor, alpha);
    current.sunIntensity = THREE.MathUtils.lerp(current.sunIntensity, target.sunIntensity, alpha);
    current.sunDiscColor.lerp(target.sunDiscColor, alpha);

    current.hemiSky.lerp(target.hemiSky, alpha);
    current.hemiGround.lerp(target.hemiGround, alpha);
    current.hemiIntensity = THREE.MathUtils.lerp(current.hemiIntensity, target.hemiIntensity, alpha);

    current.ambientColor.lerp(target.ambientColor, alpha);
    current.ambientIntensity = THREE.MathUtils.lerp(current.ambientIntensity, target.ambientIntensity, alpha);

    current.fillColor.lerp(target.fillColor, alpha);
    current.fillIntensity = THREE.MathUtils.lerp(current.fillIntensity, target.fillIntensity, alpha);

    current.fogColor.lerp(target.fogColor, alpha);
    current.baseFogDensity = THREE.MathUtils.lerp(current.baseFogDensity, target.baseFogDensity, alpha);
    current.fogLayerColor.lerp(target.fogLayerColor, alpha);
    current.fogLayerOpacity = THREE.MathUtils.lerp(current.fogLayerOpacity, target.fogLayerOpacity, alpha);

    current.waterDeep.lerp(target.waterDeep, alpha);
    current.waterShallow.lerp(target.waterShallow, alpha);
    current.waterSunColor.lerp(target.waterSunColor, alpha);
    current.waterSunStrength = THREE.MathUtils.lerp(current.waterSunStrength, target.waterSunStrength, alpha);

    current.starIntensity = THREE.MathUtils.lerp(current.starIntensity, target.starIntensity, alpha);
    current.bridgeLightsIntensity = THREE.MathUtils.lerp(current.bridgeLightsIntensity, target.bridgeLightsIntensity, alpha);
    current.trafficGlowScale = THREE.MathUtils.lerp(current.trafficGlowScale, target.trafficGlowScale, alpha);
    current.cityGlow = THREE.MathUtils.lerp(current.cityGlow, target.cityGlow, alpha);

    current.exposure = THREE.MathUtils.lerp(current.exposure, target.exposure, alpha);
    current.bloomStrength = THREE.MathUtils.lerp(current.bloomStrength, target.bloomStrength, alpha);
    current.bloomThreshold = THREE.MathUtils.lerp(current.bloomThreshold, target.bloomThreshold, alpha);
    current.bloomRadius = THREE.MathUtils.lerp(current.bloomRadius, target.bloomRadius, alpha);

    currentFogMultiplier = THREE.MathUtils.lerp(currentFogMultiplier, targetFogMultiplier, fogAlpha);

    _applyToScene();
  }

  // Apply initial state immediately on boot
  _snapToTarget();

  return {
    setMood,
    setFogMultiplier,
    getMood: () => targetMoodId,
    getCurrentState: () => ({
      mood: targetMoodId,
      fogMultiplier: currentFogMultiplier,
      fogDensity: core.scene.fog ? core.scene.fog.density : 0,
      sunIntensity: current.sunIntensity,
      starIntensity: current.starIntensity,
      bridgeLightsIntensity: current.bridgeLightsIntensity,
      bloomStrength: current.bloomStrength,
    }),
    update,
  };
}
