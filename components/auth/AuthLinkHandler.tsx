"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

export function AuthLinkHandler() {
  useEffect(() => {
    const hash = window.location.hash.startsWith("#")
      ? window.location.hash.slice(1)
      : "";
    if (!hash) return;

    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const type = params.get("type");
    const errorDescription = params.get("error_description");

    const cleanUrl = window.location.pathname + window.location.search;

    if (errorDescription) {
      window.history.replaceState(null, "", cleanUrl);
      window.location.replace(
        `/login?error=${encodeURIComponent("lien")}`
      );
      return;
    }

    if (!accessToken || !refreshToken) return;

    const supabase = createClient();
    supabase.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        window.history.replaceState(null, "", cleanUrl);
        if (error) {
          window.location.replace("/login?error=lien");
          return;
        }

        if (type === "invite" || type === "recovery") {
          window.location.replace("/definir-mot-de-passe");
        } else {
          window.location.replace("/");
        }
      });
  }, []);

  return null;
}
