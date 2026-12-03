"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

export default function ResetPasswordPage() {
  const supabase = createClient();
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) throw error;

      setMessage("Password updated successfully!");

      setTimeout(() => {
        router.push("/login");
      }, 1500);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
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

        <h1 style={{ fontSize: 30 }}>
          Reset Password
        </h1>

        <p style={{ color: "#aaa2b8" }}>
          Choose a new password for your account.
        </p>

        <form onSubmit={handleSubmit}>
          <input
            required
            type="password"
            minLength={6}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="New password"
            style={inputStyle}
          />

          <input
            required
            type="password"
            minLength={6}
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
              cursor: "pointer"
            }}
          >
            {loading ? "PLEASE WAIT..." : "UPDATE PASSWORD"}
          </button>
        </form>

        {message && (
          <p style={{ color: "#c7a8ff", marginTop: 18 }}>
            {message}
          </p>
        )}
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
