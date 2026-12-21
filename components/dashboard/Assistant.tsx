"use client";

import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { formatR } from "@/lib/stats";

interface Props {
  cumulativeR: number;
  expectancy: number;
  winrate: number;
  maxDrawdown: number;
  planRespect: number;
  totalTrades: number;
  bestSession: string;
}

export function Assistant(props: Props) {
  const [open, setOpen] = useState(false);

  const summary =
    props.totalTrades === 0
      ? "Aucun trade n'est encore enregistré. Ajoutez un premier trade pour obtenir une lecture de vos performances."
      : [
          `Sur ${props.totalTrades} trade${props.totalTrades > 1 ? "s" : ""}, le résultat cumulé est de ${formatR(props.cumulativeR)}, avec une espérance de ${formatR(props.expectancy)} par trade.`,
          `Le taux de réussite est de ${props.winrate.toFixed(1)} % et le drawdown maximal atteint ${formatR(props.maxDrawdown)}.`,
          `Le plan a été respecté sur ${Math.round(props.planRespect)} % des trades. La session la plus rentable est ${props.bestSession}.`,
        ].join(" ");

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2">
      {open && (
        <div className="w-80 rounded-xl border border-slate-700 bg-[#0b1220] p-4 shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
              <Sparkles size={14} className="text-emerald-400" />
              Lecture des performances
            </span>
            <button
              onClick={() => setOpen(false)}
              aria-label="Fermer"
              className="text-slate-400 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">{summary}</p>
        </div>
      )}
      <button
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full border border-slate-700 bg-[#111827] px-4 py-2 text-xs text-slate-200 shadow-lg transition hover:border-emerald-500/60"
      >
        <Sparkles size={14} className="text-emerald-400" />
        Demandez à Gemini
      </button>
    </div>
  );
}
