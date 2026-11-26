"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X, Users } from "lucide-react";
import { createGroupAction } from "@/lib/actions/groups";

export function CreateGroupButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [defaultLocation, setDefaultLocation] = useState("");
  const [defaultMinPlayers, setDefaultMinPlayers] = useState(14);
  const [defaultMaxPlayers, setDefaultMaxPlayers] = useState(18);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await createGroupAction({
      name,
      description,
      defaultLocation,
      defaultMinPlayers,
      defaultMaxPlayers,
    });

    if (res.error) {
      setError(res.error);
      setLoading(false);
      return;
    }

    setOpen(false);
    setLoading(false);
    if (res.groupId) {
      router.push(`/groups/${res.groupId}`);
    }
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-primary">
        <Plus className="h-4 w-4" />
        Novo Grupo
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-400" />
                <h2 className="text-lg font-bold text-white">Criar Grupo de Amigos</h2>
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
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Nome do grupo *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Futeboladas de Quinta"
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Descrição (opcional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Futebol 7/8 no sintético todas as semanas"
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Campo habitual (opcional)
                </label>
                <input
                  type="text"
                  value={defaultLocation}
                  onChange={(e) => setDefaultLocation(e.target.value)}
                  placeholder="Ex.: Complexo Desportivo Municipal"
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Mín. jogadores padrão
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={40}
                    value={defaultMinPlayers}
                    onChange={(e) => setDefaultMinPlayers(Number(e.target.value))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Máx. jogadores padrão
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={40}
                    value={defaultMaxPlayers}
                    onChange={(e) => setDefaultMaxPlayers(Number(e.target.value))}
                    className="input-field"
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
                  {loading ? "A criar..." : "Criar Grupo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
