import { Suspense } from "react";
import { connection } from "next/server";
import { TrackedTradesBoard } from "@/components/journal/TrackedTradesBoard";
import type { TradeComment } from "@/lib/comments";
import { firstParam, getTeamData } from "@/lib/team-data";
import { createClient } from "@/lib/supabase/server";
import { isCompleted } from "@/lib/trade-status";

type SearchParams = Promise<{ trader?: string | string[]; trade?: string | string[] }>;

async function TrackedContent({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const [data, params] = await Promise.all([getTeamData(), searchParams]);
  const selectedMember = data.members.find((m) => m.user_id === firstParam(params.trader));
  const trades = data.allTrades.filter((trade) => !isCompleted(trade));

  const comments: TradeComment[] = [];
  const errors = [...data.errors];

  if (trades.length > 0) {
    const supabase = await createClient();
    const tradeIds = trades.map((trade) => trade.id);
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
  const requested = requestedTrade
    ? data.allTrades.find((trade) => trade.id === requestedTrade)
    : undefined;

  return (
    <div className="space-y-4 p-4 sm:p-6 sm:pt-4">
      {errors.length > 0 && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          {errors.join(" · ")}
        </p>
      )}

      {requested && isCompleted(requested) && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-600">
          Ce trade est effectué. Il se trouve dans le{" "}
          <a href={`/journal?trade=${requested.id}`} className="font-semibold underline">
            journal de trades
          </a>
          .
        </p>
      )}

      <TrackedTradesBoard
        key={requestedTrade ?? "suivi"}
        initialTradeId={requested && !isCompleted(requested) ? requested.id : undefined}
        trades={trades}
        members={data.members}
        userId={data.userId}
        comments={comments}
        selectedTrader={selectedMember?.user_id}
        teamId={data.teamId}
      />
    </div>
  );
}

export default function TrackedTradesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Chargement des trades…</div>}>
      <TrackedContent searchParams={searchParams} />
    </Suspense>
  );
}
