"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { findVerificationCase, uploadMatchVerificationEvidence } from "@/lib/match-verification";
import { openMatchRoom } from "@/lib/match-rooms";

type Team = { id: string; name: string; tag: string | null; description: string | null; captain_id: string; is_recruiting: boolean; created_at: string };
type Membership = { id: string; team_id: string; player_id: string; role: string; status: string; joined_at: string };
type Profile = { id: string; username: string | null; display_name: string | null };
type TeamChallenge = { id: string; challenger_id: string; challenged_player_id: string | null; challenger_team_id: string | null; challenged_team_id: string | null; game_title: string; game_mode: string | null; status: string; wager_points: number; wager_type: string; cash_wager_cents: number; match_format: string; created_at: string };
type TeamChallengeReport = { id: string; challenge_id: string; submitted_by: string; submitted_side: string; reported_winner: string; reported_score: string | null; evidence_url: string | null; notes: string | null };

const fieldStyle: React.CSSProperties = { width: "100%", boxSizing: "border-box", marginTop: 6, padding: 11, borderRadius: 8, border: "1px solid #40334f", background: "#090811", color: "white" };

export default function TeamsPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [teamChallenges, setTeamChallenges] = useState<TeamChallenge[]>([]);
  const [challengeReports, setChallengeReports] = useState<Record<string, TeamChallengeReport[]>>({});
  const [teamChallengeForm, setTeamChallengeForm] = useState({ challengerTeamId: "", challengedTeamId: "", gameTitle: "Call of Duty: Black Ops 7", gameMode: "Search and Destroy", rules: "", wagerType: "free" as "free" | "match_points" | "cash", wagerPoints: "0", cashWager: "" });
  const [cashWagersEnabled, setCashWagersEnabled] = useState(false);
  const [teamChallengeBusy, setTeamChallengeBusy] = useState("");
  const [reportDrafts, setReportDrafts] = useState<Record<string, { winner: "challenger" | "challenged"; score: string; evidence: string; notes: string }>>({});
  const [reportFiles, setReportFiles] = useState<Record<string, File | null>>({});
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
    const challengeResult = await supabase.from("private_challenges")
      .select("id,challenger_id,challenged_player_id,challenger_team_id,challenged_team_id,game_title,game_mode,match_format,status,wager_points,wager_type,cash_wager_cents,created_at")
      .not("challenger_team_id", "is", null)
      .order("created_at", { ascending: false });
    if (challengeResult.error) setNotice("Couldn't load team challenges: " + challengeResult.error.message);
    else {
      const challengeRows = (challengeResult.data || []) as TeamChallenge[];
      setTeamChallenges(challengeRows);
      if (challengeRows.length) {
        const reportResult = await supabase.from("challenge_reports")
          .select("id,challenge_id,submitted_by,submitted_side,reported_winner,reported_score,evidence_url,notes")
          .in("challenge_id", challengeRows.map(row => row.id));
        if (reportResult.error) setNotice("Couldn't load team challenge reports: " + reportResult.error.message);
        else {
          const grouped: Record<string, TeamChallengeReport[]> = {};
          ((reportResult.data || []) as TeamChallengeReport[]).forEach(report => { (grouped[report.challenge_id] ||= []).push(report); });
          setChallengeReports(grouped);
        }
      } else setChallengeReports({});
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
      const { data: cashEnabled } = await supabase.rpc("get_cash_wagers_enabled");
      if (active) setCashWagersEnabled(cashEnabled === true);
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

  async function createTeamChallenge(event: FormEvent) {
    event.preventDefault();
    const challengerTeamId = teamChallengeForm.challengerTeamId || teams.find(team => team.captain_id === user?.id)?.id || "";
    if (!challengerTeamId || !teamChallengeForm.challengedTeamId) { setNotice("Choose your team and an opposing team."); return; }
    setTeamChallengeBusy("create");
    let error: { message: string } | null = null;
    if (teamChallengeForm.wagerType === "cash") {
      const dollars = Number(teamChallengeForm.cashWager);
      if (!Number.isFinite(dollars) || dollars < 0.01 || dollars > 50) {
        setNotice("Enter a cash stake between $0.01 and $50.00 per player.");
        setTeamChallengeBusy("");
        return;
      }
      const result = await supabase.rpc("create_cash_vypr_team_challenge", {
        p_challenger_team_id: challengerTeamId,
        p_challenged_team_id: teamChallengeForm.challengedTeamId,
        p_game_title: teamChallengeForm.gameTitle,
        p_game_mode: teamChallengeForm.gameMode || null,
        p_rules: teamChallengeForm.rules.trim() || null,
        p_cash_wager_cents: Math.round(dollars * 100),
      });
      error = result.error;
    } else {
      const result = await supabase.rpc("create_vypr_team_challenge", {
        p_challenger_team_id: challengerTeamId,
        p_challenged_team_id: teamChallengeForm.challengedTeamId,
        p_game_title: teamChallengeForm.gameTitle,
        p_game_mode: teamChallengeForm.gameMode || null,
        p_rules: teamChallengeForm.rules.trim() || null,
        p_wager_points: teamChallengeForm.wagerType === "match_points" ? Number(teamChallengeForm.wagerPoints || 0) : 0,
      });
      error = result.error;
    }
    setTeamChallengeBusy("");
    if (error) setNotice("Couldn't send team challenge: " + error.message);
    else setNotice(teamChallengeForm.wagerType === "cash"
      ? "Team cash challenge sent. Every player on the opposing roster must have enough VYPR Wallet funds to accept."
      : "Team challenge sent. The opposing captain can accept it from the Teams page.");
    if (user) await load(user.id);
  }

  async function respondToTeamChallenge(challenge: TeamChallenge, accept: boolean) {
    setTeamChallengeBusy(challenge.id);
    const rpcName = challenge.wager_type === "cash"
      ? (accept ? "accept_cash_private_challenge" : "decline_cash_private_challenge")
      : (accept ? "accept_private_challenge" : "decline_private_challenge");
    const { error } = await supabase.rpc(rpcName, { p_challenge_id: challenge.id });
    setTeamChallengeBusy("");
    if (error) setNotice("Couldn't " + (accept ? "accept" : "decline") + " team challenge: " + error.message);
    else setNotice(accept ? "Team challenge accepted. Play the match, then both captains report the result here." : "Team challenge declined.");
    if (user) await load(user.id);
  }

  async function reportTeamChallenge(challenge: TeamChallenge) {
    if (!user) return;
    const draft = reportDrafts[challenge.id] || { winner: "challenger" as const, score: "", evidence: "", notes: "" };
    setTeamChallengeBusy(challenge.id);
    const { data: reportStatus, error } = await supabase.rpc("submit_challenge_result", {
      p_challenge_id: challenge.id,
      p_winner: draft.winner,
      p_score: draft.score.trim() || null,
      p_evidence_url: draft.evidence.trim() || null,
      p_notes: draft.notes.trim() || null,
    });
    if (error) {
      setNotice("Couldn't submit team result: " + error.message);
      setTeamChallengeBusy("");
      return;
    }
    let uploadNotice = "";
    const evidenceFile = reportFiles[challenge.id];
    if (evidenceFile) {
      const verificationCase = await findVerificationCase(supabase, "challenge_id", challenge.id);
      if (!verificationCase.id) uploadNotice = " Evidence upload could not start: " + (verificationCase.error || "verification case not found") + ".";
      else {
        const upload = await uploadMatchVerificationEvidence(supabase, user.id, verificationCase.id, evidenceFile);
        uploadNotice = upload.error ? " Evidence upload failed: " + upload.error : " Evidence file uploaded privately.";
      }
    }
    const { data: reports, error: reportError } = await supabase.from("challenge_reports")
      .select("id,challenge_id,submitted_by,submitted_side,reported_winner,reported_score,evidence_url,notes")
      .eq("challenge_id", challenge.id);
    if (!reportError && reports?.length === 2 && new Set(reports.map((row: any) => row.reported_winner)).size === 1) {
      setNotice("Both captains reported the same result. Match evidence is awaiting VYPR verification; no Match Points or cash settlement will happen automatically." + uploadNotice);
    } else if (reportStatus === "Conflicting reports. Administrator review required.") setNotice("The captains reported different results. This challenge has been sent to VYPR admin review." + uploadNotice);
    else setNotice("Result submitted. Waiting for the opposing captain to report." + uploadNotice);
    setReportFiles(current=>({...current,[challenge.id]:null}));
    setTeamChallengeBusy("");
    await load(user.id);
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
        <section style={{ marginTop: 28, padding: 20, borderRadius: 14, background: "#13101d", border: "1px solid #493064" }}>
          <div style={{ color: "#b58af3", fontSize: 10, letterSpacing: 2, fontWeight: 800 }}>TEAM COMPETITION</div>
          <h2 style={{ margin: "7px 0" }}>Team-versus-team challenges</h2>
          <p style={{ color: "#aaa2b8", fontSize: 12, marginTop: 0 }}>Captains can challenge another VYPR team. Both captains confirm the result; disputed reports go to VYPR admin review. Match Points and cash stakes are funded by every active player on both teams. Cash winnings are split evenly across the winning roster after VYPR's 5% fee.</p>
          {teams.some(team => team.captain_id === user?.id) ? <form onSubmit={createTeamChallenge} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, marginBottom: 18 }}>
            <label style={{ fontSize: 11 }}>Your team<select required value={teamChallengeForm.challengerTeamId || teams.find(team => team.captain_id === user?.id)?.id || ""} onChange={e=>setTeamChallengeForm(current=>({...current,challengerTeamId:e.target.value,challengedTeamId:""}))} style={fieldStyle}>{teams.filter(team=>team.captain_id===user?.id).map(team=><option key={team.id} value={team.id}>[{team.tag || "TEAM"}] {team.name}</option>)}</select></label>
            <label style={{ fontSize: 11 }}>Opposing team<select required value={teamChallengeForm.challengedTeamId} onChange={e=>setTeamChallengeForm(current=>({...current,challengedTeamId:e.target.value}))} style={fieldStyle}><option value="">Choose opponent</option>{teams.filter(team=>team.id!==(teamChallengeForm.challengerTeamId || teams.find(item=>item.captain_id===user?.id)?.id)).map(team=><option key={team.id} value={team.id}>[{team.tag || "TEAM"}] {team.name}</option>)}</select></label>
            <label style={{ fontSize: 11 }}>Game<input required maxLength={100} value={teamChallengeForm.gameTitle} onChange={e=>setTeamChallengeForm(current=>({...current,gameTitle:e.target.value}))} style={fieldStyle}/></label>
            <label style={{ fontSize: 11 }}>Game mode<input maxLength={100} value={teamChallengeForm.gameMode} onChange={e=>setTeamChallengeForm(current=>({...current,gameMode:e.target.value}))} style={fieldStyle}/></label>
            <label style={{ fontSize: 11 }}>Wager type<select value={teamChallengeForm.wagerType} onChange={e=>setTeamChallengeForm(current=>({...current,wagerType:e.target.value as "free"|"match_points"|"cash"}))} style={fieldStyle}><option value="free">Free match</option><option value="match_points">Match Points</option>{cashWagersEnabled && <option value="cash">Cash (VYPR Wallet)</option>}</select></label>
            {teamChallengeForm.wagerType === "match_points" && <label style={{ fontSize: 11 }}>Match Points wager per player<input type="number" min={1} max={100000} step={1} value={teamChallengeForm.wagerPoints} onChange={e=>setTeamChallengeForm(current=>({...current,wagerPoints:e.target.value}))} style={fieldStyle}/><span style={{ color: "#a99bb8", display: "block", marginTop: 5 }}>Every active player on both teams stakes this amount.</span></label>}
            {teamChallengeForm.wagerType === "cash" && <label style={{ fontSize: 11 }}>Cash stake per player (USD)<input type="number" min="0.01" max="50" step="0.01" required value={teamChallengeForm.cashWager} onChange={e=>setTeamChallengeForm(current=>({...current,cashWager:e.target.value}))} style={fieldStyle}/><span style={{ color: "#a99bb8", display: "block", marginTop: 5 }}>Each player funds their own stake from VYPR Wallet. Max $50 per player; both teams must have equal active roster sizes.</span></label>}
            <label style={{ fontSize: 11, gridColumn: "1 / -1" }}>Rules / match details<textarea rows={2} maxLength={1000} value={teamChallengeForm.rules} onChange={e=>setTeamChallengeForm(current=>({...current,rules:e.target.value}))} style={fieldStyle}/></label>
            <button disabled={teamChallengeBusy==="create" || teams.filter(team=>team.id!==(teamChallengeForm.challengerTeamId || teams.find(item=>item.captain_id===user?.id)?.id)).length===0} type="submit" style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 13, fontWeight: 800 }}>{teamChallengeBusy==="create" ? "Sending..." : "Send team challenge"}</button>
          </form> : <p style={{ color: "#aaa2b8", fontSize: 12 }}>Create a team and become its captain to send team challenges.</p>}
          {teamChallenges.length === 0 ? <p style={{ color: "#aaa2b8", fontSize: 12 }}>No team challenges yet. Challenge another squad to start one.</p> : <div style={{ display: "grid", gap: 12 }}>
            {teamChallenges.map(challenge => {
              const challengerTeam = teams.find(team=>team.id===challenge.challenger_team_id);
              const challengedTeam = teams.find(team=>team.id===challenge.challenged_team_id);
              const reports = challengeReports[challenge.id] || [];
              const mySide = challenge.challenger_team_id && memberships.some(m=>m.team_id===challenge.challenger_team_id && m.player_id===user?.id && m.status==="active") ? "challenger" : challenge.challenged_team_id && memberships.some(m=>m.team_id===challenge.challenged_team_id && m.player_id===user?.id && m.status==="active") ? "challenged" : null;
              const isMyCaptain = teams.some(team=>team.captain_id===user?.id && (team.id===challenge.challenger_team_id || team.id===challenge.challenged_team_id));
              const myReport = mySide ? reports.some(report=>report.submitted_side===mySide) : false;
              const draft = reportDrafts[challenge.id] || { winner: "challenger" as const, score: "", evidence: "", notes: "" };
              return <article key={challenge.id} style={{ border: "1px solid #3b2c4d", borderRadius: 10, padding: 14, background: "#0d0a14" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><div><b>{challengerTeam?.name || "Challenger team"} vs {challengedTeam?.name || "Opponent team"}</b><div style={{ color: "#bca9d0", fontSize: 11, marginTop: 5 }}>{challenge.game_title}{challenge.game_mode ? " · "+challenge.game_mode : ""}{challenge.wager_type==="match_points" ? " · "+challenge.wager_points.toLocaleString()+" Match Points per player" : challenge.wager_type==="cash" ? " · $"+(Number(challenge.cash_wager_cents || 0)/100).toFixed(2)+" cash per player" : " · Free match"}</div></div><span style={{ color: "#d9c4ff", fontSize: 10, textTransform: "uppercase" }}>{challenge.status.replaceAll("_"," ")}</span></div>\n                {["accepted","scheduled","in_progress","awaiting_confirmation","awaiting_verification","disputed","completed"].includes(challenge.status) && mySide && <button onClick={async()=>{try{await openMatchRoom(supabase,router,{challengeId:challenge.id});}catch(error:any){setNotice(error.message||"Could not open the team match room.");}}} style={{marginTop:10,border:"1px solid #8547e8",borderRadius:8,background:"#2a1b3d",color:"#eadfff",padding:"8px 11px",fontWeight:800}}>Open Team Match Room</button>}
                {challenge.status==="pending" && challenge.challenged_player_id===user?.id && <div style={{ display: "flex", gap: 8, marginTop: 12 }}><button disabled={teamChallengeBusy===challenge.id} onClick={()=>respondToTeamChallenge(challenge,true)} style={{ background: "#1e4a32", color: "#a9e7bf", border: "1px solid #376b4d", borderRadius: 7, padding: "8px 12px" }}>Accept challenge</button><button disabled={teamChallengeBusy===challenge.id} onClick={()=>respondToTeamChallenge(challenge,false)} style={{ background: "#321a25", color: "#efb7c1", border: "1px solid #75404b", borderRadius: 7, padding: "8px 12px" }}>Decline</button></div>}
                {reports.map(report=><div key={report.id} style={{ color: "#bca9d0", fontSize: 11, marginTop: 8 }}>Result from {report.submitted_side} captain: {report.reported_winner} won{report.reported_score ? " · "+report.reported_score : ""}</div>)}
                {isMyCaptain && mySide && ["accepted","scheduled","in_progress","awaiting_confirmation"].includes(challenge.status) && !myReport && <div style={{ borderTop: "1px solid #342544", marginTop: 12, paddingTop: 12, display: "grid", gap: 8 }}>
                  <label style={{ fontSize: 11 }}>Reported winner<select value={draft.winner} onChange={e=>setReportDrafts(current=>({...current,[challenge.id]:{...draft,winner:e.target.value as "challenger"|"challenged"}}))} style={fieldStyle}><option value="challenger">{challengerTeam?.name || "Challenger team"}</option><option value="challenged">{challengedTeam?.name || "Opponent team"}</option></select></label>
                  <label style={{ fontSize: 11 }}>Score (optional)<input value={draft.score} onChange={e=>setReportDrafts(current=>({...current,[challenge.id]:{...draft,score:e.target.value}}))} style={fieldStyle}/></label>
                  <label style={{ fontSize: 11 }}>Evidence link (optional)<input value={draft.evidence} onChange={e=>setReportDrafts(current=>({...current,[challenge.id]:{...draft,evidence:e.target.value}}))} style={fieldStyle}/></label>\n                  <label style={{fontSize:11}}>Upload screenshot, replay ZIP, or match video<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,application/zip,application/octet-stream,.replay" onChange={e=>setReportFiles(current=>({...current,[challenge.id]:e.target.files?.[0]||null}))} style={fieldStyle}/><span style={{display:"block",fontSize:10,color:"#a99bb8",marginTop:4}}>Private upload · 50 MB max</span></label>
                  <label style={{ fontSize: 11 }}>Notes (optional)<textarea rows={2} value={draft.notes} onChange={e=>setReportDrafts(current=>({...current,[challenge.id]:{...draft,notes:e.target.value}}))} style={fieldStyle}/></label>
                  <button disabled={teamChallengeBusy===challenge.id} onClick={()=>reportTeamChallenge(challenge)} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 11, fontWeight: 800 }}>{teamChallengeBusy===challenge.id ? "Submitting..." : "Submit team result"}</button>
                </div>}
                {isMyCaptain && mySide && ["accepted","scheduled","in_progress","awaiting_confirmation"].includes(challenge.status) && myReport && <p style={{ color: "#a9e7bf", fontSize: 11, marginBottom: 0 }}>Your captain result is submitted. Waiting for the opposing captain.</p>}
              </article>;
            })}
          </div>}
          <button onClick={()=>router.push("/tournaments")} style={{ marginTop: 16, background: "#241735", border: "1px solid #634986", borderRadius: 8, color: "#e1cff7", padding: "10px 13px" }}>Open Tournament Center & team roster registration</button>
        </section>
        <div style={{ marginTop: 18, padding: 15, borderRadius: 10, background: "#171224", color: "#a99bb8", fontSize: 11, lineHeight: 1.6 }}><ShieldCheck size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>Team creation, join requests, captain approvals, team-versus-team challenges with Match Points or wallet-funded cash wagers, equal winner-pool splits, result confirmation, and tournament roster registration are supported. Cash wagers remain subject to VYPR's admin and server-side rollout controls.</div>
      </div>
    </main>
  );
}
