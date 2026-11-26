import { Trophy } from "lucide-react";
import type { PlayerStats } from "@/types/domain";

interface StatsTableProps {
  stats: PlayerStats[];
  completedMatchesCount: number;
}

export function StatsTable({ stats, completedMatchesCount }: StatsTableProps) {
  if (completedMatchesCount === 0) {
    return (
      <div className="card py-10 text-center">
        <Trophy className="mx-auto mb-2 h-8 w-8 text-slate-600" />
        <p className="text-sm font-semibold text-slate-300">Ainda sem jogos concluídos</p>
        <p className="mt-1 text-xs text-slate-500">
          Assim que o administrador registar o resultado final dos jogos, as presenças e
          vitórias aparecem aqui automaticamente.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-400">
        Baseado em <strong>{completedMatchesCount}</strong>{" "}
        {completedMatchesCount === 1 ? "jogo concluído" : "jogos concluídos"}.
      </p>

      <div className="overflow-x-auto rounded-2xl border border-slate-800/90 bg-slate-900/70">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">Jogador</th>
              <th className="px-3 py-3 text-center">Jogos</th>
              <th className="px-3 py-3 text-center text-emerald-400">V</th>
              <th className="px-3 py-3 text-center text-slate-300">E</th>
              <th className="px-3 py-3 text-center text-rose-400">D</th>
              <th className="px-4 py-3 text-right">% Vit.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {stats.map((row, idx) => (
              <tr key={row.user_id} className="hover:bg-slate-800/30">
                <td className="px-4 py-3 font-medium text-white">
                  <span className="mr-2 text-xs text-slate-500">{idx + 1}.</span>
                  {row.display_name}
                  {row.is_gk_only && <span className="ml-1.5 text-xs">🧤</span>}
                </td>
                <td className="px-3 py-3 text-center font-semibold text-slate-200">
                  {row.matches_played}
                </td>
                <td className="px-3 py-3 text-center font-semibold text-emerald-400">
                  {row.wins}
                </td>
                <td className="px-3 py-3 text-center text-slate-400">{row.draws}</td>
                <td className="px-3 py-3 text-center text-rose-400">{row.losses}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-200">
                  {row.matches_played > 0 ? `${Math.round(row.win_rate * 100)}%` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
