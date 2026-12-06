/**
 * Cash wagering must use its own Stripe credential.
 * Never fall back to the subscription key: a restricted subscription key may
 * not have Connect account permissions and must not silently be used here.
 */
export function resolveCashStripeSecret({
  cashWagersEnabled,
  liveEnabled,
  cashSecret,
  requireEnabled = true,
}) {
  if (requireEnabled && !cashWagersEnabled) return null;

  const allowedPrefixes = liveEnabled
    ? ["sk_live_", "rk_live_"]
    : ["sk_test_", "rk_test_"];

  if (
    typeof cashSecret === "string" &&
    cashSecret.length > 0 &&
    allowedPrefixes.some((prefix) => cashSecret.startsWith(prefix))
  ) {
    return cashSecret;
  }

  return null;
}
