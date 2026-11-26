"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  balanceTeams,
  type BalancePlayerInput,
  type BalancedTeamsMetrics,
} from "@/lib/balancer/balanceTeams";
import type { HistoricalMatchTeams } from "@/lib/balancer/history";
import { sendPushToUsers } from "@/lib/push/sendPush";

const createMatchSchema = z
  .object({
    groupId: z.string().uuid(),
    title: z.string().trim().min(2, "Indica um título para o jogo.").max(90),
    location: z.string().trim().max(120).optional().default(""),
    matchAt: z.string().min(1),
    minPlayers: z.coerce.number().int().min(2).max(40),
    maxPlayers: z.coerce.number().int().min(2).max(40),
    confirmationsOpenAt: z.string().min(1),
    confirmationsCloseAt: z.string().min(1),
    teamAName: z.string().trim().min(1).max(40).default("Equipa A"),
    teamBName: z.string().trim().min(1).max(40).default("Equipa B"),
  })
  .refine((d) => d.maxPlayers >= d.minPlayers, {
    message: "O máximo de jogadores tem de ser maior ou igual ao mínimo.",
  })
  .refine((d) => new Date(d.confirmationsCloseAt) > new Date(d.confirmationsOpenAt), {
    message: "O fecho das confirmações tem de ser posterior à abertura.",
  })
  .refine((d) => new Date(d.confirmationsCloseAt) <= new Date(d.matchAt), {
    message: "O fecho das confirmações tem de ser anterior ou igual à hora do jogo.",
  });

export async function createMatchAction(input: z.input<typeof createMatchSchema>) {
  const parsed = createMatchSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Dados do jogo inválidos." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Autenticação necessária." };

  const { data, error } = await supabase
    .from("matches")
    .insert({
      group_id: parsed.data.groupId,
      title: parsed.data.title,
      location: parsed.data.location || null,
      match_at: new Date(parsed.data.matchAt).toISOString(),
      min_players: parsed.data.minPlayers,
      max_players: parsed.data.maxPlayers,
      confirmations_open_at: new Date(parsed.data.confirmationsOpenAt).toISOString(),
      confirmations_close_at: new Date(parsed.data.confirmationsCloseAt).toISOString(),
      team_a_name: parsed.data.teamAName,
      team_b_name: parsed.data.teamBName,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: error?.message || "Não foi possível criar o jogo." };
  }

  revalidatePath(`/groups/${parsed.data.groupId}`);
  revalidatePath("/");
  return { matchId: data.id };
}

