import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { cashWagersEnabled, getCashStripeSecret, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const secret = getCashStripeSecret();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const webhookSecretPresent = Boolean(process.env.STRIPE_CASH_WEBHOOK_SECRET);

  let stripeApiKeyAccepted = false;
  let stripeChargesEnabled = false;
  let stripeTransfersEnabled = false;
  let databaseConnected = false;
  let databaseWagersEnabled = false;

  if (secret) {
    try {
      const account = await stripeCashRequest("/v1/account", secret);
      stripeApiKeyAccepted = Boolean(account?.id);
      stripeChargesEnabled = account?.charges_enabled === true;
      stripeTransfersEnabled = account?.capabilities?.transfers === "active";
    } catch {
      stripeApiKeyAccepted = false;
    }
  }

  if (supabaseUrl && serviceRoleKey) {
    try {
      const admin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await admin
        .from("vypr_cash_wager_settings")
        .select("enabled")
        .eq("singleton", true)
        .single();
      databaseConnected = !error;
      databaseWagersEnabled = data?.enabled === true;
    } catch {
      databaseConnected = false;
    }
  }

  const checks = {
    stripeApiKeyAccepted,
    stripeChargesEnabled,
    stripeTransfersEnabled,
    databaseConnected,
    databaseWagersEnabled,
    cashWagersEnabled: cashWagersEnabled(),
    webhookSecretPresent,
  };
  const ready = Object.values(checks).every(Boolean);

  return NextResponse.json(
    { ready, checks },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
