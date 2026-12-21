import { Suspense } from "react";
import { connection } from "next/server";
import {
  AnalysisCard,
  DistributionChart,
  EvolutionChart,
  KpiCards,
  PopularInstruments,
  RecentTrades,
} from "@/components/dashboard/Overview";
import { PeriodSelect } from "@/components/dashboard/PeriodSelect";
import { PERIODS } from "@/lib/periods";
import { TraderFilter } from "@/components/dashboard/TraderFilter";
import { PageHeader } from "@/components/layout/PageHeader";
import { firstParam, getTeamData } from "@/lib/team-data";
import { computeStats, sessionTotals } from "@/lib/stats";
import { Assistant } from "@/components/dashboard/Assistant";

type SearchParams = Promise<{ trader?: string | string[]; periode?: string | string[] }>;

async function DashboardContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const [data, params] = await Promise.all([getTeamData(), searchParams]);
  const selected = firstParam(params.trader);
  const selectedMember = data.members.find((m) => m.user_id === selected);

  const periodValue = firstParam(params.periode) ?? "30";
  const period = PERIODS.find((p) => p.value === periodValue) ?? PERIODS[1];

  const allTrades = selectedMember
    ? data.trades.filter((t) => t.author_id === selectedMember.user_id)
    : data.trades;

  const now = new Date().getTime();
  const day = 86400000;
  let trades = allTrades;
  let previous: typeof allTrades | null = null;
  if (period.days) {
    const start = now - period.days * day;
    const previousStart = now - period.days * 2 * day;
    trades = allTrades.filter((t) => {
      const time = new Date(t.traded_at).getTime();
      return time >= start && time <= now + day;
    });
    previous = allTrades.filter((t) => {
      const time = new Date(t.traded_at).getTime();
      return time >= previousStart && time < start;
    });
  }

  const stats = computeStats(trades);
  const sessions = sessionTotals(trades);
  const bestSession =
    [...sessions].sort((a, b) => b.value - a.value)[0]?.label ?? "aucune session";

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        subtitle="Vue d'ensemble de vos performances de trading"
        trades={data.trades}
      >
        <PeriodSelect value={period.value} extraParams={{ trader: selectedMember?.user_id }} />
      </PageHeader>

      <div className="space-y-4 p-4 sm:p-6 sm:pt-4">
        {data.errors.length > 0 && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            Certaines données n&apos;ont pas pu être chargées : {data.errors.join(" · ")}
          </div>
        )}

        {!data.teamId ? (
          <div className="card p-6 text-sm">
            <p className="font-medium text-heading">Aucune équipe associée à ce compte.</p>
            <p className="mt-1 text-muted">
              L&apos;administrateur doit ajouter votre compte ({data.email}) à une équipe pour
              afficher les trades partagés.
            </p>
          </div>
        ) : (
          <>
            {data.members.length > 1 && (
              <TraderFilter members={data.members} selected={selectedMember?.user_id} basePath="/" />
            )}
            <KpiCards trades={trades} previous={previous} periodLabel={period.label} />
            <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
              <EvolutionChart trades={trades} now={now} />
              <DistributionChart trades={trades} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(190px,0.6fr)]">
              <PopularInstruments trades={trades} />
              <RecentTrades trades={trades} />
              <AnalysisCard />
            </div>
          </>
        )}
      </div>

      <Assistant
        cumulativeR={stats.cumulativeR}
        expectancy={stats.expectancy}
        winrate={stats.winrate}
        maxDrawdown={stats.maxDrawdown}
        planRespect={stats.planRespect}
        totalTrades={stats.totalTrades}
        bestSession={bestSession}
      />
    </>
  );
}

export default function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Chargement du tableau de bord…</div>}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
