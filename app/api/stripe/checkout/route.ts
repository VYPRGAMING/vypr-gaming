import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

export const runtime = "nodejs";

async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values: { name: string; value: string; options: any }[]) => {
        values.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      },
    },
  });
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Sign in to start Premium." }, { status: 401 });

    const secretKey = process.env.STRIPE_SECRET_KEY;
    const priceId = process.env.STRIPE_PREMIUM_PRICE_ID;
    if (!secretKey || !priceId) {
      return NextResponse.json({ error: "Premium checkout is being configured. Please try again shortly." }, { status: 503 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    let pendingRewardCustomerId: string | null = null;
    if (serviceKey) {
      const { createClient } = await import("@supabase/supabase-js");
      const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: existing } = await admin
        .from("vypr_subscriptions")
        .select("status")
        .eq("user_id", user.id)
        .in("status", ["trialing", "active", "past_due", "unpaid"])
        .maybeSingle();
      if (existing) {
        return NextResponse.json({ error: "You already have a Premium subscription. Use Manage Membership instead." }, { status: 409 });
      }
      const { data: pendingReward } = await admin
        .from("vypr_reward_redemptions")
        .select("stripe_customer_id")
        .eq("player_id", user.id)
        .eq("status", "pending_checkout")
        .not("stripe_customer_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      pendingRewardCustomerId = pendingReward?.stripe_customer_id || null;
    }

    const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL || "https://vypr-gaming.vercel.app";
    const origin = new URL(configuredOrigin).origin;
    const form = new URLSearchParams();
    form.set("mode", "subscription");
    form.set("automatic_tax[enabled]", "true");
    form.set("line_items[0][price]", priceId);
    form.set("line_items[0][quantity]", "1");
    form.set("payment_method_collection", "always");
    form.set("client_reference_id", user.id);
    if (pendingRewardCustomerId) form.set("customer", pendingRewardCustomerId);
    else if (user.email) form.set("customer_email", user.email);
    form.set("subscription_data[trial_period_days]", "7");
    form.set("subscription_data[trial_settings][end_behavior][missing_payment_method]", "cancel");
    form.set("subscription_data[metadata][supabase_user_id]", user.id);
    form.set("subscription_data[metadata][plan]", "vypr_premium");
    form.set("metadata[supabase_user_id]", user.id);
    form.set("metadata[plan]", "vypr_premium");
    form.set("success_url", `${origin}/premium?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
    form.set("cancel_url", `${origin}/premium?checkout=cancelled`);

    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
      cache: "no-store",
    });
    const session = await stripeResponse.json();
    if (!stripeResponse.ok) {
      console.error("Stripe Checkout API rejected request:", {
        type: session?.error?.type || "unknown",
        code: session?.error?.code || null,
        param: session?.error?.param || null,
        message: session?.error?.message || "No message returned",
        status: stripeResponse.status,
      });
      return NextResponse.json({ error: "We couldn't start checkout. Please try again or contact support." }, { status: 502 });
    }
    if (!session.url) return NextResponse.json({ error: "Stripe did not return a checkout link." }, { status: 502 });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Premium checkout error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Something went wrong starting checkout." }, { status: 500 });
  }
}
