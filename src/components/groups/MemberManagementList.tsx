"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Shield, Trash2, Check, ChevronDown, ChevronUp } from "lucide-react";
import type { AdminMemberRating, GroupMember } from "@/types/domain";
import { removeMemberAction, updateMemberAdminAction } from "@/lib/actions/groups";

interface MemberManagementListProps {
  groupId: string;
  currentUserId: string;
  isAdmin: boolean;
  members: GroupMember[];
  /** Preenchido APENAS quando isAdmin === true (nunca enviado a membros normais) */
  ratingsByMemberId?: Record<string, AdminMemberRating>;
}

export function MemberManagementList({
  groupId,
  currentUserId,
  isAdmin,
  members,
  ratingsByMemberId,
}: MemberManagementListProps) {
  const router = useRouter();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        skillRating: number;
        isGkOnly: boolean;
        role: "admin" | "member";
        nickname: string;
        adminNotes: string;
      }
    >
  >(() => {
    const initial: Record<
      string,
      {
        skillRating: number;
        isGkOnly: boolean;
        role: "admin" | "member";
        nickname: string;
        adminNotes: string;
      }
    > = {};
    for (const m of members) {
      const r = ratingsByMemberId?.[m.id];
      initial[m.id] = {
        skillRating: r ? Number(r.skill_rating) : 5,
        isGkOnly: m.is_gk_only,
        role: m.role,
        nickname: m.nickname || "",
        adminNotes: r?.admin_notes || "",
      };
    }
    return initial;
  });

  async function handleSave(memberId: string) {
    const draft = drafts[memberId];
    if (!draft) return;

    setSavingId(memberId);
    setError(null);
    setFeedback(null);

    const res = await updateMemberAdminAction({
      groupId,
      memberId,
      isGkOnly: draft.isGkOnly,
      role: draft.role,
      nickname: draft.nickname,
      skillRating: draft.skillRating,
      adminNotes: draft.adminNotes,
    });

    setSavingId(null);
    if (res.error) {
      setError(res.error);
      return;
    }

    setFeedback("Alterações guardadas.");
    setExpandedId(null);
    router.refresh();
  }

  async function handleRemove(memberId: string, name: string) {
    if (!confirm(`Remover ${name} deste grupo?`)) return;
    setError(null);
    const res = await removeMemberAction(groupId, memberId);
    if (res.error) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {isAdmin && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <Lock className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            <strong>Modo Administrador:</strong> Os pontos de qualidade (1–10) e notas são
            privados e nunca aparecem para membros normais.
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {feedback}
        </div>
      )}

      <div className="divide-y divide-slate-800/80 overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/70">
        {members.map((member) => {
          const displayName =
            member.nickname || member.profile?.display_name || "Jogador";
          const draft = drafts[member.id];
          const rating = ratingsByMemberId?.[member.id]?.skill_rating;
          const isOpen = expandedId === member.id;

          return (
            <div key={member.id} className="p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">
                      {displayName}
                      {member.user_id === currentUserId && (
                        <span className="ml-1 text-xs font-normal text-slate-400">(tu)</span>
                      )}
                    </span>
                    {member.is_gk_only && (
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                        🧤 Só GR
                      </span>
                    )}
                    {member.role === "admin" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                        <Shield className="h-2.5 w-2.5" />
                        Admin
                      </span>
                    )}
                  </div>
                  {member.nickname && member.profile?.display_name && (
                    <p className="text-xs text-slate-500">{member.profile.display_name}</p>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-bold text-emerald-400"
                      title="Nível privado (só admins)"
                    >
                      <Lock className="h-3 w-3 text-slate-500" />
                      {Number(rating ?? 5).toFixed(1)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : member.id)}
                      className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                      aria-label={`Editar ${displayName}`}
                    >
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              {isAdmin && isOpen && draft && (
                <div className="mt-4 space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <label className="font-medium text-slate-300">
                        Nível de Qualidade (1.0 a 10.0)
                      </label>
                      <span className="font-bold text-emerald-400">
                        {draft.skillRating.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={draft.skillRating}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [member.id]: {
                            ...prev[member.id],
                            skillRating: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        Alcunha no grupo (opcional)
                      </label>
                      <input
                        type="text"
                        value={draft.nickname}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [member.id]: { ...prev[member.id], nickname: e.target.value },
                          }))
                        }
                        placeholder={member.profile?.display_name || ""}
                        className="input-field py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        Papel no grupo
                      </label>
                      <select
                        value={draft.role}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [member.id]: {
                              ...prev[member.id],
                              role: e.target.value as "admin" | "member",
                            },
                          }))
                        }
                        className="input-field py-2 text-xs"
                      >
                        <option value="member">Membro</option>
                        <option value="admin">Administrador</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={draft.isGkOnly}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [member.id]: { ...prev[member.id], isGkOnly: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500"
                    />
                    <span>🧤 Só joga a guarda-redes (garantir distribuição nas equipas)</span>
                  </label>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Notas privadas (só admins)
                    </label>
                    <input
                      type="text"
                      value={draft.adminNotes}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [member.id]: { ...prev[member.id], adminNotes: e.target.value },
                        }))
                      }
                      placeholder="Ex.: bom remate, joga bem na defesa..."
                      className="input-field py-2 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => handleRemove(member.id, displayName)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover
                    </button>
                    <button
                      type="button"
                      disabled={savingId === member.id}
                      onClick={() => handleSave(member.id)}
                      className="btn-primary py-2 text-xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {savingId === member.id ? "A guardar..." : "Guardar"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
