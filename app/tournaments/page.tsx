"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, CheckCircle2, Loader2, ShieldCheck, Trophy, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Tournament = {
  id: string;
  name: string;
  description: string | null;
  game_title: string;
  game_mode: string | null;
  participant_type: "solo" | "team";
  team_size: number | null;
  tournament_format: string;
  access_type: string;
  entry_type: string;
  prize_description: string | null;
  max_participants: number | null;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  starts_at: string | null;
  status: string;
  rules: string | null;
};

type Registration = { id: string; tournament_id: string; player_id: string | null; status: string };

const games = [
  "Call of Duty: Warzone", "Call of Duty: Modern Warfare III", "Call of Duty: Black Ops 6",
  "Call of Duty: Black Ops 7", "NBA 2K26", "Madden NFL 26", "EA SPORTS FC 26",
  "WWE 2K26", "NHL 26", "Dead by Daylight",
];

const modes: Record<string, string[]> = {
  "Call of Duty: Warzone": ["Battle Royale", "Resurgence", "Private Match"],
  "Call of Duty: Modern Warfare III": ["Team Deathmatch", "Search and Destroy", "Hardpoint", "Private Match"],
  "Call of Duty: Black Ops 6": ["Team Deathmatch", "Search and Destroy", "Hardpoint", "Gunfight"],
  "Call of Duty: Black Ops 7": ["Team Deathmatch", "Search and Destroy", "Hardpoint", "Gunfight"],
  "NBA 2K26": ["Play Now", "MyTEAM", "1v1", "2v2", "3v3", "5v5"],
  "Madden NFL 26": ["Exhibition", "Online Head-to-Head", "MUT"],
  "EA SPORTS FC 26": ["Kick Off", "Ultimate Team", "Clubs", "1v1"],
  "WWE 2K26": ["1v1", "2v2 Tag Team", "Triple Threat"],
  "NHL 26": ["Play Now", "Online Versus", "World of Chel"],
  "Dead by Daylight": ["Custom Match", "1 Killer vs 4 Survivors", "Survivor Challenge"],
};

const inputStyle: React.CSSProperties = {
  width: "100%", padding: "11px 12px", borderRadius: 8, border: "1px solid #40334f",
  background: "#090811", color: "white", marginTop: 6, boxSizing: "border-box",
};

