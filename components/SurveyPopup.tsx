"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { finishSurvey } from "@/app/survey-actions";
import { SURVEY_TITLE, type Survey } from "@/lib/survey";

// Phones often keep the app running in the background, so coming back after this long counts as opening it again.
const REOPEN_AFTER_MS = 15 * 60_000;

/**
 * Full-screen survey reminder. "Not now" hides it until the app is next opened;
 * "I already finished it" hides it for good.
 */
export default function SurveyPopup({ body, due, staffId }: Pick<Survey, "body" | "due"> & { staffId: string }) {
  const later = `tone-survey-later:${staffId}`;
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, start] = useTransition();
  const finished = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (window.self !== window.top) return; // the numbers tab of the survey page: they're already on it
    let snoozed = false;
    try { snoozed = !!sessionStorage.getItem(later); } catch {}
    if (!snoozed) setOpen(true);
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt >= REOPEN_AFTER_MS && !finished.current) setOpen(true);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [later]);

  // A modal <dialog> keeps taps, focus and screen readers off the page behind it.
  useEffect(() => {
    const d = dialog.current;
    if (!open || !d || d.open) return;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const notNow = () => {
    try { sessionStorage.setItem(later, "1"); } catch {}
    setOpen(false);
  };
  const finish = () => start(async () => {
    setFailed(false);
    const ok = await finishSurvey().catch(() => false);
    if (!ok) return setFailed(true);
    finished.current = true;
    setOpen(false);
  });

  if (!open) return null;
  return (
    <dialog ref={dialog} className="survey" aria-labelledby="survey-title" onCancel={(e) => { e.preventDefault(); notNow(); }}>
      <div className="survey-in">
        <img src="/splash-logo.png" alt="Tone Salon" width={150} height={99} />
        <h2 id="survey-title">{SURVEY_TITLE}</h2>
        <p>{body}</p>
        <p className="due">{due}</p>
        <a className="btn" href="/survey">Take my survey</a>
        <button className="btn alt" onClick={finish} disabled={saving}>{saving ? "Saving…" : "I already finished it"}</button>
        {failed && <p className="warn" role="alert">That didn&apos;t save. Please try again.</p>}
        <button className="linkbtn" onClick={notNow}>Not now, remind me next time</button>
      </div>
    </dialog>
  );
}
