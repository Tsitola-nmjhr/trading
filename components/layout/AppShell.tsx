import { connection } from "next/server";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar, type SearchItem } from "@/components/layout/TopBar";
import { NewTradeProvider } from "@/components/trades/NewTradeDialog";
import { getTeamData } from "@/lib/team-data";
import { getAdminStatus } from "@/lib/supabase/admin";
import { formatR, profileOf } from "@/lib/stats";
import { getYouTubeId } from "@/lib/youtube";

export async function AppShell({ children }: { children: React.ReactNode }) {
  await connection();
  const [data, adminStatus] = await Promise.all([getTeamData(), getAdminStatus()]);

  const tradeItems: SearchItem[] = data.trades.slice(0, 300).map((trade) => {
    const date = new Date(trade.traded_at);
    const when = Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
    return {
      id: trade.id,
      kind: "trade",
      title: `${trade.instrument} · ${profileOf(trade)?.display_name ?? "Trader"}`,
      detail: `Trade · ${formatR(Number(trade.r_result || 0))}${when ? ` · ${when}` : ""}${trade.notes ? ` · ${trade.notes}` : ""}`,
      href: `/journal?q=${encodeURIComponent(trade.instrument)}`,
    };
  });

  const resourceItems: SearchItem[] = data.resources.map((resource) => ({
    id: resource.id,
    kind: "resource",
    title: resource.title,
    detail:
      resource.resource_type === "pdf"
        ? `PDF · ${resource.file_name ?? "Document"}`
        : getYouTubeId(resource.external_url)
          ? "Vidéo YouTube"
          : "Lien",
    href: `/support?q=${encodeURIComponent(resource.title)}`,
  }));

  return (
    <NewTradeProvider teamId={data.teamId} userId={data.userId}>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar
          isAdmin={adminStatus.isAdmin}
          displayName={data.displayName}
          email={data.email}
        />
        <main className="app-grid min-w-0 flex-1">
          <TopBar
            displayName={data.displayName}
            items={[...resourceItems, ...tradeItems]}
            placeholder="Rechercher un trade, une analyse..."
            userId={data.userId}
            teamId={data.teamId}
            members={data.members}
          />
          {children}
        </main>
      </div>
    </NewTradeProvider>
  );
}
