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
    const timer = window.setTimeout(() => setActive(false), 2100);
    return () => window.clearTimeout(timer);
  }, []);

  if (!active) return null;

  return (
    <div className="vypr-entry-overlay" role="status" aria-label="Entering VYPR Gaming">
      <img className="vypr-entry-snake" src="/vypr-mark.svg" alt="" />
      <div className="vypr-entry-wordmark">VYPR<span>G A M I N G</span></div>
    </div>
  );
}
