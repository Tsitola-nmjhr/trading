import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "@/components/auth/LoginForm";
import { createClient } from "@/lib/supabase/server";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  await connection();
  const params = await searchParams;

  let signedIn = false;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    signedIn = Boolean(user);
  } catch {
    signedIn = false;
  }

  if (signedIn) redirect("/");

  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <LoginForm
      initialError={
        error ? "Le lien de connexion est invalide ou a expiré. Connectez-vous à nouveau." : undefined
      }
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#060910] text-sm text-slate-400">
          Chargement…
        </div>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
