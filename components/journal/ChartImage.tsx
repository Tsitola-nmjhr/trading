"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function ChartImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(
    path.startsWith("http") ? path : null
  );

  useEffect(() => {
    if (path.startsWith("http")) return;
    let cancelled = false;
    const supabase = createClient();
    supabase.storage
      .from("trade-charts")
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (!cancelled && data?.signedUrl) setUrl(data.signedUrl);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  if (!url) return null;

  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="mt-3 block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Capture du graphique"
        className="max-h-64 rounded-lg border border-slate-800 object-cover"
      />
    </a>
  );
}
