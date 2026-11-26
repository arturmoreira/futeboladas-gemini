import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/AppShell";
import { SettingsClient } from "@/components/settings/SettingsClient";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .single();

  return (
    <AppShell userName={profile?.display_name}>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Definições & Alertas</h1>
          <p className="text-sm text-slate-400">
            Gere o teu perfil e as notificações push neste telemóvel
          </p>
        </div>

        <SettingsClient
          initialName={profile?.display_name || ""}
          email={user.email || ""}
          vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null}
        />
      </div>
    </AppShell>
  );
}
