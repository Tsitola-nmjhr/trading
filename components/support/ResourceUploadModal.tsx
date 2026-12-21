"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { getYouTubeId } from "@/lib/youtube";
import type { ResourceCategory, TeamResource } from "@/lib/supabase/types";

export const LOCAL_RESOURCES_KEY = "tradejournal.local-resources";

interface Props {
  teamId: string;
  userId: string;
  sharedStorage: boolean;
  onUploaded?: () => void;
  initialSource?: "file" | "link";
  linkPlaceholder?: string;
}

export const LOCAL_RESOURCES_EVENT = "tradejournal-local-resources";

export function readLocalResources(teamId: string): TeamResource[] {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_RESOURCES_KEY}.${teamId}`);
    return raw ? (JSON.parse(raw) as TeamResource[]) : [];
  } catch {
    return [];
  }
}

export function subscribeLocalResources(callback: () => void) {
  window.addEventListener(LOCAL_RESOURCES_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(LOCAL_RESOURCES_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function ResourceUploadModal({
  teamId,
  userId,
  sharedStorage,
  onUploaded,
  initialSource = "file",
  linkPlaceholder = "https://www.youtube.com/watch?v=...",
}: Props) {
  const [source, setSource] = useState<"file" | "link">(initialSource);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ResourceCategory>("course");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const youtubeId = getYouTubeId(externalUrl);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const link = externalUrl.trim();

    if (source === "file" && !pdfFile) {
      setError("Ajoutez un document PDF.");
      return;
    }
    if (source === "link") {
      if (!link) {
        setError("Ajoutez un lien YouTube ou un autre lien.");
        return;
      }
      if (!/^https?:\/\//i.test(link)) {
        setError("Le lien doit commencer par http:// ou https://.");
        return;
      }
    }

    const file = source === "file" ? pdfFile : null;

    setSaving(true);
    try {
      if (!sharedStorage) {
        const local: TeamResource = {
          id: crypto.randomUUID(),
          team_id: teamId,
          author_id: userId,
          title: title.trim(),
          category,
          resource_type: file ? "pdf" : "video_link",
          file_path: null,
          file_name: file?.name ?? null,
          file_size_bytes: file?.size ?? null,
          mime_type: file ? "application/pdf" : null,
          external_url: file ? null : link,
          created_at: new Date().toISOString(),
        };

        if (file) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
          });
          local.external_url = dataUrl;
        }

        const existing = readLocalResources(teamId);
        window.localStorage.setItem(
          `${LOCAL_RESOURCES_KEY}.${teamId}`,
          JSON.stringify([local, ...existing])
        );
        window.dispatchEvent(new Event(LOCAL_RESOURCES_EVENT));
      } else {
        const supabase = createClient();
        let filePath: string | null = null;

        if (file) {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          filePath = `${teamId}/${userId}/${Date.now()}-${safeName}`;

          const { error: upErr } = await supabase.storage
            .from("team-resources")
            .upload(filePath, file, { contentType: "application/pdf", upsert: false });

          if (upErr) {
            throw new Error(
              `Le document n'a pas pu être envoyé dans Supabase Storage : ${upErr.message}`
            );
          }
        }

        const { error: dbErr } = await supabase.from("team_resources").insert({
          team_id: teamId,
          author_id: userId,
          title: title.trim(),
          category,
          resource_type: file ? "pdf" : "video_link",
          file_path: filePath,
          file_name: file?.name ?? null,
          file_size_bytes: file?.size ?? null,
          mime_type: file ? "application/pdf" : null,
          external_url: file ? null : link,
        });

        if (dbErr) {
          if (filePath) {
            await supabase.storage.from("team-resources").remove([filePath]);
          }
          throw dbErr;
        }
      }

      setTitle("");
      setExternalUrl("");
      setPdfFile(null);
      setSuccess(file ? "Document ajouté aux ressources." : "Lien ajouté aux ressources.");
      onUploaded?.();
    } catch (err) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Impossible d'ajouter la ressource.";
      setError(
        message.includes("quota") || message.toLowerCase().includes("exceeded")
          ? "Le fichier est trop volumineux pour être conservé dans ce navigateur."
          : message
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
      <div className="text-sm font-semibold text-white">Ajouter une ressource</div>

      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 text-xs">
        <button
          type="button"
          onClick={() => {
            setSource("file");
            setError(null);
          }}
          aria-pressed={source === "file"}
          className={`rounded-md py-1.5 font-medium ${
            source === "file" ? "bg-slate-700 text-white" : "text-slate-400"
          }`}
        >
          Document PDF
        </button>
        <button
          type="button"
          onClick={() => {
            setSource("link");
            setError(null);
          }}
          aria-pressed={source === "link"}
          className={`rounded-md py-1.5 font-medium ${
            source === "link" ? "bg-slate-700 text-white" : "text-slate-400"
          }`}
        >
          Vidéo YouTube / lien
        </button>
      </div>

      <label className="block text-xs text-slate-400">
        Titre
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titre du cours, du document ou de la vidéo"
          required
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        />
      </label>

      <label className="block text-xs text-slate-400">
        Catégorie
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ResourceCategory)}
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        >
          <option value="course">Cours</option>
          <option value="tutorial">Tutoriel</option>
          <option value="playbook">Playbook</option>
          <option value="psychology">Psychologie</option>
          <option value="risk">Gestion du risque</option>
          <option value="other">Autre</option>
        </select>
      </label>

      {source === "file" ? (
        <FileDropzone
          file={pdfFile}
          onChange={setPdfFile}
          accept={["application/pdf"]}
          maxSizeBytes={20 * 1024 * 1024}
          label="Document"
          hint="PDF · 20 Mo maximum · enregistré dans Supabase Storage"
          disabled={saving}
        />
      ) : (
        <label className="block text-xs text-slate-400">
          Lien
          <input
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            placeholder={linkPlaceholder}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          />
          {externalUrl.trim() && (
            <span className={`mt-1 block text-[11px] ${youtubeId ? "text-emerald-300" : "text-slate-500"}`}>
              {youtubeId
                ? "Vidéo YouTube reconnue : elle pourra être lue directement dans l'application."
                : "Ce lien s'ouvrira dans un nouvel onglet."}
            </span>
          )}
        </label>
      )}

      {error && <p className="text-xs text-rose-400">{error}</p>}
      {success && <p className="text-xs text-emerald-300">{success}</p>}

      <button
        disabled={saving}
        type="submit"
        className="w-full rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50"
      >
        {saving ? "Envoi..." : "Ajouter la ressource"}
      </button>
    </form>
  );
}
