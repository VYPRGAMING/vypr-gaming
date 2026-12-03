import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

export const runtime = "nodejs";

async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values: { name: string; value: string; options: any }[]) => {
        values.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
      },
    },
  });
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

async function stripeRequest(path: string, secret: string, method: "GET" | "POST" | "DELETE", params?: URLSearchParams) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secret}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(method === "POST" && params ? { body: params } : {}),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || "Stripe request failed.");
  return data;
}

export async function POST(request: NextRequest) {
  let redemptionId: string | null = null;
  let stripeCustomerId: string | null = null;
  let oldBalance: number | null = null;
  let createdCustomer = false;
  let stripeUpdated = false;
  try {
    const user = await getAuthenticatedUser();
    if (!user) return NextResponse.json({ error: "Sign in before redeeming Rewards Points." }, { status: 401 });

    const body = await request.json();
    const rewardType = String(body?.rewardType || "");
    const allowed = new Set([
      "premium_2_off",
      "major_tournament_3_off",
      "premium_free_month",
      "major_tournament_free_entry",
    ]);
    if (!allowed.has(rewardType)) return NextResponse.json({ error: "Choose a valid VYPR reward." }, { status: 400 });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) return NextResponse.json({ error: "Rewards are temporarily unavailable." }, { status: 503 });
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const reserve = await admin.rpc("reserve_vypr_reward", {
      p_player_id: user.id,
      p_reward_type: rewardType,
    });
    if (reserve.error) return NextResponse.json({ error: reserve.error.message }, { status: 400 });
    redemptionId = reserve.data?.redemption_id;
    if (!redemptionId) throw new Error("The reward reservation could not be created.");

    if (rewardType === "major_tournament_3_off" || rewardType === "major_tournament_free_entry") {
      return NextResponse.json({
        success: true,
        rewardType,
        redemptionId,
        pointsSpent: reserve.data.points_spent,
        status: "issued",
        message: rewardType === "major_tournament_3_off"
          ? "$3 major-tournament discount credit added to your account."
          : "Free major-tournament entry credit added to your account.",
      });
    }

    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) throw new Error("Premium reward credits need Stripe to be configured.");
    const subscriptionResult = await admin
      .from("vypr_subscriptions")
      .select("stripe_customer_id,status")
      .eq("user_id", user.id)
      .maybeSingle();
    if (subscriptionResult.error) throw new Error(subscriptionResult.error.message);

    const { data: pendingRewardCustomer, error: pendingRewardError } = await admin
      .from("vypr_reward_redemptions")
      .select("stripe_customer_id")
      .eq("player_id", user.id)
      .eq("status", "pending_checkout")
      .not("stripe_customer_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (pendingRewardError) throw new Error(pendingRewardError.message);

    stripeCustomerId = subscriptionResult.data?.stripe_customer_id || pendingRewardCustomer?.stripe_customer_id || null;
    let customer: any;
    if (stripeCustomerId) {
      customer = await stripeRequest(`customers/${stripeCustomerId}`, secret, "GET");
      oldBalance = Number(customer.balance || 0);
    } else {
      if (!user.email) throw new Error("Your account needs an email address for Premium billing.");
      const params = new URLSearchParams();
      params.set("email", user.email);
      params.set("metadata[supabase_user_id]", user.id);
      params.set("metadata[created_for]", "vypr_rewards_redemption");
      customer = await stripeRequest("customers", secret, "POST", params);
      stripeCustomerId = customer.id;
      oldBalance = Number(customer.balance || 0);
      createdCustomer = true;
    }

    const credit = rewardType === "premium_2_off" ? 200 : 599;
    const update = new URLSearchParams();
    update.set("balance", String(oldBalance - credit));
    await stripeRequest(`customers/${stripeCustomerId}`, secret, "POST", update);
    stripeUpdated = true;

    const isAlreadySubscribed = ["active", "trialing", "past_due", "unpaid"].includes(subscriptionResult.data?.status || "");
    const complete = await admin.rpc("complete_vypr_reward_redemption", {
      p_redemption_id: redemptionId,
      p_stripe_customer_id: stripeCustomerId,
      p_status: isAlreadySubscribed ? "applied" : "pending_checkout",
    });
    if (complete.error) throw new Error(complete.error.message);

    return NextResponse.json({
      success: true,
      rewardType,
      redemptionId,
      pointsSpent: reserve.data.points_spent,
      status: isAlreadySubscribed ? "applied" : "pending_checkout",
      message: isAlreadySubscribed
        ? "Your credit has been added to your Stripe account and will reduce your next Premium invoice."
        : "Your credit is saved. It will be applied automatically when you start Premium.",
    });
  } catch (error) {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (stripeUpdated && stripeCustomerId && oldBalance !== null && secret) {
      try {
        const rollback = new URLSearchParams();
        rollback.set("balance", String(oldBalance));
        await stripeRequest(`customers/${stripeCustomerId}`, secret, "POST", rollback);
      } catch {}
    }
    if (createdCustomer && stripeCustomerId && secret) {
      try { await stripeRequest(`customers/${stripeCustomerId}`, secret, "DELETE"); } catch {}
    }
    if (redemptionId) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (supabaseUrl && serviceKey) {
        const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
        await admin.rpc("cancel_vypr_reward_redemption", {
          p_redemption_id: redemptionId,
          p_reason: error instanceof Error ? error.message : "Stripe credit could not be applied",
        });
      }
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "We couldn't redeem that reward." }, { status: 500 });
  }
}
