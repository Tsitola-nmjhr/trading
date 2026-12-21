import { Suspense } from "react";
import { connection } from "next/server";
import { SupportLibrary } from "@/components/support/SupportLibrary";
import { firstParam, getTeamData } from "@/lib/team-data";

async function SupportContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; ressource?: string | string[] }>;
}) {
  await connection();
  const [data, params] = await Promise.all([getTeamData(), searchParams]);
  const resourceId = firstParam(params.ressource);

  return (
    <div className="p-4 sm:p-6 sm:pt-4">
      {data.teamId ? (
        <SupportLibrary
          key={resourceId ?? "ressources"}
          teamId={data.teamId}
          userId={data.userId}
          resources={data.resources}
          sharedStorage={data.resourcesAvailable}
          initialQuery={firstParam(params.q) ?? ""}
          initialResourceId={resourceId}
        />
      ) : (
        <p className="card p-6 text-sm text-muted">
          Aucune équipe associée à ce compte. Les ressources sont partagées au sein d&apos;une équipe.
        </p>
      )}
    </div>
  );
}

export default function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; ressource?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Chargement des ressources…</div>}>
      <SupportContent searchParams={searchParams} />
    </Suspense>
  );
}
