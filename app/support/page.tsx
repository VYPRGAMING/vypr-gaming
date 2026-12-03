"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleHelp, Loader2, Send, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Ticket = {
  id: string;
  player_id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  admin_response: string | null;
  created_at: string;
};

const field: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", padding: 12, marginTop: 6,
  borderRadius: 8, border: "1px solid #40334f", background: "#090811",
  color: "white", fontSize: 14,
};

export default function SupportPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [category, setCategory] = useState("general");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [responses, setResponses] = useState<Record<string, string>>({});

  async function loadTickets(playerId: string, admin: boolean) {
    setLoading(true);
    let query = supabase.from("vypr_support_tickets")
      .select("id,player_id,category,subject,message,status,admin_response,created_at")
      .order("created_at", { ascending: false }).limit(admin ? 100 : 30);
    if (!admin) query = query.eq("player_id", playerId);
    const { data, error } = await query;
    if (error) setNotice("Couldn't load support requests: " + error.message);
    else setTickets((data || []) as Ticket[]);
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) { router.replace("/login"); return; }
      setUser(data.user);
      const { data: adminResult } = await supabase.rpc("is_vypr_admin");
      if (!active) return;
      const admin = adminResult === true;
      setIsAdmin(admin);
      await loadTickets(data.user.id, admin);
    }
    init();
    return () => { active = false; };
  }, [supabase, router]);

  async function submitTicket(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setNotice("");
    const { error } = await supabase.from("vypr_support_tickets").insert({
      player_id: user.id, category, subject: subject.trim(), message: message.trim(),
    });
    if (error) setNotice("Couldn't send your support request: " + error.message);
    else {
      setNotice("Your support request has been sent. You can follow its status below.");
      setSubject("");
      setMessage("");
      await loadTickets(user.id, isAdmin);
    }
    setSaving(false);
  }

  async function updateTicket(ticketId: string, status: string) {
    setBusyId(ticketId);
    setNotice("");
    const { error } = await supabase.from("vypr_support_tickets").update({
      status,
      admin_response: responses[ticketId]?.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq("id", ticketId);
    if (error) setNotice("Couldn't update ticket: " + error.message);
    else {
      setNotice("Support ticket updated.");
      if (user) await loadTickets(user.id, isAdmin);
    }
    setBusyId("");
  }

  const statusColor = (status: string) => status === "resolved" || status === "closed" ? "#8ee0b2" : status === "in_progress" ? "#d7b6ff" : "#e6c27a";

  return (
    <main style={{ minHeight: "100vh", background: "#090811", color: "white", padding: "24px 16px 60px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <button onClick={() => router.push("/")} style={{ background: "none", border: 0, color: "#c6a6f4", display: "flex", alignItems: "center", gap: 8, padding: "8px 0 22px" }}><ArrowLeft size={17}/> Back to VYPR dashboard</button>
        <div style={{ color: "#b58af3", letterSpacing: 3, fontSize: 11, fontWeight: 800 }}>VYPR PLAYER CARE</div>
        <h1 style={{ fontSize: 36, margin: "8px 0" }}>Help & Support</h1>
        <p style={{ color: "#aaa2b8", lineHeight: 1.6 }}>Send a request to the VYPR team and track its status here. Please don't include passwords, payment-card numbers, or other sensitive information.</p>
        {notice && <div role="status" style={{ background: "#211631", border: "1px solid #594077", borderRadius: 8, padding: 13, margin: "18px 0", color: "#e0cff7" }}>{notice}</div>}
        {!isAdmin && <form onSubmit={submitTicket} style={{ background: "#13101d", border: "1px solid #493064", borderRadius: 14, padding: 20, margin: "22px 0", display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0 }}>Contact support</h2>
          <label style={{ fontSize: 12 }}>What do you need help with?
            <select value={category} onChange={e => setCategory(e.target.value)} style={field}>
              <option value="general">General question</option><option value="account">Account or login</option>
              <option value="billing">Premium billing</option><option value="challenge">Private challenge</option>
              <option value="tournament">Tournament</option><option value="team">Team</option><option value="bug">Report a bug</option>
            </select>
          </label>
          <label style={{ fontSize: 12 }}>Subject<input required minLength={4} maxLength={120} value={subject} onChange={e => setSubject(e.target.value)} style={field}/></label>
          <label style={{ fontSize: 12 }}>Tell us what happened<textarea required minLength={10} maxLength={5000} rows={6} value={message} onChange={e => setMessage(e.target.value)} style={field}/></label>
          <button disabled={saving} type="submit" style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 14, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>{saving ? <Loader2 size={16}/> : <Send size={16}/>} {saving ? "Sending..." : "Send support request"}</button>
        </form>}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 30 }}><CircleHelp size={18} color="#b58af3"/><h2 style={{ margin: 0 }}>{isAdmin ? "All player support requests" : "Your support requests"}</h2></div>
        {loading ? <p style={{ color: "#aaa2b8" }}>Loading support requests...</p> : tickets.length === 0 ? <div style={{ marginTop: 16, padding: 28, textAlign: "center", border: "1px dashed #493064", borderRadius: 12, color: "#aaa2b8" }}>No support requests yet.</div> :
          <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
            {tickets.map(ticket => <article key={ticket.id} style={{ background: "#13101d", border: "1px solid #342544", borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div><div style={{ color: "#b58af3", fontSize: 10, letterSpacing: 2, textTransform: "uppercase" }}>{ticket.category.replace("_"," ")}</div><h3 style={{ margin: "6px 0" }}>{ticket.subject}</h3></div>
                <span style={{ color: statusColor(ticket.status), fontSize: 11, textTransform: "uppercase" }}>{ticket.status.replaceAll("_"," ")}</span>
              </div>
              {isAdmin && <p style={{ color: "#8f7ba2", fontSize: 10 }}>Player ID: {ticket.player_id}</p>}
              <p style={{ color: "#c8bfd2", fontSize: 13, whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{ticket.message}</p>
              {ticket.admin_response && <div style={{ background: "#211631", borderRadius: 8, padding: 12, color: "#e0cff7", fontSize: 12, whiteSpace: "pre-wrap" }}><b>VYPR response</b><p style={{ marginBottom: 0 }}>{ticket.admin_response}</p></div>}
              <small style={{ color: "#8f7ba2" }}>{new Date(ticket.created_at).toLocaleString()}</small>
              {isAdmin && <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
                <textarea rows={2} maxLength={3000} placeholder="Write a response for the player (optional)" value={responses[ticket.id] ?? ticket.admin_response ?? ""} onChange={e => setResponses(current => ({...current,[ticket.id]:e.target.value}))} style={field}/>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {["in_progress","waiting_on_player","resolved","closed"].map(status => <button key={status} disabled={busyId === ticket.id} onClick={() => updateTicket(ticket.id,status)} style={{ border: "1px solid #634986", borderRadius: 7, background: "#241735", color: "#e1cff7", padding: "8px 10px", fontSize: 11 }}>{busyId === ticket.id ? "Saving..." : status.replaceAll("_"," ")}</button>)}
                </div>
              </div>}
            </article>)}
          </div>}
        <div style={{ marginTop: 30, padding: 14, borderRadius: 9, background: "#171224", color: "#a99bb8", fontSize: 11, lineHeight: 1.6 }}><ShieldCheck size={14} style={{ verticalAlign: "middle", marginRight: 6 }}/>Support requests are private to the submitting player and VYPR administrators.</div>
      </div>
    </main>
  );
}
