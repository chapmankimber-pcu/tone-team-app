"use client";
import { useRef, useState } from "react";
import { startSubmission, finishSubmission } from "@/app/(app)/more/learn/actions";
import { FILE_LABELS, MAX_FILES, MAX_VIDEO_SECONDS } from "@/lib/learn";

type Pick = { file: File; url: string; label: string; video: boolean; seconds?: number };
type Done = { id: string; name: string; label: string; mime: string; size: number };

const mb = (n: number) => (n / 1048576).toFixed(n > 1048576 * 10 ? 0 : 1) + " MB";

function videoSeconds(url: string): Promise<number> {
  return new Promise((res) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => res(v.duration);
    v.onerror = () => res(NaN);
    v.src = url;
  });
}

/** Sends one file straight to Google Drive with the upload address the server made. */
function put(url: string, file: File, onProgress: (sent: number) => void): Promise<{ id: string }> {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.upload.onprogress = (e) => onProgress(e.loaded);
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) {
        try { res(JSON.parse(x.responseText)); } catch { rej(new Error("Drive answered oddly")); }
      } else rej(new Error(`Drive said ${x.status}`));
    };
    x.onerror = () => rej(new Error("Connection dropped"));
    x.send(file);
  });
}

export default function LearnSubmitForm({ enrollmentId, moduleId, kind, submitWhat, checklist }: {
  enrollmentId: string; moduleId: string; kind: string; submitWhat: string | null; checklist: string[];
}) {
  const isModel = kind === "model";
  const [picks, setPicks] = useState<Pick[]>([]);
  const [subject, setSubject] = useState("model");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [sent, setSent] = useState<{ failed: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function onPick(list: FileList | null) {
    if (!list) return;
    setMsg(null);
    const added: Pick[] = [];
    const tooLong: string[] = [];
    for (const file of Array.from(list)) {
      const video = file.type.startsWith("video/") || /\.(mov|mp4|m4v)$/i.test(file.name);
      const url = URL.createObjectURL(file);
      let seconds: number | undefined;
      if (video) {
        seconds = await videoSeconds(url);
        if (seconds > MAX_VIDEO_SECONDS + 0.5) { tooLong.push(`${file.name} (${Math.round(seconds)}s)`); URL.revokeObjectURL(url); continue; }
      }
      // First photo of a model defaults to Before, the rest to After.
      added.push({ file, url, video, seconds, label: !isModel ? "Score" : picks.length + added.length === 0 ? "Before" : video ? "Process" : "After" });
    }
    setPicks((p) => {
      const all = [...p, ...added];
      if (all.length > MAX_FILES) setMsg(`Up to ${MAX_FILES} files. I kept the first ${MAX_FILES}.`);
      return all.slice(0, MAX_FILES);
    });
    if (tooLong.length) setMsg(`Videos must be 1 minute or less. Trim these in Photos first: ${tooLong.join(", ")}.`);
    if (input.current) input.current.value = "";
  }

  const remove = (i: number) => setPicks((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, j) => j !== i); });
  const setLabel = (i: number, label: string) => setPicks((p) => p.map((x, j) => (j === i ? { ...x, label } : x)));
  const total = picks.reduce((s, p) => s + p.file.size, 0);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true); setMsg(null); setProgress(0);
    let lock: { release: () => Promise<void> } | null = null;
    try { lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null; } catch { /* optional */ }
    try {
      const r = await startSubmission({
        enrollmentId, moduleId, subject: isModel ? subject : "",
        formula: String(fd.get("formula") ?? ""), score: String(fd.get("score") ?? ""), notes: String(fd.get("notes") ?? ""),
        files: picks.map((p) => ({ name: p.file.name, mime: p.file.type || (p.video ? "video/quicktime" : "image/jpeg"), size: p.file.size, label: p.label })),
      });
      if ("error" in r) { setMsg(r.error); return; }
      if (!r.uploads.length) { setSent({ failed: 0 }); return; }
      const sentBytes = new Array(picks.length).fill(0);
      const done: Done[] = [];
      let failed = 0;
      for (let i = 0; i < picks.length; i++) {
        const p = picks[i];
        try {
          const j = await put(r.uploads[i].url, p.file, (n) => { sentBytes[i] = n; setProgress(sentBytes.reduce((a, b) => a + b, 0) / total); });
          done.push({ id: j.id, name: r.uploads[i].name, label: p.label, mime: p.file.type, size: p.file.size });
        } catch { failed++; }
        sentBytes[i] = p.file.size;
        setProgress(sentBytes.reduce((a, b) => a + b, 0) / total);
      }
      const f = await finishSubmission(r.subId, done, failed);
      if ("error" in f && f.error) { setMsg(f.error); return; }
      picks.forEach((p) => URL.revokeObjectURL(p.url));
      setPicks([]);
      setSent({ failed });
    } catch {
      setMsg("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(false);
      lock?.release().catch(() => {});
    }
  }

  if (sent) {
    return (
      <div className="card">
        <p className="big-num" style={{ margin: 0 }}>Sent!</p>
        <p>Kimber will review it and you&apos;ll get a notification when she does.{sent.failed ? ` ${sent.failed} file${sent.failed === 1 ? "" : "s"} didn't upload, so mention it to Kimber or send another.` : ""}</p>
        <a className="btn" href={`/more/learn/${enrollmentId}`} style={{ textAlign: "center", textDecoration: "none" }}>Back to my training</a>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      {(submitWhat || checklist.length > 0) && (
        <div className="card" style={{ marginBottom: 12 }}>
          {submitWhat && <p style={{ margin: 0 }}><b>What to send:</b> {submitWhat}</p>}
          {checklist.length > 0 && (
            <>
              <p className="note" style={{ margin: "8px 0 4px" }}>What Kimber looks for:</p>
              <ul className="ck">{checklist.map((c) => <li key={c}>{c}</li>)}</ul>
            </>
          )}
        </div>
      )}
      <div className="card">
        {isModel && (
          <div className="seg" role="group" aria-label="Model or mannequin">
            {["model", "mannequin"].map((s) => (
              <button type="button" key={s} aria-pressed={subject === s} onClick={() => setSubject(s)}>{s === "model" ? "Model" : "Mannequin"}</button>
            ))}
          </div>
        )}
        <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => onPick(e.target.files)} />
        <button type="button" className="btn ghost" style={{ marginTop: 0 }} onClick={() => input.current?.click()} disabled={busy}>
          {picks.length ? "Add more" : isModel ? "Add before & after photos" : "Add a screenshot or photo"}
        </button>
        {picks.length > 0 && (
          <div className="picks">
            {picks.map((p, i) => (
              <div className="pick" key={p.url}>
                {p.video ? <video src={p.url} muted playsInline preload="metadata" /> : <img src={p.url} alt="" />}
                {p.video && <span className="dur">{Math.round(p.seconds ?? 0)}s</span>}
                <button type="button" className="x" aria-label="Remove" onClick={() => remove(i)} disabled={busy}>×</button>
                <select aria-label="What is this?" value={p.label} onChange={(e) => setLabel(i, e.target.value)} disabled={busy}>
                  {FILE_LABELS.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
            ))}
          </div>
        )}
        <p className="note" style={{ margin: "8px 0 0" }}>
          {picks.length ? `${picks.length} file${picks.length === 1 ? "" : "s"}, ${mb(total)}. ` : ""}Photos, and videos up to 1 minute. You can also snap a photo of a formula card or cutting map.
        </p>

        {isModel ? (
          <>
            <label htmlFor="fo">Formula or haircutting map</label>
            <textarea id="fo" name="formula" rows={3} placeholder="Lightener + developer, foil count, toner and timing. Or your sections and guides." />
          </>
        ) : (
          <>
            <label htmlFor="sc">Score (if there was one)</label>
            <input id="sc" name="score" placeholder="94%" inputMode="text" />
          </>
        )}
        <label htmlFor="nt">{isModel ? "Notes for Kimber" : "Reflection or notes"}</label>
        <textarea id="nt" name="notes" rows={3} placeholder={isModel ? "Timing, what went well, what you'd change…" : "What you learned, questions for Kimber…"} />
        {msg && <p className="warn">{msg}</p>}
        {busy && picks.length > 0 && (
          <div className="meter">
            <div className="row"><span>Uploading… keep this screen open</span><b>{Math.round(progress * 100)}%</b></div>
            <div className="bar"><i style={{ width: `${Math.max(2, progress * 100)}%` }} /></div>
          </div>
        )}
        <button className="btn" disabled={busy || (isModel && !picks.length)}>{busy ? "Sending…" : "Send for review"}</button>
        <p className="note" style={{ margin: "8px 0 0", textAlign: "center" }}>Files are saved to Tone Training in the salon&apos;s Google Drive.</p>
      </div>
    </form>
  );
}
