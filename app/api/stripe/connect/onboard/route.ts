import { NextRequest, NextResponse } from "next/server";
import { cashWagersEnabled, getAppOrigin, getCashStripeSecret, getCashWagerContext, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

function transferCapabilityStatus(account: any) {
  return account?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status || "pending";
}

async function syncConnectAccount(admin: any, userId: string, accountId: string, secret: string) {
  const query = new URLSearchParams();
  query.append("include[]", "configuration.recipient");
  query.append("include[]", "requirements");
  const account = await stripeCashRequest(
    `/v2/core/accounts/${encodeURIComponent(accountId)}?${query.toString()}`,
    secret
  );
  const capability = transferCapabilityStatus(account);
  const active = capability === "active";
  const requirements = account.requirements || {};
  await admin.from("vypr_stripe_connect_accounts").upsert({
    user_id: userId,
    stripe_account_id: accountId,
    account_status: active ? "active" : (account.status === "restricted" ? "restricted" : "onboarding"),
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
      const form = new URLSearchParams();
      form.set("contact_email", context.user.email || "");
      form.set("display_name", String(context.user.user_metadata?.display_name || context.user.user_metadata?.username || "VYPR Player").slice(0, 100));
      form.set("dashboard", "express");
      form.set("identity[country]", "us");
      form.set("identity[entity_type]", "individual");
      form.set("configuration[recipient][capabilities][stripe_balance][stripe_transfers][requested]", "true");
      form.set("defaults[currency]", "usd");
      form.set("defaults[responsibilities][fees_collector]", "application");
      form.set("defaults[responsibilities][losses_collector]", "application");
      form.set("metadata[supabase_user_id]", context.user.id);
      form.append("include[]", "configuration.recipient");
      form.append("include[]", "requirements");

      const created = await stripeCashRequest("/v2/core/accounts", secret, {
        method: "POST",
        body: form,
        idempotencyKey: `vypr-connect-recipient-${context.user.id}`,
        v2: true,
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

    // Refresh status on every onboarding attempt; the recipient capability must be active before withdrawal.
    await syncConnectAccount(context.admin, context.user.id, accountId, secret);

    const origin = getAppOrigin(request.nextUrl.origin);
    const linkForm = new URLSearchParams();
    linkForm.set("account", accountId);
    linkForm.set("use_case[type]", "account_onboarding");
    linkForm.set("use_case[account_onboarding][return_url]", `${origin}/wallet?connect=returned`);
    linkForm.set("use_case[account_onboarding][refresh_url]", `${origin}/api/stripe/connect/onboard/refresh`);
    const link = await stripeCashRequest("/v2/core/account_links", secret, {
      method: "POST",
      body: linkForm,
      v2: true,
    });
    if (!link.url) throw new Error("Stripe did not return an onboarding link.");
    return NextResponse.json({ url: link.url });
  } catch (error) {
    console.error("VYPR Stripe Connect onboarding failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "We couldn't open Stripe payout setup. Please try again." }, { status: 502 });
  }
}
