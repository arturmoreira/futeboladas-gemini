"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Users, BarChart3, MapPin, ChevronRight } from "lucide-react";
import type {
  AdminMemberRating,
  GroupMember,
  Match,
  PlayerStats,
} from "@/types/domain";
import { formatMatchDateTime } from "@/lib/dates";
import { MemberManagementList } from "./MemberManagementList";
import { StatsTable } from "./StatsTable";

interface MatchWithCounts extends Match {
  confirmedCount: number;
  waitlistCount: number;
}

interface GroupTabsProps {
  groupId: string;
  currentUserId: string;
  isAdmin: boolean;
  matches: MatchWithCounts[];
  members: GroupMember[];
  ratingsByMemberId?: Record<string, AdminMemberRating>;
  stats: PlayerStats[];
  completedMatchesCount: number;
}

const STATUS_BADGES: Record<string, { label: string; className: string }> = {
  scheduled: { label: "Agendado", className: "bg-sky-500/20 text-sky-300" },
  teams_generated: { label: "Equipas Prontas", className: "bg-emerald-500/20 text-emerald-300" },
  completed: { label: "Concluído", className: "bg-slate-700 text-slate-300" },
  cancelled: { label: "Cancelado", className: "bg-rose-500/20 text-rose-300" },
};

export function GroupTabs({
  groupId,
  currentUserId,
  isAdmin,
  matches,
  members,
  ratingsByMemberId,
  stats,
  completedMatchesCount,
}: GroupTabsProps) {
  const [tab, setTab] = useState<"matches" | "members" | "stats">("matches");

  const activeMatches = matches.filter(
    (m) => m.status === "scheduled" || m.status === "teams_generated"
  );
  const pastMatches = matches.filter(
    (m) => m.status === "completed" || m.status === "cancelled"
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-800 bg-slate-900/80 p-1">
        <button
          type="button"
          onClick={() => setTab("matches")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
            tab === "matches"
              ? "bg-emerald-600 text-white shadow"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Calendar className="h-3.5 w-3.5" />
          Jogos ({matches.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("members")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
            tab === "members"
              ? "bg-emerald-600 text-white shadow"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Membros ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("stats")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
            tab === "stats"
              ? "bg-emerald-600 text-white shadow"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Estatísticas
        </button>
      </div>

      {tab === "matches" && (
        <div className="space-y-5">
          {matches.length === 0 ? (
            <div className="card py-10 text-center">
              <Calendar className="mx-auto mb-2 h-8 w-8 text-slate-600" />
              <p className="text-sm font-semibold text-slate-300">Ainda sem jogos agendados</p>
              <p className="mt-1 text-xs text-slate-500">
                {isAdmin
                  ? "Clica em 'Novo Jogo' para criar a primeira convocatória."
                  : "Aguarda que um administrador agende o próximo jogo."}
              </p>
            </div>
          ) : (
            <>
              {activeMatches.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Próximos Jogos
                  </h3>
                  {activeMatches.map((match) => {
                    const badge = STATUS_BADGES[match.status] || STATUS_BADGES.scheduled;
                    return (
                      <Link
                        key={match.id}
                        href={`/groups/${groupId}/matches/${match.id}`}
                        className="card group flex items-center justify-between gap-3 transition hover:border-emerald-500/50"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-bold text-white group-hover:text-emerald-300">
                              {match.title}
                            </h4>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">
                            {formatMatchDateTime(match.match_at)}
                            {match.location && (
                              <span className="ml-2 inline-flex items-center gap-1 text-slate-500">
                                <MapPin className="h-3 w-3" />
                                {match.location}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-300">
                            <strong>
                              {match.confirmedCount}/{match.max_players}
                            </strong>{" "}
                            confirmados{" "}
                            <span className="text-slate-500">(mín. {match.min_players})</span>
                            {match.waitlistCount > 0 && (
                              <span className="ml-2 text-amber-400">
                                +{match.waitlistCount} espera
                              </span>
                            )}
                          </p>
                        </div>
                        <ChevronRight className="h-5 w-5 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
                      </Link>
                    );
                  })}
                </div>
              )}

              {pastMatches.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Histórico
                  </h3>
                  {pastMatches.map((match) => {
                    const badge = STATUS_BADGES[match.status] || STATUS_BADGES.completed;
                    return (
                      <Link
                        key={match.id}
                        href={`/groups/${groupId}/matches/${match.id}`}
                        className="card group flex items-center justify-between gap-3 opacity-85 transition hover:border-slate-700 hover:opacity-100"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-semibold text-slate-200">{match.title}</h4>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            {formatMatchDateTime(match.match_at)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {match.score_a !== null && match.score_b !== null && (
                            <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold text-white">
                              {match.score_a} - {match.score_b}
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 text-slate-600" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === "members" && (
        <MemberManagementList
          groupId={groupId}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          members={members}
          ratingsByMemberId={isAdmin ? ratingsByMemberId : undefined}
        />
      )}

      {tab === "stats" && (
        <StatsTable stats={stats} completedMatchesCount={completedMatchesCount} />
      )}
    </div>
  );
}
