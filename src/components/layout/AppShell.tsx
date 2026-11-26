"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, Settings, LogOut, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface AppShellProps {
  userName?: string | null;
  children: React.ReactNode;
}

export function AppShell({ userName, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#090d12] pb-20 text-slate-100 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d12]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-950">
              <Trophy className="h-4 w-4" />
            </span>
            <span className="text-base text-white">Futeboladas</span>
          </Link>

          <nav className="hidden items-center gap-2 md:flex">
            <Link
              href="/"
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                pathname === "/"
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              Início
            </Link>
            <Link
              href="/settings"
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                pathname === "/settings"
                  ? "bg-emerald-500/15 text-emerald-400"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              Definições & Alertas
            </Link>
            {userName && (
              <span className="ml-2 border-l border-slate-800 pl-3 text-xs text-slate-400">
                {userName}
              </span>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="ml-1 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
              title="Terminar sessão"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </nav>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-rose-300 md:hidden"
            title="Terminar sessão"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-5">{children}</main>

      {/* Navegação inferior fixa em mobile (estilo app nativa) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-2">
          <Link
            href="/"
            className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium ${
              pathname === "/" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Início</span>
          </Link>
          <Link
            href="/settings"
            className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium ${
              pathname === "/settings" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            <Settings className="h-5 w-5" />
            <span>Definições</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
