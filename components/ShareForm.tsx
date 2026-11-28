"use client";
import { useRef, useState } from "react";
import { startShare, finishShare } from "@/app/(app)/more/social/share/actions";
import { FILE_LABELS, MAX_FILES, MAX_VIDEO_SECONDS } from "@/lib/social";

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

export default function ShareForm({ services }: { services: string[] }) {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ ok: number; failed: number; folderUrl: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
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
      added.push({ file, url, video, seconds, label: "Finished" });
    }
    setPicks((p) => {
      const all = [...p, ...added];
      if (all.length > MAX_FILES) setMsg(`Up to ${MAX_FILES} files per share. I kept the first ${MAX_FILES}.`);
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
      const r = await startShare({
        service: String(fd.get("service") ?? ""), products: String(fd.get("products") ?? ""),
        guest_tag: String(fd.get("guest_tag") ?? ""), notes: String(fd.get("notes") ?? ""), consent,
        files: picks.map((p) => ({ name: p.file.name, mime: p.file.type || (p.video ? "video/quicktime" : "image/jpeg"), size: p.file.size, label: p.label })),
      });
      if ("error" in r) { setMsg(r.error); return; }
      const sent = new Array(picks.length).fill(0);
      const done: Done[] = [];
      let failed = 0;
      // One at a time: kinder to salon Wi-Fi and phone data than all at once.
      for (let i = 0; i < picks.length; i++) {
        const p = picks[i];
        try {
          const j = await put(r.uploads[i].url, p.file, (n) => { sent[i] = n; setProgress(sent.reduce((a, b) => a + b, 0) / total); });
          done.push({ id: j.id, name: r.uploads[i].name, label: p.label, mime: p.file.type, size: p.file.size });
        } catch {
          failed++;
        }
        sent[i] = p.file.size;
        setProgress(sent.reduce((a, b) => a + b, 0) / total);
      }
      await finishShare(r.shareId, done, failed);
      setResult({ ok: done.length, failed, folderUrl: r.folderUrl });
      picks.forEach((p) => URL.revokeObjectURL(p.url));
      setPicks([]); setConsent(false); formRef.current?.reset();
    } catch {
      setMsg("Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(false);
      lock?.release().catch(() => {});
    }
  }

  if (result) {
    return (
      <div className="card">
        <p className="big-num" style={{ margin: 0 }}>{result.failed ? "Almost" : "Shared!"}</p>
        <p>{result.ok} file{result.ok === 1 ? "" : "s"} saved to the Tone Drive with your notes.{result.failed ? ` ${result.failed} didn't make it. Try those again on Wi-Fi.` : " Thank you!"}</p>
        <button className="btn" onClick={() => setResult(null)}>Share more work</button>
        <a className="btn ghost" href="/more/social">Back to Social</a>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={submit}>
      <div className="card">
        <p style={{ marginTop: 0 }} className="note">Photos, and videos up to 1 minute. Everything goes to the salon&apos;s Google Drive for Tone&apos;s Instagram, Google and Facebook.</p>
        <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => onPick(e.target.files)} />
        <button type="button" className="btn ghost" onClick={() => input.current?.click()} disabled={busy}>
          {picks.length ? "Add more photos or videos" : "Choose photos or videos"}
        </button>
        {picks.length > 0 && (
          <div className="picks">
            {picks.map((p, i) => (
              <div className="pick" key={p.url}>
                {p.video ? <video src={p.url} muted playsInline preload="metadata" /> : <img src={p.url} alt="" />}
                {p.video && <span className="dur">{Math.round(p.seconds ?? 0)}s</span>}
                <button type="button" className="x" aria-label="Remove" onClick={() => remove(i)} disabled={busy}>×</button>
                <select aria-label="Before or after" value={p.label} onChange={(e) => setLabel(i, e.target.value)} disabled={busy}>
                  {FILE_LABELS.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
            ))}
          </div>
        )}
        {picks.length > 0 && <p className="note" style={{ margin: "8px 0 0" }}>{picks.length} file{picks.length === 1 ? "" : "s"}, {mb(total)}. Tag each one Before, After, Process or Finished.</p>}
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <label htmlFor="sv" style={{ marginTop: 0 }}>Service</label>
        <input id="sv" name="service" list="svlist" placeholder="Lived-in blonde, tape-ins, haircut…" required />
        <datalist id="svlist">{services.map((s) => <option key={s} value={s} />)}</datalist>
        <label htmlFor="pr">Products used to get the look</label>
        <input id="pr" name="products" placeholder="Davines OI Oil, This Is a Volume Boosting Mousse…" />
        <label htmlFor="gt">Guest tag</label>
        <input id="gt" name="guest_tag" placeholder="@theirinstagram (only if they want to be tagged)" autoCapitalize="none" autoCorrect="off" />
        <label htmlFor="nt">Notes</label>
        <textarea id="nt" name="notes" rows={3} placeholder="Caption idea, the story, what the guest wanted…" />
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span><b>My guest said OK to post</b><br /><small className="soft">Photos and video of them, on Tone&apos;s social media</small></span>
        </label>
        {msg && <p className="warn">{msg}</p>}
        {busy && (
          <div className="meter">
            <div className="row"><span>Uploading… keep this screen open</span><b>{Math.round(progress * 100)}%</b></div>
            <div className="bar"><i style={{ width: `${Math.max(2, progress * 100)}%` }} /></div>
          </div>
        )}
        <button className="btn" disabled={busy || !consent || !picks.length}>{busy ? "Sharing…" : "Share"}</button>
      </div>
    </form>
  );
}
