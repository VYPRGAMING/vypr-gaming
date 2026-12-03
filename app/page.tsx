 "use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, Bell, ChevronDown, CircleHelp, Gamepad2,
  LayoutDashboard, Medal, Plus, Search, ShieldCheck, Swords, Trophy,
  Users, Wallet, Zap, Menu, X, Clock3, CheckCircle2, LockKeyhole
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
const games = [
  { name: "Call of Duty", short: "COD", genre: "FPS", tone: "cod", players: "2,481", mode: "1v1 · 2v2 · Teams" },
  { name: "Fortnite", short: "FN", genre: "Battle Royale", tone: "fortnite", players: "1,932", mode: "Build · Zero Build" },
  { name: "NBA 2K", short: "2K", genre: "Sports", tone: "nba", players: "1,104", mode: "1v1 · 3v3 · 5v5" },
  { name: "Madden", short: "M", genre: "Sports", tone: "madden", players: "876", mode: "Head-to-head" },
  { name: "Rocket League", short: "RL", genre: "Sports", tone: "rocket", players: "742", mode: "1v1 · 2v2 · 3v3" },
  { name: "Apex Legends", short: "APX", genre: "FPS", tone: "apex", players: "639", mode: "Duos · Trios" },
];
const initialMatches = [
  { id: 1, game: "Call of Duty", mode: "1v1 · Search & Destroy", host: "xNova", platform: "PS5", stake: "Practice", status: "Open", skill: "Advanced" },
  { id: 2, game: "NBA 2K", mode: "Head-to-head · 4 min quarters", host: "Buckets24", platform: "Xbox", stake: "Practice", status: "Open", skill: "Intermediate" },
  { id: 3, game: "Rocket League", mode: "2v2 · Best of 3", host: "AirDribble", platform: "PC", stake: "Practice", status: "Open", skill: "Expert" },
];
type DirectoryProfile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  country: string | null;
  region: string | null;
  favorite_games: string[] | null;
};
export default function Home() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [player, setPlayer] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
const [username, setUsername] = useState("");
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setPlayer(data.user);
        setAuthLoading(false);
      } else {
        router.replace("/login");
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          setPlayer(session.user);
          setAuthLoading(false);
        } else {
          router.replace("/login");
        }
      }
    );

    return () => listener.subscription.unsubscribe();
  }, [supabase, router]);
 const [active, setActive] = useState("Discover");

   const [directoryProfiles, setDirectoryProfiles] = useState<DirectoryProfile[]>([]);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState("");

  useEffect(() => {
    if (active !== "Players") return;

    let isActive = true;

    async function loadDirectory() {
      setDirectoryLoading(true);
      setDirectoryError("");

      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, country, region, favorite_games")
        .eq("is_public", true)
        .order("username", { ascending: true });

      if (!isActive) return;

      if (error) {
        setDirectoryError(error.message);
      } else {
        setDirectoryProfiles((data || []) as DirectoryProfile[]);
      }

      setDirectoryLoading(false);
    }

    loadDirectory();

    return () => {
      isActive = false;
    };
  }, [active, supabase]);

  const filteredDirectory = useMemo(() => {
    const search = directoryQuery.trim().toLowerCase();

    if (!search) return directoryProfiles;

    return directoryProfiles.filter((profile) =>
      [
        profile.username,
        profile.display_name || "",
        ...(profile.favorite_games || []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search)
    );
  }, [directoryProfiles, directoryQuery]);
  
  const [selectedGame, setSelectedGame] = useState("All Games");
  const [matches, setMatches] = useState(initialMatches);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [form, setForm] = useState({ game: "Call of Duty", mode: "1v1", platform: "PlayStation", skill: "Any skill level" });
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => matches.filter(m =>
    (selectedGame === "All Games" || m.game === selectedGame) &&
    (m.game + m.host + m.mode).toLowerCase().includes(query.toLowerCase())
  ), [matches, selectedGame, query]);

  function createChallenge(e: React.FormEvent) {
    e.preventDefault();
    const item = {
      id: Date.now(), game: form.game, mode: form.mode,
      host: "You", platform: form.platform, stake: "Practice",
      status: "Open", skill: form.skill
    };
    setMatches([item, ...matches]);
    setShowCreate(false);
    setActive("My Matches");
    setNotice("Practice challenge created. Real-money features are disabled in this development build.");
    setTimeout(() => setNotice(""), 5000);
  }

  const nav = [
    { label: "Discover", icon: LayoutDashboard },
    { label: "My Matches", icon: Swords },
    { label: "Tournaments", icon: Trophy },
    { label: "Leaderboards", icon: Medal },
    { label: "Players", icon: Users },
  ];
  if (authLoading) {
    return (
      <main className="shell">
        <p>Loading your VYPR account...</p>
      </main>
    );
    }

  if (player && !player.user_metadata?.username) {
    return (
      <main className="shell">
        <section style={{ maxWidth: "420px", margin: "100px auto", padding: "30px", textAlign: "center" }}>
          <h1>Choose Your VYPR Username</h1>
          <p>This is the gamer tag other players will see.</p>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter your username"
            maxLength={20}
          />
          <button
            onClick={async () => {
              const chosenName = username.trim();

              if (chosenName.length < 3) {
                alert("Your username must be at least 3 characters.");
                return;
              }

              const { data, error } = await supabase.auth.updateUser({
                data: { username: chosenName },
              });

              if (error) {
                alert(error.message);
              } else {
                setPlayer(data.user);
              }
            }}
          >
            Save Username
          </button>
        </section>
      </main>
    );
  }

  return (
   <main className="shell">
      <aside className={`sidebar ${mobileNav ? "mobile-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><img src="/vypr-mark.svg" alt="VYPR" /></div><div><b>VYPR</b><span>GAMING</span></div><button className="mobile-close" onClick={() => setMobileNav(false)}><X size={18}/></button></div>
        <div className="side-label">COMPETE</div>
        {nav.map(({label, icon: Icon}) => <button key={label} className={`nav-item ${active === label ? "active" : ""}`} onClick={() => {setActive(label);setMobileNav(false);}}><Icon size={18}/><span>{label}</span>{label === "My Matches" && <i className="nav-count">2</i>}</button>)}
        <div className="side-label space-top">YOUR ACCOUNT</div>
        <button className="nav-item" onClick={() => router.push("/profile")}><Users size={18}/><span>My Profile</span></button>
        <button className="nav-item" onClick={() => setNotice("Wallet is intentionally disabled pending legal and payment-provider approval.")}><Wallet size={18}/><span>Wallet</span><LockKeyhole size={13} className="locked"/></button>
        <div className="sidebar-bottom">
          <div className="status-card"><div className="status-head"><span className="pulse"></span> PLATFORM STATUS</div><b>Development Preview</b><p>Practice matches only. No deposits or cash payouts.</p></div>
          <button className="nav-item" onClick={() => setNotice("Support and help center will be added in a later milestone.")}><CircleHelp size={18}/><span>Help & Support</span></button>
         <div className="user-mini">
  <div className="avatar">
    {(player.user_metadata?.username || player.email || "VG").slice(0, 2).toUpperCase()}
  </div>
  <div>
    <b>{player.user_metadata?.username || player.email?.split("@")[0] || "Player"}</b>
    <span>Signed-in player</span>
  </div>
  <button
    onClick={async () => {
      await supabase.auth.signOut();
     
    router.replace("/login");
    }}
    title="Sign out"
  >
    <LockKeyhole size={16}/>
  </button>
</div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <button className="hamburger" onClick={() => setMobileNav(true)}><Menu/></button>
          <div className="breadcrumb">VYPR <span>/</span> {active}</div>
                    <div className="top-actions">
            <div className="preview-pill"><span></span> SIGNED IN</div>
            <button className="icon-btn" aria-label="Notifications" onClick={() => setNotice("You're all caught up.")}><Bell size={18}/></button>
            <div className="avatar small">
              {(player.user_metadata?.username || "VG").slice(0, 2).toUpperCase()}
            </div>
          </div>
        </header>
        <div className="content">
          <div className="welcome-row">
            <div><div className="eyebrow"><Zap size={13}/> THE NEXT MATCH IS YOURS</div><h1>Find your <em>rival.</em></h1><p className="subhead">Jump into the arena. Prove your skill. Build your legacy.</p></div>
            <button className="primary-btn" onClick={() => setShowCreate(true)}><Plus size={17}/> Create challenge</button>
          </div>

          {notice && <div className="notice"><CheckCircle2 size={17}/>{notice}<button onClick={() => setNotice("")}>×</button></div>}

          <div className="hero">
            <div className="hero-glow"></div><div className="hero-content">
              <div className="hero-tag">WELCOME TO THE ARENA</div>
              <h2>SKILL IS<br/><span>THE CURRENCY.</span></h2>
              <p>Find players. Set the rules. Let the game speak.</p>
              <button className="hero-btn" onClick={() => {setActive("Discover");document.getElementById("open-matches")?.scrollIntoView({behavior:"smooth"});}}>Explore challenges <ArrowUpRight size={16}/></button>
            </div>
            <div className="hero-emblem"><div className="emblem-ring"></div><img className="hero-mark" src="/vypr-mark.svg" alt="VYPR crowned V emblem" /><div className="emblem-caption">VYPR / EST. 2026</div></div>
            <div className="hero-bottom"><span>01 / COMPETE</span><span>02 / CONNECT</span><span>03 / CONQUER</span></div>
          </div>

          <div className="section-heading"><div><div className="eyebrow">CHOOSE YOUR BATTLEGROUND</div><h2>Featured games</h2></div><button className="text-btn" onClick={() => setSelectedGame("All Games")}>View all games <ArrowUpRight size={15}/></button></div>
          <div className="game-grid">
            {games.map(g => <button key={g.name} className={`game-card ${selectedGame === g.name ? "game-selected" : ""}`} onClick={() => {setSelectedGame(selectedGame === g.name ? "All Games" : g.name);document.getElementById("open-matches")?.scrollIntoView({behavior:"smooth"});}}>
              <div className={`game-art ${g.tone}`}><span className="game-short">{g.short}</span><span className="game-genre">{g.genre}</span><div className="art-lines"></div></div>
              <div className="game-info"><b>{g.name}</b><span>{g.mode}</span><small><i className="online-dot"></i>{g.players} players active</small></div>
            </button>)}
          </div>

          <div className="section-heading matches-heading" id="open-matches"><div><div className="eyebrow">LIVE COMMUNITY</div><h2>{active === "My Matches" ? "My challenges" : active === "Tournaments" ? "Tournament center" : active === "Leaderboards" ? "Top competitors" : active === "Players" ? "Find players" : "Open challenges"}</h2></div>
                        {active === "Players" ? (
              <div className="match-tools">
                <div className="search-box">
                  <Search size={16} />
                  <input
                    value={directoryQuery}
                    onChange={(e) => setDirectoryQuery(e.target.value)}
                    placeholder="Search players or games"
                  />
                </div>
              </div>
            ) : (
              <div className="match-tools">
                <div className="search-box">
                  <Search size={16} />
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search matches"
                  />
                </div>
                <select
                  value={selectedGame}
                  onChange={e => setSelectedGame(e.target.value)}
                >
                  <option>All Games</option>
                  {games.map(g => <option key={g.name}>{g.name}</option>)}
                </select>
              </div>
            )}
          </div>
          {active === "Tournaments" ? <div className="empty-panel"><Trophy size={28}/><h3>Tournament hub is being built</h3><p>Brackets, registration, scheduling and results are planned for the next milestone.</p></div> :
           active === "Leaderboards" ? <div className="empty-panel"><Medal size={28}/><h3>Rankings are coming online</h3><p>Verified results will power game-specific player rankings.</p></div> :
                      active === "Players" ? (
             <div className="match-list">
               {directoryLoading ? (
                 <div className="empty-panel">
                   <Users size={28} />
                   <h3>Loading players...</h3>
                   <p>Finding public VYPR profiles.</p>
                 </div>
               ) : directoryError ? (
                 <div className="empty-panel">
                   <Users size={28} />
                   <h3>Couldn't load players</h3>
                   <p>{directoryError}</p>
                 </div>
               ) : filteredDirectory.length ? (
                 filteredDirectory.map((profile) => (
                   <div
                     className="match-row"
                     key={profile.id}
                     style={{ alignItems: "center" }}
                   >
                     <div
                       className="avatar"
                       style={{
                         width: 48,
                         height: 48,
                         minWidth: 48,
                         overflow: "hidden",
                       }}
                     >
                       {profile.avatar_url ? (
                         <img
                           src={profile.avatar_url}
                           alt=""
                           style={{
                             width: "100%",
                             height: "100%",
                             objectFit: "cover",
                           }}
                         />
                       ) : (
                         (profile.display_name || profile.username)
                           .slice(0, 2)
                           .toUpperCase()
                       )}
                     </div>

                     <div className="match-main">
                       <b>{profile.display_name || profile.username}</b>
                       <span>@{profile.username}</span>
                       {(profile.region || profile.country) && (
                         <span>
                           {[profile.region, profile.country]
                             .filter(Boolean)
                             .join(", ")}
                         </span>
                       )}
                       {profile.favorite_games?.length ? (
                         <span>
                           Games: {profile.favorite_games.join(", ")}
                         </span>
                       ) : null}
                     </div>

                     <button
                       className="outline-btn"
                       onClick={() =>
                         router.push(
                           `/players/${encodeURIComponent(profile.username)}`
                         )
                       }
                     >
                       View profile <ArrowUpRight size={14} />
                     </button>
                   </div>
                 ))
               ) : (
                 <div className="empty-panel">
                   <Search size={26} />
                   <h3>
                     {directoryProfiles.length
                       ? "No players found"
                       : "No public players yet"}
                   </h3>
                   <p>
                     {directoryProfiles.length
                       ? "Try another username, display name, or game."
                       : "Public VYPR player profiles will appear here."}
                   </p>
                 </div>
               )}
             </div>
           ) :
           <div className="match-list">
            {filtered.length ? filtered.map(m => <div className="match-row" key={m.id}><div className={`match-icon ${games.find(g=>g.name===m.game)?.tone || ""}`}>{games.find(g=>g.name===m.game)?.short || "?"}</div><div className="match-main"><b>{m.game}</b><span>{m.mode} <i>•</i> Hosted by <strong>{m.host}</strong></span></div><div className="match-meta"><span><Gamepad2 size={14}/>{m.platform}</span><span><Activity size={14}/>{m.skill}</span></div><div className="match-stake"><small>ENTRY</small><b>Practice</b></div><button className="outline-btn" onClick={() => setNotice("Challenge request flow will be connected to player accounts and match services in the next milestone.")}>View match <ArrowUpRight size={14}/></button></div>) :
             <div className="empty-panel"><Search size={26}/><h3>No matches found</h3><p>Try another game or search term.</p></div>}
           </div>}

          <div className="bottom-grid">
            <div className="info-panel"><div className="panel-icon"><ShieldCheck size={20}/></div><div><b>Fair play comes first.</b><p>Player verification, evidence review and dispute workflows are core to the VYPR experience.</p></div><span className="coming">IN DEVELOPMENT</span></div>
            <div className="info-panel"><div className="panel-icon"><LockKeyhole size={20}/></div><div><b>Secure by design.</b><p>Financial features remain locked until required approvals and controls are in place.</p></div><span className="coming">LOCKED</span></div>
          </div>
          <footer><span>© 2026 VYPR GAMING. INDEPENDENT COMPETITIVE GAMING PLATFORM.</span><span>NOT AFFILIATED WITH GAME PUBLISHERS.</span></footer>
        </div>
      </section>

      {showCreate && <div className="modal-backdrop" onClick={() => setShowCreate(false)}><div className="modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">START A MATCH</div><h2>Create a challenge</h2></div><button className="icon-btn" onClick={() => setShowCreate(false)}><X/></button></div>
        <form onSubmit={createChallenge}><label>Game<select value={form.game} onChange={e => setForm({...form,game:e.target.value})}>{games.map(g=><option key={g.name}>{g.name}</option>)}</select></label><label>Match format<select value={form.mode} onChange={e => setForm({...form,mode:e.target.value})}><option>1v1</option><option>2v2</option><option>3v3</option><option>5v5</option><option>Battle Royale</option><option>Custom</option></select></label><label>Platform<select value={form.platform} onChange={e => setForm({...form,platform:e.target.value})}><option>PlayStation</option><option>Xbox</option><option>PC</option><option>Cross-platform</option></select></label><label>Skill level<select value={form.skill} onChange={e => setForm({...form,skill:e.target.value})}><option>Any skill level</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option><option>Expert</option></select></label><div className="practice-warning"><ShieldCheck size={17}/><span><b>Practice mode only.</b> No entry fees, wagers, deposits or cash prizes are enabled in this preview.</span></div><button className="primary-btn full" type="submit">Publish practice challenge <ArrowUpRight size={16}/></button></form>
      </div></div>}
    </main>
  );
}
