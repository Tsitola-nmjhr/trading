"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  Clock,
  PieChart,
  Target,
  TrendingUp,
} from "lucide-react";
import type { TradeFeedItem } from "@/lib/supabase/types";
import { chronological, computeStats, formatR, outcomeOf } from "@/lib/stats";

function Sparkline({ values, color, id }: { values: number[]; color: string; id: string }) {
  const width = 120;
  const height = 44;
  const series = values.length > 1 ? values : [0, ...values, values[0] ?? 0];
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const points = series.map((v, i) => ({
    x: (i / (series.length - 1)) * width,
    y: height - 4 - ((v - min) / span) * (height - 10),
  }));
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-12 w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function KpiCards({
  trades,
  previous,
  periodLabel,
}: {
  trades: TradeFeedItem[];
  previous: TradeFeedItem[] | null;
  periodLabel: string;
}) {
  const stats = computeStats(trades);
  const prev = previous ? computeStats(previous) : null;
  const ordered = chronological(trades);

  const cumulative = ordered.reduce<number[]>((acc, trade) => {
    acc.push((acc[acc.length - 1] ?? 0) + Number(trade.r_result || 0));
    return acc;
  }, []);

  const winrateSeries = ordered.reduce<{ wins: number; decided: number; values: number[] }>(
    (acc, trade) => {
      const outcome = outcomeOf(trade);
      if (outcome === "win") acc.wins += 1;
      if (outcome !== "be") acc.decided += 1;
      acc.values.push(acc.decided ? (acc.wins / acc.decided) * 100 : 0);
      return acc;
    },
    { wins: 0, decided: 0, values: [] }
  ).values;

  const countSeries = ordered.map((_, i) => i + 1);

  const gain = ordered.filter((t) => Number(t.r_result) > 0).reduce((s, t) => s + Number(t.r_result), 0);
  const loss = ordered.filter((t) => Number(t.r_result) < 0).reduce((s, t) => s + Number(t.r_result), 0);

  function delta(current: number, before: number | undefined, suffix: string) {
    if (before === undefined) return null;
    const diff = current - before;
    return {
      up: diff >= 0,
      text: `${diff > 0 ? "+" : ""}${Number(diff.toFixed(1))}${suffix} vs période précédente`,
    };
  }

  const cards = [
    {
      label: "Performance",
      value: formatR(stats.cumulativeR),
      icon: TrendingUp,
      iconClass: "bg-emerald-100 text-emerald-600",
      color: "#10b981",
      series: cumulative,
      delta: delta(stats.cumulativeR, prev?.cumulativeR, "R"),
      tint: "from-emerald-50/80",
    },
    {
      label: "Taux de réussite",
      value: `${stats.winrate.toFixed(1)}%`,
      icon: Target,
      iconClass: "bg-blue-100 text-blue-600",
      color: "#3b82f6",
      series: winrateSeries,
      delta: delta(stats.winrate, prev?.winrate, " pt"),
      tint: "from-blue-50/80",
    },
    {
      label: "Gain / Perte",
      value: formatR(stats.cumulativeR),
      icon: PieChart,
      iconClass: "bg-blue-100 text-blue-600",
      color: "#3b82f6",
      series: cumulative,
      delta: null,
      detail: `Gains ${formatR(gain)} · Pertes ${formatR(loss)}`,
      tint: "from-blue-50/80",
    },
    {
      label: "Trades totaux",
      value: String(stats.totalTrades),
      icon: ArrowDownRight,
      iconClass: "bg-rose-100 text-rose-500",
      color: "#f43f5e",
      series: countSeries,
      delta: delta(stats.totalTrades, prev?.totalTrades, ""),
      tint: "from-rose-50/70",
    },
  ];

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label={`Indicateurs : ${periodLabel}`}>
      {cards.map((card, index) => (
        <div
          key={card.label}
          className={`card relative overflow-hidden bg-gradient-to-br ${card.tint} to-transparent p-4`}
        >
          <div className="flex gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${card.iconClass}`}>
              <card.icon size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted">{card.label}</div>
              <div className="mt-0.5 text-xl font-bold text-heading">{card.value}</div>
            </div>
          </div>
          <div className="mt-1 grid grid-cols-[minmax(0,1fr)_45%] items-end gap-2">
            <div className="min-h-[2rem] text-[10px] leading-tight">
              {card.delta ? (
                <span className={card.delta.up ? "text-emerald-600" : "text-rose-500"}>
                  {card.delta.up ? "↗" : "↘"} {card.delta.text}
                </span>
              ) : (
                <span className="text-muted">{"detail" in card ? card.detail : periodLabel}</span>
              )}
            </div>
            <Sparkline values={card.series} color={card.color} id={`spark-${index}`} />
          </div>
        </div>
      ))}
    </section>
  );
}

