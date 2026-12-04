"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type ChatMessage = {
  id: string;
  player_id: string;
  message: string;
  created_at: string;
};

export default function CommunityChatPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [player, setPlayer] = useState<any>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!alive) return;
      if (!data.user) router.replace("/login");
      else setPlayer(data.user);
    });
    return () => { alive = false; };
  }, [router, supabase]);

  async function loadMessages() {
    const { data, error: loadError } = await supabase
      .from("community_chat_messages")
      .select("id,player_id,message,created_at")
      .order("created_at", { ascending: true })
      .limit(150);
    if (loadError) { setError(loadError.message); setLoading(false); return; }
    const rows = (data || []) as ChatMessage[];
    setMessages(rows);
    const ids = Array.from(new Set(rows.map(row => row.player_id)));
    if (ids.length) {
      const { data: people } = await supabase.from("profiles").select("id,username,display_name").in("id", ids);
      const next: Record<string, string> = {};
      (people || []).forEach((p: any) => { next[p.id] = p.display_name || p.username || "VYPR Player"; });
      setNames(next);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (!player?.id) return;
    loadMessages();
    const channel = supabase.channel("vypr-community-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_chat_messages" }, () => { loadMessages(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [player?.id, supabase]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const message = draft.trim();
    if (!message || !player?.id || sending) return;
    setSending(true);
    setError("");
    const { error: sendError } = await supabase.from("community_chat_messages").insert({ player_id: player.id, message });
    if (sendError) setError(sendError.message);
    else setDraft("");
    setSending(false);
  }

  return (
    <main style={{minHeight:"100vh",background:"#090811",color:"#f7f2ff",padding:"24px 16px",fontFamily:"Arial,sans-serif"}}>
      <div style={{maxWidth:900,margin:"0 auto"}}>
        <button onClick={() => router.push("/")} style={{background:"none",border:0,color:"#bd9aff",cursor:"pointer",padding:"8px 0"}}>← Back to VYPR</button>
        <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",margin:"16px 0 22px"}}>
          <div><div style={{fontSize:11,letterSpacing:3,color:"#a879ff",fontWeight:800}}>VYPR COMMUNITY</div><h1 style={{fontSize:32,margin:"8px 0"}}>Open Chat</h1><p style={{color:"#aaa2b8",margin:0}}>Find teammates. Set up friendly matches. Talk gaming.</p></div>
          <span style={{border:"1px solid #315b48",borderRadius:30,padding:"8px 12px",fontSize:12,color:"#8ee0ae"}}>● LIVE COMMUNITY</span>
        </header>
        <section style={{border:"1px solid #302344",borderRadius:16,background:"#13101d",overflow:"hidden"}}>
          <div style={{padding:14,borderBottom:"1px solid #302344",color:"#c5b6d8",fontSize:13}}>Be respectful. Don't share personal information. Keep it about games and the community.</div>
          <div style={{height:"min(62vh,620px)",minHeight:300,overflowY:"auto",padding:18,display:"flex",flexDirection:"column",gap:14}}>
            {loading ? <p style={{color:"#aaa2b8"}}>Loading community messages…</p> : messages.length ? messages.map(m => <article key={m.id} style={{maxWidth:"85%",alignSelf:m.player_id===player?.id?"flex-end":"flex-start",background:m.player_id===player?.id?"#302044":"#201a2b",border:"1px solid #40334f",borderRadius:12,padding:"10px 13px"}}>
              <div style={{fontSize:11,color:"#bd9aff",fontWeight:800,marginBottom:5}}>{m.player_id===player?.id?"You":names[m.player_id]||"VYPR Player"}</div>
              <div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{m.message}</div>
              <div style={{fontSize:10,color:"#968aa5",marginTop:6,textAlign:"right"}}>{new Date(m.created_at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</div>
            </article>) : <div style={{margin:"auto",textAlign:"center",color:"#aaa2b8"}}><h3 style={{color:"#fff"}}>The room is open.</h3><p>Start the conversation and help build the VYPR community.</p></div>}
            <div ref={bottomRef}/>
          </div>
          {error && <p role="alert" style={{color:"#ff9aab",padding:"0 16px"}}>{error}</p>}
          <form onSubmit={sendMessage} style={{display:"flex",gap:10,padding:14,borderTop:"1px solid #302344"}}>
            <input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={1000} placeholder="Say something to the VYPR community…" style={{flex:1,minWidth:0,padding:14,borderRadius:9,border:"1px solid #40334f",background:"#090811",color:"#fff"}}/>
            <button disabled={sending||!draft.trim()} type="submit" style={{border:0,borderRadius:9,padding:"0 20px",background:"#8547e8",color:"#fff",fontWeight:800,cursor:"pointer",opacity:sending||!draft.trim()?0.5:1}}>{sending?"Sending…":"Send"}</button>
          </form>
        </section>
      </div>
    </main>
  );
}
