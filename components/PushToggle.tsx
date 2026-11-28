"use client";
import { useEffect, useState } from "react";
import { publicKey, removeSub, saveSub, testPush } from "@/app/push/actions";

const b64 = (s: string) => {
  const p = (s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};

type State = "loading" | "unsupported" | "ios-install" | "off" | "on" | "blocked" | "working";

export default function PushToggle() {
  const [st, setSt] = useState<State>("loading");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setSt(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setSt("blocked");
      const reg = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      const sub = await reg.pushManager.getSubscription();
      setSt(sub ? "on" : "off");
    })().catch(() => setSt("unsupported"));
  }, []);

  async function turnOn() {
    setSt("working"); setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setSt(perm === "denied" ? "blocked" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(await publicKey()) });
      const ok = await saveSub(JSON.parse(JSON.stringify(sub)));
      if (!ok) throw new Error("save");
      setSt("on");
      await testPush();
      setMsg("Sent you a test notification.");
    } catch {
      setSt("off"); setMsg("That didn't work. Try again, or tell Kimber.");
    }
  }
  async function turnOff() {
    setSt("working");
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await removeSub(sub.endpoint); await sub.unsubscribe(); }
    setSt("off");
  }

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <b>🔔 Notifications</b>
      {st === "loading" && <p style={{ margin: "6px 0 0" }}>Checking…</p>}
      {st === "ios-install" && <p style={{ margin: "6px 0 0" }}>On iPhone, add Tone to your Home Screen first: tap Share, then “Add to Home Screen”. Open it from there and come back here.</p>}
      {st === "unsupported" && <p style={{ margin: "6px 0 0" }}>This browser can&apos;t get notifications.</p>}
      {st === "blocked" && <p style={{ margin: "6px 0 0" }}>Notifications are blocked for Tone. Turn them on in your phone&apos;s Settings → Notifications → Tone.</p>}
      {st === "off" && <><p style={{ margin: "6px 0 0" }}>Get a ping for requests and updates that need you.</p><button className="btn" onClick={turnOn}>Turn on notifications</button></>}
      {st === "working" && <p style={{ margin: "6px 0 0" }}>One moment…</p>}
      {st === "on" && <><p style={{ margin: "6px 0 0" }}>On for this phone.</p><button className="minibtn" onClick={turnOff}>Turn off</button></>}
      {msg && <p className="note" style={{ margin: "6px 0 0" }}>{msg}</p>}
    </div>
  );
}
