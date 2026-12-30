// Web Worker for Non-Blocking Background Synthesis of Full 149.0s Stereo Soundtrack
import { synthesizeScoreSlice } from './scoreCore.js';
import { TOTAL_SEC } from '../data/timeline.js';

self.onmessage = () => {
  const { left, right, sampleRate } = synthesizeScoreSlice(0, TOTAL_SEC);
  self.postMessage(
    { left, right, sampleRate },
    [left.buffer, right.buffer]
  );
};
