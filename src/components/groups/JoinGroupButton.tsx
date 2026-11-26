"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { joinGroupAction } from "@/lib/actions/groups";

interface JoinGroupButtonProps {
  inviteCode: string;
}

export function JoinGroupButton({ inviteCode }: JoinGroupButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    setError(null);
    setLoading(true);
    const res = await joinGroupAction(inviteCode);
    if (res.error) {
      setError(res.error);
      setLoading(false);
      return;
    }
    if (res.groupId) {
      router.push(`/groups/${res.groupId}`);
      router.refresh();
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={handleJoin}
        disabled={loading}
        className="btn-primary w-full py-3"
      >
        <UserPlus className="h-4 w-4" />
        {loading ? "A entrar..." : "Entrar no Grupo"}
      </button>
      {error && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
