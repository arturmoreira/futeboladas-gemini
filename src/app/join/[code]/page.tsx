import Link from "next/link";
import { Users, Trophy, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { JoinGroupButton } from "@/components/groups/JoinGroupButton";

interface JoinPageProps {
  params: Promise<{ code: string }>;
}

export default async function JoinGroupPage({ params }: JoinPageProps) {
  const { code } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: preview } = await supabase.rpc("get_group_preview_by_invite", {
    p_invite_code: code,
  });

  if (!preview) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090d12] px-4">
        <div className="card w-full max-w-sm p-6 text-center">
          <h1 className="text-lg font-bold text-white">Convite inválido</h1>
          <p className="mt-2 text-sm text-slate-400">
            Este link de convite não existe ou foi alterado pelo administrador.
          </p>
          <Link href="/" className="btn-secondary mt-5 w-full">
            Voltar ao início
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090d12] px-4 py-10">
      <div className="card w-full max-w-sm p-6 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600/20 text-emerald-400">
          <Trophy className="h-7 w-7" />
        </div>

        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
          Convite para Grupo
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">{preview.name}</h1>

        {preview.description && (
          <p className="mt-2 text-sm text-slate-400">{preview.description}</p>
        )}

        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-800/90 px-3 py-1 text-xs text-slate-300">
          <Users className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            {preview.member_count} {preview.member_count === 1 ? "jogador" : "jogadores"}
          </span>
        </div>

        <div className="mt-6">
          {!user ? (
            <Link
              href={`/login?next=${encodeURIComponent(`/join/${code}`)}`}
              className="btn-primary w-full py-3"
            >
              Iniciar sessão para entrar
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : preview.is_member ? (
            <Link href={`/groups/${preview.id}`} className="btn-primary w-full py-3">
              Já és membro — Abrir Grupo
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <JoinGroupButton inviteCode={code} />
          )}
        </div>
      </div>
    </div>
  );
}
