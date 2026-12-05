import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export const STRIPE_CONNECT_API_VERSION = "2026-11-18.endive";

export async function getCashWagerContext() {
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

  const { data, error } = await authClient.auth.getUser();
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
  if (requireEnabled && !cashWagersEnabled()) return null;
  const secret = process.env.STRIPE_CASH_SECRET_KEY || process.env.STRIPE_SECRET_KEY;
  if (!secret) return null;

  const liveEnabled = process.env.CASH_WAGERS_LIVE_ENABLED === "true";
  const isTestKey = secret.startsWith("sk_test_") || secret.startsWith("rk_test_");
  const isLiveKey = secret.startsWith("sk_live_") || secret.startsWith("rk_live_");
  if (!liveEnabled && !isTestKey) return null;
  if (liveEnabled && !isLiveKey) return null;
  return secret;
}

export async function stripeCashRequest(
  path: string,
  secret: string,
  options: { method?: "GET" | "POST"; body?: URLSearchParams; idempotencyKey?: string; v2?: boolean } = {}
) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    "Stripe-Version": STRIPE_CONNECT_API_VERSION,
  };
  if (options.body) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  const response = await fetch(`https://api.stripe.com${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body,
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
