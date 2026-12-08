 "use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowUpRight, Bell, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Gamepad2,
  LayoutDashboard, Medal, Plus, Search, ShieldCheck, Swords, Trophy,
  Users, Wallet, Zap, Menu, X, Clock3, CheckCircle2, LockKeyhole, MessageCircle
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getChallengeRuleDetails } from "@/lib/challenge-rules";
import { findVerificationCase, uploadMatchVerificationEvidence } from "@/lib/match-verification";
import { openMatchRoom } from "@/lib/match-rooms";
const gameCatalog = [
  { name: "Call of Duty: Warzone", short: "WZ", genre: "Battle Royale", tone: "cod", art: "https://cdn.akamai.steamstatic.com/steam/apps/1962663/library_600x900.jpg", modes: ["Battle Royale", "Resurgence", "Private Match", "1v1", "2v2", "Custom"] },
  { name: "Fortnite", short: "FN", genre: "Battle Royale", tone: "cod", art: "https://cdn.akamai.steamstatic.com/steam/apps/1928370/library_600x900.jpg", modes: ["Battle Royale", "Zero Build", "Ranked", "Reload", "Creative", "1v1", "2v2", "3v3", "4v4"] },
  { name: "Apex Legends", short: "APEX", genre: "Battle Royale · FPS", tone: "cod", art: "https://cdn.akamai.steamstatic.com/steam/apps/1172470/library_600x900.jpg", modes: ["Battle Royale", "Ranked", "Unranked", "Mixtape", "Private Match", "1v1", "2v2", "3v3"] },
  { name: "Call of Duty: Modern Warfare III", short: "MW3", genre: "FPS · Multiplayer", tone: "cod", art: "https://cdn.akamai.steamstatic.com/steam/apps/2519060/library_600x900.jpg", modes: ["Team Deathmatch", "Domination", "Search and Destroy", "Hardpoint", "Kill Confirmed", "Private Match", "1v1", "2v2", "Custom"] },
  { name: "Call of Duty: Black Ops 6", short: "BO6", genre: "FPS · Multiplayer", tone: "cod", art: "https://cdn.akamai.steamstatic.com/steam/apps/1938090/library_600x900.jpg", modes: ["Team Deathmatch", "Domination", "Search and Destroy", "Hardpoint", "Kill Confirmed", "Gunfight", "Private Match", "1v1", "2v2", "Custom"] },
  { name: "Call of Duty: Black Ops 7", short: "BO7", genre: "FPS · Multiplayer", tone: "cod", art: "https://www.activision.com/content/dam/atvi/activision/atvi-touchui/activision/games/game-details/call-of-duty/black-ops-7/Chimera_VE-MLP_Multiplayer.webp", modes: ["Team Deathmatch", "Domination", "Search and Destroy", "Hardpoint", "Kill Confirmed", "Gunfight", "Private Match", "1v1", "2v2", "Custom"] },
  { name: "Tom Clancy's Rainbow Six Siege", short: "R6", genre: "Tactical FPS", tone: "cod", art: "https://cdn.akamai.steamstatic.com/steam/apps/359550/library_600x900.jpg", modes: ["Ranked", "Unranked", "Quick Match", "Standard", "Team Deathmatch", "Custom Match", "1v1", "2v2", "3v3", "5v5"] },
  { name: "Counter-Strike 2", short: "CS2", genre: "Tactical FPS", tone: "cod", art: "https://cdn.akamai.steamstatic.com/steam/apps/730/library_600x900.jpg", modes: ["Premier", "Competitive", "Casual", "Deathmatch", "Wingman", "Arms Race", "Custom Match", "1v1", "2v2", "5v5"] },
  { name: "NBA 2K26", short: "2K26", genre: "Basketball · Sports", tone: "sports", art: "https://cdn.prgloo.com/media/9c43c3138b1348c4871e3529f697fad8.jpg?height=1800&width=1200", modes: ["Play Now", "Blacktop", "MyTEAM", "MyPLAYER", "1v1", "2v2", "3v3", "5v5", "Custom"] },
  { name: "Madden NFL 26", short: "M26", genre: "Football · Sports", tone: "sports", art: "https://statics.foxsports.com/www.foxsports.com/content/uploads/2025/06/ea_madden26_standard_keyart_1-1_4320x4320-1-scaled.jpg", modes: ["Exhibition", "Online Head-to-Head", "MUT", "Franchise", "1v1", "Custom"] },
  { name: "WWE 2K26", short: "WWE", genre: "Wrestling · Sports", tone: "sports", art: "https://mms.businesswire.com/media/20260130185664/en/2706626/5/WWE2K26-STANDARDEDITION_AG_ESRB.jpg?download=1", modes: ["1v1", "2v2 Tag Team", "Triple Threat", "Fatal 4-Way", "Royal Rumble", "Custom"] },
  { name: "NHL 26", short: "NHL", genre: "Hockey · Sports", tone: "sports", art: "https://cdn.mobygames.com/covers/20633875-nhl-26-xbox-series-front-cover.png", modes: ["Play Now", "Online Versus", "HUT", "World of Chel", "1v1", "3v3", "6v6", "Custom"] },
  { name: "Dead by Daylight", short: "DBD", genre: "Horror · Survival", tone: "dbd", art: "https://cdn.akamai.steamstatic.com/steam/apps/381210/library_600x900.jpg", modes: ["1v1 Killer"] },
];
const games = gameCatalog.map((game) => ({
  ...game,
  players: "Selectable",
  mode: "Choose game modes when creating a challenge",
}));
type DirectoryProfile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  country: string | null;
  region: string | null;
  favorite_games: string[] | null;
};
type PrivateChallenge = {
  id: string; challenger_id: string; challenged_player_id: string | null;
  game_title: string; game_mode: string | null; match_format: string;
  wager_points: number; wager_type: string; cash_wager_cents: number; status: string;
  created_at: string; scheduled_at: string | null;
};
type ChallengeReport = {
  id: string; challenge_id: string; submitted_by: string; submitted_side: string;
  reported_winner: string; reported_score: string | null; evidence_url: string | null;
  notes: string | null; created_at: string;
};
type LeaderboardEntry = {
  player_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  verified_tournament_wins: number;
};
type Announcement = {
  id: string;
  title: string;
  message: string;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
};
export default function Home() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [player, setPlayer] = useState<any>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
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
 useEffect(() => {
    if (!player?.id) return;
    let activeRequest = true;
    async function loadUnread() {
      const { count, error } = await supabase.from("vypr_notifications").select("id", { count: "exact", head: true }).eq("user_id", player.id).is("read_at", null);
      if (activeRequest && !error) setUnreadNotificationCount(count || 0);
    }
    loadUnread();
    const channel = supabase.channel("vypr-notification-bell-" + player.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "vypr_notifications", filter: "user_id=eq." + player.id }, () => loadUnread())
      .subscribe();
    return () => { activeRequest = false; supabase.removeChannel(channel); };
  }, [supabase, player?.id]);

 const [active, setActive] = useState("Discover");
  const handlingSectionPop = useRef(false);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      handlingSectionPop.current = true;
      setActive(typeof event.state?.vyprSection === "string" ? event.state.vyprSection : "Discover");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (handlingSectionPop.current) {
      handlingSectionPop.current = false;
      return;
    }
    const nextState = { ...(window.history.state || {}), vyprDashboard: true, vyprSection: active };
    if (!window.history.state?.vyprDashboard) {
      window.history.replaceState(nextState, "", window.location.href);
    } else {
      window.history.pushState(nextState, "", window.location.href);
    }
  }, [active]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [active]);

   const [directoryProfiles, setDirectoryProfiles] = useState<DirectoryProfile[]>([]);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [opponentProfiles, setOpponentProfiles] = useState<DirectoryProfile[]>([]);
  const [challenges, setChallenges] = useState<PrivateChallenge[]>([]);
  const [challengeProfiles, setChallengeProfiles] = useState<Record<string, string>>({});
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [challengeActionId, setChallengeActionId] = useState<string | null>(null);
  const [challengeReports, setChallengeReports] = useState<ChallengeReport[]>([]);
  const [selectedReportChallenge, setSelectedReportChallenge] = useState<string | null>(null);
  const [reportWinner, setReportWinner] = useState("challenger");
  const [reportScore, setReportScore] = useState("");
  const [reportEvidence, setReportEvidence] = useState("");
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [reportNotes, setReportNotes] = useState("");
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);
  const [selectedOpponent, setSelectedOpponent] = useState("");
  const [cashWagerFeatureEnabled, setCashWagerFeatureEnabled] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [adminDisputes, setAdminDisputes] = useState<PrivateChallenge[]>([]);
  const [adminDisputeReports, setAdminDisputeReports] = useState<ChallengeReport[]>([]);
  const [adminResolutionReason, setAdminResolutionReason] = useState<Record<string, string>>({});
  const [adminResolveBusy, setAdminResolveBusy] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [rewardsBalance, setRewardsBalance] = useState(0);
  const [rewardsTransactions, setRewardsTransactions] = useState<any[]>([]);
  const [entryCredits, setEntryCredits] = useState<any[]>([]);
  const [rewardRedemptions, setRewardRedemptions] = useState<any[]>([]);
  const [rewardActionBusy, setRewardActionBusy] = useState<string | null>(null);
  const [rewardActionMessage, setRewardActionMessage] = useState("");
  const [rewardsLoading, setRewardsLoading] = useState(false);
  const [rewardsError, setRewardsError] = useState("");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [heroPanel, setHeroPanel] = useState<"mission" | "announcements" | "challenges">("mission");
  const [adminAnnouncements, setAdminAnnouncements] = useState<Announcement[]>([]);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementSaving, setAnnouncementSaving] = useState(false);
  const [announcementBusyId, setAnnouncementBusyId] = useState<string | null>(null);
  const [testScenario, setTestScenario] = useState("agreement");
  const [testStep, setTestStep] = useState(0);
  const [holidaySettings, setHolidaySettings] = useState<{enabled:boolean;effect:"christmas"|"new_year"}>({enabled:false,effect:"christmas"});
  const [holidayLoading, setHolidayLoading] = useState(false);
  const [holidaySaving, setHolidaySaving] = useState(false);

  useEffect(() => {
    if (!player?.id) return;
    let activeRequest = true;
    async function checkAdminAccess() {
      const { data, error } = await supabase.rpc("is_vypr_admin");
      if (!activeRequest) return;
      setIsAdmin(!error && data === true);
      setAdminCheckDone(true);
    }
    checkAdminAccess();
    return () => { activeRequest = false; };
  }, [player?.id, supabase]);

  useEffect(() => {
    if (active !== "Admin Lab" || !isAdmin) return;
    let activeRequest = true;
    async function loadAdminDisputes() {
      const { data, error } = await supabase.from("private_challenges")
        .select("id, challenger_id, challenged_player_id, game_title, game_mode, match_format, wager_points, wager_type, cash_wager_cents, status, created_at, scheduled_at")
        .eq("status", "disputed")
        .order("created_at", { ascending: true });
      if (!activeRequest) return;
      if (error) {
        setNotice("Couldn't load disputed challenges: " + error.message);
        return;
      }
      const rows = (data || []) as PrivateChallenge[];
      setAdminDisputes(rows);
      if (!rows.length) { setAdminDisputeReports([]); return; }
      const playerIds = Array.from(new Set(rows.flatMap(row => [row.challenger_id, row.challenged_player_id].filter(Boolean) as string[])));
      if (playerIds.length) {
        const { data: people } = await supabase.from("profiles").select("id, username, display_name").in("id", playerIds);
        if (!activeRequest) return;
        setChallengeProfiles(current => {
          const names = { ...current };
          (people || []).forEach((person: any) => { names[person.id] = person.display_name || person.username || "VYPR Player"; });
          return names;
        });
      }
      const ids = rows.map(row => row.id);
      const { data: reports, error: reportError } = await supabase.from("challenge_reports")
        .select("id, challenge_id, submitted_by, submitted_side, reported_winner, reported_score, evidence_url, notes, created_at")
        .in("challenge_id", ids);
      if (!activeRequest) return;
      if (reportError) setNotice("Couldn't load dispute reports: " + reportError.message);
      else setAdminDisputeReports((reports || []) as ChallengeReport[]);
    }
    loadAdminDisputes();
    return () => { activeRequest = false; };
  }, [active, isAdmin, supabase]);

  useEffect(() => {
    if (!player?.id) return;
    let activeRequest = true;
    async function loadAnnouncements() {
      const { data, error } = await supabase.from("vypr_announcements")
        .select("id,title,message,is_published,published_at,created_at")
        .eq("is_published", true)
        .order("published_at", { ascending: false })
        .limit(3);
      if (!activeRequest) return;
      if (error) setNotice("Couldn't load VYPR announcements: " + error.message);
      else setAnnouncements((data || []) as Announcement[]);
    }
    loadAnnouncements();
    return () => { activeRequest = false; };
  }, [player?.id, supabase]);

  useEffect(() => {
    if (active !== "Admin Lab" || !isAdmin) return;
    let activeRequest = true;
    async function loadAdminAnnouncements() {
      const { data, error } = await supabase.from("vypr_announcements")
        .select("id,title,message,is_published,published_at,created_at")
        .order("created_at", { ascending: false });
      if (!activeRequest) return;
      if (error) setNotice("Couldn't load announcements for administration: " + error.message);
      else setAdminAnnouncements((data || []) as Announcement[]);
    }
    loadAdminAnnouncements();
    return () => { activeRequest = false; };
  }, [active, isAdmin, supabase]);

  useEffect(() => {
    if (active !== "Admin Lab" || !isAdmin) return;
    let activeRequest = true;
    (async () => {
      setHolidayLoading(true);
      const { data, error } = await supabase.from("vypr_platform_settings").select("setting_value").eq("setting_key", "holiday_theme").maybeSingle();
      if (!activeRequest) return;
      if (error) setNotice("Unable to load seasonal effects: " + error.message);
      else { const value = (data?.setting_value || {}) as any; setHolidaySettings({ enabled: Boolean(value.enabled), effect: value.effect === "new_year" ? "new_year" : "christmas" }); }
      setHolidayLoading(false);
    })();
    return () => { activeRequest = false; };
  }, [active, isAdmin, supabase]);

  useEffect(() => {
    if (active !== "Leaderboards") return;
    let activeRequest = true;
    async function loadLeaderboard() {
      setLeaderboardLoading(true);
      setLeaderboardError("");
      const { data, error } = await supabase.rpc("get_vypr_leaderboard", { p_limit: 50 });
      if (!activeRequest) return;
      if (error) setLeaderboardError(error.message);
      else setLeaderboard((data || []) as LeaderboardEntry[]);
      setLeaderboardLoading(false);
    }
    loadLeaderboard();
    return () => { activeRequest = false; };
  }, [active, supabase]);

  async function redeemReward(rewardType: string) {
    setRewardActionBusy(rewardType);
    setRewardActionMessage("");
    try {
      const response = await fetch("/api/redeem-reward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rewardType }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't redeem that reward.");
      setRewardsBalance(current => Math.max(0, current - Number(result.pointsSpent || 0)));
      const now = new Date();
      const month = new Date().toISOString().slice(0, 7) + "-01";
      setRewardRedemptions(current => [{
        id: result.redemptionId,
        reward_type: rewardType,
        points_spent: Number(result.pointsSpent || 0),
        redemption_month: month,
        status: result.status,
        created_at: now.toISOString(),
      }, ...current]);
      if (rewardType === "major_tournament_3_off" || rewardType === "major_tournament_free_entry") {
        setEntryCredits(current => [{
          id: "pending-" + result.redemptionId,
          source: rewardType === "major_tournament_3_off" ? "rewards_500_major_discount" : "rewards_1500_major_free_entry",
          status: "available",
          credit_type: rewardType === "major_tournament_3_off" ? "discount" : "free_entry",
          discount_cents: rewardType === "major_tournament_3_off" ? 300 : 0,
          created_at: now.toISOString(),
          redeemed_at: null,
        }, ...current]);
      }
      setRewardActionMessage(result.message || "Reward redeemed successfully.");
    } catch (error) {
      setRewardActionMessage(error instanceof Error ? error.message : "We couldn't redeem that reward.");
    } finally {
      setRewardActionBusy(null);
    }
  }

  useEffect(() => {
    if (active !== "Rewards" || !player?.id) return;
    let activeRequest = true;
    async function loadRewards() {
      setRewardsLoading(true);
      setRewardsError("");
      const [accountResult, transactionsResult, creditsResult, redemptionsResult] = await Promise.all([
        supabase.from("match_points_accounts").select("balance").eq("player_id", player.id).maybeSingle(),
        supabase.from("match_points_transactions").select("id,amount,transaction_type,description,created_at").eq("player_id", player.id).order("created_at", { ascending: false }).limit(25),
        supabase.from("tournament_entry_credits").select("id,source,status,credit_type,discount_cents,created_at,redeemed_at").eq("player_id", player.id).order("created_at", { ascending: false }),
        supabase.from("vypr_reward_redemptions").select("id,reward_type,points_spent,redemption_month,status,created_at").eq("player_id", player.id).order("created_at", { ascending: false }).limit(12),
      ]);
      if (!activeRequest) return;
      if (accountResult.error || transactionsResult.error || creditsResult.error || redemptionsResult.error) {
        setRewardsError(accountResult.error?.message || transactionsResult.error?.message || creditsResult.error?.message || redemptionsResult.error?.message || "Rewards could not be loaded.");
      } else {
        setRewardsBalance(accountResult.data?.balance || 0);
        setRewardsTransactions((transactionsResult.data || []).map((row: any) => ({ ...row, points_change: row.amount })));
        setEntryCredits(creditsResult.data || []);
        setRewardRedemptions(redemptionsResult.data || []);
      }
      setRewardsLoading(false);
    }
    loadRewards();
    return () => { activeRequest = false; };
  }, [active, player?.id, supabase]);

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
        const safeProfiles = ((data || []) as any[])
          .filter((profile) => profile && typeof profile.username === "string" && profile.username.trim().length > 0)
          .map((profile) => ({
            ...profile,
            username: profile.username.trim(),
            display_name: typeof profile.display_name === "string" ? profile.display_name : null,
            favorite_games: Array.isArray(profile.favorite_games) ? profile.favorite_games : [],
          }));
        setDirectoryProfiles(safeProfiles as DirectoryProfile[]);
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
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState("");
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    if (!mobileNav) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [mobileNav]);
  const [form, setForm] = useState({ game: "Dead by Daylight", mode: "Custom Match", wagerType: "free", wagerPoints: "100", cashWagerDollars: "10", rules: "" });
  const [query, setQuery] = useState("");


  useEffect(() => {
    if (!player?.id) return;

    const startingUsername = player.user_metadata?.username;
    if (typeof startingUsername !== "string" || startingUsername.trim().length < 3) return;

    let activeRequest = true;

    async function ensurePlayerProfile() {
      const { data: existingProfile, error: lookupError } = await supabase
        .from("profiles")
        .select("id, username")
        .eq("id", player.id)
        .maybeSingle();

      if (!activeRequest) return;

      if (lookupError) {
        setNotice("Couldn't check your player profile: " + lookupError.message);
        return;
      }

      if (!existingProfile) {
        const { error: createError } = await supabase.from("profiles").insert({
          id: player.id,
          username: startingUsername.trim(),
          display_name: "",
          avatar_url: "",
          bio: "",
          country: "",
          region: "",
          favorite_games: [],
          is_public: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        if (activeRequest && createError) {
          setNotice("Your account is active, but your player profile could not be created: " + createError.message);
        }
      } else if (!existingProfile.username?.trim()) {
        const { error: updateError } = await supabase
          .from("profiles")
          .update({
            username: startingUsername.trim(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", player.id);

        if (activeRequest && updateError) {
          setNotice("Your account is active, but your player username could not be saved to your profile: " + updateError.message);
        }
      }
    }

    ensurePlayerProfile();

    return () => {
      activeRequest = false;
    };
  }, [player?.id, player?.user_metadata?.username, supabase]);

  useEffect(() => {
    if (!player?.id) return;
    let activeRequest = true;
    supabase.rpc("get_cash_wagers_enabled").then(({ data, error }) => {
      if (activeRequest && !error) setCashWagerFeatureEnabled(data === true);
    });
    return () => { activeRequest = false; };
  }, [player?.id, supabase]);

  useEffect(() => {
    if (!player?.id) return;
    let activeRequest = true;
    async function loadChallenges() {
      setChallengesLoading(true);
      const { data, error } = await supabase.from("private_challenges")
        .select("id, challenger_id, challenged_player_id, game_title, game_mode, match_format, wager_points, wager_type, cash_wager_cents, status, created_at, scheduled_at")
        .or(`challenger_id.eq.${player.id},challenged_player_id.eq.${player.id}`)
        .order("created_at", { ascending: false });
      if (!activeRequest) return;
      if (error) {
        setNotice("Couldn't load your challenges: " + error.message);
        setChallenges([]);
      } else {
        const rows = (data || []) as PrivateChallenge[];
        setChallenges(rows);
        await refreshChallengeReports(rows.map((row) => row.id));
        const ids = Array.from(new Set(rows.flatMap(row => [row.challenger_id, row.challenged_player_id].filter(Boolean) as string[])));
        if (ids.length) {
          const { data: people } = await supabase.from("profiles").select("id, username, display_name").in("id", ids);
          if (activeRequest) {
            const names: Record<string, string> = {};
            (people || []).forEach((person: any) => { names[person.id] = person.display_name || person.username || "VYPR Player"; });
            setChallengeProfiles(names);
          }
        }
      }
      if (activeRequest) setChallengesLoading(false);
    }
    loadChallenges();
    return () => { activeRequest = false; };
  }, [player?.id, active, supabase]);

  useEffect(() => {
    if (!showCreate || !player?.id) return;
    let activeRequest = true;
    async function loadOpponents() {
      const { data, error } = await supabase.from("profiles")
        .select("id, username, display_name, avatar_url, country, region, favorite_games")
        .eq("is_public", true).neq("id", player.id).order("username", { ascending: true });
      if (!activeRequest) return;
      if (error) setNotice("Couldn't load players: " + error.message);
      else setOpponentProfiles(
        ((data || []) as DirectoryProfile[]).filter(
          (profile) => typeof profile.username === "string" && profile.username.trim().length > 0
        )
      );
    }
    loadOpponents();
    return () => { activeRequest = false; };
  }, [showCreate, player?.id, supabase]);

  const availableModes = gameCatalog.find((game) => game.name === form.game)?.modes || ["Custom"];
  const selectedModeRules = getChallengeRuleDetails(form.game, form.mode);

  const filtered = useMemo(() => challenges.filter(challenge =>
    (selectedGame === "All Games" || challenge.game_title === selectedGame) &&
    (challenge.game_title + (challenge.game_mode || "") + (challengeProfiles[challenge.challenger_id] || "") + (challengeProfiles[challenge.challenged_player_id || ""] || "")).toLowerCase().includes(query.toLowerCase())
  ), [challenges, selectedGame, query, challengeProfiles]);

  async function refreshChallengeReports(challengeIds: string[]) {
    if (!challengeIds.length) { setChallengeReports([]); return; }
    const { data, error } = await supabase.from("challenge_reports")
      .select("id, challenge_id, submitted_by, submitted_side, reported_winner, reported_score, evidence_url, notes, created_at")
      .in("challenge_id", challengeIds);
    if (error) {
      setNotice("Couldn't load challenge reports: " + error.message);
      return;
    }
    setChallengeReports((data || []) as ChallengeReport[]);
  }

  async function settleCashChallenge(challenge: PrivateChallenge, winnerSide: string) {
    const winnerId = winnerSide === "challenger" ? challenge.challenger_id : challenge.challenged_player_id;
    if (!winnerId) { setNotice("The cash challenge winner could not be identified."); return; }
    setChallengeActionId(challenge.id);
    const { error } = await supabase.rpc("settle_cash_private_challenge", {
      p_challenge_id: challenge.id,
      p_winner_id: winnerId,
    });
    setChallengeActionId(null);
    if (error) {
      setNotice("The reports match, but wallet settlement needs another attempt: " + error.message);
      await refreshChallenges();
      return;
    }
    setNotice("Result confirmed. The winner wallet has been credited after VYPR's 5% platform fee.");
    await refreshChallenges();
  }

  async function submitChallengeReport(challenge: PrivateChallenge) {
    if (!player?.id) return;
    const score = reportScore.trim();
    const evidence = reportEvidence.trim();
    if (evidence) {
      try { new URL(evidence); } catch { setNotice("Enter a complete evidence link starting with https:// or leave it blank."); return; }
    }
    setReportBusyId(challenge.id);
    const { data: reportResult, error } = await supabase.rpc("submit_challenge_result", {
      p_challenge_id: challenge.id,
      p_winner: reportWinner,
      p_score: score || null,
      p_evidence_url: evidence || null,
      p_notes: reportNotes.trim() || null,
    });
    setReportBusyId(null);
    if (error) {
      setNotice("Couldn't submit your result: " + error.message);
      return;
    }
    let evidenceNotice = "";
    if (reportFile) {
      const verificationCase = await findVerificationCase(supabase, "challenge_id", challenge.id);
      if (verificationCase.error || !verificationCase.id) {
        evidenceNotice = " The result was saved, but the evidence case could not be loaded: " + (verificationCase.error || "case not found") + ".";
      } else {
        const upload = await uploadMatchVerificationEvidence(supabase, player.id, verificationCase.id, reportFile);
        evidenceNotice = upload.error ? " The result was saved, but the file upload failed: " + upload.error : " Your evidence file was uploaded privately.";
      }
    }
    setSelectedReportChallenge(null);
    setReportScore("");
    setReportEvidence("");
    setReportFile(null);
    setReportNotes("");
    await refreshChallenges();
    await refreshChallengeReports(challenges.map((item) => item.id));
    const reportMessage = String(reportResult || "").startsWith("Both sides agree")
      ? "Both sides have reported the result. It is awaiting VYPR evidence verification; no points or cash settlement will be made automatically."
      : "Your result was submitted. The other side must report too; the match will then enter evidence verification.";
    setNotice(reportMessage + evidenceNotice);
  }

  async function refreshChallenges() {
    if (!player?.id) return;
    const { data, error } = await supabase.from("private_challenges")
      .select("id, challenger_id, challenged_player_id, game_title, game_mode, match_format, wager_points, wager_type, status, created_at, scheduled_at")
      .or(`challenger_id.eq.${player.id},challenged_player_id.eq.${player.id}`)
      .order("created_at", { ascending: false });
    if (!error) {
      const rows = (data || []) as PrivateChallenge[];
      setChallenges(rows);
      await refreshChallengeReports(rows.map((row) => row.id));
      const ids = Array.from(new Set(rows.flatMap(row => [row.challenger_id, row.challenged_player_id].filter(Boolean) as string[])));
      if (ids.length) {
        const { data: people } = await supabase.from("profiles").select("id, username, display_name").in("id", ids);
        const names: Record<string, string> = {};
        (people || []).forEach((person: any) => { names[person.id] = person.display_name || person.username || "VYPR Player"; });
        setChallengeProfiles(names);
      }
    }
  }

  async function updateCashWagerFeature(enabled: boolean) {
    if (!isAdmin) return;
    const confirmed = window.confirm(enabled
      ? "Enable the VYPR cash-wager option? Stripe server configuration must also be enabled separately."
      : "Disable new cash challenges? Existing held matches will still need settlement or refunds.");
    if (!confirmed) return;
    const { error } = await supabase.rpc("admin_set_cash_wagers_enabled", { p_enabled: enabled });
    if (error) { setNotice("Could not update cash wager availability: " + error.message); return; }
    setCashWagerFeatureEnabled(enabled);
    setNotice(enabled ? "Cash wager challenge creation enabled. Payment endpoints still require their separate server-side setting." : "New cash wager challenges are disabled.");
  }

  async function saveHolidaySettings(next: {enabled:boolean;effect:"christmas"|"new_year"}) {
    if (!player?.id || !isAdmin) return;
    setHolidaySaving(true);
    const { error } = await supabase.from("vypr_platform_settings").update({ setting_value: { enabled: next.enabled, effect: next.effect }, updated_by: player.id, updated_at: new Date().toISOString() }).eq("setting_key", "holiday_theme");
    setHolidaySaving(false);
    if (error) { setNotice("Unable to update seasonal effects: " + error.message); return; }
    setHolidaySettings(next);
    window.dispatchEvent(new CustomEvent("vypr-holiday-preview", { detail: next }));
    setNotice(next.enabled ? "Seasonal effects are live across VYPR." : "Seasonal effects are now turned off.");
  }
  function previewHolidayEffect(effect: "christmas"|"new_year") { window.dispatchEvent(new CustomEvent("vypr-holiday-preview", { detail: { enabled:true, effect, preview:true } })); }

  async function publishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!player?.id) return;
    if (announcementTitle.trim().length < 3 || announcementMessage.trim().length < 3) {
      setNotice("Enter an announcement title and message.");
      return;
    }
    setAnnouncementSaving(true);
    const { error } = await supabase.from("vypr_announcements").insert({
      title: announcementTitle.trim(),
      message: announcementMessage.trim(),
      is_published: true,
      created_by: player.id,
      published_at: new Date().toISOString(),
    });
    setAnnouncementSaving(false);
    if (error) {
      setNotice("Couldn't publish announcement: " + error.message);
      return;
    }
    setAnnouncementTitle("");
    setAnnouncementMessage("");
    setNotice("Announcement published for VYPR players.");
    const { data } = await supabase.from("vypr_announcements")
      .select("id,title,message,is_published,published_at,created_at")
      .order("created_at", { ascending: false });
    setAdminAnnouncements((data || []) as Announcement[]);
    const { data: publicData } = await supabase.from("vypr_announcements")
      .select("id,title,message,is_published,published_at,created_at")
      .eq("is_published", true).order("published_at", { ascending: false }).limit(3);
    setAnnouncements((publicData || []) as Announcement[]);
  }

  async function updateAnnouncement(announcement: Announcement, publish: boolean) {
    setAnnouncementBusyId(announcement.id);
    const { error } = await supabase.from("vypr_announcements").update({
      is_published: publish,
      published_at: publish ? new Date().toISOString() : null,
    }).eq("id", announcement.id);
    setAnnouncementBusyId(null);
    if (error) { setNotice("Couldn't update announcement: " + error.message); return; }
    const { data } = await supabase.from("vypr_announcements")
      .select("id,title,message,is_published,published_at,created_at").order("created_at", { ascending: false });
    setAdminAnnouncements((data || []) as Announcement[]);
    const { data: publicData } = await supabase.from("vypr_announcements")
      .select("id,title,message,is_published,published_at,created_at")
      .eq("is_published", true).order("published_at", { ascending: false }).limit(3);
    setAnnouncements((publicData || []) as Announcement[]);
    setNotice(publish ? "Announcement published." : "Announcement unpublished.");
  }

  async function deleteAnnouncement(announcement: Announcement) {
    if (!window.confirm("Permanently delete this announcement?")) return;
    setAnnouncementBusyId(announcement.id);
    const { error } = await supabase.from("vypr_announcements").delete().eq("id", announcement.id);
    setAnnouncementBusyId(null);
    if (error) { setNotice("Couldn't delete announcement: " + error.message); return; }
    setAdminAnnouncements(current => current.filter(item => item.id !== announcement.id));
    setAnnouncements(current => current.filter(item => item.id !== announcement.id));
    setNotice("Announcement deleted.");
  }

  async function resolveAdminChallenge(challenge: PrivateChallenge, resolution: "challenger" | "challenged" | "void") {
    const reason = (adminResolutionReason[challenge.id] || "").trim();
    if (reason.length < 5) {
      setNotice("Add a resolution reason of at least 5 characters before resolving this dispute.");
      return;
    }
    const confirmed = window.confirm(
      resolution === "void"
        ? "Void this challenge and refund any held wallet or Match Points stakes?"
        : "Award the challenge to the selected player and settle any held wallet or Match Points stakes?"
    );
    if (!confirmed) return;
    setAdminResolveBusy(challenge.id);
    const { error } = await supabase.rpc(
      challenge.wager_type === "cash" ? "admin_resolve_cash_challenge" : "admin_resolve_challenge",
      { p_challenge_id: challenge.id, p_resolution: resolution, p_reason: reason }
    );
    setAdminResolveBusy(null);
    if (error) {
      setNotice("Couldn't resolve this challenge: " + error.message);
      return;
    }
    setNotice(challenge.wager_type === "cash" ? "Cash dispute resolved. Wallet holds and the winner payout have been updated." : "Dispute resolved successfully. The challenge and any Match Points ledger entries have been updated.");
    setAdminResolutionReason(current => ({ ...current, [challenge.id]: "" }));
    setAdminDisputes(current => current.filter(item => item.id !== challenge.id));
    setAdminDisputeReports(current => current.filter(item => item.challenge_id !== challenge.id));
    await refreshChallenges();
  }

  async function createChallenge(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOpponent) { setNotice("Choose a player to challenge first."); return; }
    const wagerPoints = form.wagerType === "match_points" ? Number(form.wagerPoints) : 0;
    const cashWagerCents = Math.round(Number(form.cashWagerDollars) * 100);
    if (form.wagerType === "match_points" && (!Number.isInteger(wagerPoints) || wagerPoints < 1 || wagerPoints > 100000)) {
      setNotice("Enter a whole-number Match Points wager from 1 to 100,000.");
      return;
    }
    if (form.wagerType === "cash" && (!Number.isSafeInteger(cashWagerCents) || cashWagerCents < 1 || cashWagerCents > 5000)) {
      setNotice("Cash wagers must be between $0.01 and $50.00 per player.");
      return;
    }
    setChallengeBusy(true);
    const result = form.wagerType === "cash"
      ? await supabase.rpc("create_cash_private_challenge", {
          p_challenged_player_id: selectedOpponent,
          p_game_title: form.game,
          p_game_mode: form.mode,
          p_cash_wager_cents: cashWagerCents,
          p_rules: [selectedModeRules.summary, "MATCH SETUP: " + selectedModeRules.setup, "SCORING: " + selectedModeRules.scoring, "HOW TO WIN: " + selectedModeRules.winCondition, "HOW TO LOSE / DISQUALIFICATION: " + selectedModeRules.lossCondition, "VERIFICATION: " + selectedModeRules.verification, form.rules.trim() ? "ADDITIONAL PLAYER NOTES: " + form.rules.trim() : ""].filter(Boolean).join("\n\n"),
        })
      : await supabase.rpc("create_private_challenge", {
          p_challenged_player_id: selectedOpponent,
          p_game_title: form.game,
          p_game_mode: form.mode,
          p_wager_points: wagerPoints,
          p_rules: [selectedModeRules.summary, "MATCH SETUP: " + selectedModeRules.setup, "SCORING: " + selectedModeRules.scoring, "HOW TO WIN: " + selectedModeRules.winCondition, "HOW TO LOSE / DISQUALIFICATION: " + selectedModeRules.lossCondition, "VERIFICATION: " + selectedModeRules.verification, form.rules.trim() ? "ADDITIONAL PLAYER NOTES: " + form.rules.trim() : ""].filter(Boolean).join("\n\n"),
        });
    setChallengeBusy(false);
    if (result.error) { setNotice("Challenge wasn't created: " + result.error.message); return; }
    setShowCreate(false);
    setSelectedOpponent("");
    setForm({ game: "Dead by Daylight", mode: "Custom Match", wagerType: "free", wagerPoints: "100", cashWagerDollars: "10", rules: "" });
    await refreshChallenges();
    setActive("My Matches");
    setNotice(form.wagerType === "cash"
      ? "Your $" + (cashWagerCents / 100).toFixed(2) + " cash challenge was sent. Your stake is held in your VYPR Wallet while the opponent responds."
      : wagerPoints > 0
        ? "Your " + wagerPoints.toLocaleString() + "-point challenge was sent. Your stake is held while the challenge is pending."
        : "Your free challenge was sent! It will appear as pending until the other player responds.");
  }

  async function respondToChallenge(challengeId: string, action: "accept" | "decline") {
    const challenge = challenges.find(item => item.id === challengeId);
    setChallengeActionId(challengeId);
    const functionName = challenge?.wager_type === "cash"
      ? (action === "accept" ? "accept_cash_private_challenge" : "decline_cash_private_challenge")
      : (action === "accept" ? "accept_private_challenge" : "decline_private_challenge");
    const { data, error } = await supabase.rpc(functionName, { p_challenge_id: challengeId });
    setChallengeActionId(null);
    if (error || data !== true) {
      setNotice("Couldn't " + action + " this challenge: " + (error?.message || "The challenge may have changed. Refresh and try again."));
      await refreshChallenges();
      return;
    }
    await refreshChallenges();
    setNotice(action === "accept"
      ? (challenge?.wager_type === "cash" ? "Cash challenge accepted. Your VYPR Wallet stake is now held." : "Challenge accepted. You're in!")
      : "Challenge declined. Any held stake was returned to the challenger wallet.");
  }

  const nav = [
    { label: "Discover", icon: LayoutDashboard },
    { label: "My Matches", icon: Swords },
    { label: "Tournaments", icon: Trophy },
    { label: "Events", icon: CalendarDays },
    { label: "Rules & Help", icon: CircleHelp },
    { label: "Rewards", icon: Wallet },
    { label: "Teams", icon: Users },
    { label: "Leaderboards", icon: Medal },
    { label: "Players", icon: Users },
    { label: "Community Chat", icon: MessageCircle },
    ...(isAdmin ? [{ label: "Admin Lab", icon: ShieldCheck }] : []),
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
                return;
              }

              const { error: profileError } = await supabase
                .from("profiles")
                .upsert(
                  {
                    id: data.user.id,
                    username: chosenName,
                    display_name: "",
                    avatar_url: "",
                    bio: "",
                    country: "",
                    region: "",
                    favorite_games: [],
                    is_public: true,
                    updated_at: new Date().toISOString(),
                  },
                  { onConflict: "id" }
                );

              if (profileError) {
                alert("Your username was saved, but your player profile could not be created: " + profileError.message);
                return;
              }

              setPlayer(data.user);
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
        <div className="brand"><div className="brand-wordmark-text" aria-label="VYPR Gaming"><strong>VYPR</strong><span>COMPETITIVE GAMING</span></div><button className="mobile-close" onClick={() => setMobileNav(false)}><X size={18}/></button></div>
        <div className="side-label">COMPETE</div>
        {nav.map(({label, icon: Icon}) => <button key={label} className={`nav-item ${active === label ? "active" : ""}`} onClick={() => {setMobileNav(false); if (label === "Tournaments") { router.push("/tournaments"); return; } if (label === "Events") { router.push("/events"); return; } if (label === "Rules & Help") { router.push("/rules"); return; } if (label === "Teams") { router.push("/teams"); return; } if (label === "Community Chat") { router.push("/community"); return; } setActive(label); }}><Icon size={18}/><span>{label}</span>{label === "My Matches" && challenges.filter((challenge) => challenge.status === "pending" && challenge.challenged_player_id === player.id).length > 0 && <i className="nav-count">{challenges.filter((challenge) => challenge.status === "pending" && challenge.challenged_player_id === player.id).length}</i>}</button>)}
        <div className="side-label space-top">YOUR ACCOUNT</div>
        <button className="nav-item" onClick={() => router.push("/profile")}><Users size={18}/><span>My Profile</span></button>
        <button className="nav-item" onClick={() => router.push("/support")}><CircleHelp size={18}/><span>Help & Support</span></button>
        <button className="nav-item" onClick={() => router.push("/invite")}><Users size={18}/><span>Invite Friends</span></button>
        <button className="nav-item" onClick={() => router.push("/premium")}><Zap size={18}/><span>VYPR Premium</span></button>
        <button className="nav-item" onClick={() => router.push("/wallet")}><Wallet size={18}/><span>Wallet</span><LockKeyhole size={13} className="locked"/></button>
        <div className="sidebar-bottom">
          <div className="status-card"><div className="status-head"><span className="pulse"></span> PLATFORM STATUS</div><b>Development Preview</b><p>Match Points challenges are available. No real-money deposits or cash payouts yet.</p></div>
          <button className="nav-item" onClick={() => router.push("/support")}><CircleHelp size={18}/><span>Help & Support</span></button>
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
            <button className="icon-btn notification-bell" aria-label={"Notifications" + (unreadNotificationCount ? ", " + unreadNotificationCount + " unread" : "")} onClick={() => router.push("/notifications")}><Bell size={18}/>{unreadNotificationCount > 0 && <span className="notification-count">{unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}</span>}</button>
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
          {active === "Discover" && <>
          <div className="hero">
            <div className="hero-glow"></div>
            <div className="hero-content">
              {heroPanel === "mission" ? <>
                <div className="hero-tag">WELCOME TO THE ARENA</div>
                <h2>ENTER THE<br/><span>VYPER PIT.</span></h2>
                <p>DEVOUR YOUR COMPETITION.</p>
              </> : heroPanel === "announcements" ? <>
                <div className="hero-tag">VYPR PLAYER UPDATE</div>
                {announcements.length > 0 ? <>
                  <h2 style={{ fontSize: 26, lineHeight: 1.15 }}>{announcements[0].title}</h2>
                  <p style={{ whiteSpace: "pre-wrap", maxWidth: 480 }}>{announcements[0].message}</p>
                </> : <>
                  <h2 style={{ fontSize: 30 }}>NO NEW ANNOUNCEMENTS.</h2>
                  <p>Check back here for the latest VYPR updates.</p>
                </>}
              </> : <>
                <div className="hero-tag">VYPR COMMUNITY</div>
                <h2>FIND YOUR<br/><span>NEXT MATCH.</span></h2>
                <p>Explore challenges, connect with players, and prove your skill.</p>
              </>}
            </div>
            <div className="hero-controls">
              <button type="button" className="hero-arrow" aria-label="Previous banner" onClick={() => setHeroPanel(current => current === "mission" ? "challenges" : current === "announcements" ? "mission" : "announcements")}><ChevronLeft size={19}/></button>
              <span>{heroPanel === "mission" ? "01" : heroPanel === "announcements" ? "02" : "03"} / 03</span>
              <button type="button" className="hero-arrow" aria-label="Next banner" onClick={() => setHeroPanel(current => current === "mission" ? "announcements" : current === "announcements" ? "challenges" : "mission")}><ChevronRight size={19}/></button>
            </div>
            
            <div className="hero-bottom"><span>01 / COMPETE</span><span>02 / CONNECT</span><span>03 / CONQUER</span></div>
          </div>

          <section className="arena-highlights" aria-label="VYPR competitive features">
            <button type="button" className="arena-highlight" onClick={() => setActive("My Matches")}><span className="arena-highlight-icon"><Swords size={20}/></span><span><b>PRIVATE DUELS</b><small>Challenge players head-to-head or as a team.</small></span><ArrowUpRight size={16} className="arena-highlight-arrow"/></button>
            <button type="button" className="arena-highlight" onClick={() => router.push("/events")}><span className="arena-highlight-icon"><CalendarDays size={20}/></span><span><b>LIVE EVENTS</b><small>Enter community events and compete for rewards.</small></span><ArrowUpRight size={16} className="arena-highlight-arrow"/></button>
            <button type="button" className="arena-highlight" onClick={() => setActive("Players")}><span className="arena-highlight-icon"><Users size={20}/></span><span><b>PLAYER NETWORK</b><small>Find opponents, connect, and build your roster.</small></span><ArrowUpRight size={16} className="arena-highlight-arrow"/></button>
          </section>

          <div className="section-heading"><div><div className="eyebrow">CHOOSE YOUR BATTLEGROUND</div><h2>Featured games</h2></div><button className="text-btn" onClick={() => setSelectedGame("All Games")}>View all games <ArrowUpRight size={15}/></button></div>
          <div className="game-grid">
            {games.map(g => <button key={g.name} className={`game-card ${selectedGame === g.name ? "game-selected" : ""}`} onClick={() => {setSelectedGame(selectedGame === g.name ? "All Games" : g.name);document.getElementById("open-matches")?.scrollIntoView({behavior:"smooth"});}}>
              <div className={`game-art ${g.tone}`}>{g.art && <img className="game-cover" src={g.art} alt={g.name + " official game artwork"} loading="lazy" />}<span className="game-short">{g.short}</span><span className="game-genre">{g.genre}</span><div className="art-lines"></div></div>
              <div className="game-info"><b>{g.name}</b><span>{g.mode}</span><small><i className="online-dot"></i>VYPR supported title</small></div>
            </button>)}
          </div>
          </>}

          <div className="section-heading matches-heading" id="open-matches"><div><div className="eyebrow">LIVE COMMUNITY</div><h2>{active === "My Matches" ? "My challenges" : active === "Tournaments" ? "Tournament center" : active === "Rewards" ? "Match Points & Rewards" : active === "Leaderboards" ? "Top competitors" : active === "Players" ? "Find players" : "Your challenges"}</h2></div>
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
          {active === "Admin Lab" ? (
            <div className="match-list">
              <section className="admin-season-panel">
                <div className="admin-season-head"><div><div className="eyebrow">LIVE SITE-WIDE VISUAL EFFECTS</div><h3>Seasonal effects control</h3><p>Launch full-screen effects across the VYPR experience. These are independent of the site color theme.</p></div><span className={holidaySettings.enabled ? "season-status on" : "season-status"}>{holidaySettings.enabled ? "LIVE" : "OFF"}</span></div>
                <div className="season-options">
                  <button type="button" className={holidaySettings.effect === "christmas" ? "season-choice selected" : "season-choice"} onClick={() => setHolidaySettings(current => ({...current,effect:"christmas"}))}><span className="season-icon">❄</span><span><b>Christmas</b><small>Falling snow across the screen</small></span></button>
                  <button type="button" className={holidaySettings.effect === "new_year" ? "season-choice selected" : "season-choice"} onClick={() => setHolidaySettings(current => ({...current,effect:"new_year"}))}><span className="season-icon">✦</span><span><b>New Year</b><small>Fireworks and a Happy New Year message</small></span></button>
                </div>
                <div className="season-actions"><button type="button" className="outline-btn" disabled={holidayLoading || holidaySaving} onClick={() => previewHolidayEffect(holidaySettings.effect)}>Preview effect</button><button type="button" className="outline-btn" disabled={holidayLoading || holidaySaving} onClick={() => saveHolidaySettings({...holidaySettings,enabled:false})}>Turn off effects</button><button type="button" className="primary-btn" disabled={holidayLoading || holidaySaving} onClick={() => saveHolidaySettings({...holidaySettings,enabled:true})}>{holidaySaving ? "Saving..." : "Save & activate"}</button></div>
                <small className="season-footnote">{holidayLoading ? "Loading current setting..." : "Changes apply to signed-in players in real time. Preview runs for 8 seconds and does not change the saved site-wide setting."}</small>
              </section>
              <section className="admin-season-panel">
                <div className="admin-season-head"><div><div className="eyebrow">CASH WAGER CONTROLS</div><h3>Wallet-funded private wagers</h3><p>Database gate only. Stripe payment routes remain disabled until their server-side test configuration is set.</p></div><span className={cashWagerFeatureEnabled ? "season-status on" : "season-status"}>{cashWagerFeatureEnabled ? "AVAILABLE" : "OFF"}</span></div>
                <div className="season-actions"><button type="button" className={cashWagerFeatureEnabled ? "outline-btn" : "primary-btn"} onClick={() => updateCashWagerFeature(!cashWagerFeatureEnabled)}>{cashWagerFeatureEnabled ? "Disable cash challenges" : "Enable cash challenges"}</button></div>
                <small className="season-footnote">Cash stakes are limited to $50 per player. Team cash wagers are not included in this first release.</small>
              </section>
              <div style={{ padding: 20, borderBottom: "1px solid #342544" }}>
                <div className="eyebrow"><Bell size={14}/> ADMIN PUBLISHING</div>
                <h3 style={{ margin: "7px 0" }}>VYPR announcements</h3>
                <form onSubmit={publishAnnouncement} style={{ display: "grid", gap: 9, marginTop: 12 }}>
                  <input required maxLength={100} value={announcementTitle} onChange={e => setAnnouncementTitle(e.target.value)} placeholder="Announcement title" style={{ background: "#090811", color: "white", border: "1px solid #40334f", borderRadius: 7, padding: 10 }} />
                  <textarea required maxLength={3000} rows={3} value={announcementMessage} onChange={e => setAnnouncementMessage(e.target.value)} placeholder="Write an update for all VYPR players..." style={{ background: "#090811", color: "white", border: "1px solid #40334f", borderRadius: 7, padding: 10 }} />
                  <button className="primary-btn" type="submit" disabled={announcementSaving}>{announcementSaving ? "Publishing..." : "Publish announcement"}</button>
                </form>
                {adminAnnouncements.length > 0 && <div style={{ marginTop: 15 }}>
                  {adminAnnouncements.map(item => <div key={item.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "10px 0", borderTop: "1px solid #342544" }}>
                    <div><b style={{ fontSize: 11 }}>{item.title}</b><div style={{ color: "#a99bb8", fontSize: 9, marginTop: 3 }}>{item.is_published ? "Published" : "Unpublished"} · {new Date(item.created_at).toLocaleDateString()}</div></div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="outline-btn" disabled={announcementBusyId === item.id} onClick={() => updateAnnouncement(item, !item.is_published)}>{item.is_published ? "Unpublish" : "Publish"}</button>
                      <button className="outline-btn" disabled={announcementBusyId === item.id} onClick={() => deleteAnnouncement(item)}>Delete</button>
                    </div>
                  </div>)}
                </div>}
              </div>
              <div style={{ padding: 20, borderBottom: "1px solid #342544" }}>
                <div className="eyebrow"><ShieldCheck size={14}/> LIVE MODERATION</div>
                <h3 style={{ margin: "7px 0" }}>Disputed private challenges</h3>
                {!adminCheckDone ? <p>Checking administrator access...</p> : !isAdmin ? <p>Administrator access could not be confirmed.</p> :
                  adminDisputes.length === 0 ? <p style={{ color: "#a99bb8", fontSize: 11 }}>No disputed challenges need review right now.</p> :
                  adminDisputes.map(challenge => {
                    const reports = adminDisputeReports.filter(report => report.challenge_id === challenge.id);
                    const challengerName = challengeProfiles[challenge.challenger_id] || "Challenger";
                    const challengedName = challenge.challenged_player_id ? challengeProfiles[challenge.challenged_player_id] || "Opponent" : "Team opponent";
                    return <div key={challenge.id} style={{ border: "1px solid #49365f", borderRadius: 10, padding: 14, marginTop: 12, background: "#171224" }}>
                      <b>{challengerName} vs {challengedName}</b>
                      <p style={{ color: "#b8a9c8", fontSize: 10, margin: "6px 0" }}>{challenge.game_title} · {challenge.game_mode || "Custom"} · {challenge.wager_type === "cash" ? "$" + (challenge.cash_wager_cents / 100).toFixed(2) + " cash each" : challenge.wager_points > 0 ? challenge.wager_points + " Match Points each" : "Free challenge"}</p>
                      {reports.map(report => <div key={report.id} style={{ padding: 9, marginTop: 7, borderRadius: 7, background: "#0f0b17", fontSize: 10 }}>
                        <b>{report.submitted_side === "challenger" ? challengerName : challengedName}</b> reported winner: <strong>{report.reported_winner === "challenger" ? challengerName : challengedName}</strong>
                        {report.reported_score && <span> · Score: {report.reported_score}</span>}
                        {report.notes && <p style={{ margin: "5px 0 0", color: "#a99bb8" }}>{report.notes}</p>}
                        {report.evidence_url && <a href={report.evidence_url} target="_blank" rel="noreferrer" style={{ color: "#c5a0ff" }}>View evidence</a>}
                      </div>)}
                      <label style={{ display: "block", fontSize: 10, marginTop: 10, color: "#c9b9d8" }}>Resolution reason
                        <textarea value={adminResolutionReason[challenge.id] || ""} onChange={e => setAdminResolutionReason(current => ({ ...current, [challenge.id]: e.target.value }))} maxLength={1000} rows={2} placeholder="Explain the evidence and decision..." style={{ display: "block", width: "100%", marginTop: 5, background: "#090811", color: "white", border: "1px solid #40334f", borderRadius: 7, padding: 9 }} />
                      </label>
                      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 9 }}>
                        <button className="primary-btn" disabled={adminResolveBusy === challenge.id} onClick={() => resolveAdminChallenge(challenge, "challenger")}>Award challenger</button>
                        <button className="outline-btn" disabled={adminResolveBusy === challenge.id} onClick={() => resolveAdminChallenge(challenge, "challenged")}>Award opponent</button>
                        <button className="outline-btn" disabled={adminResolveBusy === challenge.id} onClick={() => resolveAdminChallenge(challenge, "void")}>Void and refund</button>
                      </div>
                    </div>;
                  })}
              </div>
              <div className="empty-panel" style={{ textAlign: "left", padding: 24 }}>
                <ShieldCheck size={28} />
                <h3>VYPR Admin Test Lab</h3>
                <p>This is a private practice area for testing the challenge journey before other players join. Everything here is simulated in this browser: it does not create database challenges, change anyone's Match Points, or send payouts.</p>
                {!adminCheckDone ? <p>Checking administrator access...</p> : !isAdmin ? <p>Administrator access could not be confirmed. This area is unavailable.</p> : (
                  <div style={{ width: "100%", marginTop: 12 }}>
                    <label style={{ display: "block", marginBottom: 14 }}>Choose a test:
                      <select value={testScenario} onChange={(e) => { setTestScenario(e.target.value); setTestStep(0); }} style={{ display: "block", width: "100%", marginTop: 6 }}>
                        <option value="agreement">Both players agree — winner payout</option>
                        <option value="dispute">Players disagree — admin review</option>
                        <option value="void">Admin voids match — refund both players</option>
                      </select>
                    </label>
                    <div style={{ border: "1px solid rgba(255,255,255,.14)", borderRadius: 12, padding: 16, marginBottom: 14 }}>
                      <b>Practice match</b>
                      <p style={{ margin: "8px 0" }}>Test Player A vs Test Player B · Dead by Daylight · 100 Match Points each</p>
                      <p style={{ margin: "8px 0" }}>Status: <strong>{testStep === 0 ? "Not started" : testStep === 1 ? "Accepted" : testStep === 2 ? "Waiting for second report" : testStep === 3 ? (testScenario === "dispute" ? "Disputed — admin review" : "Awaiting verification") : "Test completed"}</strong></p>
                      <p style={{ margin: "8px 0" }}>Test ledger: {testStep < 4 ? "No simulated transaction yet" : testScenario === "void" ? "100 points refunded to each test player (200 total)" : testScenario === "dispute" ? "Admin selected Test Player A; 200-point pot awarded in simulation" : "200-point pot awarded to Test Player A in simulation"}</p>
                    </div>
                    {testStep === 0 ? <button className="primary-btn" onClick={() => setTestStep(1)}>1. Create and accept test challenge</button> :
                     testStep === 1 ? <button className="primary-btn" onClick={() => setTestStep(2)}>2. Submit Test Player A's result</button> :
                     testStep === 2 ? <button className="primary-btn" onClick={() => setTestStep(3)}>3. Submit Test Player B's {testScenario === "dispute" ? "conflicting" : "matching"} result</button> :
                     testStep === 3 ? <button className="primary-btn" onClick={() => setTestStep(4)}>{testScenario === "void" ? "4. Simulate admin void and refunds" : testScenario === "dispute" ? "4. Simulate admin review and resolution" : "4. Simulate verification and winner payout"}</button> :
                     <button className="outline-btn" onClick={() => setTestStep(0)}>Run this test again</button>}
                    <button className="outline-btn" style={{ marginLeft: 8 }} onClick={() => setTestStep(0)}>Reset test</button>
                  </div>
                )}
              </div>
            </div>
          ) : active === "Rewards" ? (
            <div className="match-list">
              <div style={{ padding: 22, borderBottom: "1px solid #342544" }}>
                <div className="eyebrow"><Wallet size={14}/> MATCH POINTS & REWARDS</div>
                <h3 style={{ margin: "8px 0", fontSize: 28 }}>{rewardsBalance.toLocaleString()} <span style={{ color: "#a99bb8", fontSize: 14 }}>Match Points</span></h3>
                <p style={{ color: "#a99bb8", margin: 0, fontSize: 12 }}>Earn Match Points through matches, verified VYPR achievements, and eligible promotions. The same balance is used for challenge stakes, discounts, Premium rewards, and tournament entries.</p>
              </div>
              <div style={{ padding: 18, borderBottom: "1px solid #342544" }}>
                <div className="eyebrow">REDEMPTION TIERS</div>
                <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                  {[
                    { cost: 250, type: "premium_2_off", title: "$2 off one Premium month" },
                    { cost: 500, type: "major_tournament_3_off", title: "$3 off an eligible major tournament" },
                    { cost: 1000, type: "premium_free_month", title: "One free Premium month" },
                    { cost: 1500, type: "major_tournament_free_entry", title: "One free eligible major tournament" },
                  ].map(reward => (
                    <div key={reward.type} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid #292033" }}>
                      <span><b>{reward.cost.toLocaleString()} Match Points</b><small style={{ display: "block", color: "#a99bb8", marginTop: 4 }}>{reward.title}</small></span>
                      <button type="button" className="primary-btn" disabled={rewardActionBusy !== null || rewardsBalance < reward.cost || rewardRedemptions.some(item => item.redemption_month === new Date().toISOString().slice(0, 7) + "-01" && item.status !== "cancelled")} onClick={() => redeemReward(reward.type)}>
                        {rewardActionBusy === reward.type ? "Redeeming..." : "Redeem"}
                      </button>
                    </div>
                  ))}
                </div>
                {rewardRedemptions.some(item => item.redemption_month === new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10) && item.status !== "cancelled") && <p style={{ color: "#f0c98b", fontSize: 11, margin: "12px 0 0" }}>You have already redeemed a reward this calendar month. You can redeem another after the month resets.</p>}
                {rewardActionMessage && <p role="status" style={{ color: "#c7a8ff", fontSize: 12, margin: "12px 0 0" }}>{rewardActionMessage}</p>}
                <p style={{ color: "#a99bb8", fontSize: 11, margin: "14px 0 0" }}>One reward redemption per calendar month across all reward types. Points can continue to be earned while a reward is active.</p>
              </div>
              <div style={{ padding: 18, borderBottom: "1px solid #342544" }}>
                <div className="eyebrow">TOURNAMENT ENTRY CREDITS</div>
                {entryCredits.length ? entryCredits.map((credit) => <div key={credit.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderBottom: "1px solid #292033", fontSize: 12 }}><span>{credit.source === "founder_promotion" ? "Founding Member entry" : credit.credit_type === "discount" ? "$3 major-tournament discount" : credit.source === "rewards_1500_major_free_entry" ? "Free major-tournament entry" : "Tournament entry credit"}</span><b style={{ color: credit.status === "available" ? "#b8f7ce" : "#a99bb8" }}>{credit.status}</b></div>) : <p style={{ color: "#a99bb8", fontSize: 12 }}>No tournament entry credits yet.</p>}
                <p style={{ color: "#a99bb8", fontSize: 11, margin: "10px 0 0" }}>Major-tournament credits are saved to your account. Paid tournament checkout is still disabled; the $3 discount will become usable when that checkout is enabled. Free-entry credits apply only to major events marked eligible by VYPR.</p>
              </div>
              <div style={{ padding: 18 }}>
                <div className="eyebrow">RECENT ACTIVITY</div>
                {rewardsLoading ? <p style={{ color: "#a99bb8", fontSize: 12 }}>Loading your Match Points history...</p> : rewardsError ? <p style={{ color: "#ffb0b0", fontSize: 12 }}>{rewardsError}</p> : rewardsTransactions.length ? rewardsTransactions.map((transaction) => <div key={transaction.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderBottom: "1px solid #292033", fontSize: 12 }}><span><b>{transaction.description || transaction.transaction_type}</b><small style={{ display: "block", color: "#a99bb8", marginTop: 4 }}>{new Date(transaction.created_at).toLocaleDateString()}</small></span><b style={{ color: transaction.points_change > 0 ? "#b8f7ce" : "#ffb0b0" }}>{transaction.points_change > 0 ? "+" : ""}{transaction.points_change}</b></div>) : <p style={{ color: "#a99bb8", fontSize: 12 }}>No Match Points activity yet. Your match results, rewards, and redemptions will appear here.</p>}
              </div>
            </div>
          ) : active === "Tournaments" ? <div className="empty-panel"><Trophy size={28}/><h3>VYPR Tournament Center</h3><p>Browse live tournaments, register solo or with your team, and follow brackets and match results.</p><button className="primary-btn" onClick={() => router.push("/tournaments")}>Open Tournament Center</button></div> :
           active === "Leaderboards" ? (
             <div className="match-list">
               <div style={{ padding: 15, color: "#a99bb8", fontSize: 10, borderBottom: "1px solid #342544" }}>Rankings are based on completed, verified tournament wins — not Match Points balances.</div>
               {leaderboardLoading ? <div className="empty-panel"><Medal size={28}/><h3>Loading rankings...</h3><p>Checking verified tournament results.</p></div> :
                leaderboardError ? <div className="empty-panel"><Medal size={28}/><h3>Couldn't load rankings</h3><p>{leaderboardError}</p></div> :
                leaderboard.length === 0 ? <div className="empty-panel"><Medal size={28}/><h3>No verified wins yet</h3><p>Complete the first VYPR tournament and the leaderboard will start filling in.</p></div> :
                leaderboard.map((entry, index) => <div key={entry.player_id} className="match-row">
                  <div className="match-icon">{index + 1}</div>
                  <div className="match-main"><b>{entry.display_name || entry.username}{entry.player_id === player?.id ? " (You)" : ""}</b><span>@{entry.username}</span></div>
                  <div className="match-stake"><small>TOURNAMENT WINS</small><b>{entry.verified_tournament_wins}</b></div>
                </div>)}
             </div>
           ) :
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
                       {(profile.display_name || profile.username || "VG").slice(0, 2).toUpperCase()}
                     </div>

                     <div className="match-main">
                       <b>{profile.display_name || profile.username || "VYPR Player"}</b>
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
            {challengesLoading ? <div className="empty-panel"><Swords size={26}/><h3>Loading your challenges...</h3><p>Checking your saved VYPR matches.</p></div> :
             filtered.length ? filtered.map(challenge => {
               const isInvited = challenge.challenged_player_id === player.id;
               const otherId = isInvited ? challenge.challenger_id : challenge.challenged_player_id;
               const otherName = otherId ? challengeProfiles[otherId] || "VYPR Player" : "Team challenge";
               const canRespond = isInvited && challenge.status === "pending";
               const reportsForChallenge = challengeReports.filter((report) => report.challenge_id === challenge.id);
               const myReport = reportsForChallenge.find((report) => report.submitted_by === player.id);
               const otherReport = reportsForChallenge.find((report) => report.submitted_by !== player.id);
               const canReportResult = ["accepted", "in_progress", "awaiting_confirmation"].includes(challenge.status) && !myReport;
               return <div className="match-row" key={challenge.id}>
                 <div className="match-icon">{challenge.game_title.slice(0,2).toUpperCase()}</div>
                 <div className="match-main"><b>{challenge.game_title}</b><span>{challenge.match_format || "1v1"} · {challenge.game_mode || "Standard"} · {isInvited ? "From" : "To"} <strong>{otherName}</strong></span></div>
                 <div className="match-stake"><small>WAGER</small><b>{challenge.wager_type === "cash" ? "$" + (challenge.cash_wager_cents / 100).toFixed(2) + " each" : challenge.wager_points === 0 ? "Free" : challenge.wager_points + " points"}</b></div>
                 <span className={`challenge-status status-${challenge.status}`}>{challenge.status.replaceAll("_"," ")}</span>
                  {["accepted", "in_progress", "awaiting_confirmation", "awaiting_verification", "disputed", "completed"].includes(challenge.status) && <button className="primary-btn" onClick={async () => { try { await openMatchRoom(supabase, router, { challengeId: challenge.id }); } catch (error: any) { setNotice(error.message || "Could not open the match room."); } }}>Open Match Room</button>}{<button className="outline-btn" onClick={() => router.push(otherId ? "/messages?with=" + otherId : "/messages")}>Direct message</button>}
                 {canRespond ? <div className="challenge-actions">
                   <button className="outline-btn" disabled={challengeActionId === challenge.id} onClick={() => respondToChallenge(challenge.id,"accept")}>{challengeActionId === challenge.id ? "Working..." : "Accept"}</button>
                   <button className="outline-btn" disabled={challengeActionId === challenge.id} onClick={() => respondToChallenge(challenge.id,"decline")}>Decline</button>
                 </div> : <span className="challenge-wait">{challenge.status === "pending" ? "Waiting for response" : "Private match"}</span>}
                 {canReportResult && <button className="outline-btn" onClick={() => { setSelectedReportChallenge(selectedReportChallenge === challenge.id ? null : challenge.id); setReportWinner("challenger"); }}>Report result</button>}
                 {myReport && <span className="challenge-wait">Your result submitted</span>}
                 {challenge.status === "disputed" && <span className="challenge-wait">Admin review required</span>}{challenge.wager_type === "cash" && challenge.status === "awaiting_confirmation" && reportsForChallenge.length === 2 && reportsForChallenge[0]?.reported_winner === reportsForChallenge[1]?.reported_winner && <button className="outline-btn" disabled={challengeActionId === challenge.id} onClick={() => settleCashChallenge(challenge, reportsForChallenge[0].reported_winner)}>{challengeActionId === challenge.id ? "Settling..." : "Confirm cash payout"}</button>}
                 {selectedReportChallenge === challenge.id && canReportResult && <div style={{ flexBasis: "100%", width: "100%", marginTop: 12, padding: 16, border: "1px solid rgba(255,255,255,.12)", borderRadius: 12, background: "rgba(10,10,16,.55)" }}>
                   <b style={{ display: "block", marginBottom: 10 }}>Submit match result</b>
                   <label style={{ display: "block", marginBottom: 10 }}>Who won?
                     <select value={reportWinner} onChange={(e) => setReportWinner(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5 }}>
                       <option value="challenger">{challengeProfiles[challenge.challenger_id] || "Challenger"}</option>
                       <option value="challenged">{challenge.challenged_player_id ? challengeProfiles[challenge.challenged_player_id] || "Challenged player" : "Challenged side"}</option>
                     </select>
                   </label>
                   <label style={{ display: "block", marginBottom: 10 }}>Score (optional)
                     <input value={reportScore} onChange={(e) => setReportScore(e.target.value)} maxLength={80} placeholder="Example: 2–1" style={{ display: "block", width: "100%", marginTop: 5 }} />
                   </label>
                   <label style={{ display: "block", marginBottom: 10 }}>Evidence link (optional)
                     <input type="url" value={reportEvidence} onChange={(e) => setReportEvidence(e.target.value)} maxLength={1000} placeholder="https://..." style={{ display: "block", width: "100%", marginTop: 5 }} />\n                     <span style={{ display: "block", color: "#a99bb8", fontSize: 10, marginTop: 4 }}>Or upload a screenshot, replay ZIP, or match video (private, 50 MB max).</span>\n                     <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,application/zip,application/octet-stream,.replay" onChange={(e) => setReportFile(e.target.files?.[0] || null)} style={{ display: "block", width: "100%", marginTop: 5 }} />
                   </label>
                   <label style={{ display: "block", marginBottom: 10 }}>Notes (optional)
                     <textarea value={reportNotes} onChange={(e) => setReportNotes(e.target.value)} maxLength={1000} rows={3} placeholder="Add any details about the result" style={{ display: "block", width: "100%", marginTop: 5 }} />
                   </label>
                   <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                     <button className="primary-btn" disabled={reportBusyId === challenge.id} onClick={() => submitChallengeReport(challenge)}>{reportBusyId === challenge.id ? "Submitting..." : "Submit result"}</button>
                     <button className="outline-btn" onClick={() => setSelectedReportChallenge(null)}>Cancel</button>
                   </div>
                   <p style={{ fontSize: 12, color: "#b7a9c4", marginTop: 10 }}>Your opponent must submit a report too. If both reports agree, cash wagers credit the winner VYPR Wallet after the 5% platform fee; disagreements go to administrator review. Live publisher match feeds are not connected, so results are based on player reports and VYPR review rather than automatic game-server verification. Match Points continue using their existing settlement flow.</p>
                 </div>}
                 {otherReport && <span className="challenge-wait">Opponent submitted a result</span>}
               </div>;
             }) : <div className="empty-panel"><Search size={26}/><h3>No saved challenges yet</h3><p>Create a challenge and invite another VYPR player. Your private matches will appear here.</p></div>}
           </div>}

          <div className="bottom-grid">
            <div className="info-panel"><div className="panel-icon"><ShieldCheck size={20}/></div><div><b>Fair play comes first.</b><p>Player verification, evidence review and dispute workflows are core to the VYPR experience.</p></div><span className="coming">IN DEVELOPMENT</span></div>
            <div className="info-panel"><div className="panel-icon"><LockKeyhole size={20}/></div><div><b>Secure by design.</b><p>Match Points are available for private challenges. Real-money wallet features still need payment processing integration and testing.</p></div><span className="coming">LOCKED</span></div>
          </div>
          <footer><span>© 2026 VYPR GAMING. INDEPENDENT COMPETITIVE GAMING PLATFORM.</span><span>NOT AFFILIATED WITH GAME PUBLISHERS.</span></footer>
        </div>
      </section>

      {showCreate && <div className="modal-backdrop" onClick={() => setShowCreate(false)}><div className="modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">START A MATCH</div><h2>Create a challenge</h2></div><button className="icon-btn" onClick={() => setShowCreate(false)}><X/></button></div>
        <form onSubmit={createChallenge}>
          <label>Choose opponent<select required value={selectedOpponent} onChange={e => setSelectedOpponent(e.target.value)}>
            <option value="">{opponentProfiles.length ? "Select a VYPR player" : "No public players available yet"}</option>
            {opponentProfiles.map(profile => <option key={profile.id} value={profile.id}>{profile.display_name || profile.username || "VYPR Player"} (@{profile.username})</option>)}
          </select></label>
          <label>Game<select value={form.game} onChange={e => { const nextGame = e.target.value; const nextModes = gameCatalog.find(game => game.name === nextGame)?.modes || ["Custom"]; setForm({...form,game:nextGame,mode:nextModes[0]}); }}>{gameCatalog.map(game => <option key={game.name} value={game.name}>{game.name}</option>)}</select></label>
          <label>Game mode<select value={form.mode} onChange={e => setForm({...form,mode:e.target.value})} required>{availableModes.map(mode => <option key={mode} value={mode}>{mode}</option>)}</select></label>
          <section aria-live="polite" style={{ margin: "2px 0 4px", padding: 14, borderRadius: 12, border: "1px solid #5a3b78", background: "linear-gradient(135deg, #21152f, #11101a)" }}>
            <div style={{ color: "#c9a5ff", fontSize: 10, fontWeight: 900, letterSpacing: 2, marginBottom: 7 }}>MATCH RULES · {form.game.toUpperCase()}</div>
            <h3 style={{ margin: "0 0 7px", fontSize: 15 }}>{form.mode}</h3>
            <p style={{ color: "#d6c9e3", fontSize: 12, lineHeight: 1.6, margin: "0 0 10px" }}>{selectedModeRules.summary}</p>
            <div style={{ borderTop: "1px solid #49345d", paddingTop: 9 }}>
              <b style={{ display: "block", color: "#f1e8fb", fontSize: 11, marginBottom: 4 }}>SCORING</b>
              <p style={{ color: "#bfb0ce", fontSize: 12, lineHeight: 1.6, margin: 0 }}>{selectedModeRules.scoring}</p>
            </div>
            <div style={{ borderTop: "1px solid #49345d", paddingTop: 9, marginTop: 9 }}>
              <b style={{ display: "block", color: "#f1e8fb", fontSize: 11, marginBottom: 4 }}>HOW TO WIN</b>
              <p style={{ color: "#bfb0ce", fontSize: 12, lineHeight: 1.6, margin: 0 }}>{selectedModeRules.winCondition}</p>
            </div>
            {selectedModeRules.setup && <div style={{ borderTop: "1px solid #49345d", paddingTop: 9, marginTop: 9 }}>
              <b style={{ display: "block", color: "#f1e8fb", fontSize: 11, marginBottom: 4 }}>MATCH SETUP</b>
              <p style={{ color: "#bfb0ce", fontSize: 12, lineHeight: 1.6, margin: 0 }}>{selectedModeRules.setup}</p>
            </div>}
            <div style={{ borderTop: "1px solid #49345d", paddingTop: 9, marginTop: 9 }}>
              <b style={{ display: "block", color: "#f1e8fb", fontSize: 11, marginBottom: 4 }}>HOW TO LOSE / DISQUALIFICATION</b>
              <p style={{ color: "#bfb0ce", fontSize: 12, lineHeight: 1.6, margin: 0 }}>{selectedModeRules.lossCondition}</p>
            </div>
            <div style={{ borderTop: "1px solid #49345d", paddingTop: 9, marginTop: 9 }}>
              <b style={{ display: "block", color: "#f1e8fb", fontSize: 11, marginBottom: 4 }}>VERIFICATION</b>
              <p style={{ color: "#bfb0ce", fontSize: 12, lineHeight: 1.6, margin: 0 }}>{selectedModeRules.verification}</p>
            </div>
            <p style={{ color: "#9385a3", fontSize: 10, lineHeight: 1.5, margin: "10px 0 0" }}>These match rules are saved with the challenge. If the game settings differ, agree on changes before starting and add them in the notes below.</p>
          </section>
          <label>Challenge type<select value={form.wagerType} onChange={e => setForm({...form,wagerType:e.target.value})}><option value="free">Free challenge</option><option value="match_points">Match Points wager</option>{cashWagerFeatureEnabled && <option value="cash">Cash wager (VYPR Wallet)</option>}</select></label>
          {form.wagerType === "cash" && <label>Cash wager per player (USD)<input type="number" min="0.01" max="50" step="0.01" required value={form.cashWagerDollars} onChange={e => setForm({...form,cashWagerDollars:e.target.value})} /><span style={{fontSize:"9px",color:"#a99bb8"}}>Up to $50 per player. The amount is held from your available VYPR Wallet balance when you send the challenge.</span></label>}{form.wagerType === "match_points" && <label>Points to wager<input type="number" min="1" max="100000" step="1" required value={form.wagerPoints} onChange={e => setForm({...form,wagerPoints:e.target.value})} /><span style={{fontSize:"9px",color:"#a99bb8"}}>Your points are deducted when you send the challenge. The invited player must stake the same amount to accept.</span></label>}
          <label>Additional rules or notes<textarea value={form.rules} maxLength={1000} onChange={e => setForm({...form,rules:e.target.value})} placeholder="Optional map, settings, round limits, or agreed house rules" rows={3} /></label>
          <div className="practice-warning"><ShieldCheck size={17}/><span><b>{form.wagerType === "cash" ? "Cash challenge." : form.wagerType === "match_points" ? "Match Points challenge." : "Free challenge."}</b> {form.wagerType === "cash" ? "Both players stake from their VYPR Wallet. Matching reports credit the winner wallet after VYPR retains its 5% platform fee; an administrator can review disputes or refund stakes." : form.wagerType === "match_points" ? "Both players stake the same number of Match Points. Matching result reports pay the combined pot to the winner; an administrator can review disputes or void the match and refund stakes." : "No points or cash are wagered."}</span></div>
          <button className="primary-btn full" type="submit" disabled={challengeBusy || opponentProfiles.length === 0}>{challengeBusy ? "Sending challenge..." : form.wagerType === "cash" ? "Send cash challenge" : form.wagerType === "match_points" ? "Send points challenge" : "Send free challenge"} <ArrowUpRight size={16}/></button>
        </form>
      </div></div>}
    </main>
  );
}
