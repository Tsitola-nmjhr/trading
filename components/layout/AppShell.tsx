import { connection } from "next/server";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar, type SearchItem } from "@/components/layout/TopBar";
import { NewTradeProvider } from "@/components/trades/NewTradeDialog";
import { getTeamData } from "@/lib/team-data";
import { getAdminStatus } from "@/lib/supabase/admin";
import { formatR, profileOf } from "@/lib/stats";
import { getYouTubeId } from "@/lib/youtube";
import { TRADE_STATUS_LABELS, isCompleted, statusHref, statusOf } from "@/lib/trade-status";
import { RealtimeSync } from "@/components/layout/RealtimeSync";
import { createClient } from "@/lib/supabase/server";
import type { TeamCertification } from "@/lib/certifications";

export async function AppShell({ children }: { children: React.ReactNode }) {
  await connection();
  const [data, adminStatus] = await Promise.all([getTeamData(), getAdminStatus()]);

  const tradeItems: SearchItem[] = data.allTrades.slice(0, 300).map((trade) => {
    const date = new Date(trade.traded_at);
    const when = Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
    const status = statusOf(trade);
    const result = isCompleted(trade)
      ? formatR(Number(trade.r_result || 0))
      : TRADE_STATUS_LABELS[status];
    return {
      id: trade.id,
      kind: "trade",
      title: `${trade.instrument} · ${profileOf(trade)?.display_name ?? "Trader"}`,
      detail: `Trade · ${result}${when ? ` · ${when}` : ""}${trade.notes ? ` · ${trade.notes}` : ""}`,
      href: statusHref(trade.id, status),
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

  let certificationItems: SearchItem[] = [];
  if (data.teamId) {
    const supabase = await createClient();
    const { data: certifications } = await supabase
      .from("team_certifications")
      .select("id, firm_name, title, mime_type, file_name")
      .eq("team_id", data.teamId)
      .order("created_at", { ascending: false })
      .limit(100);
    certificationItems = ((certifications ?? []) as Pick<
      TeamCertification,
      "id" | "firm_name" | "title" | "mime_type" | "file_name"
    >[]).map((item) => ({
      id: item.id,
      kind: "resource",
      title: item.title,
      detail: `Certification · ${item.firm_name}`,
      href: `/certifications?q=${encodeURIComponent(item.title)}`,
    }));
  }

  return (
    <NewTradeProvider teamId={data.teamId} userId={data.userId}>
      <RealtimeSync teamId={data.teamId} userId={data.userId} />
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar
          isAdmin={adminStatus.isAdmin}
          displayName={data.displayName}
          email={data.email}
          userId={data.userId}
          teamId={data.teamId}
        />
        <main className="app-grid min-w-0 flex-1">
          <TopBar
            displayName={data.displayName}
            items={[...certificationItems, ...resourceItems, ...tradeItems]}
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