export default function TournamentsPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "", description: "", game: games[0], mode: modes[games[0]][0],
    format: "single_elimination", max: "16", starts: "", registrationCloses: "", rules: "",
  });

  async function loadData(playerId: string) {
    setLoading(true);
    const [tournamentResult, registrationResult] = await Promise.all([
      supabase.from("tournaments")
        .select("id,name,description,game_title,game_mode,participant_type,team_size,tournament_format,access_type,entry_type,prize_description,max_participants,registration_opens_at,registration_closes_at,starts_at,status,rules")
        .neq("status", "draft")
        .order("starts_at", { ascending: true, nullsFirst: false }),
      supabase.from("tournament_registrations")
        .select("id,tournament_id,player_id,status")
        .eq("player_id", playerId),
    ]);
    if (tournamentResult.error) setNotice("Couldn't load tournaments: " + tournamentResult.error.message);
    else setTournaments((tournamentResult.data || []) as Tournament[]);
    if (registrationResult.error) setNotice("Couldn't load your registrations: " + registrationResult.error.message);
    else setRegistrations((registrationResult.data || []) as Registration[]);
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) { router.replace("/login"); return; }
      setUser(data.user);
      const { data: admin } = await supabase.rpc("is_vypr_admin");
      if (!active) return;
      setIsAdmin(admin === true);
      await loadData(data.user.id);
    }
    init();
    return () => { active = false; };
  }, [supabase, router]);

  async function register(tournament: Tournament) {
    if (!user) return;
    setBusyId(tournament.id);
    setNotice("");
    const { error } = await supabase.rpc("register_for_tournament", {
      p_tournament_id: tournament.id,
      p_team_id: null,
    });
    if (error) setNotice(error.message);
    else setNotice("You're registered! Your tournament entry is saved.");
    await loadData(user.id);
    setBusyId("");
  }

  async function createTournament(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    if (!form.name.trim() || !form.max || Number(form.max) < 2) {
      setNotice("Enter a tournament name and a capacity of at least 2 players.");
      return;
    }
    setSaving(true);
    setNotice("");
    const selectedModes = modes[form.game] || ["Custom"];
    const { error } = await supabase.from("tournaments").insert({
      name: form.name.trim(),
      slug: form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString().slice(-6),
      description: form.description.trim() || null,
      game_franchise: form.game,
      game_title: form.game,
      game_mode: form.mode,
      participant_type: "solo",
      team_size: null,
      tournament_format: form.format,
      access_type: "free",
      entry_type: "free",
      entry_fee_cents: 0,
      prize_description: null,
      max_participants: Number(form.max),
      registration_closes_at: form.registrationCloses ? new Date(form.registrationCloses).toISOString() : null,
      starts_at: form.starts ? new Date(form.starts).toISOString() : null,
      status: "open",
      rules: form.rules.trim() || null,
      created_by: user.id,
    });
    if (error) setNotice("Couldn't create tournament: " + error.message);
    else {
      setNotice("Tournament created and published. Players can now register.");
      setShowCreate(false);
      setForm({ name: "", description: "", game: games[0], mode: selectedModes[0], format: "single_elimination", max: "16", starts: "", registrationCloses: "", rules: "" });
      await loadData(user.id);
    }
    setSaving(false);
  }

  async function generateBracket(tournament: Tournament) {
    setBusyId(tournament.id);
    setNotice("");
    const { data, error } = await supabase.rpc("generate_tournament_bracket", { p_tournament_id: tournament.id });
    if (error) setNotice(error.message);
    else setNotice("Bracket created with " + data + " matches. Tournament is now in progress.");
    await loadData(user.id);
    setBusyId("");
  }

  function dateLabel(value: string | null) {
    if (!value) return "Date to be announced";
    return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
  }

  return (
    <main style={{ minHeight: "100vh", background: "#090811", color: "white", padding: "24px 16px 60px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: 1050, margin: "0 auto" }}>
        <button onClick={() => router.push("/")} style={{ background: "none", border: 0, color: "#c6a6f4", display: "flex", alignItems: "center", gap: 8, padding: "8px 0 22px" }}><ArrowLeft size={17}/> Back to VYPR dashboard</button>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div><div style={{ color: "#b58af3", letterSpacing: 3, fontSize: 11, fontWeight: 800 }}>VYPR COMPETITION</div><h1 style={{ fontSize: 36, margin: "8px 0" }}>Tournament Center</h1><p style={{ color: "#aaa2b8", marginTop: 0 }}>Find a competition, register, and track your path to the top.</p></div>
          {isAdmin && <button onClick={() => setShowCreate(!showCreate)} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", fontWeight: 800, padding: "13px 17px" }}>{showCreate ? "Close form" : "＋ Create tournament"}</button>}
        </div>

        {notice && <div role="status" style={{ background: "#211631", border: "1px solid #594077", borderRadius: 8, padding: 13, margin: "18px 0", color: "#e0cff7" }}>{notice}</div>}

        {showCreate && isAdmin && <form onSubmit={createTournament} style={{ background: "#13101d", border: "1px solid #493064", borderRadius: 14, padding: 20, margin: "22px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 }}>
          <h2 style={{ gridColumn: "1 / -1", margin: 0 }}>Create a free solo tournament</h2>
          <label style={{ fontSize: 12 }}>Tournament name<input required maxLength={80} value={form.name} onChange={e => setForm({...form,name:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12 }}>Game<select value={form.game} onChange={e => setForm({...form,game:e.target.value,mode:(modes[e.target.value] || ["Custom"])[0]})} style={inputStyle}>{games.map(g=><option key={g}>{g}</option>)}</select></label>
          <label style={{ fontSize: 12 }}>Game mode<select value={form.mode} onChange={e=>setForm({...form,mode:e.target.value})} style={inputStyle}>{(modes[form.game] || ["Custom"]).map(m=><option key={m}>{m}</option>)}</select></label>
          <label style={{ fontSize: 12 }}>Format<select value={form.format} onChange={e=>setForm({...form,format:e.target.value})} style={inputStyle}><option value="single_elimination">Single elimination</option><option value="round_robin">Round robin (bracket generation not yet supported)</option></select></label>
          <label style={{ fontSize: 12 }}>Maximum players<input required type="number" min="2" max="256" value={form.max} onChange={e=>setForm({...form,max:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12 }}>Start date and time (optional)<input type="datetime-local" value={form.starts} onChange={e=>setForm({...form,starts:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12 }}>Registration closes (optional)<input type="datetime-local" value={form.registrationCloses} onChange={e=>setForm({...form,registrationCloses:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12, gridColumn: "1 / -1" }}>Short description<textarea maxLength={1000} rows={2} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12, gridColumn: "1 / -1" }}>Rules<textarea maxLength={3000} rows={3} value={form.rules} onChange={e=>setForm({...form,rules:e.target.value})} style={inputStyle}/></label>
          <p style={{ gridColumn: "1 / -1", color: "#b9a7cb", fontSize: 11, margin: 0 }}>This first release creates free individual tournaments only. Paid entries, cash prizes, and team registration remain disabled.</p>
          <button disabled={saving} type="submit" style={{ gridColumn: "1 / -1", border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 14, fontWeight: 800 }}>{saving ? "Creating..." : "Publish tournament"}</button>
        </form>}

        {loading ? <div style={{ padding: 40, textAlign: "center", color: "#bca6d2" }}><Loader2 style={{ animation: "spin 1s linear infinite" }}/> Loading tournaments...</div> :
          tournaments.length === 0 ? <div style={{ marginTop: 28, padding: 38, textAlign: "center", border: "1px dashed #493064", borderRadius: 12, background: "#13101d" }}><Trophy size={32} color="#b58af3"/><h2>No tournaments published yet</h2><p style={{ color: "#aaa2b8" }}>When VYPR opens its next competition, it will appear here.</p></div> :
          <div style={{ display: "grid", gap: 14, marginTop: 26 }}>
            {tournaments.map(t => {
              const mine = registrations.some(r => r.tournament_id === t.id && r.status === "confirmed");
              const count = registrations.filter(r => r.tournament_id === t.id && r.status === "confirmed").length;
              const canJoin = t.status === "open" && t.entry_type === "free" && t.access_type === "free" && t.participant_type === "solo" && !mine;
              return <article key={t.id} style={{ background: "#13101d", border: "1px solid #342544", borderRadius: 13, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div><div style={{ color: "#b58af3", fontSize: 10, letterSpacing: 2, fontWeight: 800 }}>{t.game_title.toUpperCase()} {t.game_mode ? " · " + t.game_mode.toUpperCase() : ""}</div><h2 style={{ margin: "8px 0", fontSize: 23 }}>{t.name}</h2><p style={{ margin: 0, color: "#aaa2b8", fontSize: 13 }}>{t.description || "A VYPR community competition."}</p></div>
                  <span style={{ height: 28, border: "1px solid #4c3a60", borderRadius: 20, padding: "6px 10px", color: "#d8c3f1", fontSize: 10, textTransform: "uppercase" }}>{t.status.replace("_"," ")}</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 18, margin: "18px 0", color: "#c7b9d5", fontSize: 12 }}>
                  <span><CalendarDays size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>{dateLabel(t.starts_at)}</span>
                  <span><Users size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>{t.max_participants || "Open"} player capacity</span>
                  <span><Trophy size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>{t.tournament_format.replace("_"," ")}</span>
                </div>
                {t.rules && <details style={{ color: "#bcb0c9", fontSize: 12, marginBottom: 14 }}><summary style={{ cursor: "pointer" }}>Tournament rules</summary><p style={{ whiteSpace: "pre-wrap" }}>{t.rules}</p></details>}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {mine ? <span style={{ color: "#8ee0b2", fontSize: 12 }}><CheckCircle2 size={15} style={{ verticalAlign: "middle", marginRight: 5 }}/>You're registered</span> :
                    canJoin ? <button disabled={busyId === t.id} onClick={() => register(t)} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: "11px 16px", fontWeight: 800 }}>{busyId === t.id ? "Registering..." : "Register — Free"}</button> :
                    <span style={{ color: "#a99bb8", fontSize: 12 }}>{t.status === "open" ? "Registration unavailable for this tournament type" : "Registration is closed"}</span>}
                  {isAdmin && t.status === "open" && t.tournament_format === "single_elimination" && <button disabled={busyId === t.id} onClick={() => generateBracket(t)} style={{ border: "1px solid #634986", borderRadius: 8, background: "#241735", color: "#e1cff7", padding: "10px 13px" }}>{busyId === t.id ? "Working..." : "Generate bracket"}</button>}
                </div>
              </article>;
            })}
          </div>}
        <div style={{ marginTop: 34, padding: 15, borderRadius: 10, background: "#171224", color: "#a99bb8", fontSize: 11, lineHeight: 1.6 }}><ShieldCheck size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>Tournament registration is currently free and individual-only. No deposits, paid entry fees, or cash payouts are active.</div>
      </div>
    </main>
  );
}
