import { formatMatchDateTime } from "@/lib/dates";
import type { Match, MatchParticipant } from "@/types/domain";

/**
 * Formata a convocatória de um jogo para partilha rápida no WhatsApp.
 * Nunca inclui níveis de qualidade (skill_rating).
 */
export function formatCallupForWhatsApp(params: {
  match: Pick<
    Match,
    "title" | "location" | "match_at" | "min_players" | "max_players" | "confirmations_close_at"
  >;
  confirmed: Pick<MatchParticipant, "display_name" | "is_gk_only" | "is_guest">[];
  waitlist: Pick<MatchParticipant, "display_name" | "is_gk_only" | "is_guest">[];
  matchUrl?: string;
}): string {
  const { match, confirmed, waitlist, matchUrl } = params;
  const lines: string[] = [];

  lines.push(`⚽ *${match.title}*`);
  lines.push(`📅 ${formatMatchDateTime(match.match_at)}`);
  if (match.location) {
    lines.push(`📍 ${match.location}`);
  }
  lines.push(`⏰ Confirmações até ${formatMatchDateTime(match.confirmations_close_at)}`);
  lines.push("");
  lines.push(
    `👥 *Confirmados (${confirmed.length}/${match.max_players} · mín. ${match.min_players}):*`
  );

  if (confirmed.length === 0) {
    lines.push("_Ainda sem confirmações_");
  } else {
    confirmed.forEach((p, idx) => {
      const gk = p.is_gk_only ? " 🧤" : "";
      const guest = p.is_guest ? " (conv.)" : "";
      lines.push(`${idx + 1}. ${p.display_name}${gk}${guest}`);
    });
  }

  if (waitlist.length > 0) {
    lines.push("");
    lines.push(`⏳ *Lista de Espera (${waitlist.length}):*`);
    waitlist.forEach((p, idx) => {
      const gk = p.is_gk_only ? " 🧤" : "";
      const guest = p.is_guest ? " (conv.)" : "";
      lines.push(`${idx + 1}. ${p.display_name}${gk}${guest}`);
    });
  }

  if (matchUrl) {
    lines.push("");
    lines.push(`🔗 Confirma aqui: ${matchUrl}`);
  }

  return lines.join("\n");
}

/**
 * Formata as equipas geradas para partilha no WhatsApp.
 * Nunca inclui níveis de qualidade ou pontuações.
 */
export function formatTeamsForWhatsApp(params: {
  match: Pick<
    Match,
    "title" | "location" | "match_at" | "team_a_name" | "team_b_name" | "score_a" | "score_b"
  >;
  teamA: Pick<MatchParticipant, "display_name" | "is_gk_only" | "is_guest">[];
  teamB: Pick<MatchParticipant, "display_name" | "is_gk_only" | "is_guest">[];
}): string {
  const { match, teamA, teamB } = params;
  const lines: string[] = [];

  lines.push(`⚽ *Equipas — ${match.title}*`);
  lines.push(`📅 ${formatMatchDateTime(match.match_at)}`);
  if (match.location) {
    lines.push(`📍 ${match.location}`);
  }

  if (match.score_a !== null && match.score_b !== null) {
    lines.push(`🏁 Resultado: *${match.team_a_name} ${match.score_a} - ${match.score_b} ${match.team_b_name}*`);
  }

  const formatPlayer = (p: Pick<MatchParticipant, "display_name" | "is_gk_only" | "is_guest">) => {
    const icon = p.is_gk_only ? "🧤" : "•";
    const guest = p.is_guest ? " (conv.)" : "";
    return `${icon} ${p.display_name}${guest}`;
  };

  lines.push("");
  lines.push(`🔵 *${match.team_a_name} (${teamA.length})*`);
  teamA.forEach((p) => lines.push(formatPlayer(p)));

  lines.push("");
  lines.push(`🟠 *${match.team_b_name} (${teamB.length})*`);
  teamB.forEach((p) => lines.push(formatPlayer(p)));

  return lines.join("\n");
}
