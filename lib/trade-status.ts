export type TradeStatus = "pending" | "in_progress" | "completed" | "cancelled";

export const TRADE_STATUS_LABELS: Record<TradeStatus, string> = {
  pending: "En attente",
  in_progress: "En cours",
  completed: "Effectué",
  cancelled: "Annulé",
};

const MARKER = /(?:^|\s)\[\[trade-status:(pending|in_progress|completed|cancelled)\]\]/i;

const STATUSES: TradeStatus[] = ["pending", "in_progress", "completed", "cancelled"];

export function isTradeStatus(value: unknown): value is TradeStatus {
  return typeof value === "string" && STATUSES.includes(value as TradeStatus);
}

export function statusFromSetupName(setupName: string | null | undefined): TradeStatus | null {
  const match = setupName?.match(MARKER);
  return match && isTradeStatus(match[1].toLowerCase()) ? (match[1].toLowerCase() as TradeStatus) : null;
}

export function visibleSetupName(setupName: string | null | undefined) {
  if (!setupName) return null;
  const cleaned = setupName.replace(MARKER, "").trim();
  return cleaned || null;
}

export function statusOf(
  trade: { setup_name?: string | null; trade_status?: string | null }
): TradeStatus {
  const marker = statusFromSetupName(trade.setup_name);
  if (marker) return marker;
  if (isTradeStatus(trade.trade_status)) return trade.trade_status;
  return "completed";
}

export function isCompleted(trade: { setup_name?: string | null; trade_status?: string | null }) {
  return statusOf(trade) === "completed";
}

export function isTracked(trade: { setup_name?: string | null; trade_status?: string | null }) {
  return statusOf(trade) !== "completed";
}

export function encodeSetupStatus(
  setupName: string | null | undefined,
  status: TradeStatus
): string | null {
  const visible = visibleSetupName(setupName);
  if (status === "completed") return visible;
  const marker = `[[trade-status:${status}]]`;
  return visible ? `${visible} ${marker}` : marker;
}

export function statusHref(tradeId: string, status: TradeStatus) {
  return status === "completed" ? `/journal?trade=${tradeId}` : `/suivi?trade=${tradeId}`;
}

export function isMissingStatusColumn(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  const message = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase();
  return message.includes("trade_status") && (message.includes("column") || message.includes("schema cache") || message.includes("pgrst204"));
}
