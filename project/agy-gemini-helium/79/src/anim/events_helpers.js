// Shared geometric helpers imported by rides.js and shaders to stay DRY.
import { sampleWaveHeight as _sw } from './events.js';
import { wavePoolHalfWidth as _hw } from '../world/pools.js';

export const sampleWaveHeight = _sw;
export const wavePoolHalfWidth = _hw;
