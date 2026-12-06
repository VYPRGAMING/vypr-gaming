import { NextRequest, NextResponse } from "next/server";
import { cashWagersEnabled, getAppOrigin, getCashStripeSecret, getCashWagerContext, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

function transferCapabilityStatus(account: any) {
  return account?.capabilities?.transfers || "pending";
}

async function syncConnectAccount(admin: any, userId: string, accountId: string, secret: string) {
  const account = await stripeCashRequest(`/v1/accounts/${encodeURIComponent(accountId)}`, secret);
  const capability = transferCapabilityStatus(account);
  const active = capability === "active";
  const requirements = account.requirements || {};
  await admin.from("vypr_stripe_connect_accounts").upsert({
    user_id: userId,
    stripe_account_id: accountId,
    account_status: active ? "active" : account.details_submitted ? "onboarding" : "created",
    transfer_capability_status: active ? "active" : capability === "inactive" ? "inactive" : "pending",
    requirements,
    last_synced_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });

  if (active) {
    await admin.from("vypr_wallet_accounts").upsert({
      user_id: userId,
      kyc_status: "verified",
      withdrawals_enabled: true,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
  }
  return { account, capability };
}

export async function POST(request: NextRequest) {
  try {
    if (!cashWagersEnabled()) {
      return NextResponse.json({ error: "Stripe Connect onboarding is not enabled yet." }, { status: 503 });
    }
    const secret = getCashStripeSecret();
    if (!secret) {
      return NextResponse.json({ error: "Stripe Connect is not configured. VYPR needs its dedicated live Stripe cash key before payout onboarding can start." }, { status: 503 });
    }

    // Read-only identity check: verify which Stripe platform account the
    // production cash key actually authenticates as. Never log the key.
    const stripeKeyAccount = await stripeCashRequest("/v1/account", secret);
    console.info("[wallet-stripe-account-diagnostic]", {
      accountId: stripeKeyAccount?.id || "unknown",
      livemode: stripeKeyAccount?.livemode ?? "unknown",
      expectedPlatformAccount: "acct_1Uigu5Ez495mTTdf",
      matchesExpectedPlatform: stripeKeyAccount?.id === "acct_1Uigu5Ez495mTTdf",
    });

    const context = await getCashWagerContext(request);
    if (!context) return NextResponse.json({ error: "Sign in to connect your payout account." }, { status: 401 });

    const { data: existing, error: lookupError } = await context.admin
      .from("vypr_stripe_connect_accounts")
      .select("stripe_account_id")
      .eq("user_id", context.user.id)
      .maybeSingle();
    if (lookupError) throw new Error("Could not check your existing Stripe connection.");

    let accountId = existing?.stripe_account_id as string | undefined;
    if (!accountId) {
      // Standard Connect Accounts API avoids the separate Accounts v2 permission gate.
      const params = new URLSearchParams();
      params.set("type", "express");
      params.set("country", "US");
      params.set("business_type", "individual");
      if (context.user.email) params.set("email", context.user.email);
      params.set("capabilities[transfers][requested]", "true");
      params.set("metadata[supabase_user_id]", context.user.id);
      params.set("business_profile[name]", String(context.user.user_metadata?.display_name || context.user.user_metadata?.username || "VYPR Player").slice(0, 100));
      const created = await stripeCashRequest("/v1/accounts", secret, {
        method: "POST",
        body: params,
        idempotencyKey: `vypr-connect-express-${context.user.id}`,
      });
      accountId = created.id;
      if (!accountId) throw new Error("Stripe did not return a connected account ID.");
      const capability = transferCapabilityStatus(created);
      const { error: saveError } = await context.admin.from("vypr_stripe_connect_accounts").upsert({
        user_id: context.user.id,
        stripe_account_id: accountId,
        account_status: capability === "active" ? "active" : "created",
        transfer_capability_status: capability,
        requirements: created.requirements || {},
        last_synced_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (saveError) throw new Error("Could not save the Stripe connected account.");
    }

    await syncConnectAccount(context.admin, context.user.id, accountId, secret);

    const origin = getAppOrigin(request.nextUrl.origin);
    const params = new URLSearchParams();
    params.set("account", accountId);
    params.set("type", "account_onboarding");
    params.set("return_url", `${origin}/wallet?connect=returned`);
    params.set("refresh_url", `${origin}/api/stripe/connect/onboard/refresh`);
    const link = await stripeCashRequest("/v1/account_links", secret, { method: "POST", body: params });
    if (!link.url) throw new Error("Stripe did not return an onboarding link.");
    return NextResponse.json({ url: link.url });
  } catch (error) {
    const stripeError = error as Error & { status?: number; code?: string; type?: string; param?: string; requestId?: string; path?: string; method?: string };
    console.error("VYPR Stripe Connect onboarding failed:", {
      message: stripeError?.message || "unknown",
      status: stripeError?.status,
      code: stripeError?.code,
      type: stripeError?.type,
      param: stripeError?.param,
      requestId: stripeError?.requestId,
      path: stripeError?.path,
      method: stripeError?.method,
    });
    return NextResponse.json({ error: "We couldn't open Stripe payout setup. Please try again." }, { status: 502 });
  }
}
