"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, BookOpen, CheckCheck, LineChart, MessageSquare } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { decodeCommentBody } from "@/lib/comments";
import { formatR, type Member } from "@/lib/stats";
import { TRADE_STATUS_LABELS, isCompleted, statusHref, statusOf } from "@/lib/trade-status";
import { onRealtimeChange } from "@/lib/realtime";

type Kind = "trade" | "resource" | "comment" | "reply";

interface Notification {
  id: string;
  kind: Kind;
  title: string;
  detail: string;
  createdAt: string;
  href: string;
  read: boolean;
}

interface NotificationRow {
  id: string;
  actor_id: string | null;
  notification_type: Kind;
  trade_id: string | null;
  resource_id: string | null;
  read_at: string | null;
  created_at: string;
  trades:
    | { instrument: string; r_result: number; setup_name?: string | null; trade_status?: string | null }
    | { instrument: string; r_result: number; setup_name?: string | null; trade_status?: string | null }[]
    | null;
  team_resources:
    | { title: string; resource_type: string }
    | { title: string; resource_type: string }[]
    | null;
  trade_comments: { body: string } | { body: string }[] | null;
}

function first<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function relativeTime(value: string, now: number) {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "";
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 60) return "à l'instant";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `il y a ${days} j`;
  return new Date(time).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

const ICONS = {
  trade: { icon: LineChart, className: "bg-blue-500/15 text-blue-500" },
  resource: { icon: BookOpen, className: "bg-rose-500/15 text-rose-500" },
  comment: { icon: MessageSquare, className: "bg-emerald-500/15 text-emerald-600" },
  reply: { icon: MessageSquare, className: "bg-amber-500/15 text-amber-600" },
};

