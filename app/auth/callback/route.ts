import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const requestedNext = searchParams.get("next") ?? "/";
  const next =
    requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/";

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const destination =
        type === "invite" || type === "recovery" ? "/definir-mot-de-passe" : next;
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  if (
    tokenHash &&
    (type === "invite" ||
      type === "recovery" ||
      type === "signup" ||
      type === "email" ||
      type === "magiclink" ||
      type === "email_change")
  ) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      const destination =
        type === "invite" || type === "recovery" ? "/definir-mot-de-passe" : "/";
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=callback`);
}
