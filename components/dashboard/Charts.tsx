import type { TradeFeedItem } from "@/lib/supabase/types";
import { chronological, formatR, sessionTotals } from "@/lib/stats";

function smoothPath(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const mid = (p0.x + p1.x) / 2;
    path += ` C ${mid} ${p0.y}, ${mid} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return path;
}

export function CumulativeChart({ trades, label }: { trades: TradeFeedItem[]; label: string }) {
  const ordered = chronological(trades);
  const width = 760;
  const height = 300;
  const left = 48;
  const right = 20;
  const top = 20;
  const bottom = 48;

  const values = ordered.reduce<number[]>(
    (acc, trade) => {
      acc.push(acc[acc.length - 1] + Number(trade.r_result || 0));
      return acc;
    },
    [0]
  );
  const labels = ["Départ", ...ordered.map((t, i) => `#${i + 1} ${t.instrument}`)];

  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(0, ...values);
  const span = maxValue - minValue || 1;
  const paddedMin = minValue - span * 0.08;
  const paddedMax = maxValue + span * 0.12;
  const range = paddedMax - paddedMin;

  const xFor = (i: number) =>
    left + (values.length === 1 ? 0 : (i / (values.length - 1)) * (width - left - right));
  const yFor = (v: number) => top + ((paddedMax - v) / range) * (height - top - bottom);

  const points = values.map((v, i) => ({ x: xFor(i), y: yFor(v) }));
  const line = smoothPath(points);
  const area =
    points.length > 0
      ? `${line} L ${points[points.length - 1].x} ${yFor(paddedMin)} L ${points[0].x} ${yFor(paddedMin)} Z`
      : "";

  const ticks = Array.from({ length: 5 }, (_, i) => paddedMin + (range * i) / 4);
  const labelStep = Math.max(1, Math.ceil(labels.length / 11));
  const total = values[values.length - 1] ?? 0;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0a101b]/90 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Évolution des R cumulés</h2>
          <p className="text-[11px] text-slate-500">
            Performance normalisée sans montants monétaires ({label})
          </p>
        </div>
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
            total >= 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
          }`}
        >
          {formatR(total)}
        </span>
      </div>

      {ordered.length === 0 ? (
        <p className="flex h-64 items-center justify-center text-sm text-slate-500">
          Aucun trade à afficher pour le moment.
        </p>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="mt-3 h-auto w-full"
          role="img"
          aria-label="Courbe des R cumulés"
        >
          <defs>
            <linearGradient id="curveFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={left}
                x2={width - right}
                y1={yFor(tick)}
                y2={yFor(tick)}
                stroke="#1e293b"
                strokeDasharray="3 4"
              />
              <text x={left - 8} y={yFor(tick) + 3} textAnchor="end" fontSize="10" fill="#64748b">
                {formatR(tick, 0)}
              </text>
            </g>
          ))}
          <path d={area} fill="url(#curveFill)" />
          <path d={line} fill="none" stroke="#10b981" strokeWidth="2.5" />
          {points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={i === 0 ? 0 : 3} fill="#34d399" />
          ))}
          {labels.map((text, i) =>
            i % labelStep === 0 || i === labels.length - 1 ? (
              <text
                key={`${text}-${i}`}
                x={xFor(i)}
                y={height - 18}
                textAnchor={i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"}
                fontSize="10"
                fill="#64748b"
              >
                {text}
              </text>
            ) : null
          )}
        </svg>
      )}
    </section>
  );
}

export function SessionChart({ trades }: { trades: TradeFeedItem[] }) {
  const sessions = sessionTotals(trades);
  const width = 320;
  const height = 300;
  const left = 36;
  const right = 12;
  const top = 20;
  const bottom = 40;
  const values = sessions.map((s) => s.value);
  const maxValue = Math.max(0, ...values);
  const minValue = Math.min(0, ...values);
  const span = Math.max(maxValue - minValue, 1);
  const yFor = (v: number) => top + ((maxValue - v) / span) * (height - top - bottom);
  const zero = yFor(0);
  const slot = (width - left - right) / Math.max(sessions.length, 1);
  const barWidth = Math.min(48, slot * 0.55);
  const ticks = Array.from({ length: 5 }, (_, i) => minValue + (span * i) / 4);

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0a101b]/90 p-4">
      <h2 className="text-sm font-semibold text-white">R par session</h2>
      <p className="text-[11px] text-slate-500">Comparaison Londres, New York et Asie</p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-3 h-auto w-full"
        role="img"
        aria-label="Résultat en R par session"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={left}
              x2={width - right}
              y1={yFor(tick)}
              y2={yFor(tick)}
              stroke="#1e293b"
              strokeDasharray="3 4"
            />
            <text x={left - 6} y={yFor(tick) + 3} textAnchor="end" fontSize="10" fill="#64748b">
              {formatR(tick, 0)}
            </text>
          </g>
        ))}
        {sessions.map((session, i) => {
          const x = left + slot * i + (slot - barWidth) / 2;
          const y = yFor(Math.max(session.value, 0));
          const h = Math.abs(yFor(session.value) - zero);
          return (
            <g key={session.key}>
              <rect
                x={x}
                y={session.value >= 0 ? y : zero}
                width={barWidth}
                height={Math.max(h, session.value === 0 ? 0 : 1)}
                rx="3"
                fill={session.value >= 0 ? "#10b981" : "#f43f5e"}
              >
                <title>{`${session.label} : ${formatR(session.value)}`}</title>
              </rect>
              <text
                x={x + barWidth / 2}
                y={height - 16}
                textAnchor="middle"
                fontSize="11"
                fill="#94a3b8"
              >
                {session.label}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}
