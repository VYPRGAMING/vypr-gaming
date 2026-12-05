import { NextResponse } from "next/server";
import { cashWagersEnabled, getCashStripeSecret, getCashWagerContext, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

export async function POST() {
  try {
    if (!cashWagersEnabled()) return NextResponse.json({ error: "Wallet withdrawal reconciliation is disabled." }, { status: 503 });
    const secret = getCashStripeSecret();
    if (!secret) return NextResponse.json({ error: "Stripe test-mode payouts are not configured." }, { status: 503 });
    const context = await getCashWagerContext();
    if (!context) return NextResponse.json({ error: "Sign in to check your withdrawal." }, { status: 401 });

    const { data: tx, error: txError } = await context.admin.from("vypr_wallet_transactions")
      .select("id,amount_cents,status,user_id")
      .eq("user_id", context.user.id)
      .eq("transaction_type", "withdrawal")
      .eq("status", "held")
      .maybeSingle();
    if (txError) throw new Error("Could not find your pending withdrawal.");
    if (!tx) return NextResponse.json({ success: true, message: "There is no pending withdrawal to reconcile." });

    const { data: wallet, error: walletError } = await context.admin.from("vypr_wallet_accounts")
      .select("kyc_status,withdrawals_enabled,risk_status,debt_balance_cents")
      .eq("user_id", context.user.id).maybeSingle();
    if (walletError) throw new Error("Could not verify wallet withdrawal eligibility.");
    if (!wallet || wallet.kyc_status !== "verified" || !wallet.withdrawals_enabled
      || wallet.risk_status !== "clear" || Number(wallet.debt_balance_cents || 0) > 0) {
      return NextResponse.json({ error: "Wallet withdrawals are paused pending verification or risk review. The held amount has not been released." }, { status: 409 });
    }

    const { data: connect, error: connectError } = await context.admin.from("vypr_stripe_connect_accounts")
      .select("stripe_account_id")
      .eq("user_id", context.user.id).maybeSingle();
    if (connectError || !connect?.stripe_account_id) {
      return NextResponse.json({ error: "Your Stripe payout account could not be verified." }, { status: 409 });
    }

    const include = new URLSearchParams();
    include.append("include[]", "configuration.recipient");
    const account = await stripeCashRequest(
      `/v2/core/accounts/${encodeURIComponent(connect.stripe_account_id)}?${include.toString()}`,
      secret
    );
    if (account?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status !== "active") {
      return NextResponse.json({ pending: true, message: "Stripe is still checking the recipient account. The withdrawal remains safely held." }, { status: 202 });
    }

    const amountCents = Math.abs(Number(tx.amount_cents));
    const form = new URLSearchParams();
    form.set("amount", String(amountCents));
    form.set("currency", "usd");
    form.set("destination", connect.stripe_account_id);
    form.set("transfer_group", `vypr-wallet-withdrawal-${tx.id}`);
    form.set("metadata[supabase_user_id]", context.user.id);
    form.set("metadata[wallet_transaction_id]", tx.id);
    form.set("metadata[withdrawal_type]", "wallet_cashout");

    const transfer = await stripeCashRequest("/v1/transfers", secret, {
      method: "POST",
      body: form,
      idempotencyKey: `vypr-wallet-withdrawal-${tx.id}`,
    });
    const { error: completeError } = await context.admin.rpc("vypr_wallet_complete_withdrawal", {
      p_wallet_transaction_id: tx.id,
      p_stripe_transfer_id: transfer.id,
    });
    if (completeError) {
      return NextResponse.json({ pending: true, message: "Stripe returned the transfer, but VYPR is still reconciling the wallet ledger. Keep this amount held and try again shortly." }, { status: 202 });
    }
    return NextResponse.json({ success: true, message: "Withdrawal reconciled. Funds are in your connected Stripe balance; bank payout timing follows your Stripe schedule." });
  } catch (error: any) {
    const status = Number(error?.status || 0);
    if (status >= 400 && status < 500 && status !== 429) {
      return NextResponse.json({ error: "Stripe rejected the pending transfer. Contact VYPR support before changing your wallet balance." }, { status: 409 });
    }
    return NextResponse.json({ pending: true, message: "The transfer result is still uncertain. Funds remain held; retry reconciliation later." }, { status: 202 });
  }
}
