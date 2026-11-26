import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { MatchDetailClient } from "@/components/matches/MatchDetailClient";
import type { Match, MatchParticipant, ParticipantStatus, TeamSide } from "@/types/domain";

interface MatchPageProps {
  params: Promise<{ groupId: string; matchId: string }>;
}

export default async function MatchPage({ params }: MatchPageProps) {
  const { groupId, matchId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: group } = await supabase
    .from("groups")
    .select("id, name")
    .eq("id", groupId)
    .single();

  if (!group) notFound();

  const { data: members } = await supabase
    .from("group_members")
    .select("user_id, role, nickname, is_gk_only, profiles ( display_name, avatar_url )")
    .eq("group_id", groupId);

  const myMembership = (members || []).find((m) => m.user_id === user.id);
  if (!myMembership) notFound();

  const { data: match } = await supabase
    .from("matches")
    .select("*")
    .eq("id", matchId)
    .eq("group_id", groupId)
    .single();

  if (!match) notFound();

  // Nota: nunca carregamos member_ratings nem guest_ratings aqui — os níveis ficam 100% no servidor!
  const { data: partsRaw } = await supabase
    .from("match_participants")
    .select("*")
    .eq("match_id", matchId)
    .order("registered_at", { ascending: true });

  const memberByUserId = new Map((members || []).map((m) => [m.user_id, m]));

  const participants: MatchParticipant[] = (partsRaw || []).map((p) => {
    if (p.user_id) {
      const m = memberByUserId.get(p.user_id);
      const prof = m?.profiles
        ? Array.isArray(m.profiles)
          ? m.profiles[0]
          : m.profiles
        : null;
      return {
        id: p.id,
        match_id: p.match_id,
        user_id: p.user_id,
        guest_name: null,
        guest_is_gk_only: false,
        added_by: p.added_by,
        status: p.status as ParticipantStatus,
        waitlist_position: p.waitlist_position,
        team: p.team as TeamSide | null,
        registered_at: p.registered_at,
        display_name: m?.nickname || prof?.display_name || "Jogador",
        is_gk_only: Boolean(m?.is_gk_only),
        is_guest: false,
        avatar_url: prof?.avatar_url ?? null,
      };
    }

    return {
      id: p.id,
      match_id: p.match_id,
      user_id: null,
      guest_name: p.guest_name,
      guest_is_gk_only: Boolean(p.guest_is_gk_only),
      added_by: p.added_by,
      status: p.status as ParticipantStatus,
      waitlist_position: p.waitlist_position,
      team: p.team as TeamSide | null,
      registered_at: p.registered_at,
      display_name: p.guest_name || "Convidado",
      is_gk_only: Boolean(p.guest_is_gk_only),
      is_guest: true,
    };
  });

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .single();

  return (
    <AppShell userName={profile?.display_name}>
      <div className="space-y-4">
        <Link
          href={`/groups/${groupId}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-emerald-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar a {group.name}
        </Link>

        <MatchDetailClient
          groupId={groupId}
          groupName={group.name}
          currentUserId={user.id}
          isAdmin={myMembership.role === "admin"}
          match={match as Match}
          participants={participants}
        />
      </div>
    </AppShell>
  );
}
