import {
  buildTeammateMatrix,
  computeTeamHistoryPenalty,
  type HistoricalMatchTeams,
  type TeammateMatrix,
} from "./history";

export interface BalancePlayerInput {
  id: string;
  userId: string | null;
  name: string;
  skillRating: number;
  isGkOnly: boolean;
}

export interface BalanceOptions {
  /** Histórico ordenado do jogo mais recente (0) para o mais antigo */
  recentMatches?: HistoricalMatchTeams[];
  /** IDs da Equipa A da tentativa anterior (usado no botão "Re-sortear") */
  avoidTeamAIds?: string[];
  recencyDecay?: number;
  iterations?: number;
  /** Seed opcional para testes reprodutíveis */
  seed?: number;
}

export interface BalancedTeamsMetrics {
  teamASum: number;
  teamBSum: number;
  teamAAvg: number;
  teamBAvg: number;
  avgSkillDiff: number;
  teamAGkCount: number;
  teamBGkCount: number;
  historyPenalty: number;
  /** Indicador de 0 a 100% visível apenas para administradores */
  balanceScorePct: number;
}

export interface BalancedTeamsResult {
  teamA: BalancePlayerInput[];
  teamB: BalancePlayerInput[];
  metrics: BalancedTeamsMetrics;
}

interface Candidate {
  key: string;
  teamA: BalancePlayerInput[];
  teamB: BalancePlayerInput[];
  cost: number;
  avgSkillDiff: number;
  historyPenalty: number;
}

function createRng(seed?: number): () => number {
  if (seed === undefined) {
    return Math.random;
  }
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rand: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function canonicalPartitionKey(
  teamA: BalancePlayerInput[],
  teamB: BalancePlayerInput[]
): string {
  const aKey = teamA
    .map((p) => p.id)
    .sort()
    .join(",");
  const bKey = teamB
    .map((p) => p.id)
    .sort()
    .join(",");
  return aKey < bKey ? `${aKey}|${bKey}` : `${bKey}|${aKey}`;
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const avg = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - avg) * (v - avg), 0) / values.length;
  return Math.sqrt(variance);
}

function evaluateSplit(
  teamA: BalancePlayerInput[],
  teamB: BalancePlayerInput[],
  matrix: TeammateMatrix,
  avoidKey: string | null
): Candidate {
  const aRatings = teamA.map((p) => p.skillRating);
  const bRatings = teamB.map((p) => p.skillRating);

  const sumA = aRatings.reduce((acc, v) => acc + v, 0);
  const sumB = bRatings.reduce((acc, v) => acc + v, 0);
  const avgA = sumA / teamA.length;
  const avgB = sumB / teamB.length;
  const avgSkillDiff = Math.abs(avgA - avgB);

  const spreadDiff = Math.abs(stdDev(aRatings) - stdDev(bRatings));

  const historyPenalty =
    computeTeamHistoryPenalty(
      teamA.map((p) => p.userId),
      matrix
    ) +
    computeTeamHistoryPenalty(
      teamB.map((p) => p.userId),
      matrix
    );

  // Normaliza penalização de histórico pelo tamanho do jogo
  const totalPlayers = teamA.length + teamB.length;
  const normHistory = historyPenalty / Math.max(1, totalPlayers / 2);

  const key = canonicalPartitionKey(teamA, teamB);
  const repeatAvoidPenalty = avoidKey && key === avoidKey ? 1000 : 0;

  // Pesos: Equilíbrio de nível tem prioridade máxima, seguido de histórico e distribuição
  const cost =
    10 * avgSkillDiff + 3 * normHistory + 1 * spreadDiff + repeatAvoidPenalty;

  return {
    key,
    teamA: [...teamA],
    teamB: [...teamB],
    cost,
    avgSkillDiff,
    historyPenalty,
  };
}

/**
 * Ordena os jogadores de cada equipa com GRs primeiro e depois por ordem alfabética.
 * NUNCA ordena por skillRating para não denunciar indiretamente o nível dos jogadores.
 */
function sortDisplayRoster(players: BalancePlayerInput[]): BalancePlayerInput[] {
  return [...players].sort((a, b) => {
    if (a.isGkOnly !== b.isGkOnly) return a.isGkOnly ? -1 : 1;
    return a.name.localeCompare(b.name, "pt-PT");
  });
}

function refineWithSwaps(
  initial: Candidate,
  matrix: TeammateMatrix,
  avoidKey: string | null
): Candidate {
  let best = initial;
  let improved = true;
  let rounds = 0;

  while (improved && rounds < 20) {
    improved = false;
    rounds++;

    for (let i = 0; i < best.teamA.length; i++) {
      for (let j = 0; j < best.teamB.length; j++) {
        // Só troca jogadores da mesma categoria (GR com GR, campo com campo)
        // para preservar rigorosamente a restrição de guarda-redes!
        if (best.teamA[i].isGkOnly !== best.teamB[j].isGkOnly) continue;

        const nextA = [...best.teamA];
        const nextB = [...best.teamB];
        const tmp = nextA[i];
        nextA[i] = nextB[j];
        nextB[j] = tmp;

        const evaluated = evaluateSplit(nextA, nextB, matrix, avoidKey);
        if (evaluated.cost + 1e-6 < best.cost) {
          best = evaluated;
          improved = true;
        }
      }
    }
  }

  return best;
}

/**
 * Gera duas equipas equilibradas e aleatórias respeitando:
 * - Tamanhos equilibrados (ceil(N/2) vs floor(N/2))
 * - Distribuição obrigatória de jogadores que só jogam a guarda-redes
 *   (0 -> 0/0; 1 -> 1/0; 2+ -> ceil(G/2) vs floor(G/2), garantindo >= 1 por equipa)
 * - Equilíbrio de nível médio e desvio-padrão
 * - Minimização de repetições face ao histórico recente de jogos
 */
