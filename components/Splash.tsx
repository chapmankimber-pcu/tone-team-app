"use client";
import { useEffect, useState } from "react";

/**
 * Opening splash. Plays once when the app opens. An inline script in <head> marks the
 * session, so reloads and tab switches skip it; this component also removes itself after
 * it finishes so a re-render can never replay it.
 */
export default function Splash() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const w = window as unknown as { __toneSplashSkip?: boolean };
    if (w.__toneSplashSkip) { setShow(false); return; }
    w.__toneSplashSkip = true;
    const t = setTimeout(() => setShow(false), 3700);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="splash" aria-hidden="true">
      <img src="/splash-logo.png" alt="" width={220} height={145} fetchPriority="high" />
      <p>team hub</p>
    </div>
  );
}
