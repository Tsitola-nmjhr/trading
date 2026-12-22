"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { X } from "lucide-react";
import { TradeComposer } from "./TradeComposer";

interface NewTradeContextValue {
  open: () => void;
}

const NewTradeContext = createContext<NewTradeContextValue | null>(null);

export function useNewTrade() {
  const context = useContext(NewTradeContext);
  if (!context) {
    throw new Error("useNewTrade doit être utilisé dans NewTradeProvider.");
  }
  return context;
}

export function NewTradeProvider({
  teamId,
  userId,
  children,
}: {
  teamId: string | null;
  userId: string;
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const value = useMemo(() => ({ open }), [open]);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, close]);

  return (
    <NewTradeContext.Provider value={value}>
      {children}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-trade-title"
            tabIndex={-1}
            className="my-auto w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0a101b] p-5 shadow-2xl outline-none"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 id="new-trade-title" className="text-lg font-semibold text-white">
                  Nouveau trade
                </h2>
                <p className="text-xs text-slate-500">
                  Choisissez si le trade est en attente, en cours, annulé ou déjà effectué.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fermer le formulaire"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {teamId ? (
              <TradeComposer teamId={teamId} userId={userId} onCreated={close} />
            ) : (
              <p className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm text-slate-400">
                Aucune équipe n&apos;est associée à ce compte. L&apos;administrateur doit vous
                ajouter à une équipe avant que vous puissiez publier un trade.
              </p>
            )}
          </div>
        </div>
      )}
    </NewTradeContext.Provider>
  );
}
