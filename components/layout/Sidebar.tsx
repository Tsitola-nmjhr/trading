"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Award,
  BarChart3,
  BookOpen,
  ChevronDown,
  Clock3,
  Home,
  LineChart,
  LogOut,
  Menu,
  MessagesSquare,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LogoMark } from "./Logo";
import { CHAT_READ_EVENT, chatReadKey, onRealtimeChange } from "@/lib/realtime";

function useChatUnread(userId: string, teamId: string | null) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!teamId) return;
    const currentTeamId = teamId;
    const supabase = createClient();
    let cancelled = false;

    async function load() {
      if (pathname.startsWith("/chat")) {
        if (!cancelled) setUnread(0);
        return;
      }
      let since = "";
      try {
        since = window.localStorage.getItem(chatReadKey(userId, currentTeamId)) ?? "";
      } catch {
        since = "";
      }
      let query = supabase
        .from("team_messages")
        .select("id", { count: "exact", head: true })
        .eq("team_id", currentTeamId)
        .neq("author_id", userId);
      if (!since) {
        since = new Date().toISOString();
        try {
          window.localStorage.setItem(chatReadKey(userId, currentTeamId), since);
        } catch {
          // Le stockage local peut être indisponible.
        }
      }
      query = query.gt("created_at", since);
      const { count, error } = await query;
      if (!cancelled && !error) setUnread(count ?? 0);
    }

    load();
    const stop = onRealtimeChange(["team_messages", "*"], () => load());
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 15000);
    window.addEventListener(CHAT_READ_EVENT, load);
    return () => {
      cancelled = true;
      stop();
      window.clearInterval(interval);
      window.removeEventListener(CHAT_READ_EVENT, load);
    };
  }, [teamId, userId, pathname]);

  return unread;
}

const links = [
  { href: "/", label: "Tableau de bord", icon: Home },
  { href: "/journal", label: "Journal de Trades", icon: LineChart },
  { href: "/suivi", label: "Trades", icon: Clock3 },
  { href: "/ranking", label: "Analyses & Stats", icon: BarChart3 },
  { href: "/chat", label: "Chat de l'équipe", icon: MessagesSquare },
  { href: "/certifications", label: "Certification", icon: Award },
  { href: "/support", label: "Ressources", icon: BookOpen, badge: "Beta" },
  { href: "/parametres", label: "Paramètres", icon: Settings },
];

interface Props {
  isAdmin?: boolean;
  displayName: string;
  email: string;
  userId: string;
  teamId: string | null;
}

