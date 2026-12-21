"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileText, Image as ImageIcon, UploadCloud, X } from "lucide-react";

interface Props {
  file: File | null;
  onChange: (file: File | null) => void;
  accept: string[];
  maxSizeBytes: number;
  label: string;
  hint: string;
  disabled?: boolean;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function FileDropzone({
  file,
  onChange,
  accept,
  maxSizeBytes,
  label,
  hint,
  disabled = false,
}: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const dragDepth = useRef(0);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) return;
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (!cancelled) setPreview({ file, url: String(reader.result) });
    };
    reader.readAsDataURL(file);
    return () => {
      cancelled = true;
    };
  }, [file]);

  function acceptFile(candidate: File | undefined) {
    if (!candidate) return;
    const extension = candidate.name.split(".").pop()?.toLowerCase() ?? "";
    const typeAllowed =
      accept.includes(candidate.type) ||
      (candidate.type === "" &&
        ((accept.includes("application/pdf") && extension === "pdf") ||
          (accept.some((type) => type.startsWith("image/")) &&
            ["png", "jpg", "jpeg", "webp"].includes(extension))));

    if (!typeAllowed) {
      setError("Ce type de fichier n'est pas accepté.");
      return;
    }
    if (candidate.size > maxSizeBytes) {
      setError(`Le fichier dépasse la taille maximale de ${formatFileSize(maxSizeBytes)}.`);
      return;
    }
    if (candidate.size === 0) {
      setError("Le fichier est vide.");
      return;
    }
    setError(null);
    onChange(candidate);
  }

  function clear() {
    onChange(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const isImage = accept.some((type) => type.startsWith("image/"));

  return (
    <div>
      <div className="mb-1 text-xs text-slate-400">{label}</div>

      {file ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950 p-3">
          {preview && preview.file === file ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview.url}
              alt="Aperçu du fichier"
              className="h-16 w-24 rounded-lg border border-slate-800 object-cover"
            />
          ) : (
            <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-800 text-emerald-300">
              {isImage ? <ImageIcon size={20} /> : <FileText size={20} />}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm text-slate-100">{file.name}</div>
            <div className="text-xs text-slate-500">{formatFileSize(file.size)}</div>
          </div>
          <button
            type="button"
            onClick={clear}
            disabled={disabled}
            aria-label="Retirer le fichier"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragEnter={(event) => {
            event.preventDefault();
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            dragDepth.current -= 1;
            if (dragDepth.current <= 0) {
              dragDepth.current = 0;
              setDragging(false);
            }
          }}
          onDrop={(event) => {
            event.preventDefault();
            dragDepth.current = 0;
            setDragging(false);
            if (disabled) return;
            const files = event.dataTransfer.files;
            if (files.length > 1) {
              setError("Déposez un seul fichier à la fois.");
              return;
            }
            acceptFile(files[0]);
          }}
          className={`relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition focus-within:border-emerald-400 ${
            dragging
              ? "border-emerald-400 bg-emerald-500/10"
              : "border-slate-700 bg-slate-950 hover:border-emerald-500/60"
          } ${disabled ? "pointer-events-none opacity-50" : ""}`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
            <UploadCloud size={20} />
          </span>
          <span className="text-sm text-slate-200">
            {dragging ? "Déposez le fichier ici" : "Glissez-déposez un fichier ici"}
          </span>
          <span className="text-xs text-slate-500">
            ou <span className="text-emerald-400 underline">parcourez vos fichiers</span>
          </span>
          <span className="text-[11px] text-slate-500">{hint}</span>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={accept.join(",")}
            disabled={disabled}
            className="absolute h-px w-px overflow-hidden opacity-0"
            style={{ clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap" }}
            onChange={(event) => {
              acceptFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      )}

      {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
    </div>
  );
}
