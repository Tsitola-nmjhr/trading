"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Member } from "@/lib/stats";
import { onRealtimeChange } from "@/lib/realtime";
import {
  MAX_CERTIFICATION_FILE_SIZE,
  acceptedCertificationFile,
  certificationFileUrl,
  isCertificationImage,
  isCertificationPdf,
  type TeamCertification,
} from "@/lib/certifications";
import { formatFileSize } from "@/lib/chat-attachments";

const FIRM_SUGGESTIONS = [
  "FTMO",
  "FundedNext",
  "The5ers",
  "Funding Pips",
  "Apex Trader Funding",
  "Topstep",
  "MyFundedFX",
  "E8 Markets",
  "Alpha Capital",
];

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

export function CertificationBoard({
  teamId,
  userId,
  members,
  canModerate,
  initialItems,
  initialQuery = "",
  unavailable,
  loadError,
}: {
  teamId: string | null;
  userId: string;
  members: Member[];
  canModerate: boolean;
  initialItems: TeamCertification[];
  initialQuery?: string;
  unavailable: boolean;
  loadError: string | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState(initialItems);
  const [previousItems, setPreviousItems] = useState(initialItems);
  if (previousItems !== initialItems) {
    setPreviousItems(initialItems);
    setItems(initialItems);
  }
  const [query, setQuery] = useState(initialQuery);
  const [firmFilter, setFirmFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [firmName, setFirmName] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<TeamCertification | null>(null);

  const memberById = useMemo(() => new Map(members.map((member) => [member.user_id, member])), [members]);
  const firms = useMemo(
    () => Array.from(new Set(items.map((item) => item.firm_name))).sort((a, b) => a.localeCompare(b, "fr")),
    [items]
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (firmFilter !== "all" && item.firm_name !== firmFilter) return false;
      if (!needle) return true;
      const author = memberById.get(item.author_id)?.display_name ?? "";
      return `${item.firm_name} ${item.title} ${item.notes ?? ""} ${author}`.toLowerCase().includes(needle);
    });
  }, [items, firmFilter, query, memberById]);

  useEffect(() => {
    if (!teamId || unavailable) return;
    const currentTeamId = teamId;
    const supabase = createClient();
    let cancelled = false;

    async function reload() {
      const { data, error: reloadError } = await supabase
        .from("team_certifications")
        .select(
          "id, team_id, author_id, firm_name, title, notes, file_path, file_name, file_size_bytes, mime_type, created_at"
        )
        .eq("team_id", currentTeamId)
        .order("created_at", { ascending: false });
      if (cancelled || reloadError) return;
      setItems((data ?? []) as TeamCertification[]);
    }

    const stop = onRealtimeChange(["team_certifications", "*"], () => {
      reload();
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [teamId, unavailable]);

  useEffect(() => {
    if (!opened && !formOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpened(null);
        setFormOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opened, formOpen]);

  function chooseFile(candidate: File | undefined) {
    if (!candidate) return;
    if (!acceptedCertificationFile(candidate)) {
      setError("Seules les images PNG, JPEG, WEBP, GIF et les PDF sont acceptés.");
      return;
    }
    if (candidate.size > MAX_CERTIFICATION_FILE_SIZE) {
      setError(`« ${candidate.name} » dépasse la limite de 20 Mo.`);
      return;
    }
    setError(null);
    setFile(candidate);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!teamId || saving) return;
    if (!firmName.trim() || !title.trim() || !file) {
      setError("Indiquez la prop firm, le nom de la certification et le fichier.");
      return;
    }
    setSaving(true);
    setError(null);
    const form = new FormData();
    form.append("teamId", teamId);
    form.append("firmName", firmName.trim());
    form.append("title", title.trim());
    form.append("notes", notes.trim());
    form.append("file", file);
    try {
      const response = await fetch("/api/certifications/files", { method: "POST", body: form });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.id) {
        setError(result?.error ?? "La certification n'a pas pu être ajoutée.");
        return;
      }
      setItems((current) => [result as TeamCertification, ...current.filter((item) => item.id !== result.id)]);
      setFirmName("");
      setTitle("");
      setNotes("");
      setFile(null);
      setFormOpen(false);
    } catch {
      setError("La certification n'a pas pu être ajoutée.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: TeamCertification) {
    if (!window.confirm(`Supprimer la certification « ${item.title} » ?`)) return;
    const previous = items;
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    if (opened?.id === item.id) setOpened(null);
    try {
      const response = await fetch("/api/certifications/files", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        setItems(previous);
        setError(result?.error ?? "La certification n'a pas pu être supprimée.");
      }
    } catch {
      setItems(previous);
      setError("La certification n'a pas pu être supprimée.");
    }
  }

  if (!teamId) {
    return (
      <p className="card p-6 text-sm text-muted">
        Aucune équipe n&apos;est associée à ce compte. Les certifications sont partagées au sein d&apos;une équipe.
      </p>
    );
  }

  if (unavailable) {
    return (
      <div className="card space-y-2 p-6 text-sm text-muted">
        <p className="font-medium text-heading">La section Certification n&apos;est pas encore activée.</p>
        <p>
          Exécutez le script <code>supabase/certifications.sql</code> dans Supabase, menu SQL Editor.
        </p>
        {loadError && <p className="text-xs">{loadError}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563eb]/10 text-[#2563eb]">
            <Award size={20} />
          </span>
          <div>
            <h1 className="text-xl font-semibold text-heading">Certification</h1>
            <p className="text-xs text-muted">Certifications prop firm de l&apos;équipe, en image ou en PDF.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormOpen(true);
            setError(null);
          }}
          className="btn-primary flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
        >
          <Plus size={15} />
          Ajouter une certification
        </button>
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-2.5">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher une certification…"
          aria-label="Rechercher une certification"
          className="field h-9 min-w-[180px] flex-1 rounded-full px-3 text-sm outline-none"
        />
        <select
          value={firmFilter}
          onChange={(event) => setFirmFilter(event.target.value)}
          aria-label="Filtrer par prop firm"
          className="field h-9 rounded-full px-3 text-sm outline-none"
        >
          <option value="all">Toutes les prop firms</option>
          {firms.map((firm) => (
            <option key={firm} value={firm}>
              {firm}
            </option>
          ))}
        </select>
      </div>

      {error && !formOpen && <p className="text-sm text-rose-500">{error}</p>}

      {visible.length === 0 ? (
        <div className="card border-dashed p-10 text-center text-sm text-muted">
          {items.length === 0
            ? "Aucune certification pour le moment. Ajoutez une image ou un PDF de prop firm."
            : "Aucune certification ne correspond à cette recherche."}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => {
            const author = memberById.get(item.author_id);
            const image = isCertificationImage(item.mime_type, item.file_name);
            const pdf = isCertificationPdf(item.mime_type, item.file_name);
            const canDelete = item.author_id === userId || canModerate;
            return (
              <article key={item.id} className="card flex min-w-0 flex-col overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpened(item)}
                  className="relative h-44 bg-[var(--input-bg)] text-left"
                >
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={certificationFileUrl(item.id)}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full flex-col items-center justify-center gap-2 text-[#2563eb]">
                      <FileText size={32} />
                      <span className="text-xs font-semibold">{pdf ? "PDF" : "Fichier"}</span>
                    </span>
                  )}
                </button>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-heading">{item.title}</p>
                      <p className="truncate text-xs text-[#2563eb]">{item.firm_name}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#2563eb]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#2563eb]">
                      {image ? "IMAGE" : "PDF"}
                    </span>
                  </div>
                  {item.notes && <p className="line-clamp-2 text-xs text-muted">{item.notes}</p>}
                  <p className="mt-auto text-[11px] text-muted">
                    {author?.display_name ?? (item.author_id === userId ? "Vous" : "Membre")}
                    {item.created_at ? ` · ${formatDate(item.created_at)}` : ""}
                    {item.file_size_bytes ? ` · ${formatFileSize(item.file_size_bytes)}` : ""}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOpened(item)}
                      className="rounded-lg bg-[#2563eb]/10 px-2.5 py-1.5 text-xs font-medium text-[#2563eb]"
                    >
                      Ouvrir
                    </button>
                    <a
                      href={certificationFileUrl(item.id, true)}
                      className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-muted hover:text-heading"
                    >
                      <Download size={13} />
                      Télécharger
                    </a>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => remove(item)}
                        aria-label={`Supprimer ${item.title}`}
                        className="ml-auto rounded-lg p-1.5 text-muted hover:text-rose-500"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#05081c]/50 p-3 sm:items-center">
          <form onSubmit={submit} className="card max-h-[90dvh] w-full max-w-lg overflow-y-auto p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-heading">Ajouter une certification</h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Fermer"
                className="rounded-lg p-1 text-muted hover:text-heading"
              >
                <X size={18} />
              </button>
            </div>
            <label className="mb-3 block text-xs text-muted">
              Prop firm
              <input
                value={firmName}
                onChange={(event) => setFirmName(event.target.value)}
                list="prop-firms"
                maxLength={80}
                required
                placeholder="FTMO, FundedNext…"
                className="field mt-1 h-10 w-full rounded-xl px-3 text-sm outline-none"
              />
              <datalist id="prop-firms">
                {FIRM_SUGGESTIONS.map((firm) => (
                  <option key={firm} value={firm} />
                ))}
              </datalist>
            </label>
            <label className="mb-3 block text-xs text-muted">
              Certification
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={160}
                required
                placeholder="Compte funded, challenge réussi…"
                className="field mt-1 h-10 w-full rounded-xl px-3 text-sm outline-none"
              />
            </label>
            <label className="mb-3 block text-xs text-muted">
              Note
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Optionnel"
                className="field mt-1 w-full rounded-xl px-3 py-2 text-sm outline-none"
              />
            </label>
            <div className="mb-3">
              <p className="mb-1 text-xs text-muted">Fichier image ou PDF, 20 Mo maximum</p>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => {
                  chooseFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              {file ? (
                <div className="flex items-center gap-3 rounded-xl border border-[var(--card-border)] px-3 py-2">
                  {file.type.startsWith("image/") ? (
                    <ImageIcon size={18} className="text-[#2563eb]" />
                  ) : (
                    <FileText size={18} className="text-[#2563eb]" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm text-heading">{file.name}</span>
                  <span className="text-[11px] text-muted">{formatFileSize(file.size)}</span>
                  <button type="button" onClick={() => setFile(null)} aria-label="Retirer le fichier">
                    <X size={15} className="text-muted" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-[var(--card-border)] px-4 py-6 text-sm text-muted hover:border-[#2563eb]"
                >
                  Choisir une image ou un PDF
                </button>
              )}
            </div>
            {error && <p className="mb-3 text-sm text-rose-500">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="btn-primary h-10 w-full rounded-xl text-sm font-semibold disabled:opacity-60"
            >
              {saving ? "Envoi…" : "Enregistrer la certification"}
            </button>
          </form>
        </div>
      )}

      {opened && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#05081c]/70 p-3 sm:p-6">
          <div className="card mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden">
            <div className="flex items-center gap-3 border-b border-[var(--card-border)] px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-heading">{opened.title}</p>
                <p className="truncate text-xs text-muted">
                  {opened.firm_name} · {opened.file_name}
                </p>
              </div>
              <a
                href={certificationFileUrl(opened.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-muted hover:text-[#2563eb]"
              >
                <ExternalLink size={14} />
                Nouvel onglet
              </a>
              <button
                type="button"
                onClick={() => setOpened(null)}
                aria-label="Fermer"
                className="rounded-lg p-1 text-muted hover:text-heading"
              >
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 bg-[var(--input-bg)]">
              {isCertificationImage(opened.mime_type, opened.file_name) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={certificationFileUrl(opened.id)}
                  alt={opened.title}
                  className="h-full w-full object-contain"
                />
              ) : (
                <iframe
                  src={certificationFileUrl(opened.id)}
                  title={opened.title}
                  className="h-full w-full"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
