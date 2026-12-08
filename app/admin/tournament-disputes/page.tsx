"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Dispute={id:string;match_id:string;reason:string;status:string;created_at:string};
type Match={id:string;tournament_id:string;round_number:number;bracket_position:number;participant_one_id:string|null;participant_two_id:string|null;status:string;score_one:string|null;score_two:string|null};
type Report={id:string;match_id:string;submitted_side:number;reported_winner_id:string;score_one:string|null;score_two:string|null;evidence_path:string|null;submitted_by:string};
type Registration={id:string;player_id:string|null;team_id:string|null};
export default function TournamentDisputesPage(){
 const supabase=useMemo(()=>createClient(),[]);const router=useRouter();
 const [disputes,setDisputes]=useState<Dispute[]>([]);const [matches,setMatches]=useState<Match[]>([]);const [reports,setReports]=useState<Report[]>([]);
 const [labels,setLabels]=useState<Record<string,string>>({});const [tournamentNames,setTournamentNames]=useState<Record<string,string>>({});
 const [reasons,setReasons]=useState<Record<string,string>>({});const [busy,setBusy]=useState("");const [notice,setNotice]=useState("");const [loading,setLoading]=useState(true);
 async function load(){
  const {data:ds,error}=await supabase.from("match_disputes").select("id,match_id,reason,status,created_at").in("status",["open","under_review"]).order("created_at",{ascending:true});
  if(error){setNotice(error.message);setLoading(false);return;}
  const disputeRows=(ds||[]) as Dispute[];setDisputes(disputeRows);
  const ids=disputeRows.map(d=>d.match_id);
  if(!ids.length){setMatches([]);setReports([]);setLoading(false);return;}
  const [mr,rr]=await Promise.all([
   supabase.from("tournament_matches").select("id,tournament_id,round_number,bracket_position,participant_one_id,participant_two_id,status,score_one,score_two").in("id",ids),
   supabase.from("tournament_match_reports").select("id,match_id,submitted_side,reported_winner_id,score_one,score_two,evidence_path,submitted_by").in("match_id",ids)
  ]);
  setMatches((mr.data||[]) as Match[]);setReports((rr.data||[]) as Report[]);
  const allReg=[...new Set((mr.data||[]).flatMap((m:any)=>[m.participant_one_id,m.participant_two_id]).filter(Boolean))];
  if(allReg.length){
   const {data:regs}=await supabase.from("tournament_registrations").select("id,player_id,team_id").in("id",allReg);
   const playerIds=[...new Set((regs||[]).map((r:any)=>r.player_id).filter(Boolean))];
   const teamIds=[...new Set((regs||[]).map((r:any)=>r.team_id).filter(Boolean))];
   const [ps,ts]=await Promise.all([
    playerIds.length?supabase.from("profiles").select("id,username,display_name").in("id",playerIds):Promise.resolve({data:[]}),
    teamIds.length?supabase.from("teams").select("id,name").in("id",teamIds):Promise.resolve({data:[]})
   ]);
   const names:Record<string,string>={};
   (regs||[]).forEach((reg:any)=>{const p=(ps.data||[]).find((x:any)=>x.id===reg.player_id);const t=(ts.data||[]).find((x:any)=>x.id===reg.team_id);names[reg.id]=t?.name||p?.display_name||p?.username||"Player";});
   setLabels(names);
  }
  const tIds=[...new Set((mr.data||[]).map((m:any)=>m.tournament_id))];
  if(tIds.length){const {data:ts}=await supabase.from("tournaments").select("id,name").in("id",tIds);const map:Record<string,string>={};(ts||[]).forEach((t:any)=>map[t.id]=t.name);setTournamentNames(map);}
  setLoading(false);
 }
 useEffect(()=>{(async()=>{const {data}=await supabase.auth.getUser();if(!data.user){router.replace("/login");return;}const {data:admin}=await supabase.rpc("is_vypr_admin");if(admin!==true){router.replace("/");return;}await load();})();},[supabase,router]);
 async function resolve(dispute:Dispute,match:Match,winnerId:string){
  const reason=(reasons[dispute.id]||"").trim();if(reason.length<5){setNotice("Enter a resolution reason of at least 5 characters.");return;}
  setBusy(dispute.id);setNotice("");
  const {error}=await supabase.rpc("resolve_tournament_match_dispute",{p_match_id:match.id,p_winner_registration_id:winnerId,p_resolution:reason});
  if(error)setNotice(error.message);else{setNotice("Dispute resolved. The winner has advanced and the losing side has been eliminated.");await load();}
  setBusy("");
 }
 return <main style={{minHeight:"100vh",background:"#090811",color:"#f7f2ff",padding:"24px 16px 60px",fontFamily:"Arial,sans-serif"}}><div style={{maxWidth:1000,margin:"0 auto"}}>
 <Link href="/tournaments" style={{color:"#c7a8ff",textDecoration:"none",display:"inline-flex",gap:8,alignItems:"center",marginBottom:24}}><ArrowLeft size={16}/> Back to tournaments</Link>\n <Link href="/admin/match-verification" style={{color:"#e0cff7",textDecoration:"none",display:"inline-flex",gap:8,alignItems:"center",margin:"0 0 24px 18px"}}><ShieldCheck size={16}/> Match verification queue</Link>
 <div style={{color:"#b58af3",fontSize:11,letterSpacing:3,fontWeight:800}}>ADMIN MODERATION</div><h1 style={{fontSize:38,margin:"8px 0"}}>Tournament result review</h1><p style={{color:"#aaa2b8",lineHeight:1.6}}>Review conflicting reports and evidence. No single-player report can finalize a result.</p>
 {notice&&<p role="status" style={{background:"#21172e",border:"1px solid #60467c",padding:12,borderRadius:8,color:"#e2cafa"}}>{notice}</p>}
 {loading?<p>Loading disputed matches...</p>:disputes.length===0?<div style={{background:"#15111f",border:"1px solid #342544",borderRadius:12,padding:35,textAlign:"center",color:"#aaa2b8"}}><ShieldCheck size={30}/><h2>No open tournament disputes</h2><p>When players submit conflicting results, the match will appear here.</p></div>:
 <div style={{display:"grid",gap:14,marginTop:20}}>{disputes.map(dispute=>{const match=matches.find(m=>m.id===dispute.match_id);if(!match)return null;const reportsFor=reports.filter(r=>r.match_id===match.id);return <article key={dispute.id} style={{background:"#15111f",border:"1px solid #68498b",borderRadius:14,padding:18}}>
 <div style={{color:"#c7a8ff",fontSize:10,letterSpacing:2}}>{tournamentNames[match.tournament_id]||"VYPR Tournament"} · ROUND {match.round_number} · MATCH {match.bracket_position}</div><h2 style={{margin:"8px 0"}}>{labels[match.participant_one_id||""]||"Side 1"} vs {labels[match.participant_two_id||""]||"Side 2"}</h2>
 <p style={{color:"#c5bbd0",fontSize:12}}>{dispute.reason}</p>
 <div style={{display:"grid",gap:8}}>{reportsFor.map(report=><div key={report.id} style={{background:"#0e0b16",borderRadius:8,padding:12,fontSize:12}}><b>Side {report.submitted_side}</b> reported winner: <strong>{labels[report.reported_winner_id]|| (report.reported_winner_id===match.participant_one_id?"Side 1":"Side 2")}</strong><div style={{color:"#a99bb8",marginTop:5}}>Score: {report.score_one||"—"} / {report.score_two||"—"}</div>{report.evidence_path&&<a href={report.evidence_path} target="_blank" rel="noreferrer" style={{color:"#c7a8ff",display:"inline-block",marginTop:6}}>View submitted evidence</a>}</div>)}</div>
 <label style={{display:"block",fontSize:11,color:"#c5bbd0",marginTop:14}}>Admin resolution reason<textarea rows={2} value={reasons[dispute.id]||""} onChange={e=>setReasons(v=>({...v,[dispute.id]:e.target.value}))} placeholder="Explain the evidence reviewed and why this side wins..." style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:6,padding:11,borderRadius:8,border:"1px solid #40334f",background:"#090811",color:"white"}}/></label>
 <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}><button disabled={busy===dispute.id} onClick={()=>resolve(dispute,match,match.participant_one_id||"")} style={{border:0,borderRadius:8,padding:"10px 13px",background:"#8547e8",color:"white",fontWeight:800}}>Award {labels[match.participant_one_id||""]||"Side 1"}</button><button disabled={busy===dispute.id} onClick={()=>resolve(dispute,match,match.participant_two_id||"")} style={{border:"1px solid #7653a0",borderRadius:8,padding:"10px 13px",background:"#21172e",color:"#e8d8f7"}}>Award {labels[match.participant_two_id||""]||"Side 2"}</button></div>
 </article>;})}</div>}
 </div></main>;
}
