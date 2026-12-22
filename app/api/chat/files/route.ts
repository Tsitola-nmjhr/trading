import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  CHAT_BUCKET,
  MAX_CHAT_FILE_SIZE,
  attachmentPathBelongsToTeam,
  formatFileSize,
} from "@/lib/chat-attachments";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function currentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

async function membership(
  supabase: Awaited<ReturnType<typeof createClient>>,
  teamId: string,
  userId: string
) {
  const { data } = await supabase
    .from("team_members")
    .select("team_id, member_role")
    .eq("team_id", teamId)
    .eq("user_id", userId)
    .maybeSingle();
  return data as { team_id: string; member_role: string } | null;
}

function safeStorageName(name: string) {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(-80);
  return cleaned || "fichier";
}

export async function POST(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_CHAT_FILE_SIZE + 1024 * 1024) {
    return NextResponse.json(
      { error: `Le fichier dépasse la limite de ${formatFileSize(MAX_CHAT_FILE_SIZE)}.` },
      { status: 413 }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Le fichier n'a pas pu être lu." }, { status: 400 });
  }

  const teamId = String(form.get("teamId") ?? "");
  const file = form.get("file");
  if (!UUID.test(teamId)) {
    return NextResponse.json({ error: "Équipe invalide." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
  }
  if (file.size > MAX_CHAT_FILE_SIZE) {
    return NextResponse.json(
      { error: `« ${file.name} » dépasse la limite de 20 Mo.` },
      { status: 413 }
    );
  }

  const member = await membership(supabase, teamId, user.id);
  if (!member) {
    return NextResponse.json({ error: "Vous n'êtes pas membre de cette équipe." }, { status: 403 });
  }

  const path = `${teamId}/${user.id}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
  const admin = createAdminClient();
  const { error } = await admin.storage.from(CHAT_BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type || "application/octet-stream",
  });

  if (error) {
    return NextResponse.json(
      { error: `Le fichier « ${file.name} » n'a pas pu être envoyé : ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    path,
    name: file.name.slice(0, 180) || "fichier",
    size: file.size,
    type: file.type || "application/octet-stream",
  });
}

export async function GET(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const url = new URL(request.url);
  const path = url.searchParams.get("path") ?? "";
  const teamId = path.split("/")[0] ?? "";
  if (!UUID.test(teamId) || !attachmentPathBelongsToTeam(path, teamId)) {
    return NextResponse.json({ error: "Fichier introuvable." }, { status: 404 });
  }

  const member = await membership(supabase, teamId, user.id);
  if (!member) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });

  const download = url.searchParams.get("download") === "1";
  const fileName = path.split("/")[2]?.replace(/^[0-9a-f-]{36}-/i, "") || "fichier";
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(CHAT_BUCKET)
    .createSignedUrl(path, 3600, download ? { download: fileName } : undefined);

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Fichier introuvable." }, { status: 404 });
  }

  const response = NextResponse.redirect(data.signedUrl, 302);
  response.headers.set("Cache-Control", "private, max-age=300");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

export async function DELETE(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  let paths: string[] = [];
  try {
    const body = await request.json();
    if (Array.isArray(body?.paths)) {
      paths = body.paths.filter((path: unknown): path is string => typeof path === "string");
    }
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  if (paths.length === 0) return NextResponse.json({ ok: true });
  const removable: string[] = [];
  const checkedTeams = new Map<string, { member_role: string } | null>();

  for (const path of paths.slice(0, 20)) {
    const [teamId, ownerId] = path.split("/");
    if (!UUID.test(teamId ?? "") || !attachmentPathBelongsToTeam(path, teamId)) continue;
    if (!checkedTeams.has(teamId)) {
      checkedTeams.set(teamId, await membership(supabase, teamId, user.id));
    }
    const member = checkedTeams.get(teamId);
    if (!member) continue;
    const isAdmin = member.member_role === "owner" || member.member_role === "admin";
    if (ownerId === user.id || isAdmin) removable.push(path);
  }

  if (removable.length > 0) {
    const admin = createAdminClient();
    await admin.storage.from(CHAT_BUCKET).remove(removable);
  }

  return NextResponse.json({ ok: true });
}
