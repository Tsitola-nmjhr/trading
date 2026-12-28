"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Reply,
  Send,
  Smile,
  SmilePlus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Member } from "@/lib/stats";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { CHAT_READ_EVENT, chatReadKey, onRealtimeChange } from "@/lib/realtime";
import {
  MAX_CHAT_FILES,
  MAX_CHAT_FILE_SIZE,
  chatFileUrl,
  chatReplyPreview,
  decodeChatBody,
  encodeChatBody,
  formatDuration,
  formatFileSize,
  isAudioAttachment,
  isImageAttachment,
  isVideoAttachment,
  isVoiceAttachment,
  type ChatAttachment,
  type ChatReply,
} from "@/lib/chat-attachments";
import { VoiceMessage } from "./VoiceMessage";
import {
  REACTION_EMOJIS,
  REACTION_LABELS,
  type MessageReaction,
} from "@/lib/chat-reactions";

export interface ChatMessage {
  id: string;
  team_id: string;
  author_id: string;
  body: string;
  created_at: string;
}

const MESSENGER_BLUE = "#0866ff";
const MAX_VOICE_SECONDS = 10 * 60;

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Aujourd'hui";
  if (date.toDateString() === yesterday.toDateString()) return "Hier";
  return date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

function timeLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function separatorLabel(value: string) {
  return `${dayLabel(value)} · ${timeLabel(value)}`;
}

function markChatRead(userId: string, teamId: string) {
  try {
    window.localStorage.setItem(chatReadKey(userId, teamId), new Date().toISOString());
  } catch {
    // Le stockage local peut être indisponible.
  }
  window.dispatchEvent(new Event(CHAT_READ_EVENT));
}

