import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  CERTIFICATION_BUCKET,
  MAX_CERTIFICATION_FILE_SIZE,
  acceptedCertificationFile,
  certificationContentType,
  certificationPathBelongsToTeam,
  isUuid,
} from "@/lib/certifications";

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
  return cleaned || "certification";
}

function cleanText(value: FormDataEntryValue | null, max: number) {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

export async function POST(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_CERTIFICATION_FILE_SIZE + 1024 * 1024) {
    return NextResponse.json({ error: "Le fichier dépasse la limite de 20 Mo." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Le fichier n'a pas pu être lu." }, { status: 400 });
  }

  const teamId = String(form.get("teamId") ?? "");
  const firmName = cleanText(form.get("firmName"), 80);
  const title = cleanText(form.get("title"), 160);
  const notes = cleanText(form.get("notes"), 500);
  const file = form.get("file");

  if (!isUuid(teamId)) return NextResponse.json({ error: "Équipe invalide." }, { status: 400 });
  if (!firmName) return NextResponse.json({ error: "Indiquez le nom de la prop firm." }, { status: 400 });
  if (!title) return NextResponse.json({ error: "Indiquez le nom de la certification." }, { status: 400 });
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Ajoutez une image ou un PDF." }, { status: 400 });
  }
  if (!acceptedCertificationFile(file)) {
    return NextResponse.json(
      { error: "Seules les images PNG, JPEG, WEBP, GIF et les PDF sont acceptés." },
      { status: 400 }
    );
  }
  if (file.size <= 0 || file.size > MAX_CERTIFICATION_FILE_SIZE) {
    return NextResponse.json({ error: `« ${file.name} » dépasse la limite de 20 Mo.` }, { status: 413 });
  }

  const member = await membership(supabase, teamId, user.id);
  if (!member) {
    return NextResponse.json({ error: "Vous n'êtes pas membre de cette équipe." }, { status: 403 });
  }

  const path = `${teamId}/${user.id}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;
  const contentType = certificationContentType(file);
  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage.from(CERTIFICATION_BUCKET).upload(path, file, {
    upsert: false,
    contentType,
  });
  if (uploadError) {
    return NextResponse.json(
      { error: `Le fichier n'a pas pu être envoyé : ${uploadError.message}` },
      { status: 500 }
    );
  }

  const { data, error } = await supabase
    .from("team_certifications")
    .insert({
      team_id: teamId,
      author_id: user.id,
      firm_name: firmName,
      title,
      notes: notes || null,
      file_path: path,
      file_name: file.name.slice(0, 180) || "certification",
      file_size_bytes: file.size,
      mime_type: contentType,
    })
    .select(
      "id, team_id, author_id, firm_name, title, notes, file_path, file_name, file_size_bytes, mime_type, created_at"
    )
    .single();

  if (error || !data) {
    await admin.storage.from(CERTIFICATION_BUCKET).remove([path]);
    const missing = error?.message?.includes("team_certifications") || error?.code === "42P01";
    return NextResponse.json(
      {
        error: missing
          ? "La section Certification n'est pas encore activée. Exécutez supabase/certifications.sql dans Supabase."
          : `La certification n'a pas pu être enregistrée : ${error?.message ?? "erreur inconnue"}`,
      },
      { status: missing ? 503 : 500 }
    );
  }

  return NextResponse.json(data);
}

export async function GET(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!isUuid(id)) return NextResponse.json({ error: "Certification introuvable." }, { status: 404 });

  const { data, error } = await supabase
    .from("team_certifications")
    .select("id, team_id, file_path, file_name")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Certification introuvable." }, { status: 404 });

  const teamId = String(data.team_id ?? "");
  const path = String(data.file_path ?? "");
  if (!certificationPathBelongsToTeam(path, teamId)) {
    return NextResponse.json({ error: "Certification introuvable." }, { status: 404 });
  }

  const member = await membership(supabase, teamId, user.id);
  if (!member) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });

  const download = url.searchParams.get("download") === "1";
  const fileName = String(data.file_name ?? "certification");
  const admin = createAdminClient();
  const { data: signed, error: signedError } = await admin.storage
    .from(CERTIFICATION_BUCKET)
    .createSignedUrl(path, 3600, download ? { download: fileName } : undefined);

  if (signedError || !signed?.signedUrl) {
    return NextResponse.json({ error: "Fichier introuvable." }, { status: 404 });
  }

  const response = NextResponse.redirect(signed.signedUrl, 302);
  response.headers.set("Cache-Control", "private, max-age=300");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

export async function DELETE(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  let id = "";
  try {
    const body = await request.json();
    id = typeof body?.id === "string" ? body.id : "";
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  if (!isUuid(id)) return NextResponse.json({ error: "Certification introuvable." }, { status: 404 });

  const { data, error } = await supabase
    .from("team_certifications")
    .select("id, team_id, author_id, file_path")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Certification introuvable." }, { status: 404 });

  const teamId = String(data.team_id ?? "");
  const member = await membership(supabase, teamId, user.id);
  if (!member) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });

  const isAdmin = member.member_role === "owner" || member.member_role === "admin";
  if (data.author_id !== user.id && !isAdmin) {
    return NextResponse.json({ error: "Vous ne pouvez supprimer que vos certifications." }, { status: 403 });
  }

  const { data: deleted, error: deleteError } = await supabase
    .from("team_certifications")
    .delete()
    .eq("id", id)
    .select("id");
  if (deleteError || !deleted || deleted.length === 0) {
    return NextResponse.json(
      { error: `La certification n'a pas pu être supprimée${deleteError ? ` : ${deleteError.message}` : "."}` },
      { status: 500 }
    );
  }

  const path = String(data.file_path ?? "");
  if (certificationPathBelongsToTeam(path, teamId)) {
    const admin = createAdminClient();
    await admin.storage.from(CERTIFICATION_BUCKET).remove([path]);
  }

  return NextResponse.json({ ok: true });
}
