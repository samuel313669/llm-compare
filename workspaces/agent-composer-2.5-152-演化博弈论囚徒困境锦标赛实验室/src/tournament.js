import { STRATEGIES } from "./strategies.js";
import { runSingleMatch, mirrorMatchResult } from "./match.js";

export function runRoundRobin(options) {
  const {
    roundsPerMatch,
    includeSelfPlay = true,
    noisePct = 0,
    payoff,
    randomCoopProb = 0.5,
    seedBase = 7000,
  } = options;

  const n = STRATEGIES.length;
  const matrix = Array.from({ length: n }, () => Array(n).fill(null));
  const totals = Array(n).fill(0);
  const totalRoundsPlayed = Array(n).fill(0);
  const coopSums = Array(n).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      if (i === j && !includeSelfPlay) continue;
      const seed = seedBase + i * 97 + j * 31 + roundsPerMatch + noisePct * 13;
      const res = runSingleMatch(
        STRATEGIES[i].id,
        STRATEGIES[j].id,
        roundsPerMatch,
        noisePct,
        payoff,
        seed,
        randomCoopProb
      );
      matrix[i][j] = res;
      totals[i] += res.totalA;
      totalRoundsPlayed[i] += roundsPerMatch;
      coopSums[i] += res.coopRateA;

      if (i !== j) {
        matrix[j][i] = mirrorMatchResult(res);
        totals[j] += res.totalB;
        totalRoundsPlayed[j] += roundsPerMatch;
        coopSums[j] += res.coopRateB;
      }
    }
  }

  const opponentsCount = includeSelfPlay ? n : n - 1;
  const leaderboard = STRATEGIES.map((s, idx) => ({
    id: s.id,
    idx,
    name: s.name,
    short: s.short,
    color: s.color,
    totalScore: totals[idx],
    avgRound: totalRoundsPlayed[idx] > 0 ? totals[idx] / totalRoundsPlayed[idx] : 0,
    coopRate: opponentsCount > 0 ? coopSums[idx] / opponentsCount : 0,
  })).sort((a, b) => b.totalScore - a.totalScore || b.coopRate - a.coopRate);

  leaderboard.forEach((row, rankIdx) => {
    row.rank = rankIdx + 1;
  });

  return { matrix, leaderboard, totals, coopSums };
}