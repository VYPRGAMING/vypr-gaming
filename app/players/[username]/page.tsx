
"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Gamepad2,
  Globe,
  MapPin,
  UserRound,
  Loader2,
  Lock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type PublicProfile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  country: string | null;
  region: string | null;
  favorite_games: string[] | null;
  is_public: boolean;
};

type PublicGamingId = {
  id: string;
  platform: string;
  gamer_tag: string | null;
  is_public: boolean;
};

const panelStyle: React.CSSProperties = {
  background: "#15131e",
  border: "1px solid #302a40",
  borderRadius: 16,
  padding: 22,
  marginBottom: 18,
};

export default function PublicPlayerProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username || "").trim();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [gamingIds, setGamingIds] = useState<PublicGamingId[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadPublicProfile() {
      setLoading(true);
      setError("");
      setNotFound(false);

      const { data, error: profileError } = await supabase
        .from("profiles")
        .select(
          "id, username, display_name, avatar_url, bio, country, region, favorite_games, is_public"
        )
        .ilike("username", username)
        .maybeSingle();

      if (!active) return;

      if (profileError) {
        setError(profileError.message);
        setLoading(false);
        return;
      }

      if (!data || !data.is_public) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setProfile(data as PublicProfile);

      const { data: ids, error: idsError } = await supabase
        .from("player_gaming_ids")
        .select("id, platform, gamer_tag, is_public")
        .eq("player_id", data.id)
        .eq("is_public", true)
        .order("created_at", { ascending: true });

      if (!active) return;

      if (idsError) {
        setError(idsError.message);
      } else {
        setGamingIds((ids || []) as PublicGamingId[]);
      }

      setLoading(false);
    }

    if (username) {
      loadPublicProfile();
    } else {
      setNotFound(true);
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [supabase, username]);

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0b0a10",
        color: "#f5f3ff",
        padding: "24px 16px 60px",
      }}
    >
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <button
          onClick={() => router.push("/")}
          style={{
            background: "transparent",
            border: 0,
            color: "#c5b4ff",
            display: "flex",
            alignItems: "center",
            gap: 8,
            cursor: "pointer",
            marginBottom: 24,
          }}
        >
          <ArrowLeft size={18} /> Back to VYPR
        </button>

        <div
          style={{
            color: "#a879ff",
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: 3,
          }}
        >
          VYPR GAMING
        </div>

        {loading ? (
          <div
            style={{
              ...panelStyle,
              marginTop: 18,
              textAlign: "center",
              color: "#aaa5b8",
            }}
          >
            <Loader2 size={20} /> Loading player profile...
          </div>
        ) : notFound ? (
          <div
            style={{
              ...panelStyle,
              marginTop: 18,
              textAlign: "center",
            }}
          >
            <Lock size={30} color="#b58aff" />
            <h1 style={{ fontSize: 24 }}>
              Player profile unavailable
            </h1>
            <p style={{ color: "#aaa5b8" }}>
              This player doesn't exist or their profile is private.
            </p>
          </div>
        ) : profile ? (
          <>
            <section style={{ ...panelStyle, marginTop: 18 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 18,
                  flexWrap: "wrap",
                }}
              >
                <div aria-label="Player avatar" role="img" style={{ width: 104, height: 104, flex: "0 0 104px", borderRadius: "50%", overflow: "hidden", border: "2px solid #9b72c4", backgroundColor: "#17131d", backgroundImage: profile.avatar_url?.startsWith("dark-divine:") ? "url(/avatars/dark-divine-sprite.webp)" : undefined, backgroundSize: profile.avatar_url?.startsWith("dark-divine:") ? "300% 200%" : undefined, backgroundPosition: profile.avatar_url?.startsWith("dark-divine:") ? ({"dark-divine:masculine-01":"0% 0%","dark-divine:masculine-02":"50% 0%","dark-divine:masculine-03":"100% 0%","dark-divine:feminine-01":"0% 100%","dark-divine:feminine-02":"50% 100%","dark-divine:feminine-03":"100% 100%"} as Record<string,string>)[profile.avatar_url] || "0% 0%" : undefined, backgroundRepeat: "no-repeat", display: "grid", placeItems: "center", color: "#e5d4f5", fontSize: 25, fontWeight: 800 }}>
                  {!profile.avatar_url?.startsWith("dark-divine:") && (profile.display_name || profile.username || "VG").slice(0, 2).toUpperCase()}
                </div>

                <div style={{ flex: "1 1 220px" }}>
                  <div
                    style={{
                      color: "#a879ff",
                      fontSize: 12,
                      fontWeight: 800,
                      letterSpacing: 2,
                    }}
                  >
                    VYPR PLAYER
                  </div>
                  <h1 style={{ fontSize: 30, margin: "6px 0" }}>
                    {profile.display_name || profile.username}
                  </h1>
                  <p style={{ color: "#bda2ff", margin: 0 }}>
                    @{profile.username}
                  </p>

                  {(profile.country || profile.region) && (
                    <p
                      style={{
                        color: "#aaa5b8",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginBottom: 0,
                        fontSize: 13,
                      }}
                    >
                      <MapPin size={14} />
                      {[profile.region, profile.country]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  )}
                </div>

                <div
                  style={{
                    color: "#a9edc5",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  <Globe size={15} /> PUBLIC PROFILE
                </div>
              </div>

              {profile.bio && (
                <div
                  style={{
                    borderTop: "1px solid #302a40",
                    marginTop: 22,
                    paddingTop: 18,
                  }}
                >
                  <h2 style={{ fontSize: 16, marginTop: 0 }}>
                    About
                  </h2>
                  <p
                    style={{
                      color: "#c4c0ce",
                      whiteSpace: "pre-wrap",
                      lineHeight: 1.6,
                      marginBottom: 0,
                    }}
                  >
                    {profile.bio}
                  </p>
                </div>
              )}
            </section>

            <section style={panelStyle}>
              <h2
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  fontSize: 18,
                  marginTop: 0,
                }}
              >
                <Gamepad2 color="#b58aff" size={20} />
                Favorite games
              </h2>

              {profile.favorite_games?.length ? (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 9,
                  }}
                >
                  {profile.favorite_games.map((game) => (
                    <span
                      key={game}
                      style={{
                        background: "#292039",
                        border: "1px solid #49366a",
                        borderRadius: 20,
                        padding: "7px 12px",
                        color: "#e4d8ff",
                        fontSize: 13,
                      }}
                    >
                      {game}
                    </span>
                  ))}
                </div>
              ) : (
                <p style={{ color: "#817b91", marginBottom: 0 }}>
                  No favorite games listed.
                </p>
              )}
            </section>

            <section style={panelStyle}>
              <h2
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  fontSize: 18,
                  marginTop: 0,
                }}
              >
                <Gamepad2 color="#b58aff" size={20} />
                Public gaming accounts
              </h2>

              {gamingIds.length ? (
                <div style={{ display: "grid", gap: 10 }}>
                  {gamingIds.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        background: "#100f17",
                        border: "1px solid #302a40",
                        borderRadius: 10,
                        padding: 14,
                      }}
                    >
                      <Gamepad2 size={19} color="#b58aff" />
                      <div>
                        <b style={{ display: "block", fontSize: 14 }}>
                          {item.platform}
                        </b>
                        <span
                          style={{ color: "#c4c0ce", fontSize: 13 }}
                        >
                          {item.gamer_tag || "Gamer tag not provided"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "#817b91", marginBottom: 0 }}>
                  No public gaming accounts connected.
                </p>
              )}
            </section>
          </>
        ) : null}

        {error && (
          <p
            style={{
              color: "#ff9aaa",
              background: "#351b25",
              border: "1px solid #8b344c",
              borderRadius: 9,
              padding: 12,
            }}
          >
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
