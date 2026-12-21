"use client";

import { useState } from "react";
import { Mail, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { ActionForm } from "./ActionForm";
import {
  assignTeam,
  createTeam,
  deleteTeam,
  deleteUser,
  inviteUser,
  renameTeam,
  resendInvitation,
  updateUserProfile,
} from "@/lib/admin-actions";
import type { AdminTeam, AdminUser } from "@/lib/admin-data";

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100";
const primaryButton =
  "rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50";
const secondaryButton =
  "rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-slate-500";
const dangerButton =
  "rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20";
const card = "rounded-xl border border-slate-800 bg-[#0a101b]/90 p-4";

const roleLabels: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Administrateur d'équipe",
  member: "Membre",
};

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

function RoleSelect({ name, defaultValue }: { name: string; defaultValue: string }) {
  return (
    <select name={name} defaultValue={defaultValue} className={inputClass}>
      {Object.entries(roleLabels).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}

function TeamSelect({
  teams,
  defaultValue,
}: {
  teams: AdminTeam[];
  defaultValue: string;
}) {
  return (
    <select name="team_id" defaultValue={defaultValue} className={inputClass}>
      <option value="">Aucune équipe</option>
      {teams.map((team) => (
        <option key={team.id} value={team.id}>
          {team.name} ({team.memberIds.length}/5)
        </option>
      ))}
    </select>
  );
}

function UserCard({
  user,
  teams,
  currentUserId,
}: {
  user: AdminUser;
  teams: AdminTeam[];
  currentUserId: string;
}) {
  const [showDelete, setShowDelete] = useState(false);
  const team = teams.find((item) => item.id === user.teamId);

  return (
    <article className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-slate-950"
            style={{ backgroundColor: user.accentColor }}
          >
            {user.displayName.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
              {user.displayName}
              {user.id === currentUserId && (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                  Vous
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400">{user.email}</div>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
            user.confirmed
              ? "bg-emerald-500/15 text-emerald-300"
              : "bg-amber-500/15 text-amber-300"
          }`}
        >
          {user.confirmed ? "E-mail confirmé" : "En attente de confirmation"}
        </span>
      </div>

      <dl className="mt-3 grid gap-2 text-xs text-slate-400 sm:grid-cols-3">
        <div>
          <dt className="text-slate-500">Équipe</dt>
          <dd className="text-slate-300">
            {team ? `${team.name} · ${roleLabels[user.memberRole] ?? user.memberRole}` : "Aucune"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Créé le</dt>
          <dd className="text-slate-300">{formatDate(user.createdAt)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Dernière connexion</dt>
          <dd className="text-slate-300">{formatDate(user.lastSignInAt)}</dd>
        </div>
      </dl>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ActionForm action={updateUserProfile} className="space-y-2 rounded-lg border border-slate-800 p-3">
          <input type="hidden" name="user_id" value={user.id} />
          <div className="text-xs font-medium text-slate-300">Profil</div>
          <div className="flex gap-2">
            <input
              name="display_name"
              defaultValue={user.displayName}
              aria-label="Nom affiché"
              className={inputClass}
              required
            />
            <input
              type="color"
              name="accent_color"
              defaultValue={/^#[0-9a-fA-F]{6}$/.test(user.accentColor) ? user.accentColor : "#38bdf8"}
              aria-label="Couleur"
              className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-700 bg-slate-950"
            />
          </div>
          <button type="submit" className={secondaryButton}>
            Enregistrer le profil
          </button>
        </ActionForm>

        <ActionForm action={assignTeam} className="space-y-2 rounded-lg border border-slate-800 p-3">
          <input type="hidden" name="user_id" value={user.id} />
          <div className="text-xs font-medium text-slate-300">Équipe</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <TeamSelect teams={teams} defaultValue={user.teamId ?? ""} />
            <RoleSelect name="member_role" defaultValue={user.memberRole} />
          </div>
          <button type="submit" className={secondaryButton}>
            Enregistrer l&apos;équipe
          </button>
        </ActionForm>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!user.confirmed && (
          <ActionForm action={resendInvitation}>
            <input type="hidden" name="email" value={user.email} />
            <button type="submit" className={`${secondaryButton} flex items-center gap-1.5`}>
              <Mail size={13} />
              Renvoyer l&apos;invitation
            </button>
          </ActionForm>
        )}
        {user.id !== currentUserId && (
          <button
            type="button"
            onClick={() => setShowDelete((value) => !value)}
            className={`${dangerButton} flex items-center gap-1.5`}
          >
            <Trash2 size={13} />
            Supprimer le compte
          </button>
        )}
      </div>

      {showDelete && user.id !== currentUserId && (
        <ActionForm
          action={deleteUser}
          className="mt-3 space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3"
          confirmMessage={`Supprimer définitivement le compte ${user.email} et ses trades ?`}
        >
          <input type="hidden" name="user_id" value={user.id} />
          <p className="text-xs text-rose-300">
            La suppression efface aussi les trades de ce compte. Saisissez SUPPRIMER pour confirmer.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              name="confirm"
              placeholder="SUPPRIMER"
              autoComplete="off"
              className={`${inputClass} max-w-48`}
            />
            <button type="submit" className={dangerButton}>
              Confirmer la suppression
            </button>
          </div>
        </ActionForm>
      )}
    </article>
  );
}

function TeamCard({ team, users }: { team: AdminTeam; users: AdminUser[] }) {
  const [showDelete, setShowDelete] = useState(false);
  const members = users.filter((user) => team.memberIds.includes(user.id));
  const creator = users.find((user) => user.id === team.createdBy);

  return (
    <article className={card}>
      <ActionForm action={renameTeam} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="team_id" value={team.id} />
        <label className="min-w-48 flex-1 text-xs text-slate-400">
          Nom de l&apos;équipe
          <input name="name" defaultValue={team.name} className={`${inputClass} mt-1`} required />
        </label>
        <button type="submit" className={secondaryButton}>
          Renommer
        </button>
      </ActionForm>

      <div className="mt-3 text-xs text-slate-500">
        {members.length}/5 membres
        {creator ? ` · créée par ${creator.displayName}` : ""}
      </div>

      {members.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">Aucun membre pour le moment.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-800">
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex items-center gap-2 text-sm text-slate-200">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: member.accentColor }}
                />
                {member.displayName}
                <span className="text-xs text-slate-500">{member.email}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-slate-400">
                  {roleLabels[member.memberRole] ?? member.memberRole}
                </span>
                <ActionForm action={assignTeam}>
                  <input type="hidden" name="user_id" value={member.id} />
                  <input type="hidden" name="team_id" value="" />
                  <button type="submit" className={secondaryButton}>
                    Retirer
                  </button>
                </ActionForm>
              </span>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => setShowDelete((value) => !value)}
        className={`${dangerButton} mt-3 flex items-center gap-1.5`}
      >
        <Trash2 size={13} />
        Supprimer l&apos;équipe
      </button>

      {showDelete && (
        <ActionForm
          action={deleteTeam}
          className="mt-3 space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3"
          confirmMessage={`Supprimer l'équipe « ${team.name} » ainsi que ses trades et ses ressources ?`}
        >
          <input type="hidden" name="team_id" value={team.id} />
          <p className="text-xs text-rose-300">
            Les trades et les ressources de cette équipe seront supprimés. Saisissez SUPPRIMER pour confirmer.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              name="confirm"
              placeholder="SUPPRIMER"
              autoComplete="off"
              className={`${inputClass} max-w-48`}
            />
            <button type="submit" className={dangerButton}>
              Confirmer la suppression
            </button>
          </div>
        </ActionForm>
      )}
    </article>
  );
}

export function AdminPanel({
  users,
  teams,
  currentUserId,
}: {
  users: AdminUser[];
  teams: AdminTeam[];
  currentUserId: string;
}) {
  const [tab, setTab] = useState<"users" | "teams">("users");
  const pending = users.filter((user) => !user.confirmed).length;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={card}>
          <div className="text-xs text-slate-400">Utilisateurs</div>
          <div className="mt-1 text-2xl font-bold text-white">{users.length}</div>
        </div>
        <div className={card}>
          <div className="text-xs text-slate-400">Invitations en attente</div>
          <div className="mt-1 text-2xl font-bold text-amber-300">{pending}</div>
        </div>
        <div className={card}>
          <div className="text-xs text-slate-400">Équipes</div>
          <div className="mt-1 text-2xl font-bold text-white">{teams.length}</div>
        </div>
      </div>

      <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/60 p-1 text-sm">
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 ${
            tab === "users" ? "bg-slate-700 text-white" : "text-slate-400"
          }`}
        >
          <UserPlus size={15} />
          Utilisateurs
        </button>
        <button
          type="button"
          onClick={() => setTab("teams")}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 ${
            tab === "teams" ? "bg-slate-700 text-white" : "text-slate-400"
          }`}
        >
          <Users size={15} />
          Équipes
        </button>
      </div>

      {tab === "users" ? (
        <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
          <ActionForm action={inviteUser} className={`${card} h-fit space-y-3`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <UserPlus size={16} className="text-emerald-400" />
              Inviter un utilisateur
            </div>
            <p className="text-xs text-slate-500">
              L&apos;utilisateur reçoit un e-mail pour confirmer son adresse et choisir son mot de passe.
            </p>
            <label className="block text-xs text-slate-400">
              Adresse e-mail
              <input type="email" name="email" required className={`${inputClass} mt-1`} />
            </label>
            <label className="block text-xs text-slate-400">
              Nom affiché
              <input name="display_name" className={`${inputClass} mt-1`} />
            </label>
            <label className="block text-xs text-slate-400">
              Équipe
              <div className="mt-1">
                <TeamSelect teams={teams} defaultValue="" />
              </div>
            </label>
            <label className="block text-xs text-slate-400">
              Rôle dans l&apos;équipe
              <div className="mt-1">
                <RoleSelect name="member_role" defaultValue="member" />
              </div>
            </label>
            <button type="submit" className={`${primaryButton} w-full`}>
              Envoyer l&apos;invitation
            </button>
          </ActionForm>

          <div className="space-y-3">
            {users.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
                Aucun utilisateur.
              </p>
            ) : (
              users.map((user) => (
                <UserCard
                  key={user.id}
                  user={user}
                  teams={teams}
                  currentUserId={currentUserId}
                />
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
          <ActionForm action={createTeam} className={`${card} h-fit space-y-3`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck size={16} className="text-emerald-400" />
              Créer une équipe
            </div>
            <p className="text-xs text-slate-500">
              Une équipe peut compter jusqu&apos;à 5 traders. Affectez ensuite les utilisateurs depuis
              l&apos;onglet Utilisateurs.
            </p>
            <label className="block text-xs text-slate-400">
              Nom de l&apos;équipe
              <input name="name" required className={`${inputClass} mt-1`} />
            </label>
            <button type="submit" className={`${primaryButton} w-full`}>
              Créer l&apos;équipe
            </button>
          </ActionForm>

          <div className="space-y-3">
            {teams.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
                Aucune équipe.
              </p>
            ) : (
              teams.map((team) => <TeamCard key={team.id} team={team} users={users} />)
            )}
          </div>
        </div>
      )}
    </div>
  );
}
