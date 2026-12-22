export const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "😡"] as const;

export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export interface MessageReaction {
  message_id: string;
  user_id: string;
  team_id: string;
  emoji: string;
  created_at: string;
}

export const REACTION_LABELS: Record<string, string> = {
  "👍": "J'aime",
  "❤️": "J'adore",
  "😂": "Haha",
  "😮": "Waouh",
  "😢": "Triste",
  "😡": "Grrr",
};
