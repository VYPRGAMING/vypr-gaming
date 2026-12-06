import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { resolveCashStripeSecret } from "@/lib/cash-wager-config.mjs";

export const STRIPE_CONNECT_API_VERSION = "2026-11-18.endive";

export async function getCashWagerContext(request?: Request) {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    throw new Error("Wallet services are not configured.");
  }

  const authClient = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (values: { name: string; value: string; options: any }[]) => {
        values.forEach(({ name, value, options }) => {
          try { cookieStore.set(name, value, options); } catch {}
        });
      },
    },
  });

  // Browser sessions can be held in Supabase-managed cookies or browser storage.
  // Prefer an explicitly supplied bearer token and let Supabase verify it server-side.
  const authorization = request?.headers.get("authorization") || "";
  const bearerToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  let { data, error } = bearerToken
    ? await authClient.auth.getUser(bearerToken)
    : await authClient.auth.getUser();

  // Preserve cookie-based sessions for older clients or when no bearer token exists.
  if ((!data.user || error) && bearerToken) {
    const cookieResult = await authClient.auth.getUser();
    data = cookieResult.data;
    error = cookieResult.error;
  }
  if (error || !data.user) return null;

  const admin = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return { user: data.user, admin };
}

export function cashWagersEnabled() {
  return process.env.CASH_WAGERS_ENABLED === "true";
}

export function getCashStripeSecret(requireEnabled = true) {
  const cashSecret = process.env.STRIPE_CASH_SECRET_KEY;
  const premiumSecret = process.env.STRIPE_SECRET_KEY;
  const liveEnabled = process.env.CASH_WAGERS_LIVE_ENABLED === "true";
  const allowedPrefixes = liveEnabled ? ["sk_live_", "rk_live_"] : ["sk_test_", "rk_test_"];
  const selectedSource =
    typeof cashSecret === "string" && allowedPrefixes.some((prefix) => cashSecret.startsWith(prefix))
      ? "STRIPE_CASH_SECRET_KEY"
      : typeof premiumSecret === "string" && allowedPrefixes.some((prefix) => premiumSecret.startsWith(prefix))
        ? "STRIPE_SECRET_KEY"
        : "none";
  const selectedValue = selectedSource === "STRIPE_CASH_SECRET_KEY" ? cashSecret : selectedSource === "STRIPE_SECRET_KEY" ? premiumSecret : "";
  console.info("[wallet-stripe-key-diagnostic]", {
    selectedSource,
    keyType: typeof selectedValue === "string" && selectedValue.startsWith("sk_") ? "secret" : typeof selectedValue === "string" && selectedValue.startsWith("rk_") ? "restricted" : "none",
    liveMode: liveEnabled,
  });
  return resolveCashStripeSecret({
    cashWagersEnabled: cashWagersEnabled(),
    liveEnabled,
    cashSecret,
    premiumSecret,
    requireEnabled,
  });
}

export async function stripeCashRequest(
  path: string,
  secret: string,
  options: { method?: "GET" | "POST"; body?: URLSearchParams | Record<string, unknown>; idempotencyKey?: string; v2?: boolean } = {}
) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    "Stripe-Version": STRIPE_CONNECT_API_VERSION,
  };
  if (options.body) headers["Content-Type"] = options.v2 ? "application/json" : "application/x-www-form-urlencoded";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  const response = await fetch(`https://api.stripe.com${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? (options.v2 ? JSON.stringify(options.body) : options.body as URLSearchParams) : undefined,
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || data?.error?.code || `Stripe request failed (${response.status}).`;
    const error = new Error(message) as Error & { status?: number; code?: string };
    error.status = response.status;
    error.code = data?.error?.code;
    throw error;
  }
  return data;
}

export function getAppOrigin(requestOrigin: string) {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  try {
    return new URL(configured || requestOrigin).origin;
  } catch {
    return new URL(requestOrigin).origin;
  }
}
