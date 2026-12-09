"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, CheckCircle2, Loader2, ShieldCheck, Trophy, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getChallengeRuleDetails } from "@/lib/challenge-rules";
import { findVerificationCase, uploadMatchVerificationEvidence } from "@/lib/match-verification";
import { openMatchRoom } from "@/lib/match-rooms";

type Tournament = {
  id: string;
  name: string;
  description: string | null;
  game_title: string;
  game_mode: string | null;
  match_type: string;
  participant_type: "solo" | "team";
  team_size: number | null;
  tournament_format: string;
  access_type: string;
  entry_type: string;
  entry_fee_points: number;
  entry_fee_cents: number;
  prize_description: string | null;
  max_participants: number | null;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  starts_at: string | null;
  status: string;
  rules: string | null;
  sponsorship_mode: "none" | "fixed" | "match";
  sponsor_currency: "points" | "cash";
  sponsor_points: number;
  sponsor_cash_cents: number;
  sponsor_match_percent: number;
  sponsor_cap_cents: number | null;
  sponsor_cap_points: number | null;
};

type Registration = { id: string; tournament_id: string; player_id: string | null; team_id: string | null; status: string };
type TournamentMatch = { id: string; tournament_id: string; round_number: number; bracket_position: number; participant_one_id: string | null; participant_two_id: string | null; winner_registration_id: string | null; status: string; next_match_id: string | null };
type MatchReport = { id: string; match_id: string; submitted_by: string; submitted_side: number; reported_winner_id: string; score_one: string | null; score_two: string | null; evidence_path: string | null };
type CaptainTeam = { id: string; name: string; tag: string | null };

const games = [
  "Call of Duty: Warzone", "Call of Duty: Modern Warfare III", "Call of Duty: Black Ops 6",
  "Call of Duty: Black Ops 7", "Fortnite", "Apex Legends", "NBA 2K26", "Madden NFL 26", "EA SPORTS FC 26",
  "WWE 2K26", "NHL 26", "Dead by Daylight", "Tom Clancy's Rainbow Six Siege", "Counter-Strike 2",
];

const modes: Record<string, string[]> = {
  "Call of Duty: Warzone": ["Battle Royale", "Resurgence", "Private Match"],
  "Call of Duty: Modern Warfare III": ["Team Deathmatch", "Domination", "Search and Destroy", "Hardpoint", "Kill Confirmed", "Private Match"],
  "Call of Duty: Black Ops 6": ["Team Deathmatch", "Domination", "Search and Destroy", "Hardpoint", "Kill Confirmed", "Gunfight", "Private Match"],
  "Call of Duty: Black Ops 7": ["Team Deathmatch", "Domination", "Search and Destroy", "Hardpoint", "Kill Confirmed", "Gunfight", "Private Match"],
  "Fortnite": ["Battle Royale", "Zero Build", "Ranked", "Reload", "Creative"],
  "Apex Legends": ["Battle Royale", "Ranked", "Unranked", "Mixtape", "Private Match"],
  "NBA 2K26": ["Play Now", "Blacktop", "MyTEAM", "MyPLAYER", "1v1", "2v2", "3v3", "5v5"],
  "Madden NFL 26": ["Exhibition", "Online Head-to-Head", "MUT", "Franchise"],
  "EA SPORTS FC 26": ["Kick Off", "Ultimate Team", "Clubs", "1v1"],
  "WWE 2K26": ["1v1", "2v2 Tag Team"],
  "NHL 26": ["Play Now", "Online Versus", "HUT", "World of Chel", "1v1", "3v3", "6v6"],
  "Dead by Daylight": ["1v1 Killer"],
  "Tom Clancy's Rainbow Six Siege": ["Ranked", "Unranked", "Standard", "Quick Match", "Team Deathmatch", "Custom Match"],
  "Counter-Strike 2": ["Premier", "Competitive", "Casual", "Deathmatch", "Wingman", "Arms Race", "Custom Match"],
};

