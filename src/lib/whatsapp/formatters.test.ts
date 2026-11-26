import { describe, it, expect } from "vitest";
import { formatCallupForWhatsApp, formatTeamsForWhatsApp } from "./formatters";

describe("WhatsApp formatters", () => {
  it("formata a convocatória com confirmados, guarda-redes, convidados e lista de espera", () => {
    const text = formatCallupForWhatsApp({
      match: {
        title: "Futebolada de Quinta",
        location: "Campo Sintético Central",
        match_at: "2026-12-03T21:00:00.000Z",
        min_players: 14,
        max_players: 18,
        confirmations_close_at: "2026-12-03T18:00:00.000Z",
      },
      confirmed: [
        { display_name: "Artur", is_gk_only: true, is_guest: false },
        { display_name: "João", is_gk_only: false, is_guest: false },
        { display_name: "Carlos", is_gk_only: false, is_guest: true },
      ],
      waitlist: [{ display_name: "Miguel", is_gk_only: false, is_guest: false }],
      matchUrl: "https://futeboladas.app/groups/1/matches/2",
    });

    expect(text).toContain("*Futebolada de Quinta*");
    expect(text).toContain("Campo Sintético Central");
    expect(text).toContain("1. Artur 🧤");
    expect(text).toContain("3. Carlos (conv.)");
    expect(text).toContain("*Lista de Espera (1):*");
    expect(text).toContain("1. Miguel");
    expect(text).toContain("https://futeboladas.app/groups/1/matches/2");
  });

  it("formata as equipas sem nunca expor pontos de qualidade", () => {
    const text = formatTeamsForWhatsApp({
      match: {
        title: "Futebolada de Quinta",
        location: "Campo Municipal",
        match_at: "2026-12-03T21:00:00.000Z",
        team_a_name: "Coletes",
        team_b_name: "Sem Coletes",
        score_a: null,
        score_b: null,
      },
      teamA: [
        { display_name: "Artur", is_gk_only: true, is_guest: false },
        { display_name: "Tiago", is_gk_only: false, is_guest: false },
      ],
      teamB: [
        { display_name: "Pedro", is_gk_only: true, is_guest: false },
        { display_name: "Rui", is_gk_only: false, is_guest: true },
      ],
    });

    expect(text).toContain("*Coletes (2)*");
    expect(text).toContain("🧤 Artur");
    expect(text).toContain("*Sem Coletes (2)*");
    expect(text).toContain("• Rui (conv.)");
    expect(text).not.toMatch(/nível|rating|pontos|média/i);
  });
});
