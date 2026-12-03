import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export const runtime = "nodejs";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!supabaseUrl || !anonKey || !serviceKey || !stripeKey) {
      return NextResponse.json({ error: "Membership management is not configured yet." }, { status: 503 });
    }

    const authClient = createServerClient(supabaseUrl, anonKey, {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (values: { name: string; value: string; options: any }[]) => values.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser();
    if (authError || !authData.user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: membership, error } = await admin
      .from("vypr_subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", authData.user.id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !membership?.stripe_customer_id) {
      return NextResponse.json({ error: "No Premium billing account was found for this player." }, { status: 404 });
    }

    const origin = process.env.NEXT_PUBLIC_APP_URL || "https://vypr-gaming.vercel.app";
    const form = new URLSearchParams({
      customer: membership.stripe_customer_id,
      return_url: `${origin}/premium`,
    });
    const response = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${stripeKey}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      cache: "no-store",
    });
    const portal = await response.json();
    if (!response.ok || !portal.url) {
      console.error("Stripe customer portal failed:", portal?.error?.type || response.status);
      return NextResponse.json({ error: "We couldn't open membership management. Please try again." }, { status: 502 });
    }
    return NextResponse.json({ url: portal.url });
  } catch (error) {
    console.error("Membership portal error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Something went wrong opening membership management." }, { status: 500 });
  }
}
