/**
 * Prefer the dedicated cash Stripe API key when configured.
 * If it is absent, reuse the existing account secret key. Both are validated
 * against the configured live/test mode before any Stripe request is made.
 */
export function resolveCashStripeSecret({
  cashWagersEnabled,
  liveEnabled,
  cashSecret,
  premiumSecret,
  requireEnabled = true,
}) {
  if (requireEnabled && !cashWagersEnabled) return null;
  const secret = typeof cashSecret === "string" && cashSecret.length > 0
    ? cashSecret
    : premiumSecret;
  if (typeof secret !== "string" || secret.length === 0) return null;

  const isTestKey = secret.startsWith("sk_test_") || secret.startsWith("rk_test_");
  const isLiveKey = secret.startsWith("sk_live_") || secret.startsWith("rk_live_");

  if (!liveEnabled && !isTestKey) return null;
  if (liveEnabled && !isLiveKey) return null;
  return secret;
}