export function NotificationsMenu({
  userId,
  teamId,
  members,
}: {
  userId: string;
  teamId: string | null;
  members: Member[];
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const memberKey = members.map((member) => `${member.user_id}:${member.display_name}`).join("|");

  useEffect(() => {
    if (!teamId) return;
    const currentTeamId = teamId;
    let cancelled = false;
    const supabase = createClient();
    const names = new Map(
      memberKey
        .split("|")
        .filter(Boolean)
        .map((entry) => {
          const index = entry.indexOf(":");
          return [entry.slice(0, index), entry.slice(index + 1)] as const;
        })
    );
    const nameOf = (id: string | null) => (id && names.get(id)) || "Un membre";

    async function load() {
      const { data, error: loadError } = await supabase
        .from("notifications")
        .select(
          "id, actor_id, notification_type, trade_id, resource_id, read_at, created_at, trades(*), team_resources(title, resource_type), trade_comments(body)"
        )
        .eq("recipient_id", userId)
        .eq("team_id", currentTeamId)
        .order("created_at", { ascending: false })
        .limit(40);

      if (cancelled) return;

      if (loadError) {
        setUnavailable(true);
        setLoaded(true);
        return;
      }

      const next: Notification[] = ((data ?? []) as unknown as NotificationRow[]).map((row) => {
        const actor = nameOf(row.actor_id);
        const trade = first(row.trades);
        const resource = first(row.team_resources);
        const comment = first(row.trade_comments);
        const base = {
          id: row.id,
          kind: row.notification_type,
          createdAt: row.created_at,
          read: Boolean(row.read_at),
        };

        if (row.notification_type === "resource") {
          return {
            ...base,
            title: `${actor} a ajouté une ressource`,
            detail: resource
              ? `${resource.resource_type === "pdf" ? "PDF" : "Vidéo ou lien"} · ${resource.title}`
              : "Ressource",
            href: row.resource_id ? `/support?ressource=${row.resource_id}` : "/support",
          };
        }

        if (row.notification_type === "comment" || row.notification_type === "reply") {
          const text = comment ? decodeCommentBody(comment.body).text : "";
          const preview = text.length > 90 ? `${text.slice(0, 90)}…` : text;
          return {
            ...base,
            title: `${actor} a ${row.notification_type === "reply" ? "répondu à un commentaire" : "commenté un trade"}`,
            detail: [trade?.instrument, preview].filter(Boolean).join(" · "),
            href:
              row.trade_id && trade
                ? statusHref(row.trade_id, statusOf(trade))
                : row.trade_id
                  ? `/journal?trade=${row.trade_id}`
                  : "/journal",
          };
        }

        const status = trade ? statusOf(trade) : "completed";
        return {
          ...base,
          title: `${actor} a ajouté un trade`,
          detail: trade
            ? `${trade.instrument} · ${isCompleted(trade) ? formatR(Number(trade.r_result || 0)) : TRADE_STATUS_LABELS[status]}`
            : "Trade",
          href: row.trade_id ? statusHref(row.trade_id, status) : "/journal",
        };
      });

      setUnavailable(false);
      setItems(next);
      setNow(Date.now());
      setLoaded(true);
    }

    load().catch(() => {
      if (!cancelled) {
        setUnavailable(true);
        setLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [teamId, userId, memberKey, refreshKey]);

  useEffect(() => {
    if (!teamId) return;
    return onRealtimeChange(["notifications", "*"], () => setRefreshKey((value) => value + 1));
  }, [teamId]);

  useEffect(() => {
    if (!teamId) return;
    const interval = window.setInterval(() => setRefreshKey((value) => value + 1), 60000);
    function onFocus() {
      setRefreshKey((value) => value + 1);
    }
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [teamId]);

  async function markRead(ids: string[]) {
    if (ids.length === 0) return;
    const readAt = new Date().toISOString();
    const previous = items;
    setItems((current) =>
      current.map((item) => (ids.includes(item.id) ? { ...item, read: true } : item))
    );
    setError(null);

    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .in("id", ids)
      .eq("recipient_id", userId);

    if (updateError) {
      setItems(previous);
      setError("La notification n'a pas pu être marquée comme lue.");
    }
  }

  function markAllRead() {
    markRead(items.filter((item) => !item.read).map((item) => item.id));
  }

  const unread = items.filter((item) => !item.read).length;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) setRefreshKey((value) => value + 1);
        }}
        aria-label={unread > 0 ? `Notifications, ${unread} non lues` : "Notifications"}
        aria-expanded={open}
        className="icon-button relative flex h-9 w-9 items-center justify-center rounded-full"
      >
        <Bell size={16} />
        {unread > 0 && (
          <span
            className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold"
            style={{ backgroundColor: "#dc2626", color: "#ffffff" }}
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="card fixed left-3 right-3 top-[4.5rem] z-40 overflow-hidden sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px]">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--card-border)] px-4 py-3">
            <div className="text-sm font-semibold text-heading">
              Notifications
              {unread > 0 && <span className="ml-1.5 text-xs font-normal text-muted">({unread} non lues)</span>}
            </div>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-[11px] font-medium text-[#2563eb] hover:underline"
              >
                <CheckCheck size={13} />
                Tout marquer comme lu
              </button>
            )}
          </div>

          <div className="max-h-[min(70vh,440px)] overflow-y-auto">
            {unavailable ? (
              <p className="px-4 py-6 text-center text-xs text-muted">
                Les notifications ne sont pas encore disponibles. Le script{" "}
                <code>supabase/notifications.sql</code> doit être exécuté dans Supabase.
              </p>
            ) : !loaded && teamId ? (
              <p className="px-4 py-6 text-center text-xs text-muted">Chargement des notifications…</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-muted">
                Aucune notification pour le moment. Les nouveaux trades, ressources et commentaires de votre équipe apparaîtront ici.
              </p>
            ) : (
              items.map((item) => {
                const { icon: Icon, className } = ICONS[item.kind] ?? ICONS.trade;
                const unreadItem = !item.read;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      if (unreadItem) markRead([item.id]);
                      setOpen(false);
                    }}
                    className={`flex gap-3 border-b border-[var(--card-border)] px-4 py-3 transition last:border-b-0 hover:bg-[#2563eb]/5 ${
                      unreadItem ? "bg-[#2563eb]/[0.06]" : ""
                    }`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${className}`}>
                      <Icon size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-xs text-heading ${unreadItem ? "font-semibold" : "font-medium"}`}>
                        {item.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted">{item.detail}</span>
                      <span className="mt-0.5 block text-[10px] text-muted">{relativeTime(item.createdAt, now)}</span>
                    </span>
                    {unreadItem && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#2563eb]" aria-label="Non lue" />
                    )}
                  </Link>
                );
              })
            )}
          </div>
          {error && <p className="border-t border-[var(--card-border)] px-4 py-2 text-[11px] text-rose-500">{error}</p>}
        </div>
      )}
    </div>
  );
}