export function Sidebar({ isAdmin = false, displayName, email, userId, teamId }: Props) {
  const chatUnread = useChatUnread(userId, teamId);
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const items = [
    ...links,
    ...(isAdmin ? [{ href: "/administration", label: "Administration", icon: ShieldCheck }] : []),
  ];

  const initial = (displayName || email || "?").trim().slice(0, 1).toUpperCase();

  useEffect(() => {
    if (!drawerOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawerOpen(false);
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  function navigation(onNavigate?: () => void) {
    return items.map(({ href, label, icon: Icon, ...rest }) => {
      const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
      const badge =
        href === "/chat" && chatUnread > 0
          ? chatUnread > 99
            ? "99+"
            : String(chatUnread)
          : "badge" in rest
            ? rest.badge
            : undefined;
      return (
        <Link
          key={href}
          href={href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={`flex shrink-0 items-center gap-3.5 rounded-xl px-4 py-3 text-sm transition ${
            active
              ? "sidebar-active font-medium"
              : "text-[#b8c6e6] hover:bg-white/5 hover:text-white"
          }`}
        >
          <Icon size={18} />
          <span className="flex-1 whitespace-nowrap">{label}</span>
          {badge && href === "/chat" && (
            <span
              aria-label={`${chatUnread} nouveau${chatUnread > 1 ? "x" : ""} message${chatUnread > 1 ? "s" : ""}`}
              className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none"
              style={{ backgroundColor: "#dc2626", color: "#ffffff" }}
            >
              {badge}
            </span>
          )}
          {badge && href !== "/chat" && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                active ? "bg-white/20 text-white" : "bg-[#2563eb]/30 text-[#bfdbfe]"
              }`}
            >
              {badge}
            </span>
          )}
        </Link>
      );
    });
  }

  function userBlock(onNavigate?: () => void) {
    return (
      <div className="relative">
        {menuOpen && (
          <div className="absolute bottom-full left-0 right-0 mb-2 rounded-xl border border-white/10 bg-[#151a40] p-1.5 shadow-xl">
            <Link
              href="/parametres"
              onClick={() => {
                setMenuOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#c9d5ee] hover:bg-white/5"
            >
              <Settings size={14} />
              Paramètres
            </Link>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#c9d5ee] hover:bg-white/5 disabled:opacity-50"
            >
              <LogOut size={14} />
              {signingOut ? "Déconnexion..." : "Se déconnecter"}
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setMenuOpen((value) => !value)}
          aria-expanded={menuOpen}
          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-white/5"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3b82f6] to-[#1d4ed8] text-xs font-semibold text-white">
            {initial}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium text-white">{displayName}</span>
            <span className="flex items-center gap-1 text-[10px] text-[#9aa0c3]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              En ligne
            </span>
          </span>
          <ChevronDown size={14} className={`text-[#9aa0c3] transition ${menuOpen ? "rotate-180" : ""}`} />
        </button>
      </div>
    );
  }

  return (
    <>
      <aside className="sidebar hidden w-[250px] shrink-0 flex-col md:sticky md:top-0 md:flex md:h-screen">
        <Link href="/" className="flex flex-col items-center px-6 pb-10 pt-8">
          <LogoMark size={44} />
          <div className="mt-2 text-center leading-tight">
            <div className="text-[17px] font-semibold text-white">TradingMG</div>
            <div className="text-[15px] font-semibold text-[#3b82f6]">Pro</div>
          </div>
        </Link>

        <nav className="flex flex-1 flex-col gap-3 px-5">{navigation()}</nav>

        <div className="mt-auto px-5 pb-6 pt-6">{userBlock()}</div>
      </aside>

      <header className="sidebar sticky top-0 z-40 flex items-center justify-between gap-3 px-4 py-3 md:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoMark size={32} />
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-white">TradingMG</span>
            <span className="block text-xs font-semibold text-[#3b82f6]">Pro</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            setDrawerOpen(true);
          }}
          aria-label="Ouvrir le menu"
          aria-expanded={drawerOpen}
          aria-controls="mobile-navigation"
          className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10"
        >
          <Menu size={22} />
          {chatUnread > 0 && (
            <span
              aria-label={`${chatUnread} nouveau${chatUnread > 1 ? "x" : ""} message${chatUnread > 1 ? "s" : ""}`}
              className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none"
              style={{ backgroundColor: "#dc2626", color: "#ffffff" }}
            >
              {chatUnread > 99 ? "99+" : chatUnread}
            </span>
          )}
        </button>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-[#05081c]/60 backdrop-blur-[2px]"
          />
          <div
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="sidebar absolute inset-y-0 left-0 flex w-[min(82vw,290px)] flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 pb-6 pt-5">
              <Link
                href="/"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-2.5"
              >
                <LogoMark size={36} />
                <span className="leading-tight">
                  <span className="block text-[15px] font-semibold text-white">TradingMG</span>
                  <span className="block text-sm font-semibold text-[#3b82f6]">Pro</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fermer le menu"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <nav className="flex flex-1 flex-col gap-2 overflow-y-auto px-4">
              {navigation(() => setDrawerOpen(false))}
            </nav>

            <div className="px-4 pb-5 pt-5">{userBlock(() => setDrawerOpen(false))}</div>
          </div>
        </div>
      )}
    </>
  );
}
