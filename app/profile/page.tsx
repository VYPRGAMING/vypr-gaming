
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Gamepad2,
  UserRound,
  Globe,
  Lock,
  Loader2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  country: string;
  region: string;
  favorite_games: string[];
  is_public: boolean;
};

type GamingId = {
  id: string;
  player_id: string;
  platform: string;
  gamer_tag: string | null;
  is_public: boolean;
};

const platforms = [
  "PlayStation",
  "Xbox",
  "Steam",
  "Nintendo Switch",
  "Epic Games",
  "Battle.net",
];

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px 14px",
  borderRadius: 10,
  border: "1px solid #343044",
  background: "#111019",
  color: "#fff",
  outline: "none",
  fontSize: 14,
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  marginBottom: 7,
  color: "#b9b5c9",
  fontSize: 13,
  fontWeight: 600,
};

export default function ProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [userId, setUserId] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [gamingIds, setGamingIds] = useState<GamingId[]>([]);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bio, setBio] = useState("");
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [favoriteGames, setFavoriteGames] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [platform, setPlatform] = useState("PlayStation");
  const [gamerTag, setGamerTag] = useState("");
  const [gamingIdPublic, setGamingIdPublic] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addingGameId, setAddingGameId] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        router.replace("/login");
        return;
      }

      const user = authData.user;
      setUserId(user.id);

      const { data: existingProfile, error: profileError } =
        await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

      if (profileError) {
        setError(profileError.message);
        setLoading(false);
        return;
      }

      let loadedProfile = existingProfile;

      if (!loadedProfile) {
        const startingUsername =
          user.user_metadata?.username || "";

        const { data: newProfile, error: createError } =
          await supabase
            .from("profiles")
            .insert({
              id: user.id,
              username: startingUsername,
              display_name: "",
              avatar_url: "",
              bio: "",
              country: "",
              region: "",
              favorite_games: [],
              is_public: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .select()
            .single();

        if (createError) {
          setError(createError.message);
          setLoading(false);
          return;
        }

        loadedProfile = newProfile;
      }

      const currentProfile = loadedProfile as Profile;

      setProfile(currentProfile);
      setUsername(currentProfile.username || "");
      setDisplayName(currentProfile.display_name || "");
      setAvatarUrl(currentProfile.avatar_url || "");
      setBio(currentProfile.bio || "");
      setCountry(currentProfile.country || "");
      setRegion(currentProfile.region || "");
      setFavoriteGames(
        (currentProfile.favorite_games || []).join(", ")
      );
      setIsPublic(currentProfile.is_public ?? true);

      const { data: ids, error: idsError } = await supabase
        .from("player_gaming_ids")
        .select("*")
        .eq("player_id", user.id)
        .order("created_at", { ascending: true });

      if (idsError) {
        setError(idsError.message);
      } else {
        setGamingIds((ids || []) as GamingId[]);
      }

      setLoading(false);
    }

    loadProfile();
  }, [supabase, router]);

  async function saveProfile() {
    if (!userId) return;

    const cleanUsername = username.trim();

    if (cleanUsername.length < 3) {
      setError("Your username must be at least 3 characters.");
      setMessage("");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    const updatedProfile = {
      username: cleanUsername,
      display_name: displayName.trim(),
      avatar_url: avatarUrl.trim(),
      bio: bio.trim(),
      country: country.trim(),
      region: region.trim(),
      favorite_games: favoriteGames
        .split(",")
        .map((game) => game.trim())
        .filter(Boolean),
      is_public: isPublic,
      updated_at: new Date().toISOString(),
    };

    const { error: updateError } = await supabase
      .from("profiles")
      .update(updatedProfile)
      .eq("id", userId);

    if (updateError) {
      setError(
        updateError.code === "23505"
          ? "That username is already taken. Please choose another."
          : updateError.message
      );
      setSaving(false);
      return;
    }

    const { error: metadataError } =
      await supabase.auth.updateUser({
        data: { username: cleanUsername },
      });

    if (metadataError) {
      setError(
        "Profile saved, but the account username could not be synced: " +
          metadataError.message
      );
    } else {
      setMessage("Your VYPR profile has been saved.");
    }

    setProfile({
      ...(profile as Profile),
      id: userId,
      ...updatedProfile,
    });

    setSaving(false);
  }

  async function addGamingId() {
    if (!userId || !gamerTag.trim()) {
      setError("Enter your gamer tag before adding an account.");
      return;
    }

    setAddingGameId(true);
    setError("");
    setMessage("");

    const { data, error: addError } = await supabase
      .from("player_gaming_ids")
      .insert({
        player_id: userId,
        platform,
        gamer_tag: gamerTag.trim(),
        is_public: gamingIdPublic,
      })
      .select()
      .single();

    if (addError) {
      setError(
        addError.code === "23505"
          ? `You already have a ${platform} account connected. Remove it first if you want to replace it.`
          : addError.message
      );
    } else {
      setGamingIds((current) => [
        ...current,
        data as GamingId,
      ]);
      setGamerTag("");
      setMessage("Gaming account added.");
    }

    setAddingGameId(false);
  }

  async function deleteGamingId(id: string) {
    setError("");
    setMessage("");

    const { error: deleteError } = await supabase
      .from("player_gaming_ids")
      .delete()
      .eq("id", id);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setGamingIds((current) =>
        current.filter((item) => item.id !== id)
      );
      setMessage("Gaming account removed.");
    }
  }

  async function toggleGamingIdVisibility(item: GamingId) {
    const { error: updateError } = await supabase
      .from("player_gaming_ids")
      .update({ is_public: !item.is_public })
      .eq("id", item.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setGamingIds((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? { ...entry, is_public: !item.is_public }
            : entry
        )
      );
    }
  }

  if (loading) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#0b0a10",
          color: "#fff",
          display: "grid",
          placeItems: "center",
        }}
      >
        <p>
          <Loader2
            size={18}
            style={{ verticalAlign: "middle" }}
          />{" "}
          Loading your profile...
        </p>
      </main>
    );
  }
  
  if (!profile) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#0b0a10",
          color: "#fff",
          padding: 30,
        }}
      >
        <p>We couldn't load your profile.</p>
        <p style={{ color: "#ff7777" }}>{error}</p>
        <button
          onClick={() => router.push("/")}
          style={{
            ...inputStyle,
            width: "auto",
            cursor: "pointer",
          }}
        >
          Back to VYPR
        </button>
      </main>
    );
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0b0a10",
        color: "#f5f3ff",
        padding: "24px 16px 60px",
      }}
    >
      <div style={{ maxWidth: 850, margin: "0 auto" }}>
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

        <header style={{ marginBottom: 28 }}>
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
          <h1 style={{ fontSize: 32, margin: "8px 0" }}>
            Player Profile
          </h1>
          <p style={{ color: "#aaa5b8", margin: 0 }}>
            Build your player identity and connect your gaming accounts.
          </p>
        </header>

        {error && (
          <div
            style={{
              background: "#351b25",
              border: "1px solid #8b344c",
              padding: 13,
              borderRadius: 10,
              marginBottom: 16,
              color: "#ffb7c5",
            }}
          >
            {error}
          </div>
        )}

        {message && (
          <div
            style={{
              background: "#1c2b25",
              border: "1px solid #37684f",
              padding: 13,
              borderRadius: 10,
              marginBottom: 16,
              color: "#a9edc5",
            }}
          >
            {message}
          </div>
        )}

        <section
          style={{
            background: "#15131e",
            border: "1px solid #302a40",
            borderRadius: 16,
            padding: 22,
            marginBottom: 20,
          }}
        >
          <h2
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 19,
              marginTop: 0,
            }}
          >
            <UserRound color="#b58aff" size={20} />
            Player information
          </h2>

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 16,
            }}
          >
            <div>
              <label style={labelStyle}>VYPR username *</label>
              <input
                style={inputStyle}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={20}
                placeholder="YourPlayerName"
              />
            </div>

            <div>
              <label style={labelStyle}>Display name</label>
              <input
                style={inputStyle}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                placeholder="Name shown on your profile"
              />
            </div>

            <div>
              <label style={labelStyle}>Country</label>
              <input
                style={inputStyle}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="United States"
              />
            </div>

            <div>
              <label style={labelStyle}>State / Region</label>
              <input
                style={inputStyle}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Pennsylvania"
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>Avatar image URL</label>
            <input
              style={inputStyle}
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
            />
            <p
              style={{
                color: "#817b91",
                fontSize: 12,
                marginBottom: 0,
              }}
            >
              For now, use an image URL. Direct image uploads can be added later.
            </p>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>About me</label>
            <textarea
              style={{
                ...inputStyle,
                minHeight: 100,
                resize: "vertical",
              }}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={500}
              placeholder="Tell other players a little about yourself..."
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>Favorite games</label>
            <input
              style={inputStyle}
              value={favoriteGames}
              onChange={(e) => setFavoriteGames(e.target.value)}
              placeholder="Call of Duty, Fortnite, Dead by Daylight"
            />
            <p
              style={{
                color: "#817b91",
                fontSize: 12,
                marginBottom: 0,
              }}
            >
              Separate games with commas.
            </p>
          </div>

          <div
            style={{
              borderTop: "1px solid #302a40",
              marginTop: 20,
              paddingTop: 18,
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
              />
              <span style={{ fontSize: 14 }}>
                Make my player profile public
              </span>
            </label>
            <p
              style={{
                color: "#817b91",
                fontSize: 12,
                margin: "7px 0 0 25px",
              }}
            >
              When disabled, only you can view your profile information.
            </p>
          </div>
        </section>

        <section
          style={{
            background: "#15131e",
            border: "1px solid #302a40",
            borderRadius: 16,
            padding: 22,
            marginBottom: 20,
          }}
        >
          <h2
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 19,
              marginTop: 0,
            }}
          >
            <Gamepad2 color="#b58aff" size={20} />
            Connected gaming accounts
          </h2>

          <p style={{ color: "#aaa5b8", fontSize: 13 }}>
            Add your gamer tags so other players can identify you on your gaming platforms.
          </p>

          {gamingIds.length === 0 && (
            <p style={{ color: "#817b91", fontSize: 14 }}>
              You haven't connected any gaming accounts yet.
            </p>
          )}

          <div style={{ display: "grid", gap: 10 }}>
            {gamingIds.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 12,
                  background: "#100f17",
                  border: "1px solid #302a40",
                  borderRadius: 10,
                  padding: 13,
                }}
              >
                <div style={{ flex: 1, minWidth: 130 }}>
                  <b
                    style={{
                      display: "block",
                      fontSize: 14,
                    }}
                  >
                    {item.platform}
                  </b>
                  <span style={{ color: "#aaa5b8", fontSize: 13 }}>
                    {item.gamer_tag || "No gamer tag"}
                  </span>
                </div>

                <button
                  onClick={() => toggleGamingIdVisibility(item)}
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#bda2ff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 12,
                  }}
                >
                  {item.is_public ? (
                    <Globe size={15} />
                  ) : (
                    <Lock size={15} />
                  )}
                  {item.is_public ? "Public" : "Private"}
                </button>

                <button
                  onClick={() => deleteGamingId(item.id)}
                  title="Remove account"
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#ff8292",
                    cursor: "pointer",
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>

          <div
            style={{
              borderTop: "1px solid #302a40",
              marginTop: 20,
              paddingTop: 18,
            }}
          >
            <h3 style={{ fontSize: 15, marginTop: 0 }}>
              Add a gaming account
            </h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(170px, 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle}>Platform</label>
                <select
                  style={inputStyle}
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                >
                  {platforms.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Gamer tag / ID</label>
                <input
                  style={inputStyle}
                  value={gamerTag}
                  onChange={(e) => setGamerTag(e.target.value)}
                  placeholder="Your gamer tag"
                />
              </div>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                cursor: "pointer",
                marginTop: 14,
                fontSize: 13,
              }}
            >
              <input
                type="checkbox"
                checked={gamingIdPublic}
                onChange={(e) => setGamingIdPublic(e.target.checked)}
              />
              Show this gaming account publicly
            </label>

            <button
              onClick={addGamingId}
              disabled={addingGameId}
              style={{
                marginTop: 14,
                background: "#8d55ed",
                color: "#fff",
                border: 0,
                borderRadius: 9,
                padding: "11px 16px",
                fontWeight: 700,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                opacity: addingGameId ? 0.6 : 1,
              }}
            >
              <Plus size={17} />
              {addingGameId ? "Adding..." : "Add gaming account"}
            </button>
          </div>
        </section>

        <button
          onClick={saveProfile}
          disabled={saving}
          style={{
            width: "100%",
            background: "#9a63f5",
            color: "#fff",
            border: 0,
            borderRadius: 11,
            padding: 15,
            fontSize: 15,
            fontWeight: 800,
            cursor: "pointer",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 9,
            opacity: saving ? 0.6 : 1,
          }}
        >
          <Save size={18} />
          {saving ? "Saving profile..." : "Save profile"}
        </button>
      </div>
    </main>
  );
}

  if (!profile) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#0b0a10",
          color: "#fff",
          padding: 30,
        }}
      >
        <p>We couldn't load your profile.</p>
        <p style={{ color: "#ff7777" }}>{error}</p>
        <button
          onClick={() => router.push("/")}
          style={{
            ...inputStyle,
            width: "auto",
            cursor: "pointer",
          }}
        >
          Back to VYPR
        </button>
      </main>
    );
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#0b0a10",
        color: "#f5f3ff",
        padding: "24px 16px 60px",
      }}
    >
      <div style={{ maxWidth: 850, margin: "0 auto" }}>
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

        <header style={{ marginBottom: 28 }}>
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
          <h1 style={{ fontSize: 32, margin: "8px 0" }}>
            Player Profile
          </h1>
          <p style={{ color: "#aaa5b8", margin: 0 }}>
            Build your player identity and connect your gaming accounts.
          </p>
        </header>

        {error && (
          <div
            style={{
              background: "#351b25",
              border: "1px solid #8b344c",
              padding: 13,
              borderRadius: 10,
              marginBottom: 16,
              color: "#ffb7c5",
            }}
          >
            {error}
          </div>
        )}

        {message && (
          <div
            style={{
              background: "#1c2b25",
              border: "1px solid #37684f",
              padding: 13,
              borderRadius: 10,
              marginBottom: 16,
              color: "#a9edc5",
            }}
          >
            {message}
          </div>
        )}

        <section
          style={{
            background: "#15131e",
            border: "1px solid #302a40",
            borderRadius: 16,
            padding: 22,
            marginBottom: 20,
          }}
        >
          <h2
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 19,
              marginTop: 0,
            }}
          >
            <UserRound color="#b58aff" size={20} />
            Player information
          </h2>

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 16,
            }}
          >
            <div>
              <label style={labelStyle}>VYPR username *</label>
              <input
                style={inputStyle}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={20}
                placeholder="YourPlayerName"
              />
            </div>

            <div>
              <label style={labelStyle}>Display name</label>
              <input
                style={inputStyle}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                placeholder="Name shown on your profile"
              />
            </div>

            <div>
              <label style={labelStyle}>Country</label>
              <input
                style={inputStyle}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="United States"
              />
            </div>

            <div>
              <label style={labelStyle}>State / Region</label>
              <input
                style={inputStyle}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Pennsylvania"
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>Avatar image URL</label>
            <input
              style={inputStyle}
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
            />
            <p
              style={{
                color: "#817b91",
                fontSize: 12,
                marginBottom: 0,
              }}
            >
              For now, use an image URL. Direct image uploads can be added later.
            </p>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>About me</label>
            <textarea
              style={{
                ...inputStyle,
                minHeight: 100,
                resize: "vertical",
              }}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={500}
              placeholder="Tell other players a little about yourself..."
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>Favorite games</label>
            <input
              style={inputStyle}
              value={favoriteGames}
              onChange={(e) => setFavoriteGames(e.target.value)}
              placeholder="Call of Duty, Fortnite, Dead by Daylight"
            />
            <p
              style={{
                color: "#817b91",
                fontSize: 12,
                marginBottom: 0,
              }}
            >
              Separate games with commas.
            </p>
          </div>

          <div
            style={{
              borderTop: "1px solid #302a40",
              marginTop: 20,
              paddingTop: 18,
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
              />
              <span style={{ fontSize: 14 }}>
                Make my player profile public
              </span>
            </label>
            <p
              style={{
                color: "#817b91",
                fontSize: 12,
                margin: "7px 0 0 25px",
              }}
            >
              When disabled, only you can view your profile information.
            </p>
          </div>
        </section>

        <section
          style={{
            background: "#15131e",
            border: "1px solid #302a40",
            borderRadius: 16,
            padding: 22,
            marginBottom: 20,
          }}
        >
          <h2
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 19,
              marginTop: 0,
            }}
          >
            <Gamepad2 color="#b58aff" size={20} />
            Connected gaming accounts
          </h2>

          <p style={{ color: "#aaa5b8", fontSize: 13 }}>
            Add your gamer tags so other players can identify you on your gaming platforms.
          </p>

          {gamingIds.length === 0 && (
            <p style={{ color: "#817b91", fontSize: 14 }}>
              You haven't connected any gaming accounts yet.
            </p>
          )}

          <div style={{ display: "grid", gap: 10 }}>
            {gamingIds.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 12,
                  background: "#100f17",
                  border: "1px solid #302a40",
                  borderRadius: 10,
                  padding: 13,
                }}
              >
                <div style={{ flex: 1, minWidth: 130 }}>
                  <b
                    style={{
                      display: "block",
                      fontSize: 14,
                    }}
                  >
                    {item.platform}
                  </b>
                  <span style={{ color: "#aaa5b8", fontSize: 13 }}>
                    {item.gamer_tag || "No gamer tag"}
                  </span>
                </div>

                <button
                  onClick={() => toggleGamingIdVisibility(item)}
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#bda2ff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 12,
                  }}
                >
                  {item.is_public ? (
                    <Globe size={15} />
                  ) : (
                    <Lock size={15} />
                  )}
                  {item.is_public ? "Public" : "Private"}
                </button>

                <button
                  onClick={() => deleteGamingId(item.id)}
                  title="Remove account"
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#ff8292",
                    cursor: "pointer",
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>

          <div
            style={{
              borderTop: "1px solid #302a40",
              marginTop: 20,
              paddingTop: 18,
            }}
          >
            <h3 style={{ fontSize: 15, marginTop: 0 }}>
              Add a gaming account
            </h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(170px, 1fr))",
                gap: 12,
              }}
            >
              <div>
                <label style={labelStyle}>Platform</label>
                <select
                  style={inputStyle}
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                >
                  {platforms.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Gamer tag / ID</label>
                <input
                  style={inputStyle}
                  value={gamerTag}
                  onChange={(e) => setGamerTag(e.target.value)}
                  placeholder="Your gamer tag"
                />
              </div>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                cursor: "pointer",
                marginTop: 14,
                fontSize: 13,
              }}
            >
              <input
                type="checkbox"
                checked={gamingIdPublic}
                onChange={(e) => setGamingIdPublic(e.target.checked)}
              />
              Show this gaming account publicly
            </label>

            <button
              onClick={addGamingId}
              disabled={addingGameId}
              style={{
                marginTop: 14,
                background: "#8d55ed",
                color: "#fff",
                border: 0,
                borderRadius: 9,
                padding: "11px 16px",
                fontWeight: 700,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                opacity: addingGameId ? 0.6 : 1,
              }}
            >
              <Plus size={17} />
              {addingGameId ? "Adding..." : "Add gaming account"}
            </button>
          </div>
        </section>

        <button
          onClick={saveProfile}
          disabled={saving}
          style={{
            width: "100%",
            background: "#9a63f5",
            color: "#fff",
            border: 0,
            borderRadius: 11,
            padding: 15,
            fontSize: 15,
            fontWeight: 800,
            cursor: "pointer",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 9,
            opacity: saving ? 0.6 : 1,
          }}
        >
          <Save size={18} />
          {saving ? "Saving profile..." : "Save profile"}
        </button>
      </div>
    </main>
  );
}

