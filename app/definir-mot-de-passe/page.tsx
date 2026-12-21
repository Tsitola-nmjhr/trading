import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SetPasswordForm } from "@/components/auth/SetPasswordForm";
import { createClient } from "@/lib/supabase/server";

async function SetPasswordContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?error=callback");

  return <SetPasswordForm email={user.email ?? ""} />;
}

export default function SetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#060910] text-sm text-slate-400">
          Chargement…
        </div>
      }
    >
      <SetPasswordContent />
    </Suspense>
  );
}
