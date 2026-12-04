"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

export default function ResetPasswordPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingLink, setCheckingLink] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);

  useEffect(() => {
    let active = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session) {
        setHasRecoverySession(true);
        setMessage("");
        setCheckingLink(false);
      }
    });

    async function establishRecoverySession() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const tokenHash = params.get("token_hash");
      const tokenType = params.get("type");

      // PKCE recovery links arrive with an authorization code. Exchange it
      // in the browser so Supabase can use the verifier stored for this client.
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);

        if (error) {
          if (active) {
            setMessage("This password-reset link is invalid or has expired. Return to sign in and request a new link.");
            setCheckingLink(false);
          }
          return;
        }

        // Remove the one-time code from the visible address bar after use.
        window.history.replaceState({}, document.title, window.location.pathname);
      } else if (tokenHash && tokenType === "recovery") {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: "recovery",
        });

        if (error) {
          if (active) {
            setMessage("This password-reset link is invalid or has expired. Return to sign in and request a new link.");
            setCheckingLink(false);
          }
          return;
        }

        // Remove the one-time token from the visible address bar after use.
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      const { data, error } = await supabase.auth.getSession();
      if (!active) return;

      if (error) {
        setMessage("We couldn't verify this reset link. Request a new one and try again.");
      } else if (data.session) {
        setHasRecoverySession(true);
      } else {
        setMessage("This password-reset link is invalid or has expired. Return to sign in and request a new link.");
      }

      setCheckingLink(false);
    }

    establishRecoverySession();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");

    if (!hasRecoverySession) {
      setMessage("Please request a fresh password-reset link before choosing a new password.");
      return;
    }

    if (password.length < 6) {
      setMessage("Your password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setMessage("Password updated successfully! You can now sign in with your new password.");

      await supabase.auth.signOut();

      window.setTimeout(() => {
        router.replace("/login");
      }, 1800);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please request a new reset link."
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
        }}>
          VYPR GAMING
        </div>

        <h1 style={{ fontSize: 30 }}>Reset Password</h1>
        <p style={{ color: "#aaa2b8" }}>
          Choose a new password for your account.
        </p>

        {checkingLink ? (
          <p style={{ color: "#c7a8ff" }}>Checking your reset link...</p>
        ) : hasRecoverySession ? (
          <form onSubmit={handleSubmit}>
            <input
              required
              type="password"
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="New password"
              style={inputStyle}
            />

            <input
              required
              type="password"
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              style={inputStyle}
            />

            <button
              disabled={loading}
              type="submit"
              style={{
                width: "100%",
                marginTop: 20,
                padding: 15,
                border: 0,
                borderRadius: 9,
                background: "#8547e8",
                color: "white",
                fontWeight: 800,
                cursor: "pointer",
                opacity: loading ? 0.65 : 1
              }}
            >
              {loading ? "PLEASE WAIT..." : "UPDATE PASSWORD"}
            </button>
          </form>
        ) : null}

        {message && (
          <p style={{ color: "#c7a8ff", marginTop: 18, lineHeight: 1.5 }}>
            {message}
          </p>
        )}

        <p style={{ marginTop: 24 }}>
          <a href="/login" style={{ color: "#b58aff" }}>
            Back to sign in
          </a>
        </p>
      </section>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  marginTop: 16,
  padding: 13,
  borderRadius: 8,
  border: "1px solid #40334f",
  background: "#090811",
  color: "white"
};
