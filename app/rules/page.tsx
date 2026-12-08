"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ShieldCheck, Trophy } from "lucide-react";
import { getGameRuleCatalog, getChallengeRuleDetails } from "@/lib/challenge-rules";

const catalog = getGameRuleCatalog();
const gameNames = Object.keys(catalog);
const intro = [
  ["Evidence first", "Every result needs evidence. Use screenshots, replay files, or an approved game-data connection when available. A matching pair of player reports is not, by itself, proof of the match result."],
  ["Disputes and review", "If evidence is missing, unclear, or conflicts with another source, the result is held for VYPR admin review. Match Points and tournament advancement must not be finalized while a result is under review."],
  ["Rules are locked per competition", "The rules shown when a competition is created are the rules that apply to that competition. Later updates to VYPR's general rules do not silently change an active or completed match."]
];
export default function RulesPage(){
 const [game,setGame]=useState(gameNames[0]);
 const modes=useMemo(()=>Object.keys(catalog[game]||{}),[game]);
 const [mode,setMode]=useState(modes[0]||"Custom");
 const details=getChallengeRuleDetails(game,mode);
 return <main style={{minHeight:"100vh",background:"#090811",color:"#f7f2ff",padding:"24px 16px 60px",fontFamily:"Arial,sans-serif"}}><div style={{maxWidth:980,margin:"0 auto"}}>
 <Link href="/" style={{color:"#c7a8ff",textDecoration:"none",display:"inline-flex",gap:8,alignItems:"center",marginBottom:24}}><ArrowLeft size={16}/> Back to VYPR</Link>
 <div style={{color:"#b58af3",letterSpacing:3,fontSize:11,fontWeight:800}}>THE VYPR PLAYBOOK</div><h1 style={{fontSize:40,margin:"8px 0"}}>Rules & Match Formats</h1><p style={{color:"#aaa2b8",lineHeight:1.7}}>Know the setup, scoring, win conditions, loss conditions, and evidence requirements before you enter a competition.</p>
 <div style={{display:"grid",gap:12,marginTop:20}}>{intro.map(([title,body],i)=><section key={title} style={{background:"#15111f",border:"1px solid #342544",borderRadius:12,padding:16}}><div style={{color:"#b58af3",fontSize:10,letterSpacing:2}}>0{i+1}</div><h2 style={{margin:"7px 0"}}>{title}</h2><p style={{color:"#c5bbd0",lineHeight:1.7,margin:0}}>{body}</p></section>)}</div>
 <section style={{background:"#15111f",border:"1px solid #493064",borderRadius:14,padding:18,marginTop:22}}>
 <h2 style={{marginTop:0}}>Game-specific rules</h2><p style={{color:"#aaa2b8",fontSize:13}}>Choose a featured game and match type to see exactly how that format is played.</p>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
 <label style={{fontSize:12,color:"#c5bbd0"}}>Featured game<select value={game} onChange={e=>{const next=e.target.value;setGame(next);setMode(Object.keys(catalog[next]||{})[0]||"Custom");}} style={selectStyle}>{gameNames.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
 <label style={{fontSize:12,color:"#c5bbd0"}}>Mode / match type<select value={mode} onChange={e=>setMode(e.target.value)} style={selectStyle}>{modes.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
 </div>
 <div style={{marginTop:18,display:"grid",gap:12}}>
 {([["What this match is",details.summary],["How to set it up",details.setup],["How scoring works",details.scoring],["How to win",details.winCondition],["How to lose / disqualification",details.lossCondition],["How VYPR verifies it",details.verification]] as const).map(([title,body])=><div key={title} style={{background:"#0e0b16",borderRadius:9,padding:14}}><h3 style={{fontSize:14,margin:"0 0 7px",color:"#e8d8f7"}}>{title}</h3><p style={{margin:0,color:"#c5bbd0",fontSize:13,lineHeight:1.7}}>{body}</p></div>)}
 </div>
 </section>
 <section style={{background:"#15111f",border:"1px solid #342544",borderRadius:12,padding:18,marginTop:14}}><h2 style={{marginTop:0}}>General competition standards</h2><ul style={{color:"#c5bbd0",lineHeight:1.8,paddingLeft:20}}><li>Use only the game, mode, roster, and settings published for the competition.</li><li>Do not cheat, collude, share accounts, manipulate screenshots, exploit bugs, or interfere with another player's match.</li><li>Do not revive or buy back an opponent or teammate when the published format prohibits it.</li><li>Do not leave a match early unless the rules or an administrator permit it.</li><li>Report disconnects, unexpected game behavior, and rule violations promptly.</li><li>A draw, incomplete match, or unsupported evidence is not automatically awarded to either side.</li><li>Some formats are documented but not selectable in standard two-side tournament brackets yet, including Dead by Daylight 1 Killer vs 4 Survivors and WWE Triple Threat, Fatal 4-Way, and Royal Rumble. These require dedicated asymmetric or multi-entrant bracket support before VYPR can host them as standard tournaments.</li></ul></section>
 <div style={{display:"flex",gap:16,flexWrap:"wrap",marginTop:20}}><Link href="/tournaments" style={{color:"#c7a8ff"}}><Trophy size={15} style={{verticalAlign:"middle",marginRight:5}}/>Tournaments</Link><Link href="/events" style={{color:"#c7a8ff"}}><BookOpen size={15} style={{verticalAlign:"middle",marginRight:5}}/>Events</Link><Link href="/support" style={{color:"#c7a8ff"}}><ShieldCheck size={15} style={{verticalAlign:"middle",marginRight:5}}/>Help & Support</Link></div>
 </div></main>;
}
const selectStyle:React.CSSProperties={display:"block",width:"100%",padding:11,marginTop:6,borderRadius:8,border:"1px solid #40334f",background:"#090811",color:"white"};
