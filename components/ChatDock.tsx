"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircle, Minus, Send, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type ChatRow={id:string;player_id:string;message:string;created_at:string};
export default function ChatDock(){
 const supabase=useMemo(()=>createClient(),[]);const [userId,setUserId]=useState("");const [open,setOpen]=useState(false);const [minimized,setMinimized]=useState(true);const [messages,setMessages]=useState<ChatRow[]>([]);const [draft,setDraft]=useState("");const [sending,setSending]=useState(false);const bottom=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  let alive=true;
  async function load(user:string){setUserId(user);const {data:rows}=await supabase.from("community_chat_messages").select("id,player_id,message,created_at").order("created_at",{ascending:false}).limit(35);if(alive)setMessages(((rows||[]) as ChatRow[]).reverse());}
  supabase.auth.getUser().then(({data})=>{if(alive&&data.user)load(data.user.id);});
  const {data:listener}=supabase.auth.onAuthStateChange((_event,session)=>{if(session?.user)load(session.user.id);else{setUserId("");setMessages([]);}});
  return()=>{alive=false;listener.subscription.unsubscribe();};
 },[supabase]);
 useEffect(()=>{if(!userId)return;const channel=supabase.channel("vypr-chat-dock").on("postgres_changes",{event:"INSERT",schema:"public",table:"community_chat_messages"},payload=>{const row=payload.new as ChatRow;setMessages(v=>v.some(m=>m.id===row.id)?v:[...v,row].slice(-50));}).on("postgres_changes",{event:"DELETE",schema:"public",table:"community_chat_messages"},payload=>{const deleted=payload.old as {id?:string};if(deleted.id)setMessages(v=>v.filter(m=>m.id!==deleted.id));}).subscribe();return()=>{supabase.removeChannel(channel);};},[userId,supabase]);
 useEffect(()=>{if(open&&!minimized)bottom.current?.scrollIntoView({behavior:"smooth"});},[messages,open,minimized]);
 async function send(e:React.FormEvent){e.preventDefault();if(!draft.trim()||!userId)return;setSending(true);const {data,error}=await supabase.from("community_chat_messages").insert({player_id:userId,message:draft.trim()}).select("id,player_id,message,created_at").single();if(!error&&data){setMessages(v=>[...v,data as ChatRow].slice(-50));setDraft("");}setSending(false);}
 if(!userId)return null;
 return <div style={{position:"fixed",right:18,bottom:18,zIndex:90,fontFamily:"Arial,sans-serif"}}>
 {!open?<button onClick={()=>{setOpen(true);setMinimized(false);}} style={{border:0,borderRadius:30,background:"#8547e8",color:"white",padding:"13px 17px",display:"flex",gap:9,alignItems:"center",boxShadow:"0 8px 30px #0008"}}><MessageCircle size={17}/> VYPR Chat</button>:
 <section style={{width:"min(350px,calc(100vw - 28px))",height:minimized?54:440,display:"flex",flexDirection:"column",background:"#15111f",border:"1px solid #68498b",borderRadius:14,overflow:"hidden",boxShadow:"0 18px 55px #000b"}}>
 <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"13px 14px",background:"#21172e",color:"white"}}><b style={{display:"flex",gap:8,alignItems:"center"}}><MessageCircle size={16}/> VYPR Community</b><span style={{display:"flex",gap:6}}><button aria-label="Minimize chat" onClick={()=>setMinimized(v=>!v)} style={{background:"none",border:0,color:"white"}}><Minus size={16}/></button><button aria-label="Close chat" onClick={()=>setOpen(false)} style={{background:"none",border:0,color:"white"}}><X size={16}/></button></span></header>
 {!minimized&&<><div style={{padding:"8px 12px",borderBottom:"1px solid #342544"}}><Link href="/community" style={{color:"#c7a8ff",fontSize:11}}>Open full community chat</Link> · <Link href="/messages" style={{color:"#c7a8ff",fontSize:11}}>Direct messages</Link></div>
 <div style={{flex:1,overflowY:"auto",padding:12,display:"flex",flexDirection:"column",gap:8}}>{messages.map(m=><div key={m.id} style={{alignSelf:m.player_id===userId?"flex-end":"flex-start",maxWidth:"88%",background:m.player_id===userId?"#4d2b75":"#211b2b",borderRadius:10,padding:"8px 10px",color:"white",fontSize:12}}><div style={{color:"#d4b7f7",fontSize:9,marginBottom:3}}>{m.player_id===userId?"You":"VYPR Player"}</div><div style={{whiteSpace:"pre-wrap"}}>{m.message}</div></div>)}<div ref={bottom}/></div>
 <form onSubmit={send} style={{display:"flex",gap:7,padding:10,borderTop:"1px solid #342544"}}><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={1000} placeholder="Message the community..." style={{flex:1,minWidth:0,background:"#090811",border:"1px solid #40334f",borderRadius:8,padding:10,color:"white",fontSize:12}}/><button disabled={sending||!draft.trim()} style={{border:0,borderRadius:8,background:"#8547e8",color:"white",padding:"0 12px"}}><Send size={15}/></button></form></>}
 </section>}
 </div>;
}
