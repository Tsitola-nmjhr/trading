import { Suspense } from "react";
import { connection } from "next/server";
import { TeamChat, type ChatMessage } from "@/components/chat/TeamChat";
import { getTeamData } from "@/lib/team-data";
import { createClient } from "@/lib/supabase/server";
import type { MessageReaction } from "@/lib/chat-reactions";

async function ChatContent() {
  await connection();
  const data = await getTeamData();
  let messages: ChatMessage[] = [];
  let unavailable = false;
  let loadError: string | null = null;
  let reactions: MessageReaction[] = [];
  let reactionsUnavailable = false;

  if (data.teamId) {
    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from("team_messages")
      .select("id, team_id, author_id, body, created_at")
      .eq("team_id", data.teamId)
      .order("created_at", { ascending: false })
      .limit(300);

    if (error) {
      unavailable = true;
      loadError = error.message;
    } else {
      messages = ((rows ?? []) as ChatMessage[]).reverse();
    }

    const { data: reactionRows, error: reactionError } = await supabase
      .from("team_message_reactions")
      .select("message_id, user_id, team_id, emoji, created_at")
      .eq("team_id", data.teamId)
      .order("created_at", { ascending: true });
    if (reactionError) reactionsUnavailable = true;
    else reactions = (reactionRows ?? []) as MessageReaction[];
  }

  return (
    <TeamChat
      teamId={data.teamId}
      teamName={data.teamName}
      userId={data.userId}
      members={data.members}
      initialMessages={messages}
      unavailable={unavailable}
      loadError={loadError}
      initialReactions={reactions}
      reactionsUnavailable={reactionsUnavailable}
    />
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted">Chargement du chat…</div>}>
      <ChatContent />
    </Suspense>
  );
}
