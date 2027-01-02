import { createRng } from './rng.js';
import { starterDeck } from './cards-data.js';
import { generateMap, travelTo, getNode } from './map.js';
import { rollCardRewards, pickCardReward, upgradeCardInDeck } from './rewards.js';
import { afterCombatHeal } from './relics.js';
import { rollRelicReward } from './rewards.js';
import { spawnEnemy } from './enemies-data.js';
import { createCombatState } from './combat.js';

export function createRun(seed = Date.now()) {
  const rng = createRng(seed);
  const map = generateMap(seed);
  const start = map.layers[0][0];
  return {
    seed,
    rng,
    map,
    currentNodeId: start.id,
    playerHp: 80,
    playerMaxHp: 80,
    masterDeck: starterDeck(),
    relics: [],
    floorReached: 0,
    stats: { cardsPlayedTotal: 0, combatsWon: 0 },
    pendingReward: null,
    screen: 'map', // map | combat | reward | rest | event | treasure | gameover | victory
    combat: null,
  };
}

export function enemyForNode(node, run) {
  switch (node.type) {
    case 'elite':
      return spawnEnemy('cultist');
    case 'boss':
      return spawnEnemy('boss_sentinel');
    case 'combat': {
      const pool = ['slime', 'jaw_worm', 'hex_ghost', 'poison_mite'];
      return spawnEnemy(pool[run.rng.int(0, pool.length - 1)]);
    }
    default:
      return spawnEnemy('slime');
  }
}

export function enterNode(run) {
  const node = getNode(run.map, run.currentNodeId);
  if (!node) return { ok: false };
  node.cleared = true;
  run.floorReached = Math.max(run.floorReached, node.floor);

  switch (node.type) {
    case 'combat':
    case 'elite':
    case 'boss':
      run.combat = createCombatState({
        seed: run.rng.int(1, 1e9),
        deck: run.masterDeck,
        playerHp: run.playerHp,
        playerMaxHp: run.playerMaxHp,
        enemy: enemyForNode(node, run),
        relics: run.relics,
      });
      run.screen = 'combat';
      break;
    case 'rest':
      run.screen = 'rest';
      break;
    case 'treasure':
      run.relics.push(rollRelicReward(run.rng));
      run.screen = 'map';
      break;
    case 'event':
      run.playerHp = Math.min(run.playerMaxHp, run.playerHp + 8);
      run.screen = 'map';
      break;
    default:
      run.screen = 'map';
  }
  return { ok: true, node };
}

export function onCombatEnd(run) {
  if (!run.combat) return;
  run.playerHp = run.combat.player.hp;
  run.stats.cardsPlayedTotal += run.combat.stats.cardsPlayed;
  if (run.combat.phase === 'won') {
    run.stats.combatsWon += 1;
    afterCombatHeal(run);
    const node = getNode(run.map, run.currentNodeId);
    if (node?.type === 'boss') {
      run.screen = 'victory';
    } else {
      run.pendingReward = rollCardRewards(run.rng, 3);
      run.screen = 'reward';
    }
  } else {
    run.screen = 'gameover';
  }
  run.combat = null;
}

export function restHeal(run) {
  const amount = Math.floor(run.playerMaxHp * 0.3);
  run.playerHp = Math.min(run.playerMaxHp, run.playerHp + amount);
  run.screen = 'map';
}

export function restUpgrade(run, cardUid) {
  const r = upgradeCardInDeck(run, cardUid);
  if (r.ok) run.screen = 'map';
  return r;
}

export function chooseMapPath(run, nodeId) {
  const r = travelTo(run, nodeId);
  if (!r.ok) return r;
  return enterNode(run);
}

export function newRunWithSeed(seed) {
  return createRun(seed);
}