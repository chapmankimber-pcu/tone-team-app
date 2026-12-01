"use client";
import { useState } from "react";

/** Save or print the handbook PDF through the phone's share sheet. */
export default function PdfShare({ src = "/api/handbook" }: { src?: string }) {
  const [busy, setBusy] = useState(false);
  async function share() {
    setBusy(true);
    try {
      const blob = await fetch(src).then((r) => r.blob());
      const file = new File([blob], "Tone-Salon-Employee-Handbook.pdf", { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Tone Salon Employee Handbook" });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
      }
    } catch {
      // Closing the share sheet lands here; nothing to do.
    }
    setBusy(false);
  }
  return <button className="minibtn" onClick={share} disabled={busy}>{busy ? "One moment…" : "Save or print"}</button>;
}