function Avatar({
  name,
  color,
  size = 28,
}: {
  name: string;
  color: string;
  size?: number;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ backgroundColor: color, width: size, height: size, fontSize: Math.max(10, size * 0.4) }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function AttachmentView({ attachment, own }: { attachment: ChatAttachment; own: boolean }) {
  const url = chatFileUrl(attachment.path);
  const downloadUrl = chatFileUrl(attachment.path, true);

  if (isVoiceAttachment(attachment)) {
    return <VoiceMessage attachment={attachment} own={own} />;
  }

  if (isImageAttachment(attachment)) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block" title={attachment.name}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={attachment.name}
          loading="lazy"
          className="max-h-80 max-w-full rounded-[18px] object-contain"
        />
      </a>
    );
  }

  if (isVideoAttachment(attachment)) {
    return <video src={url} controls preload="metadata" className="max-h-80 max-w-full rounded-[18px]" />;
  }

  if (isAudioAttachment(attachment)) {
    return (
      <div className={`rounded-[18px] px-3 py-2 ${own ? "text-white" : ""}`} style={own ? { backgroundColor: MESSENGER_BLUE } : undefined}>
        <div className={!own ? "rounded-[18px] bg-[var(--messenger-incoming)] px-3 py-2" : ""}>
          <VoiceMessage attachment={attachment} own={own} />
          <a
            href={downloadUrl}
            className={`mt-1 flex items-center gap-1 text-[11px] ${own ? "text-blue-100" : "text-[var(--muted)]"}`}
          >
            <Download size={11} />
            {attachment.name}
          </a>
        </div>
      </div>
    );
  }

  const Icon = attachment.type.startsWith("text/") || /\.(txt|csv|md|log)$/i.test(attachment.name) ? FileText : FileIcon;
  return (
    <a
      href={downloadUrl}
      className={`flex min-w-[210px] items-center gap-3 rounded-[18px] px-3 py-2.5 transition ${
        own ? "text-white hover:brightness-110" : "bg-[var(--messenger-incoming)] text-[var(--heading)] hover:brightness-95"
      }`}
      style={own ? { backgroundColor: MESSENGER_BLUE } : undefined}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
          own ? "bg-white/20" : "bg-[#0866ff]/10 text-[#0866ff]"
        }`}
      >
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{attachment.name}</span>
        {attachment.size > 0 && (
          <span className={`block text-[11px] ${own ? "text-blue-100" : "text-[var(--muted)]"}`}>
            {formatFileSize(attachment.size)}
          </span>
        )}
      </span>
      <Download size={16} className="shrink-0 opacity-80" />
    </a>
  );
}

function pickRecorderType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function TeamChat({
  teamId,
  teamName,
  userId,
  members,
  initialMessages,
  unavailable,
  loadError,
  initialReactions = [],
  reactionsUnavailable = false,
}: {
  teamId: string | null;
  teamName: string;
  userId: string;
  members: Member[];
  initialMessages: ChatMessage[];
  unavailable: boolean;
  loadError: string | null;
  initialReactions?: MessageReaction[];
  reactionsUnavailable?: boolean;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [messages, setMessages] = useState(initialMessages);
  const [previousInitial, setPreviousInitial] = useState(initialMessages);
  if (previousInitial !== initialMessages) {
    setPreviousInitial(initialMessages);
    setMessages(initialMessages);
  }
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [stickToBottom, setStickToBottom] = useState(true);
  const [reactions, setReactions] = useState(initialReactions);
  const [previousReactions, setPreviousReactions] = useState(initialReactions);
  if (previousReactions !== initialReactions) {
    setPreviousReactions(initialReactions);
    setReactions(initialReactions);
  }
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [detailsFor, setDetailsFor] = useState<string | null>(null);
  const [reactionBusy, setReactionBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const reactionsMissing = reactionsUnavailable;

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartedRef = useRef(0);
  const discardRef = useRef(false);
  const recordTimerRef = useRef<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceDraft, setVoiceDraft] = useState<{ file: File; url: string; duration: number } | null>(null);

  const memberById = useMemo(() => new Map(members.map((member) => [member.user_id, member])), [members]);
  const activeReply = replyTo && messages.some((message) => message.id === replyTo.id) ? replyTo : null;

  function memberName(authorId: string) {
    if (authorId === userId) return "Vous";
    return memberById.get(authorId)?.display_name ?? "Membre";
  }

  function replyDraft(message: ChatMessage): ChatReply {
    return {
      id: message.id,
      authorId: message.author_id,
      authorName: memberName(message.author_id),
      preview: chatReplyPreview(message.body),
    };
  }

  function startReply(message: ChatMessage) {
    setReplyTo(message);
    setPickerFor(null);
    setDetailsFor(null);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function jumpToMessage(id: string) {
    const node = document.getElementById(`chat-message-${id}`);
    if (!node) {
      setError("Le message d'origine n'est plus visible dans cette conversation.");
      return;
    }
    setError(null);
    setStickToBottom(false);
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(id);
    window.setTimeout(() => {
      setHighlightId((current) => (current === id ? null : current));
    }, 1600);
  }

  useEffect(() => {
    if (!teamId || unavailable) return;
    const currentTeamId = teamId;
    const supabase = createClient();
    let cancelled = false;

    async function reload() {
      const { data, error: reloadError } = await supabase
        .from("team_messages")
        .select("id, team_id, author_id, body, created_at")
        .eq("team_id", currentTeamId)
        .order("created_at", { ascending: false })
        .limit(300);
      if (cancelled || reloadError) return;
      setMessages(((data ?? []) as ChatMessage[]).reverse());
    }

    async function reloadReactions() {
      const { data, error: reactionError } = await supabase
        .from("team_message_reactions")
        .select("message_id, user_id, team_id, emoji, created_at")
        .eq("team_id", currentTeamId)
        .order("created_at", { ascending: true });
      if (cancelled || reactionError) return;
      setReactions((data ?? []) as MessageReaction[]);
    }

    const channel = supabase
      .channel(`team-chat:${currentTeamId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "team_messages", filter: `team_id=eq.${currentTeamId}` },
        () => {
          reload();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "team_message_reactions",
          filter: `team_id=eq.${currentTeamId}`,
        },
        () => {
          reloadReactions();
        }
      )
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") {
          reload();
          reloadReactions();
        }
      });

    const stop = onRealtimeChange(["team_messages", "team_message_reactions", "*"], (detail) => {
      if (detail.table !== "team_message_reactions") reload();
      reloadReactions();
    });

    const fallback = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        reload();
        reloadReactions();
      }
    }, 15000);

    return () => {
      cancelled = true;
      stop();
      window.clearInterval(fallback);
      supabase.removeChannel(channel);
    };
  }, [teamId, unavailable]);

  useEffect(() => {
    if (!teamId || unavailable) return;
    if (document.visibilityState === "visible") markChatRead(userId, teamId);
  }, [messages, teamId, userId, unavailable]);

  useEffect(() => {
    if (!stickToBottom || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, stickToBottom]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        discardRef.current = true;
        recorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (voiceDraft) URL.revokeObjectURL(voiceDraft.url);
    };
  }, [voiceDraft]);

  function addFiles(incoming: File[]) {
    if (incoming.length === 0) return;
    setError(null);
    const tooLarge = incoming.filter((file) => file.size > MAX_CHAT_FILE_SIZE);
    const accepted = incoming.filter((file) => file.size <= MAX_CHAT_FILE_SIZE);
    const messagesToShow: string[] = [];
    if (tooLarge.length > 0) {
      messagesToShow.push(
        `${tooLarge.map((file) => `« ${file.name} » (${formatFileSize(file.size)})`).join(", ")} dépasse la limite de 20 Mo.`
      );
    }
    setFiles((current) => {
      const next = [...current, ...accepted];
      if (next.length > MAX_CHAT_FILES) {
        messagesToShow.push(`Vous pouvez joindre au maximum ${MAX_CHAT_FILES} fichiers par message.`);
      }
      return next.slice(0, MAX_CHAT_FILES);
    });
    if (messagesToShow.length > 0) setError(messagesToShow.join(" "));
  }

  async function removeStoredFiles(paths: string[]) {
    if (paths.length === 0) return;
    try {
      await fetch("/api/chat/files", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths }),
      });
    } catch {
      // Les fichiers restent alors dans le stockage, sans être visibles dans le chat.
    }
  }

  function stopRecording(discard: boolean) {
    discardRef.current = discard;
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    setRecording(false);
  }

  async function startRecording() {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("L'enregistrement vocal n'est pas disponible dans ce navigateur.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickRecorderType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      discardRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        const duration = Math.max(1, (Date.now() - recordStartedRef.current) / 1000);
        const type = (recorder.mimeType || mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (discardRef.current || blob.size === 0) return;
        const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const file = new File([blob], `message-vocal-${Date.now()}.${extension}`, { type });
        if (file.size > MAX_CHAT_FILE_SIZE) {
          setError("Le message vocal dépasse la limite de 20 Mo.");
          return;
        }
        setVoiceDraft({ file, url: URL.createObjectURL(blob), duration });
      };

      recordStartedRef.current = Date.now();
      recorder.start(250);
      setRecordSeconds(0);
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - recordStartedRef.current) / 1000;
        setRecordSeconds(elapsed);
        if (elapsed >= MAX_VOICE_SECONDS) stopRecording(false);
      }, 250);
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      const name = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
      setError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "L'accès au microphone a été refusé. Autorisez le microphone dans votre navigateur pour envoyer un message vocal."
          : name === "NotFoundError"
            ? "Aucun microphone n'a été trouvé."
            : "L'enregistrement vocal n'a pas pu démarrer."
      );
    }
  }

  async function send(options?: { voice?: { file: File; duration: number }; text?: string }) {
    const voice = options?.voice;
    const quickText = options?.text;
    const messageText = voice ? "" : (quickText ?? text).trim();
    const outgoing = voice ? [voice.file] : quickText ? [] : files;
    if ((!messageText && outgoing.length === 0) || !teamId || sending) return;
    const reply = activeReply ? replyDraft(activeReply) : null;
    setSending(true);
    setError(null);

    const uploaded: ChatAttachment[] = [];
    for (const file of outgoing) {
      const form = new FormData();
      form.append("teamId", teamId);
      form.append("file", file);
      let response: Response;
      try {
        response = await fetch("/api/chat/files", { method: "POST", body: form });
      } catch {
        await removeStoredFiles(uploaded.map((item) => item.path));
        setSending(false);
        setError(
          voice ? "Le message vocal n'a pas pu être envoyé." : `Le fichier « ${file.name} » n'a pas pu être envoyé.`
        );
        return;
      }
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.path) {
        await removeStoredFiles(uploaded.map((item) => item.path));
        setSending(false);
        setError(result?.error ?? `Le fichier « ${file.name} » n'a pas pu être envoyé.`);
        return;
      }
      uploaded.push(
        voice
          ? { ...(result as ChatAttachment), voice: true, duration: Math.round(voice.duration * 10) / 10 }
          : (result as ChatAttachment)
      );
    }

    const body = encodeChatBody(messageText, uploaded, reply);
    if (body.length > 2000) {
      await removeStoredFiles(uploaded.map((item) => item.path));
      setSending(false);
      setError("Le message est trop long avec ces fichiers. Raccourcissez le texte ou envoyez moins de fichiers.");
      return;
    }

    const supabase = createClient();
    const { data, error: insertError } = await supabase
      .from("team_messages")
      .insert({ team_id: teamId, author_id: userId, body })
      .select("id, team_id, author_id, body, created_at")
      .single();
    setSending(false);
    if (insertError || !data) {
      await removeStoredFiles(uploaded.map((item) => item.path));
      setError(`Le message n'a pas pu être envoyé : ${insertError?.message ?? "erreur inconnue"}`);
      return;
    }
    setMessages((current) =>
      current.some((message) => message.id === data.id) ? current : [...current, data as ChatMessage]
    );
    if (voice) {
      setVoiceDraft(null);
    } else if (!quickText) {
      setText("");
      setFiles([]);
    }
    setReplyTo(null);
    setStickToBottom(true);
    if (!voice) inputRef.current?.focus();
  }

  useEffect(() => {
    if (!pickerFor && !detailsFor && !replyTo) return;
    function onPointer(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-reaction-ui]")) return;
      setPickerFor(null);
      setDetailsFor(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (pickerFor || detailsFor) {
        setPickerFor(null);
        setDetailsFor(null);
        return;
      }
      setReplyTo(null);
    }
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [pickerFor, detailsFor, replyTo]);

  async function react(message: ChatMessage, emoji: string) {
    if (!teamId || reactionBusy || reactionsMissing) return;
    setPickerFor(null);
    setReactionBusy(true);
    setError(null);
    const supabase = createClient();
    const current = reactions.find(
      (reaction) => reaction.message_id === message.id && reaction.user_id === userId
    );
    const previous = reactions;

    if (current?.emoji === emoji) {
      setReactions((items) =>
        items.filter((item) => !(item.message_id === message.id && item.user_id === userId))
      );
      const { error: deleteError } = await supabase
        .from("team_message_reactions")
        .delete()
        .eq("message_id", message.id)
        .eq("user_id", userId);
      setReactionBusy(false);
      if (deleteError) {
        setReactions(previous);
        setError(`La réaction n'a pas pu être retirée : ${deleteError.message}`);
      }
      return;
    }

    const next: MessageReaction = {
      message_id: message.id,
      user_id: userId,
      team_id: teamId,
      emoji,
      created_at: new Date().toISOString(),
    };
    setReactions((items) => [
      ...items.filter((item) => !(item.message_id === message.id && item.user_id === userId)),
      next,
    ]);
    const { error: saveError } = await supabase
      .from("team_message_reactions")
      .upsert({ ...next }, { onConflict: "message_id,user_id" });
    setReactionBusy(false);
    if (saveError) {
      setReactions(previous);
      setError(`La réaction n'a pas pu être enregistrée : ${saveError.message}`);
    }
  }

  async function remove(message: ChatMessage) {
    if (!window.confirm("Supprimer ce message ?")) return;
    const supabase = createClient();
    const previous = messages;
    setMessages((current) => current.filter((item) => item.id !== message.id));
    const { data: deleted, error: deleteError } = await supabase
      .from("team_messages")
      .delete()
      .eq("id", message.id)
      .select("id");
    if (deleteError || !deleted || deleted.length === 0) {
      setMessages(previous);
      setError(`Le message n'a pas pu être supprimé${deleteError ? ` : ${deleteError.message}` : "."}`);
      return;
    }
    await removeStoredFiles(decodeChatBody(message.body).attachments.map((item) => item.path));
  }

  function resizeInput() {
    const element = inputRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
  }

  useEffect(() => {
    resizeInput();
  }, [text]);

  const canSend = Boolean(text.trim()) || files.length > 0;
  const otherMembers = members.filter((member) => member.user_id !== userId);

  return (
    <div className="messenger-chat flex h-[calc(100dvh-76px)] min-h-[480px] flex-col p-2 sm:p-4 sm:pt-3">
      <section
        className={`relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card)] shadow-sm ${
          dragging ? "ring-2 ring-[#0866ff]" : ""
        }`}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) {
            event.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(false);
          addFiles(Array.from(event.dataTransfer.files));
        }}
      >
        <header className="flex items-center gap-3 border-b border-[var(--card-border)] px-4 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#00c6ff] to-[#0866ff] text-white">
            <Users size={19} />
            <span
              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[var(--card)] ${
                live ? "bg-[#31a24c]" : "bg-[#f5a623]"
              }`}
              title={live ? "En direct" : "Connexion…"}
            />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-semibold text-[var(--heading)]">{teamName}</h1>
            <p className="truncate text-xs text-[var(--muted)]">
              {members.length} membre{members.length > 1 ? "s" : ""}
              {otherMembers.length > 0 && ` · ${otherMembers.map((member) => member.display_name).join(", ")}`}
            </p>
          </div>
          <div className="hidden -space-x-2 sm:flex">
            {members.slice(0, 5).map((member) => (
              <span key={member.user_id} className="rounded-full border-2 border-[var(--card)]" title={member.display_name}>
                <Avatar name={member.display_name} color={member.accent_color} size={30} />
              </span>
            ))}
          </div>
        </header>

        {!teamId ? (
          <p className="p-6 text-sm text-[var(--muted)]">
            Aucune équipe n&apos;est associée à ce compte. Le chat est disponible pour les membres d&apos;une équipe.
          </p>
        ) : unavailable ? (
          <div className="space-y-2 p-6 text-sm text-[var(--muted)]">
            <p className="font-medium text-[var(--heading)]">Le chat n&apos;est pas encore activé dans la base de données.</p>
            <p>
              Exécutez le script <code>supabase/chat-temps-reel.sql</code> dans Supabase, menu SQL Editor.
            </p>
            {loadError && <p className="text-xs">{loadError}</p>}
          </div>
        ) : (
          <>
            {dragging && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#0866ff]/10 text-sm font-semibold text-[#0866ff]">
                Déposez les fichiers ici (20 Mo maximum par fichier)
              </div>
            )}

            <div
              ref={listRef}
              onScroll={(event) => {
                const element = event.currentTarget;
                setStickToBottom(element.scrollHeight - element.scrollTop - element.clientHeight < 80);
              }}
              className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4"
              aria-live="polite"
            >
              <div className="mb-4 flex flex-col items-center pt-4 text-center">
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#00c6ff] to-[#0866ff] text-white">
                  <Users size={36} />
                </span>
                <p className="mt-3 text-xl font-bold text-[var(--heading)]">{teamName}</p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Discussion de l&apos;équipe · {members.length} membre{members.length > 1 ? "s" : ""}
                </p>
              </div>

              {messages.length === 0 && (
                <p className="py-6 text-center text-sm text-[var(--muted)]">
                  Aucun message pour le moment. Écrivez le premier message à votre équipe.
                </p>
              )}

              {messages.map((message, index) => {
                const own = message.author_id === userId;
                const member = memberById.get(message.author_id);
                const name = member?.display_name ?? (own ? "Vous" : "Membre");
                const previous = messages[index - 1];
                const next = messages[index + 1];
                const time = new Date(message.created_at).getTime();
                const previousTime = previous ? new Date(previous.created_at).getTime() : 0;
                const showSeparator = !previous || time - previousTime > 60 * 60 * 1000;
                const content = decodeChatBody(message.body);
                const quoted = content.reply;
                const firstOfGroup =
                  showSeparator || !previous || previous.author_id !== message.author_id || Boolean(quoted);
                const nextTime = next ? new Date(next.created_at).getTime() : 0;
                const nextBreak = next ? nextTime - time > 60 * 60 * 1000 : true;
                const nextIsReply = next ? Boolean(decodeChatBody(next.body).reply) : false;
                const lastOfGroup = !next || next.author_id !== message.author_id || nextBreak || nextIsReply;
                const quotedLive = quoted ? messages.find((item) => item.id === quoted.id) : undefined;
                const quotedPreview = quotedLive ? chatReplyPreview(quotedLive.body) : quoted?.preview;
                const quotedAuthor = quoted
                  ? quotedLive
                    ? memberName(quotedLive.author_id)
                    : quoted.authorName
                  : "";
                const outsideAttachments = content.attachments.filter(
                  (attachment) =>
                    isImageAttachment(attachment) ||
                    isVideoAttachment(attachment) ||
                    (!isVoiceAttachment(attachment) && !isAudioAttachment(attachment))
                );
                const insideAttachments = content.attachments.filter(
                  (attachment) => !outsideAttachments.includes(attachment)
                );

                const topRadius = firstOfGroup ? "18px" : "4px";
                const bottomRadius = lastOfGroup ? "18px" : "4px";
                const bubbleRadius = own
                  ? {
                      borderTopLeftRadius: "18px",
                      borderBottomLeftRadius: "18px",
                      borderTopRightRadius: topRadius,
                      borderBottomRightRadius: bottomRadius,
                    }
                  : {
                      borderTopRightRadius: "18px",
                      borderBottomRightRadius: "18px",
                      borderTopLeftRadius: topRadius,
                      borderBottomLeftRadius: bottomRadius,
                    };

                return (
                  <div
                    key={message.id}
                    id={`chat-message-${message.id}`}
                    className={`rounded-2xl transition ${highlightId === message.id ? "bg-[#0866ff]/10" : ""}`}
                  >
                    {showSeparator && (
                      <div className="py-3 text-center text-[11px] font-medium capitalize text-[var(--muted)]">
                        {separatorLabel(message.created_at)}
                      </div>
                    )}
                    <div
                      className={`group flex items-end gap-2 ${own ? "justify-end" : "justify-start"} ${
                        firstOfGroup ? "mt-2" : "mt-[2px]"
                      }`}
                      title={`${name} · ${timeLabel(message.created_at)}`}
                    >
                      {!own && (
                        <span className={`w-7 shrink-0 ${lastOfGroup ? "" : "invisible"}`}>
                          <Avatar name={name} color={member?.accent_color ?? "#64748b"} size={28} />
                        </span>
                      )}

                      <div className={`flex min-w-0 max-w-[78%] flex-col sm:max-w-[65%] ${own ? "items-end" : "items-start"}`}>
                        {!own && firstOfGroup && members.length > 2 && (
                          <span className="mb-0.5 ml-3 text-[11px] text-[var(--muted)]">{name}</span>
                        )}
                        <div className={`flex items-center gap-1 ${own ? "flex-row" : "flex-row-reverse"}`}>
                          <div className="relative flex items-center" data-reaction-ui>
                            {own && (
                              <button
                                type="button"
                                onClick={() => remove(message)}
                                aria-label="Supprimer le message"
                                className="rounded-full p-1.5 text-[var(--muted)] opacity-0 transition hover:bg-[var(--messenger-incoming)] hover:text-rose-500 focus:opacity-100 group-hover:opacity-100"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startReply(message)}
                              aria-label="Répondre au message"
                              title="Répondre"
                              className="rounded-full p-1.5 text-[var(--muted)] opacity-0 transition hover:bg-[var(--messenger-incoming)] hover:text-[#0866ff] focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                            >
                              <Reply size={16} />
                            </button>
                            {!reactionsMissing && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailsFor(null);
                                  setPickerFor((current) => (current === message.id ? null : message.id));
                                }}
                                aria-label="Réagir au message"
                                aria-expanded={pickerFor === message.id}
                                title="Réagir"
                                className={`rounded-full p-1.5 text-[var(--muted)] transition hover:bg-[var(--messenger-incoming)] hover:text-[#0866ff] focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${
                                  pickerFor === message.id ? "opacity-100 text-[#0866ff]" : "opacity-0"
                                }`}
                              >
                                <SmilePlus size={16} />
                              </button>
                            )}
                            {pickerFor === message.id && (
                              <div
                                role="menu"
                                aria-label="Choisir une réaction"
                                className={`absolute bottom-full z-30 mb-1 flex items-center gap-0.5 rounded-full border border-[var(--card-border)] bg-[var(--card)] px-1.5 py-1 shadow-lg ${
                                  own ? "right-0" : "left-0"
                                }`}
                              >
                                {REACTION_EMOJIS.map((emoji) => {
                                  const selected = reactions.some(
                                    (reaction) =>
                                      reaction.message_id === message.id &&
                                      reaction.user_id === userId &&
                                      reaction.emoji === emoji
                                  );
                                  return (
                                    <button
                                      key={emoji}
                                      type="button"
                                      role="menuitem"
                                      disabled={reactionBusy}
                                      onClick={() => react(message, emoji)}
                                      aria-label={`${REACTION_LABELS[emoji]}${selected ? ", retirer" : ""}`}
                                      title={REACTION_LABELS[emoji]}
                                      className={`flex h-9 w-9 items-center justify-center rounded-full text-[22px] transition hover:scale-125 ${
                                        selected ? "bg-[#0866ff]/15" : ""
                                      }`}
                                    >
                                      {emoji}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <div className="flex min-w-0 flex-col gap-1">
                            {quoted && (
                              <button
                                type="button"
                                onClick={() => jumpToMessage(quoted.id)}
                                className={`max-w-full rounded-2xl border border-[var(--card-border)] bg-[var(--messenger-incoming)] px-3 py-1.5 text-left ${
                                  own ? "self-end" : "self-start"
                                }`}
                              >
                                <span className="block text-[11px] font-medium text-[#0866ff]">
                                  {own
                                    ? quotedAuthor === "Vous"
                                      ? "Réponse à vous-même"
                                      : `Vous avez répondu à ${quotedAuthor}`
                                    : quotedAuthor === "Vous"
                                      ? `${name} vous a répondu`
                                      : `${name} a répondu à ${quotedAuthor}`}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-[var(--muted)]">
                                  {quotedLive ? quotedPreview : `${quotedPreview ?? "Message"} · message indisponible`}
                                </span>
                              </button>
                            )}
                            {outsideAttachments.length > 0 && (
                              <div className={`flex flex-col gap-1 ${own ? "items-end" : "items-start"}`}>
                                {outsideAttachments.map((attachment) => (
                                  <AttachmentView key={attachment.path} attachment={attachment} own={own} />
                                ))}
                              </div>
                            )}
                            {(content.text || insideAttachments.length > 0) && (
                              <div
                                className={`min-w-0 whitespace-pre-wrap break-words px-3 py-2 text-[15px] leading-snug ${
                                  own ? "text-white" : "bg-[var(--messenger-incoming)] text-[var(--heading)]"
                                }`}
                                style={{ ...bubbleRadius, ...(own ? { backgroundColor: MESSENGER_BLUE } : {}) }}
                              >
                                {insideAttachments.map((attachment) => (
                                  <div key={attachment.path} className={content.text ? "mb-1" : ""}>
                                    <AttachmentView attachment={attachment} own={own} />
                                  </div>
                                ))}
                                {content.text}
                              </div>
                            )}
                            {(() => {
                              const messageReactions = reactions.filter(
                                (reaction) => reaction.message_id === message.id
                              );
                              if (messageReactions.length === 0) return null;
                              const grouped = REACTION_EMOJIS.map((emoji) => ({
                                emoji,
                                users: messageReactions
                                  .filter((reaction) => reaction.emoji === emoji)
                                  .map((reaction) => reaction.user_id),
                              })).filter((item) => item.users.length > 0);
                              const mine = messageReactions.some((reaction) => reaction.user_id === userId);
                              const names = messageReactions.map((reaction) => {
                                const who =
                                  reaction.user_id === userId
                                    ? "Vous"
                                    : memberById.get(reaction.user_id)?.display_name ?? "Membre";
                                return `${who} ${reaction.emoji}`;
                              });
                              return (
                                <div
                                  className={`relative z-10 -mt-2 ${own ? "mr-2 self-end" : "ml-2 self-start"}`}
                                  data-reaction-ui
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPickerFor(null);
                                      setDetailsFor((current) => (current === message.id ? null : message.id));
                                    }}
                                    title={names.join(", ")}
                                    aria-label={`Réactions : ${names.join(", ")}`}
                                    className={`flex items-center gap-0.5 rounded-full border bg-[var(--card)] px-1.5 py-0.5 text-[13px] shadow-sm transition hover:brightness-95 ${
                                      mine ? "border-[#0866ff]" : "border-[var(--card-border)]"
                                    }`}
                                  >
                                    {grouped.map((item) => (
                                      <span key={item.emoji}>{item.emoji}</span>
                                    ))}
                                    {messageReactions.length > 1 && (
                                      <span className="ml-0.5 text-[11px] font-medium text-[var(--muted)]">
                                        {messageReactions.length}
                                      </span>
                                    )}
                                  </button>
                                  {detailsFor === message.id && (
                                    <div
                                      className={`absolute top-full z-30 mt-1 min-w-[180px] rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-2 shadow-lg ${
                                        own ? "right-0" : "left-0"
                                      }`}
                                    >
                                      {messageReactions.map((reaction) => {
                                        const person = memberById.get(reaction.user_id);
                                        const who =
                                          reaction.user_id === userId
                                            ? "Vous"
                                            : person?.display_name ?? "Membre";
                                        return (
                                          <div
                                            key={`${reaction.user_id}-${reaction.emoji}`}
                                            className="flex items-center gap-2 rounded-lg px-1 py-1 text-xs text-[var(--heading)]"
                                          >
                                            <Avatar name={who} color={person?.accent_color ?? "#64748b"} size={24} />
                                            <span className="min-w-0 flex-1 truncate">{who}</span>
                                            <span className="text-base">{reaction.emoji}</span>
                                            {reaction.user_id === userId && (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setDetailsFor(null);
                                                  react(message, reaction.emoji);
                                                }}
                                                className="text-[11px] text-[#0866ff] hover:underline"
                                              >
                                                Retirer
                                              </button>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              className="px-2 pb-2 pt-1 sm:px-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (voiceDraft) send({ voice: voiceDraft });
                else send();
              }}
            >
              {activeReply && (
                <div className="mb-2 flex items-start gap-2 rounded-2xl bg-[var(--messenger-incoming)] px-3 py-2">
                  <span className="mt-0.5 h-8 w-0.5 shrink-0 rounded-full bg-[#0866ff]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[#0866ff]">
                      Réponse à {memberName(activeReply.author_id)}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-[var(--muted)]">
                      {chatReplyPreview(activeReply.body)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label="Annuler la réponse"
                    className="rounded-full p-1 text-[var(--muted)] hover:text-[var(--heading)]"
                  >
                    <X size={15} />
                  </button>
                </div>
              )}
              {files.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2 px-1">
                  {files.map((file, index) => (
                    <span
                      key={`${file.name}-${file.size}-${index}`}
                      className="flex max-w-full items-center gap-2 rounded-2xl bg-[var(--messenger-incoming)] px-3 py-1.5 text-xs text-[var(--heading)]"
                    >
                      {file.type.startsWith("image/") ? (
                        <ImageIcon size={14} className="shrink-0 text-[#0866ff]" />
                      ) : (
                        <FileIcon size={14} className="shrink-0 text-[#0866ff]" />
                      )}
                      <span className="truncate">{file.name}</span>
                      <span className="shrink-0 text-[10px] text-[var(--muted)]">{formatFileSize(file.size)}</span>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                        aria-label={`Retirer ${file.name}`}
                        className="shrink-0 rounded-full p-0.5 text-[var(--muted)] hover:text-rose-500 disabled:opacity-50"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {recording ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stopRecording(true)}
                    aria-label="Annuler l'enregistrement"
                    title="Annuler"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0866ff] hover:bg-[var(--messenger-incoming)]"
                  >
                    <Trash2 size={20} />
                  </button>
                  <div className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-full bg-[var(--messenger-incoming)] px-4">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                    <span className="text-sm tabular-nums text-[var(--heading)]">{formatDuration(recordSeconds)}</span>
                    <span className="flex h-5 flex-1 items-center justify-end gap-[3px] overflow-hidden">
                      {Array.from({ length: 24 }, (_, index) => (
                        <span
                          key={index}
                          className="w-[3px] animate-pulse rounded-full bg-[#0866ff]/60"
                          style={{
                            height: `${30 + ((index * 37) % 70)}%`,
                            animationDelay: `${index * 60}ms`,
                          }}
                        />
                      ))}
                    </span>
                    <span className="hidden text-xs text-[var(--muted)] sm:inline">Enregistrement…</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => stopRecording(false)}
                    aria-label="Terminer l'enregistrement"
                    title="Terminer l'enregistrement"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: MESSENGER_BLUE }}
                  >
                    <span className="h-3 w-3 rounded-[2px] bg-white" />
                  </button>
                </div>
              ) : voiceDraft ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setVoiceDraft(null)}
                    aria-label="Supprimer le message vocal"
                    title="Supprimer"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0866ff] hover:bg-[var(--messenger-incoming)] disabled:opacity-50"
                  >
                    <Trash2 size={20} />
                  </button>
                  <div className="min-w-0 flex-1 rounded-full bg-[var(--messenger-incoming)] px-3 py-1">
                    <VoiceMessage
                      src={voiceDraft.url}
                      own={false}
                      attachment={{
                        path: voiceDraft.url,
                        name: voiceDraft.file.name,
                        size: voiceDraft.file.size,
                        type: voiceDraft.file.type,
                        voice: true,
                        duration: voiceDraft.duration,
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label="Envoyer le message vocal"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0866ff] hover:bg-[var(--messenger-incoming)] disabled:opacity-50"
                  >
                    <Send size={22} fill="currentColor" />
                  </button>
                </div>
              ) : (
                <div className="flex items-end gap-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      addFiles(Array.from(event.target.files ?? []));
                      event.target.value = "";
                    }}
                  />
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      addFiles(Array.from(event.target.files ?? []));
                      event.target.value = "";
                    }}
                  />
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      disabled={sending || files.length >= MAX_CHAT_FILES}
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Joindre un fichier (20 Mo maximum)"
                      title="Joindre un fichier (20 Mo maximum)"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[#0866ff] hover:bg-[var(--messenger-incoming)] disabled:opacity-40"
                    >
                      <Paperclip size={20} />
                    </button>
                    <button
                      type="button"
                      disabled={sending || files.length >= MAX_CHAT_FILES}
                      onClick={() => imageInputRef.current?.click()}
                      aria-label="Envoyer une image ou une vidéo"
                      title="Image ou vidéo (20 Mo maximum)"
                      className="hidden h-9 w-9 items-center justify-center rounded-full text-[#0866ff] hover:bg-[var(--messenger-incoming)] disabled:opacity-40 sm:flex"
                    >
                      <ImageIcon size={20} />
                    </button>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={startRecording}
                      aria-label="Enregistrer un message vocal"
                      title="Message vocal"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[#0866ff] hover:bg-[var(--messenger-incoming)] disabled:opacity-40"
                    >
                      <Mic size={20} />
                    </button>
                  </div>

                  <div className="flex min-w-0 flex-1 items-end rounded-[20px] bg-[var(--messenger-incoming)] pl-4 pr-1">
                    <textarea
                      ref={inputRef}
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      onPaste={(event) => {
                        const pasted = Array.from(event.clipboardData.files);
                        if (pasted.length > 0) {
                          event.preventDefault();
                          addFiles(pasted);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                          event.preventDefault();
                          send();
                        }
                      }}
                      rows={1}
                      maxLength={2000}
                      placeholder={activeReply ? "Répondre…" : "Aa"}
                      aria-label="Message"
                      className="max-h-[120px] min-h-[36px] min-w-0 flex-1 resize-none bg-transparent py-2 text-[15px] text-[var(--heading)] outline-none placeholder:text-[var(--muted)]"
                    />
                    <div className="mb-0.5 shrink-0">
                      <EmojiPicker
                        targetRef={inputRef}
                        value={text}
                        onChange={setText}
                        disabled={sending}
                        label="Ajouter un émoji au message"
                        iconOnly
                      />
                    </div>
                  </div>

                  {canSend ? (
                    <button
                      type="submit"
                      disabled={sending}
                      aria-label="Envoyer"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0866ff] hover:bg-[var(--messenger-incoming)] disabled:opacity-50"
                    >
                      <Send size={22} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => send({ text: "👍" })}
                      aria-label="Envoyer un pouce"
                      title="Envoyer 👍"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[22px] hover:bg-[var(--messenger-incoming)] disabled:opacity-50"
                    >
                      👍
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between px-2 pt-1">
                <span className="hidden items-center gap-1 text-[10px] text-[var(--muted)] sm:flex">
                  <Smile size={11} />
                  Fichiers et messages vocaux : 20 Mo maximum
                </span>
                {reactionsMissing && (
                  <p className="text-[10px] text-[var(--muted)]">
                    Pour activer les réactions, exécutez <code>supabase/chat-temps-reel.sql</code> dans Supabase.
                  </p>
                )}
                {error && <p className="text-xs text-rose-500">{error}</p>}
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
