import type { LeaderboardRow, Outcome, TradeFeedItem } from "@/lib/supabase/types";

export interface Member {
  user_id: string;
  display_name: string;
  handle: string;
  accent_color: string;
}

export function formatR(value: number, digits = 1) {
  const rounded = Number(value.toFixed(digits));
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(digits);
  return `${rounded > 0 ? "+" : ""}${text}R`;
}

export function profileOf(trade: TradeFeedItem) {
  if (Array.isArray(trade.profiles)) return trade.profiles[0] ?? null;
  return trade.profiles ?? null;
}

export function outcomeOf(trade: Pick<TradeFeedItem, "outcome" | "r_result">): Outcome {
  if (trade.outcome === "win" || trade.outcome === "loss" || trade.outcome === "be") {
    return trade.outcome;
  }
  const r = Number(trade.r_result);
  if (r > 0) return "win";
  if (r < 0) return "loss";
  return "be";
}

export function chronological(trades: TradeFeedItem[]) {
  return [...trades].sort(
    (a, b) => new Date(a.traded_at).getTime() - new Date(b.traded_at).getTime()
  );
}

export interface TradeStats {
  totalTrades: number;
  cumulativeR: number;
  expectancy: number;
  wins: number;
  losses: number;
  breakeven: number;
  winrate: number;
  maxDrawdown: number;
  planRespect: number;
  aPlusPct: number;
}

export function computeStats(trades: TradeFeedItem[]): TradeStats {
  const ordered = chronological(trades);
  const totalTrades = ordered.length;
  const cumulativeR = ordered.reduce((sum, t) => sum + Number(t.r_result || 0), 0);

  let wins = 0;
  let losses = 0;
  let breakeven = 0;
  for (const trade of ordered) {
    const outcome = outcomeOf(trade);
    if (outcome === "win") wins += 1;
    else if (outcome === "loss") losses += 1;
    else breakeven += 1;
  }

  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const trade of ordered) {
    equity += Number(trade.r_result || 0);
    peak = Math.max(peak, equity);
    maxDrawdown = Math.min(maxDrawdown, equity - peak);
  }

  const decided = wins + losses;
  const onPlan = ordered.filter((t) => t.plan_status !== "off_plan").length;
  const aPlus = ordered.filter((t) => t.plan_status === "a_plus").length;

  return {
    totalTrades,
    cumulativeR,
    expectancy: totalTrades ? cumulativeR / totalTrades : 0,
    wins,
    losses,
    breakeven,
    winrate: decided ? (wins / decided) * 100 : 0,
    maxDrawdown,
    planRespect: totalTrades ? (onPlan / totalTrades) * 100 : 0,
    aPlusPct: totalTrades ? (aPlus / totalTrades) * 100 : 0,
  };
}

export function computeLeaderboard(
  trades: TradeFeedItem[],
  members: Member[],
  teamId: string
): LeaderboardRow[] {
  return members
    .map((member) => {
      const own = trades.filter((t) => t.author_id === member.user_id);
      const stats = computeStats(own);
      return {
        team_id: teamId,
        user_id: member.user_id,
        display_name: member.display_name,
        handle: member.handle,
        accent_color: member.accent_color,
        total_trades: stats.totalTrades,
        cumulative_r: Number(stats.cumulativeR.toFixed(2)),
        expectancy_r: Number(stats.expectancy.toFixed(2)),
        winrate_pct: Number(stats.winrate.toFixed(1)),
        a_plus_pct: Number(stats.aPlusPct.toFixed(1)),
      };
    })
    .sort((a, b) => b.cumulative_r - a.cumulative_r);
}

export const SESSION_LABELS: Record<string, string> = {
  london: "Londres",
  ny: "New York",
  asian: "Asie",
  overlap: "Chevauchement",
  other: "Autre",
};

export function sessionTotals(trades: TradeFeedItem[]) {
  const order = ["london", "ny", "asian", "overlap", "other"];
  const totals = new Map<string, number>();
  for (const trade of trades) {
    const key = trade.session_tag || "other";
    totals.set(key, (totals.get(key) ?? 0) + Number(trade.r_result || 0));
  }
  return order
    .filter((key) => totals.has(key) || ["london", "ny", "asian"].includes(key))
    .map((key) => ({
      key,
      label: SESSION_LABELS[key] ?? key,
      value: Number((totals.get(key) ?? 0).toFixed(2)),
    }));
}