const CHART_RANGES = [
  { value: "1M", label: "1M", days: 30 },
  { value: "3M", label: "3M", days: 90 },
  { value: "6M", label: "6M", days: 180 },
  { value: "1A", label: "1A", days: 365 },
  { value: "Tout", label: "Tout", days: null },
] as const;

function smoothPath(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const mid = (p0.x + p1.x) / 2;
    path += ` C ${mid} ${p0.y}, ${mid} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return path;
}

export function EvolutionChart({ trades, now }: { trades: TradeFeedItem[]; now: number }) {
  const [range, setRange] = useState<(typeof CHART_RANGES)[number]["value"]>("Tout");
  const [hover, setHover] = useState<number | null>(null);

  const ordered = useMemo(() => {
    const days = CHART_RANGES.find((r) => r.value === range)?.days ?? null;
    const list = chronological(trades);
    if (!days) return list;
    const from = now - days * 86400000;
    return list.filter((t) => new Date(t.traded_at).getTime() >= from);
  }, [trades, range, now]);

  const width = 720;
  const height = 250;
  const left = 46;
  const right = 18;
  const top = 18;
  const bottom = 32;

  const values = ordered.reduce<number[]>(
    (acc, trade) => {
      acc.push(acc[acc.length - 1] + Number(trade.r_result || 0));
      return acc;
    },
    [0]
  );
  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(0, ...values);
  const span = maxValue - minValue || 1;
  const paddedMin = minValue - span * 0.1;
  const paddedMax = maxValue + span * 0.12;
  const rangeSpan = paddedMax - paddedMin;
  const xFor = (i: number) =>
    left + (values.length === 1 ? (width - left - right) / 2 : (i / (values.length - 1)) * (width - left - right));
  const yFor = (v: number) => top + ((paddedMax - v) / rangeSpan) * (height - top - bottom);
  const points = values.map((v, i) => ({ x: xFor(i), y: yFor(v) }));
  const line = smoothPath(points);
  const base = yFor(paddedMin);
  const area = points.length ? `${line} L ${points[points.length - 1].x} ${base} L ${points[0].x} ${base} Z` : "";
  const ticks = Array.from({ length: 5 }, (_, i) => paddedMin + (rangeSpan * i) / 4);

  const dateLabel = (index: number) => {
    if (index === 0) {
      const first = ordered[0];
      if (!first) return "";
    }
    const trade = ordered[Math.max(0, index - 1)];
    if (!trade) return "";
    return new Date(trade.traded_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  };
  const labelStep = Math.max(1, Math.ceil((values.length - 1) / 5));
  const active = hover ?? points.length - 1;

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-heading">
          <BarChart3 size={16} className="text-[#2563eb]" />
          Évolution des R cumulés
        </h2>
        <div className="flex items-center gap-1 rounded-full bg-[var(--input-bg)] p-0.5 text-[11px]">
          {CHART_RANGES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => {
                setRange(item.value);
                setHover(null);
              }}
              className={`rounded-full px-2.5 py-1 font-medium transition ${
                range === item.value ? "pill-active" : "text-muted hover:text-heading"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {ordered.length === 0 ? (
        <p className="flex h-56 items-center justify-center text-sm text-muted">
          Aucun trade à afficher sur cette période.
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="mt-3 h-auto w-full"
          role="img"
          aria-label="Courbe des R cumulés"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const x = ((event.clientX - rect.left) / rect.width) * width;
            let best = 0;
            points.forEach((p, i) => {
              if (Math.abs(p.x - x) < Math.abs(points[best].x - x)) best = i;
            });
            setHover(best);
          }}
        >
          <defs>
            <linearGradient id="evolution-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width - right} y1={yFor(tick)} y2={yFor(tick)} stroke="var(--grid-line)" />
              <text x={left - 8} y={yFor(tick) + 3} textAnchor="end" fontSize="10" fill="var(--muted)">
                {formatR(tick, 0)}
              </text>
            </g>
          ))}
          <path d={area} fill="url(#evolution-fill)" />
          <path d={line} fill="none" stroke="#1d4ed8" strokeWidth="2.2" />
          {points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={i === active ? 4.5 : 2.6} fill="#1d4ed8" stroke="var(--card)" strokeWidth="1.2" />
          ))}
          {points[active] && (
            <g>
              <line
                x1={points[active].x}
                x2={points[active].x}
                y1={top}
                y2={height - bottom}
                stroke="#93c5fd"
                strokeDasharray="3 3"
              />
              <g
                transform={`translate(${Math.min(Math.max(points[active].x - 34, left), width - right - 68)}, ${Math.max(points[active].y - 30, 2)})`}
              >
                <rect width="68" height="20" rx="6" fill="var(--card)" stroke="var(--card-border)" />
                <circle cx="11" cy="10" r="3.5" fill="#1d4ed8" />
                <text x="20" y="13.5" fontSize="10" fontWeight="600" fill="var(--heading)">
                  {formatR(values[active])}
                </text>
              </g>
            </g>
          )}
          {values.map((_, i) =>
            i > 0 && (i % labelStep === 0 || i === values.length - 1) ? (
              <text
                key={i}
                x={xFor(i)}
                y={height - 10}
                textAnchor={i === values.length - 1 ? "end" : "middle"}
                fontSize="10"
                fill="var(--muted)"
              >
                {dateLabel(i)}
              </text>
            ) : null
          )}
        </svg>
      )}
    </section>
  );
}

