import Header from "@/components/Header";
import Back from "@/components/Back";
import { handbookSections } from "@/lib/handbook";

export default function Page() {
  const sections = handbookSections();
  return (
    <>
      <Header title="Handbook" sub="Effective December 26, 2026" />
      <main className="hb">
        <Back />
        <a className="btn" href="/api/handbook" target="_blank" rel="noopener">Open the full PDF</a>
        <p className="note">Tap a section to open it.</p>
        {sections.map((s) => (
          <details key={s.id} id={s.id} className="card hb-sec">
            <summary>{s.title}</summary>
            <div className="hb-body" dangerouslySetInnerHTML={{ __html: s.html }} />
          </details>
        ))}
      </main>
    </>
  );
}
