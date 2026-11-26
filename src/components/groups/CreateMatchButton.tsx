"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X, CalendarPlus } from "lucide-react";
import { createMatchAction } from "@/lib/actions/matches";
import { toDateTimeLocalValue } from "@/lib/dates";

interface CreateMatchButtonProps {
  groupId: string;
  defaultLocation: string | null;
  defaultMinPlayers: number;
  defaultMaxPlayers: number;
}

export function CreateMatchButton({
  groupId,
  defaultLocation,
  defaultMinPlayers,
  defaultMaxPlayers,
}: CreateMatchButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Defaults sensatos: jogo daqui a 3 dias às 21:00; confirmações abrem agora e fecham 3h antes
  const makeDefaults = () => {
    const now = new Date();
    const matchDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    matchDate.setHours(21, 0, 0, 0);
    const closeDate = new Date(matchDate.getTime() - 3 * 60 * 60 * 1000);
    return {
      matchAt: toDateTimeLocalValue(matchDate),
      openAt: toDateTimeLocalValue(now),
      closeAt: toDateTimeLocalValue(closeDate),
    };
  };

  const defaults = makeDefaults();
  const [title, setTitle] = useState("Futebolada");
  const [location, setLocation] = useState(defaultLocation || "");
  const [matchAt, setMatchAt] = useState(defaults.matchAt);
  const [confirmationsOpenAt, setConfirmationsOpenAt] = useState(defaults.openAt);
  const [confirmationsCloseAt, setConfirmationsCloseAt] = useState(defaults.closeAt);
  const [minPlayers, setMinPlayers] = useState(defaultMinPlayers);
  const [maxPlayers, setMaxPlayers] = useState(defaultMaxPlayers);
  const [teamAName, setTeamAName] = useState("Coletes");
  const [teamBName, setTeamBName] = useState("Sem Coletes");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await createMatchAction({
      groupId,
      title,
      location,
      matchAt: new Date(matchAt).toISOString(),
      minPlayers,
      maxPlayers,
      confirmationsOpenAt: new Date(confirmationsOpenAt).toISOString(),
      confirmationsCloseAt: new Date(confirmationsCloseAt).toISOString(),
      teamAName,
      teamBName,
    });

    if (res.error) {
      setError(res.error);
      setLoading(false);
      return;
    }

    setOpen(false);
    setLoading(false);
    if (res.matchId) {
      router.push(`/groups/${groupId}/matches/${res.matchId}`);
    }
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs">
        <Plus className="h-4 w-4" />
        Novo Jogo
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarPlus className="h-5 w-5 text-emerald-400" />
                <h2 className="text-lg font-bold text-white">Agendar Novo Jogo</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Título do jogo *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Futebolada de Quinta"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Local / Campo
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Ex.: Campo Municipal"
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Data e hora do jogo *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={matchAt}
                  onChange={(e) => setMatchAt(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Início das confirmações *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={confirmationsOpenAt}
                    onChange={(e) => setConfirmationsOpenAt(e.target.value)}
                    className="input-field text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Fim das confirmações *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={confirmationsCloseAt}
                    onChange={(e) => setConfirmationsCloseAt(e.target.value)}
                    className="input-field text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Mín. jogadores *
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={40}
                    required
                    value={minPlayers}
                    onChange={(e) => setMinPlayers(Number(e.target.value))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Máx. jogadores *
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={40}
                    required
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Nome Equipa A
                  </label>
                  <input
                    type="text"
                    value={teamAName}
                    onChange={(e) => setTeamAName(e.target.value)}
                    className="input-field text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Nome Equipa B
                  </label>
                  <input
                    type="text"
                    value={teamBName}
                    onChange={(e) => setTeamBName(e.target.value)}
                    className="input-field text-xs"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={loading} className="btn-primary">
                  {loading ? "A agendar..." : "Criar Jogo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
