import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/layout/PageHeader";
import { getTeamData } from "@/lib/team-data";
import { formatR } from "@/lib/stats";

async function RankingContent() {
  await connection();
  const data = await getTeamData();

  return (
    <>
      <PageHeader
        title="Analyses & Stats"
        subtitle="Classement des traders de l'équipe en R"
        trades={data.trades}
      />
      <div className="p-5">
        {data.leaderboard.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
            Aucun membre à classer pour le moment.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0a101b]/90">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-800 text-xs text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Rang</th>
                  <th className="px-4 py-3 font-medium">Trader</th>
                  <th className="px-4 py-3 font-medium">R cumulés</th>
                  <th className="px-4 py-3 font-medium">Espérance</th>
                  <th className="px-4 py-3 font-medium">Trades</th>
                  <th className="px-4 py-3 font-medium">Réussite</th>
                  <th className="px-4 py-3 font-medium">Setups A+</th>
                </tr>
              </thead>
              <tbody>
                {data.leaderboard.map((row, index) => (
                  <tr
                    key={row.user_id}
                    className={`border-b border-slate-800/60 last:border-0 ${
                      row.user_id === data.userId ? "bg-emerald-500/5" : ""
                    }`}
                  >
                    <td className="px-4 py-3 text-slate-400">#{index + 1}</td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2 font-medium" style={{ color: row.accent_color }}>
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                          style={{ backgroundColor: row.accent_color }}
                        >
                          {(row.display_name || "?").slice(0, 1).toUpperCase()}
                        </span>
                        {row.display_name}
                        {row.user_id === data.userId && (
                          <span className="text-[10px] text-slate-500">(vous)</span>
                        )}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 font-semibold ${
                        row.cumulative_r >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatR(row.cumulative_r)}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{formatR(row.expectancy_r)}</td>
                    <td className="px-4 py-3 text-slate-300">{row.total_trades}</td>
                    <td className="px-4 py-3 text-slate-300">{row.winrate_pct}%</td>
                    <td className="px-4 py-3 text-slate-300">{row.a_plus_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

export default function RankingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-400">Chargement du classement…</div>}>
      <RankingContent />
    </Suspense>
  );
}
