"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Plus, Search, TrendingUp, Video } from "lucide-react";
import { NotificationsMenu } from "./NotificationsMenu";
import type { Member } from "@/lib/stats";
import { useNewTrade } from "@/components/trades/NewTradeDialog";
import { ThemeIconButton } from "./ThemeToggle";
import { formatR } from "@/lib/stats";

export interface SearchItem {
  id: string;
  kind: "trade" | "resource";
  title: string;
  detail: string;
  href: string;
}

export function TopBar({
  displayName,
  items,
  placeholder,
  userId,
  teamId,
  members,
}: {
  displayName: string;
  items: SearchItem[];
  placeholder: string;
  userId: string;
  teamId: string | null;
  members: Member[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const newTrade = useNewTrade();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter((item) => `${item.title} ${item.detail}`.toLowerCase().includes(q))
      .slice(0, 8);
  }, [items, query]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const initial = (displayName || "?").trim().slice(0, 1).toUpperCase();
  const isResources = pathname.startsWith("/support");

  return (
    <div ref={boxRef} className="flex flex-wrap items-center gap-3 px-4 pt-4 sm:px-6">
      <div className="relative min-w-0 flex-1 sm:max-w-md">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter" && results[0]) {
              router.push(results[0].href);
              setOpen(false);
              setQuery("");
            }
          }}
          placeholder={isResources ? "Rechercher une ressource… (PDF, vidéo, etc.)" : placeholder}
          aria-label="Rechercher"
          className="field h-10 w-full rounded-full pl-10 pr-4 text-sm shadow-sm placeholder:text-[var(--muted)]"
        />
        {open && query.trim() && (
          <div className="card absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden p-1.5">
            {results.length === 0 ? (
              <p className="px-3 py-3 text-xs text-muted">Aucun résultat pour « {query.trim()} ».</p>
            ) : (
              results.map((item) => (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() => {
                    router.push(item.href);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#2563eb]/10"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563eb]/10 text-[#2563eb]">
                    {item.kind === "trade" ? <TrendingUp size={14} /> : item.detail.includes("PDF") ? <FileText size={14} /> : <Video size={14} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-heading">{item.title}</span>
                    <span className="block truncate text-[11px] text-muted">{item.detail}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={newTrade.open}
          className="btn-primary flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
        >
          <Plus size={15} />
          <span className="hidden sm:inline">Nouveau trade</span>
        </button>

        <NotificationsMenu userId={userId} teamId={teamId} members={members} />

        <ThemeIconButton />

        <Link
          href="/parametres"
          aria-label="Mon compte"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8] text-xs font-semibold text-white"
        >
          <span className="on-dark">{initial}</span>
        </Link>
      </div>
    </div>
  );
}

export function tradeSearchDetail(instrument: string, r: number, date: string) {
  const d = new Date(date);
  const when = Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
  return `${instrument} · ${formatR(r)}${when ? ` · ${when}` : ""}`;
}
