// Audio controller stub; replaced by the procedural synthesizer implementation in phase 6.
export function createAudioController() {
  return {
    async preload() { return false; },
    async play() { return false; },
    pause() {},
    async seek() { return false; },
    get ready() { return false; },
    getTime() { return null; },
    async exportWav() { throw new Error('Audio engine not built yet'); },
  };
}