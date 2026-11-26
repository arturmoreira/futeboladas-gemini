"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";

interface InviteLinkButtonProps {
  groupName: string;
  inviteCode: string;
}

export function InviteLinkButton({ groupName, inviteCode }: InviteLinkButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : process.env.NEXT_PUBLIC_APP_URL || "";
    const url = `${origin}/join/${inviteCode}`;
    const text = `⚽ Junta-te ao grupo *${groupName}* na app Futeboladas:\n${url}`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: `Convite — ${groupName}`, text, url });
        return;
      } catch {
        // Fallback para clipboard se o utilizador cancelar o share nativo
      }
    }

    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <button type="button" onClick={handleCopy} className="btn-secondary text-xs">
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          Link copiado!
        </>
      ) : (
        <>
          <Share2 className="h-3.5 w-3.5" />
          Convidar Amigos
        </>
      )}
    </button>
  );
}
