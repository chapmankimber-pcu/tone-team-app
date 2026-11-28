"use client";
import { useEffect } from "react";

/** Keeps the notification worker up to date and follows "open this page" taps. */
export default function SwListener() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      const url = e.data?.navigate;
      if (typeof url === "string" && url.startsWith(location.origin) && url !== location.href) location.href = url;
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    const checkPending = async () => {
      try {
        const c = await caches.open("tone-nav");
        const r = await c.match("/__nav");
        if (!r) return;
        const { url, t } = await r.json();
        await c.delete("/__nav");
        if (Date.now() - t < 60_000 && typeof url === "string" && url.startsWith(location.origin) && url !== location.href) location.href = url;
      } catch {}
    };
    checkPending();
    const onVis = () => { if (document.visibilityState === "visible") checkPending(); };
    document.addEventListener("visibilitychange", onVis);
    navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
    return () => { navigator.serviceWorker.removeEventListener("message", onMsg); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return null;
}
