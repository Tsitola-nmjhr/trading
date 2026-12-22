"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import type { EmotionTag, PlanStatus, SessionTag } from "@/lib/supabase/types";
import { MultiImageDropzone } from "@/components/ui/MultiImageDropzone";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { MAX_TRADE_IMAGES, serializeChartImages } from "@/lib/trade-images";
import {
  INSTRUMENT_GROUPS,
  OTHER_INSTRUMENT,
  findInstrument,
} from "@/lib/instruments";
import {
  TRADE_STATUS_LABELS,
  encodeSetupStatus,
  isMissingStatusColumn,
  type TradeStatus,
} from "@/lib/trade-status";

interface Props {
  teamId: string;
  userId: string;
  onCreated?: (status: TradeStatus) => void;
}

const STATUS_OPTIONS: { value: TradeStatus; hint: string }[] = [
  { value: "completed", hint: "Déjà clôturé, il rejoint le journal" },
  { value: "pending", hint: "Ordre placé, pas encore déclenché" },
  { value: "in_progress", hint: "Position ouverte" },
  { value: "cancelled", hint: "Ordre ou idée abandonné" },
];

export function TradeComposer({ teamId, userId, onCreated }: Props) {
  const supabase = createClient();
  const router = useRouter();
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState<TradeStatus>("completed");
  const [sessionTag, setSessionTag] = useState<SessionTag>("ny");
  const [instrument, setInstrument] = useState("MNQ");
  const [customInstrument, setCustomInstrument] = useState("");
  const [direction, setDirection] = useState<"long" | "short">("long");
  const [plannedRr, setPlannedRr] = useState("2.5");
  const [rResult, setRResult] = useState("2.5");
  const [planStatus, setPlanStatus] = useState<PlanStatus>("a_plus");
  const [emotionTag, setEmotionTag] = useState<EmotionTag>("calm");
  const [notes, setNotes] = useState("");
  const [chartFiles, setChartFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const completed = status === "completed";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (Number.isNaN(Number(plannedRr)) || (completed && (rResult.trim() === "" || Number.isNaN(Number(rResult))))) {
      setError("Le RR prévu et le résultat en R doivent être des nombres.");
      return;
    }
    if (Number(plannedRr) <= 0) {
      setError("Le RR prévu doit être supérieur à zéro.");
      return;
    }

    const selectedInstrument =
      instrument === OTHER_INSTRUMENT ? customInstrument.trim().toUpperCase() : instrument;
    if (!selectedInstrument) {
      setError("Choisissez une paire ou saisissez son nom.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const uploadedPaths: string[] = [];

      for (const chartFile of chartFiles) {
        const ext = (chartFile.name.split(".").pop() || "png").toLowerCase();
        const path = `${teamId}/${userId}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("trade-charts")
          .upload(path, chartFile, {
            upsert: false,
            contentType:
              chartFile.type ||
              ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }[
                ext
              ] ?? "image/png"),
          });

        if (uploadError) {
          if (uploadedPaths.length > 0) {
            await supabase.storage.from("trade-charts").remove(uploadedPaths);
          }
          throw new Error(
            `L'image « ${chartFile.name} » n'a pas pu être envoyée dans Supabase Storage : ${uploadError.message}`
          );
        }
        uploadedPaths.push(path);
      }

      const chartImageUrl = serializeChartImages(uploadedPaths);

      const row = {
        team_id: teamId,
        author_id: userId,
        instrument: selectedInstrument,
        market_type: findInstrument(selectedInstrument)?.marketType ?? "cfd",
        direction,
        session_tag: sessionTag,
        planned_rr: Number(plannedRr),
        r_result: completed ? Number(rResult) : 0,
        plan_status: planStatus,
        emotion_tag: emotionTag,
        notes: notes.trim() || null,
        chart_image_url: chartImageUrl,
      };

      let { error: insertError } = await supabase
        .from("trades")
        .insert({ ...row, trade_status: status });

      if (isMissingStatusColumn(insertError)) {
        ({ error: insertError } = await supabase
          .from("trades")
          .insert({ ...row, setup_name: encodeSetupStatus(null, status) }));
      }

      if (insertError) {
        if (uploadedPaths.length > 0) {
          await supabase.storage.from("trade-charts").remove(uploadedPaths);
        }
        throw insertError;
      }

      const createdStatus = status;
      setNotes("");
      setChartFiles([]);
      setCustomInstrument("");
      setStatus("completed");
      if (createdStatus !== "completed") {
        router.push("/suivi");
      }
      router.refresh();
      onCreated?.(createdStatus);
    } catch (err) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Erreur lors de l'enregistrement";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
      <fieldset>
        <legend className="mb-2 text-xs text-slate-400">Statut du trade</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {STATUS_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 transition ${
                status === option.value
                  ? "border-emerald-500/70 bg-emerald-500/10"
                  : "border-slate-700 bg-slate-950 hover:border-slate-500"
              }`}
            >
              <input
                type="radio"
                name="trade-status"
                value={option.value}
                checked={status === option.value}
                onChange={() => setStatus(option.value)}
                className="mt-0.5 accent-emerald-500"
              />
              <span>
                <span className="block text-sm font-medium text-slate-100">
                  {TRADE_STATUS_LABELS[option.value]}
                </span>
                <span className="block text-[11px] text-slate-400">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {completed && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-slate-400">Résultat rapide</span>
          <button type="button" onClick={() => setRResult("-1")} className="rounded bg-rose-500/20 px-2.5 py-1 text-xs text-rose-300">
            SL -1R
          </button>
          <button type="button" onClick={() => setRResult("0")} className="rounded bg-slate-700 px-2.5 py-1 text-xs text-slate-200">
            BE 0R
          </button>
          <button type="button" onClick={() => setRResult("2")} className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">
            TP +2R
          </button>
          <button type="button" onClick={() => setRResult("3")} className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-300">
            TP +3R
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <label className="block text-xs text-slate-400">
          Paire / Contrat
          <select
            value={instrument}
            onChange={(e) => setInstrument(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            required
          >
            {INSTRUMENT_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => (
                  <option key={option.symbol} value={option.symbol}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={OTHER_INSTRUMENT}>Autre paire…</option>
          </select>
          {instrument === OTHER_INSTRUMENT && (
            <input
              value={customInstrument}
              onChange={(e) => setCustomInstrument(e.target.value)}
              placeholder="Nom de la paire ou du contrat"
              aria-label="Autre paire ou contrat"
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              required
            />
          )}
        </label>
        <label className="block text-xs text-slate-400">
          Direction
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value as "long" | "short")}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          >
            <option value="long">Long</option>
            <option value="short">Short</option>
          </select>
        </label>
        <label className="block text-xs text-slate-400">
          RR prévu
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={plannedRr}
            onChange={(e) => setPlannedRr(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            required
          />
        </label>
        {completed ? (
          <label className="block text-xs text-slate-400">
            Résultat en R
            <input
              type="number"
              step="0.1"
              value={rResult}
              onChange={(e) => setRResult(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              required
            />
          </label>
        ) : (
          <p className="self-end rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-400">
            {status === "cancelled"
              ? "Un trade annulé reste marqué comme annulé et n'entre pas dans le journal."
              : "Le résultat en R sera demandé lorsque le trade sera effectué, qu'il touche le TP ou le SL."}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3 [&>*]:min-w-0">
        <select
          value={sessionTag}
          onChange={(e) => setSessionTag(e.target.value as SessionTag)}
          aria-label="Session"
          className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="london">Session Londres</option>
          <option value="ny">Session New York</option>
          <option value="asian">Session Asie</option>
          <option value="overlap">Chevauchement</option>
          <option value="other">Autre session</option>
        </select>
        <select value={planStatus} onChange={(e) => setPlanStatus(e.target.value as PlanStatus)} className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
          <option value="a_plus">Setup A+ (Plan respecté)</option>
          <option value="b_setup">Setup B</option>
          <option value="off_plan">Hors plan</option>
        </select>
        <select value={emotionTag} onChange={(e) => setEmotionTag(e.target.value as EmotionTag)} className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
          <option value="calm">Calme</option>
          <option value="confident">Confiant</option>
          <option value="fomo">FOMO</option>
          <option value="revenge">Revenge</option>
          <option value="tired">Fatigué</option>
        </select>
      </div>

      <div>
        <textarea
          ref={notesRef}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Contexte, liquidité, gestion du trade..."
          rows={2}
          aria-label="Notes du trade"
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
        />
        <div className="mt-1">
          <EmojiPicker targetRef={notesRef} value={notes} onChange={setNotes} disabled={loading} />
        </div>
      </div>

      <MultiImageDropzone
        files={chartFiles}
        onChange={setChartFiles}
        maxFiles={MAX_TRADE_IMAGES}
        maxSizeBytes={5 * 1024 * 1024}
        disabled={loading}
      />

      {error && <p className="text-xs text-rose-400">{error}</p>}
      <button
        disabled={loading}
        type="submit"
        className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50"
      >
        {loading
          ? "Envoi..."
          : completed
            ? "Publier le trade"
            : `Enregistrer le trade ${TRADE_STATUS_LABELS[status].toLowerCase()}`}
      </button>
    </form>
  );
}
