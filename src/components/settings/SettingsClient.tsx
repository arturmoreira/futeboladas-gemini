"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, Check, Send, Smartphone, User } from "lucide-react";
import { updateProfileNameAction } from "@/lib/actions/groups";

interface SettingsClientProps {
  initialName: string;
  email: string;
  vapidPublicKey: string | null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function SettingsClient({
  initialName,
  email,
  vapidPublicKey,
}: SettingsClientProps) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [savingName, setSavingName] = useState(false);
  const [nameMsg, setNameMsg] = useState<string | null>(null);

  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [pushErr, setPushErr] = useState<string | null>(null);

  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window;
    setPushSupported(supported);

    if (supported) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setPushSubscribed(Boolean(sub)))
        .catch(() => {});
    }
  }, []);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setSavingName(true);
    setNameMsg(null);
    const res = await updateProfileNameAction(name);
    setSavingName(false);
    setNameMsg(res.error || "Nome atualizado com sucesso!");
    router.refresh();
  }

  async function handleEnablePush() {
    setPushErr(null);
    setPushMsg(null);

    if (!vapidPublicKey) {
      setPushErr("As chaves VAPID ainda não foram configuradas no servidor.");
      return;
    }

    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushErr("Permissão de notificações recusada no browser.");
        setPushBusy(false);
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Erro ao registar subscrição.");
      }

      setPushSubscribed(true);
      setPushMsg("Notificações ativadas neste dispositivo!");
    } catch (err) {
      setPushErr(err instanceof Error ? err.message : "Erro ao ativar notificações.");
    } finally {
      setPushBusy(false);
    }
  }

  async function handleDisablePush() {
    setPushBusy(true);
    setPushErr(null);
    setPushMsg(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setPushSubscribed(false);
      setPushMsg("Notificações desativadas neste dispositivo.");
    } catch (err) {
      setPushErr(err instanceof Error ? err.message : "Erro ao desativar.");
    } finally {
      setPushBusy(false);
    }
  }

  async function handleTestPush() {
    setPushBusy(true);
    setPushErr(null);
    setPushMsg(null);
    try {
      const res = await fetch("/api/push/subscribe", { method: "PUT" });
      const data = await res.json();
      if (data.sent > 0) {
        setPushMsg("Notificação de teste enviada!");
      } else {
        setPushErr("Nenhuma subscrição ativa encontrada ou VAPID não configurado.");
      }
    } catch {
      setPushErr("Erro ao enviar notificação de teste.");
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Perfil */}
      <section className="card space-y-4">
        <div className="flex items-center gap-2">
          <User className="h-5 w-5 text-emerald-400" />
          <h2 className="text-base font-bold text-white">Perfil</h2>
        </div>

        <form onSubmit={handleSaveName} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Email</label>
            <input
              type="email"
              value={email}
              disabled
              className="input-field cursor-not-allowed opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Nome visível nos grupos
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            {nameMsg ? (
              <span className="text-xs text-emerald-400">{nameMsg}</span>
            ) : (
              <span />
            )}
            <button type="submit" disabled={savingName} className="btn-primary text-xs">
              <Check className="h-4 w-4" />
              {savingName ? "A guardar..." : "Guardar Nome"}
            </button>
          </div>
        </form>
      </section>

      {/* Notificações Web Push */}
      <section className="card space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-emerald-400" />
          <h2 className="text-base font-bold text-white">Notificações Push</h2>
        </div>

        <p className="text-xs text-slate-400">
          Recebe alertas no telemóvel quando abrirem ou estiverem a fechar confirmações,
          quando subires da lista de espera ou quando saírem as equipas.
        </p>

        {!pushSupported ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            Este browser não suporta Web Push nesta janela. Em iPhone/iPad (iOS 16.4+),
            adiciona primeiro a app ao ecrã principal.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {pushSubscribed ? (
              <>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleTestPush}
                  className="btn-primary text-xs"
                >
                  <Send className="h-3.5 w-3.5" />
                  Testar Notificação
                </button>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleDisablePush}
                  className="btn-danger text-xs"
                >
                  <BellOff className="h-3.5 w-3.5" />
                  Desativar
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={pushBusy}
                onClick={handleEnablePush}
                className="btn-primary text-xs"
              >
                <Bell className="h-4 w-4" />
                {pushBusy ? "A ativar..." : "Ativar Notificações neste Dispositivo"}
              </button>
            )}
          </div>
        )}

        {pushMsg && (
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300">
            {pushMsg}
          </p>
        )}
        {pushErr && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
            {pushErr}
          </p>
        )}

        {/* Guia rápido PWA iOS / Android */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-400">
          <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-200">
            <Smartphone className="h-4 w-4 text-emerald-400" />
            Como instalar no telemóvel (PWA)
          </p>
          <ul className="list-disc space-y-1 pl-4">
            <li>
              <strong>Android (Chrome):</strong> Menu ⋮ → <em>Instalar aplicação</em> ou{" "}
              <em>Adicionar ao ecrã inicial</em>.
            </li>
            <li>
              <strong>iPhone / iPad (Safari):</strong> Botão Partilhar ⬆️ →{" "}
              <em>Adicionar ao ecrã principal</em> (necessário no iOS para receber
              notificações push).
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
