"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Crown, Loader2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Membership = {
  status: string;
  current_period_end: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
};

const panel: React.CSSProperties = {
  width: "100%",
  maxWidth: 500,
  padding: 22,
  border: "1px solid #38264d",
  borderRadius: 18,
  background: "linear-gradient(145deg,#171222,#0f0c17)",
  boxSizing: "border-box",
};

export default function PremiumPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        router.replace("/login");
        return;
      }
      const { data, error } = await supabase
        .from("vypr_subscriptions")
        .select("status,current_period_end,trial_end,cancel_at_period_end")
        .eq("user_id", auth.user.id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!active) return;
      if (error) setMessage("Membership status is temporarily unavailable.");
      else setMembership(data as Membership | null);
      setLoading(false);
    }
    load();
    return () => { active = false; };
  }, [supabase, router]);

  useEffect(() => {
    const state = new URLSearchParams(window.location.search).get("checkout");
    if (state === "success") setMessage("Checkout finished. Your Premium membership will appear here as soon as Stripe confirms it.");
    if (state === "cancelled") setMessage("Checkout was cancelled. You have not been charged.");
  }, []);

  async function startCheckout() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/stripe/checkout", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to start checkout.");
      window.location.assign(data.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to start checkout.");
      setBusy(false);
    }
  }

  async function manageMembership() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to open membership management.");
      window.location.assign(data.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to open membership management.");
      setBusy(false);
    }
  }

  const hasMembership = membership && ["trialing", "active", "past_due", "unpaid"].includes(membership.status);

  return (
    <main style={{ minHeight: "100vh", background: "#090811", color: "#f7f3ff", padding: "20px 14px", fontFamily: "Arial,sans-serif" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <button onClick={() => router.push("/")} style={{ border: 0, background: "transparent", color: "#c5a5ff", display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: 24 }}>
          <ArrowLeft size={17} /> Back to VYPR
        </button>
        <section style={{ ...panel, margin: "0 auto" }}>
          <div style={{ color: "#bb8cff", fontSize: 12, fontWeight: 800, letterSpacing: 4 }}>VYPR GAMING</div>
          <h1 style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 30, margin: "8px 0" }}><Crown color="#bb8cff" /> Premium</h1>
          <p style={{ color: "#bdb4ca", lineHeight: 1.45, margin: "6px 0 12px" }}>Unlock the VYPR Premium membership and take your competitive gaming experience further.</p>
          <div style={{ margin: "14px 0", padding: 16, borderRadius: 14, background: "#0b0911", border: "1px solid #342344" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <strong style={{ fontSize: 36 }}>$5.99</strong><span style={{ color: "#aaa0b9" }}>/ month</span>
            </div>
            <p style={{ color: "#c2b8d0", marginBottom: 0 }}>7-day free trial. A payment method is collected at signup. Your first $5.99 subscription payment is due after the trial, then monthly until cancelled.</p>
          </div>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 16px", display: "grid", gap: 8, color: "#e5deef" }}>
            {["Premium membership access","Secure hosted checkout through Stripe","Self-service billing and cancellation"].map((item) => <li key={item} style={{ display: "flex", gap: 10, alignItems: "center" }}><CheckCircle2 size={17} color="#a879ff" />{item}</li>)}
          </ul>
          {loading ? <p><Loader2 size={16} /> Checking membership...</p> : (
            <div>
              {hasMembership ? (
                <>
                  <p style={{ color: "#c7a9ff" }}><ShieldCheck size={17} style={{ verticalAlign: "middle" }} /> Membership status: <b>{membership.status}</b></p>
                  {membership.trial_end && membership.status === "trialing" && <p style={{ color: "#bdb4ca" }}>Trial ends: {new Date(membership.trial_end).toLocaleDateString()}</p>}
                  {membership.current_period_end && <p style={{ color: "#bdb4ca" }}>Current period ends: {new Date(membership.current_period_end).toLocaleDateString()}</p>}
                  {membership.cancel_at_period_end && <p style={{ color: "#e9c98d" }}>Your membership is set to cancel at the end of this billing period.</p>}
                </>
              ) : (
                <p style={{ color: "#bdb4ca", lineHeight: 1.5 }}>You don't have an active Premium membership on this account yet.</p>
              )}
              <button disabled={busy} onClick={manageMembership} style={{ ...primaryButton, marginBottom: 10, background: "linear-gradient(90deg,#443653,#66517f)" }}>{busy ? "PLEASE WAIT..." : "MANAGE SUBSCRIPTION"}</button>
              {!hasMembership && <button disabled={busy} onClick={startCheckout} style={primaryButton}>{busy ? "CONNECTING TO STRIPE..." : "START 7-DAY FREE TRIAL"}</button>}
            </div>
          )}
          {message && <p role="status" style={{ color: "#c9a9ff", lineHeight: 1.5, marginTop: 18 }}>{message}</p>}
          <p style={{ color: "#82798f", fontSize: 11, lineHeight: 1.4, marginTop: 14 }}>Payments are processed securely by Stripe. Premium subscription billing is separate from Match Points. No real-money player wagers, escrow, deposits, or player payouts are enabled.</p>
        </section>
      </div>
    </main>
  );
}

const primaryButton: React.CSSProperties = {
  width: "100%",
  border: 0,
  borderRadius: 10,
  padding: 12,
  background: "linear-gradient(90deg,#7943d7,#a45bf1)",
  color: "#fff",
  fontWeight: 800,
  letterSpacing: 1,
  cursor: "pointer",
};
