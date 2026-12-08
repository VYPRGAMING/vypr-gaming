"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Flag, Send, ShieldCheck, Swords, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Room = { id: string; room_code: string; room_type: "pvp" | "team" | "tournament"; status: string; challenge_id: string | null; tournament_match_id: string | null };
type ChatMessage = { id: string; room_id: string; sender_id: string; message: string; created_at: string };
type RoomReport = { id: string; submitted_by: string; submitted_side: string; action: string; reported_winner_id: string | null; dispute_reason: string | null; created_at: string };
type RoomEvent = { id: string; actor_id: string | null; event_type: string; payload: Record<string, unknown>; created_at: string };

const panel: React.CSSProperties = { background: "#14101d", border: "1px solid #38294a", borderRadius: 12 };
const button: React.CSSProperties = { border: "1px solid #594077", borderRadius: 8, background: "#21172e", color: "#eadfff", padding: "10px 13px", fontWeight: 700, cursor: "pointer" };

export default function MatchRoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reports, setReports] = useState<RoomReport[]>([]);
  const [events, setEvents] = useState<RoomEvent[]>([]);
  const [draft, setDraft] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [title, setTitle] = useState("VYPR Match Room");
  const [subtitle, setSubtitle] = useState("Private competition chat");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadRoom = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { router.replace("/login"); return; }
    setUserId(auth.user.id);
    const { data: roomData, error: roomError } = await supabase.from("match_rooms")
      .select("id,room_code,room_type,status,challenge_id,tournament_match_id")
      .eq("id", params.roomId).single();
    if (roomError || !roomData) { setNotice(roomError?.message || "Match room not found."); setLoading(false); return; }
    setRoom(roomData as Room);
    const [messageResult, reportResult, eventResult] = await Promise.all([
      supabase.from("match_room_messages").select("id,room_id,sender_id,message,created_at").eq("room_id", params.roomId).order("created_at", { ascending: true }).limit(250),
      supabase.from("match_room_reports").select("id,submitted_by,submitted_side,action,reported_winner_id,dispute_reason,created_at").eq("room_id", params.roomId).order("created_at", { ascending: true }),
      supabase.from("match_room_events").select("id,actor_id,event_type,payload,created_at").eq("room_id", params.roomId).order("created_at", { ascending: true }).limit(100),
    ]);
    if (messageResult.error) setNotice(messageResult.error.message);
    else setMessages((messageResult.data || []) as ChatMessage[]);
    if (!reportResult.error) setReports((reportResult.data || []) as RoomReport[]);
    if (!eventResult.error) setEvents((eventResult.data || []) as RoomEvent[]);

    if (roomData.challenge_id) {
      const { data } = await supabase.from("private_challenges").select("game_title,game_mode,match_format,challenger_team_id,challenged_team_id").eq("id", roomData.challenge_id).single();
      if (data) {
        setTitle(data.game_title + " Match Room");
        setSubtitle([data.match_format, data.game_mode, data.challenger_team_id ? "Team vs Team" : "Player vs Player"].filter(Boolean).join(" · "));
      }
    } else if (roomData.tournament_match_id) {
      const { data: match } = await supabase.from("tournament_matches").select("tournament_id,round_number,bracket_position").eq("id", roomData.tournament_match_id).single();
      if (match) {
        const { data: tournament } = await supabase.from("tournaments").select("name,game_title,game_mode,match_type").eq("id", match.tournament_id).single();
        setTitle((tournament?.name || "Tournament") + " Match Room");
        setSubtitle([tournament?.game_title, tournament?.game_mode, "Round " + match.round_number, "Match " + match.bracket_position].filter(Boolean).join(" · "));
      }
    }
    setLoading(false);
  }, [supabase, router, params.roomId]);

  useEffect(() => { loadRoom(); }, [loadRoom]);

  useEffect(() => {
    if (!room?.id) return;
    const channel = supabase.channel("match-room-" + room.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "match_room_messages", filter: "room_id=eq." + room.id }, payload => {
        const row = payload.new as ChatMessage;
        setMessages(current => current.some(item => item.id === row.id) ? current : [...current, row]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "match_rooms", filter: "id=eq." + room.id }, () => loadRoom())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "match_room_reports", filter: "room_id=eq." + room.id }, () => loadRoom())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "match_room_events", filter: "room_id=eq." + room.id }, () => loadRoom())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [room?.id, supabase, loadRoom]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || !room || !userId) return;
    setBusy(true);
    const { data, error } = await supabase.from("match_room_messages").insert({ room_id: room.id, sender_id: userId, message: draft.trim() }).select("id,room_id,sender_id,message,created_at").single();
    if (error) setNotice(error.message);
    else { setMessages(current => current.some(item => item.id === data.id) ? current : [...current, data as ChatMessage]); setDraft(""); }
    setBusy(false);
  }

  async function reportStatus(action: "advance" | "eliminated" | "dispute") {
    if (!room) return;
    if (action === "dispute" && !disputeReason.trim()) { setNotice("Please explain what needs to be disputed."); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("submit_match_room_status", { p_room_id: room.id, p_action: action, p_dispute_reason: action === "dispute" ? disputeReason.trim() : null });
    if (error) setNotice(error.message);
    else {
      setNotice(action === "dispute" ? "Dispute submitted. VYPR admin review is required." : data?.status === "awaiting_verification" ? "Both sides have reported the same winner. The result is awaiting VYPR verification." : "Your report is saved. Waiting for the opposing side.");
      setDisputeReason("");
      await loadRoom();
    }
    setBusy(false);
  }

  const myReport = reports.find(report => report.submitted_by === userId);
  const closed = room?.status === "verified" || room?.status === "closed";
  const statusLabel = (room?.status || "loading").replaceAll("_", " ");

  return <main style={{ minHeight: "100vh", background: "#090811", color: "#f7f2ff", padding: "22px 14px 60px", fontFamily: "Arial,sans-serif" }}>
    <div style={{ maxWidth: 920, margin: "0 auto" }}>
      <button onClick={() => router.back()} style={{ ...button, display: "inline-flex", alignItems: "center", gap: 7, marginBottom: 18 }}><ArrowLeft size={15}/> Back</button>
      {loading ? <div style={{ ...panel, padding: 24 }}>Loading your match room…</div> : !room ? <div style={{ ...panel, padding: 24 }}>{notice || "This match room is unavailable."}</div> : <>
        <header style={{ ...panel, padding: 18, marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div><div style={{ color: "#b58af3", fontSize: 10, letterSpacing: 2, fontWeight: 800 }}>VYPR MATCH ROOM</div><h1 style={{ margin: "7px 0", fontSize: 27 }}>{title}</h1><div style={{ color: "#bca9d0", fontSize: 12 }}>{subtitle}</div></div>
            <div style={{ textAlign: "right" }}><div style={{ color: "#a99bb8", fontSize: 10 }}>PERMANENT ROOM ID</div><b style={{ color: "#d9c4ff", letterSpacing: 1 }}>{room.room_code}</b><div style={{ marginTop: 7, fontSize: 10, color: "#bca9d0", textTransform: "uppercase" }}>{statusLabel}</div></div>
          </div>
        </header>
        <section style={{ ...panel, padding: 16, marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}><Swords size={17} color="#c7a8ff"/><b>Match status controls</b></div>
          {room.room_type === "tournament" ? <p style={{ color: "#bca9d0", fontSize: 12, marginTop: 0 }}>Report whether you won and should advance, acknowledge elimination, or dispute the result. The bracket only changes after VYPR verification.</p> : <p style={{ color: "#bca9d0", fontSize: 12, marginTop: 0 }}>Report your result here. Reports are recorded for both sides; no result or payout is finalized by a button press.</p>}
          {myReport && <p style={{ color: "#d9c4ff", fontSize: 12 }}>Your latest report: <b>{myReport.action.replaceAll("_"," ")}</b>{myReport.dispute_reason ? " · " + myReport.dispute_reason : ""}</p>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button disabled={busy || closed || Boolean(myReport)} onClick={() => reportStatus("advance")} style={{ ...button, background: "#153c2b", borderColor: "#2e7450", color: "#a9e7bf" }}><Trophy size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>Advance</button>
            <button disabled={busy || closed || Boolean(myReport)} onClick={() => reportStatus("eliminated")} style={{ ...button, background: "#301a28", borderColor: "#75404b", color: "#efb7c1" }}>Eliminated</button>
            <button disabled={busy || closed || Boolean(myReport)} onClick={() => reportStatus("dispute")} style={{ ...button, background: "#392916", borderColor: "#80602d", color: "#f1d29c" }}><Flag size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>Dispute</button>
          </div>
          {!closed && !myReport && <div style={{ marginTop: 10 }}><textarea value={disputeReason} onChange={event => setDisputeReason(event.target.value)} rows={2} maxLength={1000} placeholder="If disputing, explain the issue here…" style={{ width: "100%", boxSizing: "border-box", background: "#090811", border: "1px solid #40334f", borderRadius: 8, padding: 10, color: "white" }}/></div>}
          <div style={{ color: "#a99bb8", fontSize: 10, marginTop: 10 }}>Advance and Eliminated submit a claim for confirmation. Disputes are routed to VYPR review. Verification is still required before a bracket advances.</div>
        </section>
        {notice && <div role="status" style={{ ...panel, padding: 12, marginBottom: 12, color: "#e0cff7" }}>{notice}</div>}
        <section style={{ ...panel, overflow: "hidden" }}>
          <div style={{ padding: 14, borderBottom: "1px solid #38294a" }}><b>Match chat</b><div style={{ color: "#a99bb8", fontSize: 10, marginTop: 4 }}>Only registered participants and VYPR admins can access this conversation.</div></div>
          <div style={{ minHeight: 320, maxHeight: "55vh", overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 9 }}>
            {messages.length ? messages.map(message => <div key={message.id} style={{ alignSelf: message.sender_id === userId ? "flex-end" : "flex-start", maxWidth: "85%", background: message.sender_id === userId ? "#4d2b75" : "#211b2b", borderRadius: 11, padding: "9px 12px" }}><div style={{ fontSize: 9, color: "#d4b7f7", marginBottom: 4 }}>{message.sender_id === userId ? "You" : "Match participant"}</div><div style={{ whiteSpace: "pre-wrap", lineHeight: 1.45, fontSize: 13 }}>{message.message}</div><small style={{ color: "#c0b0d0", display: "block", marginTop: 5 }}>{new Date(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></div>) : <p style={{ color: "#a99bb8", fontSize: 12 }}>No messages yet. Coordinate your match here.</p>}
        </div>
        <form onSubmit={sendMessage} style={{ display: "flex", gap: 8, padding: 12, borderTop: "1px solid #38294a" }}><input value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} placeholder="Message your opponent or team…" style={{ flex: 1, minWidth: 0, background: "#090811", border: "1px solid #40334f", borderRadius: 8, padding: 11, color: "white" }}/><button disabled={busy || !draft.trim()} style={{ ...button, background: "#8547e8", border: 0 }}><Send size={16}/></button></form>
        </section>
        <section style={{ ...panel, padding: 15, marginTop: 14 }}>
          <b style={{ display: "flex", alignItems: "center", gap: 7 }}><ShieldCheck size={16} color="#c7a8ff"/> Match activity</b>
          {[...events].reverse().map(event => <div key={event.id} style={{ borderTop: "1px solid #38294a", padding: "9px 0", color: "#cbbbdc", fontSize: 11 }}>{event.event_type.replaceAll("_"," ")} · {new Date(event.created_at).toLocaleString()}</div>)}
          {!events.length && <p style={{ color: "#a99bb8", fontSize: 11 }}>Status reports and verification activity will appear here.</p>}
          {reports.map(report => <div key={report.id} style={{ color: "#a99bb8", fontSize: 10, marginTop: 6 }}>Side {report.submitted_side}: {report.action}{report.dispute_reason ? " — " + report.dispute_reason : ""}</div>)}
        </section>
      </>}
    </div>
  </main>;
}
