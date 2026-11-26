import { describe, it, expect } from "vitest";
import { balanceTeams, type BalancePlayerInput } from "./balanceTeams";
import type { HistoricalMatchTeams } from "./history";

function makePlayers(
  specs: Array<{ rating: number; gk?: boolean; guest?: boolean }>
): BalancePlayerInput[] {
  return specs.map((spec, idx) => ({
    id: `p-${idx + 1}`,
    userId: spec.guest ? null : `u-${idx + 1}`,
    name: `Jogador ${String(idx + 1).padStart(2, "0")}`,
    skillRating: spec.rating,
    isGkOnly: Boolean(spec.gk),
  }));
}

describe("balanceTeams", () => {
  it("equilibra um jogo de 16 jogadores em 8 vs 8 com níveis muito próximos", () => {
    const players = makePlayers([
      { rating: 9.5 },
      { rating: 9.0 },
      { rating: 8.5 },
      { rating: 8.0 },
      { rating: 7.5 },
      { rating: 7.0 },
      { rating: 6.5 },
      { rating: 6.0 },
      { rating: 5.5 },
      { rating: 5.0 },
      { rating: 4.5 },
      { rating: 4.0 },
      { rating: 3.5 },
      { rating: 3.0 },
      { rating: 2.5 },
      { rating: 2.0 },
    ]);

    const res = balanceTeams(players, { seed: 42 });

    expect(res.teamA).toHaveLength(8);
    expect(res.teamB).toHaveLength(8);
    expect(res.metrics.avgSkillDiff).toBeLessThanOrEqual(0.25);
    expect(res.metrics.teamAGkCount).toBe(0);
    expect(res.metrics.teamBGkCount).toBe(0);
  });

  it("divide número ímpar (15 jogadores) em 8 vs 7 equilibrando a média", () => {
    const players = makePlayers([
      { rating: 9 },
      { rating: 8.5 },
      { rating: 8 },
      { rating: 7.5 },
      { rating: 7 },
      { rating: 7 },
      { rating: 6.5 },
      { rating: 6 },
      { rating: 6 },
      { rating: 5.5 },
      { rating: 5 },
      { rating: 5 },
      { rating: 4.5 },
      { rating: 4 },
      { rating: 3.5 },
    ]);

    const res = balanceTeams(players, { seed: 101 });

    expect(res.teamA.length + res.teamB.length).toBe(15);
    expect(Math.abs(res.teamA.length - res.teamB.length)).toBe(1);
    expect(res.metrics.avgSkillDiff).toBeLessThanOrEqual(0.3);
  });

  it("respeita estritamente a regra de guarda-redes exclusivos para 0, 1, 2, 3 e 4 GRs", () => {
    // 1 GR: 1 numa equipa, 0 na outra
    const oneGk = makePlayers([
      { rating: 8, gk: true },
      ...Array.from({ length: 15 }, (_, i) => ({ rating: 4 + (i % 6) })),
    ]);
    const res1 = balanceTeams(oneGk, { seed: 7 });
    expect([res1.metrics.teamAGkCount, res1.metrics.teamBGkCount].sort()).toEqual([0, 1]);

    // 2 GRs: obrigatoriamente 1 em cada equipa
    const twoGks = makePlayers([
      { rating: 9, gk: true },
      { rating: 4, gk: true },
      ...Array.from({ length: 14 }, (_, i) => ({ rating: 4 + (i % 6) })),
    ]);
    const res2 = balanceTeams(twoGks, { seed: 11 });
    expect(res2.metrics.teamAGkCount).toBe(1);
    expect(res2.metrics.teamBGkCount).toBe(1);

    // 3 GRs: obrigatoriamente 2 numa e 1 na outra (>= 1 em cada)
    const threeGks = makePlayers([
      { rating: 8, gk: true },
      { rating: 6, gk: true },
      { rating: 5, gk: true },
      ...Array.from({ length: 13 }, (_, i) => ({ rating: 4 + (i % 6) })),
    ]);
    const res3 = balanceTeams(threeGks, { seed: 19 });
    expect([res3.metrics.teamAGkCount, res3.metrics.teamBGkCount].sort()).toEqual([1, 2]);

    // 4 GRs: 2 em cada equipa
    const fourGks = makePlayers([
      { rating: 8, gk: true },
      { rating: 7, gk: true },
      { rating: 6, gk: true },
      { rating: 5, gk: true },
      ...Array.from({ length: 12 }, (_, i) => ({ rating: 4 + (i % 6) })),
    ]);
    const res4 = balanceTeams(fourGks, { seed: 23 });
    expect(res4.metrics.teamAGkCount).toBe(2);
    expect(res4.metrics.teamBGkCount).toBe(2);
  });

  it("minimiza repetições de colegas quando existe histórico de jogos recentes", () => {
    // 10 jogadores todos com o mesmo nível (6.0) para isolar o efeito do histórico
    const players = makePlayers(Array.from({ length: 10 }, () => ({ rating: 6 })));

    // Nos últimos 5 jogos, u-1..u-5 jogaram sempre juntos na A e u-6..u-10 na B
    const repeatedHistory: HistoricalMatchTeams[] = Array.from({ length: 5 }, (_, idx) => ({
      matchId: `m-${idx}`,
      teamAUserIds: ["u-1", "u-2", "u-3", "u-4", "u-5"],
      teamBUserIds: ["u-6", "u-7", "u-8", "u-9", "u-10"],
    }));

    const res = balanceTeams(players, {
      recentMatches: repeatedHistory,
      seed: 99,
    });

    const group1InA = res.teamA.filter((p) =>
      ["u-1", "u-2", "u-3", "u-4", "u-5"].includes(p.userId!)
    ).length;

    // Em vez de repetir 5-0, deve misturar (idealmente 2 ou 3 de cada grupo antigo por equipa)
    expect(group1InA).toBeGreaterThanOrEqual(2);
    expect(group1InA).toBeLessThanOrEqual(3);
  });

  it("gera uma combinação diferente ao usar avoidTeamAIds (botão Re-sortear)", () => {
    const players = makePlayers([
      { rating: 8 },
      { rating: 8 },
      { rating: 7 },
      { rating: 7 },
      { rating: 6 },
      { rating: 6 },
      { rating: 5 },
      { rating: 5 },
      { rating: 4 },
      { rating: 4 },
    ]);

    const first = balanceTeams(players, { seed: 123 });
    const firstAIds = first.teamA.map((p) => p.id).sort();
    const firstBIds = first.teamB.map((p) => p.id).sort();

    const second = balanceTeams(players, {
      avoidTeamAIds: firstAIds,
      seed: 123,
    });
    const secondAIds = second.teamA.map((p) => p.id).sort();

    expect(secondAIds).not.toEqual(firstAIds);
    expect(secondAIds).not.toEqual(firstBIds);
  });

  it("falha com mensagem clara se houver menos de 2 jogadores", () => {
    const solo = makePlayers([{ rating: 7 }]);
    expect(() => balanceTeams(solo)).toThrow(/pelo menos 2 jogadores/i);
  });
});
