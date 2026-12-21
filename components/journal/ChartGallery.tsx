"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, ImageOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isStoredImage } from "@/lib/trade-images";

function useSignedUrls(paths: string[]) {
  const key = paths.join("|");
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const list = key ? key.split("|") : [];
    if (list.length === 0) return;
    let cancelled = false;
    const direct: Record<string, string> = {};
    const stored: string[] = [];
    for (const path of list) {
      if (isStoredImage(path)) stored.push(path);
      else direct[path] = path;
    }

    if (stored.length === 0) return;

    const supabase = createClient();
    supabase.storage
      .from("trade-charts")
      .createSignedUrls(stored, 3600)
      .then(({ data }) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        for (const item of data ?? []) {
          if (item.path && item.signedUrl) next[item.path] = item.signedUrl;
        }
        setUrls(next);
      });

    return () => {
      cancelled = true;
    };
  }, [key]);

  const direct: Record<string, string> = {};
  for (const path of paths) {
    if (!isStoredImage(path)) direct[path] = path;
  }
  return { ...urls, ...direct };
}

export function ChartGallery({
  paths,
  variant = "card",
  onExpand,
}: {
  paths: string[];
  variant?: "card" | "detail";
  onExpand?: () => void;
}) {
  const urls = useSignedUrls(paths);
  const [index, setIndex] = useState(0);
  const current = paths[Math.min(index, Math.max(paths.length - 1, 0))];
  const url = current ? urls[current] : undefined;

  if (paths.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-gradient-to-br from-[#0b1533] to-[#14265c] text-blue-200/50 ${
          variant === "card" ? "h-40" : "h-64"
        }`}
      >
        <span className="flex flex-col items-center gap-1 text-xs">
          <ImageOff size={22} />
          Aucune capture
        </span>
      </div>
    );
  }

  return (
    <div
      className={`group relative overflow-hidden rounded-xl bg-[#0b1533] ${
        variant === "card" ? "h-40" : "h-[min(60vh,520px)]"
      }`}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={`Capture ${index + 1} sur ${paths.length}`}
          className={`h-full w-full ${variant === "card" ? "object-cover" : "object-contain"}`}
        />
      ) : (
        <div className="h-full w-full animate-pulse bg-white/5" />
      )}

      {onExpand && (
        <button
          type="button"
          onClick={onExpand}
          aria-label="Agrandir"
          className="absolute right-2 top-2 rounded-md bg-black/55 p-1.5 text-white hover:bg-black/75"
        >
          <Expand size={14} />
        </button>
      )}

      {paths.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + paths.length) % paths.length)}
            aria-label="Image précédente"
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1 text-white hover:bg-black/75"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % paths.length)}
            aria-label="Image suivante"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1 text-white hover:bg-black/75"
          >
            <ChevronRight size={16} />
          </button>
          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/55 px-2 py-1">
            {paths.map((path, i) => (
              <button
                key={`${path}-${i}`}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Image ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? "w-4 bg-white" : "w-1.5 bg-white/50"
                }`}
              />
            ))}
          </div>
          <span className="absolute bottom-2 left-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] text-white">
            {index + 1}/{paths.length}
          </span>
        </>
      )}
    </div>
  );
}

export function ChartLightbox({
  paths,
  title,
  onClose,
}: {
  paths: string[];
  title: string;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl">
        <div className="mb-2 flex items-center justify-between text-sm text-white">
          <span>{title}</span>
          <button type="button" onClick={onClose} className="rounded-md bg-white/10 px-3 py-1 text-xs hover:bg-white/20">
            Fermer
          </button>
        </div>
        <ChartGallery paths={paths} variant="detail" />
      </div>
    </div>
  );
}
