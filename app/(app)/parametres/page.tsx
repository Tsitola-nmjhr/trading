import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Calculator, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { SignOutButton } from "@/components/layout/SignOutButton";
import { getTeamData } from "@/lib/team-data";
import { getAdminStatus } from "@/lib/supabase/admin";

async function SettingsContent() {
  await connection();
  const [data, admin] = await Promise.all([getTeamData(), getAdminStatus()]);
  const member = data.members.find((m) => m.user_id === data.userId);
  const initial = (data.displayName || "?").slice(0, 1).toUpperCase();

  return (
    <>
      <PageHeader
        title="Paramètres"
        subtitle="Votre compte et l'apparence de l'application"
        trades={data.trades}
        showExport={false}
      />
      <div className="grid gap-4 p-4 sm:p-6 sm:pt-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-heading">Compte</h2>
          <div className="mt-4 flex items-center gap-3">
            <span
              className="on-dark flex h-12 w-12 items-center justify-center rounded-full text-base font-semibold text-white"
              style={{ background: member?.accent_color ?? "linear-gradient(135deg, #3b82f6, #1d4ed8)" }}
            >
              {initial}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-heading">{data.displayName}</div>
              <div className="truncate text-xs text-muted">{data.email}</div>
            </div>
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Équipe</dt>
              <dd className="text-heading">{data.teamId ? data.teamName : "Aucune équipe"}</dd>
            </div>
            {member?.handle && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Identifiant</dt>
                <dd className="text-heading">@{member.handle}</dd>
              </div>
            )}
          </dl>
          <div className="mt-5">
            <SignOutButton />
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-sm font-semibold text-heading">Apparence</h2>
          <p className="mt-1 text-xs text-muted">Choisissez le thème clair ou sombre.</p>
          <div className="mt-4">
            <ThemeToggle />
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-sm font-semibold text-heading">Gestion du risque</h2>
          <p className="mt-1 text-xs text-muted">
            Le calculateur privé conserve vos réglages de risque uniquement pour vous.
          </p>
          <Link
            href="/risk"
            className="btn-primary mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
          >
            <Calculator size={14} />
            Ouvrir le calculateur
          </Link>
        </section>

        {admin.isAdmin && (
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-heading">Administration</h2>
            <p className="mt-1 text-xs text-muted">
              Créez les utilisateurs, gérez les équipes et les affectations.
            </p>
            <Link
              href="/administration"
              className="btn-primary mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <ShieldCheck size={14} />
              Ouvrir l&apos;administration
            </Link>
          </section>
        )}
      </div>
    </>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Chargement…</div>}>
      <SettingsContent />
    </Suspense>
  );
}
