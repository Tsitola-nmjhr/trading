import { createAdminClient } from "@/lib/supabase/admin";

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  accentColor: string;
  confirmed: boolean;
  invitedAt: string | null;
  lastSignInAt: string | null;
  createdAt: string;
  teamId: string | null;
  memberRole: string;
}

export interface AdminTeam {
  id: string;
  name: string;
  createdBy: string;
  createdAt: string;
  memberIds: string[];
}

export async function loadAdminData(): Promise<{
  users: AdminUser[];
  teams: AdminTeam[];
  error: string | null;
}> {
  const admin = createAdminClient();

  const [usersResult, profilesResult, teamsResult, membersResult] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    admin.from("profiles").select("id, display_name, accent_color"),
    admin.from("teams").select("id, name, created_by, created_at").order("created_at"),
    admin.from("team_members").select("team_id, user_id, member_role, joined_at"),
  ]);

  const errors = [
    usersResult.error?.message,
    profilesResult.error?.message,
    teamsResult.error?.message,
    membersResult.error?.message,
  ].filter(Boolean);

  const profiles = new Map(
    (profilesResult.data ?? []).map((row) => {
      const profile = row as { id: string; display_name: string; accent_color: string };
      return [profile.id, profile];
    })
  );

  const memberships = new Map<string, { team_id: string; member_role: string }>();
  for (const row of membersResult.data ?? []) {
    const member = row as { team_id: string; user_id: string; member_role: string };
    if (!memberships.has(member.user_id)) {
      memberships.set(member.user_id, {
        team_id: member.team_id,
        member_role: member.member_role,
      });
    }
  }

  const users: AdminUser[] = (usersResult.data?.users ?? [])
    .map((user) => {
      const profile = profiles.get(user.id);
      const membership = memberships.get(user.id);
      return {
        id: user.id,
        email: user.email ?? "",
        displayName: profile?.display_name ?? user.email?.split("@")[0] ?? "Trader",
        accentColor: profile?.accent_color ?? "#38bdf8",
        confirmed: Boolean(user.email_confirmed_at),
        invitedAt: user.invited_at ?? null,
        lastSignInAt: user.last_sign_in_at ?? null,
        createdAt: user.created_at,
        teamId: membership?.team_id ?? null,
        memberRole: membership?.member_role ?? "member",
      };
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const teams: AdminTeam[] = (teamsResult.data ?? []).map((row) => {
    const team = row as { id: string; name: string; created_by: string; created_at: string };
    return {
      id: team.id,
      name: team.name,
      createdBy: team.created_by,
      createdAt: team.created_at,
      memberIds: (membersResult.data ?? [])
        .map((member) => member as { team_id: string; user_id: string })
        .filter((member) => member.team_id === team.id)
        .map((member) => member.user_id),
    };
  });

  return {
    users,
    teams,
    error: errors.length > 0 ? errors.join(" · ") : null,
  };
}
