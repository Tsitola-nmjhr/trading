"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function signOut() {
    setLoading(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={loading}
      className="pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-heading disabled:opacity-50"
    >
      <LogOut size={14} />
      {loading ? "Déconnexion..." : "Se déconnecter"}
    </button>
  );
}
