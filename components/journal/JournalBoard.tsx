"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  Check,
  Clock,
  Eye,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { TradeFeedItem } from "@/lib/supabase/types";
import type { TradeComment } from "@/lib/comments";
import type { Member } from "@/lib/stats";
import {
  SESSION_LABELS,
  formatR,
  outcomeOf,
  profileOf,
} from "@/lib/stats";
import {
  MAX_TRADE_IMAGES,
  isStoredImage,
  parseChartImages,
  serializeChartImages,
} from "@/lib/trade-images";
import { MultiImageDropzone } from "@/components/ui/MultiImageDropzone";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { useNewTrade } from "@/components/trades/NewTradeDialog";
import { ChartGallery, ChartLightbox } from "./ChartGallery";
import { TradeComments } from "./TradeComments";

const PLAN_LABELS: Record<string, string> = {
  a_plus: "Setup A+",
  b_setup: "Setup B",
  off_plan: "Hors plan",
};

const EMOTION_LABELS: Record<string, string> = {
  calm: "Calme",
  confident: "Confiant",
  fomo: "FOMO",
  revenge: "Revenge",
  tired: "Fatigué",
};

type OutcomeFilter = "all" | "win" | "loss";
type PeriodFilter = "all" | "7" | "30" | "90" | "365";

function formatTradeDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function OutcomeBadge({ trade }: { trade: TradeFeedItem }) {
  const outcome = outcomeOf(trade);
  if (outcome === "win") {
    return (
      <span
        className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
        style={{ backgroundColor: "#16a34a", color: "#ffffff" }}
      >
        Gagnant <Check size={12} />
      </span>
    );
  }
  if (outcome === "loss") {
    return (
      <span
        className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
        style={{ backgroundColor: "#dc2626", color: "#ffffff" }}
      >
        Perdant <X size={12} />
      </span>
    );
  }
  return (
    <span
      className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
      style={{ backgroundColor: "#64748b", color: "#ffffff" }}
    >
      Breakeven
    </span>
  );
}

function Tags({ trade }: { trade: TradeFeedItem }) {
  const tags = [
    trade.direction === "short" ? "Short" : "Long",
    SESSION_LABELS[trade.session_tag] ?? trade.session_tag,
    PLAN_LABELS[trade.plan_status] ?? trade.plan_status,
    EMOTION_LABELS[trade.emotion_tag] ?? trade.emotion_tag,
    ...(trade.setup_name ? [trade.setup_name] : []),
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag, index) => (
        <span
          key={`${tag}-${index}`}
          className="rounded-md bg-[#2563eb]/10 px-2 py-0.5 text-[11px] font-medium text-[#2563eb]"
        >
          {tag}
        </span>
      ))}
    </div>
  );
}

