import { BarChart3, CheckSquare, ShieldAlert, Target, TrendingUp } from "lucide-react";
import { formatR, type TradeStats } from "@/lib/stats";

export function StatCards({ stats }: { stats: TradeStats }) {
  const cards = [
    {
      label: "R Cumulés",
      value: formatR(stats.cumulativeR),
      detail: `${stats.totalTrades} trade${stats.totalTrades > 1 ? "s" : ""} enregistré${stats.totalTrades > 1 ? "s" : ""}`,
      icon: TrendingUp,
      tone: stats.cumulativeR >= 0 ? "text-emerald-400" : "text-rose-400",
      iconTone: "text-emerald-400 bg-emerald-500/10",
    },
    {
      label: "Espérance (Expectancy)",
      value: formatR(stats.expectancy),
      detail: "Moyenne par trade",
      icon: Target,
      tone: stats.expectancy >= 0 ? "text-emerald-400" : "text-rose-400",
      iconTone: "text-indigo-300 bg-indigo-500/10",
    },
    {
      label: "Taux de réussite",
      value: `${stats.winrate.toFixed(1)}%`,
      detail: `${stats.wins}W / ${stats.losses}L / ${stats.breakeven}BE`,
      icon: BarChart3,
      tone: "text-white",
      iconTone: "text-emerald-400 bg-emerald-500/10",
    },
    {
      label: "Max Drawdown",
      value: formatR(stats.maxDrawdown),
      detail: "Plus forte baisse en R",
      icon: ShieldAlert,
      tone: "text-rose-400",
      iconTone: "text-rose-400 bg-rose-500/10",
    },
    {
      label: "Respect du plan",
      value: `${Math.round(stats.planRespect)}%`,
      detail: "Discipline d'exécution",
      icon: CheckSquare,
      tone: "text-emerald-400",
      iconTone: "text-emerald-400 bg-emerald-500/10",
    },
  ];

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-xl border border-slate-800 bg-[#0a101b]/90 p-4"
        >
          <div className="flex items-start justify-between">
            <span className="text-xs text-slate-400">{card.label}</span>
            <span className={`rounded-md p-1 ${card.iconTone}`}>
              <card.icon size={14} />
            </span>
          </div>
          <div className={`mt-2 text-2xl font-bold ${card.tone}`}>{card.value}</div>
          <div className="mt-1 text-[11px] text-slate-500">{card.detail}</div>
        </div>
      ))}
    </section>
  );
}
