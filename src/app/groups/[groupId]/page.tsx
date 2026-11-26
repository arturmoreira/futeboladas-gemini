import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Shield } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { InviteLinkButton } from "@/components/groups/InviteLinkButton";
import { CreateMatchButton } from "@/components/groups/CreateMatchButton";
import { GroupTabs } from "@/components/groups/GroupTabs";
import type {
  AdminMemberRating,
  GroupMember,
  Match,
  PlayerStats,
} from "@/types/domain";

interface GroupPageProps {
  params: Promise<{ groupId: string }>;
}

export default async function GroupPage({ params }: GroupPageProps) {
  const { groupId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: group } = await supabase
    .from("groups")
    .select("*")
    .eq("id", groupId)
    .single();

  if (!group) {
    notFound();
  }

  const { data: membersRaw } = await supabase
    .from("group_members")
    .select("id, group_id, user_id, role, nickname, is_gk_only, joined_at, profiles ( id, display_name, avatar_url )")
    .eq("group_id", groupId)
    .order("joined_at", { ascending: true });

  const members: GroupMember[] = (membersRaw || []).map((m) => {
    const prof = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return {
      id: m.id,
      group_id: m.group_id,
      user_id: m.user_id,
      role: m.role as "admin" | "member",
      nickname: m.nickname,
      is_gk_only: m.is_gk_only,
      joined_at: m.joined_at,
      profile: prof
        ? {
            id: prof.id,
            display_name: prof.display_name,
            avatar_url: prof.avatar_url,
          }
        : undefined,
    };
  });

  const myMembership = members.find((m) => m.user_id === user.id);
  if (!myMembership) {
    notFound();
  }

  const isAdmin = myMembership.role === "admin";

  // SEGURANÇA: só consulta e passa ratings se o utilizador autenticado for admin
  let ratingsByMemberId: Record<string, AdminMemberRating> | undefined;
  if (isAdmin) {
    const { data: ratingsRaw } = await supabase
      .from("member_ratings")
      .select("group_member_id, group_id, skill_rating, admin_notes, updated_by, updated_at")
      .eq("group_id", groupId);

    ratingsByMemberId = {};
    for (const r of ratingsRaw || []) {
      ratingsByMemberId[r.group_member_id] = {
        group_member_id: r.group_member_id,
        group_id: r.group_id,
        skill_rating: Number(r.skill_rating),
        admin_notes: r.admin_notes,
        updated_by: r.updated_by,
        updated_at: r.updated_at,
      };
    }
  }

  const { data: matchesRaw } = await supabase
    .from("matches")
    .select("*, match_participants ( user_id, status, team )")
    .eq("group_id", groupId)
    .order("match_at", { ascending: false });

  type RawMatchPart = { user_id: string | null; status: string; team: string | null };

  const matches = (matchesRaw || []).map((m) => {
    const parts = (m.match_participants || []) as RawMatchPart[];
    return {
      ...(m as unknown as Match),
      confirmedCount: parts.filter((p) => p.status === "confirmed").length,
      waitlistCount: parts.filter((p) => p.status === "waitlist").length,
      _participants: parts,
    };
  });

  // Calcula estatísticas dos membros com base nos jogos concluídos
  const completedMatches = matches.filter(
    (m) => m.status === "completed" && m.score_a !== null && m.score_b !== null
  );

  const statsMap = new Map<string, PlayerStats>();
  for (const m of members) {
    statsMap.set(m.user_id, {
      user_id: m.user_id,
      display_name: m.nickname || m.profile?.display_name || "Jogador",
      is_gk_only: m.is_gk_only,
      matches_played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      win_rate: 0,
    });
  }

  for (const match of completedMatches) {
    const scoreA = match.score_a!;
    const scoreB = match.score_b!;
    for (const p of match._participants) {
      if (p.status !== "confirmed" || !p.user_id || !p.team) continue;
      const row = statsMap.get(p.user_id);
      if (!row) continue;
      row.matches_played++;
      if (scoreA === scoreB) {
        row.draws++;
      } else if ((p.team === "A" && scoreA > scoreB) || (p.team === "B" && scoreB > scoreA)) {
        row.wins++;
      } else {
        row.losses++;
      }
    }
  }

  const stats = Array.from(statsMap.values())
    .map((s) => ({
      ...s,
      win_rate: s.matches_played > 0 ? s.wins / s.matches_played : 0,
    }))
    .sort((a, b) => {
      if (b.matches_played !== a.matches_played) return b.matches_played - a.matches_played;
      return b.win_rate - a.win_rate;
    });

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .single();

  return (
    <AppShell userName={profile?.display_name}>
      <div className="space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-emerald-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar aos grupos
        </Link>

        <div className="card space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-white">{group.name}</h1>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
                    <Shield className="h-3 w-3" />
                    Admin
                  </span>
                )}
              </div>
              {group.description && (
                <p className="mt-1 text-sm text-slate-400">{group.description}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <InviteLinkButton groupName={group.name} inviteCode={group.invite_code} />
              {isAdmin && (
                <CreateMatchButton
                  groupId={group.id}
                  defaultLocation={group.default_location}
                  defaultMinPlayers={group.default_min_players}
                  defaultMaxPlayers={group.default_max_players}
                />
              )}
            </div>
          </div>
        </div>

        <GroupTabs
          groupId={group.id}
          currentUserId={user.id}
          isAdmin={isAdmin}
          matches={matches.map(({ _participants: _ignored, ...rest }) => rest)}
          members={members}
          ratingsByMemberId={ratingsByMemberId}
          stats={stats}
          completedMatchesCount={completedMatches.length}
        />
      </div>
    </AppShell>
  );
}
