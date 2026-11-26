import { Trophy } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = params.next || "/";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090d12] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-lg shadow-emerald-950/60">
            <Trophy className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Futeboladas</h1>
          <p className="mt-1 text-sm text-slate-400">
            Organiza jogos entre amigos com equipas equilibradas
          </p>
        </div>

        <div className="card p-6">
          {params.error && (
            <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              Não foi possível concluir a autenticação. Tenta novamente.
            </div>
          )}
          <LoginForm nextPath={nextPath} />
        </div>

        <p className="mt-5 text-center text-xs text-slate-500">
          Dica: adiciona esta página ao ecrã inicial do telemóvel para a usar como app.
        </p>
      </div>
    </div>
  );
}
