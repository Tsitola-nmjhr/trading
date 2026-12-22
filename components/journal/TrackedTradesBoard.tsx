"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Eye,
  Hourglass,
  LineChart,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { TradeFeedItem } from "@/lib/supabase/types";
import type { TradeComment } from "@/lib/comments";
import type { Member } from "@/lib/stats";
import { SESSION_LABELS, formatR, profileOf } from "@/lib/stats";
import {
  MAX_TRADE_IMAGES,
  isStoredImage,
  parseChartImages,
  serializeChartImages,
} from "@/lib/trade-images";
import {
  TRADE_STATUS_LABELS,
  encodeSetupStatus,
  isMissingStatusColumn,
  statusOf,
  type TradeStatus,
} from "@/lib/trade-status";
import { MultiImageDropzone } from "@/components/ui/MultiImageDropzone";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { useNewTrade } from "@/components/trades/NewTradeDialog";
import { ChartGallery, ChartLightbox } from "./ChartGallery";
import { TradeComments } from "./TradeComments";

type Filter = "all" | "pending" | "in_progress" | "cancelled";

const PLAN_LABELS: Record<string, string> = {
  a_plus: "Setup A+",
  b_setup: "Setup B",
  off_plan: "Hors plan",
};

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

export function StatusBadge({ status }: { status: TradeStatus }) {
  const styles: Record<TradeStatus, { background: string; icon: React.ReactNode }> = {
    pending: { background: "#d97706", icon: <Hourglass size={12} /> },
    in_progress: { background: "#2563eb", icon: <Play size={12} /> },
    cancelled: { background: "#64748b", icon: <Ban size={12} /> },
    completed: { background: "#16a34a", icon: <CheckCircle2 size={12} /> },
  };
  const style = styles[status];
  return (
    <span
      className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
      style={{ backgroundColor: style.background, color: "#ffffff" }}
    >
      {style.icon}
      {TRADE_STATUS_LABELS[status]}
    </span>
  );
}

async function updateTradeStatus(
  trade: TradeFeedItem,
  status: TradeStatus,
  extra: Record<string, unknown> = {}
) {
  const supabase = createClient();
  const first = await supabase
    .from("trades")
    .update({ ...extra, trade_status: status, setup_name: trade.setup_name })
    .eq("id", trade.id)
    .select("id");

  if (!isMissingStatusColumn(first.error)) {
    if (first.error) return first.error;
    if (!first.data || first.data.length === 0) {
      return { message: "aucune ligne n'a été modifiée. Seul l'auteur du trade peut changer son statut." };
    }
    return null;
  }

  const fallback = await supabase
    .from("trades")
    .update({ ...extra, setup_name: encodeSetupStatus(trade.setup_name, status) })
    .eq("id", trade.id)
    .select("id");
  if (fallback.error) return fallback.error;
  if (!fallback.data || fallback.data.length === 0) {
    return { message: "aucune ligne n'a été modifiée. Seul l'auteur du trade peut changer son statut." };
  }
  return null;
}