export function DistributionChart({ trades }: { trades: TradeFeedItem[] }) {
  const stats = computeStats(trades);
  const total = stats.wins + stats.losses + stats.breakeven;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { label: "Gagnants", value: stats.wins, color: "#10b981" },
    { label: "Perdants", value: stats.losses, color: "#f43f5e" },
    { label: "Breakeven", value: stats.breakeven, color: "#93c5fd" },
  ].filter((s) => s.value > 0 || s.label !== "Breakeven");

  const arcs = segments.reduce<{ label: string; value: number; color: string; length: number; offset: number }[]>(
    (acc, segment) => {
      const length = total ? (segment.value / total) * circumference : 0;
      const offset = acc.reduce((sum, arc) => sum + arc.length, 0);
      acc.push({ ...segment, length, offset });
      return acc;
    },
    []
  );

  return (
    <section className="card p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-heading">
        <PieChart size={16} className="text-[#2563eb]" />
        Répartition des trades
      </h2>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-6">
        <div className="relative h-40 w-40">
          <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
            <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--grid-line)" strokeWidth="18" />
            {arcs.map((arc) => (
              <circle
                key={arc.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth="18"
                strokeDasharray={`${arc.length} ${circumference - arc.length}`}
                strokeDashoffset={-arc.offset}
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold text-heading">{stats.winrate.toFixed(1)}%</span>
            <span className="text-[10px] text-muted">Taux de réussite</span>
          </div>
        </div>
        <ul className="space-y-3 text-xs">
          {segments.map((segment) => (
            <li key={segment.label} className="flex items-center gap-3">
              <span className="h-2 w-2 rounded-full" style={{ background: segment.color }} />
              <span className="w-20 text-muted">{segment.label}</span>
              <span className="font-semibold text-heading">
                {total ? ((segment.value / total) * 100).toFixed(1) : "0.0"}%
              </span>
              <span className="text-muted">({segment.value})</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const INSTRUMENT_COLORS: Record<string, string> = {
  XAUUSD: "#f5b301",
  BTCUSD: "#f7931a",
  ETHUSD: "#627eea",
  EURUSD: "#3b82f6",
};

export function PopularInstruments({ trades }: { trades: TradeFeedItem[] }) {
  const counts = new Map<string, number>();
  for (const trade of trades) counts.set(trade.instrument, (counts.get(trade.instrument) ?? 0) + 1);
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const palette = ["#f5b301", "#f7931a", "#3b82f6", "#3b82f6"];

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-heading">
          <TrendingUp size={16} className="text-[#2563eb]" />
          Instruments populaires
        </h2>
        <Link href="/journal" className="flex items-center gap-1 text-[11px] font-medium text-[#2563eb]">
          Voir plus <ArrowRight size={12} />
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted">Aucun instrument pour le moment.</p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {rows.map(([instrument, count], index) => {
            const pct = trades.length ? (count / trades.length) * 100 : 0;
            const color = INSTRUMENT_COLORS[instrument] ?? palette[index % palette.length];
            return (
              <li key={instrument} className="grid grid-cols-[22px_64px_minmax(0,1fr)_44px] items-center gap-2 text-xs">
                <span
                  className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  style={{ background: color }}
                >
                  {instrument.slice(0, 1)}
                </span>
                <span className="truncate font-medium text-heading">{instrument}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-[var(--grid-line)]">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-[#3b82f6] to-[#1d4ed8]"
                    style={{ width: `${Math.max(pct, 4)}%` }}
                  />
                </span>
                <span className="text-right font-semibold text-heading">{pct.toFixed(1)}%</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function RecentTrades({ trades }: { trades: TradeFeedItem[] }) {
  const recent = [...trades]
    .sort((a, b) => new Date(b.traded_at).getTime() - new Date(a.traded_at).getTime())
    .slice(0, 4);

  return (
    <section className="card min-w-0 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-heading">
          <Clock size={16} className="text-[#2563eb]" />
          Derniers trades
        </h2>
        <Link href="/journal" className="flex items-center gap-1 text-[11px] font-medium text-[#2563eb]">
          Voir tout <ArrowRight size={12} />
        </Link>
      </div>
      {recent.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted">Aucun trade enregistré.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-xs">
            <thead className="text-[11px] text-muted">
              <tr>
                <th className="py-2 pr-2 font-medium">Instrument</th>
                <th className="py-2 pr-2 font-medium">Type</th>
                <th className="py-2 pr-2 font-medium">RR prévu</th>
                <th className="py-2 pr-2 font-medium">Résultat</th>
                <th className="py-2 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((trade) => {
                const r = Number(trade.r_result || 0);
                const color = INSTRUMENT_COLORS[trade.instrument] ?? "#3b82f6";
                return (
                  <tr key={trade.id} className="border-t border-[var(--card-border)]">
                    <td className="py-2.5 pr-2">
                      <span className="flex items-center gap-2 font-medium text-heading">
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white"
                          style={{ background: color }}
                        >
                          {trade.instrument.slice(0, 1)}
                        </span>
                        {trade.instrument}
                      </span>
                    </td>
                    <td className="py-2.5 pr-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                          trade.direction === "short"
                            ? "bg-rose-100 text-rose-600"
                            : "bg-emerald-100 text-emerald-600"
                        }`}
                      >
                        {trade.direction === "short" ? "Sell" : "Buy"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-2 text-heading">{Number(trade.planned_rr || 0).toFixed(1)}</td>
                    <td
                      className={`py-2.5 pr-2 font-semibold ${
                        r > 0 ? "text-emerald-600" : r < 0 ? "text-rose-500" : "text-muted"
                      }`}
                    >
                      {formatR(r, 2)}
                    </td>
                    <td className="py-2.5 text-muted">
                      {new Date(trade.traded_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function AnalysisCard() {
  return (
    <section className="on-dark relative flex min-h-[170px] flex-col justify-end overflow-hidden rounded-2xl bg-gradient-to-br from-[#12163f] via-[#171a52] to-[#1e3a8a] p-5 text-white shadow-lg">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(90deg, transparent 0 8%, rgba(37,99,235,.5) 8% 10%, transparent 10% 18%, rgba(56,189,248,.45) 18% 20%, transparent 20% 30%, rgba(37,99,235,.5) 30% 32%, transparent 32% 44%, rgba(56,189,248,.4) 44% 46%, transparent 46% 58%, rgba(167,139,250,.55) 58% 60%, transparent 60% 72%, rgba(37,99,235,.5) 72% 74%, transparent 74% 86%, rgba(56,189,248,.45) 86% 88%, transparent 88%)",
          maskImage: "linear-gradient(180deg, transparent, black)",
          WebkitMaskImage: "linear-gradient(180deg, transparent, black)",
        }}
      />
      <Target size={44} className="relative mb-2 text-[#bfdbfe]" />
      <p className="on-dark relative text-sm font-semibold leading-snug text-white">
        Tradez intelligemment,
        <br />
        progressez durablement.
      </p>
      <Link
        href="/ranking"
        className="on-dark relative mt-3 inline-flex w-fit items-center gap-1 rounded-full bg-gradient-to-r from-[#3b82f6] to-[#2563eb] px-4 py-1.5 text-xs font-medium text-white"
      >
        Voir vos analyses <ArrowRight size={12} />
      </Link>
    </section>
  );
}