const matchTypes: Record<string, string[]> = {
  "Call of Duty: Warzone": ["Duos (1v1 competition)", "Quads (2v2 competition)"],
  "Call of Duty: Modern Warfare III": ["1v1", "2v2", "3v3", "4v4", "5v5", "6v6"],
  "Call of Duty: Black Ops 6": ["1v1", "2v2", "3v3", "4v4", "5v5", "6v6"],
  "Call of Duty: Black Ops 7": ["1v1", "2v2", "3v3", "4v4", "5v5", "6v6"],
  "Fortnite": ["Solo", "Duos", "Trios", "Squads", "1v1", "2v2", "3v3", "4v4"],
  "Apex Legends": ["Solo", "Duos", "Trios", "1v1", "2v2", "3v3"],
  "NBA 2K26": ["1v1", "2v2", "3v3", "5v5"],
  "Madden NFL 26": ["1v1"],
  "EA SPORTS FC 26": ["1v1", "2v2"],
  "WWE 2K26": ["1v1", "2v2 Tag Team"],
  "NHL 26": ["1v1", "3v3", "6v6"],
  "Dead by Daylight": ["1v1"],
  "Tom Clancy's Rainbow Six Siege": ["1v1", "2v2", "3v3", "4v4", "5v5"],
  "Counter-Strike 2": ["1v1", "2v2", "3v3", "5v5"],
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
  const [paidRegistrationIds, setPaidRegistrationIds] = useState<string[]>([]);
  const [poolTotals, setPoolTotals] = useState<Record<string,{points:number;cash:number}>>({});
  const [sponsorFundingTotals, setSponsorFundingTotals] = useState<Record<string,number>>({});
  const [sponsorFundingDrafts, setSponsorFundingDrafts] = useState<Record<string,{amount:string;reference:string}>>({});
  const [captainTeams, setCaptainTeams] = useState<CaptainTeam[]>([]);
  const [hasActiveTeamMembership, setHasActiveTeamMembership] = useState(false);
  const [selectedTeamByTournament, setSelectedTeamByTournament] = useState<Record<string, string>>({});
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [matchReports, setMatchReports] = useState<MatchReport[]>([]);
  const [reportingMatch, setReportingMatch] = useState("");
  const [reportWinnerId, setReportWinnerId] = useState("");
  const [reportScoreOne, setReportScoreOne] = useState("");
  const [reportScoreTwo, setReportScoreTwo] = useState("");
  const [reportEvidence, setReportEvidence] = useState("");
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "", description: "", game: games[0], mode: "Resurgence", matchType: matchTypes[games[0]][0],
    participantType: "solo" as "solo" | "team", teamSize: "5",
    format: "single_elimination", max: "16", starts: "", registrationCloses: "", rules: "",
    entryCurrency: "free" as "free" | "points" | "cash", entryFee: "0",
    sponsorshipMode: "none" as "none" | "fixed" | "match", sponsorCurrency: "points" as "points" | "cash", sponsorAmount: "0", sponsorMatchPercent: "100", sponsorCap: "0",
  });

  async function loadData(playerId: string) {
    setLoading(true);
    const [tournamentResult, playerRegistrationResult, teamMembershipResult, captainTeamResult] = await Promise.all([
      supabase.from("tournaments")
        .select("id,name,description,game_title,game_mode,match_type,participant_type,team_size,tournament_format,access_type,entry_type,entry_fee_points,entry_fee_cents,prize_description,max_participants,registration_opens_at,registration_closes_at,starts_at,status,rules,sponsorship_mode,sponsor_currency,sponsor_points,sponsor_cash_cents,sponsor_match_percent,sponsor_cap_cents,sponsor_cap_points")
        .neq("status", "draft")
        .order("starts_at", { ascending: true, nullsFirst: false }),
      supabase.from("tournament_registrations")
        .select("id,tournament_id,player_id,team_id,status")
        .eq("player_id", playerId),
      supabase.from("team_members").select("team_id").eq("player_id", playerId).eq("status", "active"),
      supabase.from("teams").select("id,name,tag").eq("captain_id", playerId).order("created_at", { ascending: false }),
    ]);
    if (tournamentResult.error) setNotice("Couldn't load tournaments: " + tournamentResult.error.message);
    const tournamentRows = (tournamentResult.data || []) as Tournament[];
    setTournaments(tournamentRows);
    if (playerRegistrationResult.error) setNotice("Couldn't load your registrations: " + playerRegistrationResult.error.message);
    setCaptainTeams((captainTeamResult.data || []) as CaptainTeam[]);
    const teamIds = (teamMembershipResult.data || []).map((row: any) => row.team_id);
    setHasActiveTeamMembership(teamIds.length > 0);
    const teamRegistrationResult = teamIds.length
      ? await supabase.from("tournament_registrations").select("id,tournament_id,player_id,team_id,status").in("team_id", teamIds)
      : { data: [], error: null };
    const ownRegistrations = [...(playerRegistrationResult.data || []), ...(teamRegistrationResult.data || [])] as Registration[];
    setRegistrations(ownRegistrations);
    const paymentResult = await supabase.from("tournament_entry_payments").select("registration_id").eq("player_id", playerId).eq("status", "funded");
    setPaidRegistrationIds((paymentResult.data || []).map((payment: any) => payment.registration_id));
    if (tournamentRows.length) {
      const poolResult = await supabase.rpc("get_tournament_prize_pools", { p_tournament_ids: tournamentRows.map(t => t.id) });
      const totals: Record<string,{points:number;cash:number}> = {};
      for (const pool of poolResult.data || []) totals[pool.tournament_id] = { points: Number(pool.points_pool)||0, cash: Number(pool.cash_pool_cents)||0 };
      setPoolTotals(totals);
      const fundingResult = await supabase.from("tournament_sponsorship_cash_funds").select("tournament_id,amount_cents").in("tournament_id", tournamentRows.map(t => t.id));
      const fundingTotals: Record<string,number> = {};
      for (const item of fundingResult.data || []) fundingTotals[item.tournament_id] = (fundingTotals[item.tournament_id] || 0) + (item.amount_cents || 0);
      setSponsorFundingTotals(fundingTotals);
    } else { setPoolTotals({}); setSponsorFundingTotals({}); }
    if (tournamentRows.length) {
      const matchResult = await supabase.from("tournament_matches")
        .select("id,tournament_id,round_number,bracket_position,participant_one_id,participant_two_id,winner_registration_id,status,next_match_id")
        .in("tournament_id", tournamentRows.map(t => t.id))
        .order("round_number", { ascending: true })
        .order("bracket_position", { ascending: true });
      if (matchResult.error) setNotice("Couldn't load tournament brackets: " + matchResult.error.message);
      const matchRows = (matchResult.data || []) as TournamentMatch[];
      setMatches(matchRows);
      if (matchRows.length) {
        const reportResult = await supabase.from("tournament_match_reports")
          .select("id,match_id,submitted_by,submitted_side,reported_winner_id,score_one,score_two,evidence_path")
          .in("match_id", matchRows.map(m => m.id));
        if (reportResult.error) setNotice("Couldn't load tournament reports: " + reportResult.error.message);
        setMatchReports((reportResult.data || []) as MatchReport[]);
      } else setMatchReports([]);
    } else { setMatches([]); setMatchReports([]); }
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

  async function register(tournament: Tournament, teamId: string | null = null) {
    if (!user) return;
    setBusyId(tournament.id);
    setNotice("");
    const { error } = await supabase.rpc("register_for_tournament", {
      p_tournament_id: tournament.id,
      p_team_id: teamId,
    });
    if (error) setNotice(error.message);
    else setNotice(tournament.participant_type === "team" && !teamId ? (tournament.entry_type === "free" ? "Solo signup received! VYPR is assembling your team. Your spot is confirmed when the roster is full." : "Solo signup received! VYPR is assembling your team. Each player can pay once the roster is full.") : tournament.entry_type === "free" ? (tournament.participant_type === "team" ? "Your team is registered." : "You're registered!") : (tournament.participant_type === "team" ? "Team registration created. Every roster member must pay their own entry fee." : "Registration created. Complete your entry payment to confirm your spot."));
    await loadData(user.id);
    setBusyId("");
  }

  async function submitMatchReport(event: FormEvent, match: TournamentMatch, ownRegistrationId: string) {
    event.preventDefault();
    if (!user) return;
    const otherRegistrationId = match.participant_one_id === ownRegistrationId ? match.participant_two_id : match.participant_one_id;
    if (!otherRegistrationId || !reportWinnerId) { setNotice("Both participants must be assigned before reporting."); return; }
    setBusyId(match.id);
    setNotice("");
    const { data, error } = await supabase.rpc("submit_tournament_result", {
      p_match_id: match.id,
      p_winner_registration_id: reportWinnerId,
      p_score_one: reportScoreOne.trim() || null,
      p_score_two: reportScoreTwo.trim() || null,
      p_evidence_path: reportEvidence.trim() || null,
    });
    if (error) setNotice(error.message);
    else {
      let evidenceNotice = "";
      if (reportFile) {
        const verificationCase = await findVerificationCase(supabase, "tournament_match_id", match.id);
        if (verificationCase.error || !verificationCase.id) {
          evidenceNotice = " The result was saved, but the evidence case could not be loaded: " + (verificationCase.error || "case not found") + ".";
        } else {
          const upload = await uploadMatchVerificationEvidence(supabase, user.id, verificationCase.id, reportFile);
          evidenceNotice = upload.error ? " The result was saved, but the file upload failed: " + upload.error : " Your evidence file was uploaded for verification.";
        }
      }
      const statusMessage = data === "awaiting_confirmation"
        ? "Your result was submitted. Waiting for the other side to report."
        : data === "awaiting_verification"
          ? "Both sides submitted matching reports. The result is awaiting VYPR evidence verification; the bracket has not advanced."
          : data === "disputed"
            ? "The reports conflict. This match has been sent to VYPR admin review."
            : "Your result was submitted and is awaiting review.";
      setNotice(statusMessage + evidenceNotice);
      setReportingMatch("");
      setReportScoreOne(""); setReportScoreTwo(""); setReportEvidence("");
      setReportFile(null);
      await loadData(user.id);
    }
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
    const effectiveMode = form.game === "Call of Duty: Warzone" && /duos|quads/i.test(form.matchType) ? "Resurgence" : form.mode;
    const selectedRules = getChallengeRuleDetails(form.game, effectiveMode, form.matchType);
    const rulesSnapshot = [
      selectedRules.summary,
      "MATCH SETUP: " + selectedRules.setup,
      "SCORING: " + selectedRules.scoring,
      "HOW TO WIN: " + selectedRules.winCondition,
      "HOW TO LOSE / DISQUALIFICATION: " + selectedRules.lossCondition,
      "VERIFICATION: " + selectedRules.verification,
      form.rules.trim() ? "ADDITIONAL TOURNAMENT NOTES: " + form.rules.trim() : "",
    ].filter(Boolean).join("\n\n");
    const { error } = await supabase.from("tournaments").insert({
      name: form.name.trim(),
      slug: form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString().slice(-6),
      description: form.description.trim() || null,
      game_franchise: form.game,
      game_title: form.game,
      game_mode: effectiveMode,
      match_type: form.matchType,
      participant_type: form.participantType,
      team_size: form.participantType === "team" ? Number(form.teamSize) : null,
      tournament_format: form.format,
      access_type: "free",
      entry_type: form.entryCurrency,
      entry_fee_cents: form.entryCurrency === "cash" ? Math.round((Number(form.entryFee) || 0) * 100) : 0,
      entry_fee_points: form.entryCurrency === "points" ? Number(form.entryFee) || 0 : 0,
      prize_description: form.sponsorshipMode === "none" ? null : (form.sponsorshipMode === "fixed" ? `VYPR-sponsored: ${form.sponsorCurrency === "cash" ? "$" + (Number(form.sponsorAmount) || 0).toFixed(2) : (Number(form.sponsorAmount) || 0).toLocaleString() + " Match Points"}` : `VYPR-sponsored: ${form.sponsorMatchPercent}% match, capped at ${form.sponsorCurrency === "cash" ? "$" + (Number(form.sponsorCap) || 0).toFixed(2) : (Number(form.sponsorCap) || 0).toLocaleString() + " Match Points"}`),
      sponsorship_mode: form.sponsorshipMode,
      sponsor_currency: form.sponsorCurrency,
      sponsor_points: form.sponsorCurrency === "points" && form.sponsorshipMode === "fixed" ? Number(form.sponsorAmount) || 0 : 0,
      sponsor_cash_cents: form.sponsorCurrency === "cash" && form.sponsorshipMode === "fixed" ? Math.round((Number(form.sponsorAmount) || 0) * 100) : 0,
      sponsor_match_percent: form.sponsorshipMode === "match" ? Number(form.sponsorMatchPercent) || 0 : 0,
      sponsor_cap_cents: form.sponsorCurrency === "cash" && form.sponsorshipMode === "match" ? Math.round((Number(form.sponsorCap) || 0) * 100) : null,
      sponsor_cap_points: form.sponsorCurrency === "points" && form.sponsorshipMode === "match" ? Number(form.sponsorCap) || 0 : null,
      max_participants: Number(form.max),
      registration_closes_at: form.registrationCloses ? new Date(form.registrationCloses).toISOString() : null,
      starts_at: form.starts ? new Date(form.starts).toISOString() : null,
      status: "open",
      rules: [form.rules.trim(), ...(form.game === "Call of Duty: Warzone" ? ["WARZONE COMPETITION RULES: Duos is a 1v1 competition; Quads is a 2v2 team competition. The side with the higher kill count wins if neither side has been eliminated first. A player or team eliminated before the opposing side automatically loses. Each player is allowed one redeploy per round."] : [])].filter(Boolean).join("\n\n") || null,
      created_by: user.id,
    });
    if (error) setNotice("Couldn't create tournament: " + error.message);
    else {
      setNotice("Tournament created and published. Players can now register.");
      setShowCreate(false);
      setForm({ name: "", description: "", game: games[0], mode: "Resurgence", matchType: matchTypes[games[0]][0], participantType: "solo", teamSize: "5", format: "single_elimination", max: "16", starts: "", registrationCloses: "", rules: "", entryCurrency: "free", entryFee: "0", sponsorshipMode: "none", sponsorCurrency: "points", sponsorAmount: "0", sponsorMatchPercent: "100", sponsorCap: "0" });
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

  const previewMode = form.game === "Call of Duty: Warzone" && /duos|quads/i.test(form.matchType) ? "Resurgence" : form.mode;
  const rulePreview = getChallengeRuleDetails(form.game, previewMode, form.matchType);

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
          <h2 style={{ gridColumn: "1 / -1", margin: 0 }}>Create official VYPR tournament</h2>
          <label style={{ fontSize: 12 }}>Tournament name<input required maxLength={80} value={form.name} onChange={e => setForm({...form,name:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12 }}>Game<select value={form.game} onChange={e => setForm({...form,game:e.target.value,mode:e.target.value === "Call of Duty: Warzone" ? "Resurgence" : (modes[e.target.value] || ["Custom"])[0],matchType:(matchTypes[e.target.value] || ["Custom"])[0]})} style={inputStyle}>{games.map(g=><option key={g}>{g}</option>)}</select></label>
          <label style={{ fontSize: 12 }}>Match type<select required value={form.matchType} onChange={e=>{const value=e.target.value;const size=value.match(/(\d+)v(\d+)/i);setForm({...form,matchType:value,...(size&&Number(size[1])===Number(size[2])?{participantType:Number(size[1])===1?"solo":"team",teamSize:size[1]}:{})});}} style={inputStyle}>{(matchTypes[form.game]||["Custom"]).map(m=><option key={m}>{m}</option>)}</select></label>{form.game==="Call of Duty: Warzone"&&<p style={{gridColumn:"1 / -1",color:"#b9a7cb",fontSize:11,margin:"-4px 0 0",lineHeight:1.6}}>Warzone Kill Race: Duos is the 1v1 format; Quads is the 2v2 format. Resurgence is required. Each player gets one redeploy only (two lives total); no revives or buybacks between competitors/teammates. The 1v1 competitor loses on their second elimination. In 2v2, a second elimination removes that player but their teammate may continue; the team score is both players’ combined kills. Full scoring and evidence requirements are saved with the tournament.</p>}
          <label style={{ fontSize: 12 }}>Game mode<select value={form.mode} onChange={e=>setForm({...form,mode:e.target.value})} style={inputStyle}>{(modes[form.game] || ["Custom"]).map(m=><option key={m}>{m}</option>)}</select></label>
          <section style={{gridColumn:"1 / -1",background:"#100c18",border:"1px solid #493064",borderRadius:10,padding:14}}>
            <div style={{color:"#b58af3",fontSize:10,letterSpacing:2,fontWeight:800}}>MATCH RULES PREVIEW</div>
            <p style={{color:"#e8d8f7",fontSize:13,lineHeight:1.6,margin:"8px 0"}}>{rulePreview.summary}</p>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:10}}>
              <div><b style={{fontSize:11}}>Setup</b><p style={{fontSize:11,color:"#bdb0cc",lineHeight:1.55}}>{rulePreview.setup}</p></div>
              <div><b style={{fontSize:11}}>Scoring</b><p style={{fontSize:11,color:"#bdb0cc",lineHeight:1.55}}>{rulePreview.scoring}</p></div>
              <div><b style={{fontSize:11}}>How to win</b><p style={{fontSize:11,color:"#bdb0cc",lineHeight:1.55}}>{rulePreview.winCondition}</p></div>
              <div><b style={{fontSize:11}}>How to lose / disqualification</b><p style={{fontSize:11,color:"#bdb0cc",lineHeight:1.55}}>{rulePreview.lossCondition}</p></div>
              <div><b style={{fontSize:11}}>Evidence / verification</b><p style={{fontSize:11,color:"#bdb0cc",lineHeight:1.55}}>{rulePreview.verification}</p></div>
            </div>
            <p style={{fontSize:10,color:"#9e90ad",lineHeight:1.5,marginBottom:0}}>These rules are saved with the tournament and shown to players before they register. Evidence requirements are included in the saved rule set.</p>
          </section>
          <label style={{ fontSize: 12 }}>Tournament type<select value={form.participantType} onChange={e=>setForm({...form,participantType:e.target.value as "solo" | "team"})} style={inputStyle}><option value="solo">Solo / individual</option><option value="team">Team vs team</option></select></label>
          {form.participantType === "team" && <label style={{ fontSize: 12 }}>Players per team<input required type="number" min="2" max="20" value={form.teamSize} onChange={e=>setForm({...form,teamSize:e.target.value})} style={inputStyle}/></label>}
          <label style={{ fontSize: 12 }}>Format<select value={form.format} onChange={e=>setForm({...form,format:e.target.value})} style={inputStyle}><option value="single_elimination">Single elimination</option></select></label>
          <label style={{ fontSize: 12 }}>Maximum {form.participantType === "team" ? "teams" : "players"}<input required type="number" min="2" max="256" value={form.max} onChange={e=>setForm({...form,max:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12 }}>Start date and time (optional)<input type="datetime-local" value={form.starts} onChange={e=>setForm({...form,starts:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12 }}>Registration closes (optional)<input type="datetime-local" value={form.registrationCloses} onChange={e=>setForm({...form,registrationCloses:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12, gridColumn: "1 / -1" }}>Short description<textarea maxLength={1000} rows={2} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} style={inputStyle}/></label>
          <label style={{ fontSize: 12, gridColumn: "1 / -1" }}>Rules<textarea maxLength={3000} rows={3} value={form.rules} onChange={e=>setForm({...form,rules:e.target.value})} style={inputStyle}/></label>
          <section style={{ gridColumn: "1 / -1", background: "#100c18", border: "1px solid #493064", borderRadius: 10, padding: 14 }}><b style={{ color: "#c8a8ff" }}>Player entry fee</b><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginTop: 10 }}><label style={{ fontSize: 12 }}>Entry currency<select value={form.entryCurrency} onChange={e => setForm({...form,entryCurrency:e.target.value as "free" | "points" | "cash",sponsorCurrency:e.target.value==="cash"?"cash":"points"})} style={inputStyle}><option value="free">Free entry</option>{form.entryCurrency==="free"||form.entryCurrency==="points"?<option value="points">Match Points</option>:null}{form.entryCurrency==="free"||form.entryCurrency==="cash"?<option value="cash">Cash (USD)</option>:null}</select></label>{form.entryCurrency !== "free" && <label style={{ fontSize: 12 }}>Per-player entry fee ({form.entryCurrency === "cash" ? "USD" : "Points"})<input required type="number" min={form.entryCurrency === "cash" ? "0.01" : "1"} step={form.entryCurrency === "cash" ? "0.01" : "1"} value={form.entryFee} onChange={e => setForm({...form,entryFee:e.target.value})} style={inputStyle}/></label>}</div><p style={{ color: "#a99bb8", fontSize: 11 }}>Each individual player pays separately. For team tournaments, every active roster member must pay their own entry fee before the team is confirmed.</p></section>
          <section style={{ gridColumn: "1 / -1", background: "#100c18", border: "1px solid #493064", borderRadius: 10, padding: 14 }}><b style={{ color: "#c8a8ff" }}>VYPR sponsorship</b><p style={{ color: "#a99bb8", fontSize: 11, margin: "5px 0 12px" }}>Only admins can allocate VYPR funds or Match Points to official competitions. Sponsorship is recorded separately from player contributions.</p><label style={{ fontSize: 12 }}>Sponsorship type<select value={form.sponsorshipMode} onChange={e => setForm({...form, sponsorshipMode: e.target.value as "none" | "fixed" | "match"})} style={inputStyle}><option value="none">No VYPR sponsorship</option><option value="fixed">Fixed VYPR contribution</option><option value="match">Match player-funded pool</option></select></label>{form.sponsorshipMode !== "none" && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginTop: 12 }}><label style={{ fontSize: 12 }}>Sponsor currency<select value={form.sponsorCurrency} onChange={e => setForm({...form, sponsorCurrency: e.target.value as "points" | "cash"})} style={inputStyle}>{form.entryCurrency==="free"||form.entryCurrency==="points"?<option value="points">Match Points</option>:null}{form.entryCurrency==="free"||form.entryCurrency==="cash"?<option value="cash">Cash (USD)</option>:null}</select></label>{form.sponsorshipMode === "fixed" ? <label style={{ fontSize: 12 }}>VYPR contribution ({form.sponsorCurrency === "cash" ? "USD" : "Points"})<input required type="number" min={form.sponsorCurrency === "cash" ? "0.01" : "1"} step={form.sponsorCurrency === "cash" ? "0.01" : "1"} value={form.sponsorAmount} onChange={e => setForm({...form, sponsorAmount: e.target.value})} style={inputStyle}/></label> : <><label style={{ fontSize: 12 }}>VYPR match percentage<input required type="number" min="1" max="500" step="1" value={form.sponsorMatchPercent} onChange={e => setForm({...form, sponsorMatchPercent: e.target.value})} style={inputStyle}/></label><label style={{ fontSize: 12 }}>Maximum VYPR contribution ({form.sponsorCurrency === "cash" ? "USD" : "Points"})<input required type="number" min={form.sponsorCurrency === "cash" ? "0.01" : "1"} step={form.sponsorCurrency === "cash" ? "0.01" : "1"} value={form.sponsorCap} onChange={e => setForm({...form, sponsorCap: e.target.value})} style={inputStyle}/></label></>}</div>}</section>
          <p style={{ gridColumn: "1 / -1", color: "#b9a7cb", fontSize: 11, margin: 0 }}>Official tournaments and events are created by VYPR administrators. Players can create their own individual and team PvP matches separately.</p>
          <button disabled={saving} type="submit" style={{ gridColumn: "1 / -1", border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 14, fontWeight: 800 }}>{saving ? "Creating..." : "Publish tournament"}</button>
        </form>}

        {loading ? <div style={{ padding: 40, textAlign: "center", color: "#bca6d2" }}><Loader2 style={{ animation: "spin 1s linear infinite" }}/> Loading tournaments...</div> :
          tournaments.length === 0 ? <div style={{ marginTop: 28, padding: 38, textAlign: "center", border: "1px dashed #493064", borderRadius: 12, background: "#13101d" }}><Trophy size={32} color="#b58af3"/><h2>No tournaments published yet</h2><p style={{ color: "#aaa2b8" }}>When VYPR opens its next competition, it will appear here.</p></div> :
          <div style={{ display: "grid", gap: 14, marginTop: 26 }}>
            {tournaments.map(t => {
              const myRegistration = registrations.find(r => r.tournament_id === t.id);
              const mine = Boolean(myRegistration && myRegistration.status === "confirmed");
              const count = registrations.filter(r => r.tournament_id === t.id && r.status === "confirmed").length;
              const canJoin = t.status === "open" && t.access_type === "free" && !myRegistration;
              return <article key={t.id} style={{ background: "#13101d", border: "1px solid #342544", borderRadius: 13, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div><div style={{ color: "#b58af3", fontSize: 10, letterSpacing: 2, fontWeight: 800 }}>{t.game_title.toUpperCase()} · {(t.match_type || "1v1").toUpperCase()} {t.game_mode ? " · " + t.game_mode.toUpperCase() : ""}</div><h2 style={{ margin: "8px 0", fontSize: 23 }}>{t.name}</h2><p style={{ margin: 0, color: "#aaa2b8", fontSize: 13 }}>{t.description || "A VYPR community competition."}</p></div>
                  <span style={{ height: 28, border: "1px solid #4c3a60", borderRadius: 20, padding: "6px 10px", color: "#d8c3f1", fontSize: 10, textTransform: "uppercase" }}>{t.status.replace("_"," ")}</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 18, margin: "18px 0", color: "#c7b9d5", fontSize: 12 }}>
                  <span><CalendarDays size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>{dateLabel(t.starts_at)}</span>
                  <span><Users size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>{t.participant_type === "team" ? `${t.team_size || "?"} players per team · ${t.max_participants || "Open"} teams` : `${t.max_participants || "Open"} player capacity`}</span>
                  <span><Trophy size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>{t.tournament_format.replace("_"," ")}</span>
                  <span>Entry: {t.entry_type === "free" ? "Free" : t.entry_type === "cash" ? "$" + ((t.entry_fee_cents || 0)/100).toFixed(2) + " / player" : (t.entry_fee_points || 0).toLocaleString() + " Points / player"}</span>
                  <span>Prize pool: {t.entry_type === "cash" ? "$" + ((poolTotals[t.id]?.cash || 0)/100).toFixed(2) : (poolTotals[t.id]?.points || 0).toLocaleString() + " Points"}{t.entry_type === "free" ? " · Prize set by VYPR" : ""}</span>
                </div>
                {t.sponsorship_mode !== "none" && <div style={{ margin: "10px 0", padding: "10px 12px", border: "1px solid #654b87", borderRadius: 8, background: "#211631", color: "#e0cff7", fontSize: 12 }}><b>VYPR Sponsored</b> · {t.sponsorship_mode === "fixed" ? (t.sponsor_currency === "cash" ? "$" + ((t.sponsor_cash_cents || 0) / 100).toFixed(2) : (t.sponsor_points || 0).toLocaleString() + " Match Points") + " fixed contribution" : `${t.sponsor_match_percent}% ${t.sponsor_currency === "cash" ? "cash" : "Match Points"} pool match · cap ${t.sponsor_currency === "cash" ? "$" + ((t.sponsor_cap_cents || 0) / 100).toFixed(2) : (t.sponsor_cap_points || 0).toLocaleString() + " Match Points"}`}{t.sponsor_currency === "cash" && <div style={{ marginTop: 6, color: "#b9a7cb" }}>Cash sponsorship funded: ${((sponsorFundingTotals[t.id] || 0)/100).toFixed(2)}</div>}</div>}
                {isAdmin && t.sponsor_currency === "cash" && t.sponsorship_mode !== "none" && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0" }}><input type="number" min="0.01" step="0.01" placeholder="Funding amount USD" value={sponsorFundingDrafts[t.id]?.amount || ""} onChange={e => setSponsorFundingDrafts(s => ({...s,[t.id]:{amount:e.target.value,reference:s[t.id]?.reference || ""}}))} style={{...inputStyle,width:160,marginTop:0}}/><input placeholder="Funding reference" value={sponsorFundingDrafts[t.id]?.reference || ""} onChange={e => setSponsorFundingDrafts(s => ({...s,[t.id]:{amount:s[t.id]?.amount || "",reference:e.target.value}}))} style={{...inputStyle,width:200,marginTop:0}}/><button disabled={busyId===t.id || !sponsorFundingDrafts[t.id]?.amount || !sponsorFundingDrafts[t.id]?.reference} onClick={async()=>{setBusyId(t.id);const d=sponsorFundingDrafts[t.id];const {error}=await supabase.rpc("admin_record_tournament_cash_sponsorship_funding",{p_tournament_id:t.id,p_amount_cents:Math.round(Number(d.amount)*100),p_external_reference:d.reference});setNotice(error?error.message:"VYPR sponsorship funding recorded.");await loadData(user.id);setBusyId("");}} style={{border:"1px solid #634986",borderRadius:8,background:"#241735",color:"#e1cff7",padding:"9px 12px"}}>{busyId===t.id?"Recording...":"Record funded sponsorship"}</button></div>}
                {t.rules && <details style={{ color: "#bcb0c9", fontSize: 12, marginBottom: 14 }}><summary style={{ cursor: "pointer" }}>Tournament rules</summary><p style={{ whiteSpace: "pre-wrap" }}>{t.rules}</p></details>}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {myRegistration?.status === "forming" ? <span style={{ color: "#c7a8ff", fontSize: 12 }}>You're in the solo queue · Waiting for your team to fill.</span> :
                    myRegistration && t.entry_type !== "free" && !paidRegistrationIds.includes(myRegistration.id) ? <button disabled={busyId === t.id} onClick={async () => { setBusyId(t.id); const {error}=await supabase.rpc("pay_tournament_entry",{p_registration_id:myRegistration.id}); setNotice(error ? error.message : "Your entry payment is confirmed. Team registration completes when every teammate has paid."); await loadData(user.id); setBusyId(""); }} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: "11px 16px", fontWeight: 800 }}>{busyId === t.id ? "Processing..." : "Pay your entry — " + (t.entry_type === "cash" ? "$" + (t.entry_fee_cents/100).toFixed(2) : t.entry_fee_points.toLocaleString() + " Points")}</button> : myRegistration && paidRegistrationIds.includes(myRegistration.id) && myRegistration.status !== "confirmed" ? <span style={{ color: "#c7a8ff", fontSize: 12 }}>Entry paid · Waiting for teammates</span> : mine ? <span style={{ color: "#8ee0b2", fontSize: 12 }}><CheckCircle2 size={15} style={{ verticalAlign: "middle", marginRight: 5 }}/>You're registered</span> :
                    canJoin && t.participant_type === "team" ? <><button disabled={busyId === t.id} onClick={() => register(t)} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: "11px 16px", fontWeight: 800 }}>{busyId === t.id ? "Joining..." : "Join as solo player"}</button>{captainTeams.length > 0 && <><select value={selectedTeamByTournament[t.id] || ""} onChange={e => setSelectedTeamByTournament(current => ({...current,[t.id]:e.target.value}))} style={{ ...inputStyle, width: "auto", minWidth: 180, marginTop: 0 }}><option value="">Choose your team</option>{captainTeams.map(team => <option key={team.id} value={team.id}>[{team.tag || "TEAM"}] {team.name}</option>)}</select><button disabled={busyId === t.id || !selectedTeamByTournament[t.id]} onClick={() => register(t, selectedTeamByTournament[t.id])} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: "11px 16px", fontWeight: 800 }}>Register existing team</button></>}</> :
                    canJoin ? <button disabled={busyId === t.id} onClick={() => register(t)} style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: "11px 16px", fontWeight: 800 }}>{busyId === t.id ? "Registering..." : "Register"}</button> :
                    <span style={{ color: "#a99bb8", fontSize: 12 }}>{t.status !== "open" ? "Registration is closed" : "Registration unavailable"}</span>}
                  {isAdmin && t.status === "open" && t.tournament_format === "single_elimination" && <button disabled={busyId === t.id} onClick={() => generateBracket(t)} style={{ border: "1px solid #634986", borderRadius: 8, background: "#241735", color: "#e1cff7", padding: "10px 13px" }}>{busyId === t.id ? "Working..." : "Generate bracket"}</button>}
                </div>
              </article>;
            })}
          </div>}
        {isAdmin && <div style={{ marginTop: 22, display: "flex", justifyContent: "flex-end" }}><button onClick={() => router.push("/admin/tournament-disputes")} style={{ border: "1px solid #634986", borderRadius: 8, background: "#241735", color: "#e1cff7", padding: "10px 13px" }}>Review disputed results</button></div>}
        {matches.filter(match => isAdmin || registrations.some(reg => reg.id === match.participant_one_id || reg.id === match.participant_two_id)).length > 0 && <section style={{ marginTop: 22, background: "#13101d", border: "1px solid #493064", borderRadius: 14, padding: 20 }}>
          <h2 style={{ marginTop: 0 }}>Tournament brackets & match results</h2>
          <p style={{ color: "#aaa2b8", fontSize: 12 }}>Both sides must submit matching winners and scores before a result is confirmed. Conflicting reports go to VYPR admin review.</p>
          <div style={{ display: "grid", gap: 12 }}>
            {matches.filter(match => isAdmin || registrations.some(reg => reg.id === match.participant_one_id || reg.id === match.participant_two_id)).map(match => {
              const ownRegistration = registrations.find(reg => reg.id === match.participant_one_id || reg.id === match.participant_two_id);
              const ownId = ownRegistration?.id || "";
              const ownSide = ownId && ownId === match.participant_one_id ? 1 : 2;
              const opponentId = ownSide === 1 ? match.participant_two_id : match.participant_one_id;
              const reports = matchReports.filter(report => report.match_id === match.id);
              const myReport = reports.find(report => report.submitted_by === user?.id);
              const canReport = Boolean(ownId && opponentId && !myReport && ["scheduled","in_progress","awaiting_confirmation"].includes(match.status));
              const tournament = tournaments.find(item => item.id === match.tournament_id);
              return <article key={match.id} style={{ border: "1px solid #342544", borderRadius: 10, padding: 14, background: "#0e0b16" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <b>{tournament?.name || "VYPR Tournament"} · Round {match.round_number} · Match {match.bracket_position}</b>
                  <span style={{ color: match.status === "completed" ? "#8ee0b2" : match.status === "disputed" ? "#ffbd9d" : "#c7a8ff", fontSize: 11, textTransform: "uppercase" }}>{match.status.replaceAll("_"," ")}</span>
                </div>
                <p style={{ color: "#bdb3c9", fontSize: 12, margin: "8px 0" }}>{ownId ? (ownSide === 1 ? "You (Side 1) vs Opponent (Side 2)" : "Opponent (Side 1) vs You (Side 2)") : "Participant 1 vs Participant 2"}{match.winner_registration_id ? " · Winner: " + (match.winner_registration_id === match.participant_one_id ? "Side 1" : "Side 2") : ""}</p>
                <p style={{ color: "#9f92ae", fontSize: 11, margin: "6px 0" }}>{reports.length} of 2 result reports received{myReport ? " · Your report submitted" : ""}</p>
                {reports.filter(report => report.evidence_path).map(report => <a key={report.id} href={report.evidence_path || "#"} target="_blank" rel="noreferrer" style={{ color: "#c7a8ff", fontSize: 11, marginRight: 10 }}>View evidence · Side {report.submitted_side}</a>)}
                {ownId && <button onClick={async () => { try { await openMatchRoom(supabase, router, { tournamentMatchId: match.id }); } catch (error: any) { setNotice(error.message || "Could not open the tournament match room."); } }} style={{ border: "1px solid #8547e8", borderRadius: 8, background: "#2a1b3d", color: "#eadfff", padding: "8px 11px", fontSize: 11, fontWeight: 800 }}>Open Match Room</button>}
                {canReport && <div style={{ marginTop: 10 }}>
                  {reportingMatch !== match.id ? <button onClick={() => { setReportingMatch(match.id); setReportWinnerId(ownId); }} style={{ border: 0, borderRadius: 8, padding: "9px 13px", background: "#8547e8", color: "white", fontWeight: 800 }}>Report match result</button> :
                    <form onSubmit={event => submitMatchReport(event, match, ownId)} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 9 }}>
                      <label style={{ fontSize: 11 }}>Winner<select value={reportWinnerId} onChange={e => setReportWinnerId(e.target.value)} style={inputStyle}><option value={ownId}>I won</option><option value={opponentId || ""}>Opponent won</option></select></label>
                      <label style={{ fontSize: 11 }}>Side 1 score<input value={reportScoreOne} onChange={e => setReportScoreOne(e.target.value)} maxLength={30} style={inputStyle}/></label>
                      <label style={{ fontSize: 11 }}>Side 2 score<input value={reportScoreTwo} onChange={e => setReportScoreTwo(e.target.value)} maxLength={30} style={inputStyle}/></label>
                      <label style={{ fontSize: 11, gridColumn: "1 / -1" }}>Evidence URL or file path<input value={reportEvidence} onChange={e => setReportEvidence(e.target.value)} maxLength={1000} placeholder="Optional evidence link" style={inputStyle}/></label>
                      <label style={{ fontSize: 11, gridColumn: "1 / -1" }}>Upload screenshot, replay ZIP, or match video<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,application/zip,application/octet-stream,.replay" onChange={e=>setReportFile(e.target.files?.[0] || null)} style={{...inputStyle,padding:8}}/><span style={{display:"block",color:"#a99bb8",fontSize:10,marginTop:4}}>Private upload · JPG, PNG, WebP, MP4, or ZIP · 50 MB max</span></label>
                      <button disabled={busyId === match.id} type="submit" style={{ border: 0, borderRadius: 8, background: "#8547e8", color: "white", padding: 11, fontWeight: 800 }}>{busyId === match.id ? "Submitting..." : "Submit result"}</button>
                      <button type="button" onClick={() => setReportingMatch("")} style={{ border: "1px solid #594077", borderRadius: 8, background: "transparent", color: "#d9c8ef", padding: 11 }}>Cancel</button>
                    </form>}
                </div>}
                {myReport && <p style={{ color: "#c7a8ff", fontSize: 11, marginBottom: 0 }}>Your report is saved. The result will finalize after opponent confirmation or admin review.</p>}
              </article>;
            })}
          </div>
        </section>}
        <div style={{ marginTop: 34, padding: 15, borderRadius: 10, background: "#171224", color: "#a99bb8", fontSize: 11, lineHeight: 1.6 }}><ShieldCheck size={15} style={{ verticalAlign: "middle", marginRight: 6 }}/>Official tournaments and VYPR events are administered by VYPR. Player-created Points and Cash challenges are managed separately in PvP and Teams.</div>
      </div>
    </main>
  );
}
