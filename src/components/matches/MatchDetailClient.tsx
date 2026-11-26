"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  MapPin,
  Clock,
  CheckCircle2,
  XCircle,
  Users,
  Share2,
  Shuffle,
  Send,
  UserPlus,
  Trophy,
  AlertTriangle,
  Lock,
  ArrowLeftRight,
  Trash2,
  Check,
  Ban,
} from "lucide-react";
import type { Match, MatchParticipant } from "@/types/domain";
import type { BalancedTeamsMetrics } from "@/lib/balancer/balanceTeams";
import {
  addGuestAction,
  cancelMatchAction,
  cancelRegistrationAction,
  previewBalancedTeamsAction,
  publishTeamsAction,
  recordMatchResultAction,
  registerForMatchAction,
} from "@/lib/actions/matches";
import {
  formatFullDateTime,
  formatMatchDateTime,
  getConfirmationWindowState,
} from "@/lib/dates";
import {
  formatCallupForWhatsApp,
  formatTeamsForWhatsApp,
} from "@/lib/whatsapp/formatters";

interface MatchDetailClientProps {
  groupId: string;
  groupName: string;
  currentUserId: string;
  isAdmin: boolean;
  match: Match;
  participants: MatchParticipant[];
}

export function MatchDetailClient({
  groupId,
  groupName,
  currentUserId,
  isAdmin,
  match,
  participants,
}: MatchDetailClientProps) {
  const router = useRouter();

  const confirmed = participants.filter((p) => p.status === "confirmed");
  const waitlist = participants
    .filter((p) => p.status === "waitlist")
    .sort((a, b) => (a.waitlist_position ?? 999) - (b.waitlist_position ?? 999));
  const declined = participants.filter((p) => p.status === "declined");

  const myRow = participants.find((p) => p.user_id === currentUserId);
  const windowState = getConfirmationWindowState(match);

  const participantById = new Map(participants.map((p) => [p.id, p]));

  const publishedTeamA = confirmed.filter((p) => p.team === "A");
  const publishedTeamB = confirmed.filter((p) => p.team === "B");
  const hasPublishedTeams =
    (match.status === "teams_generated" || match.status === "completed") &&
    (publishedTeamA.length > 0 || publishedTeamB.length > 0);

  // Estados de UI
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  // Formulário de Convidado (admin)
  const [showGuestForm, setShowGuestForm] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestIsGk, setGuestIsGk] = useState(false);
  const [guestRating, setGuestRating] = useState(5);

  // Gerador de Equipas (admin)
  const [allowBeforeClose, setAllowBeforeClose] = useState(false);
  const [previewTeamAIds, setPreviewTeamAIds] = useState<string[] | null>(null);
  const [previewTeamBIds, setPreviewTeamBIds] = useState<string[] | null>(null);
  const [previewMetrics, setPreviewMetrics] = useState<BalancedTeamsMetrics | null>(null);
  const [selectedSwap, setSelectedSwap] = useState<{
    team: "A" | "B";
    id: string;
  } | null>(null);
  const [teamAName, setTeamAName] = useState(match.team_a_name || "Coletes");
  const [teamBName, setTeamBName] = useState(match.team_b_name || "Sem Coletes");

  // Registo de Resultado (admin)
  const [scoreA, setScoreA] = useState<number>(match.score_a ?? 0);
  const [scoreB, setScoreB] = useState<number>(match.score_b ?? 0);

  const isClosed = match.status === "completed" || match.status === "cancelled";
  const canPlayerRegister =
    !isClosed &&
    (isAdmin || (windowState === "open" && match.status === "scheduled"));
  const canPlayerCancel =
    !isClosed &&
    (isAdmin || (windowState !== "closed_before_match" && windowState !== "after_match" && match.status === "scheduled"));

  const canGenerateNow =
    isAdmin &&
    !isClosed &&
    confirmed.length >= 2 &&
    (windowState === "closed_before_match" ||
      windowState === "after_match" ||
      allowBeforeClose);

  async function handleRegister() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await registerForMatchAction(groupId, match.id);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.result?.status === "waitlist") {
      setNotice(
        `Jogo lotado! Ficaste em #${res.result.waitlist_position} na lista de espera.`
      );
    } else {
      setNotice("Presença confirmada!");
    }
    router.refresh();
  }

  async function handleCancel(participantId?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await cancelRegistrationAction(groupId, match.id, participantId);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice(
      res.promotedUserId
        ? "Inscrição cancelada. O próximo jogador da lista de espera foi promovido automaticamente!"
        : "Inscrição cancelada."
    );
    router.refresh();
  }

  async function handleAddGuest(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await addGuestAction({
      groupId,
      matchId: match.id,
      guestName,
      isGkOnly: guestIsGk,
      skillRating: guestRating,
    });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setGuestName("");
    setGuestIsGk(false);
    setGuestRating(5);
    setShowGuestForm(false);
    setNotice(
      res.status === "waitlist"
        ? "Convidado adicionado à lista de espera."
        : "Convidado adicionado aos confirmados!"
    );
    router.refresh();
  }

  async function handleGeneratePreview(reroll = false) {
    setBusy(true);
    setError(null);
    setSelectedSwap(null);

    const res = await previewBalancedTeamsAction({
      groupId,
      matchId: match.id,
      avoidTeamAIds: reroll && previewTeamAIds ? previewTeamAIds : undefined,
      allowBeforeClose,
    });

    setBusy(false);
    if (res.error || !res.teamAIds || !res.teamBIds) {
      setError(res.error || "Não foi possível gerar as equipas.");
      return;
    }

    setPreviewTeamAIds(res.teamAIds);
    setPreviewTeamBIds(res.teamBIds);
    setPreviewMetrics(res.metrics ?? null);
  }

  function handleSwapClick(team: "A" | "B", id: string) {
    if (!previewTeamAIds || !previewTeamBIds) return;

    if (!selectedSwap) {
      setSelectedSwap({ team, id });
      return;
    }

    if (selectedSwap.id === id) {
      setSelectedSwap(null);
      return;
    }

    if (selectedSwap.team === team) {
      setSelectedSwap({ team, id });
      return;
    }

    const idA = selectedSwap.team === "A" ? selectedSwap.id : id;
    const idB = selectedSwap.team === "B" ? selectedSwap.id : id;

    setPreviewTeamAIds(previewTeamAIds.map((x) => (x === idA ? idB : x)));
    setPreviewTeamBIds(previewTeamBIds.map((x) => (x === idB ? idA : x)));
    setSelectedSwap(null);
    setPreviewMetrics(null); // métricas mudaram após troca manual
  }

  async function handlePublishTeams() {
    if (!previewTeamAIds || !previewTeamBIds) return;
    setBusy(true);
    setError(null);
    const res = await publishTeamsAction({
      groupId,
      matchId: match.id,
      teamAIds: previewTeamAIds,
      teamBIds: previewTeamBIds,
      teamAName,
      teamBName,
    });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setPreviewTeamAIds(null);
    setPreviewTeamBIds(null);
    setPreviewMetrics(null);
    setNotice("Equipas publicadas e notificações enviadas aos jogadores!");
    router.refresh();
  }

  async function handleSaveResult(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await recordMatchResultAction({
      groupId,
      matchId: match.id,
      scoreA,
      scoreB,
    });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice("Resultado final guardado e estatísticas atualizadas!");
    router.refresh();
  }

  async function handleCancelMatch() {
    if (!confirm("Tens a certeza que queres cancelar este jogo?")) return;
    setBusy(true);
    setError(null);
    const res = await cancelMatchAction(groupId, match.id);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  async function handleShareWhatsApp() {
    const matchUrl = typeof window !== "undefined" ? window.location.href : undefined;
    const text = hasPublishedTeams
      ? formatTeamsForWhatsApp({
          match,
          teamA: publishedTeamA,
          teamB: publishedTeamB,
        })
      : formatCallupForWhatsApp({
          match,
          confirmed,
          waitlist,
          matchUrl,
        });

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: match.title, text });
        return;
      } catch {
        // Fallback para copiar
      }
    }

    await navigator.clipboard.writeText(text);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 2500);
  }

  const pct = Math.min(100, Math.round((confirmed.length / match.max_players) * 100));
  const belowMinimum = confirmed.length < match.min_players;
  const gkCount = confirmed.filter((p) => p.is_gk_only).length;

  return (
    <div className="space-y-5">
      {/* Cabeçalho do Jogo */}
      <div className="card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              {groupName}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold text-white">{match.title}</h1>
          </div>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="btn-secondary text-xs"
          >
            {copiedWa ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copiado para WhatsApp!
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5 text-emerald-400" />
                {hasPublishedTeams ? "Partilhar Equipas" : "Partilhar Convocatória"}
              </>
            )}
          </button>
        </div>

        <div className="grid gap-2 text-xs text-slate-300 sm:grid-cols-2">
          <p className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-emerald-400" />
            <span className="capitalize">{formatFullDateTime(match.match_at)}</span>
          </p>
          {match.location && (
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-400" />
              <span>{match.location}</span>
            </p>
          )}
          <p className="flex items-center gap-2 sm:col-span-2">
            <Clock className="h-4 w-4 text-slate-400" />
            <span>
              Confirmações: <strong>{formatMatchDateTime(match.confirmations_open_at)}</strong> até{" "}
              <strong>{formatMatchDateTime(match.confirmations_close_at)}</strong>
            </span>
          </p>
        </div>

        {/* Barra de Vagas */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-white">
              <Users className="h-3.5 w-3.5 text-emerald-400" />
              {confirmed.length} / {match.max_players} confirmados
              {gkCount > 0 && (
                <span className="ml-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-300">
                  🧤 {gkCount} GR
                </span>
              )}
            </span>
            <span className="text-slate-400">Mínimo: {match.min_players}</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                belowMinimum ? "bg-amber-500" : "bg-emerald-500"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {belowMinimum && !isClosed && (
            <p className="flex items-center gap-1.5 text-xs text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Faltam {match.min_players - confirmed.length} jogadores para atingir o mínimo.
            </p>
          )}
        </div>

        {/* Resultado Final (se concluído) */}
        {match.status === "completed" && match.score_a !== null && match.score_b !== null && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Resultado Final
            </p>
            <p className="mt-1 text-2xl font-extrabold text-white">
              {match.team_a_name} {match.score_a} — {match.score_b} {match.team_b_name}
            </p>
          </div>
        )}

        {match.status === "cancelled" && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-center text-sm font-semibold text-rose-300">
            Este jogo foi cancelado.
          </div>
        )}

        {/* Botão de Ação do Jogador */}
        {!isClosed && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {myRow?.status === "confirmed" ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3.5 py-2.5 text-sm font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Estás Confirmado!
                </span>
                {canPlayerCancel && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCancel()}
                    className="btn-danger"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancelar Presença
                  </button>
                )}
              </>
            ) : myRow?.status === "waitlist" ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3.5 py-2.5 text-sm font-semibold text-amber-300">
                  ⏳ Lista de Espera (#{myRow.waitlist_position})
                </span>
                {canPlayerCancel && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCancel()}
                    className="btn-danger"
                  >
                    Sair da Lista
                  </button>
                )}
              </>
            ) : canPlayerRegister ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleRegister}
                className="btn-primary w-full py-3 sm:w-auto"
              >
                <CheckCircle2 className="h-4 w-4" />
                {confirmed.length >= match.max_players
                  ? "Entrar na Lista de Espera"
                  : "Confirmar Presença"}
              </button>
            ) : (
              <p className="text-xs text-slate-400">
                {windowState === "before_open"
                  ? `As confirmações abrem em ${formatMatchDateTime(match.confirmations_open_at)}.`
                  : "O prazo de confirmações já fechou."}
              </p>
            )}
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            {notice}
          </p>
        )}
      </div>

      {/* Equipas Publicadas */}
      {hasPublishedTeams && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Equipas Definidas
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="card border-sky-500/30 bg-sky-950/20">
              <h3 className="mb-3 flex items-center justify-between text-base font-bold text-sky-300">
                <span>🔵 {match.team_a_name}</span>
                <span className="text-xs font-normal text-sky-400">
                  {publishedTeamA.length} jogadores
                </span>
              </h3>
              <ul className="space-y-1.5 text-sm">
                {publishedTeamA.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2"
                  >
                    <span className="font-medium text-white">
                      {p.is_gk_only ? "🧤 " : ""}
                      {p.display_name}
                      {p.is_guest && (
                        <span className="ml-1.5 text-xs text-slate-400">(conv.)</span>
                      )}
                    </span>
                    {p.user_id === currentUserId && (
                      <span className="text-[10px] font-bold uppercase text-sky-400">Tu</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card border-orange-500/30 bg-orange-950/20">
              <h3 className="mb-3 flex items-center justify-between text-base font-bold text-orange-300">
                <span>🟠 {match.team_b_name}</span>
                <span className="text-xs font-normal text-orange-400">
                  {publishedTeamB.length} jogadores
                </span>
              </h3>
              <ul className="space-y-1.5 text-sm">
                {publishedTeamB.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-2"
                  >
                    <span className="font-medium text-white">
                      {p.is_gk_only ? "🧤 " : ""}
                      {p.display_name}
                      {p.is_guest && (
                        <span className="ml-1.5 text-xs text-slate-400">(conv.)</span>
                      )}
                    </span>
                    {p.user_id === currentUserId && (
                      <span className="text-[10px] font-bold uppercase text-orange-400">Tu</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Painel de Administrador */}
      {isAdmin && !isClosed && (
        <section className="card space-y-4 border-emerald-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <Lock className="h-4 w-4" />
              Painel do Administrador
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowGuestForm((v) => !v)}
                className="btn-secondary py-1.5 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Adicionar Convidado
              </button>
              <button
                type="button"
                onClick={handleCancelMatch}
                className="btn-danger py-1.5 text-xs"
              >
                <Ban className="h-3.5 w-3.5" />
                Cancelar Jogo
              </button>
            </div>
          </div>

          {/* Form Convidado */}
          {showGuestForm && (
            <form
              onSubmit={handleAddGuest}
              className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4"
            >
              <p className="text-xs font-semibold text-white">
                Adicionar Jogador Convidado (sem conta)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Nome *</label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Ex.: Ricardo (amigo do João)"
                    className="input-field py-2 text-xs"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-400">
                    <span>Nível privado (1–10)</span>
                    <span className="font-bold text-emerald-400">
                      {guestRating.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={guestRating}
                    onChange={(e) => setGuestRating(Number(e.target.value))}
                    className="mt-1.5 w-full accent-emerald-500"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={guestIsGk}
                  onChange={(e) => setGuestIsGk(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                <span>🧤 Só joga a guarda-redes</span>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGuestForm(false)}
                  className="btn-secondary py-1.5 text-xs"
                >
                  Fechar
                </button>
                <button type="submit" disabled={busy} className="btn-primary py-1.5 text-xs">
                  Adicionar
                </button>
              </div>
            </form>
          )}

          {/* Gerador de Equipas */}
          <div className="space-y-3 border-t border-slate-800 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Gerar Equipas Equilibradas
                </h3>
                <p className="text-xs text-slate-400">
                  Aleatório, equilibrado por nível secreto, com guarda-redes distribuídos e
                  menos repetições face aos últimos jogos.
                </p>
              </div>

              <button
                type="button"
                disabled={busy || !canGenerateNow}
                onClick={() => handleGeneratePreview(false)}
                className="btn-primary text-xs"
              >
                <Shuffle className="h-4 w-4" />
                {hasPublishedTeams ? "Gerar Novo Sorteio" : "Gerar Equipas"}
              </button>
            </div>

            {windowState === "open" || windowState === "before_open" ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                <input
                  type="checkbox"
                  checked={allowBeforeClose}
                  onChange={(e) => setAllowBeforeClose(e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-500"
                />
                <span>
                  Antecipar geração antes do fecho das confirmações (
                  {formatMatchDateTime(match.confirmations_close_at)})
                </span>
              </label>
            ) : null}

            {/* Pré-visualização de Equipas (Só Admin) */}
            {previewTeamAIds && previewTeamBIds && (
              <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-slate-950/80 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Pré-visualização (Privada até publicar)
                  </p>
                  {previewMetrics && (
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-300">
                        Equilíbrio: {previewMetrics.balanceScorePct}%
                      </span>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-300">
                        Médias: {previewMetrics.teamAAvg} vs {previewMetrics.teamBAvg}
                      </span>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-300">
                        GRs: {previewMetrics.teamAGkCount} vs {previewMetrics.teamBGkCount}
                      </span>
                    </div>
                  )}
                </div>

                <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-400" />
                  Clica num jogador de uma equipa e depois num jogador da outra para trocar
                  manualmente antes de publicar.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border border-sky-500/30 bg-sky-950/20 p-3">
                    <input
                      type="text"
                      value={teamAName}
                      onChange={(e) => setTeamAName(e.target.value)}
                      className="w-full rounded-lg border border-sky-500/30 bg-slate-900 px-2.5 py-1 text-xs font-bold text-sky-300 focus:outline-none"
                    />
                    <ul className="space-y-1">
                      {previewTeamAIds.map((id) => {
                        const p = participantById.get(id);
                        if (!p) return null;
                        const isSelected = selectedSwap?.id === id;
                        return (
                          <li key={id}>
                            <button
                              type="button"
                              onClick={() => handleSwapClick("A", id)}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                isSelected
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-900/80 text-slate-200 hover:bg-slate-800"
                              }`}
                            >
                              <span>
                                {p.is_gk_only ? "🧤 " : ""}
                                {p.display_name}
                                {p.is_guest ? " (conv.)" : ""}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="space-y-2 rounded-xl border border-orange-500/30 bg-orange-950/20 p-3">
                    <input
                      type="text"
                      value={teamBName}
                      onChange={(e) => setTeamBName(e.target.value)}
                      className="w-full rounded-lg border border-orange-500/30 bg-slate-900 px-2.5 py-1 text-xs font-bold text-orange-300 focus:outline-none"
                    />
                    <ul className="space-y-1">
                      {previewTeamBIds.map((id) => {
                        const p = participantById.get(id);
                        if (!p) return null;
                        const isSelected = selectedSwap?.id === id;
                        return (
                          <li key={id}>
                            <button
                              type="button"
                              onClick={() => handleSwapClick("B", id)}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                isSelected
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-900/80 text-slate-200 hover:bg-slate-800"
                              }`}
                            >
                              <span>
                                {p.is_gk_only ? "🧤 " : ""}
                                {p.display_name}
                                {p.is_guest ? " (conv.)" : ""}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleGeneratePreview(true)}
                    className="btn-secondary text-xs"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    Re-sortear
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePublishTeams}
                    className="btn-primary text-xs"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Publicar Equipas & Notificar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Registar Resultado (quando equipas já foram publicadas) */}
          {hasPublishedTeams && (
            <form
              onSubmit={handleSaveResult}
              className="space-y-3 border-t border-slate-800 pt-3"
            >
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Trophy className="h-4 w-4 text-emerald-400" />
                Registar Resultado Final
              </h3>
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-32">
                  <label className="mb-1 block text-xs text-sky-300">
                    {match.team_a_name}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={scoreA}
                    onChange={(e) => setScoreA(Number(e.target.value))}
                    className="input-field text-center font-bold"
                  />
                </div>
                <span className="pb-2.5 text-lg font-bold text-slate-500">—</span>
                <div className="w-32">
                  <label className="mb-1 block text-xs text-orange-300">
                    {match.team_b_name}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={scoreB}
                    onChange={(e) => setScoreB(Number(e.target.value))}
                    className="input-field text-center font-bold"
                  />
                </div>
                <button type="submit" disabled={busy} className="btn-primary text-xs">
                  Guardar Resultado
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Listas de Inscritos */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Confirmados ({confirmed.length}/{match.max_players})
          </h2>
          {confirmed.length === 0 ? (
            <p className="text-xs text-slate-500">Ainda ninguém confirmou presença.</p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {confirmed.map((p, idx) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between py-2 text-sm"
                >
                  <span className="text-slate-100">
                    <span className="mr-2 text-xs text-slate-500">{idx + 1}.</span>
                    {p.display_name}
                    {p.is_gk_only && <span className="ml-1.5 text-xs">🧤</span>}
                    {p.is_guest && (
                      <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        Convidado
                      </span>
                    )}
                  </span>
                  {isAdmin && !isClosed && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCancel(p.id)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                      title="Remover da convocatória"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <section className="card space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Lista de Espera ({waitlist.length})
            </h2>
            {waitlist.length === 0 ? (
              <p className="text-xs text-slate-500">Sem jogadores em espera.</p>
            ) : (
              <ul className="divide-y divide-slate-800/70">
                {waitlist.map((p, idx) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <span className="text-slate-200">
                      <span className="mr-2 text-xs font-bold text-amber-400">
                        #{idx + 1}
                      </span>
                      {p.display_name}
                      {p.is_gk_only && <span className="ml-1.5 text-xs">🧤</span>}
                      {p.is_guest && (
                        <span className="ml-1.5 text-[10px] text-slate-400">(conv.)</span>
                      )}
                    </span>
                    {isAdmin && !isClosed && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCancel(p.id)}
                        className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                        title="Remover da espera"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {declined.length > 0 && (
            <section className="card space-y-2 opacity-75">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Desistências ({declined.length})
              </h2>
              <p className="text-xs text-slate-400">
                {declined.map((p) => p.display_name).join(", ")}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