export function JournalBoard({
  trades,
  members,
  userId,
  comments,
  initialQuery,
  selectedTrader,
  teamId,
  initialTradeId,
  trackedCount = 0,
}: {
  trades: TradeFeedItem[];
  members: Member[];
  userId: string;
  comments: TradeComment[];
  initialQuery: string;
  selectedTrader?: string;
  teamId: string | null;
  initialTradeId?: string;
  trackedCount?: number;
}) {
  const router = useRouter();
  const newTrade = useNewTrade();
  const [outcome, setOutcome] = useState<OutcomeFilter>("all");
  const [instrument, setInstrument] = useState("all");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [query, setQuery] = useState(initialQuery);
  const [detailsId, setDetailsState] = useState<string | null>(initialTradeId ?? null);

  function setDetailsId(value: string | null) {
    setDetailsState(value);
    if (value === null && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("trade")) {
        url.searchParams.delete("trade");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [removedImages, setRemovedImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  const instruments = useMemo(
    () => [...new Set(trades.map((trade) => trade.instrument))].sort(),
    [trades]
  );

  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trades.filter((trade) => {
      if (selectedTrader && trade.author_id !== selectedTrader) return false;
      if (instrument !== "all" && trade.instrument !== instrument) return false;
      if (period !== "all" && now !== null) {
        const time = new Date(trade.traded_at).getTime();
        if (Number.isFinite(time) && now - time > Number(period) * 86400000) return false;
      }
      if (
        q &&
        !`${trade.instrument} ${trade.notes ?? ""} ${trade.setup_name ?? ""} ${profileOf(trade)?.display_name ?? ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [trades, selectedTrader, instrument, period, query, now]);

  const visible = scoped.filter(
    (trade) => outcome === "all" || outcomeOf(trade) === outcome
  );
  const winners = scoped.filter((trade) => outcomeOf(trade) === "win").length;
  const losers = scoped.filter((trade) => outcomeOf(trade) === "loss").length;

  const commentsByTrade = useMemo(() => {
    const map = new Map<string, TradeComment[]>();
    for (const comment of comments) {
      const list = map.get(comment.trade_id) ?? [];
      list.push(comment);
      map.set(comment.trade_id, list);
    }
    return map;
  }, [comments]);

  const details = trades.find((trade) => trade.id === detailsId) ?? null;
  const lightbox = trades.find((trade) => trade.id === lightboxId) ?? null;

  function openDetails(trade: TradeFeedItem, edit = false) {
    setDetailsId(trade.id);
    setEditing(edit);
    setNotesDraft(trade.notes ?? "");
    setNewFiles([]);
    setRemovedImages([]);
    setError(null);
  }

  async function deleteTrade(trade: TradeFeedItem) {
    if (!window.confirm(`Supprimer le trade ${trade.instrument} ? Cette action est définitive.`)) return;
    setBusy(true);
    const supabase = createClient();
    const { error: deleteError } = await supabase.from("trades").delete().eq("id", trade.id);
    if (deleteError) {
      setBusy(false);
      window.alert(`Le trade n'a pas pu être supprimé : ${deleteError.message}`);
      return;
    }
    const stored = parseChartImages(trade.chart_image_url).filter(isStoredImage);
    if (stored.length > 0) await supabase.storage.from("trade-charts").remove(stored);
    setBusy(false);
    if (detailsId === trade.id) setDetailsId(null);
    router.refresh();
  }

  async function saveEdit(trade: TradeFeedItem) {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const kept = parseChartImages(trade.chart_image_url).filter((path) => !removedImages.includes(path));
    const uploaded: string[] = [];

    for (const file of newFiles) {
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const path = `${trade.team_id}/${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("trade-charts").upload(path, file, {
        upsert: false,
        contentType:
          file.type ||
          ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }[ext] ??
            "image/png"),
      });
      if (uploadError) {
        if (uploaded.length > 0) await supabase.storage.from("trade-charts").remove(uploaded);
        setBusy(false);
        setError(`L'image « ${file.name} » n'a pas pu être envoyée : ${uploadError.message}`);
        return;
      }
      uploaded.push(path);
    }

    const { error: updateError } = await supabase
      .from("trades")
      .update({
        notes: notesDraft.trim() || null,
        chart_image_url: serializeChartImages([...kept, ...uploaded]),
      })
      .eq("id", trade.id);

    if (updateError) {
      if (uploaded.length > 0) await supabase.storage.from("trade-charts").remove(uploaded);
      setBusy(false);
      setError(`Les modifications n'ont pas pu être enregistrées : ${updateError.message}`);
      return;
    }

    const removedStored = removedImages.filter(isStoredImage);
    if (removedStored.length > 0) await supabase.storage.from("trade-charts").remove(removedStored);

    setBusy(false);
    setEditing(false);
    setNewFiles([]);
    setRemovedImages([]);
    router.refresh();
  }

  const outcomeButtons: { value: OutcomeFilter; label: string; count: number; dot?: string }[] = [
    { value: "all", label: "Tous", count: scoped.length },
    { value: "win", label: "Gagnants", count: winners, dot: "#16a34a" },
    { value: "loss", label: "Perdants", count: losers, dot: "#dc2626" },
  ];

  return (
    <div className="space-y-4">
      <section className="resources-banner relative flex min-h-[150px] items-center overflow-hidden rounded-2xl px-5 py-9 sm:min-h-[170px] sm:px-8">
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#2563eb]/15 text-[#1d4ed8]">
              <TrendingUp size={30} />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-[#14183a] sm:text-3xl">Journal de Trades</h1>
              <p className="text-xs text-[#3c4270]">Consignez, analysez et revivez vos trades</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/suivi"
              className="pill flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-heading"
            >
              <Clock size={15} />
              Trades en attente et en cours
              {trackedCount > 0 && (
                <span className="rounded-full bg-[#2563eb] px-1.5 py-0.5 text-[10px] text-white">{trackedCount}</span>
              )}
            </Link>
            <button
              type="button"
              onClick={newTrade.open}
              className="btn-primary flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold"
            >
              <Plus size={15} />
              Nouveau Trade
            </button>
          </div>
        </div>
      </section>

      <div className="card flex flex-wrap items-center gap-2 p-2.5">
        {outcomeButtons.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setOutcome(item.value)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              outcome === item.value ? "pill-active" : "pill hover:text-heading"
            }`}
          >
            {item.value === "all" && <BarChart3 size={13} />}
            {item.dot && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.dot }} />}
            {item.label} ({item.count})
          </button>
        ))}

        <select
          value={instrument}
          onChange={(event) => setInstrument(event.target.value)}
          aria-label="Instrument"
          className="field min-w-0 rounded-lg px-3 py-1.5 text-xs"
        >
          <option value="all">Tous les instruments</option>
          {instruments.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <select
          value={period}
          onChange={(event) => {
            setNow(Date.now());
            setPeriod(event.target.value as PeriodFilter);
          }}
          aria-label="Période"
          className="field min-w-0 rounded-lg px-3 py-1.5 text-xs"
        >
          <option value="all">Toute période</option>
          <option value="7">7 derniers jours</option>
          <option value="30">30 derniers jours</option>
          <option value="90">90 derniers jours</option>
          <option value="365">12 derniers mois</option>
        </select>

        {members.length > 1 && (
          <select
            value={selectedTrader ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              router.push(value ? `/journal?trader=${value}` : "/journal");
            }}
            aria-label="Trader"
            className="field min-w-0 rounded-lg px-3 py-1.5 text-xs"
          >
            <option value="">Tous les traders</option>
            {members.map((member) => (
              <option key={member.user_id} value={member.user_id}>
                {member.display_name}
              </option>
            ))}
          </select>
        )}

        <label className="field flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-1.5 text-xs sm:max-w-xs">
          <Search size={14} className="shrink-0 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher…"
            className="min-w-0 flex-1 bg-transparent text-heading outline-none placeholder:text-muted"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Effacer la recherche">
              <X size={13} />
            </button>
          )}
        </label>
      </div>

      {visible.length === 0 ? (
        <div className="card border-dashed p-10 text-center text-sm text-muted">
          {trades.length === 0
            ? "Aucun trade dans le journal pour le moment."
            : "Aucun trade ne correspond à cette sélection."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((trade) => {
            const profile = profileOf(trade);
            const images = parseChartImages(trade.chart_image_url);
            const r = Number(trade.r_result || 0);
            const commentCount = commentsByTrade.get(trade.id)?.length ?? 0;
            const own = trade.author_id === userId;
            return (
              <article key={trade.id} className="card flex min-w-0 flex-col p-3">
                <div className="relative">
                  <ChartGallery
                    paths={images}
                    onExpand={images.length > 0 ? () => setLightboxId(trade.id) : undefined}
                  />
                  <span className="absolute left-2 top-2">
                    <OutcomeBadge trade={trade} />
                  </span>
                </div>

                <div className="mt-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-heading">{trade.instrument}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span className="flex items-center gap-1">
                        <CalendarDays size={12} />
                        {formatTradeDate(trade.traded_at)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={12} />
                        RR prévu {Number(trade.planned_rr || 0)}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-bold ${
                      r > 0
                        ? "bg-emerald-500/15 text-emerald-500"
                        : r < 0
                          ? "bg-rose-500/15 text-rose-500"
                          : "bg-slate-500/15 text-muted"
                    }`}
                  >
                    {formatR(r)}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                    style={{ backgroundColor: profile?.accent_color ?? "#64748b" }}
                  >
                    {(profile?.display_name ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                  {profile?.display_name ?? "Trader"}
                  {images.length > 1 && <span>· {images.length} images</span>}
                </div>

                <p className="mt-2 line-clamp-2 min-h-[2.5rem] whitespace-pre-wrap text-xs text-foreground/80">
                  {trade.notes || "Aucune note pour ce trade."}
                </p>

                <div className="mt-2">
                  <Tags trade={trade} />
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => openDetails(trade)}
                    className="flex items-center gap-1.5 text-xs font-medium text-[#2563eb] hover:underline"
                  >
                    <Eye size={14} />
                    Voir détails
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openDetails(trade)}
                      className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-[#2563eb]/10 hover:text-[#2563eb]"
                      aria-label={`${commentCount} commentaires`}
                    >
                      <MessageSquare size={14} />
                      {commentCount}
                    </button>
                    {own && (
                      <>
                        <button
                          type="button"
                          onClick={() => openDetails(trade, true)}
                          aria-label="Modifier le trade"
                          className="rounded-md p-1.5 text-muted hover:bg-[#2563eb]/10 hover:text-[#2563eb]"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => deleteTrade(trade)}
                          aria-label="Supprimer le trade"
                          className="rounded-md p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          <Link
            href="/ranking"
            className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-[#2563eb]/25 bg-gradient-to-br from-[#1d4ed8] to-[#1e3a8a] p-6 text-center text-white shadow-lg transition hover:brightness-110"
          >
            <BarChart3 size={34} className="mb-3 text-blue-200" />
            <span className="text-base font-semibold">Analysez vos trades comme un pro</span>
            <span className="mt-1 max-w-[240px] text-xs text-blue-100">
              Tirez des leçons de chaque trade et améliorez votre stratégie.
            </span>
            <span className="mt-4 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold">
              Voir vos statistiques →
            </span>
          </Link>
        </div>
      )}

      {lightbox && (
        <ChartLightbox
          paths={parseChartImages(lightbox.chart_image_url)}
          title={`${lightbox.instrument} · ${formatTradeDate(lightbox.traded_at)}`}
          onClose={() => setLightboxId(null)}
        />
      )}

      {details && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0b0f2a]/60 p-3 backdrop-blur-[2px] sm:items-center sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailsId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Détails du trade ${details.instrument}`}
            className="card my-auto w-full max-w-4xl p-4 sm:p-6"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-heading">{details.instrument}</h2>
                  <OutcomeBadge trade={details} />
                  <span
                    className={`text-base font-bold ${
                      Number(details.r_result) > 0
                        ? "text-emerald-500"
                        : Number(details.r_result) < 0
                          ? "text-rose-500"
                          : "text-muted"
                    }`}
                  >
                    {formatR(Number(details.r_result || 0))}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {profileOf(details)?.display_name ?? "Trader"} · {formatTradeDate(details.traded_at)} ·
                  RR prévu {Number(details.planned_rr || 0)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsId(null)}
                aria-label="Fermer"
                className="icon-button rounded-full p-1.5"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="min-w-0 space-y-4">
                {(() => {
                  const images = parseChartImages(details.chart_image_url).filter(
                    (path) => !(editing && removedImages.includes(path))
                  );
                  return (
                    <>
                      <ChartGallery
                        paths={images}
                        variant="detail"
                        onExpand={images.length > 0 ? () => setLightboxId(details.id) : undefined}
                      />
                      {editing && images.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {images.map((path, index) => (
                            <button
                              key={path}
                              type="button"
                              onClick={() => setRemovedImages((current) => [...current, path])}
                              className="flex items-center gap-1 rounded-md border border-rose-500/30 px-2 py-1 text-[11px] text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 size={12} />
                              Retirer l&apos;image {index + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}

                <Tags trade={details} />

                {editing && details.author_id === userId ? (
                  <div className="space-y-3">
                    <label className="block text-xs text-muted">
                      Notes
                      <textarea
                        ref={notesRef}
                        value={notesDraft}
                        onChange={(event) => setNotesDraft(event.target.value)}
                        rows={4}
                        className="field mt-1 w-full resize-y rounded-lg px-3 py-2 text-sm"
                      />
                    </label>
                    <EmojiPicker targetRef={notesRef} value={notesDraft} onChange={setNotesDraft} disabled={busy} />
                    {(() => {
                      const keptCount =
                        parseChartImages(details.chart_image_url).length - removedImages.length;
                      const remaining = Math.max(MAX_TRADE_IMAGES - keptCount, 0);
                      return remaining > 0 ? (
                        <MultiImageDropzone
                          files={newFiles}
                          onChange={setNewFiles}
                          maxFiles={remaining}
                          maxSizeBytes={5 * 1024 * 1024}
                          disabled={busy}
                        />
                      ) : (
                        <p className="text-xs text-muted">
                          Ce trade contient déjà {MAX_TRADE_IMAGES} images. Retirez-en une pour en ajouter une autre.
                        </p>
                      );
                    })()}
                    {error && <p className="text-xs text-rose-400">{error}</p>}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(false);
                          setNewFiles([]);
                          setRemovedImages([]);
                          setError(null);
                        }}
                        className="pill rounded-lg px-3 py-2 text-xs"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => saveEdit(details)}
                        className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        {busy ? "Enregistrement…" : "Enregistrer"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="whitespace-pre-wrap text-sm text-foreground">
                      {details.notes || "Aucune note pour ce trade."}
                    </p>
                    {details.author_id === userId && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotesDraft(details.notes ?? "");
                          setNewFiles([]);
                          setRemovedImages([]);
                          setEditing(true);
                        }}
                        className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#2563eb] hover:underline"
                      >
                        <Pencil size={13} />
                        Modifier les notes et les images
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="min-w-0 border-t border-[var(--card-border)] pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                <TradeComments
                  key={details.id}
                  tradeId={details.id}
                  userId={userId}
                  comments={commentsByTrade.get(details.id) ?? []}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {!teamId && (
        <p className="card p-6 text-sm text-muted">
          Aucune équipe n&apos;est associée à ce compte. L&apos;administrateur doit vous ajouter à une équipe pour
          afficher les trades partagés.
        </p>
      )}
    </div>
  );
}
