"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createAdminClient, requireAdmin } from "@/lib/supabase/admin";

export interface ActionState {
  ok: boolean;
  message: string;
}

const ROLES = ["owner", "admin", "member"] as const;
type MemberRole = (typeof ROLES)[number];

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function failure(error: unknown, fallback: string): ActionState {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : fallback;
  return { ok: false, message: message || fallback };
}

function refreshAdmin() {
  revalidatePath("/administration");
  revalidatePath("/", "layout");
}

async function requestOrigin() {
  const headerList = await headers();
  const origin = headerList.get("origin");
  if (origin) return origin;
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  return host ? `${protocol}://${host}` : "";
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function setUserTeam(userId: string, teamId: string, role: string) {
  const admin = createAdminClient();
  const memberRole: MemberRole = ROLES.includes(role as MemberRole)
    ? (role as MemberRole)
    : "member";

  if (!teamId) {
    const { error } = await admin.from("team_members").delete().eq("user_id", userId);
    if (error) throw error;
    return;
  }

  const { data: current, error: currentError } = await admin
    .from("team_members")
    .select("team_id")
    .eq("user_id", userId);
  if (currentError) throw currentError;

  const others = (current ?? [])
    .map((row) => String((row as { team_id: string }).team_id))
    .filter((id) => id !== teamId);

  if (others.length > 0) {
    const { error } = await admin
      .from("team_members")
      .delete()
      .eq("user_id", userId)
      .in("team_id", others);
    if (error) throw error;
  }

  const { error } = await admin.from("team_members").upsert(
    { team_id: teamId, user_id: userId, member_role: memberRole },
    { onConflict: "team_id,user_id" }
  );
  if (error) throw error;
}

async function ensureProfile(userId: string, email: string, displayName: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
  const name = displayName || email.split("@")[0] || "Trader";

  if (data) {
    if (displayName) {
      const { error } = await admin
        .from("profiles")
        .update({ display_name: displayName })
        .eq("id", userId);
      if (error) throw error;
    }
    return;
  }

  const handle =
    name.toLowerCase().replace(/[^a-z0-9_]+/g, "_") +
    "_" +
    userId.replace(/-/g, "").slice(0, 6);

  const { error } = await admin.from("profiles").insert({
    id: userId,
    display_name: name,
    handle,
  });
  if (error) throw error;
}

export async function inviteUser(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    await requireAdmin();
    const email = text(formData, "email").toLowerCase();
    const displayName = text(formData, "display_name");
    const teamId = text(formData, "team_id");
    const role = text(formData, "member_role") || "member";

    if (!validEmail(email)) {
      return { ok: false, message: "Saisissez une adresse e-mail valide." };
    }

    const admin = createAdminClient();
    const origin = await requestOrigin();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: displayName ? { display_name: displayName } : undefined,
      redirectTo: origin ? `${origin}/auth/callback?next=/definir-mot-de-passe` : undefined,
    });

    if (error) {
      if (/already.*registered|already been registered/i.test(error.message)) {
        return {
          ok: false,
          message: "Un compte existe déjà avec cette adresse e-mail.",
        };
      }
      throw error;
    }

    const userId = data.user?.id;
    if (!userId) throw new Error("Le compte n'a pas pu être créé.");

    await ensureProfile(userId, email, displayName);
    if (teamId) await setUserTeam(userId, teamId, role);

    refreshAdmin();
    return {
      ok: true,
      message: `Invitation envoyée à ${email}. L'utilisateur doit ouvrir le lien reçu pour confirmer son adresse et choisir son mot de passe.`,
    };
  } catch (error) {
    return failure(error, "Impossible d'inviter cet utilisateur.");
  }
}

export async function resendInvitation(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    await requireAdmin();
    const email = text(formData, "email").toLowerCase();
    if (!validEmail(email)) return { ok: false, message: "Adresse e-mail invalide." };

    const admin = createAdminClient();
    const origin = await requestOrigin();
    const { error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: origin ? `${origin}/auth/callback?next=/definir-mot-de-passe` : undefined,
    });
    if (error) throw error;

    return { ok: true, message: `Une nouvelle invitation a été envoyée à ${email}.` };
  } catch (error) {
    return failure(error, "Impossible de renvoyer l'invitation.");
  }
}

