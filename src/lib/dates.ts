const PT_LOCALE = "pt-PT";

export function formatMatchDate(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(PT_LOCALE, {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(date);
}

export function formatMatchTime(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(PT_LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatMatchDateTime(iso: string): string {
  return `${formatMatchDate(iso)} · ${formatMatchTime(iso)}`;
}

export function formatFullDateTime(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(PT_LOCALE, {
    weekday: "long",
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Converte Date para valor aceite por <input type="datetime-local"> no fuso local */
export function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export type ConfirmationWindowState = "before_open" | "open" | "closed_before_match" | "after_match";

export function getConfirmationWindowState(
  match: {
    confirmations_open_at: string;
    confirmations_close_at: string;
    match_at: string;
  },
  now = new Date()
): ConfirmationWindowState {
  const openAt = new Date(match.confirmations_open_at);
  const closeAt = new Date(match.confirmations_close_at);
  const matchAt = new Date(match.match_at);

  if (now < openAt) return "before_open";
  if (now <= closeAt) return "open";
  if (now <= matchAt) return "closed_before_match";
  return "after_match";
}