export function TrackedTradesBoard({
  trades,
  members,
  userId,
  comments,
  selectedTrader,
  teamId,
  initialTradeId,
}: {
  trades: TradeFeedItem[];
  members: Member[];
  userId: string;
  comments: TradeComment[];
  selectedTrader?: string;
  teamId: string | null;
  initialTradeId?: string;
}) {
  const router = useRouter();
  const newTrade = useNewTrade();
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [detailsId, setDetailsState] = useState<string | null>(initialTradeId ?? null);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [removedImages, setRemovedImages] = useState<string[]>([]);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [resultDraft, setResultDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trades.filter((trade) => {
      if (selectedTrader && trade.author_id !== selectedTrader) return false;
      if (
        q &&
        !`${trade.instrument} ${trade.notes ?? ""} ${trade.setup_name ?? ""} ${profileOf(trade)?.display_name ?? ""} ${TRADE_STATUS_LABELS[statusOf(trade)]}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [trades, selectedTrader, query]);

  const visible = scoped.filter((trade) => filter === "all" || statusOf(trade) === filter);
  const count = (status: TradeStatus) => scoped.filter((trade) => statusOf(trade) === status).length;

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

  async function changeStatus(trade: TradeFeedItem, status: TradeStatus) {
    if (status === "cancelled" && !window.confirm(`Marquer le trade ${trade.instrument} comme annulé ?`)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const updateError = await updateTradeStatus(trade, status);
    setBusy(false);
    if (updateError) {
      setError(`Le statut n'a pas pu être modifié : ${updateError.message}`);
      return;
    }
    if (closingId === trade.id) setClosingId(null);
    router.refresh();
  }

  async function completeTrade(trade: TradeFeedItem) {
    if (resultDraft.trim() === "" || Number.isNaN(Number(resultDraft))) {
      setError("Indiquez le résultat en R du trade effectué.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const updateError = await updateTradeStatus(trade, "completed", {
      r_result: Number(resultDraft),
      traded_at: new Date().toISOString(),
    });
    setBusy(false);
    if (updateError) {
      setError(`Le trade n'a pas pu être marqué comme effectué : ${updateError.message}`);
      return;
    }
    setClosingId(null);
    setResultDraft("");
    if (detailsId === trade.id) setDetailsId(null);
    setNotice(`${trade.instrument} est effectué et figure maintenant dans le journal de trades.`);
    router.refresh();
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

  function statusActions(trade: TradeFeedItem) {
    if (trade.author_id !== userId) return null;
    const status = statusOf(trade);
    return (
      <div className="flex flex-wrap gap-1.5">
        {status !== "pending" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => changeStatus(trade, "pending")}
            className="pill flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium hover:text-heading disabled:opacity-50"
          >
            <Hourglass size={12} />
            En attente
          </button>
        )}
        {status !== "in_progress" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => changeStatus(trade, "in_progress")}
            className="pill flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium hover:text-heading disabled:opacity-50"
          >
            <Play size={12} />
            En cours
          </button>
        )}
        {status !== "cancelled" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => changeStatus(trade, "cancelled")}
            className="flex items-center gap-1 rounded-lg border border-slate-500/30 px-2.5 py-1.5 text-[11px] font-medium text-muted hover:bg-slate-500/10 disabled:opacity-50"
          >
            <Ban size={12} />
            Annuler
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setClosingId(trade.id);
            setResultDraft("");
            setError(null);
          }}
          className="flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-600 hover:bg-emerald-500/25 disabled:opacity-50"
        >
          <CheckCircle2 size={12} />
          Effectué
        </button>
      </div>
    );
  }

  function closeForm(trade: TradeFeedItem) {
    if (closingId !== trade.id) return null;
    const planned = Number(trade.planned_rr || 0);
    return (
      <div className="mt-3 space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
        <p className="text-xs font-medium text-heading">Résultat du trade effectué</p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setResultDraft("-1")} className="rounded bg-rose-500/15 px-2.5 py-1 text-xs text-rose-500">
            SL -1R
          </button>
          <button type="button" onClick={() => setResultDraft("0")} className="pill rounded px-2.5 py-1 text-xs">
            BE 0R
          </button>
          <button
            type="button"
            onClick={() => setResultDraft(String(planned || 2))}
            className="rounded bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-600"
          >
            TP {formatR(planned || 2)}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            step="0.1"
            value={resultDraft}
            onChange={(event) => setResultDraft(event.target.value)}
            placeholder="Résultat en R"
            aria-label="Résultat en R"
            className="field min-w-0 flex-1 rounded-lg px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => completeTrade(trade)}
            className="btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            {busy ? "Enregistrement…" : "Ajouter au journal"}
          </button>
          <button
            type="button"
            onClick={() => {
              setClosingId(null);
              setError(null);
            }}
            className="pill rounded-lg px-3 py-1.5 text-xs"
          >
            Fermer
          </button>
        </div>
      </div>
    );
  }

  const filters: { value: Filter; label: string; count: number; dot?: string }[] = [
    { value: "all", label: "Tous", count: scoped.length },
    { value: "pending", label: "En attente", count: count("pending"), dot: "#d97706" },
    { value: "in_progress", label: "En cours", count: count("in_progress"), dot: "#2563eb" },
    { value: "cancelled", label: "Annulés", count: count("cancelled"), dot: "#64748b" },
  ];

  return (
    <div className="space-y-4">
      <section className="resources-banner relative flex min-h-[150px] items-center overflow-hidden rounded-2xl px-5 py-9 sm:min-h-[170px] sm:px-8">
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#2563eb]/15 text-[#1d4ed8]">
              <Clock3 size={30} />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-[#14183a] sm:text-3xl">Trades en attente et en cours</h1>
              <p className="text-xs text-[#3c4270]">
                Suivez vos trades avant leur exécution. Une fois effectué, le trade rejoint le journal.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/journal" className="pill flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-heading">
              <LineChart size={15} />
              Journal de Trades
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

      {notice && (
        <p className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-600">
          {notice}
          <Link href="/journal" className="font-semibold underline">
            Ouvrir le journal
          </Link>
        </p>
      )}
      {error && !details && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">{error}</p>
      )}

      <div className="card flex flex-wrap items-center gap-2 p-2.5">
        {filters.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setFilter(item.value)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              filter === item.value ? "pill-active" : "pill hover:text-heading"
            }`}
          >
            {item.dot && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.dot }} />}
            {item.label} ({item.count})
          </button>
        ))}

        {members.length > 1 && (
          <select
            value={selectedTrader ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              router.push(value ? `/suivi?trader=${value}` : "/suivi");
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
            ? "Aucun trade en attente, en cours ou annulé. Lors de la création d'un trade, choisissez son statut."
            : "Aucun trade ne correspond à cette sélection."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((trade) => {
            const profile = profileOf(trade);
            const images = parseChartImages(trade.chart_image_url);
            const status = statusOf(trade);
            const commentCount = commentsByTrade.get(trade.id)?.length ?? 0;
            const own = trade.author_id === userId;
            return (
              <article
                key={trade.id}
                className={`card flex min-w-0 flex-col p-3 ${status === "cancelled" ? "opacity-75" : ""}`}
              >
                <div className="relative">
                  <ChartGallery
                    paths={images}
                    onExpand={images.length > 0 ? () => setLightboxId(trade.id) : undefined}
                  />
                  <span className="absolute left-2 top-2">
                    <StatusBadge status={status} />
                  </span>
                </div>

                <div className="mt-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className={`truncate text-base font-semibold text-heading ${status === "cancelled" ? "line-through" : ""}`}>
                      {trade.instrument}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span className="flex items-center gap-1">
                        <CalendarDays size={12} />
                        {formatTradeDate(trade.traded_at)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock3 size={12} />
                        RR prévu {Number(trade.planned_rr || 0)}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#2563eb]/10 px-2.5 py-1 text-xs font-semibold text-[#2563eb]">
                    {trade.direction === "short" ? "Short" : "Long"}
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
                  <span>· {SESSION_LABELS[trade.session_tag] ?? trade.session_tag}</span>
                  <span>· {PLAN_LABELS[trade.plan_status] ?? trade.plan_status}</span>
                </div>

                <p className="mt-2 line-clamp-2 min-h-[2.5rem] whitespace-pre-wrap text-xs text-foreground/80">
                  {trade.notes || "Aucune note pour ce trade."}
                </p>

                <div className="mt-2">{statusActions(trade)}</div>
                {closeForm(trade)}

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
                  <StatusBadge status={statusOf(details)} />
                  <span className="text-xs text-muted">{details.direction === "short" ? "Short" : "Long"}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {profileOf(details)?.display_name ?? "Trader"} · {formatTradeDate(details.traded_at)} · RR prévu{" "}
                  {Number(details.planned_rr || 0)}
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

                {statusActions(details)}
                {closeForm(details)}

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
                      const keptCount = parseChartImages(details.chart_image_url).length - removedImages.length;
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
                    {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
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
