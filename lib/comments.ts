const REPLY_PREFIX = /^\[\[reply:([0-9a-f-]{36})\]\]\n?/i;

export function encodeCommentBody(text: string, replyTo: string | null) {
  const body = text.trim();
  return replyTo ? `[[reply:${replyTo}]]\n${body}` : body;
}

export function decodeCommentBody(body: string) {
  const match = body.match(REPLY_PREFIX);
  if (!match) return { text: body, replyTo: null as string | null };
  return { text: body.slice(match[0].length), replyTo: match[1] };
}

export interface TradeComment {
  id: string;
  trade_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author_name: string;
  author_color: string;
}
