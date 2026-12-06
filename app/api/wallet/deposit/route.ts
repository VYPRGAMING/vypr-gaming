import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cashWagersEnabled, getAppOrigin, getCashStripeSecret, getCashWagerContext, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    if (!cashWagersEnabled()) {
      return NextResponse.json({ error: "Wallet deposits are not enabled yet." }, { status: 503 });
    }
    const secret = getCashStripeSecret(true, true);
    if (!secret) {
      return NextResponse.json({ error: "Stripe cash payments are not configured. VYPR needs its dedicated live Stripe cash key before deposits can start." }, { status: 503 });
    }

    const context = await getCashWagerContext(request);
    if (!context) return NextResponse.json({ error: "Sign in to add funds to your VYPR Wallet." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const amountCents = Number(body.amountCents);
    const requestKey = String(body.idempotencyKey || "");
    if (!Number.isSafeInteger(amountCents) || amountCents < 100 || amountCents > 50000) {
      return NextResponse.json({ error: "Wallet deposits must be between $1.00 and $500.00." }, { status: 400 });
    }
    if (!/^[a-zA-Z0-9_-]{12,100}$/.test(requestKey)) {
      return NextResponse.json({ error: "Refresh the page and try again." }, { status: 400 });
    }

    const { error: accountError } = await context.admin.from("vypr_wallet_accounts")
      .upsert({ user_id: context.user.id }, { onConflict: "user_id", ignoreDuplicates: true });
    if (accountError) throw new Error("Could not prepare the VYPR wallet account.");

    const idempotencyKey = `wallet-deposit:${context.user.id}:${requestKey}`;
    let { data: tx, error: txError } = await context.admin
      .from("vypr_wallet_transactions")
      .insert({
        user_id: context.user.id,
        transaction_type: "deposit",
        amount_cents: amountCents,
        status: "pending",
        provider: "stripe",
        idempotency_key: idempotencyKey,
        description: "VYPR Wallet deposit",
        metadata: { source: "wallet_checkout" },
      })
      .select("id,amount_cents,status,provider_reference")
      .single();

    if (txError?.code === "23505") {
      const existing = await context.admin.from("vypr_wallet_transactions")
        .select("id,amount_cents,status,provider_reference")
        .eq("idempotency_key", idempotencyKey)
        .eq("user_id", context.user.id)
        .single();
      tx = existing.data;
      txError = existing.error;
    }
    if (txError || !tx) {
      return NextResponse.json({ error: "We couldn't prepare your wallet deposit. Please try again." }, { status: 500 });
    }
    if (tx.amount_cents !== amountCents) {
      return NextResponse.json({ error: "That deposit request was already used for a different amount. Start a new deposit." }, { status: 409 });
    }
    if (tx.status === "posted") {
      return NextResponse.json({ error: "This deposit has already been completed. Refresh your wallet." }, { status: 409 });
    }
    if (tx.status === "failed" || tx.status === "reversed") {
      return NextResponse.json({ error: "This deposit attempt has expired. Start a new deposit." }, { status: 409 });
    }

    const origin = getAppOrigin(request.nextUrl.origin);
    let session: any;
    if (tx.provider_reference) {
      session = await stripeCashRequest(
        `/v1/checkout/sessions/${encodeURIComponent(tx.provider_reference)}`,
        secret
      );
    } else {
      const form = new URLSearchParams();
      form.set("mode", "payment");
      const suffix = Array.from(randomBytes(8), (byte) => "abcdefghijklmnopqrstuvwxyz"[byte % 26]).join("");
      form.set("integration_identifier", `vypr_wallet_deposit_${suffix}`);
      form.set("line_items[0][price_data][currency]", "usd");
      form.set("line_items[0][price_data][unit_amount]", String(amountCents));
      form.set("line_items[0][price_data][product_data][name]", "VYPR Wallet Deposit");
      form.set("line_items[0][price_data][product_data][description]", "Funds added to your VYPR Wallet");
      form.set("line_items[0][quantity]", "1");
      form.set("client_reference_id", context.user.id);
      form.set("metadata[vypr_flow]", "wallet_deposit");
      form.set("metadata[supabase_user_id]", context.user.id);
      form.set("metadata[wallet_transaction_id]", tx.id);
      form.set("payment_intent_data[metadata][vypr_flow]", "wallet_deposit");
      form.set("payment_intent_data[metadata][supabase_user_id]", context.user.id);
      form.set("payment_intent_data[metadata][wallet_transaction_id]", tx.id);
      form.set("success_url", `${origin}/wallet?deposit=success&session_id={CHECKOUT_SESSION_ID}`);
      form.set("cancel_url", `${origin}/wallet?deposit=cancelled`);
      session = await stripeCashRequest("/v1/checkout/sessions", secret, {
        method: "POST",
        body: form,
        idempotencyKey: `vypr-wallet-deposit-${tx.id}`,
      });
      const { error: saveError } = await context.admin.from("vypr_wallet_transactions")
        .update({ provider_reference: session.id })
        .eq("id", tx.id)
        .eq("user_id", context.user.id)
        .eq("status", "pending");
      if (saveError) throw new Error("Could not save the pending Stripe checkout reference.");
    }

    if (!session?.url) throw new Error("Stripe did not return a Checkout URL.");
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("VYPR wallet deposit setup failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "We couldn't start the wallet deposit. Please try again." }, { status: 502 });
  }
}
