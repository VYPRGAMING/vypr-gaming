"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck, ExternalLink, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type VerificationCase = {
 id:string; challenge_id:string|null; tournament_match_id:string|null; match_room_id:string|null; game_title:string; game_mode:string|null;
 match_format:string|null; status:string; rules_snapshot:any; created_at:string; extracted_result:any; source_summary:any;
};
type Evidence = {id:string;verification_case_id:string;evidence_type:string;storage_path:string|null;external_url:string|null;extraction_status:string;created_at:string};
type Challenge = {id:string;challenger_id:string;challenged_player_id:string|null;status:string;wager_type:string;wager_points:number};
type Match = {id:string;tournament_id:string;round_number:number;bracket_position:number;participant_one_id:string|null;participant_two_id:string|null;status:string};
export default function MatchVerificationAdminPage(){
 const supabase=useMemo(()=>createClient(),[]);const router=useRouter();
 const [cases,setCases]=useState<VerificationCase[]>([]);const [evidence,setEvidence]=useState<Evidence[]>([]);
 const [challenges,setChallenges]=useState<Record<string,Challenge>>({});const [matches,setMatches]=useState<Record<string,Match>>({});
 const [reports,setReports]=useState<Record<string,any[]>>({});const [links,setLinks]=useState<Record<string,string>>({});const [roomCodes,setRoomCodes]=useState<Record<string,string>>({});
 const [notes,setNotes]=useState<Record<string,string>>({});const [winnerSide,setWinnerSide]=useState<Record<string,string>>({});
 const [winnerRegistration,setWinnerRegistration]=useState<Record<string,string>>({});
 const [decision,setDecision]=useState<Record<string,string>>({});const [busy,setBusy]=useState("");
 const [loading,setLoading]=useState(true);const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setNotice("");
  const {data:rows,error}=await supabase.from("match_verification_cases").select("*").in("status",["evidence_pending","processing","review_required"]).order("created_at",{ascending:true});
  if(error){setNotice(error.message);setLoading(false);return;}
  const items=(rows||[]) as VerificationCase[];setCases(items);
  if(!items.length){setEvidence([]);setReports({});setLoading(false);return;}
  const challengeIds=items.map(x=>x.challenge_id).filter(Boolean) as string[];
  const matchIds=items.map(x=>x.tournament_match_id).filter(Boolean) as string[];
  const roomIds=items.map(x=>x.match_room_id).filter(Boolean) as string[];
  const [ev,ch,tm,cr,tr,rr,rooms]=await Promise.all([
   supabase.from("match_verification_evidence").select("*").in("verification_case_id",items.map(x=>x.id)).order("created_at",{ascending:true}),
   challengeIds.length?supabase.from("private_challenges").select("id,challenger_id,challenged_player_id,status,wager_type,wager_points").in("id",challengeIds):Promise.resolve({data:[]}),
   matchIds.length?supabase.from("tournament_matches").select("id,tournament_id,round_number,bracket_position,participant_one_id,participant_two_id,status").in("id",matchIds):Promise.resolve({data:[]}),
   challengeIds.length?supabase.from("challenge_reports").select("*").in("challenge_id",challengeIds):Promise.resolve({data:[]}),
   matchIds.length?supabase.from("tournament_match_reports").select("*").in("match_id",matchIds):Promise.resolve({data:[]}),
   roomIds.length?supabase.from("match_room_reports").select("*").in("room_id",roomIds).order("created_at",{ascending:true}):Promise.resolve({data:[]}),
   roomIds.length?supabase.from("match_rooms").select("id,room_code").in("id",roomIds):Promise.resolve({data:[]})
  ]);
  setEvidence((ev.data||[]) as Evidence[]);
  const challengeMap:Record<string,Challenge>={};(ch.data||[]).forEach((x:any)=>challengeMap[x.id]=x);setChallenges(challengeMap);
  const matchMap:Record<string,Match>={};(tm.data||[]).forEach((x:any)=>matchMap[x.id]=x);setMatches(matchMap);
  const reportMap:Record<string,any[]>={};
  (cr.data||[]).forEach((x:any)=>{const k="c:"+x.challenge_id;(reportMap[k]||=[]).push(x);});
  (tr.data||[]).forEach((x:any)=>{const k="t:"+x.match_id;(reportMap[k]||=[]).push(x);});
  (rr.data||[]).forEach((x:any)=>{const k="r:"+x.room_id;(reportMap[k]||=[]).push(x);});
  setReports(reportMap);
  const codeMap:Record<string,string>={};(rooms.data||[]).forEach((x:any)=>codeMap[x.id]=x.room_code);setRoomCodes(codeMap);
  const signed:Record<string,string>={};
  for(const item of (ev.data||[]) as Evidence[]){
   if(item.storage_path){const {data}=await supabase.storage.from("vypr-match-evidence").createSignedUrl(item.storage_path,3600);if(data?.signedUrl)signed[item.id]=data.signedUrl;}
   else if(item.external_url)signed[item.id]=item.external_url;
  }
  setLinks(signed);setLoading(false);
 },[supabase]);
 useEffect(()=>{(async()=>{const {data}=await supabase.auth.getUser();if(!data.user){router.replace("/login");return;}const {data:admin}=await supabase.rpc("is_vypr_admin");if(admin!==true){router.replace("/");return;}await load();})();},[load,router,supabase]);
 async function review(item:VerificationCase){
  const reason=(notes[item.id]||"").trim();if(reason.length<5){setNotice("Add at least five characters explaining the evidence and decision.");return;}
  const selected=decision[item.id]||"verified";
  setBusy(item.id);setNotice("");
  const {error}=await supabase.rpc("admin_review_match_verification",{
   p_case_id:item.id,p_decision:selected,p_notes:reason,
   p_winner_side:item.challenge_id?(winnerSide[item.id]||null):null,
   p_winner_registration_id:item.tournament_match_id?(winnerRegistration[item.id]||null):null
  });
  if(error)setNotice(error.message);else{setNotice(selected==="verified"?"Evidence verified. The eligible result was finalized.":selected==="rejected"?"Evidence rejected. The match remains disputed for follow-up.":"Case returned for additional evidence/review.");await load();}
  setBusy("");
 }
 return <main style={{minHeight:"100vh",background:"#090811",color:"#f7f2ff",padding:"24px 16px 60px",fontFamily:"Arial,sans-serif"}}><div style={{maxWidth:1050,margin:"0 auto"}}>
 <Link href="/tournaments" style={{color:"#c7a8ff",textDecoration:"none",display:"inline-flex",gap:8,alignItems:"center",marginBottom:24}}><ArrowLeft size={16}/> Back to tournaments</Link>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><div style={{color:"#b58af3",fontSize:11,letterSpacing:3,fontWeight:800}}>ADMIN MODERATION</div><h1 style={{fontSize:36,margin:"8px 0"}}>Match verification queue</h1><p style={{color:"#aaa2b8",lineHeight:1.6}}>Review evidence before any Match Points settlement or tournament advancement.</p></div><button onClick={load} style={{background:"#21172e",border:"1px solid #594077",color:"#e8d8f7",borderRadius:8,padding:"10px 13px"}}><RefreshCw size={14} style={{verticalAlign:"middle",marginRight:6}}/>Refresh</button></div>
 {notice&&<p role="status" style={{background:"#21172e",border:"1px solid #60467c",padding:12,borderRadius:8,color:"#e2cafa"}}>{notice}</p>}
 {loading?<p>Loading verification cases...</p>:cases.length===0?<div style={{background:"#15111f",border:"1px solid #342544",borderRadius:12,padding:32,textAlign:"center",color:"#aaa2b8"}}><ShieldCheck size={30}/><h2>No pending verification cases</h2><p>New player reports will appear here once submitted.</p></div>:
 <div style={{display:"grid",gap:16,marginTop:22}}>{cases.map(item=>{
  const challenge=item.challenge_id?challenges[item.challenge_id]:null;const match=item.tournament_match_id?matches[item.tournament_match_id]:null;
  const reportRows=item.match_room_id?(reports["r:"+item.match_room_id]||[]):reports[item.challenge_id?"c:"+item.challenge_id:"t:"+item.tournament_match_id]||[];
  const files=evidence.filter(e=>e.verification_case_id===item.id);
  return <article key={item.id} style={{background:"#15111f",border:"1px solid #493064",borderRadius:13,padding:18}}>
   <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><div style={{color:"#b58af3",fontSize:10,letterSpacing:2}}>{item.game_title} · {item.game_mode||"Mode not set"} · {item.match_format||"Format not set"}</div><h2 style={{margin:"7px 0"}}>{challenge?"Private challenge verification":"Tournament match verification"}</h2><p style={{margin:0,color:"#a99bb8",fontSize:11}}>Case {item.id} · {item.match_room_id ? "Room "+(roomCodes[item.match_room_id]||item.match_room_id) : "Legacy report"} · Submitted {new Date(item.created_at).toLocaleString()}</p></div><span style={{border:"1px solid #60467c",borderRadius:18,padding:"5px 10px",fontSize:10,color:"#e0cff7",height:18}}>{item.status.replaceAll("_"," ")}</span></div>
   <div style={{marginTop:14,background:"#0e0b16",borderRadius:9,padding:12}}><b style={{fontSize:12}}>Submitted reports ({reportRows.length})</b>{reportRows.length?reportRows.map((r:any)=><p key={r.id} style={{fontSize:12,color:"#c5bbd0",lineHeight:1.6,margin:"8px 0 0"}}>{r.submitted_side}: {r.action ? "reported "+r.action : "winner "+(r.reported_winner||r.reported_winner_id)}{r.reported_winner_id?" · winner ID "+r.reported_winner_id:""}{r.dispute_reason?" · "+r.dispute_reason:""}{r.reported_score||r.score_one||r.score_two?" · score "+(r.reported_score||[r.score_one,r.score_two].filter(Boolean).join(" / ")):""}{r.notes?" · "+r.notes:""}{r.submitted_by?" · player "+r.submitted_by.slice(0,8):""}</p>):<p style={{color:"#a99bb8",fontSize:12}}>No reports loaded.</p>}</div>
   <div style={{marginTop:12}}><b style={{fontSize:12}}>Evidence ({files.length})</b>{files.length?files.map(file=><p key={file.id} style={{fontSize:12,color:"#c5bbd0",margin:"7px 0"}}>{file.evidence_type} · {file.extraction_status} · {links[file.id]?<a href={links[file.id]} target="_blank" rel="noreferrer" style={{color:"#c7a8ff"}}>Open evidence <ExternalLink size={12} style={{verticalAlign:"middle"}}/></a>:file.storage_path||file.external_url||"No file link"}</p>):<p style={{color:"#a99bb8",fontSize:12}}>No supporting files submitted yet. Do not approve without sufficient evidence.</p>}</div>
   <details style={{marginTop:12,color:"#bdb0cc",fontSize:11}}><summary style={{cursor:"pointer"}}>Competition rules snapshot</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",background:"#0e0b16",padding:10,borderRadius:8}}>{JSON.stringify(item.rules_snapshot,null,2)}</pre></details>
   {challenge&&<label style={{display:"block",fontSize:11,color:"#c5bbd0",marginTop:14}}>Verified winner side<select value={winnerSide[item.id]||""} onChange={e=>setWinnerSide(v=>({...v,[item.id]:e.target.value}))} style={inputStyle}><option value="">Select verified winner side</option><option value="challenger">Challenger</option><option value="challenged">Challenged player/team</option></select></label>}
   {match&&<label style={{display:"block",fontSize:11,color:"#c5bbd0",marginTop:14}}>Verified winning registration<select value={winnerRegistration[item.id]||""} onChange={e=>setWinnerRegistration(v=>({...v,[item.id]:e.target.value}))} style={inputStyle}><option value="">Select verified winner</option>{match.participant_one_id&&<option value={match.participant_one_id}>Side 1</option>}{match.participant_two_id&&<option value={match.participant_two_id}>Side 2</option>}</select></label>}
   <label style={{display:"block",fontSize:11,color:"#c5bbd0",marginTop:12}}>Review notes<textarea rows={3} value={notes[item.id]||""} onChange={e=>setNotes(v=>({...v,[item.id]:e.target.value}))} placeholder="Describe what you checked and why this decision is justified..." style={inputStyle}/></label>
   <label style={{display:"block",fontSize:11,color:"#c5bbd0",marginTop:10}}>Decision<select value={decision[item.id]||"verified"} onChange={e=>setDecision(v=>({...v,[item.id]:e.target.value}))} style={inputStyle}><option value="verified">Verify result and finalize</option><option value="review_required">Request more evidence</option><option value="rejected">Reject evidence / dispute result</option></select></label>
   <button disabled={busy===item.id} onClick={()=>review(item)} style={{marginTop:12,border:0,borderRadius:8,padding:"11px 15px",background:"#8547e8",color:"white",fontWeight:800}}>{busy===item.id?"Saving...":"Save verification decision"}</button>
  </article>;
 })}</div>}
 </div></main>;
}
const inputStyle:React.CSSProperties={display:"block",width:"100%",boxSizing:"border-box",padding:11,marginTop:6,borderRadius:8,border:"1px solid #40334f",background:"#090811",color:"white"};
