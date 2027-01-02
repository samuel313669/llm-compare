import { nextStepToward } from "./pathfind.mjs";
import { TILE } from "./tiles.mjs";

export const ENEMY_KIND = {
  SKELETON: "skeleton",
  GOBLIN: "goblin",
  MAGE: "mage",
  GUARD: "guard",
};

/** @typedef {{ id:string, kind:string, x:number, y:number, hp:number, maxHp:number, intent?:object }} Enemy */

export function createEnemy(kind, x, y, floor = 1) {
  const scale = 1 + (floor - 1) * 0.15;
  const base = {
    skeleton: { hp: 12, dmg: 4, range: 1, spd: 1 },
    goblin: { hp: 9, dmg: 3, range: 1, spd: 1 },
    mage: { hp: 8, dmg: 2, range: 4, spd: 1 },
    guard: { hp: 18, dmg: 5, range: 1, spd: 1 },
  }[kind];
  return {
    id: `${kind}-${x}-${y}-${Math.random().toString(36).slice(2, 7)}`,
    kind,
    x,
    y,
    hp: Math.round(base.hp * scale),
    maxHp: Math.round(base.hp * scale),
    dmg: Math.round(base.dmg * scale),
    range: base.range,
    spd: base.spd,
    burn: kind === "goblin",
    poison: kind === "mage",
    heavy: kind === "guard",
    intent: null,
  };
}

export function planIntent(enemy, player, grid, occupied) {
  const manhattan = Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y);
  if (enemy.kind === ENEMY_KIND.MAGE) {
    if (manhattan <= enemy.range && manhattan > 1) {
      enemy.intent = {
        type: "spore",
        tx: player.x,
        ty: player.y,
        arrow: { dx: Math.sign(player.x - enemy.x), dy: Math.sign(player.y - enemy.y) },
      };
      return enemy.intent;
    }
  }
  if (enemy.kind === ENEMY_KIND.GUARD && manhattan === 2) {
    const dx = Math.sign(player.x - enemy.x);
    const dy = Math.sign(player.y - enemy.y);
    enemy.intent = { type: "charge", tx: player.x, ty: player.y, arrow: { dx, dy } };
    return enemy.intent;
  }
  if (manhattan === 1) {
    enemy.intent = {
      type: enemy.range > 1 ? "stab" : "melee",
      tx: player.x,
      ty: player.y,
      arrow: { dx: Math.sign(player.x - enemy.x), dy: Math.sign(player.y - enemy.y) },
    };
    return enemy.intent;
  }
  const blocked = (x, y) => occupied(x, y);
  const step = nextStepToward(grid, enemy.x, enemy.y, player.x, player.y, blocked);
  if (step) {
    enemy.intent = {
      type: "move",
      tx: step.x,
      ty: step.y,
      arrow: { dx: Math.sign(step.x - enemy.x), dy: Math.sign(step.y - enemy.y) },
    };
  } else {
    enemy.intent = { type: "wait", tx: enemy.x, ty: enemy.y, arrow: { dx: 0, dy: 0 } };
  }
  return enemy.intent;
}