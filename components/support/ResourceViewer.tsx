"use client";

import { useEffect, useState } from "react";
import { ExternalLink, FileText, Link as LinkIcon, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getYouTubeEmbedUrl, getYouTubeId } from "@/lib/youtube";
import type { TeamResource } from "@/lib/supabase/types";

function safeHref(url: string | null | undefined) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith("data:application/pdf")) return url;
  return null;
}

export function ResourceViewer({ resource }: { resource: TeamResource }) {
  const isPdf = resource.resource_type === "pdf";
  const youtubeEmbed = getYouTubeEmbedUrl(resource.external_url ?? "");
  const isYouTube = Boolean(getYouTubeId(resource.external_url));
  const href = safeHref(resource.external_url);
  const directPdf = isPdf && !resource.file_path ? href : null;

  const [pdfUrl, setPdfUrl] = useState<string | null>(directPdf);
  const [loading, setLoading] = useState(isPdf && Boolean(resource.file_path));
  const [error, setError] = useState<string | null>(
    isPdf && !resource.file_path && !href ? "Ce document n'est pas disponible." : null
  );

  useEffect(() => {
    if (!isPdf || !resource.file_path) return;
    let cancelled = false;
    const supabase = createClient();
    supabase.storage
      .from("team-resources")
      .createSignedUrl(resource.file_path, 3600)
      .then(({ data, error: signedError }) => {
        if (cancelled) return;
        if (signedError || !data?.signedUrl) {
          setError(signedError?.message ?? "Impossible d'ouvrir le document.");
        } else {
          setPdfUrl(data.signedUrl);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isPdf, resource.file_path]);

  if (isPdf) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        {pdfUrl && (
          <div className="flex justify-end">
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:text-[#2563eb]"
            >
              <ExternalLink size={13} />
              Ouvrir dans un nouvel onglet
            </a>
          </div>
        )}
        {loading && (
          <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted">
            <Loader2 size={18} className="animate-spin" />
            Chargement du document…
          </div>
        )}
        {error && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-rose-500">
            <FileText size={28} />
            {error}
          </div>
        )}
        {!loading && !error && pdfUrl && (
          <iframe
            src={pdfUrl}
            title={resource.title}
            className="min-h-[60vh] w-full flex-1 rounded-xl border border-[var(--card-border)] bg-white"
          />
        )}
      </div>
    );
  }

  if (isYouTube && youtubeEmbed) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2">
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
            <iframe
              src={`${youtubeEmbed}${youtubeEmbed.includes("?") ? "&" : "?"}autoplay=1`}
              title={resource.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        </div>
        {href && (
          <div className="flex justify-end">
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:text-[#2563eb]"
            >
              <ExternalLink size={13} />
              Ouvrir sur YouTube
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-4 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2563eb]/10 text-[#2563eb]">
        <LinkIcon size={28} />
      </span>
      {href ? (
        <>
          <p className="max-w-full break-all px-4 text-sm text-muted">{href}</p>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold"
          >
            <ExternalLink size={15} />
            Ouvrir le lien
          </a>
        </>
      ) : (
        <p className="text-sm text-muted">Ce lien n&apos;est pas disponible.</p>
      )}
    </div>
  );
}
