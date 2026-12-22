import { Suspense } from "react";
import { connection } from "next/server";
import { JournalBoard } from "@/components/journal/JournalBoard";
import type { TradeComment } from "@/lib/comments";
import { firstParam, getTeamData } from "@/lib/team-data";
import { createClient } from "@/lib/supabase/server";
import { isCompleted } from "@/lib/trade-status";

type SearchParams = Promise<{ trader?: string | string[]; q?: string | string[]; trade?: string | string[] }>;

async function JournalContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const [data, params] = await Promise.all([getTeamData(), searchParams]);
  const selectedMember = data.members.find((m) => m.user_id === firstParam(params.trader));
  const query = (firstParam(params.q) ?? "").trim();

  const comments: TradeComment[] = [];
  const errors = [...data.errors];

  if (data.trades.length > 0) {
    const supabase = await createClient();
    const tradeIds = data.trades.map((trade) => trade.id);
    for (let index = 0; index < tradeIds.length; index += 100) {
      const { data: rows, error } = await supabase
        .from("trade_comments")
        .select("id, trade_id, author_id, body, created_at")
        .in("trade_id", tradeIds.slice(index, index + 100))
        .order("created_at", { ascending: true });
      if (error) {
        errors.push(`Commentaires : ${error.message}`);
        break;
      }
      for (const row of rows ?? []) {
        const member = data.members.find((item) => item.user_id === row.author_id);
        comments.push({
          id: String(row.id),
          trade_id: String(row.trade_id),
          author_id: String(row.author_id),
          body: String(row.body ?? ""),
          created_at: String(row.created_at),
          author_name:
            member?.display_name ??
            (row.author_id === data.userId ? data.displayName : "Membre"),
          author_color: member?.accent_color ?? "#64748b",
        });
      }
    }
  }

  const requestedTrade = firstParam(params.trade);
  const trackedRequest = requestedTrade
    ? data.allTrades.find((trade) => trade.id === requestedTrade && !isCompleted(trade))
    : undefined;

  return (
    <div className="space-y-4 p-4 sm:p-6 sm:pt-4">
      {trackedRequest && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-600">
          Le trade {trackedRequest.instrument} n&apos;est pas encore dans le journal. Il se trouve dans{" "}
          <a href={`/suivi?trade=${trackedRequest.id}`} className="font-semibold underline">
            les trades en attente et en cours
          </a>
          .
        </p>
      )}

      {errors.length > 0 && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          {errors.join(" · ")}
        </p>
      )}

      <JournalBoard
        key={firstParam(params.trade) ?? "journal"}
        initialTradeId={firstParam(params.trade)}
        trades={data.trades}
        members={data.members}
        userId={data.userId}
        comments={comments}
        initialQuery={query}
        selectedTrader={selectedMember?.user_id}
        teamId={data.teamId}
        trackedCount={data.allTrades.length - data.trades.length}
      />
    </div>
  );
}

export default function JournalPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Chargement du journal…</div>}>
      <JournalContent searchParams={searchParams} />
    </Suspense>
  );
}
