export function createTourController(ctx) {
  return {
    async begin() { return { frames: 0 }; },
    frame() {},
    end() {},
    playTick() {},
    onKey() {},
  };
}