import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const tokenType = searchParams.get("type");
  const next = searchParams.get("next");

  const redirectTo =
    next && next.startsWith("/") && !next.startsWith("//")
      ? next
      : "/";

  if (!code && !(tokenHash && tokenType === "recovery")) {
    return NextResponse.redirect(
      new URL("/login?error=missing_code", origin)
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.redirect(
      new URL("/login?error=supabase_not_configured", origin)
    );
  }

  // Password recovery is initiated in the browser. Keep the one-time
  // Supabase credential in the redirect URL so the browser client can
  // exchange it using the PKCE verifier stored in that browser's cookies.
  const destination = new URL(redirectTo, origin);

  if (code) {
    destination.searchParams.set("code", code);
  } else {
    destination.searchParams.set("token_hash", tokenHash!);
    destination.searchParams.set("type", "recovery");
  }

  return NextResponse.redirect(destination);
}
