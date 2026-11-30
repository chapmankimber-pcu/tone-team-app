"use client";
import { useState } from "react";

/** Copies a ready-to-paste Slack message for a huddle. */
export default function CopyHuddle({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      // Clipboard blocked; nothing else to do.
    }
  }
  return <button type="button" className="minibtn" onClick={copy}>{done ? "Copied. Paste it in Slack" : "Copy for Slack"}</button>;
}
