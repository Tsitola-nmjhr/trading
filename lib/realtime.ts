export const REALTIME_EVENT = "tradingmg:realtime";

export interface RealtimeEventDetail {
  table: string;
  eventType: "INSERT" | "UPDATE" | "DELETE" | "*";
}

export function emitRealtimeChange(detail: RealtimeEventDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<RealtimeEventDetail>(REALTIME_EVENT, { detail }));
}

export function onRealtimeChange(
  tables: string[] | "*",
  callback: (detail: RealtimeEventDetail) => void
) {
  function handler(event: Event) {
    const detail = (event as CustomEvent<RealtimeEventDetail>).detail;
    if (!detail) return;
    if (tables === "*" || tables.includes(detail.table)) callback(detail);
  }
  window.addEventListener(REALTIME_EVENT, handler);
  return () => window.removeEventListener(REALTIME_EVENT, handler);
}

export function chatReadKey(userId: string, teamId: string) {
  return `tradingmg:chat-read:${userId}:${teamId}`;
}

export const CHAT_READ_EVENT = "tradingmg:chat-read";
