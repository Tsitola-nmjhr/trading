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

const PREFIX = "[[chat-files:";
const SUFFIX = "]]";

export function encodeChatBody(text: string, attachments: ChatAttachment[]) {
  const message = text.trim();
  if (attachments.length === 0) return message;
  const encoded = encodeURIComponent(JSON.stringify(attachments));
  return `${PREFIX}${encoded}${SUFFIX}${message ? `\n${message}` : ""}`;
}

export function decodeChatBody(body: string): { text: string; attachments: ChatAttachment[] } {
  if (!body.startsWith(PREFIX)) return { text: body, attachments: [] };
  const end = body.indexOf(SUFFIX, PREFIX.length);
  if (end === -1) return { text: body, attachments: [] };

  try {
    const parsed = JSON.parse(decodeURIComponent(body.slice(PREFIX.length, end)));
    if (!Array.isArray(parsed)) return { text: body, attachments: [] };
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
    return { text: body.slice(end + SUFFIX.length).replace(/^\n/, ""), attachments };
  } catch {
    return { text: body, attachments: [] };
  }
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