export async function updateUserProfile(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    await requireAdmin();
    const userId = text(formData, "user_id");
    const displayName = text(formData, "display_name");
    const accentColor = text(formData, "accent_color");

    if (!userId) return { ok: false, message: "Utilisateur introuvable." };
    if (!displayName) return { ok: false, message: "Le nom affiché est obligatoire." };
    if (accentColor && !/^#[0-9a-fA-F]{6}$/.test(accentColor)) {
      return { ok: false, message: "La couleur doit être au format #RRGGBB." };
    }

    const admin = createAdminClient();
    const update: Record<string, string> = { display_name: displayName };
    if (accentColor) update.accent_color = accentColor;

    const { error } = await admin.from("profiles").update(update).eq("id", userId);
    if (error) throw error;

    refreshAdmin();
    return { ok: true, message: "Profil mis à jour." };
  } catch (error) {
    return failure(error, "Impossible de modifier le profil.");
  }
}

export async function assignTeam(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    await requireAdmin();
    const userId = text(formData, "user_id");
    const teamId = text(formData, "team_id");
    const role = text(formData, "member_role") || "member";
    if (!userId) return { ok: false, message: "Utilisateur introuvable." };

    await setUserTeam(userId, teamId, role);
    refreshAdmin();
    return {
      ok: true,
      message: teamId ? "Équipe de l'utilisateur mise à jour." : "Utilisateur retiré de son équipe.",
    };
  } catch (error) {
    const message = failure(error, "Impossible de modifier l'équipe.");
    if (/5 traders/i.test(message.message)) {
      return { ok: false, message: "Cette équipe compte déjà 5 traders." };
    }
    return message;
  }
}

export async function deleteUser(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const current = await requireAdmin();
    const userId = text(formData, "user_id");
    if (!userId) return { ok: false, message: "Utilisateur introuvable." };
    if (userId === current.id) {
      return { ok: false, message: "Vous ne pouvez pas supprimer votre propre compte." };
    }
    if (text(formData, "confirm") !== "SUPPRIMER") {
      return { ok: false, message: "Saisissez SUPPRIMER pour confirmer la suppression." };
    }

    const admin = createAdminClient();

    const { data: ownedTeams, error: ownedError } = await admin
      .from("teams")
      .select("id, name")
      .eq("created_by", userId);
    if (ownedError) throw ownedError;

    if (ownedTeams && ownedTeams.length > 0) {
      const names = ownedTeams.map((team) => String((team as { name: string }).name)).join(", ");
      return {
        ok: false,
        message: `Ce compte a créé l'équipe ${names}. Supprimez d'abord cette équipe ou changez son créateur.`,
      };
    }

    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;

    refreshAdmin();
    return { ok: true, message: "Compte supprimé." };
  } catch (error) {
    return failure(error, "Impossible de supprimer le compte.");
  }
}

export async function createTeam(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    const current = await requireAdmin();
    const name = text(formData, "name");
    if (!name) return { ok: false, message: "Le nom de l'équipe est obligatoire." };

    const admin = createAdminClient();
    const inviteCode = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const { error } = await admin.from("teams").insert({
      name,
      invite_code: inviteCode,
      created_by: current.id,
    });
    if (error) throw error;

    refreshAdmin();
    return { ok: true, message: `Équipe « ${name} » créée.` };
  } catch (error) {
    return failure(error, "Impossible de créer l'équipe.");
  }
}

export async function renameTeam(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    await requireAdmin();
    const teamId = text(formData, "team_id");
    const name = text(formData, "name");
    if (!teamId || !name) return { ok: false, message: "Le nom de l'équipe est obligatoire." };

    const admin = createAdminClient();
    const { error } = await admin.from("teams").update({ name }).eq("id", teamId);
    if (error) throw error;

    refreshAdmin();
    return { ok: true, message: "Nom de l'équipe modifié." };
  } catch (error) {
    return failure(error, "Impossible de renommer l'équipe.");
  }
}

export async function deleteTeam(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  try {
    await requireAdmin();
    const teamId = text(formData, "team_id");
    if (!teamId) return { ok: false, message: "Équipe introuvable." };
    if (text(formData, "confirm") !== "SUPPRIMER") {
      return { ok: false, message: "Saisissez SUPPRIMER pour confirmer la suppression." };
    }

    const admin = createAdminClient();
    const { error } = await admin.from("teams").delete().eq("id", teamId);
    if (error) throw error;

    refreshAdmin();
    return { ok: true, message: "Équipe supprimée avec ses trades et ses ressources." };
  } catch (error) {
    return failure(error, "Impossible de supprimer l'équipe.");
  }
}
