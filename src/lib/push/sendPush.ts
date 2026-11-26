import webpush from "web-push";
import { createServiceClient } from "@/lib/supabase/server";

export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@futeboladas.app";

  if (!publicKey || !privateKey) {
    return false;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

/**
 * Envia notificações Web Push para uma lista de userIds.
 * Limpa automaticamente subscrições expiradas (HTTP 404/410).
 * Falha de forma silenciosa se as chaves VAPID não estiverem configuradas.
 */
export async function sendPushToUsers(
  userIds: string[],
  payload: PushPayload
): Promise<{ sent: number; failed: number }> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { sent: 0, failed: 0 };

  if (!ensureVapidConfigured()) {
    return { sent: 0, failed: 0 };
  }

  const service = createServiceClient();
  if (!service) {
    return { sent: 0, failed: 0 };
  }

  const { data: subs } = await service
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", uniqueIds);

  if (!subs || subs.length === 0) {
    return { sent: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];
  const bodyStr = JSON.stringify(payload);

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyStr
        );
        sent++;
      } catch (err: unknown) {
        failed++;
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? (err as { statusCode?: number }).statusCode
            : undefined;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await service.from("push_subscriptions").delete().in("id", expiredIds);
  }

  return { sent, failed };
}
