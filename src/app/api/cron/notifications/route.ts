import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { sendPushToUsers } from "@/lib/push/sendPush";

/**
 * Endpoint agendado (chamar a cada 10–15 min via cron-job.org ou GitHub Actions gratuito).
 * Autenticação: Header `Authorization: Bearer <CRON_SECRET>` ou query `?secret=<CRON_SECRET>`.
 */
export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}

async function handleCron(request: Request) {
  const expectedSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const urlSecret = new URL(request.url).searchParams.get("secret");

  const provided = authHeader?.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length)
    : urlSecret;

  if (!expectedSecret || provided !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceClient();
  if (!service) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY não configurada." },
      { status: 500 }
    );
  }

  const now = new Date();
  const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const { data: matches } = await service
    .from("matches")
    .select(
      "id, group_id, title, confirmations_open_at, confirmations_close_at, match_at"
    )
    .eq("status", "scheduled")
    .gt("match_at", now.toISOString());

  let notificationsSent = 0;

  for (const match of matches || []) {
    const openAt = new Date(match.confirmations_open_at);
    const closeAt = new Date(match.confirmations_close_at);

    // 1. Confirmações acabaram de abrir
    if (now >= openAt && now < closeAt) {
      const { error: logErr } = await service.from("notification_logs").insert({
        match_id: match.id,
        event_type: "confirmations_open",
      });

      if (!logErr) {
        const { data: members } = await service
          .from("group_members")
          .select("user_id")
          .eq("group_id", match.group_id);

        const userIds = (members || []).map((m) => m.user_id);
        const res = await sendPushToUsers(userIds, {
          title: `Confirmações abertas: ${match.title} ⚽`,
          body: "Garante já a tua vaga antes que lote!",
          url: `/groups/${match.group_id}/matches/${match.id}`,
        });
        notificationsSent += res.sent;
      }
    }

    // 2. Faltam menos de 2h para fechar confirmações (avisa apenas quem ainda não respondeu)
    if (now < closeAt && closeAt <= twoHoursLater) {
      const { error: logErr } = await service.from("notification_logs").insert({
        match_id: match.id,
        event_type: "confirmations_closing_soon",
      });

      if (!logErr) {
        const [{ data: members }, { data: responded }] = await Promise.all([
          service
            .from("group_members")
            .select("user_id")
            .eq("group_id", match.group_id),
          service
            .from("match_participants")
            .select("user_id")
            .eq("match_id", match.id)
            .not("user_id", "is", null),
        ]);

        const respondedSet = new Set(
          (responded || []).map((r) => r.user_id).filter(Boolean)
        );
        const pendingUserIds = (members || [])
          .map((m) => m.user_id)
          .filter((id) => !respondedSet.has(id));

        const res = await sendPushToUsers(pendingUserIds, {
          title: `Última chamada: ${match.title} ⏰`,
          body: "As confirmações fecham em menos de 2 horas. Vais jogar?",
          url: `/groups/${match.group_id}/matches/${match.id}`,
        });
        notificationsSent += res.sent;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    checkedMatches: (matches || []).length,
    notificationsSent,
  });
}
