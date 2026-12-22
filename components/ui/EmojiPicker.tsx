"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Smile } from "lucide-react";

const GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: "Trading",
    emojis: ["📈", "📉", "📊", "💹", "🎯", "🚀", "💰", "💵", "🏆", "🔥", "✅", "❌", "⚠️", "🛑", "⏳", "🕒", "📌", "🧠", "💡", "🔍"],
  },
  {
    label: "Réactions",
    emojis: ["😀", "😁", "😂", "😉", "😊", "😍", "🤔", "😎", "😅", "😬", "😢", "😡", "🤯", "😴", "🥳", "👍", "👎", "👏", "🙏", "💪", "🙌", "👀", "🤝", "❤️"],
  },
  {
    label: "Symboles",
    emojis: ["⭐", "✨", "💯", "🔔", "📝", "📅", "🟢", "🔴", "🟡", "🔵", "⬆️", "⬇️", "➡️", "🔁", "✔️", "❗", "❓", "🎉"],
  },
];

export function insertAtCursor(
  element: HTMLTextAreaElement | null,
  value: string,
  insertion: string,
  onChange: (next: string) => void
) {
  const start = element?.selectionStart ?? value.length;
  const end = element?.selectionEnd ?? value.length;
  const next = `${value.slice(0, start)}${insertion}${value.slice(end)}`;
  onChange(next);
  const caret = start + insertion.length;
  requestAnimationFrame(() => {
    if (!element) return;
    element.focus();
    element.setSelectionRange(caret, caret);
  });
}

export function EmojiPicker({
  targetRef,
  value,
  onChange,
  disabled = false,
  label = "Ajouter un émoji",
  iconOnly = false,
}: {
  targetRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  label?: string;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label}
        onClick={() => setOpen((current) => !current)}
        className={
          iconOnly
            ? "flex h-8 w-8 items-center justify-center rounded-full text-[#0866ff] transition hover:bg-black/5 disabled:opacity-50"
            : "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted transition hover:bg-[#2563eb]/10 hover:text-[#2563eb] disabled:opacity-50"
        }
      >
        <Smile size={iconOnly ? 20 : 16} />
        {!iconOnly && <span>Émoji</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choix d'un émoji"
          className={`card absolute bottom-full z-50 mb-2 max-h-64 w-[min(280px,calc(100vw-3rem))] overflow-y-auto p-2 shadow-xl ${
            iconOnly ? "right-0" : "left-0"
          }`}
        >
          {GROUPS.map((group) => (
            <div key={group.label} className="mb-2 last:mb-0">
              <div className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                {group.label}
              </div>
              <div className="grid grid-cols-8 gap-0.5">
                {group.emojis.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Insérer ${emoji}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => insertAtCursor(targetRef.current, value, emoji, onChange)}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-lg leading-none hover:bg-[#2563eb]/10"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
