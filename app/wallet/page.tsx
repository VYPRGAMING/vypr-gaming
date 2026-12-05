"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, LockKeyhole, Wallet as WalletIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Account = {
  available_balance_cents: number;
  held_balance_cents: number;
  kyc_status: string;
  withdrawals_enabled: boolean;
  debt_balance_cents: number;
  risk_status: string;
};
type Tx = {
  id: string;
  transaction_type: string;
  amount_cents: number;
  status: string;
  description: string;
  created_at: string;
};
type Connect = {
  account_status: string;
  transfer_capability_status: string;
};

const cardStyle: CSSProperties = {
  background: "#15111f", border: "1px solid #342544", borderRadius: 14, padding: 20,
};
const fieldStyle: CSSProperties = {
  width: "100%", boxSizing: "border-box", marginTop: 7, padding: 12,
  borderRadius: 8, border: "1px solid #49365f", background: "#090811", color: "white",
};
const buttonStyle: CSSProperties = {
  border: 0, borderRadius: 9, background: "linear-gradient(135deg,#8547e8,#a85ee8)",
  color: "white", padding: "12px 16px", fontWeight: 800, cursor: "pointer",
};

export default function WalletPage() {
  const supabase = useMemo(() => createClient(), []);
  const [account, setAccount] = useState<Account | null>(null);
  const [connect, setConnect] = useState<Connect | null>(null);
  const [tx, setTx] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [hasPendingWithdrawal, setHasPendingWithdrawal] = useState(false);
  const [notice, setNotice] = useState("");
  const [depositAmount, setDepositAmount] = useState("25");
  const [withdrawAmount, setWithdrawAmount] = useState("25");

  const refreshWallet = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      window.location.href = "/login";
      return;
    }
    const [a, t, c, pending] = await Promise.all([
      supabase.from("vypr_wallet_accounts")
        .select("available_balance_cents,held_balance_cents,kyc_status,withdrawals_enabled,debt_balance_cents,risk_status")
        .eq("user_id", auth.user.id).maybeSingle(),
      supabase.from("vypr_wallet_transactions")
        .select("id,transaction_type,amount_cents,status,description,created_at")
        .eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(30),
      supabase.from("vypr_stripe_connect_accounts")
        .select("account_status,transfer_capability_status")
        .eq("user_id", auth.user.id).maybeSingle(),
      supabase.from("vypr_wallet_transactions")
        .select("id").eq("user_id", auth.user.id)
        .eq("transaction_type", "withdrawal").eq("status", "held").limit(1),
    ]);
    if (a.error || t.error || pending.error) {
      setNotice(a.error?.message || t.error?.message || pending.error?.message || "Wallet unavailable.");
    }
    setAccount(a.data as Account | null);
    setTx((t.data || []) as Tx[]);
    setHasPendingWithdrawal((pending.data || []).length > 0);
    setConnect(c.data as Connect | null);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    let alive = true;
    (async () => {
      await refreshWallet();
      if (!alive) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get("deposit") === "success") {
        setNotice("Stripe returned you to VYPR. Your wallet updates only after the signed payment confirmation arrives.");
      } else if (params.get("deposit") === "cancelled") {
        setNotice("The deposit was cancelled. No wallet funds were added.");
      } else if (params.get("connect") === "returned") {
        setNotice("Stripe onboarding returned you to VYPR. Your payout capability will update after Stripe confirms verification.");
      }
    })();
    return () => { alive = false; };
  }, [refreshWallet]);

  const money = (value: number) => "$" + (value / 100).toFixed(2);
  const amountToCents = (value: string) => Math.round(Number(value) * 100);

  async function requestStripeUrl(path: string, body?: Record<string, unknown>) {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw new Error("Your sign-in session could not be checked. Please sign in again.");

    const headers: Record<string, string> = {};
    if (body) headers["Content-Type"] = "application/json";
    if (sessionData.session?.access_token) {
      headers.Authorization = `Bearer ${sessionData.session.access_token}`;
    }

    const response = await fetch(path, {
      method: "POST",
      headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    if (!data || typeof data !== "object") {
      throw new Error(`VYPR returned an unexpected response (HTTP ${response.status}). Refresh the page and try again.`);
    }
    if (!response.ok || typeof data.url !== "string" || !data.url) {
      throw new Error(typeof data.error === "string" ? data.error : `VYPR couldn't open Stripe (HTTP ${response.status}). Please try again.`);
    }
    return data.url as string;
  }

  async function startDeposit() {
    const amountCents = amountToCents(depositAmount);
    if (!Number.isSafeInteger(amountCents) || amountCents < 100 || amountCents > 50000) {
      setNotice("Deposits must be between $1.00 and $500.00.");
      return;
    }
    setBusy("deposit");
    setNotice("");
    try {
      const url = await requestStripeUrl("/api/wallet/deposit", {
        amountCents,
        idempotencyKey: crypto.randomUUID(),
      });
      window.location.assign(url);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't start your deposit.");
      setBusy("");
    }
  }

  async function connectStripe() {
    setBusy("connect");
    setNotice("");
    try {
      const url = await requestStripeUrl("/api/stripe/connect/onboard");
      window.location.assign(url);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't open Stripe payout setup.");
      setBusy("");
    }
  }

  async function openStripeDashboard() {
    setBusy("dashboard");
    setNotice("");
    try {
      const url = await requestStripeUrl("/api/stripe/connect/dashboard");
      window.location.assign(url);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't open Stripe Express.");
      setBusy("");
    }
  }

  async function reconcileWithdrawal() {
    setBusy("reconcile");
    setNotice("");
    try {
      const response = await fetch("/api/wallet/withdraw/reconcile", { method: "POST" });
      const data = await response.json();
      if (!response.ok && response.status !== 202) throw new Error(data.error || "Could not check the pending withdrawal.");
      setNotice(data.message || "Withdrawal reconciliation requested.");
      await refreshWallet();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not check the pending withdrawal.");
    } finally {
      setBusy("");
    }
  }

  async function withdraw() {
    const amountCents = amountToCents(withdrawAmount);
    if (!Number.isSafeInteger(amountCents) || amountCents < 100) {
      setNotice("Enter a withdrawal amount of at least $1.00.");
      return;
    }
    setBusy("withdraw");
    setNotice("");
    try {
      const response = await fetch("/api/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountCents, idempotencyKey: crypto.randomUUID() }),
      });
      const data = await response.json();
      if (!response.ok && response.status !== 202) throw new Error(data.error || "Couldn't complete your withdrawal.");
      setNotice(data.message || "Withdrawal request received.");
      await refreshWallet();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't complete your withdrawal.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#090811", color: "white", padding: "24px 16px 60px", fontFamily: "Arial,sans-serif" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <Link href="/" style={{ color: "#c7a8ff", textDecoration: "none", display: "inline-flex", gap: 8, alignItems: "center", marginBottom: 24 }}>
          <ArrowLeft size={16}/> Back to VYPR
        </Link>
        <div style={{ color: "#b58af3", letterSpacing: 3, fontSize: 11 }}>PLAYER ACCOUNT</div>
        <h1 style={{ fontSize: 40, margin: "8px 0" }}>VYPR Wallet</h1>
        <p style={{ color: "#a99bb8", lineHeight: 1.6, fontSize: 13 }}>
          Add funds to your wallet, use your available balance for private cash wagers, and withdraw eligible funds through your connected Stripe account.
        </p>
        {notice && <div role="status" style={{ background: "#21172e", border: "1px solid #61477c", borderRadius: 10, padding: 14, color: "#e1d1f1", marginTop: 14, lineHeight: 1.5 }}>{notice}</div>}

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, marginTop: 18 }}>
          <div style={cardStyle}>
            <WalletIcon color="#bd91f3"/>
            <div style={{ color: "#a99bb8", fontSize: 11, marginTop: 12 }}>AVAILABLE BALANCE</div>
            <b style={{ fontSize: 30 }}>{loading ? "—" : money(account?.available_balance_cents || 0)}</b>
          </div>
          <div style={cardStyle}>
            <LockKeyhole color="#bd91f3"/>
            <div style={{ color: "#a99bb8", fontSize: 11, marginTop: 12 }}>HELD FOR ACTIVE MATCHES / WITHDRAWALS</div>
            <b style={{ fontSize: 30 }}>{loading ? "—" : money(account?.held_balance_cents || 0)}</b>
          </div>
          <div style={cardStyle}>
            <div style={{ color: "#a99bb8", fontSize: 11 }}>PAYOUT VERIFICATION</div>
            <b style={{ fontSize: 19, textTransform: "capitalize" }}>{loading ? "—" : (account?.kyc_status || "not started").replaceAll("_", " ")}</b>
            <p style={{ color: "#a99bb8", fontSize: 11, marginBottom: 0 }}>Stripe handles identity and bank-account onboarding.</p>
          </div>
        </section>

        {Number(account?.debt_balance_cents || 0) > 0 && (
          <div style={{ ...cardStyle, marginTop: 14, borderColor: "#8d4b55", color: "#ffc5cb" }}>
            Wallet review balance: {money(account?.debt_balance_cents || 0)}. Withdrawals and cash wagering are paused pending VYPR review.
          </div>
        )}

        <section style={{ ...cardStyle, marginTop: 18 }}>
          <h2 style={{ marginTop: 0 }}>Add money</h2>
          <p style={{ color: "#a99bb8", fontSize: 12 }}>Deposits are credited only after Stripe confirms the payment. Card details are entered on Stripe's secure checkout page.</p>
          <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
            <label style={{ flex: "1 1 180px", fontSize: 12 }}>Deposit amount (USD)
              <input style={fieldStyle} type="number" min="1" max="500" step="0.01" value={depositAmount} onChange={e => setDepositAmount(e.target.value)}/>
            </label>
            <button style={buttonStyle} disabled={busy !== ""} onClick={startDeposit}>
              <ArrowDownToLine size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>{busy === "deposit" ? "Opening Stripe..." : "Add funds"}
            </button>
          </div>
          <p style={{ color: "#8f819d", fontSize: 10, marginBottom: 0 }}>Current deposit range: $1.00–$500.00 per checkout.</p>
        </section>

        <section style={{ ...cardStyle, marginTop: 14 }}>
          <h2 style={{ marginTop: 0 }}>Stripe payout account</h2>
          <p style={{ color: "#a99bb8", fontSize: 12 }}>
            Connect your account once. Stripe collects the required identity and bank details and provides an Express dashboard for payout management.
          </p>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ color: connect?.transfer_capability_status === "active" ? "#9be6b7" : "#d7c5e9", fontSize: 12 }}>
              {connect?.transfer_capability_status === "active" ? <><CheckCircle2 size={15} style={{ verticalAlign: "middle", marginRight: 5 }}/>Payout transfers enabled</> : connect ? "Stripe onboarding / verification pending" : "No Stripe payout account connected"}
            </div>
            {connect?.transfer_capability_status !== "active" && <button style={buttonStyle} disabled={busy !== ""} onClick={connectStripe}>
              {busy === "connect" ? "Opening Stripe..." : connect ? "Continue Stripe setup" : "Connect Stripe"}
            </button>}
            {connect?.transfer_capability_status === "active" && <button style={{ ...buttonStyle, background: "#2a2037", border: "1px solid #694c8b" }} disabled={busy !== ""} onClick={openStripeDashboard}>{busy === "dashboard" ? "Opening..." : "Open Stripe Express"}</button>}
          </div>
        </section>

        <section style={{ ...cardStyle, marginTop: 14 }}>
          <h2 style={{ marginTop: 0 }}>Withdraw to Stripe</h2>
          <p style={{ color: "#a99bb8", fontSize: 12 }}>
            Withdrawals transfer funds from your VYPR Wallet to your connected Stripe balance. Your bank receives the payout according to the schedule in Stripe Express; this is not an instant bank-transfer promise.
          </p>
          <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
            <label style={{ flex: "1 1 180px", fontSize: 12 }}>Withdrawal amount (USD)
              <input style={fieldStyle} type="number" min="1" step="0.01" value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)}/>
            </label>
            <button style={buttonStyle} disabled={busy !== "" || hasPendingWithdrawal || !account?.withdrawals_enabled || connect?.transfer_capability_status !== "active"} onClick={withdraw}>
              <ArrowUpFromLine size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>{busy === "withdraw" ? "Processing..." : "Withdraw funds"}
            </button>
          </div>
          {hasPendingWithdrawal && <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}><p style={{ color: "#e2cafa", fontSize: 10, margin: 0 }}>A previous withdrawal is still held for reconciliation. Do not submit another withdrawal until it is resolved.</p><button type="button" style={{ ...buttonStyle, background: "#2a2037", border: "1px solid #694c8b" }} disabled={busy !== ""} onClick={reconcileWithdrawal}>{busy === "reconcile" ? "Checking..." : "Check withdrawal status"}</button></div>}{!account?.withdrawals_enabled && <p style={{ color: "#a99bb8", fontSize: 10, marginBottom: 0 }}>Withdrawals unlock after Stripe confirms your recipient account is eligible.</p>}
        </section>

        <section style={{ ...cardStyle, marginTop: 18 }}>
          <h2 style={{ marginTop: 0 }}>Wallet activity</h2>
          {tx.length ? tx.map(item => (
            <div key={item.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, borderTop: "1px solid #342544", padding: "12px 0", fontSize: 12 }}>
              <span>
                <b>{item.description}</b>
                <small style={{ display: "block", color: "#a99bb8", marginTop: 4 }}>
                  {item.transaction_type.replaceAll("_", " ")} · {new Date(item.created_at).toLocaleString()} · {item.status}
                </small>
              </span>
              <b style={{ color: item.amount_cents >= 0 ? "#8ee0b2" : "#f0b3bd", whiteSpace: "nowrap" }}>
                {item.amount_cents >= 0 ? "+" : "−"}{money(Math.abs(item.amount_cents))}
              </b>
            </div>
          )) : <p style={{ color: "#a99bb8", fontSize: 12 }}>No wallet transactions yet.</p>}
        </section>

        <p style={{ color: "#847991", fontSize: 11, lineHeight: 1.7, marginTop: 20 }}>
          Match Points and Rewards Points are separate from cash balances. Cash wagers are capped at $50.00 per player in the first release. VYPR retains a 5% platform fee from a completed cash pot; Stripe processing fees are recorded separately and are not estimated as a fixed percentage. See the <Link href="/refund-policy" style={{ color: "#bd91f3" }}>Refund & Cancellation Policy</Link>.
        </p>
      </div>
    </main>
  );
}
