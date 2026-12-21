"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function SignedPdfButton({ filePath }: { filePath: string }) {
  const supabase = createClient();
  const [opening, setOpening] = useState(false);

  async function openPdf() {
    setOpening(true);
    try {
      const { data, error } = await supabase.storage
        .from("team-resources")
        .createSignedUrl(filePath, 3600);
      if (error || !data?.signedUrl) return;
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setOpening(false);
    }
  }

  return (
    <button onClick={openPdf} disabled={opening} className="rounded-md bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-300">
      {opening ? "Ouverture..." : "Ouvrir le PDF"}
    </button>
  );
}