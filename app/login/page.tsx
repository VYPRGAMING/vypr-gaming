"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

export default function LoginPage() {
const supabase = createClient();
const router = useRouter();

const [mode, setMode] = useState<"signup" | "login">("signup");
const [email, setEmail] = useState("");
const [password, setPassword] = useState("");
const [username, setUsername] = useState("");
const [message, setMessage] = useState("");
const [loading, setLoading] = useState(false);

  async function handlePasswordReset() {
  setLoading(true);
  setMessage("");

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });

    if (error) throw error;

    setMessage("Password reset link sent! Check your email.");
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Something went wrong."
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
email,
password,
options: {
emailRedirectTo: `${window.location.origin}/auth/callback`,
data: { username: username.trim() },
},
});

if (error) throw error;

setMessage(
"Account created! Check your email if confirmation is required."
);
} else {
const { error } = await supabase.auth.signInWithPassword({
email,
password,
});

if (error) throw error;

router.push("/");
router.refresh();
}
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
    disabled={loading || !email}
    style={{
      display: "block",
      marginBottom: 18,
      background: "none",
      border: 0,
      color: "#b58aff",
      cursor: "pointer"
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
<p style={{ color: "#c7a8ff", marginTop: 18 }}>{message}</p>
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
