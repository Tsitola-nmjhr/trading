import { Suspense } from "react";
import { connection } from "next/server";
import { CertificationBoard } from "@/components/certifications/CertificationBoard";
import { firstParam, getTeamData } from "@/lib/team-data";
import { createClient } from "@/lib/supabase/server";
import type { TeamCertification } from "@/lib/certifications";

async function CertificationsContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  await connection();
  const [data, params] = await Promise.all([getTeamData(), searchParams]);
  let items: TeamCertification[] = [];
  let unavailable = false;
  let loadError: string | null = null;
  let canModerate = false;

  if (data.teamId) {
    const supabase = await createClient();
    const [{ data: rows, error }, { data: membership }] = await Promise.all([
      supabase
        .from("team_certifications")
        .select(
          "id, team_id, author_id, firm_name, title, notes, file_path, file_name, file_size_bytes, mime_type, created_at"
        )
        .eq("team_id", data.teamId)
        .order("created_at", { ascending: false }),
      supabase
        .from("team_members")
        .select("member_role")
        .eq("team_id", data.teamId)
        .eq("user_id", data.userId)
        .maybeSingle(),
    ]);

    if (error) {
      unavailable = true;
      loadError = error.message;
    } else {
      items = (rows ?? []) as TeamCertification[];
    }

    const role = membership && typeof membership === "object" ? String((membership as { member_role?: string }).member_role ?? "") : "";
    canModerate = role === "owner" || role === "admin";
  }

  return (
    <div className="p-4 sm:p-6 sm:pt-4">
      <CertificationBoard
        teamId={data.teamId}
        userId={data.userId}
        members={data.members}
        canModerate={canModerate}
        initialItems={items}
        initialQuery={firstParam(params.q) ?? ""}
        unavailable={unavailable}
        loadError={loadError}
      />
    </div>
  );
}

export default function CertificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Chargement des certifications…</div>}>
      <CertificationsContent searchParams={searchParams} />
    </Suspense>
  );
}
