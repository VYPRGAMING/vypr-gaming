/**
 * Prefer a dedicated cash Stripe key when it matches the configured mode.
 * If it is missing or belongs to the other mode, safely try the existing
 * account key. Never send a test key to live mode or a live key to test mode.
 */
export function resolveCashStripeSecret({
  cashWagersEnabled,
  liveEnabled,
  cashSecret,
  premiumSecret,
  requireEnabled = true,
}) {
  if (requireEnabled && !cashWagersEnabled) return null;

  const allowedPrefixes = liveEnabled
    ? ["sk_live_", "rk_live_"]
    : ["sk_test_", "rk_test_"];

  for (const candidate of [cashSecret, premiumSecret]) {
    if (
      typeof candidate === "string" &&
      candidate.length > 0 &&
      allowedPrefixes.some((prefix) => candidate.startsWith(prefix))
    ) {
      return candidate;
    }
  }

  return null;
}
