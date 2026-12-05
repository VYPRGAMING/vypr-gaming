import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { cashWagersEnabled, getCashStripeSecret, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

function verifyStripeSignature(payload: string, signatureHeader: string, secret: string) {
  const parts = signatureHeader.split(",").map((part) => part.trim());
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!timestamp || signatures.length === 0) return false;
  const timestampNumber = Number(timestamp);
  if (!Number.isFinite(timestampNumber) || Math.abs(Date.now() / 1000 - timestampNumber) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`, "utf8").digest("hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  return signatures.some((candidate) => {
    const actualBuffer = Buffer.from(candidate, "hex");
    return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
  });
}

function objectId(value: any): string | null {
  if (typeof value === "string") return value;
  return value && typeof value.id === "string" ? value.id : null;
}

async function reconcileDepositProcessingFee(admin: any, secret: string, paymentIntentId: string) {
  try {
    const piQuery = new URLSearchParams();
    piQuery.append("expand[]", "latest_charge.balance_transaction");
    const paymentIntent = await stripeCashRequest(
      `/v1/payment_intents/${encodeURIComponent(paymentIntentId)}?${piQuery.toString()}`,
      secret
    );
    const walletTransactionId = paymentIntent?.metadata?.wallet_transaction_id;
    if (!walletTransactionId) return;
    let charge = paymentIntent.latest_charge;
    if (typeof charge === "string") {
      charge = await stripeCashRequest(`/v1/charges/${encodeURIComponent(charge)}`, secret);
    }
    let balanceTransaction = charge?.balance_transaction;
    if (typeof balanceTransaction === "string") {
      balanceTransaction = await stripeCashRequest(`/v1/balance_transactions/${encodeURIComponent(balanceTransaction)}`, secret);
    }
    if (!balanceTransaction || !Number.isSafeInteger(Number(balanceTransaction.fee))) return;
    await admin.from("vypr_wallet_transactions").update({
      stripe_fee_cents: Number(balanceTransaction.fee),
      stripe_balance_transaction_id: balanceTransaction.id,
      stripe_fee_details: balanceTransaction.fee_details || [],
    }).eq("id", walletTransactionId).eq("transaction_type", "deposit");
  } catch (error) {
    // Fee reconciliation is non-blocking for deposit credit; charge.succeeded
    // provides a second opportunity to reconcile if the balance transaction is not ready yet.
    console.error("VYPR Stripe fee reconciliation deferred:", error instanceof Error ? error.message : "unknown");
  }
}

async function syncRecipientAccount(admin: any, accountId: string, secret: string) {
  const include = new URLSearchParams();
  include.append("include[]", "configuration.recipient");
  include.append("include[]", "requirements");
  const account = await stripeCashRequest(
    `/v2/core/accounts/${encodeURIComponent(accountId)}?${include.toString()}`,
    secret,
    { v2: true }
  );
  const capability = account?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status || "pending";
  const active = capability === "active";
  const metadataUserId = account?.metadata?.supabase_user_id;
  let userId = typeof metadataUserId === "string" ? metadataUserId : null;
  if (!userId) {
    const { data } = await admin.from("vypr_stripe_connect_accounts")
      .select("user_id").eq("stripe_account_id", accountId).maybeSingle();
    userId = data?.user_id || null;
  }
  if (!userId) throw new Error("Could not map Stripe connected account to a VYPR player.");

  const { error } = await admin.from("vypr_stripe_connect_accounts").upsert({
    user_id: userId,
    stripe_account_id: accountId,
    account_status: active ? "active" : (account.status === "restricted" ? "restricted" : "onboarding"),
    transfer_capability_status: active ? "active" : capability === "inactive" ? "inactive" : "pending",
    requirements: account.requirements || {},
    last_synced_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) throw new Error("Could not update the VYPR connected account status.");

  await admin.from("vypr_wallet_accounts").upsert({
    user_id: userId,
    kyc_status: active ? "verified" : "pending",
    withdrawals_enabled: active,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
}

export async function POST(request: NextRequest) {
  if (!cashWagersEnabled()) return NextResponse.json({ error: "Cash webhook is disabled." }, { status: 503 });
  const webhookSecret = process.env.STRIPE_CASH_WEBHOOK_SECRET;
  const stripeSecret = getCashStripeSecret();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!webhookSecret || !stripeSecret || !supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "Cash webhook is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  if (!verifyStripeSignature(rawBody, request.headers.get("stripe-signature") || "", webhookSecret)) {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  let event: any;
  try { event = JSON.parse(rawBody); }
  catch { return NextResponse.json({ error: "Invalid event payload." }, { status: 400 }); }

  const secretIsLive = stripeSecret.startsWith("sk_live_");
  if (Boolean(event.livemode) !== secretIsLive) {
    return NextResponse.json({ error: "Stripe event mode does not match the configured cash account." }, { status: 400 });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { error: insertError } = await admin.from("vypr_cash_stripe_events").insert({
      event_id: event.id,
      event_type: event.type,
      livemode: Boolean(event.livemode),
      payload: event,
    });
    if (insertError && insertError.code !== "23505") throw new Error("Could not record Stripe cash event.");

    const { data: eventRow, error: eventLookupError } = await admin.from("vypr_cash_stripe_events")
      .select("processed_at").eq("event_id", event.id).single();
    if (eventLookupError) throw new Error("Could not check Stripe cash event status.");
    if (eventRow?.processed_at) return NextResponse.json({ received: true, duplicate: true });

    const type = String(event.type || "");
    const object = event.data?.object || {};
    const metadata = object.metadata || {};

    if ((type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded")
      && metadata.vypr_flow === "wallet_deposit") {
      if (object.payment_status !== "paid") {
        // Delayed payment methods remain pending until the async success event.
      } else {
        const walletTransactionId = metadata.wallet_transaction_id;
        const paymentIntentId = objectId(object.payment_intent);
        if (!walletTransactionId || !paymentIntentId) throw new Error("Wallet deposit metadata is incomplete.");
        const { error } = await admin.rpc("vypr_wallet_credit_deposit", {
          p_wallet_transaction_id: walletTransactionId,
          p_checkout_session_id: object.id,
          p_payment_intent_id: paymentIntentId,
        });
        if (error) throw new Error("Could not credit the successful wallet deposit.");
        await reconcileDepositProcessingFee(admin, stripeSecret, paymentIntentId);
      }
    } else if (type === "charge.succeeded") {
      const paymentIntentId = objectId(object.payment_intent);
      if (paymentIntentId) await reconcileDepositProcessingFee(admin, stripeSecret, paymentIntentId);
    } else if ((type === "checkout.session.async_payment_failed" || type === "checkout.session.expired")
      && metadata.vypr_flow === "wallet_deposit") {
      if (metadata.wallet_transaction_id) {
        const { error } = await admin.rpc("vypr_wallet_fail_deposit", {
          p_wallet_transaction_id: metadata.wallet_transaction_id,
          p_checkout_session_id: object.id,
          p_reason: type,
        });
        if (error) throw new Error("Could not mark the failed wallet deposit.");
      }
    } else if (type === "charge.dispute.created") {
      const paymentIntentId = objectId(object.payment_intent);
      if (paymentIntentId) {
        const paymentIntent = await stripeCashRequest("/v1/payment_intents/" + encodeURIComponent(paymentIntentId), stripeSecret);
        if (paymentIntent?.metadata?.vypr_flow === "wallet_deposit") {
          const { data, error } = await admin.rpc("vypr_wallet_record_dispute", {
            p_stripe_dispute_id: object.id,
            p_payment_intent_id: paymentIntentId,
            p_amount_cents: Number(object.amount || 0),
            p_status: String(object.status || "needs_response"),
            p_reason: String(object.reason || ""),
          });
          if (error || data === false) throw new Error("Could not record the wallet deposit dispute.");
        }
      }
    } else if (type === "charge.dispute.closed") {
      await admin.from("vypr_wallet_disputes")
        .update({ status: String(object.status || "closed"), updated_at: new Date().toISOString() })
        .eq("stripe_dispute_id", object.id);
      // Keep the wallet restricted until VYPR reviews all dispute and debt records.
    } else if (type === "charge.refunded" && Number(object.amount_refunded || 0) > 0) {
      const paymentIntentId = objectId(object.payment_intent);
      if (paymentIntentId) {
        const paymentIntent = await stripeCashRequest("/v1/payment_intents/" + encodeURIComponent(paymentIntentId), stripeSecret);
        if (paymentIntent?.metadata?.vypr_flow === "wallet_deposit") {
          const { data, error } = await admin.rpc("vypr_wallet_record_dispute", {
            p_stripe_dispute_id: "refund_" + event.id,
            p_payment_intent_id: paymentIntentId,
            p_amount_cents: Number(object.amount_refunded),
            p_status: "refunded",
            p_reason: "stripe_charge_refunded",
          });
          if (error || data === false) throw new Error("Could not flag the refunded wallet deposit for review.");
        }
      }
    } else if (type.startsWith("v2.core.account")) {
      const accountId = objectId(object) || objectId(event.related_object);
      if (accountId) await syncRecipientAccount(admin, accountId, stripeSecret);
    }

    const { error: processedError } = await admin.from("vypr_cash_stripe_events")
      .update({ processed_at: new Date().toISOString(), last_error: null })
      .eq("event_id", event.id);
    if (processedError) throw new Error("Could not mark Stripe cash event as processed.");

    return NextResponse.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    await admin.from("vypr_cash_stripe_events")
      .update({ last_error: message.slice(0, 500) })
      .eq("event_id", event.id);
    console.error("VYPR cash Stripe webhook failed:", message);
    return NextResponse.json({ error: "Cash webhook processing failed; Stripe can retry the event." }, { status: 500 });
  }
}
