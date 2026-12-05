"use client";
import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Loader2, Plus, ShieldCheck, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type VEvent = { id:string; title:string; description:string; game_title:string; event_type:string; starts_at:string; ends_at:string|null; entry_type:string; entry_points:number; rewards_points:number; cash_prize_cents:number; prize_funding:string; match_type:string; max_players:number|null; status:string; created_at:string };
const input:React.CSSProperties={width:"100%",boxSizing:"border-box",padding:11,borderRadius:8,border:"1px solid #3a304b",background:"#100d18",color:"#fff"};
const panel:React.CSSProperties={background:"#15111f",border:"1px solid #342544",borderRadius:14,padding:18};
const eventMatchTypes: Record<string, string[]> = {
 "Call of Duty: Warzone": ["Duos (1v1 competition)", "Quads (2v2 competition)", "Custom"],
 "Call of Duty: Modern Warfare III": ["1v1", "2v2", "3v3", "4v4", "5v5", "6v6", "Custom"],
 "Call of Duty: Black Ops 6": ["1v1", "2v2", "3v3", "4v4", "5v5", "6v6", "Custom"],
 "Call of Duty: Black Ops 7": ["1v1", "2v2", "3v3", "4v4", "5v5", "6v6", "Custom"],
 "NBA 2K26": ["1v1", "2v2", "3v3", "5v5", "Custom"],
 "Madden NFL 26": ["1v1", "Custom"],
 "EA SPORTS FC 26": ["1v1", "2v2", "Custom"],
 "WWE 2K26": ["1v1", "2v2 Tag Team", "Triple Threat", "Fatal 4-Way", "Custom"],
 "NHL 26": ["1v1", "3v3", "6v6", "Custom"],
 "Dead by Daylight": ["1 Killer vs 4 Survivors", "1v1 Killer Challenge", "Custom"],
 "Rainbow Six Siege": ["1v1", "2v2", "3v3", "4v4", "5v5", "Custom"],
 "Counter-Strike 2": ["1v1", "2v2", "3v3", "5v5", "Custom"],
 "Community / All Games": ["1v1", "2v2", "3v3", "4v4", "5v5", "6v6", "Custom"],
};

