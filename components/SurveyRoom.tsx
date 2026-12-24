"use client";
import { useEffect, useRef, useState } from "react";

const SHOW_SURVEY = "tone-show-survey";
const NUMBERS = "/goals";

/**
 * The survey and the person's numbers, side by side behind two tabs (Kimber 2026-12-24: stylists lost
 * their answers when they left the survey to look at their numbers). Jotform keeps nothing until its
 * Save or Submit button is tapped, so the survey frame must stay loaded: switching tabs only hides it.
 */
export default function SurveyRoom({ url }: { url: string }) {
  const [tab, setTab] = useState<"survey" | "numbers">("survey");
  const [numbersOpened, setNumbersOpened] = useState(false);
  const [framed, setFramed] = useState<boolean | null>(null);
  const leave = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // Someone tapped "Take my survey" inside the numbers tab: show the survey already open, not a second one.
    if (window.self !== window.top) {
      setFramed(true);
      window.parent.postMessage(SHOW_SURVEY, location.origin);
      location.replace(NUMBERS);
      return;
    }
    setFramed(false);
    const onMsg = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data === SHOW_SURVEY) setTab("survey");
    };
    // A back swipe or back button asks first instead of closing the survey.
    const guard = () => history.pushState({ ...history.state, toneSurvey: true }, "");
    guard();
    const onBack = () => { guard(); if (!leave.current?.open) leave.current?.showModal(); };
    window.addEventListener("message", onMsg);
    window.addEventListener("popstate", onBack);
    return () => { window.removeEventListener("message", onMsg); window.removeEventListener("popstate", onBack); };
  }, []);

  if (framed !== false) return null;
  const showNumbers = () => { setNumbersOpened(true); setTab("numbers"); };
  return (
    <div className="sv">
      <div className="sv-bar">
        <div className="seg">
          <button aria-pressed={tab === "survey"} onClick={() => setTab("survey")}>My survey</button>
          <button aria-pressed={tab === "numbers"} onClick={showNumbers}>My numbers</button>
        </div>
        <button className="minibtn" onClick={() => leave.current?.showModal()}>Close</button>
      </div>
      <p className="sv-note">
        Your answers stay put when you switch tabs. Taking a break? Tap Save in the survey first.{" "}
        <a href={url} target="_blank" rel="noopener noreferrer">Survey not loading?</a>
      </p>
      <iframe className={tab === "survey" ? "" : "off"} src={url} title="My survey" />
      {numbersOpened && <iframe className={tab === "numbers" ? "" : "off"} src={NUMBERS} title="My numbers" />}
      <dialog ref={leave} className="sv-leave" aria-labelledby="sv-leave-title">
        <h2 id="sv-leave-title">Close your survey?</h2>
        <p>If you haven&apos;t tapped Save or Submit in the survey, closing erases your answers.</p>
        <button className="btn" onClick={() => leave.current?.close()}>Keep going</button>
        <button className="linkbtn" onClick={() => location.replace("/")}>Close the survey</button>
      </dialog>
    </div>
  );
}