export function balanceTeams(
  players: BalancePlayerInput[],
  options: BalanceOptions = {}
): BalancedTeamsResult {
  if (players.length < 2) {
    throw new Error(
      "São necessários pelo menos 2 jogadores confirmados para gerar equipas."
    );
  }

  const rand = createRng(options.seed);
  const iterations = options.iterations ?? 1500;
  const matrix = buildTeammateMatrix(
    options.recentMatches ?? [],
    options.recencyDecay ?? 0.8
  );

  const avoidKey =
    options.avoidTeamAIds && options.avoidTeamAIds.length > 0
      ? (() => {
          const avoidSet = new Set(options.avoidTeamAIds);
          const a = players.filter((p) => avoidSet.has(p.id));
          const b = players.filter((p) => !avoidSet.has(p.id));
          if (a.length === 0 || b.length === 0) return null;
          return canonicalPartitionKey(a, b);
        })()
      : null;

  const gks = players.filter((p) => p.isGkOnly);
  const outfield = players.filter((p) => !p.isGkOnly);

  const total = players.length;
  const sizeA = Math.ceil(total / 2);
  const sizeB = Math.floor(total / 2);

  // Calcula combinações válidas de (gkA, gkB) respeitando a regra de guarda-redes
  const gkSplits: Array<[number, number]> = [];
  const G = gks.length;
  if (G === 0) {
    gkSplits.push([0, 0]);
  } else {
    const high = Math.ceil(G / 2);
    const low = Math.floor(G / 2);
    if (high <= sizeA && low <= sizeB) {
      gkSplits.push([high, low]);
    }
    if (low !== high && low <= sizeA && high <= sizeB) {
      gkSplits.push([low, high]);
    }
    // Fallback defensivo (ex.: 4 jogadores e 4 GRs)
    if (gkSplits.length === 0) {
      const clampedA = Math.min(G, sizeA);
      gkSplits.push([clampedA, G - clampedA]);
    }
  }

  const candidatesByKey = new Map<string, Candidate>();
  const gkCopy = [...gks];
  const outCopy = [...outfield];

  for (let iter = 0; iter < iterations; iter++) {
    const [gkA, gkB] = gkSplits[iter % gkSplits.length];
    const outA = sizeA - gkA;
    const outB = sizeB - gkB;
    if (outA < 0 || outB < 0 || outA + outB !== outfield.length) continue;

    shuffleInPlace(gkCopy, rand);
    shuffleInPlace(outCopy, rand);

    const teamA = [...gkCopy.slice(0, gkA), ...outCopy.slice(0, outA)];
    const teamB = [...gkCopy.slice(gkA, gkA + gkB), ...outCopy.slice(outA, outA + outB)];

    const candidate = evaluateSplit(teamA, teamB, matrix, avoidKey);
    const prev = candidatesByKey.get(candidate.key);
    if (!prev || candidate.cost < prev.cost) {
      candidatesByKey.set(candidate.key, candidate);
    }
  }

  // Seleciona os melhores candidatos únicos e refina com trocas 1-para-1 (2-opt)
  const topRaw = Array.from(candidatesByKey.values())
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 24);

  const refinedMap = new Map<string, Candidate>();
  for (const cand of topRaw) {
    refinedMap.set(cand.key, cand);
    const refined = refineWithSwaps(cand, matrix, avoidKey);
    const prev = refinedMap.get(refined.key);
    if (!prev || refined.cost < prev.cost) {
      refinedMap.set(refined.key, refined);
    }
  }

  const ranked = Array.from(refinedMap.values()).sort((a, b) => a.cost - b.cost);
  const bestCost = ranked[0].cost;

  // Aleatoriedade controlada: amostra ponderada entre soluções muito próximas do ótimo
  const pool = ranked
    .filter((c) => c.cost <= bestCost + 0.4)
    .slice(0, 10);

  const temperature = 0.18;
  const weights = pool.map((c) => Math.exp(-(c.cost - bestCost) / temperature));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let r = rand() * totalWeight;
  let chosen = pool[0];
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      chosen = pool[i];
      break;
    }
  }

  // Se as equipas têm o mesmo tamanho, sorteia 50/50 qual fica como A ou B
  let finalA = chosen.teamA;
  let finalB = chosen.teamB;
  if (finalA.length === finalB.length && rand() < 0.5) {
    finalA = chosen.teamB;
    finalB = chosen.teamA;
  }

  finalA = sortDisplayRoster(finalA);
  finalB = sortDisplayRoster(finalB);

  const teamASum = finalA.reduce((acc, p) => acc + p.skillRating, 0);
  const teamBSum = finalB.reduce((acc, p) => acc + p.skillRating, 0);
  const teamAAvg = teamASum / finalA.length;
  const teamBAvg = teamBSum / finalB.length;
  const avgSkillDiff = Math.abs(teamAAvg - teamBAvg);
  const balanceScorePct = Math.max(
    0,
    Math.min(100, Math.round((1 - avgSkillDiff / 5) * 100))
  );

  return {
    teamA: finalA,
    teamB: finalB,
    metrics: {
      teamASum: Number(teamASum.toFixed(1)),
      teamBSum: Number(teamBSum.toFixed(1)),
      teamAAvg: Number(teamAAvg.toFixed(2)),
      teamBAvg: Number(teamBAvg.toFixed(2)),
      avgSkillDiff: Number(avgSkillDiff.toFixed(2)),
      teamAGkCount: finalA.filter((p) => p.isGkOnly).length,
      teamBGkCount: finalB.filter((p) => p.isGkOnly).length,
      historyPenalty: Number(chosen.historyPenalty.toFixed(2)),
      balanceScorePct,
    },
  };
}
