import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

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
    try {
      const actualBuffer = Buffer.from(candidate, "hex");
      return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
    } catch {
      return false;
    }
  });
}

function asId(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof (value as {id?: unknown}).id === "string") {
    return (value as {id: string}).id;
  }
  return null;
}

async function stripeGet(path: string, secret: string) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Stripe retrieve failed: ${data?.error?.type || response.status}`);
  return data;
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!webhookSecret || !stripeSecret || !supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature") || "";
  if (!verifyStripeSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const { data: alreadyProcessed } = await admin
      .from("stripe_webhook_events")
      .select("event_id")
      .eq("event_id", event.id)
      .maybeSingle();
    if (alreadyProcessed) return NextResponse.json({ received: true, duplicate: true });

    const type = String(event.type || "");
    const object = event.data?.object || {};
    const lifecycleEvents = new Set([
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "customer.subscription.created",
      "customer.subscription.updated",
      "customer.subscription.deleted",
      "invoice.paid",
      "invoice.payment_failed",
    ]);
    const riskEvents = new Set([
      "charge.dispute.created",
      "charge.refunded",
      "radar.early_fraud_warning.created",
    ]);

    if (lifecycleEvents.has(type)) {
      let subscriptionId: string | null = null;
      if (type.startsWith("customer.subscription.")) subscriptionId = asId(object.id);
      else if (type.startsWith("checkout.session.")) subscriptionId = asId(object.subscription);
      else if (type.startsWith("invoice.")) {
        subscriptionId =
          asId(object.subscription) ||
          asId(object.parent?.subscription_details?.subscription) ||
          asId(object.lines?.data?.[0]?.parent?.subscription_item_details?.subscription);
      }

      if (subscriptionId) {
        const subscription = await stripeGet(`subscriptions/${subscriptionId}`, stripeSecret);
        const customerId = asId(subscription.customer);
        const userId =
          subscription.metadata?.supabase_user_id ||
          object.metadata?.supabase_user_id ||
          null;
        let resolvedUserId = userId;
        if (!resolvedUserId && customerId) {
          const { data: existing } = await admin
            .from("vypr_subscriptions")
            .select("user_id")
            .eq("stripe_customer_id", customerId)
            .maybeSingle();
          resolvedUserId = existing?.user_id || null;
        }
        if (!resolvedUserId || !customerId) {
          throw new Error("Could not map Stripe subscription to a VYPR player.");
        }

        const item = subscription.items?.data?.[0];
        const invoiceStatus = type.startsWith("invoice.") ? object.status || null : null;
        const row = {
          user_id: resolvedUserId,
          stripe_customer_id: customerId,
          stripe_subscription_id: subscription.id,
          stripe_price_id: item?.price?.id || null,
          status: subscription.status,
          current_period_start: subscription.current_period_start ? new Date(subscription.current_period_start * 1000).toISOString() : null,
          current_period_end: subscription.current_period_end ? new Date(subscription.current_period_end * 1000).toISOString() : null,
          trial_end: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
          cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
          canceled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000).toISOString() : null,
          latest_invoice_status: invoiceStatus,
          updated_at: new Date().toISOString(),
        };
        const { error } = await admin.from("vypr_subscriptions").upsert(row, { onConflict: "stripe_subscription_id" });
        if (error) throw new Error("Could not sync VYPR subscription record.");

        const hasPremiumAccess = ["active", "trialing"].includes(subscription.status);
        const { error: entitlementError } = await admin.from("player_entitlements").upsert({
          player_id: resolvedUserId,
          premium_active: hasPremiumAccess,
          trial_active: subscription.status === "trialing",
          subscription_status: subscription.status,
          updated_at: new Date().toISOString(),
        }, { onConflict: "player_id" });
        if (entitlementError) throw new Error("Could not sync VYPR Premium entitlement.");

        // A pending Rewards credit is attached to this Stripe customer and will reduce the next invoice.
        const { error: rewardSyncError } = await admin
          .from("vypr_reward_redemptions")
          .update({ status: "applied", applied_at: new Date().toISOString() })
          .eq("player_id", resolvedUserId)
          .eq("status", "pending_checkout");
        if (rewardSyncError) throw new Error("Could not sync the VYPR Rewards credit.");

        // Award the founding-member bonus only after the subscription becomes paid and active.
        // The database function enforces the first-20 limit and prevents duplicate awards per player.
        if (subscription.status === "active") {
          const { error: founderPromotionError } = await admin.rpc("award_founder_promotion", {
            p_player_id: resolvedUserId,
            p_stripe_event_id: event.id,
          });
          if (founderPromotionError) {
            throw new Error("Could not apply the VYPR founding-member promotion.");
          }
        }
      }
    } else if (!riskEvents.has(type)) {
      return NextResponse.json({ received: true, ignored: true });
    }

    const { error: eventError } = await admin.from("stripe_webhook_events").insert({
      event_id: event.id,
      event_type: type,
      livemode: Boolean(event.livemode),
      payload: event,
      processed_at: new Date().toISOString(),
    });
    if (eventError && eventError.code !== "23505") throw new Error("Could not record processed Stripe event.");

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Webhook processing failed; Stripe may retry this event." }, { status: 500 });
  }
}
