"use client";

import { useEffect, useId, useRef, useState } from "react";
import { UploadCloud, X } from "lucide-react";
import { formatFileSize } from "./FileDropzone";

const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  maxFiles: number;
  maxSizeBytes: number;
  disabled?: boolean;
}

function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (!cancelled) setUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (!url) return <div className="h-20 w-full rounded-lg bg-slate-800" />;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={file.name} className="h-20 w-full rounded-lg border border-slate-800 object-cover" />
  );
}

export function MultiImageDropzone({ files, onChange, maxFiles, maxSizeBytes, disabled = false }: Props) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragDepth = useRef(0);

  function addFiles(incoming: File[]) {
    if (incoming.length === 0) return;
    const accepted: File[] = [];
    const problems: string[] = [];

    for (const file of incoming) {
      const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
      const typeAllowed =
        ACCEPTED.includes(file.type) ||
        (file.type === "" && ["png", "jpg", "jpeg", "webp"].includes(extension));
      if (!typeAllowed) {
        problems.push(`${file.name} : ce type de fichier n'est pas accepté.`);
        continue;
      }
      if (file.size > maxSizeBytes) {
        problems.push(`${file.name} : dépasse ${formatFileSize(maxSizeBytes)}.`);
        continue;
      }
      if (file.size === 0) {
        problems.push(`${file.name} : le fichier est vide.`);
        continue;
      }
      const duplicate = [...files, ...accepted].some(
        (existing) =>
          existing.name === file.name &&
          existing.size === file.size &&
          existing.lastModified === file.lastModified
      );
      if (duplicate) continue;
      accepted.push(file);
    }

    const combined = [...files, ...accepted];
    if (combined.length > maxFiles) {
      problems.push(`Vous pouvez ajouter ${maxFiles} images au maximum par trade.`);
    }
    setError(problems.length ? problems.join(" ") : null);
    onChange(combined.slice(0, maxFiles));
  }

  const full = files.length >= maxFiles;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
        <span>Captures du graphique (facultatif)</span>
        <span>
          {files.length}/{maxFiles}
        </span>
      </div>

      {files.length > 0 && (
        <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {files.map((file, index) => (
            <div
              key={`${file.name}-${file.lastModified}-${index}`}
              className="relative rounded-xl border border-slate-700 bg-slate-950 p-1.5"
            >
              <Preview file={file} />
              <div className="mt-1 truncate px-1 text-[11px] text-slate-300">{file.name}</div>
              <div className="px-1 text-[10px] text-slate-500">{formatFileSize(file.size)}</div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
                aria-label={`Retirer ${file.name}`}
                className="absolute right-2.5 top-2.5 rounded-full bg-black/70 p-1 text-white hover:bg-black"
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      {!full && (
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
            addFiles(Array.from(event.dataTransfer.files));
          }}
          className={`relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition focus-within:border-emerald-400 ${
            dragging
              ? "border-emerald-400 bg-emerald-500/10"
              : "border-slate-700 bg-slate-950 hover:border-emerald-500/60"
          } ${disabled ? "pointer-events-none opacity-50" : ""}`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
            <UploadCloud size={20} />
          </span>
          <span className="text-sm text-slate-200">
            {dragging
              ? "Déposez les images ici"
              : files.length > 0
                ? "Ajoutez d'autres images par glisser-déposer"
                : "Glissez-déposez une ou plusieurs images ici"}
          </span>
          <span className="text-xs text-slate-500">
            ou <span className="text-emerald-400 underline">parcourez vos fichiers</span>
          </span>
          <span className="text-[11px] text-slate-500">
            PNG, JPG ou WEBP · {formatFileSize(maxSizeBytes)} maximum par image · {maxFiles} images maximum
          </span>
          <input
            id={inputId}
            type="file"
            multiple
            accept={ACCEPTED.join(",")}
            disabled={disabled}
            className="absolute h-px w-px overflow-hidden opacity-0"
            style={{ clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap" }}
            onChange={(event) => {
              addFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
        </label>
      )}

      {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
    </div>
  );
}
