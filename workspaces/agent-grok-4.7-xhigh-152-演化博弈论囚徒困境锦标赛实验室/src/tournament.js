import { STRATEGIES } from "./strategies.js";
import { hashSeed } from "./prng.js";
import { mirrorMatchResult, runSingleMatch } from "./match.js";

function matchSeed(seedBase, i, j, rounds, noisePct) {
  return hashSeed(`${seedBase}|${i}|${j}|${rounds}|${noisePct}`);
}

export function runRoundRobin(options) {
  const {
    roundsPerMatch = 40,
    includeSelfPlay = true,
    noisePct = 0,
    payoff,
    randomCoopProb = 0.5,
    seedBase = 7000,
    previousRanks = {},
  } = options;

  const n = STRATEGIES.length;
  const matrix = Array.from({ length: n }, () => Array(n).fill(null));
  const totals = Array(n).fill(0);
  const roundsPlayed = Array(n).fill(0);
  const coopSums = Array(n).fill(0);
  const matchCounts = Array(n).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      if (i === j && !includeSelfPlay) continue;
      const seed = matchSeed(seedBase, i, j, roundsPerMatch, noisePct);
      const result = runSingleMatch(
        STRATEGIES[i].id,
        STRATEGIES[j].id,
        roundsPerMatch,
        noisePct,
        payoff,
        seed,
        randomCoopProb
      );
      matrix[i][j] = result;
      totals[i] += result.totalA;
      roundsPlayed[i] += result.rounds;
      coopSums[i] += result.coopRateA;
      matchCounts[i] += 1;

      if (i !== j) {
        matrix[j][i] = mirrorMatchResult(result);
        totals[j] += result.totalB;
        roundsPlayed[j] += result.rounds;
        coopSums[j] += result.coopRateB;
        matchCounts[j] += 1;
      }
    }
  }

  const leaderboard = STRATEGIES.map((strategy, idx) => ({
    id: strategy.id,
    idx,
    name: strategy.name,
    short: strategy.short,
    color: strategy.color,
    totalScore: totals[idx],
    avgRound: roundsPlayed[idx] ? totals[idx] / roundsPlayed[idx] : 0,
    coopRate: matchCounts[idx] ? coopSums[idx] / matchCounts[idx] : 0,
    matches: matchCounts[idx],
  })).sort(
    (a, b) =>
      b.totalScore - a.totalScore ||
      b.coopRate - a.coopRate ||
      a.idx - b.idx
  );

  leaderboard.forEach((row, rankIdx) => {
    row.rank = rankIdx + 1;
    const prev = previousRanks[row.id];
    if (prev == null) row.rankDelta = 0;
    else row.rankDelta = prev - row.rank;
  });

  const ranks = Object.fromEntries(leaderboard.map((row) => [row.id, row.rank]));

  return { matrix, leaderboard, totals, ranks, strategies: STRATEGIES };
}

export function cellSummary(cell) {
  if (!cell) return null;
  return {
    totalA: cell.totalA,
    totalB: cell.totalB,
    avgA: cell.avgA,
    avgB: cell.avgB,
    coopRateA: cell.coopRateA,
    coopRateB: cell.coopRateB,
    flips: cell.flips,
    rounds: cell.rounds,
  };
}
