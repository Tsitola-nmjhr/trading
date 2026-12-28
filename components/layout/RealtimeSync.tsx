"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { emitRealtimeChange } from "@/lib/realtime";

const TABLES = [
  "trades",
  "trade_comments",
  "team_resources",
  "notifications",
  "team_messages",
  "team_message_reactions",
  "team_certifications",
] as const;
const PAGE_TABLES = new Set(["trades", "trade_comments", "team_resources", "team_certifications"]);

export function RealtimeSync({ teamId, userId }: { teamId: string | null; userId: string }) {
  const router = useRouter();
  const [connected, setConnected] = useState<boolean | null>(null);
  const refreshTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!teamId) return;

    const supabase = createClient();
    let channel: RealtimeChannel | null = null;
    let stopped = false;
    let retryTimer: number | null = null;
    let attempt = 0;

    function scheduleRefresh() {
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
      refreshTimer.current = window.setTimeout(() => {
        refreshTimer.current = null;
        router.refresh();
      }, 400);
    }

    function connect() {
      if (stopped) return;
      let next = supabase.channel(`app-realtime:${teamId}:${userId}:${Date.now()}`);

      for (const table of TABLES) {
        const filter =
          table === "notifications"
            ? `recipient_id=eq.${userId}`
            : table === "trade_comments"
              ? undefined
              : `team_id=eq.${teamId}`;

        next = next.on(
          "postgres_changes",
          { event: "*", schema: "public", table, ...(filter ? { filter } : {}) },
          (payload) => {
            emitRealtimeChange({
              table,
              eventType: payload.eventType as "INSERT" | "UPDATE" | "DELETE",
            });
            if (PAGE_TABLES.has(table)) scheduleRefresh();
          }
        );
      }

      channel = next;
      next.subscribe((status) => {
        if (stopped || channel !== next) return;
        if (status === "SUBSCRIBED") {
          const reconnected = attempt > 0;
          attempt = 0;
          setConnected(true);
          // Rattrape les changements survenus pendant une coupure.
          if (reconnected) {
            router.refresh();
            emitRealtimeChange({ table: "*", eventType: "*" });
          }
          return;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnected(false);
          if (channel) {
            const previous = channel;
            channel = null;
            supabase.removeChannel(previous);
          }
          attempt += 1;
          const delay = Math.min(30000, 2000 * 2 ** Math.min(attempt, 4));
          if (retryTimer !== null) window.clearTimeout(retryTimer);
          retryTimer = window.setTimeout(connect, delay);
        }
      });
    }

    supabase.auth.getSession().then(({ data }) => {
      if (stopped) return;
      if (data.session?.access_token) {
        supabase.realtime.setAuth(data.session.access_token);
      }
      connect();
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) supabase.realtime.setAuth(session.access_token);
    });

    function onVisible() {
      if (document.visibilityState === "visible") {
        router.refresh();
        emitRealtimeChange({ table: "*", eventType: "*" });
      }
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    // Filet de sécurité si le WebSocket est indisponible.
    const fallback = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      emitRealtimeChange({ table: "*", eventType: "*" });
    }, 60000);

    return () => {
      stopped = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
      window.clearInterval(fallback);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      authListener.subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };
  }, [teamId, userId, router]);

  return (
    <span
      className="sr-only"
      aria-live="polite"
      data-realtime={connected === null ? "connecting" : connected ? "connected" : "disconnected"}
    >
      {connected === null
        ? "Connexion au temps réel…"
        : connected
          ? "Temps réel connecté"
          : "Temps réel déconnecté, reconnexion en cours"}
    </span>
  );
}
