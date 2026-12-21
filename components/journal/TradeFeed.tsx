import { ChartImage } from "@/components/journal/ChartImage";
import type { TradeFeedItem } from "@/lib/supabase/types";
import {
  SESSION_LABELS,
  formatR,
  outcomeOf,
  profileOf,
} from "@/lib/stats";

const PLAN_LABELS: Record<string, string> = {
  a_plus: "Setup A+",
  b_setup: "Setup B",
  off_plan: "Hors plan",
};

const EMOTION_LABELS: Record<string, string> = {
  calm: "Calme",
  confident: "Confiant",
  fomo: "FOMO",
  revenge: "Revenge",
  tired: "Fatigué",
};

export function TradeFeed({ trades }: { trades: TradeFeedItem[] }) {
  if (trades.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
        Aucun trade dans le journal pour cette sélection.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {trades.map((trade) => {
        const profile = profileOf(trade);
        const outcome = outcomeOf(trade);
        const r = Number(trade.r_result || 0);
        const date = new Date(trade.traded_at);

        return (
          <article
            key={trade.id}
            className="rounded-xl border border-slate-800 bg-[#0a101b]/90 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                  style={{ backgroundColor: profile?.accent_color ?? "#64748b" }}
                >
                  {(profile?.display_name ?? "?").slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <div className="text-sm font-medium text-white">
                    {profile?.display_name ?? "Trader"}
                    <span className="ml-2 font-semibold text-slate-200">{trade.instrument}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {Number.isNaN(date.getTime())
                      ? ""
                      : date.toLocaleString("fr-FR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                    {" · "}
                    {SESSION_LABELS[trade.session_tag] ?? trade.session_tag}
                  </div>
                </div>
              </div>
              <span
                className={`rounded-md px-2.5 py-1 text-sm font-bold ${
                  r > 0
                    ? "bg-emerald-500/15 text-emerald-300"
                    : r < 0
                      ? "bg-rose-500/15 text-rose-300"
                      : "bg-slate-700/60 text-slate-200"
                }`}
              >
                {formatR(r)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {trade.direction === "short" ? "Short" : "Long"}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                RR prévu {Number(trade.planned_rr || 0)}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {outcome === "win" ? "Gain" : outcome === "loss" ? "Perte" : "Breakeven"}
              </span>
              <span
                className={`rounded px-2 py-0.5 ${
                  trade.plan_status === "off_plan"
                    ? "bg-rose-500/15 text-rose-300"
                    : "bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {PLAN_LABELS[trade.plan_status] ?? trade.plan_status}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                {EMOTION_LABELS[trade.emotion_tag] ?? trade.emotion_tag}
              </span>
              {trade.setup_name && (
                <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                  {trade.setup_name}
                </span>
              )}
            </div>

            {trade.notes && (
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">{trade.notes}</p>
            )}

            {trade.chart_image_url && <ChartImage path={trade.chart_image_url} />}
          </article>
        );
      })}
    </div>
  );
}
