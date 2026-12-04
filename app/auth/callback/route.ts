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
      : "/?vypr-entry=1";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.redirect(
      new URL("/login?error=supabase_not_configured", origin)
    );
  }

  const response = NextResponse.redirect(new URL(redirectTo, origin));
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Parameters<typeof response.cookies.set>[2] }[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  let authError: Error | null = null;

  if (tokenHash && (tokenType === "recovery" || tokenType === "email" || tokenType === "signup")) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: tokenType as "recovery" | "email" | "signup",
    });
    authError = error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    authError = error;
  } else {
    return NextResponse.redirect(
      new URL("/login?error=missing_code", origin)
    );
  }

  if (authError) {
    return NextResponse.redirect(
      new URL("/login?error=auth_callback_failed", origin)
    );
  }

  // Mark only a verified recovery callback. The marker is short-lived and
  // HttpOnly so an ordinary signed-in session cannot open the reset form.
  if (redirectTo === "/auth/reset-password") {
    response.cookies.set("vypr_recovery", "1", {
      httpOnly: true,
      secure: origin.startsWith("https://"),
      sameSite: "lax",
      path: "/",
      maxAge: 10 * 60,
    });
  }

  return response;
}
