const ORDER = [
  '1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p',
  '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p',
];

const MAX = { s: 2, p: 6, d: 10, f: 14 };

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';

function toSuperscript(n) {
  return String(n)
    .split('')
    .map((d) => SUP[+d])
    .join('');
}

/** Promote half-filled / filled subshell exceptions (4s ↔ 3d, 5s ↔ 4d, 6s ↔ 5d). */
const SWAP = new Set([24, 29, 41, 42, 44, 45, 46, 47, 57, 58, 64, 78, 79, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103]);

function fillOrbitals(z) {
  let rem = z;
  const occ = {};
  for (const orb of ORDER) {
    if (rem <= 0) break;
    const l = orb.slice(-1);
    const take = Math.min(MAX[l], rem);
    occ[orb] = take;
    rem -= take;
  }

  const swapSd = (sOrb, dOrb) => {
    if ((occ[sOrb] ?? 0) === 2 && (occ[dOrb] ?? 0) < MAX.d) {
      occ[sOrb] -= 1;
      occ[dOrb] = (occ[dOrb] ?? 0) + 1;
    }
  };

  if (z === 24) {
    occ['4s'] = 1;
    occ['3d'] = 5;
  } else if (z === 29) {
    occ['4s'] = 1;
    occ['3d'] = 10;
  } else if (z === 41) {
    occ['5s'] = 1;
    occ['4d'] = 4;
  } else if (z === 42) {
    occ['5s'] = 1;
    occ['4d'] = 5;
  } else if (z === 44) {
    occ['5s'] = 1;
    occ['4d'] = 7;
  } else if (z === 45) {
    occ['5s'] = 1;
    occ['4d'] = 8;
  } else if (z === 46) {
    occ['5s'] = 0;
    occ['4d'] = 10;
    delete occ['5s'];
  } else if (z === 47) {
    occ['5s'] = 1;
    occ['4d'] = 10;
  } else if (z === 78) {
    occ['6s'] = 1;
    occ['5d'] = 9;
  } else if (z === 79) {
    occ['6s'] = 1;
    occ['5d'] = 10;
  } else if (z >= 58 && z <= 71) {
    const base = { '6s': 2 };
    const f = z === 57 ? 0 : z - 57;
    if (z === 71) return { ...base, '4f': 14, '5d': 1 };
    return { ...base, '4f': Math.min(f, 14) };
  } else if (z === 64) {
    return { '6s': 2, '4f': 7, '5d': 1 };
  } else if (z >= 90 && z <= 103) {
    if (z === 103) return { '7s': 2, '5f': 14, '6d': 1 };
    return { '7s': 2, '5f': z - 89 };
  } else if (SWAP.has(z)) {
    // noop — handled above
  }

  return occ;
}

function formatOccupancy(occ) {
  return ORDER.filter((o) => occ[o] > 0)
    .map((o) => `${o}${toSuperscript(occ[o])}`)
    .join(' ');
}

export function buildElectronConfiguration(z) {
  if (z < 1 || z > 118) return '';
  const occ = fillOrbitals(z);
  return formatOccupancy(occ);
}

export function shellCount(shells) {
  return shells.length;
}

export function totalElectrons(shells) {
  return shells.reduce((a, b) => a + b, 0);
}

export function configurationForElement(el) {
  return buildElectronConfiguration(el.z);
}