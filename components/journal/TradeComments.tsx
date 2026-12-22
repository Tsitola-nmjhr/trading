"use client";

import { useMemo, useRef, useState } from "react";
import { CornerDownRight, MessageSquare, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { decodeCommentBody, encodeCommentBody, type TradeComment } from "@/lib/comments";
import { EmojiPicker } from "@/components/ui/EmojiPicker";

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
      style={{ backgroundColor: color }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function TradeComments({
  tradeId,
  userId,
  comments,
}: {
  tradeId: string;
  userId: string;
  comments: TradeComment[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<TradeComment | null>(null);
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);

  const threads = useMemo(() => {
    const byId = new Map(comments.map((comment) => [comment.id, comment]));
    const decoded = comments.map((comment) => ({ ...comment, ...decodeCommentBody(comment.body) }));

    function rootOf(replyToId: string | null) {
      let current = replyToId;
      const seen = new Set<string>();
      while (current && byId.has(current) && !seen.has(current)) {
        seen.add(current);
        const parent = decoded.find((item) => item.id === current);
        if (!parent?.replyTo || !byId.has(parent.replyTo)) return current;
        current = parent.replyTo;
      }
      return null;
    }

    const roots = decoded.filter((comment) => !rootOf(comment.replyTo));
    return roots.map((root) => ({
      root,
      replies: decoded
        .filter((comment) => comment.id !== root.id && rootOf(comment.replyTo) === root.id)
        .map((reply) => ({
          ...reply,
          repliedName: reply.replyTo ? decoded.find((item) => item.id === reply.replyTo)?.author_name : undefined,
          directReply: reply.replyTo === root.id,
        })),
    }));
  }, [comments]);

  async function submit(body: string, parentId: string | null, clear: () => void) {
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    const { error: insertError } = await supabase.from("trade_comments").insert({
      trade_id: tradeId,
      author_id: userId,
      body: encodeCommentBody(body, parentId),
    });
    setBusy(false);
    if (insertError) {
      setError(`Le commentaire n'a pas pu être publié : ${insertError.message}`);
      return;
    }
    clear();
    router.refresh();
  }

  async function remove(id: string) {
    if (!window.confirm("Supprimer ce commentaire ?")) return;
    setBusy(true);
    setError(null);
    const { error: deleteError } = await supabase.from("trade_comments").delete().eq("id", id);
    setBusy(false);
    if (deleteError) {
      setError(`Le commentaire n'a pas pu être supprimé : ${deleteError.message}`);
      return;
    }
    router.refresh();
  }

  function CommentRow({
    comment,
    repliedName,
  }: {
    comment: TradeComment & { text: string };
    repliedName?: string;
  }) {
    return (
      <div className="flex gap-2.5">
        <Avatar name={comment.author_name} color={comment.author_color} />
        <div className="min-w-0 flex-1">
          <div className="rounded-xl bg-[var(--input-bg)] px-3 py-2">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-xs font-semibold text-heading">{comment.author_name}</span>
              <span className="text-[10px] text-muted">{formatDate(comment.created_at)}</span>
            </div>
            {repliedName && (
              <div className="text-[10px] text-[#2563eb]">En réponse à {repliedName}</div>
            )}
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground">{comment.text}</p>
          </div>
          <div className="mt-1 flex items-center gap-3 pl-1 text-[11px] text-muted">
            <button
              type="button"
              onClick={() => {
                setReplyTo(comment);
                setReplyText("");
              }}
              className="flex items-center gap-1 hover:text-[#2563eb]"
            >
              <CornerDownRight size={12} />
              Répondre
            </button>
            {comment.author_id === userId && (
              <button
                type="button"
                disabled={busy}
                onClick={() => remove(comment.id)}
                className="flex items-center gap-1 hover:text-rose-400"
              >
                <Trash2 size={12} />
                Supprimer
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-heading">
        <MessageSquare size={16} className="text-[#2563eb]" />
        Commentaires ({comments.length})
      </h3>

      {threads.length === 0 ? (
        <p className="text-xs text-muted">Aucun commentaire pour le moment. Lancez la discussion.</p>
      ) : (
        <div className="space-y-4">
          {threads.map(({ root, replies }) => (
            <div key={root.id} className="space-y-2">
              <CommentRow comment={root} />
              {replies.length > 0 && (
                <div className="ml-6 space-y-2 border-l-2 border-[var(--card-border)] pl-3 sm:ml-9">
                  {replies.map((reply) => (
                    <CommentRow
                      key={reply.id}
                      comment={reply}
                      repliedName={reply.directReply ? undefined : reply.repliedName}
                    />
                  ))}
                </div>
              )}
              {replyTo &&
                (replyTo.id === root.id || replies.some((reply) => reply.id === replyTo.id)) && (
                  <form
                    className="ml-6 space-y-2 sm:ml-9"
                    onSubmit={(event) => {
                      event.preventDefault();
                      submit(replyText, replyTo.id, () => {
                        setReplyText("");
                        setReplyTo(null);
                      });
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted">
                      <span>Réponse à {replyTo.author_name}</span>
                      <button type="button" onClick={() => setReplyTo(null)} className="hover:text-heading">
                        Annuler
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <textarea
                        ref={replyRef}
                        autoFocus
                        value={replyText}
                        onChange={(event) => setReplyText(event.target.value)}
                        rows={2}
                        placeholder="Écrire une réponse…"
                        className="field min-w-0 flex-1 resize-none rounded-lg px-3 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={busy || !replyText.trim()}
                        className="btn-primary self-end rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        Répondre
                      </button>
                    </div>
                    <EmojiPicker
                      targetRef={replyRef}
                      value={replyText}
                      onChange={setReplyText}
                      disabled={busy}
                      label="Ajouter un émoji à la réponse"
                    />
                  </form>
                )}
            </div>
          ))}
        </div>
      )}

      <form
        className="space-y-1"
        onSubmit={(event) => {
          event.preventDefault();
          submit(text, null, () => setText(""));
        }}
      >
        <div className="flex gap-2">
        <textarea
          ref={textRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={2}
          placeholder="Ajouter un commentaire…"
          className="field min-w-0 flex-1 resize-none rounded-lg px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label="Publier le commentaire"
          className="btn-primary flex items-center gap-1.5 self-end rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50"
        >
          <Send size={14} />
          <span className="hidden sm:inline">Publier</span>
        </button>
        </div>
        <EmojiPicker targetRef={textRef} value={text} onChange={setText} disabled={busy} label="Ajouter un émoji au commentaire" />
      </form>

      {error && <p className="text-xs text-rose-400">{error}</p>}
    </section>
  );
}
