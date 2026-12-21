import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/layout/PageHeader";
import { RiskCalculator } from "@/components/risk/RiskCalculator";
import { getTeamData } from "@/lib/team-data";

async function RiskContent() {
  await connection();
  const data = await getTeamData();

  return (
    <>
      <PageHeader
        title="Calculateur privé"
        subtitle="Vos réglages de risque restent privés"
        trades={data.trades}
      />
      <div className="p-5">
        <RiskCalculator />
      </div>
    </>
  );
}

export default function RiskPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-400">Chargement du calculateur…</div>}>
      <RiskContent />
    </Suspense>
  );
}
