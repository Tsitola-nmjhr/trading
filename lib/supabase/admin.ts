import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

function getServiceKey() {
  return (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    null
  );
}

export function hasServiceKey() {
  return Boolean(getServiceKey());
}

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = getServiceKey();

  if (!url || !key) {
    throw new Error(
      "Clé secrète Supabase absente : ajoutez SUPABASE_SECRET_KEY dans le fichier .env."
    );
  }

  return createSupabaseClient<Database>(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function configuredAdminEmails() {
  return (process.env.ADMIN_EMAIL ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export async function getAdminStatus() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { user: null, isAdmin: false };

  const email = (user.email ?? "").toLowerCase();
  if (email && configuredAdminEmails().includes(email)) {
    return { user, isAdmin: true };
  }

  const { data, error } = await supabase
    .from("app_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  return { user, isAdmin: !error && Boolean(data) };
}

export async function requireAdmin() {
  const status = await getAdminStatus();
  if (!status.user || !status.isAdmin) {
    throw new Error("Accès réservé à l'administrateur.");
  }
  return status.user;
}
