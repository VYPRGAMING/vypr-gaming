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
  let databaseConnected = false;
  let databaseWagersEnabled = false;
  let databaseErrorCode: string | null = null;
  let databaseErrorStatus: number | null = null;

  if (secret) {
    try {
      await stripeCashRequest("/v1/payment_intents?limit=1", secret);
      stripeApiKeyAccepted = true;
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
        .maybeSingle();
      databaseConnected = !error;
      databaseWagersEnabled = data?.enabled === true;
      if (error) {
        databaseErrorCode = error.code || "query_failed";
        databaseErrorStatus = Number(error.status || 0) || null;
        console.error("VYPR cash readiness database check failed", {
          code: databaseErrorCode,
          status: databaseErrorStatus,
        });
      } else if (!data) {
        databaseErrorCode = "settings_row_missing";
      }
    } catch (error) {
      databaseConnected = false;
      databaseErrorCode = error instanceof Error ? "client_exception" : "unknown";
      console.error("VYPR cash readiness database client failed", databaseErrorCode);
    }
  }

  const checks = {
    stripeApiKeyAccepted,
    supabaseUrlPresent: Boolean(supabaseUrl),
    serviceRoleKeyPresent: Boolean(serviceRoleKey),
    databaseConnected,
    databaseWagersEnabled,
    cashWagersEnabled: cashWagersEnabled(),
    webhookSecretPresent,
  };
  const ready = Object.values(checks).every(Boolean);

  return NextResponse.json(
    { ready, checks, databaseErrorCode, databaseErrorStatus },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
