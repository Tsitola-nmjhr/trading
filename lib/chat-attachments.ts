export const CHAT_BUCKET = "team-chat";
export const MAX_CHAT_FILE_SIZE = 20 * 1024 * 1024;
export const MAX_CHAT_FILES = 5;

export interface ChatAttachment {
  path: string;
  name: string;
  size: number;
  type: string;
  voice?: boolean;
  duration?: number;
}

export interface ChatReply {
  id: string;
  authorId: string;
  authorName: string;
  preview: string;
}

const PREFIX = "[[chat-files:";
const SUFFIX = "]]";
const REPLY_PREFIX = "[[chat-reply:";
const REPLY_SUFFIX = "]]";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function encodeChatReply(reply: ChatReply) {
  const payload = {
    id: reply.id,
    authorId: reply.authorId,
    authorName: reply.authorName.slice(0, 80),
    preview: reply.preview.slice(0, 140),
  };
  return `${REPLY_PREFIX}${encodeURIComponent(JSON.stringify(payload))}${REPLY_SUFFIX}`;
}

function splitChatReply(body: string): { reply: ChatReply | null; rest: string } {
  if (!body.startsWith(REPLY_PREFIX)) return { reply: null, rest: body };
  const end = body.indexOf(REPLY_SUFFIX, REPLY_PREFIX.length);
  if (end === -1) return { reply: null, rest: body };

  try {
    const parsed = JSON.parse(decodeURIComponent(body.slice(REPLY_PREFIX.length, end))) as Record<
      string,
      unknown
    >;
    if (!parsed || typeof parsed !== "object" || typeof parsed.id !== "string" || !UUID.test(parsed.id)) {
      return { reply: null, rest: body };
    }
    return {
      reply: {
        id: parsed.id,
        authorId: typeof parsed.authorId === "string" ? parsed.authorId : "",
        authorName:
          typeof parsed.authorName === "string" && parsed.authorName.trim()
            ? parsed.authorName.trim().slice(0, 80)
            : "Membre",
        preview:
          typeof parsed.preview === "string" && parsed.preview.trim()
            ? parsed.preview.trim().slice(0, 140)
            : "Message",
      },
      rest: body.slice(end + REPLY_SUFFIX.length).replace(/^\n/, ""),
    };
  } catch {
    return { reply: null, rest: body };
  }
}

export function encodeChatBody(text: string, attachments: ChatAttachment[], reply?: ChatReply | null) {
  const message = text.trim();
  const encoded =
    attachments.length === 0
      ? message
      : `${PREFIX}${encodeURIComponent(JSON.stringify(attachments))}${SUFFIX}${message ? `\n${message}` : ""}`;
  return reply ? `${encodeChatReply(reply)}${encoded}` : encoded;
}

export function decodeChatBody(body: string): {
  text: string;
  attachments: ChatAttachment[];
  reply: ChatReply | null;
} {
  const { reply, rest } = splitChatReply(body);
  if (!rest.startsWith(PREFIX)) return { text: rest, attachments: [], reply };
  const end = rest.indexOf(SUFFIX, PREFIX.length);
  if (end === -1) return { text: rest, attachments: [], reply };

  try {
    const parsed = JSON.parse(decodeURIComponent(rest.slice(PREFIX.length, end)));
    if (!Array.isArray(parsed)) return { text: rest, attachments: [], reply };
    const attachments = parsed
      .filter(
        (item): item is ChatAttachment =>
          item &&
          typeof item === "object" &&
          typeof item.path === "string" &&
          typeof item.name === "string"
      )
      .map((item) => ({
        path: item.path,
        name: item.name,
        size: Number(item.size) || 0,
        type: typeof item.type === "string" ? item.type : "",
        ...(item.voice ? { voice: true } : {}),
        ...(Number(item.duration) > 0 ? { duration: Number(item.duration) } : {}),
      }));
    return { text: rest.slice(end + SUFFIX.length).replace(/^\n/, ""), attachments, reply };
  } catch {
    return { text: rest, attachments: [], reply };
  }
}

export function chatReplyPreview(body: string) {
  const { text, attachments } = decodeChatBody(body);
  const plain = text.trim().replace(/\s+/g, " ");
  if (plain) return plain.slice(0, 140);
  if (attachments.some(isVoiceAttachment)) return "Message vocal";
  if (attachments.some(isImageAttachment)) return attachments.length > 1 ? "Photos" : "Photo";
  if (attachments.some(isVideoAttachment)) return "Vidéo";
  if (attachments.some(isAudioAttachment)) return "Message audio";
  if (attachments.length > 0) return attachments[0].name.slice(0, 140);
  return "Message";
}

export function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function chatFileUrl(path: string, download = false) {
  return `/api/chat/files?path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;
}

export function isImageAttachment(attachment: ChatAttachment) {
  return (
    attachment.type.startsWith("image/") &&
    attachment.type !== "image/svg+xml" &&
    !/\.svg$/i.test(attachment.name)
  );
}

export function isVideoAttachment(attachment: ChatAttachment) {
  return attachment.type.startsWith("video/");
}

export function isVoiceAttachment(attachment: ChatAttachment) {
  return Boolean(attachment.voice) || /^message-vocal[-.]/i.test(attachment.name);
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function isAudioAttachment(attachment: ChatAttachment) {
  return attachment.type.startsWith("audio/");
}

export function attachmentPathBelongsToTeam(path: string, teamId: string) {
  const parts = path.split("/");
  return (
    parts.length === 3 &&
    parts[0] === teamId &&
    parts.every((part) => part !== "" && part !== "." && part !== "..") &&
    !path.includes("\\")
  );
}
