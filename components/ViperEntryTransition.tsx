"use client";

import { useEffect, useState } from "react";

export default function ViperEntryTransition() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("vypr-entry") !== "1") return;
    url.searchParams.delete("vypr-entry");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), 1900);
    return () => window.clearTimeout(timer);
  }, []);

  if (!active) return null;

  return (
    <div className="vypr-entry-overlay" role="status" aria-label="Entering VYPR Gaming">
      <style>{`
        .vypr-entry-overlay{position:fixed;inset:0;z-index:99999;display:grid;place-content:center;justify-items:center;gap:0;background:radial-gradient(ellipse at 50% 48%,#241039 0%,#09070e 42%,#030305 78%);overflow:hidden;animation:vypr-screen 1.9s ease forwards}
        .vypr-entry-overlay:before{content:"";position:absolute;inset:-40%;background:conic-gradient(from 0deg,transparent,#8e39e8,transparent 30%);opacity:0;animation:vypr-flash 1.9s ease forwards}
        .vypr-entry-snake{position:relative;width:min(58vw,330px);height:auto;filter:drop-shadow(0 0 22px #8c36e9);animation:vypr-strike 1.9s cubic-bezier(.2,.8,.2,1) both}
        .vypr-entry-wordmark{position:relative;margin-top:-14px;color:#eeeaf5;font-size:clamp(42px,9vw,76px);font-weight:950;letter-spacing:.16em;text-shadow:0 0 24px #8c36e9;opacity:0;animation:vypr-word 1.9s ease forwards}
        .vypr-entry-wordmark span{display:block;text-align:center;font-size:10px;letter-spacing:.65em;color:#a77bd0;margin-top:8px}
        @keyframes vypr-strike{0%{opacity:0;transform:translateY(90px) scale(.52)}25%{opacity:1;transform:translateY(0) scale(1)}62%{transform:translateY(-18px) scale(1.16)}78%{transform:translateY(4px) scale(.98)}100%{opacity:0;transform:translateY(-36px) scale(1.08)}}
        @keyframes vypr-word{0%,48%{opacity:0;transform:scale(.92);filter:blur(8px)}68%,86%{opacity:1;transform:scale(1);filter:blur(0)}100%{opacity:0}}
        @keyframes vypr-flash{0%,55%{opacity:0;transform:rotate(0)}68%{opacity:.45}100%{opacity:0;transform:rotate(45deg)}}
        @keyframes vypr-screen{0%,78%{opacity:1}100%{opacity:0;visibility:hidden}}
        @media(prefers-reduced-motion:reduce){.vypr-entry-overlay,.vypr-entry-snake,.vypr-entry-wordmark,.vypr-entry-overlay:before{animation:none!important}.vypr-entry-wordmark{opacity:1}.vypr-entry-snake{opacity:1}}
      `}</style>
      <img className="vypr-entry-snake" src="/vypr-mark.svg" alt="" />
      <div className="vypr-entry-wordmark">VYPR<span>G A M I N G</span></div>
    </div>
  );
}
