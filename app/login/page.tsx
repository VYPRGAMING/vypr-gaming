"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

export default function LoginPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get("error");
    if (!error) return;

    const messages: Record<string, string> = {
      missing_code: "That verification link is incomplete. Please request a fresh link.",
      auth_callback_failed: "We couldn't verify that link. Please request a new one and try again.",
      supabase_not_configured: "VYPR's sign-in service is not configured correctly. Please try again later.",
    };

    setMode("login");
    setMessage(messages[error] || "We couldn't complete sign-in. Please try again.");
  }, []);

  async function handlePasswordReset() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setMessage("Enter your email address first.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        // The server callback exchanges Supabase's one-time code and stores
        // the recovery session before sending the player to the reset form.
        redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
      });

      if (error) throw error;
      setMessage("Password reset email sent. Check your inbox and spam folder.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "We couldn't send the reset email. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: { username: username.trim() },
          },
        });

        if (error) throw error;
        setMessage("Account created! Check your email if confirmation is required.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;
        router.push("/");
        router.refresh();
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      background: "#090811",
      color: "white",
      padding: 24,
      fontFamily: "Arial, sans-serif"
    }}>
      <section style={{
        width: "100%",
        maxWidth: 430,
        padding: 32,
        border: "1px solid #302344",
        borderRadius: 18,
        background: "#13101d"
      }}>
        <div style={{
          color: "#a879ff",
          fontSize: 13,
          letterSpacing: 5,
          fontWeight: 800
        }}>VYPR GAMING</div>

        <h1 style={{ fontSize: 30, marginBottom: 8 }}>
          {mode === "signup" ? "Join the arena." : "Welcome back."}
        </h1>

        <p style={{ color: "#aaa2b8", marginBottom: 26 }}>
          Your skill. Your rival. Your arena.
        </p>

        <form onSubmit={handleSubmit}>
          {mode === "signup" && (
            <label style={{ display: "block", marginBottom: 16 }}>
              Username
              <input
                required
                minLength={3}
                maxLength={20}
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="Choose a gamer tag"
                style={inputStyle}
              />
            </label>
          )}

          <label style={{ display: "block", marginBottom: 16 }}>
            Email
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              style={inputStyle}
            />
          </label>

          <label style={{ display: "block", marginBottom: 20 }}>
            Password
            <input
              required
              type="password"
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              style={inputStyle}
            />
          </label>

          {mode === "login" && (
            <button
              type="button"
              onClick={handlePasswordReset}
              disabled={loading || !email.trim()}
              style={{
                display: "block",
                marginBottom: 18,
                background: "none",
                border: 0,
                color: "#b58aff",
                cursor: "pointer",
                opacity: loading || !email.trim() ? 0.55 : 1
              }}
            >
              Forgot Password?
            </button>
          )}

          <button disabled={loading} type="submit" style={{
            width: "100%",
            padding: 15,
            border: 0,
            borderRadius: 9,
            background: "#8547e8",
            color: "white",
            fontWeight: 800,
            cursor: "pointer"
          }}>
            {loading ? "PLEASE WAIT..." :
              mode === "signup" ? "CREATE ACCOUNT" : "SIGN IN"}
          </button>
        </form>

        {message && (
          <p role="status" style={{ color: "#c7a8ff", marginTop: 18, lineHeight: 1.5 }}>
            {message}
          </p>
        )}

        <p style={{ color: "#aaa2b8", marginTop: 24, textAlign: "center" }}>
          {mode === "signup" ? "Already have an account?" : "New to VYPR?"}
          {" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signup" ? "login" : "signup");
              setMessage("");
            }}
            style={{
              color: "#b58aff",
              background: "none",
              border: 0,
              cursor: "pointer"
            }}
          >
            {mode === "signup" ? "Sign in" : "Create account"}
          </button>
        </p>
      </section>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  marginTop: 8,
  padding: 13,
  borderRadius: 8,
  border: "1px solid #40334f",
  background: "#090811",
  color: "white"
};
