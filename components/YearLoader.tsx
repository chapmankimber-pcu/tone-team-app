"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { loadYearMonth } from "@/app/(app)/goals/actions";

const name = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long" });

/** Manager: counts the missing months one after another. Each finished month is saved, so it can stop and pick up again. */
export default function YearLoader({ months }: { months: string[] }) {
  const router = useRouter();
  const [now, setNow] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const left = months.filter((m) => !done.includes(m));

  const run = async () => {
    setError(null);
    for (const m of left) {
      setNow(m);
      const r = await loadYearMonth(m).catch(() => ({ ok: false, error: "The connection dropped or it took too long." }));
      if (!r.ok) {
        setError(`${name(m)} didn't finish. ${r.error ?? ""}`);
        setNow(null);
        return;
      }
      setDone((d) => [...d, m]);
    }
    setNow(null);
    router.refresh();
  };

  return (
    <div>
      <p style={{ margin: "8px 0 0" }}>Still to load: {left.map(name).join(", ") || "nothing"}.</p>
      {(now || done.length > 0) && <p role="status" style={{ margin: "8px 0 0" }}><b>{now ? `Loading ${name(now)}… ` : ""}{done.length} of {months.length} done</b></p>}
      {error && <p className="warn" role="alert">{error} The finished months are saved. Tap the button to keep going.</p>}
      <button type="button" className="btn" onClick={run} disabled={!!now || !left.length}>{now ? "Loading…" : done.length || error ? "Keep going" : "Load from Phorest"}</button>
      <p className="note" style={{ margin: "10px 0 0" }}>Each month takes 1 to 4 minutes. Keep this screen open. If you have to stop, it picks up where it left off.</p>
    </div>
  );
}
