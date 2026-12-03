"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ApplicationError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep diagnostic details in the browser console without exposing them
    // as raw application errors in the page.
    console.error("VYPR application error:", error);
  }, [error]);

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#090811",
        color: "#f5f3ff",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 520,
          padding: 30,
          border: "1px solid #49366a",
          borderRadius: 16,
          background: "#15121e",
          textAlign: "center",
        }}
      >
        <div
          style={{
            color: "#a879ff",
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: 4,
          }}
        >
          VYPR GAMING
        </div>
        <h1 style={{ fontSize: 26, marginBottom: 10 }}>
          Something interrupted the arena.
        </h1>
        <p style={{ color: "#b8b0c5", lineHeight: 1.6 }}>
          This page ran into an unexpected problem. Your account and saved
          matches have not been intentionally changed. Try loading the page
          again, or return to sign in.
        </p>
        <button
          onClick={() => reset()}
          style={{
            width: "100%",
            padding: 14,
            marginTop: 12,
            border: 0,
            borderRadius: 9,
            background: "#8547e8",
            color: "#fff",
            fontWeight: 800,
            cursor: "pointer",
          }}
        >
          TRY AGAIN
        </button>
        <p style={{ marginTop: 20 }}>
          <Link href="/login" style={{ color: "#c5a7ff" }}>
            Return to sign in
          </Link>
        </p>
        {error.digest ? (
          <p style={{ color: "#817b91", fontSize: 11 }}>
            Reference: {error.digest}
          </p>
        ) : null}
      </section>
    </main>
  );
}
