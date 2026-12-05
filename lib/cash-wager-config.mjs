/**
 * Cash wagers must use a dedicated Stripe API key.
 * Never fall back to the Premium subscription STRIPE_SECRET_KEY.
 */
export function resolveCashStripeSecret({
  cashWagersEnabled,
  liveEnabled,
  cashSecret,
  requireEnabled = true,
}) {
  if (requireEnabled && !cashWagersEnabled) return null;
  if (typeof cashSecret !== "string" || cashSecret.length === 0) return null;

  const isTestKey = cashSecret.startsWith("sk_test_") || cashSecret.startsWith("rk_test_");
  const isLiveKey = cashSecret.startsWith("sk_live_") || cashSecret.startsWith("rk_live_");

  if (!liveEnabled && !isTestKey) return null;
  if (liveEnabled && !isLiveKey) return null;
  return cashSecret;
}
