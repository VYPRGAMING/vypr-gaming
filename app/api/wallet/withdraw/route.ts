import { NextRequest, NextResponse } from "next/server";
import { cashWagersEnabled, getCashStripeSecret, getCashWagerContext, stripeCashRequest } from "@/lib/cash-wager-server";

export const runtime = "nodejs";

function capabilityIsActive(account: any) {
  return account?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === "active";
}

export async function POST(request: NextRequest) {
  try {
    if (!cashWagersEnabled()) {
      return NextResponse.json({ error: "Wallet withdrawals are not enabled yet." }, { status: 503 });
    }
    const secret = getCashStripeSecret();
    if (!secret) return NextResponse.json({ error: "Stripe test-mode payouts are not configured." }, { status: 503 });

    const context = await getCashWagerContext();
    if (!context) return NextResponse.json({ error: "Sign in to withdraw wallet funds." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const amountCents = Number(body.amountCents);
    const requestKey = String(body.idempotencyKey || "");
    if (!Number.isSafeInteger(amountCents) || amountCents < 100) {
      return NextResponse.json({ error: "Enter a withdrawal amount of at least $1.00." }, { status: 400 });
    }
    if (!/^[a-zA-Z0-9_-]{12,100}$/.test(requestKey)) {
      return NextResponse.json({ error: "Refresh the page and try again." }, { status: 400 });
    }

    const [{ data: wallet, error: walletError }, { data: connect, error: connectError }] = await Promise.all([
      context.admin.from("vypr_wallet_accounts")
        .select("available_balance_cents,held_balance_cents,kyc_status,withdrawals_enabled,debt_balance_cents,risk_status")
        .eq("user_id", context.user.id).maybeSingle(),
      context.admin.from("vypr_stripe_connect_accounts")
        .select("stripe_account_id,transfer_capability_status")
        .eq("user_id", context.user.id).maybeSingle(),
    ]);
    if (walletError || connectError) throw new Error("Could not verify your wallet and payout account.");
    if (!wallet || wallet.kyc_status !== "verified" || !wallet.withdrawals_enabled) {
      return NextResponse.json({ error: "Finish Stripe payout verification before withdrawing." }, { status: 409 });
    }
    if (wallet.risk_status !== "clear" || Number(wallet.debt_balance_cents || 0) > 0) {
      return NextResponse.json({ error: "Withdrawals are paused while your wallet is under review." }, { status: 409 });
    }
    if (!connect?.stripe_account_id) {
      return NextResponse.json({ error: "Connect your Stripe payout account first." }, { status: 409 });
    }

    const include = new URLSearchParams();
    include.append("include[]", "configuration.recipient");
    include.append("include[]", "requirements");
    const account = await stripeCashRequest(
      `/v2/core/accounts/${encodeURIComponent(connect.stripe_account_id)}?${include.toString()}`,
      secret,
      { v2: true }
    );
    if (!capabilityIsActive(account)) {
      await context.admin.from("vypr_stripe_connect_accounts").update({
        transfer_capability_status: account?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status || "pending",
        requirements: account.requirements || {},
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("user_id", context.user.id);
      return NextResponse.json({ error: "Stripe is still verifying your payout account. Try again after onboarding is complete." }, { status: 409 });
    }

    const idempotencyKey = `wallet-withdrawal:${context.user.id}:${requestKey}`;
    const { data: transactionId, error: reserveError } = await context.admin.rpc("vypr_wallet_reserve_withdrawal", {
      p_user_id: context.user.id,
      p_amount_cents: amountCents,
      p_idempotency_key: idempotencyKey,
    });
    if (reserveError || !transactionId) {
      return NextResponse.json({ error: reserveError?.message || "We couldn't reserve your withdrawal." }, { status: 409 });
    }

    const { data: tx, error: txError } = await context.admin.from("vypr_wallet_transactions")
      .select("id,amount_cents,status,provider_reference")
      .eq("id", transactionId).single();
    if (txError || !tx) throw new Error("Could not verify the reserved withdrawal.");
    if (tx.status === "posted") {
      return NextResponse.json({ success: true, message: "Your withdrawal was already sent to your connected Stripe balance." });
    }
    if (tx.status !== "held" || Math.abs(Number(tx.amount_cents)) !== amountCents) {
      return NextResponse.json({ error: "This withdrawal request has already been resolved. Start a new request if needed." }, { status: 409 });
    }

    // Recheck wallet risk after the reservation and immediately before calling Stripe.
    const { data: latestWallet, error: latestWalletError } = await context.admin.from("vypr_wallet_accounts")
      .select("kyc_status,withdrawals_enabled,risk_status,debt_balance_cents")
      .eq("user_id", context.user.id).maybeSingle();
    if (latestWalletError) throw new Error("Could not recheck wallet withdrawal eligibility.");
    if (!latestWallet || latestWallet.kyc_status !== "verified" || !latestWallet.withdrawals_enabled
      || latestWallet.risk_status !== "clear" || Number(latestWallet.debt_balance_cents || 0) > 0) {
      return NextResponse.json({ error: "Wallet withdrawals are paused pending verification or risk review. The amount remains held." }, { status: 409 });
    }

    const transferForm = new URLSearchParams();
    transferForm.set("amount", String(amountCents));
    transferForm.set("currency", "usd");
    transferForm.set("destination", connect.stripe_account_id);
    transferForm.set("transfer_group", `vypr-wallet-withdrawal-${transactionId}`);
    transferForm.set("metadata[supabase_user_id]", context.user.id);
    transferForm.set("metadata[wallet_transaction_id]", transactionId);
    transferForm.set("metadata[withdrawal_type]", "wallet_cashout");

    try {
      const transfer = await stripeCashRequest("/v1/transfers", secret, {
        method: "POST",
        body: transferForm,
        idempotencyKey: `vypr-wallet-withdrawal-${transactionId}`,
      });
      const { error: completeError } = await context.admin.rpc("vypr_wallet_complete_withdrawal", {
        p_wallet_transaction_id: transactionId,
        p_stripe_transfer_id: transfer.id,
      });
      if (completeError) {
        // Keep funds held. Retrying this same request reuses Stripe's idempotency key
        // and will return the same transfer rather than paying twice.
        console.error("Stripe transfer succeeded but wallet finalization is pending:", transactionId);
        return NextResponse.json({ pending: true, message: "Stripe received the transfer. Your wallet is reconciling the result; refresh shortly." }, { status: 202 });
      }
      return NextResponse.json({
        success: true,
        message: "Funds were transferred to your Stripe balance. Your bank payout follows the schedule shown in your Stripe Express account.",
      });
    } catch (stripeError: any) {
      const status = Number(stripeError?.status || 0);
      if (status >= 400 && status < 500 && status !== 429 && status !== 409 && stripeError?.code !== "idempotency_key_in_use") {
        await context.admin.rpc("vypr_wallet_fail_withdrawal", {
          p_wallet_transaction_id: transactionId,
          p_reason: stripeError?.code || "stripe_transfer_rejected",
        });
        return NextResponse.json({ error: "Stripe could not complete that withdrawal. Your wallet balance has been restored." }, { status: 502 });
      }
      // For timeouts/5xx, outcome is uncertain. Keep the money held until the
      // same idempotent transfer can be retried or reconciled.
      console.error("Stripe withdrawal outcome requires reconciliation:", transactionId);
      return NextResponse.json({ pending: true, message: "Your withdrawal is being reconciled. The amount remains safely held; please refresh shortly." }, { status: 202 });
    }
  } catch (error) {
    console.error("VYPR wallet withdrawal failed:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "We couldn't complete that withdrawal. Please try again." }, { status: 502 });
  }
}