export default function EventsPage(){
 const supabase=useMemo(()=>createClient(),[]); const [userId,setUserId]=useState(""); const [isAdmin,setIsAdmin]=useState(false);
 const [events,setEvents]=useState<VEvent[]>([]); const [registrations,setRegistrations]=useState<Record<string,string>>({}); const [eventPlayers,setEventPlayers]=useState<Record<string,{id:string;name:string}[]>>({}); const [winnerSelections,setWinnerSelections]=useState<Record<string,string>>({});
 const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [busyId,setBusyId]=useState(""); const [notice,setNotice]=useState(""); const [holidayEnabled,setHolidayEnabled]=useState(false);
 const [form,setForm]=useState({title:"",description:"",game:"Call of Duty: Warzone",type:"tournament",matchType:"Solo (1v1)",starts:"",entry:"free",points:"0",rewards:"0",cashPrize:"0",funding:"vypr_funded",maxPlayers:"32"});
 async function loadEvents(uid:string,admin:boolean){
   const {data,error}=await supabase.from("vypr_events").select("*").order("starts_at",{ascending:true});
   if(error)setNotice("Couldn't load events: "+error.message); else {
    const rows=(data||[]) as VEvent[];setEvents(rows);
    if(rows.length){
     const {data:regs}=await supabase.from("vypr_event_registrations").select("event_id,player_id,status").in("event_id",rows.map(row=>row.id));
     const own:Record<string,string>={};(regs||[]).filter((r:any)=>r.player_id===uid).forEach((r:any)=>{own[r.event_id]=r.status;});setRegistrations(own);
     if(admin){
      const playerIds=[...new Set((regs||[]).filter((r:any)=>r.status==="registered").map((r:any)=>r.player_id))];
      const {data:profiles}=playerIds.length?await supabase.from("profiles").select("id,username,display_name").in("id",playerIds):{data:[]};
      const names:Record<string,string>={};(profiles||[]).forEach((p:any)=>{names[p.id]=p.display_name||p.username||"Player";});
      const grouped:Record<string,{id:string;name:string}[]>={};
      (regs||[]).filter((r:any)=>r.status==="registered").forEach((r:any)=>{if(!grouped[r.event_id])grouped[r.event_id]=[];grouped[r.event_id].push({id:r.player_id,name:names[r.player_id]||"Player"});});
      setEventPlayers(grouped);
     }
    }
   }
   setLoading(false);
  }
  useEffect(()=>{let active=true;(async()=>{const {data}=await supabase.auth.getUser();if(!active)return;if(!data.user){window.location.href="/login";return;}setUserId(data.user.id);const {data:adminData}=await supabase.rpc("is_vypr_admin");const admin=adminData===true;setIsAdmin(admin);const {data:setting}=await supabase.from("vypr_platform_settings").select("setting_value").eq("setting_key","holiday_theme").maybeSingle();setHolidayEnabled(Boolean((setting?.setting_value as any)?.enabled));await loadEvents(data.user.id,admin);})();return()=>{active=false;};},[supabase]);
 async function publishEvent(e:FormEvent){e.preventDefault();if(!userId||!form.starts)return;setSaving(true);setNotice("");const {error}=await supabase.from("vypr_events").insert({title:form.title.trim(),description:[form.description.trim(),...(form.game==="Call of Duty: Warzone"?["WARZONE RULES: Duos is a 1v1 competition; Quads is a 2v2 team competition. Higher kill count wins if neither side has been eliminated first. A player or team eliminated before the opposing side automatically loses. Each player is allowed one redeploy per round."]:[])].filter(Boolean).join("\n\n"),game_title:form.game,match_type:form.matchType,event_type:form.type,starts_at:new Date(form.starts).toISOString(),entry_type:form.entry,entry_points:Number(form.points)||0,rewards_points:Number(form.rewards)||0,cash_prize_cents:Math.round((Number(form.cashPrize)||0)*100),prize_funding:form.funding,max_players:form.maxPlayers?Number(form.maxPlayers):null,status:"published",created_by:userId});if(error)setNotice("Couldn't publish event: "+error.message);else{setNotice("Event published. Players will receive a notification.");setForm(v=>({...v,title:"",description:"",starts:"",matchType:(eventMatchTypes[v.game]||["Custom"])[0]}));await loadEvents(userId,isAdmin);}setSaving(false);}
 async function changeStatus(id:string,status:string){setBusyId(id);const {error}=await supabase.from("vypr_events").update({status,updated_at:new Date().toISOString()}).eq("id",id);if(error)setNotice("Couldn't update event: "+error.message);else{setNotice(status==="published"?"Event published.":"Event updated.");await loadEvents(userId,isAdmin);}setBusyId("");}
 async function register(id:string){setBusyId(id);setNotice("");const {data,error}=await supabase.rpc("register_for_vypr_event",{p_event_id:id});if(error)setNotice(error.message);else{setRegistrations(v=>({...v,[id]:data?.status||"registered"}));setNotice(data?.status==="waitlisted"?"You're on the waitlist.":"You're registered. See you in the arena!");}setBusyId("");}
 async function completeEvent(id:string){
   const winner=winnerSelections[id];if(!winner){setNotice("Choose a registered winner first.");return;}
   setBusyId(id);setNotice("");
   const {data,error}=await supabase.rpc("complete_vypr_event",{p_event_id:id,p_winner_player_id:winner});
   if(error)setNotice("Could not complete event: "+error.message);
   else{setNotice("Event completed. "+(data?.match_points_awarded||0)+" Match Points awarded to the winner.");await loadEvents(userId,isAdmin);}
   setBusyId("");
  }
  async function toggleHoliday(enabled:boolean){setHolidayEnabled(enabled);const {error}=await supabase.from("vypr_platform_settings").update({setting_value:{enabled,theme:"christmas"},updated_by:userId,updated_at:new Date().toISOString()}).eq("setting_key","holiday_theme");if(error){setHolidayEnabled(!enabled);setNotice("Couldn't update seasonal theme: "+error.message);}else setNotice(enabled?"Holiday theme enabled.":"Holiday theme disabled.");}
 return <main style={{minHeight:"100vh",background:"#090811",color:"#f7f2ff",padding:"24px 16px 60px",fontFamily:"Arial,sans-serif"}}><div style={{maxWidth:1040,margin:"0 auto"}}>
 <Link href="/" style={{color:"#c7a8ff",textDecoration:"none",display:"inline-flex",gap:8,alignItems:"center",marginBottom:24}}><ArrowLeft size={16}/> Back to VYPR</Link>
 <div style={{color:"#b58af3",letterSpacing:3,fontSize:11,fontWeight:800}}>COMPETE · COMMUNITY CALENDAR</div><h1 style={{fontSize:40,margin:"8px 0"}}>VYPR Events</h1><p style={{color:"#aaa2b8",lineHeight:1.7}}>Daily match nights, tournaments, community events, and special competitions—all in one place.</p>
 {notice&&<div role="status" style={{...panel,margin:"18px 0",color:"#d9c7f4"}}>{notice}</div>}
 {isAdmin&&<section style={{...panel,margin:"22px 0"}}><div style={{display:"flex",gap:8,alignItems:"center",color:"#c8a8ff",fontSize:11,letterSpacing:2,fontWeight:800}}><ShieldCheck size={16}/> ADMIN EVENT CONTROL</div><h2 style={{margin:"8px 0 14px"}}>Publish an event</h2>
 <form onSubmit={publishEvent} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
 <label style={{fontSize:12}}>Event title<input required minLength={3} maxLength={120} style={input} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
 <label style={{fontSize:12}}>Game<select style={input} value={form.game} onChange={e=>setForm({...form,game:e.target.value,matchType:(eventMatchTypes[e.target.value]||["Custom"])[0]})}>{Object.keys(eventMatchTypes).map(g=><option key={g}>{g}</option>)}</select></label>
 <label style={{fontSize:12}}>Match type<select required style={input} value={form.matchType} onChange={e=>setForm({...form,matchType:e.target.value})}>{(eventMatchTypes[form.game]||["Custom"]).map(m=><option key={m}>{m}</option>)}</select></label>{form.game==="Call of Duty: Warzone"&&<p style={{gridColumn:"1 / -1",color:"#b9a7cb",fontSize:11,margin:"-4px 0 0",lineHeight:1.6}}>Warzone format: Duos is a 1v1 competition; Quads is a 2v2 team competition. Higher kill count wins. A player/team eliminated first automatically loses. Each player gets one redeploy per round.</p>}
 <label style={{fontSize:12}}>Event type<select style={input} value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value="tournament">Tournament</option><option value="daily_match">Daily match</option><option value="community">Community event</option><option value="special">Special event</option></select></label>
 <label style={{fontSize:12}}>Start date & time<input required type="datetime-local" style={input} value={form.starts} onChange={e=>setForm({...form,starts:e.target.value})}/></label>
 <label style={{fontSize:12}}>Entry type<select style={input} value={form.entry} onChange={e=>setForm({...form,entry:e.target.value})}><option value="free">Free entry</option><option value="match_points">Match Points entry</option></select></label>
 {form.entry==="match_points"&&<label style={{fontSize:12}}>Match Points entry<input type="number" min="1" max="100000" style={input} value={form.points} onChange={e=>setForm({...form,points:e.target.value})}/></label>}
 <label style={{fontSize:12}}>Match Points prize<input type="number" min="0" max="1000000" style={input} value={form.rewards} onChange={e=>setForm({...form,rewards:e.target.value})}/></label>
 <label style={{fontSize:12}}>Cash prize (USD)<input type="number" min="0" step="0.01" style={input} value={form.cashPrize} onChange={e=>setForm({...form,cashPrize:e.target.value})}/></label>
 <label style={{fontSize:12}}>Prize funding<select style={input} value={form.funding} onChange={e=>setForm({...form,funding:e.target.value})}><option value="vypr_funded">Funded by VYPR</option><option value="entry_funded">Funded by eligible entries</option></select></label>
 <label style={{fontSize:12}}>Player limit<input type="number" min="2" max="10000" style={input} value={form.maxPlayers} onChange={e=>setForm({...form,maxPlayers:e.target.value})}/></label>
 <label style={{fontSize:12,gridColumn:"1 / -1"}}>Event details<textarea required minLength={3} maxLength={4000} rows={3} style={input} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
 <button disabled={saving} type="submit" style={{border:0,borderRadius:8,padding:13,color:"white",background:"#8547e8",fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",gap:8}}><Plus size={16}/>{saving?"Publishing...":"Publish event"}</button></form>
 <p style={{color:"#a99bb8",fontSize:11,lineHeight:1.6,marginBottom:0}}>Cash prizes can be planned and displayed, but VYPR cannot collect cash entries or send cash payouts until the payment provider approves the model and the live wallet integration is enabled.</p>
 <div style={{borderTop:"1px solid #342544",marginTop:18,paddingTop:16,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><b>Seasonal theme</b><div style={{color:"#a99bb8",fontSize:11}}>Enable or disable the Christmas theme across the platform.</div></div><label style={{display:"flex",alignItems:"center",gap:8,fontSize:12}}><input type="checkbox" checked={holidayEnabled} onChange={e=>toggleHoliday(e.target.checked)}/> Christmas theme {holidayEnabled?"On":"Off"}</label></div></section>}
 {loading?<p style={{color:"#aaa2b8"}}><Loader2 size={16}/> Loading events...</p>:events.length===0?<div style={{...panel,textAlign:"center",padding:44}}><CalendarDays size={30} color="#b58af3"/><h2>No events scheduled yet</h2><p style={{color:"#aaa2b8"}}>Check back soon for VYPR match nights and tournaments.</p></div>:
 <div style={{display:"grid",gap:14}}>{events.map(ev=><article key={ev.id} style={{...panel,opacity:ev.status==="cancelled" ? 0.65 : 1}}>
 <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><div style={{color:"#b58af3",fontSize:10,letterSpacing:2,textTransform:"uppercase"}}>{ev.event_type.replace("_"," ")} · {ev.game_title} · {ev.match_type || "Open format"}</div><h2 style={{margin:"7px 0"}}>{ev.title}</h2></div><span style={{color:ev.status==="published"?"#8ee0b2":"#c2a5e8",fontSize:11,textTransform:"uppercase"}}>{ev.status}</span></div>
 <p style={{color:"#c5bbd0",lineHeight:1.7,whiteSpace:"pre-wrap"}}>{ev.description}</p>
 <div style={{display:"flex",gap:18,flexWrap:"wrap",color:"#aaa2b8",fontSize:12}}><span><CalendarDays size={14} style={{verticalAlign:"middle",marginRight:5}}/>{new Date(ev.starts_at).toLocaleString()}</span><span><Users size={14} style={{verticalAlign:"middle",marginRight:5}}/>{ev.max_players?ev.max_players+" player limit":"Open registration"}</span><span>{ev.entry_type==="free"?"Free entry":ev.entry_points.toLocaleString()+" Match Points"}</span>{ev.rewards_points>0&&<span>{ev.rewards_points.toLocaleString()} Match Points prize</span>}{ev.cash_prize_cents>0&&<span>${(ev.cash_prize_cents/100).toFixed(2)} cash prize · {ev.prize_funding==="vypr_funded"?"VYPR funded":"entry funded"}</span>}</div>
 <div style={{display:"flex",gap:8,marginTop:16,flexWrap:"wrap"}}>{ev.status==="published"&&["free","match_points"].includes(ev.entry_type)&&!registrations[ev.id]&&<button disabled={busyId===ev.id} onClick={()=>register(ev.id)} style={{border:0,borderRadius:8,padding:"10px 14px",background:"#8547e8",color:"white",fontWeight:800}}>{busyId===ev.id?"Working...":ev.entry_type==="free"?"Register free":`Register — ${ev.entry_points.toLocaleString()} Match Points`}</button>}{registrations[ev.id]&&<span style={{color:"#9be5b7",fontSize:12,padding:10}}>{registrations[ev.id]==="waitlisted"?"Waitlisted":registrations[ev.id]==="cancelled"?"Registration cancelled":"You're registered"}</span>}{isAdmin&&<button disabled={busyId===ev.id} onClick={()=>changeStatus(ev.id,ev.status==="published"?"cancelled":"published")} style={{border:"1px solid #5b4770",borderRadius:8,padding:"10px 14px",background:"#21172e",color:"#e6d7f7"}}>{ev.status==="published"?"Cancel event":"Publish again"}</button>}</div>{isAdmin&&ev.status==="published"&&(eventPlayers[ev.id]?.length||0)>0&&<div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginTop:12,paddingTop:12,borderTop:"1px solid #342544"}}><select value={winnerSelections[ev.id]||""} onChange={e=>setWinnerSelections(v=>({...v,[ev.id]:e.target.value}))} style={{...input,maxWidth:300}}><option value="">Choose event winner</option>{eventPlayers[ev.id].map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><button disabled={busyId===ev.id} onClick={()=>completeEvent(ev.id)} style={{border:0,borderRadius:8,padding:"10px 14px",background:"#8547e8",color:"white",fontWeight:800}}>{busyId===ev.id?"Working...":"Complete & award Match Points"}</button><small style={{color:"#a99bb8"}}>Cash prizes remain pending provider approval.</small></div>}</article>)}</div>}
 <p style={{color:"#766c84",fontSize:11,marginTop:28}}>VYPR events are governed by the <Link href="/terms" style={{color:"#b58af3"}}>Terms & Conditions</Link> and <Link href="/refund-policy" style={{color:"#b58af3"}}>Refund Policy</Link>.</p>
 </div></main>;
}
