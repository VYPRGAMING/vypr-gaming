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
  const [specialCode, setSpecialCode] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [awaitingEmailConfirmation, setAwaitingEmailConfirmation] = useState(false);
  const [confirmationCode, setConfirmationCode] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("verify") === "1") {
      setMode("login");
      setAwaitingEmailConfirmation(true);
    }

    const error = params.get("error");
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

  async function handleEmailConfirmation(e: React.FormEvent) {
    e.preventDefault();
    const token = confirmationCode.replace(/\D/g, "");
    if (!email.trim() || token.length !== 8) {
      setMessage("Enter the 8-digit code from your confirmation email.");
      return;
    }

    setLoading(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        // Supabase email confirmation OTPs use the "email" verification type.
        type: "email",
      });
      if (error) throw error;
      setAwaitingEmailConfirmation(false);
      setMessage("Email confirmed! Welcome to VYPR.");
      router.push("/?vypr-entry=1");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That code could not be verified. Request a new email and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendConfirmation() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setMessage("Enter the email address you used to create your VYPR account first.");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
      setMessage("A fresh confirmation email has been sent. Check your inbox and spam folder.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn't resend the confirmation email. Please wait a minute and try again.");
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
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              username: username.trim(),
              
            },
          },
        });

        if (error) throw error;
        if (!data.session) {
          setAwaitingEmailConfirmation(true);
          setMessage("Your account is almost ready. Enter the verification code from the email below, or use the confirmation link in the email.");
        } else {
          setMessage("Account created! Welcome to VYPR.");
          router.push("/?vypr-entry=1");
          router.refresh();
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          if (error.message.toLowerCase().includes("email not confirmed")) {
            setAwaitingEmailConfirmation(true);
            setMessage("Your email still needs confirmation. Enter the 8-digit code we sent, or resend the confirmation email.");
            return;
          }
          throw error;
        }
        if (specialCode.trim()) {
          const { error: codeError, data: codeResult } = await supabase.rpc("redeem_vypr_special_code", {
            p_code: specialCode.trim().toUpperCase(),
          });
          if (codeError) { setMessage(codeError.message); router.push('/'); router.refresh(); return; }
          setMessage(codeResult?.reward_type === "first20_rewards"
            ? "Founding-member reward redeemed! 150 Match Points have been added."
            : "Your eligible offer has been applied.");
        }
        router.push("/?vypr-entry=1");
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
    <main className="auth-page">
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,360px),1fr))",gap:36,alignItems:"center",width:"100%",maxWidth:1040,position:"relative",zIndex:1}}>
      <section className="auth-card">
        <div className="auth-brand"><span>VYPR <em>GAMING</em></span></div>

        <h1 style={{ fontSize: 30, marginBottom: 8 }}>
          {mode === "signup" ? "Join the arena." : "Welcome back."}
        </h1>

        <p style={{ color: "#aaa2b8", marginBottom: 26 }}>
          Your skill. Your rival. Your arena.
        </p>

        {!awaitingEmailConfirmation && <form onSubmit={handleSubmit}>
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

          {mode === "login" && (
            <label style={{ display: "block", marginBottom: 18 }}>
              Redeem code (optional)
              <input
                value={specialCode}
                onChange={e => setSpecialCode(e.target.value.toUpperCase())}
                placeholder="Enter promotional code"
                autoCapitalize="characters"
                maxLength={32}
                style={inputStyle}
              />
              <span style={{ display: "block", color: "#aaa2b8", fontSize: 11, marginTop: 6, lineHeight: 1.45 }}>
                Have a promotional code? Enter it here to claim an eligible offer.
              </span>
            </label>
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
        </form>}

        {!awaitingEmailConfirmation && (
          <button
            type="button"
            onClick={() => { setAwaitingEmailConfirmation(true); setMessage(""); }}
            style={{ display: "block", margin: "18px auto 0", background: "none", border: 0, color: "#c7a8ff", cursor: "pointer", textDecoration: "underline" }}
          >
            Already have an 8-digit verification code?
          </button>
        )}

        {awaitingEmailConfirmation && (
          <section style={{ marginTop: 22, padding: 18, border: "1px solid #60428a", borderRadius: 10, background: "#1b1428" }}>
            <h2 style={{ fontSize: 18, marginTop: 0 }}>Verify your email</h2>
            <label style={{ display: "block", marginBottom: 14, color: "#c8bfd4", fontSize: 13 }}>
              Email address used to create your account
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
            <p style={{ color: "#c8bfd4", fontSize: 13, lineHeight: 1.5 }}>
              Enter the 8-digit code sent to this email address. Check your spam folder if you don't see it.
            </p>
            <form onSubmit={handleEmailConfirmation}>
              <input
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                value={confirmationCode}
                onChange={e => setConfirmationCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                placeholder="Verification code"
                style={inputStyle}
              />
              <button disabled={loading} type="submit" style={{ width: "100%", marginTop: 12, padding: 13, border: 0, borderRadius: 9, background: "#8547e8", color: "white", fontWeight: 800, cursor: "pointer" }}>
                {loading ? "VERIFYING..." : "CONFIRM EMAIL"}
              </button>
            </form>
            <button type="button" onClick={handleResendConfirmation} disabled={loading} style={{ display: "block", margin: "14px auto 0", background: "none", border: 0, color: "#c7a8ff", cursor: "pointer", textDecoration: "underline" }}>
              Resend confirmation email
            </button>
            <button type="button" onClick={() => { setAwaitingEmailConfirmation(false); setConfirmationCode(""); setMessage(""); }} style={{ display: "block", margin: "12px auto 0", background: "none", border: 0, color: "#aaa2b8", cursor: "pointer" }}>
              Use a different email address
            </button>
          </section>
        )}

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
              setAwaitingEmailConfirmation(false);
              setConfirmationCode("");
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
      <section style={{maxWidth:520,padding:"18px 8px",color:"#f7f2ff"}}>
        <div style={{color:"#c69aff",fontSize:11,fontWeight:900,letterSpacing:4,marginBottom:14}}>WELCOME TO THE ARENA</div>
        <h2 style={{fontSize:"clamp(38px,6vw,64px)",lineHeight:0.98,letterSpacing:-1,margin:"0 0 18px",fontWeight:950}}>FIND YOUR RIVAL.<br/>BUILD YOUR LEGACY.</h2>
        <p style={{color:"#c8bdd7",fontSize:16,lineHeight:1.75,maxWidth:470}}>VYPR brings competitive players together. Challenge a rival, build a squad, join tournaments, share results, and climb the leaderboard.</p>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:10,margin:"26px 0"}}>
          {[["01","PLAYER CHALLENGES","Set up free or Match Points matches with other players."],["02","TEAMS & COMMUNITY","Find teammates, recruit players, and connect."],["03","TOURNAMENTS","Register, follow brackets, and report results."],["04","MATCH POINTS","Earn and use VYPR points for eligible platform rewards."]].map(([n,title,body])=><div key={n} style={{padding:14,borderRadius:12,border:"1px solid #52396e",background:"#110b1dcc"}}><div style={{color:"#bb8bff",fontSize:10,fontWeight:900,letterSpacing:2}}>{n}</div><b style={{display:"block",fontSize:12,letterSpacing:1,margin:"8px 0"}}>{title}</b><p style={{fontSize:12,lineHeight:1.55,color:"#bcb0cb",margin:0}}>{body}</p></div>)}
        </div>
        <p style={{fontSize:11,lineHeight:1.6,color:"#9e91ad"}}>Free to join. Match Points are platform points, not cash. Real-money entries, wagers, and withdrawals are not currently enabled.</p>
        <div style={{display:"flex",gap:16,flexWrap:"wrap",marginTop:18,fontSize:12}}><a href="/rules" style={{color:"#c7a8ff"}}>Competition rules</a><a href="/terms" style={{color:"#c7a8ff"}}>Terms</a><a href="/privacy" style={{color:"#c7a8ff"}}>Privacy</a><a href="/refund-policy" style={{color:"#c7a8ff"}}>Refund policy</a></div>
      </section>
      </div>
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
