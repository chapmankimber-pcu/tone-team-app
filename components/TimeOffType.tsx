"use client";
import { useState } from "react";

// A short note under the type picker that fits the request (Kimber 2026-12-01: more context, less harsh).
const HINT: Record<string, string> = {
  "Paid vacation": "For full-time. From January 1, 2027, paid vacation comes out of your yearly days off (it's the paid part of them, not extra). Ask at least 8 weeks ahead for a trip or extended leave, or 4 weeks ahead for a single shift.",
  "Unpaid day": "Comes out of your days off for the year. Ask at least 4 weeks ahead for a single shift, or 8 weeks ahead for more. You can earn it back anytime with a make-up shift, and you'll need one if you've used all your days.",
  "Sick (same day)": "Let Kimber know as early as you can, ideally 3 hours before your start. Sick days come out of your days off for the year. If you're out of days, make it up on the next open Saturday (or a weekday you don't usually work, if you work Saturdays).",
  "Medical leave": "For a planned surgery or medical treatment. Ask at least 30 days ahead, or as soon as you know. Medical leave uses at most half of your yearly days off. Any medical days past that are unpaid and never need a make-up shift. Kimber may ask for a note from your doctor.",
  "Bereavement": "We're so sorry. Bereavement doesn't count against your days off and needs no notice. Kimber will help plan for your guests.",
  "Education or class": "Class days don't count against your days off. Add the class and dates in the note, and Kimber will help plan around your guests.",
  "Other": "Tell us a little about it in the note.",
};

export default function TimeOffType({ kinds }: { kinds: string[] }) {
  const [kind, setKind] = useState(kinds[0]);
  return (
    <>
      <select id="k" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map((k) => <option key={k}>{k}</option>)}</select>
      {HINT[kind] && <p className="note" style={{ margin: "6px 0 0" }}>{HINT[kind]}</p>}
    </>
  );
}
