"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Team = { id: string; name: string; tag: string | null; description: string | null; captain_id: string; is_recruiting: boolean; created_at: string };
type Membership = { id: string; team_id: string; player_id: string; role: string; status: string; joined_at: string };
type Profile = { id: string; username: string | null; display_name: string | null };

const fieldStyle: React.CSSProperties = { width: "100%", boxSizing: "border-box", marginTop: 6, padding: 11, borderRadius: 8, border: "1px solid #40334f", background: "#090811", color: "white" };

export default function TeamsPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", tag: "", description: "", recruiting: true });

  async function load(playerId: string) {
    setLoading(true);
    const [teamResult, membershipResult] = await Promise.all([
      supabase.from("teams").select("id,name,tag,description,captain_id,is_recruiting,created_at").order("created_at", { ascending: false }),
      supabase.from("team_members").select("id,team_id,player_id,role,status,joined_at"),
    ]);
    if (teamResult.error) setNotice("Couldn't load teams: " + teamResult.error.message);
    else setTeams((teamResult.data || []) as Team[]);
    if (membershipResult.error) setNotice("Couldn't load team memberships: " + membershipResult.error.message);
    else {
      const rows = (membershipResult.data || []) as Membership[];
      setMemberships(rows);
      const ids = Array.from(new Set(rows.map(row => row.player_id)));
      if (ids.length) {
        const { data } = await supabase.from("profiles").select("id,username,display_name").in("id", ids);
        const names: Record<string, string> = {};
        (data || []).forEach((profile: Profile) => { names[profile.id] = profile.display_name || profile.username || "VYPR Player"; });
        setProfiles(names);
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    async function init() {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      if (error || !data.user) { router.replace("/login"); return; }
      setUser(data.user);
      await load(data.user.id);
    }
    init();
    return () => { active = false; };
  }, [supabase, router]);

  async function createTeam(event: FormEvent) {
    event.preventDefault();
    setBusy("create");
    const { error } = await supabase.rpc("create_vypr_team", {
      p_name: form.name.trim(),
      p_tag: form.tag.trim(),
      p_description: form.description.trim() || null,
      p_is_recruiting: form.recruiting,
    });
    if (error) setNotice(error.message);
    else {
      setNotice("Your team is created. You're its captain.");
      setShowCreate(false);
      setForm({ name: "", tag: "", description: "", recruiting: true });
      if (user) await load(user.id);
    }
    setBusy("");
  }

  async function joinTeam(team: Team) {
    setBusy(team.id);
    const { error } = await supabase.rpc("request_to_join_team", { p_team_id: team.id });
    if (error) setNotice(error.message);
    else setNotice("Join request sent. The team captain must approve it.");
    if (user) await load(user.id);
    setBusy("");
  }

  async function respond(membership: Membership, approve: boolean) {
    setBusy(membership.id);
    const { error } = await supabase.rpc("respond_to_team_request", { p_membership_id: membership.id, p_approve: approve });
    if (error) setNotice(error.message);
    else setNotice(approve ? "Player added to your team." : "Join request declined.");
    if (user) await load(user.id);
    setBusy("");
  }

  async function leave(team: Team) {
    if (!window.confirm("Leave this team?")) return;
    setBusy(team.id);
    const { error } = await supabase.rpc("leave_vypr_team", { p_team_id: team.id });
    if (error) setNotice(error.message);
    else setNotice("You left the team.");
    if (user) await load(user.id);
    setBusy("");
  }

  const ownMembership = (teamId: string) => memberships.find(m => m.team_id === teamId && m.player_id === user?.id && m.status !== "removed");
  const activeTeam = memberships.find(m => m.player_id === user?.id && m.status === "active");
  const captainTeamIds = new Set(teams.filter(t => t.captain_id === user?.id).map(t => t.id));

  return (
    <main style={{ minHeight: "100vh", background: "#090811", color: "white", padding: "24px 16px 60px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ maxWidth: 1050, margin: "0 auto" }}>
        <button onClick={() => router.push("/")} style={{ background: "none", border: 0, color: "#c6a6f4", display: "flex", alignItems: "center", gap: 8, padding: "8px 0 22px" }}><ArrowLeft size={17}/> Back to VYPR dashboard</button>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div><div style={{ color: "#b58af3", letterSpacing: 3, fontSize: 11, fontWeight: 800 }}>FIND YOUR SQUAD</div><h1 style={{ fontSize: 36, margin: "8px 0" }}>VYPR Teams</h1><p style={{ color: "#aaa2b8", marginTop: 0 }}>Build a roster, recruit players, and compete together.</p></div>
          <button onClick={() => setShowCreate(!showCreate)} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", fontWeight: 800, padding: "13px 17px" }}>{showCreate ? "Close form" : "＋ Create a team"}</button>
        </div>
        {notice && <div role="status" style={{ background: "#211631", border: "1px solid #594077", borderRadius: 8, padding: 13, margin: "18px 0", color: "#e0cff7" }}>{notice}</div>}
        {showCreate && <form onSubmit={createTeam} style={{ background: "#13101d", border: "1px solid #493064", borderRadius: 14, padding: 20, margin: "22px 0", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 14 }}>
          <h2 style={{ gridColumn: "1 / -1", margin: 0 }}>Create your team</h2>
          <label style={{ fontSize: 12 }}>Team name<input required minLength={3} maxLength={40} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} style={fieldStyle}/></label>
          <label style={{ fontSize: 12 }}>Team tag (2–8 letters/numbers)<input required minLength={2} maxLength={8} value={form.tag} onChange={e=>setForm({...form,tag:e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"")})} style={fieldStyle}/></label>
          <label style={{ fontSize: 12, gridColumn: "1 / -1" }}>Description<input maxLength={500} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Games, play style, region, requirements..." style={fieldStyle}/></label>
          <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 8 }}><input type="checkbox" checked={form.recruiting} onChange={e=>setForm({...form,recruiting:e.target.checked})}/> Accept join requests</label>
          <button disabled={busy==="create"} type="submit" style={{ gridColumn: "1 / -1", border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 14, fontWeight: 800 }}>{busy==="create" ? "Creating..." : "Create team"}</button>
        </form>}
        {activeTeam && <div style={{ border: "1px solid #3f684f", background: "#14251d", borderRadius: 10, padding: 14, margin: "20px 0", color: "#a7e5bc", fontSize: 12 }}><CheckCircle2 size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>You're currently on a team. You can only have one active team membership at a time.</div>}
        {loading ? <p style={{ color: "#bca6d2", padding: 30 }}>Loading teams...</p> : teams.length === 0 ? <div style={{ marginTop: 28, padding: 38, textAlign: "center", border: "1px dashed #493064", borderRadius: 12, background: "#13101d" }}><Users size={32} color="#b58af3"/><h2>No teams yet</h2><p style={{ color: "#aaa2b8" }}>Create the first VYPR team and start recruiting.</p></div> :
          <div style={{ display: "grid", gap: 14, marginTop: 24 }}>
            {teams.map(team => {
              const membership = ownMembership(team.id);
              const activeMembers = memberships.filter(m => m.team_id === team.id && m.status === "active");
              const requests = memberships.filter(m => m.team_id === team.id && m.status === "pending" && team.captain_id === user?.id);
              const isCaptain = team.captain_id === user?.id;
              const canRequest = !membership && !activeTeam && team.is_recruiting;
              return <article key={team.id} style={{ background: "#13101d", border: "1px solid #342544", borderRadius: 13, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div><div style={{ color: "#b58af3", fontSize: 10, letterSpacing: 2, fontWeight: 800 }}>[{team.tag || "VYPR"}] · {team.is_recruiting ? "RECRUITING" : "NOT RECRUITING"}</div><h2 style={{ margin: "8px 0", fontSize: 23 }}>{team.name}</h2><p style={{ color: "#aaa2b8", margin: 0, fontSize: 13 }}>{team.description || "A VYPR competitive team."}</p><p style={{ color: "#bca9d0", fontSize: 11 }}>Captain: {profiles[team.captain_id] || "VYPR Captain"}</p></div>
                  {isCaptain && <span style={{ color: "#d9c4ff", fontSize: 10, border: "1px solid #624887", borderRadius: 20, padding: "7px 10px", height: 28 }}>YOUR TEAM</span>}
                </div>
                {activeMembers.length > 0 && <div style={{ margin: "12px 0", color: "#c7b9d5", fontSize: 11 }}>Roster: {activeMembers.map(m => profiles[m.player_id] || "VYPR Player").join(" · ")}</div>}
                {membership?.status === "pending" && <p style={{ color: "#e8ca91", fontSize: 12 }}>Your join request is waiting for captain approval.</p>}
                {membership?.status === "active" && !isCaptain && <button disabled={busy===team.id} onClick={()=>leave(team)} style={{ background: "#241735", border: "1px solid #634986", borderRadius: 8, color: "#e1cff7", padding: "9px 12px" }}>{busy===team.id ? "Please wait..." : "Leave team"}</button>}
                {canRequest && <button disabled={busy===team.id} onClick={()=>joinTeam(team)} style={{ background: "#8547e8", border: 0, borderRadius: 8, color: "white", padding: "10px 14px", fontWeight: 800 }}>{busy===team.id ? "Sending..." : "Request to join"}</button>}
                {isCaptain && requests.length > 0 && <div style={{ borderTop: "1px solid #342544", marginTop: 16, paddingTop: 12 }}><b style={{ fontSize: 12 }}>Join requests ({requests.length})</b>{requests.map(request=><div key={request.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "9px 0", fontSize: 12 }}><span>{profiles[request.player_id] || "New player"}</span><div style={{ display: "flex", gap: 7 }}><button disabled={busy===request.id} onClick={()=>respond(request,true)} style={{ background: "#1e4a32", color: "#a9e7bf", border: "1px solid #376b4d", borderRadius: 7, padding: "7px 10px" }}>Approve</button><button disabled={busy===request.id} onClick={()=>respond(request,false)} style={{ background: "#321a25", color: "#efb7c1", border: "1px solid #75404b", borderRadius: 7, padding: "7px 10px" }}>Decline</button></div></div>)}</div>}
              </article>;
            })}
          </div>}
        <div style={{ marginTop: 30, padding: 15, borderRadius: 10, background: "#171224", color: "#a99bb8", fontSize: 11, lineHeight: 1.6 }}><ShieldCheck size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>Team creation, join requests, captain approvals, and leaving a team are active. Team-versus-team challenges and tournament roster entry are still being finished.</div>
      </div>
    </main>
  );
}
