// Core shared constants and endian-safe RGBA packing helpers.
G.CONST = {
  RENDER_W: 480,
  RENDER_H: 270,
  HUD_H: 34, // Bottom status bar height in Stage 3 (Stage 1/2 use full 270)
  TEX_SIZE: 64,
  TEX_MASK: 63,
  FOV_SCALE: 0.66, // Horizontal FOV ~66.8 deg (classic Wolf3D / DOOM)
  FOG_R: 16,
  FOG_G: 15,
  FOG_B: 24,
  FOG_START: 1.6,
  FOG_END: 14.5,
  SIDE_SHADE: 0.68, // E/W wall contrast multiplier
  PLAYER_RADIUS: 0.28,
  PLAYER_SPEED: 3.35,
  PLAYER_STRAFE_SPEED: 2.95,
  PLAYER_TURN_SPEED: 2.35,
  MOUSE_SENSITIVITY: 0.0024,
  MAX_HP: 100,
  START_AMMO: 24,
  MAX_AMMO: 64,
};

// Detect host typed-array endianness once for direct Uint32Array ImageData writes.
(function initPacker() {
  const buf = new ArrayBuffer(4);
  const u8 = new Uint8Array(buf);
  const u32 = new Uint32Array(buf);
  u32[0] = 0x0a0b0c0d;
  const littleEndian = u8[0] === 0x0d;

  G.isLittleEndian = littleEndian;
  G.packRGBA = littleEndian
    ? function (r, g, b, a = 255) {
        return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
      }
    : function (r, g, b, a = 255) {
        return ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255);
      };

  G.unpackR = littleEndian ? (c) => c & 255 : (c) => (c >>> 24) & 255;
  G.unpackG = littleEndian ? (c) => (c >>> 8) & 255 : (c) => (c >>> 16) & 255;
  G.unpackB = littleEndian ? (c) => (c >>> 16) & 255 : (c) => (c >>> 8) & 255;
  G.unpackA = littleEndian ? (c) => (c >>> 24) & 255 : (c) => c & 255;
  G.clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
})();
