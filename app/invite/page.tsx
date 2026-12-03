"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Gift, Loader2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type InviteCode = { id: string; code: string; use_count: number; max_uses: number | null; expires_at: string | null };
type Redemption = { id: string; invited_player_id: string; inviter_player_id: string; started_at: string; expires_at: string; total_days_awarded: number; status: string };

export default function InvitePage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [invite, setInvite] = useState<InviteCode | null>(null);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [myReward, setMyReward] = useState<Redemption | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function load(playerId: string) {
    const [codeResult, redemptionResult] = await Promise.all([
      supabase.from("player_invite_codes").select("id,code,use_count,max_uses,expires_at").eq("owner_id", playerId).maybeSingle(),
      supabase.from("player_invite_redemptions").select("id,invited_player_id,inviter_player_id,started_at,expires_at,total_days_awarded,status").or("invited_player_id.eq." + playerId + ",inviter_player_id.eq." + playerId).order("created_at", { ascending: false }),
    ]);
    if (codeResult.error) setNotice("Couldn't load your invite code: " + codeResult.error.message);
    else setInvite(codeResult.data as InviteCode | null);
    if (redemptionResult.error) setNotice("Couldn't load invite activity: " + redemptionResult.error.message);
    else {
      const rows = (redemptionResult.data || []) as Redemption[];
      setRedemptions(rows.filter(row => row.inviter_player_id === playerId));
      setMyReward(rows.find(row => row.invited_player_id === playerId) || null);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) { router.replace("/login"); return; }
      setUserId(data.user.id);
      await load(data.user.id);
    }
    init();
    return () => { active = false; };
  }, [supabase, router]);

  async function redeem(event: FormEvent) {
    event.preventDefault();
    if (!codeInput.trim()) return;
    setBusy(true);
    setNotice("");
    const { data, error } = await supabase.rpc("redeem_player_invite_code", { p_code: codeInput.trim() });
    if (error) setNotice(error.message);
    else {
      setNotice("Invite accepted! Your first 200 Match Points have been added. You'll receive 200 more each day for up to 365 days.");
      setCodeInput("");
      await load(userId);
    }
    setBusy(false);
  }

  async function copyCode() {
    if (!invite?.code) return;
    try {
      await navigator.clipboard.writeText(invite.code);
      setNotice("Invite code copied. Share it with a friend.");
    } catch {
      setNotice("Your invite code is " + invite.code + ". You can select and copy it.");
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#090811", color: "white", padding: "24px 16px 60px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <button onClick={() => router.push("/")} style={{ background: "none", border: 0, color: "#c6a6f4", display: "flex", alignItems: "center", gap: 8, padding: "8px 0 22px" }}><ArrowLeft size={17}/> Back to VYPR dashboard</button>
        <div style={{ color: "#b58af3", letterSpacing: 3, fontSize: 11, fontWeight: 800 }}>VYPR COMMUNITY</div>
        <h1 style={{ fontSize: 36, margin: "8px 0" }}>Invite a Player</h1>
        <p style={{ color: "#aaa2b8", lineHeight: 1.6 }}>Bring your people into VYPR. A new player who redeems your code receives 200 Match Points every day for 365 days, starting with 200 points immediately.</p>
        {notice && <div role="status" style={{ background: "#211631", border: "1px solid #594077", borderRadius: 8, padding: 13, margin: "18px 0", color: "#e0cff7" }}>{notice}</div>}
        {loading ? <p style={{ color: "#aaa2b8" }}><Loader2 size={16}/> Loading invite details...</p> : <>
          <section style={{ background: "#13101d", border: "1px solid #493064", borderRadius: 14, padding: 20, margin: "22px 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#b58af3", fontSize: 11, letterSpacing: 2, fontWeight: 800 }}><Gift size={16}/> YOUR PERSONAL INVITE CODE</div>
            {invite ? <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
              <code style={{ fontSize: 25, letterSpacing: 4, padding: "12px 16px", borderRadius: 8, background: "#090811", border: "1px solid #40334f" }}>{invite.code}</code>
              <button onClick={copyCode} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: "12px 15px", fontWeight: 800, display: "flex", gap: 8, alignItems: "center" }}><Copy size={15}/> Copy code</button>
            </div> : <p style={{ color: "#aaa2b8" }}>Your personal invite code is being created. Refresh this page shortly.</p>}
            {invite && <p style={{ color: "#aaa2b8", fontSize: 12, marginBottom: 0 }}>Uses: {invite.use_count}{invite.max_uses ? " / " + invite.max_uses : " · No usage limit"}{invite.expires_at ? " · Expires " + new Date(invite.expires_at).toLocaleDateString() : " · No expiration set"}</p>}
          </section>
          {!myReward && <form onSubmit={redeem} style={{ background: "#13101d", border: "1px solid #493064", borderRadius: 14, padding: 20, margin: "22px 0", display: "grid", gap: 12 }}>
            <h2 style={{ margin: 0 }}>Have an invite code?</h2>
            <p style={{ color: "#aaa2b8", fontSize: 12, margin: 0 }}>Enter the code you received. Each player account can redeem one invite code, and you cannot redeem your own.</p>
            <input value={codeInput} onChange={e => setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,32))} maxLength={32} placeholder="ENTER INVITE CODE" style={{ width: "100%", boxSizing: "border-box", padding: 13, borderRadius: 8, border: "1px solid #40334f", background: "#090811", color: "white", letterSpacing: 2 }}/>
            <button disabled={busy || codeInput.trim().length < 6} type="submit" style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 14, fontWeight: 800 }}>{busy ? "Activating..." : "Redeem invite code"}</button>
          </form>}
          {myReward && <section style={{ background: "#13101d", border: "1px solid #493064", borderRadius: 14, padding: 20, margin: "22px 0" }}>
            <h2 style={{ marginTop: 0 }}>Your daily invite reward</h2>
            <p style={{ color: "#8ee0b2" }}>Invite activated · {myReward.status}</p>
            <h3 style={{ fontSize: 28, margin: "8px 0" }}>{myReward.total_days_awarded} / 365 days awarded</h3>
            <div style={{ height: 8, background: "#30233e", borderRadius: 8, overflow: "hidden" }}><div style={{ height: "100%", width: (myReward.total_days_awarded / 365 * 100) + "%", background: "#8f5be8" }}/></div>
            <p style={{ color: "#aaa2b8", fontSize: 12 }}>200 Match Points per day · Started {new Date(myReward.started_at).toLocaleDateString()} · Ends {new Date(myReward.expires_at).toLocaleDateString()}</p>
          </section>}
          <section style={{ background: "#13101d", border: "1px solid #342544", borderRadius: 14, padding: 20, margin: "22px 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}><Users size={18} color="#b58af3"/><h2 style={{ margin: 0 }}>Players who used your code</h2></div>
            {redemptions.length ? redemptions.map(row => <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 0", borderBottom: "1px solid #292033", fontSize: 12 }}><span>Invite activated {new Date(row.started_at).toLocaleDateString()}</span><b style={{ color: row.status === "active" ? "#8ee0b2" : "#aaa2b8" }}>{row.total_days_awarded}/365 days · {row.status}</b></div>) : <p style={{ color: "#aaa2b8", fontSize: 12 }}>No one has redeemed your code yet. Share it with your friends.</p>}
          </section>
        </>}
        <div style={{ marginTop: 28, padding: 14, borderRadius: 9, background: "#171224", color: "#a99bb8", fontSize: 11, lineHeight: 1.6 }}>Match Points are VYPR's internal challenge points. They are not cash, cannot be withdrawn, and are separate from VYPR Rewards Points.</div>
      </div>
    </main>
  );
}