export async function registerForMatchAction(groupId: string, matchId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_for_match", {
    p_match_id: matchId,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/groups/${groupId}/matches/${matchId}`);
  revalidatePath(`/groups/${groupId}`);
  revalidatePath("/");
  return { result: data as { status: string; waitlist_position: number | null } };
}

export async function cancelRegistrationAction(
  groupId: string,
  matchId: string,
  participantId?: string
) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_match_registration", {
    p_match_id: matchId,
    p_participant_id: participantId ?? null,
  });

  if (error) {
    return { error: error.message };
  }

  const promotedUserId = (data as { promoted_user_id?: string | null })?.promoted_user_id;
  if (promotedUserId) {
    const { data: match } = await supabase
      .from("matches")
      .select("title")
      .eq("id", matchId)
      .single();

    await sendPushToUsers([promotedUserId], {
      title: "Entraste na convocatória! ⚽",
      body: `Abriu uma vaga em "${match?.title || "Futebolada"}" e subiste da lista de espera!`,
      url: `/groups/${groupId}/matches/${matchId}`,
    });
  }

  revalidatePath(`/groups/${groupId}/matches/${matchId}`);
  revalidatePath(`/groups/${groupId}`);
  revalidatePath("/");
  return { ok: true, promotedUserId: promotedUserId ?? null };
}

const addGuestSchema = z.object({
  groupId: z.string().uuid(),
  matchId: z.string().uuid(),
  guestName: z.string().trim().min(2, "Indica o nome do convidado.").max(60),
  isGkOnly: z.boolean().default(false),
  skillRating: z.coerce.number().min(1).max(10).default(5),
});

export async function addGuestAction(input: z.input<typeof addGuestSchema>) {
  const parsed = addGuestSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Dados do convidado inválidos." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Autenticação necessária." };

  const { data: match, error: matchErr } = await supabase
    .from("matches")
    .select("id, max_players, status")
    .eq("id", parsed.data.matchId)
    .eq("group_id", parsed.data.groupId)
    .single();

  if (matchErr || !match) return { error: "Jogo não encontrado." };
  if (match.status === "completed" || match.status === "cancelled") {
    return { error: "Este jogo já foi encerrado." };
  }

  const { data: existing } = await supabase
    .from("match_participants")
    .select("status, waitlist_position")
    .eq("match_id", parsed.data.matchId)
    .in("status", ["confirmed", "waitlist"]);

  const confirmedCount = (existing || []).filter((p) => p.status === "confirmed").length;
  const maxPos = (existing || []).reduce(
    (acc, p) => Math.max(acc, p.waitlist_position || 0),
    0
  );

  const status = confirmedCount < match.max_players ? "confirmed" : "waitlist";
  const waitlistPosition = status === "waitlist" ? maxPos + 1 : null;

  const { data: inserted, error: insertErr } = await supabase
    .from("match_participants")
    .insert({
      match_id: parsed.data.matchId,
      guest_name: parsed.data.guestName,
      guest_is_gk_only: parsed.data.isGkOnly,
      added_by: user.id,
      status,
      waitlist_position: waitlistPosition,
    })
    .select("id")
    .single();

  if (insertErr || !inserted) {
    return { error: insertErr?.message || "Erro ao adicionar convidado." };
  }

  const rounded = Math.round(parsed.data.skillRating * 2) / 2;
  await supabase.from("guest_ratings").insert({
    participant_id: inserted.id,
    group_id: parsed.data.groupId,
    skill_rating: rounded,
  });

  revalidatePath(`/groups/${parsed.data.groupId}/matches/${parsed.data.matchId}`);
  return { ok: true, status };
}

/**
 * Gera uma pré-visualização equilibrada das equipas NO SERVIDOR (exclusivo para admins).
 * Nunca expõe os níveis individuais a membros normais.
 */
export async function previewBalancedTeamsAction(params: {
  groupId: string;
  matchId: string;
  avoidTeamAIds?: string[];
  allowBeforeClose?: boolean;
}): Promise<{
  error?: string;
  teamAIds?: string[];
  teamBIds?: string[];
  metrics?: BalancedTeamsMetrics;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Autenticação necessária." };

  const { data: membership } = await supabase
    .from("group_members")
    .select("role")
    .eq("group_id", params.groupId)
    .eq("user_id", user.id)
    .single();

  if (!membership || membership.role !== "admin") {
    return { error: "Apenas administradores podem gerar equipas." };
  }

  const { data: match } = await supabase
    .from("matches")
    .select("id, confirmations_close_at, match_at, status")
    .eq("id", params.matchId)
    .eq("group_id", params.groupId)
    .single();

  if (!match) return { error: "Jogo não encontrado." };
  if (match.status === "completed" || match.status === "cancelled") {
    return { error: "Não é possível gerar equipas para um jogo encerrado." };
  }

  const now = new Date();
  if (!params.allowBeforeClose && now < new Date(match.confirmations_close_at)) {
    return {
      error:
        "As confirmações ainda estão abertas. Ativa a opção 'Antecipar geração' se quiseres sortear antes do fecho.",
    };
  }

  // Carrega confirmados
  const { data: participants } = await supabase
    .from("match_participants")
    .select("id, user_id, guest_name, guest_is_gk_only")
    .eq("match_id", params.matchId)
    .eq("status", "confirmed");

  if (!participants || participants.length < 2) {
    return { error: "São necessários pelo menos 2 jogadores confirmados." };
  }

  // Carrega membros + níveis privados (RLS permite porque caller é admin)
  const { data: members } = await supabase
    .from("group_members")
    .select("id, user_id, nickname, is_gk_only, profiles ( display_name )")
    .eq("group_id", params.groupId);

  const { data: memberRatings } = await supabase
    .from("member_ratings")
    .select("group_member_id, skill_rating")
    .eq("group_id", params.groupId);

  const { data: guestRatings } = await supabase
    .from("guest_ratings")
    .select("participant_id, skill_rating")
    .eq("group_id", params.groupId);

  const ratingByMemberId = new Map(
    (memberRatings || []).map((r) => [r.group_member_id, Number(r.skill_rating)])
  );
  const memberByUserId = new Map((members || []).map((m) => [m.user_id, m]));
  const guestRatingByPartId = new Map(
    (guestRatings || []).map((g) => [g.participant_id, Number(g.skill_rating)])
  );

  const balanceInputs: BalancePlayerInput[] = participants.map((p) => {
    if (p.user_id) {
      const m = memberByUserId.get(p.user_id);
      const prof = m?.profiles
        ? Array.isArray(m.profiles)
          ? m.profiles[0]
          : m.profiles
        : null;
      const name = m?.nickname || prof?.display_name || "Jogador";
      const rating = m ? (ratingByMemberId.get(m.id) ?? 5.0) : 5.0;
      return {
        id: p.id,
        userId: p.user_id,
        name,
        skillRating: rating,
        isGkOnly: Boolean(m?.is_gk_only),
      };
    }

    return {
      id: p.id,
      userId: null,
      name: p.guest_name || "Convidado",
      skillRating: guestRatingByPartId.get(p.id) ?? 5.0,
      isGkOnly: Boolean(p.guest_is_gk_only),
    };
  });

  // Carrega últimos 10 jogos do grupo com equipas definidas para reduzir repetições
  const { data: pastMatches } = await supabase
    .from("matches")
    .select("id, match_participants ( user_id, team )")
    .eq("group_id", params.groupId)
    .neq("id", params.matchId)
    .in("status", ["teams_generated", "completed"])
    .order("match_at", { ascending: false })
    .limit(10);

  const recentMatches: HistoricalMatchTeams[] = (pastMatches || []).map((pm) => {
    const parts = (pm.match_participants || []) as Array<{
      user_id: string | null;
      team: string | null;
    }>;
    return {
      matchId: pm.id,
      teamAUserIds: parts
        .filter((x) => x.team === "A" && x.user_id)
        .map((x) => x.user_id as string),
      teamBUserIds: parts
        .filter((x) => x.team === "B" && x.user_id)
        .map((x) => x.user_id as string),
    };
  });

  try {
    const result = balanceTeams(balanceInputs, {
      recentMatches,
      avoidTeamAIds: params.avoidTeamAIds,
    });

    return {
      teamAIds: result.teamA.map((p) => p.id),
      teamBIds: result.teamB.map((p) => p.id),
      metrics: result.metrics,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao gerar equipas." };
  }
}

export async function publishTeamsAction(params: {
  groupId: string;
  matchId: string;
  teamAIds: string[];
  teamBIds: string[];
  teamAName?: string;
  teamBName?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Autenticação necessária." };

  const { data: membership } = await supabase
    .from("group_members")
    .select("role")
    .eq("group_id", params.groupId)
    .eq("user_id", user.id)
    .single();

  if (!membership || membership.role !== "admin") {
    return { error: "Apenas administradores podem publicar equipas." };
  }

  // Limpa equipas anteriores deste jogo
  await supabase
    .from("match_participants")
    .update({ team: null })
    .eq("match_id", params.matchId);

  if (params.teamAIds.length > 0) {
    const { error: errA } = await supabase
      .from("match_participants")
      .update({ team: "A" })
      .eq("match_id", params.matchId)
      .in("id", params.teamAIds);
    if (errA) return { error: errA.message };
  }

  if (params.teamBIds.length > 0) {
    const { error: errB } = await supabase
      .from("match_participants")
      .update({ team: "B" })
      .eq("match_id", params.matchId)
      .in("id", params.teamBIds);
    if (errB) return { error: errB.message };
  }

  const updatePayload: Record<string, unknown> = {
    status: "teams_generated",
    teams_generated_at: new Date().toISOString(),
  };
  if (params.teamAName?.trim()) updatePayload.team_a_name = params.teamAName.trim();
  if (params.teamBName?.trim()) updatePayload.team_b_name = params.teamBName.trim();

  const { data: updatedMatch, error: matchErr } = await supabase
    .from("matches")
    .update(updatePayload)
    .eq("id", params.matchId)
    .eq("group_id", params.groupId)
    .select("title")
    .single();

  if (matchErr) return { error: matchErr.message };

  // Envia notificação Web Push aos confirmados
  const { data: confirmedUsers } = await supabase
    .from("match_participants")
    .select("user_id")
    .eq("match_id", params.matchId)
    .eq("status", "confirmed")
    .not("user_id", "is", null);

  const userIds = (confirmedUsers || [])
    .map((u) => u.user_id)
    .filter((id): id is string => Boolean(id));

  await sendPushToUsers(userIds, {
    title: "Equipas definidas! ⚽",
    body: `Já saíram as equipas para "${updatedMatch?.title || "Futebolada"}". Vê em que equipa ficaste!`,
    url: `/groups/${params.groupId}/matches/${params.matchId}`,
  });

  revalidatePath(`/groups/${params.groupId}/matches/${params.matchId}`);
  revalidatePath(`/groups/${params.groupId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function recordMatchResultAction(params: {
  groupId: string;
  matchId: string;
  scoreA: number;
  scoreB: number;
}) {
  if (params.scoreA < 0 || params.scoreB < 0) {
    return { error: "Os golos não podem ser negativos." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("matches")
    .update({
      score_a: Math.floor(params.scoreA),
      score_b: Math.floor(params.scoreB),
      status: "completed",
    })
    .eq("id", params.matchId)
    .eq("group_id", params.groupId);

  if (error) return { error: error.message };

  revalidatePath(`/groups/${params.groupId}/matches/${params.matchId}`);
  revalidatePath(`/groups/${params.groupId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function cancelMatchAction(groupId: string, matchId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("matches")
    .update({ status: "cancelled" })
    .eq("id", matchId)
    .eq("group_id", groupId);

  if (error) return { error: error.message };

  revalidatePath(`/groups/${groupId}/matches/${matchId}`);
  revalidatePath(`/groups/${groupId}`);
  revalidatePath("/");
  return { ok: true };
}
