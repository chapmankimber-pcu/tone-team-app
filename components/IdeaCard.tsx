"use client";
import { useState } from "react";

type Idea = { idea: string; how: string | null; kind: string; seasonal: boolean };

export default function IdeaCard({ ideas, today, add }: { ideas: Idea[]; today: string; add: (fd: FormData) => Promise<void> }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * Math.max(1, ideas.length)));
  const [planning, setPlanning] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!ideas.length) return null;
  const x = ideas[i % ideas.length];
  const another = () => {
    setPlanning(false); setSaved(false);
    if (ideas.length < 2) return;
    let n = i;
    while (n === i) n = Math.floor(Math.random() * ideas.length);
    setI(n);
  };
  return (
    <div className="idea">
      <div className="k">STUCK ON WHAT TO POST?</div>
      <div className="kind">{x.kind} idea{x.seasonal ? " · this month" : ""}</div>
      <div className="t">{x.idea}</div>
      {x.how && <p className="how">{x.how}</p>}
      {planning ? (
        <form action={async (fd) => { await add(fd); setPlanning(false); setSaved(true); }} className="plan-it">
          <input type="hidden" name="idea" value={x.idea} />
          <input type="hidden" name="kind" value={x.kind} />
          <label htmlFor="pd">Which day will you post it?</label>
          <input id="pd" type="date" name="day" defaultValue={today} min={today} required />
          <button className="gold">Save to my plan</button>
        </form>
      ) : (
        <div className="acts">
          <button className="gold" onClick={another}>Give me another</button>
          <button className="line" onClick={() => setPlanning(true)} disabled={saved}>{saved ? "Added ✓" : "Add to my plan"}</button>
        </div>
      )}
    </div>
  );
}
