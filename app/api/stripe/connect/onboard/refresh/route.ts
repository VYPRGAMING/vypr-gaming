import { NextRequest, NextResponse } from "next/server";
import { cashWagersEnabled, getCashStripeSecret, getCashWagerContext, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  try {
    if (!cashWagersEnabled()) return NextResponse.redirect(new URL("/wallet?connect=disabled", origin));
    const secret = getCashStripeSecret();
    if (!secret) return NextResponse.redirect(new URL("/wallet?connect=unavailable", origin));

    const context = await getCashWagerContext();
    if (!context) return NextResponse.redirect(new URL("/wallet?connect=signin", origin));

    const { data: connect, error } = await context.admin.from("vypr_stripe_connect_accounts")
      .select("stripe_account_id")
      .eq("user_id", context.user.id)
      .maybeSingle();
    if (error || !connect?.stripe_account_id) {
      return NextResponse.redirect(new URL("/wallet?connect=missing", origin));
    }

    const form = new URLSearchParams();
    form.set("account", connect.stripe_account_id);
    form.set("use_case[type]", "account_onboarding");
    form.set("use_case[account_onboarding][return_url]", `${origin}/wallet?connect=returned`);
    form.set("use_case[account_onboarding][refresh_url]", `${origin}/api/stripe/connect/onboard/refresh`);
    const link = await stripeCashRequest("/v2/core/account_links", secret, {
      method: "POST",
      body: form,
      v2: true,
    });
    if (!link.url) throw new Error("Stripe did not return a refreshed onboarding link.");
    const target = new URL(link.url);
    if (target.protocol !== "https:" || !target.hostname.endsWith("stripe.com")) {
      throw new Error("Stripe returned an unexpected onboarding URL.");
    }
    return NextResponse.redirect(target);
  } catch (error) {
    console.error("VYPR Stripe Connect onboarding refresh failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.redirect(new URL("/wallet?connect=refresh-failed", origin));
  }
}
