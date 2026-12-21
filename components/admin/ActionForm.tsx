"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionState } from "@/lib/admin-actions";

const initialState: ActionState = { ok: false, message: "" };

export function ActionForm({
  action,
  children,
  className,
  confirmMessage,
}: {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  confirmMessage?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) {
          event.preventDefault();
        }
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {pending && <p className="text-xs text-slate-400">Traitement…</p>}
      {!pending && state.message && (
        <p
          role="status"
          className={`text-xs ${state.ok ? "text-emerald-300" : "text-rose-400"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
