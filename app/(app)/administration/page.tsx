import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ShieldCheck } from "lucide-react";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { loadAdminData } from "@/lib/admin-data";
import { getAdminStatus, hasServiceKey } from "@/lib/supabase/admin";
import { getTeamData } from "@/lib/team-data";

async function AdministrationContent() {
  await connection();
  const { user, isAdmin } = await getAdminStatus();

  if (!user) redirect("/login");
  if (!isAdmin) notFound();

  const data = await getTeamData();

  let adminData: Awaited<ReturnType<typeof loadAdminData>> | null = null;
  let loadError: string | null = null;

  if (hasServiceKey()) {
    try {
      adminData = await loadAdminData();
    } catch (error) {
      loadError = error instanceof Error ? error.message : "Impossible de charger l'administration.";
    }
  }

  const content = !hasServiceKey() ? (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-amber-200">
      <p className="font-medium">La clé secrète Supabase n&apos;est pas configurée.</p>
      <p className="mt-2">
        La création des utilisateurs et la gestion des équipes ont besoin de la clé secrète du
        projet. Dans Supabase, ouvrez <strong>Project Settings &gt; API Keys</strong>, copiez la
        clé secrète, puis ajoutez cette ligne au fichier <code>.env</code> :
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 px-3 py-2 text-xs text-slate-200">
        SUPABASE_SECRET_KEY=votre_cle_secrete
      </pre>
      <p className="mt-2">Redémarrez ensuite le serveur de développement.</p>
    </div>
  ) : loadError ? (
    <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
      {loadError}
    </p>
  ) : adminData ? (
    <>
      {adminData.error && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Certaines données n&apos;ont pas pu être chargées : {adminData.error}
        </p>
      )}
      <AdminPanel users={adminData.users} teams={adminData.teams} currentUserId={user.id} />
    </>
  ) : null;

  return (
    <>
      <PageHeader title="Administration" trades={data.trades}>
        <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
          <ShieldCheck size={13} />
          Réservé à l&apos;administrateur
        </span>
      </PageHeader>
      <div className="space-y-4 p-5">{content}</div>
    </>
  );
}

export default function AdministrationPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-slate-400">Chargement de l&apos;administration…</div>}
    >
      <AdministrationContent />
    </Suspense>
  );
}
