import { MAPS, parseMap, keyOf } from '../src/maps.js';
import {
  routesForEntrances,
  cloneState,
  isMeaningfulReroute,
  allEntrancesConnected,
  pathSignature,
} from '../src/path.js';

function emptyState() {
  return { isolated: new Set(), blocked: new Set(), downgraded: new Set() };
}

let failed = 0;
for (const def of Object.values(MAPS)) {
  const map = parseMap(def);
  console.log(`\n=== ${def.name} ${map.w}x${map.h} nodes=${map.nodes.length} pads=${map.pads.length} ===`);
  for (const row of def.grid) console.log(row);
  const base = emptyState();
  const baseRoutes = routesForEntrances(map, base);
  for (const ent of map.entrances) {
    const r = baseRoutes[ent.id];
    if (!r) {
      console.log('FAIL no default path', ent.id);
      failed++;
    } else {
      console.log(`  default ${ent.id} -> ${r.exitId} cost=${r.cost.toFixed(2)} len=${r.path.length}`);
      console.log('   ', r.path.map((p) => `${p.x},${p.y}`).join(' '));
    }
  }
  if (!allEntrancesConnected(map, base)) {
    console.log('FAIL base disconnected');
    failed++;
  }

  let multi = false;
  for (const n of map.nodes) {
    const st = cloneState(base);
    st.isolated.add(keyOf(n.x, n.y));
    if (!allEntrancesConnected(map, st)) {
      console.log(`  node (${n.x},${n.y}) DISCONNECTS if isolated alone`);
      failed++;
      continue;
    }
    const routes = routesForEntrances(map, st);
    const changed = [];
    for (const ent of map.entrances) {
      if (isMeaningfulReroute(baseRoutes[ent.id], routes[ent.id])) changed.push(ent.id);
      else if (pathSignature(baseRoutes[ent.id]) !== pathSignature(routes[ent.id])) {
        changed.push(ent.id + '*weak');
      }
    }
    const strong = changed.filter((c) => !c.includes('weak'));
    if (strong.length === 0) {
      console.log(`  node (${n.x},${n.y}) no meaningful reroute  changed=${changed.join(',') || 'none'}`);
      failed++;
    } else {
      console.log(`  node (${n.x},${n.y}) reroutes ${strong.join(',')}`);
    }
    if (strong.length >= 2) multi = true;
  }
  if (!multi) {
    console.log('FAIL no node isolation changes multiple entrances');
    failed++;
  } else {
    console.log('  OK multi-entrance node exists');
  }
}

console.log(failed ? `\nFAILED ${failed}` : '\nALL MAP CHECKS PASSED');
process.exit(failed ? 1 : 0);
