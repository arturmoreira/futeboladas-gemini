import Link from "next/link";
import { Calendar, ChevronRight, MapPin, Shield, Users, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { CreateGroupButton } from "@/components/groups/CreateGroupButton";
import { formatMatchDateTime } from "@/lib/dates";

export default async function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090d12] p-6">
        <div className="card max-w-md space-y-3 p-6">
          <h1 className="text-xl font-bold text-white">Configuração Pendente</h1>
          <p className="text-sm text-slate-400">
            Copia o ficheiro <code className="text-emerald-400">.env.example</code> para{" "}
            <code className="text-emerald-400">.env.local</code> e preenche as credenciais do teu
            projeto gratuito Supabase.
          </p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .single();

  const { data: memberships } = await supabase
    .from("group_members")
    .select(
      `
      role,
      group:groups (
        id,
        name,
        description,
        default_location,
        default_min_players,
        default_max_players
      )
    `
    )
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false });

  type GroupRow = {
    id: string;
    name: string;
    description: string | null;
    default_location: string | null;
    default_min_players: number;
    default_max_players: number;
  };

  const groups = (memberships || [])
    .map((m) => {
      const g = Array.isArray(m.group) ? m.group[0] : m.group;
      if (!g) return null;
      return { ...(g as GroupRow), role: m.role as "admin" | "member" };
    })
    .filter((g): g is GroupRow & { role: "admin" | "member" } => g !== null);

  const groupIds = groups.map((g) => g.id);

  let upcomingMatches: Array<{
    id: string;
    group_id: string;
    title: string;
    location: string | null;
    match_at: string;
    min_players: number;
    max_players: number;
    status: string;
    confirmedCount: number;
    myStatus: string | null;
    groupName: string;
  }> = [];

  if (groupIds.length > 0) {
    const { data: matches } = await supabase
      .from("matches")
      .select(
        `
        id, group_id, title, location, match_at, min_players, max_players, status,
        match_participants ( user_id, status )
      `
      )
      .in("group_id", groupIds)
      .in("status", ["scheduled", "teams_generated"])
      .gte("match_at", new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString())
      .order("match_at", { ascending: true })
      .limit(6);

    const groupNameMap = new Map(groups.map((g) => [g.id, g.name]));
    upcomingMatches = (matches || []).map((m) => {
      const parts = (m.match_participants || []) as Array<{
        user_id: string | null;
        status: string;
      }>;
      const confirmedCount = parts.filter((p) => p.status === "confirmed").length;
      const mine = parts.find((p) => p.user_id === user.id);
      return {
        id: m.id,
        group_id: m.group_id,
        title: m.title,
        location: m.location,
        match_at: m.match_at,
        min_players: m.min_players,
        max_players: m.max_players,
        status: m.status,
        confirmedCount,
        myStatus: mine?.status ?? null,
        groupName: groupNameMap.get(m.group_id) || "Grupo",
      };
    });
  }

  return (
    <AppShell userName={profile?.display_name}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Olá, {profile?.display_name || "Jogador"} ⚽
            </h1>
            <p className="text-sm text-slate-400">Os teus grupos e próximos jogos</p>
          </div>
          <CreateGroupButton />
        </div>

        {/* Próximos Jogos */}
        {upcomingMatches.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Próximos Jogos
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {upcomingMatches.map((match) => (
                <Link
                  key={match.id}
                  href={`/groups/${match.group_id}/matches/${match.id}`}
                  className="card group block transition hover:border-emerald-500/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-medium text-emerald-400">
                        {match.groupName}
                      </span>
                      <h3 className="mt-0.5 text-base font-bold text-white group-hover:text-emerald-300">
                        {match.title}
                      </h3>
                    </div>
                    {match.status === "teams_generated" ? (
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        Equipas Prontas
                      </span>
                    ) : match.myStatus === "confirmed" ? (
                      <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                        Confirmado
                      </span>
                    ) : match.myStatus === "waitlist" ? (
                      <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        Lista de Espera
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-400">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-500" />
                      {formatMatchDateTime(match.match_at)}
                    </p>
                    {match.location && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-500" />
                        {match.location}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5 text-xs">
                    <span className="font-medium text-slate-300">
                      {match.confirmedCount}/{match.max_players} confirmados{" "}
                      <span className="text-slate-500">(mín. {match.min_players})</span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Meus Grupos */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Os Meus Grupos ({groups.length})
          </h2>

          {groups.length === 0 ? (
            <div className="card flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-white">Ainda não tens nenhum grupo</h3>
              <p className="mt-1 max-w-xs text-sm text-slate-400">
                Cria o primeiro grupo de amigos ou pede o link de convite a quem organiza a vossa
                futebolada.
              </p>
              <div className="mt-5">
                <CreateGroupButton />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {groups.map((group) => (
                <Link
                  key={group.id}
                  href={`/groups/${group.id}`}
                  className="card group flex items-center justify-between gap-3 transition hover:border-emerald-500/50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-base font-bold text-white group-hover:text-emerald-300">
                        {group.name}
                      </h3>
                      {group.role === "admin" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                          <Shield className="h-2.5 w-2.5" />
                          Admin
                        </span>
                      )}
                    </div>
                    {group.description && (
                      <p className="mt-1 truncate text-xs text-slate-400">{group.description}</p>
                    )}
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                      <Users className="h-3.5 w-3.5" />
                      Jogos de {group.default_min_players} a {group.default_max_players} jogadores
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
