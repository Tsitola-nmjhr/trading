import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { LeaderboardRow, TeamResource, TradeFeedItem } from "@/lib/supabase/types";
import { computeLeaderboard, profileOf, type Member } from "@/lib/stats";

const FALLBACK_COLORS = ["#34d399", "#38bdf8", "#f472b6", "#fbbf24", "#93c5fd", "#fb7185"];

export interface TeamData {
  userId: string;
  email: string;
  displayName: string;
  teamId: string | null;
  teamName: string;
  members: Member[];
  trades: TradeFeedItem[];
  leaderboard: LeaderboardRow[];
  resources: TeamResource[];
  resourcesAvailable: boolean;
  errors: string[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export const getTeamData = cache(async (): Promise<TeamData> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const errors: string[] = [];

  const { data: membershipRows, error: membershipError } = await supabase
    .from("team_members")
    .select("team_id")
    .eq("user_id", user.id)
    .limit(1);

  if (membershipError) errors.push(`Équipes : ${membershipError.message}`);

  const teamId =
    membershipRows && membershipRows.length > 0
      ? String(asRecord(membershipRows[0]).team_id ?? "")
      : null;

  const base: TeamData = {
    userId: user.id,
    email: user.email ?? "",
    displayName:
      String(user.user_metadata?.display_name ?? user.user_metadata?.full_name ?? "") ||
      (user.email ? user.email.split("@")[0] : "Trader"),
    teamId: teamId || null,
    teamName: "Équipe",
    members: [],
    trades: [],
    leaderboard: [],
    resources: [],
    resourcesAvailable: true,
    errors,
  };

  if (!teamId) {
    const { data: own } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    if (own && asRecord(own).display_name) base.displayName = String(asRecord(own).display_name);
    return base;
  }

  const [teamResult, membersResult, tradesResult, leaderboardResult, resourcesResult] =
    await Promise.all([
      supabase.from("teams").select("*").eq("id", teamId).maybeSingle(),
      supabase.from("team_members").select("*").eq("team_id", teamId),
      supabase
        .from("trades")
        .select("*")
        .eq("team_id", teamId)
        .order("traded_at", { ascending: false })
        .limit(500),
      supabase
        .from("team_r_leaderboard")
        .select("*")
        .eq("team_id", teamId)
        .order("cumulative_r", { ascending: false }),
      supabase
        .from("team_resources")
        .select("*")
        .eq("team_id", teamId)
        .order("created_at", { ascending: false }),
    ]);

  if (tradesResult.error) errors.push(`Trades : ${tradesResult.error.message}`);
  if (membersResult.error) errors.push(`Membres : ${membersResult.error.message}`);

  const team = asRecord(teamResult.data);
  const teamName = String(team.name ?? team.title ?? "Équipe");

  const memberRows = (membersResult.data ?? []).map(asRecord);
  const memberIds = memberRows
    .map((row) => String(row.user_id ?? ""))
    .filter(Boolean);

  let profiles: Record<string, unknown>[] = [];
  if (memberIds.length > 0) {
    const { data, error } = await supabase.from("profiles").select("*").in("id", memberIds);
    if (error) errors.push(`Profils : ${error.message}`);
    profiles = (data ?? []).map(asRecord);
  }

  const profileById = new Map(profiles.map((p) => [String(p.id), p]));
  const ownProfile = profileById.get(user.id);
  if (ownProfile?.display_name) base.displayName = String(ownProfile.display_name);

  const members: Member[] = memberIds.map((id, index) => {
    const profile = profileById.get(id) ?? {};
    const row = memberRows.find((m) => String(m.user_id) === id) ?? {};
    const displayName = String(
      profile.display_name ?? row.display_name ?? profile.handle ?? `Trader ${index + 1}`
    );
    return {
      user_id: id,
      display_name: displayName,
      handle: String(profile.handle ?? displayName.toLowerCase()),
      accent_color: String(profile.accent_color || FALLBACK_COLORS[index % FALLBACK_COLORS.length]),
    };
  });

  const memberById = new Map(members.map((m) => [m.user_id, m]));

  const trades = ((tradesResult.data ?? []) as unknown as TradeFeedItem[]).map((trade) => {
    const existing = profileOf(trade);
    const member = memberById.get(trade.author_id);
    return {
      ...trade,
      r_result: Number(trade.r_result ?? 0),
      planned_rr: Number(trade.planned_rr ?? 0),
      profiles:
        existing ??
        (member
          ? {
              display_name: member.display_name,
              handle: member.handle,
              accent_color: member.accent_color,
            }
          : null),
    };
  });

  let leaderboard: LeaderboardRow[] = [];
  if (!leaderboardResult.error && leaderboardResult.data && leaderboardResult.data.length > 0) {
    leaderboard = (leaderboardResult.data as unknown as LeaderboardRow[]).map((row) => ({
      ...row,
      cumulative_r: Number(row.cumulative_r ?? 0),
      expectancy_r: Number(row.expectancy_r ?? 0),
      winrate_pct: Number(row.winrate_pct ?? 0),
      a_plus_pct: Number(row.a_plus_pct ?? 0),
      total_trades: Number(row.total_trades ?? 0),
      accent_color: row.accent_color || FALLBACK_COLORS[0],
    }));
  } else {
    leaderboard = computeLeaderboard(trades, members, teamId);
  }

  for (const row of leaderboard) {
    if (!members.some((m) => m.user_id === row.user_id)) {
      members.push({
        user_id: row.user_id,
        display_name: row.display_name,
        handle: row.handle,
        accent_color: row.accent_color,
      });
    }
  }

  const resourcesAvailable = !resourcesResult.error;
  const resources = resourcesAvailable
    ? ((resourcesResult.data ?? []) as unknown as TeamResource[])
    : [];

  return {
    ...base,
    teamName,
    members,
    trades,
    leaderboard,
    resources,
    resourcesAvailable,
    errors,
  };
});

export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
