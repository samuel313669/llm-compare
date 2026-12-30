(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  Game.Config = {
    // Offscreen 3D raycasting framebuffer resolution (crisp retro pixels, ultra-fast 60 FPS)
    RENDER_W: 480,
    RENDER_H: 300,
    // Display canvas resolution (2x integer scale for sharp UI/HUD/minimap)
    DISPLAY_W: 960,
    DISPLAY_H: 600,
    TEX_SIZE: 64,
    // Camera FOV (~66 degrees classic Wolf3D/DOOM camera plane magnitude)
    FOV_PLANE: 0.66,
    // Distance fog settings
    FOG_MAX_DIST: 13.5,
    FOG_COLOR: [12, 13, 18],
    // Ceiling & floor palette (distinct cool slate ceiling vs warm dungeon floor)
    CEILING_NEAR: [34, 38, 52],
    CEILING_FAR: [12, 13, 18],
    FLOOR_NEAR: [74, 58, 46],
    FLOOR_FAR: [14, 13, 16],
    // Wall directional lighting contrast (N/S vs E/W)
    SIDE_SHADE_X: 1.0,
    SIDE_SHADE_Y: 0.66,
    // Player physics & controls (used in Stage 2+)
    PLAYER_RADIUS: 0.22,
    MOVE_SPEED: 3.4,
    STRAFE_SPEED: 2.8,
    TURN_SPEED: 2.35,
    MOUSE_SENSITIVITY: 0.0024,
    // Combat & gameplay defaults (used in Stage 3+)
    PLAYER_MAX_HP: 100,
    START_AMMO: 24,
    MAX_AMMO: 99,
    FIRE_COOLDOWN: 0.34,
    WEAPON_DAMAGE: 35,
    WEAPON_SPREAD_RAD: 0.065,
    HIT_SCORE_BONUS: 10
  };

  // Detect endianness once for fast 32-bit pixel writes into ImageData
  const endianBuf = new ArrayBuffer(4);
  const endianU8 = new Uint8ClampedArray(endianBuf);
  const endianU32 = new Uint32Array(endianBuf);
  endianU32[0] = 0x0a0b0c0d;
  const IS_LITTLE_ENDIAN = endianU8[0] === 0x0d;

  Game.IS_LITTLE_ENDIAN = IS_LITTLE_ENDIAN;

  Game.packColor = function packColor(r, g, b, a) {
    const alpha = a === undefined ? 255 : a;
    if (IS_LITTLE_ENDIAN) {
      return ((alpha & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    }
    return ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (alpha & 255);
  };

  Game.rgbaToUint32 = function rgbaToUint32(rgba) {
    const count = rgba.length >>> 2;
    const out = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      const idx = i << 2;
      out[i] = Game.packColor(rgba[idx], rgba[idx + 1], rgba[idx + 2], rgba[idx + 3]);
    }
    return out;
  };

  // Deterministic PRNG (Mulberry32) for reproducible procedural pixel textures
  Game.createRng = function createRng(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  Game.clamp = function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };
})(window);
