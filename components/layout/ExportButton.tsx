"use client";

import { Download } from "lucide-react";
import type { TradeFeedItem } from "@/lib/supabase/types";
import { outcomeOf, profileOf } from "@/lib/stats";

function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function ExportButton({ trades }: { trades: TradeFeedItem[] }) {
  function exportCsv() {
    const header = [
      "Date",
      "Trader",
      "Instrument",
      "Direction",
      "Session",
      "RR prévu",
      "Résultat R",
      "Issue",
      "Plan",
      "Émotion",
      "Notes",
    ];
    const lines = trades.map((trade) =>
      [
        trade.traded_at,
        profileOf(trade)?.display_name ?? "",
        trade.instrument,
        trade.direction,
        trade.session_tag,
        trade.planned_rr,
        trade.r_result,
        outcomeOf(trade),
        trade.plan_status,
        trade.emotion_tag,
        trade.notes ?? "",
      ]
        .map(csvCell)
        .join(",")
    );
    const csv = "\uFEFF" + [header.map(csvCell).join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `trades-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      onClick={exportCsv}
      disabled={trades.length === 0}
      className="pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-heading transition hover:border-[#93c5fd] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Download size={13} />
      Exporter
    </button>
  );
}
