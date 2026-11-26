export interface HistoricalMatchTeams {
  matchId: string;
  teamAUserIds: string[];
  teamBUserIds: string[];
}

export type TeammateMatrix = Map<string, number>;

export function makePairKey(userA: string, userB: string): string {
  return userA < userB ? `${userA}::${userB}` : `${userB}::${userA}`;
}

/**
 * Constrói uma matriz ponderada de quantas vezes cada par de jogadores jogou
 * na MESMA equipa nos jogos recentes (jogos mais recentes têm peso maior).
 *
 * `recentMatches` deve vir ordenado do mais recente (índice 0) para o mais antigo.
 */
export function buildTeammateMatrix(
  recentMatches: HistoricalMatchTeams[],
  recencyDecay = 0.8
): TeammateMatrix {
  const matrix: TeammateMatrix = new Map();

  recentMatches.forEach((match, ageIndex) => {
    const weight = Math.pow(recencyDecay, ageIndex);

    const addTeamPairs = (ids: string[]) => {
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const key = makePairKey(ids[i], ids[j]);
          matrix.set(key, (matrix.get(key) ?? 0) + weight);
        }
      }
    };

    addTeamPairs(match.teamAUserIds);
    addTeamPairs(match.teamBUserIds);
  });

  return matrix;
}

/**
 * Soma os pesos de co-ocorrência de todos os pares que ficam na mesma equipa.
 */
export function computeTeamHistoryPenalty(
  teamUserIds: (string | null)[],
  matrix: TeammateMatrix
): number {
  let total = 0;
  for (let i = 0; i < teamUserIds.length; i++) {
    const u = teamUserIds[i];
    if (!u) continue;
    for (let j = i + 1; j < teamUserIds.length; j++) {
      const v = teamUserIds[j];
      if (!v) continue;
      total += matrix.get(makePairKey(u, v)) ?? 0;
    }
  }
  return total;
}
