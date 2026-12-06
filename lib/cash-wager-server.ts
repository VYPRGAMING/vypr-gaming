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

  const authorization = request?.headers.get("authorization") || "";
  const bearerToken = authorization.match(/^Bearer\\s+(.+)$/i)?.[1];
  let { data, error } = bearerToken
    ? await authClient.auth.getUser(bearerToken)
    : await authClient.auth.getUser();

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

/**
 * Connect must use the dedicated cash key only. Wallet deposits may temporarily
 * fall back to the existing subscription Stripe key so Add Funds is not taken
 * offline while the dedicated Connect key is being configured.
 */
export function getCashStripeSecret(requireEnabled = true, allowSubscriptionFallback = false) {
  const liveEnabled = process.env.CASH_WAGERS_LIVE_ENABLED === "true";
  const allowedPrefixes = liveEnabled ? ["sk_live_", "rk_live_"] : ["sk_test_", "rk_test_"];
  const cashSecret = process.env.STRIPE_CASH_SECRET_KEY;
  const subscriptionSecret = process.env.STRIPE_SECRET_KEY;

  const isAllowedKey = (value?: string) =>
    typeof value === "string" &&
    value.length > 0 &&
    allowedPrefixes.some((prefix) => value.startsWith(prefix));

  const cashKeyIsValid = isAllowedKey(cashSecret);
  const subscriptionKeyIsValid = allowSubscriptionFallback && isAllowedKey(subscriptionSecret);
  const selectedSecret: string = cashKeyIsValid ? cashSecret! : subscriptionKeyIsValid ? subscriptionSecret! : "";
  const selectedSource = cashKeyIsValid
    ? "STRIPE_CASH_SECRET_KEY"
    : subscriptionKeyIsValid
      ? "STRIPE_SECRET_KEY"
      : "none";

  console.info("[wallet-stripe-key-diagnostic]", {
    selectedSource,
    keyType: selectedSecret.startsWith("sk_") ? "secret" : selectedSecret.startsWith("rk_") ? "restricted" : "none",
    liveMode: liveEnabled,
  });

  if (requireEnabled && !cashWagersEnabled()) return null;
  if (selectedSecret) return selectedSecret;

  return resolveCashStripeSecret({
    cashWagersEnabled: cashWagersEnabled(),
    liveEnabled,
    cashSecret,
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
    const error = new Error(message) as Error & { status?: number; code?: string; type?: string; param?: string; requestId?: string; path?: string; method?: string };
    error.status = response.status;
    error.code = data?.error?.code;
    error.type = data?.error?.type;
    error.param = data?.error?.param;
    error.requestId = response.headers.get("request-id") || undefined;
    error.path = path;
    error.method = options.method || "GET";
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
