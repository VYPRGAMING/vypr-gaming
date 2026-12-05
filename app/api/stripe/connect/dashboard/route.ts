import { NextRequest, NextResponse } from "next/server";
import { cashWagersEnabled, getCashStripeSecret, getCashWagerContext, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

export async function POST(_request: NextRequest) {
  try {
    if (!cashWagersEnabled()) return NextResponse.json({ error: "Stripe payout access is not enabled yet." }, { status: 503 });
    const secret = getCashStripeSecret();
    if (!secret) return NextResponse.json({ error: "Stripe Connect is not configured. VYPR needs its dedicated live Stripe cash key before payout access can start." }, { status: 503 });
    const context = await getCashWagerContext(_request);
    if (!context) return NextResponse.json({ error: "Sign in to open your payout dashboard." }, { status: 401 });

    const { data: connect, error } = await context.admin.from("vypr_stripe_connect_accounts")
      .select("stripe_account_id,transfer_capability_status")
      .eq("user_id", context.user.id).maybeSingle();
    if (error || !connect?.stripe_account_id) {
      return NextResponse.json({ error: "Connect your Stripe payout account first." }, { status: 409 });
    }

    const origin = new URL(_request.url).origin;
    const linkForm = new URLSearchParams();
    linkForm.set("account", connect.stripe_account_id);
    linkForm.set("use_case[type]", "account_dashboard");
    linkForm.set("use_case[account_dashboard][refresh_url]", `${origin}/api/stripe/connect/dashboard/refresh`);
    const link = await stripeCashRequest("/v2/core/account_links", secret, {
      method: "POST",
      body: linkForm,
      v2: true,
    });
    if (!link.url) throw new Error("Stripe did not return a dashboard link.");
    return NextResponse.json({ url: link.url });
  } catch (error) {
    console.error("VYPR Stripe Express dashboard link failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "We couldn't open your Stripe dashboard. Please try again." }, { status: 502 });
  }
}
