import { notFound } from "next/navigation";
import Header from "@/components/Header";
import { QUICK } from "@/lib/quickLinks";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const q = QUICK.find((x) => x.slug === slug);
  if (!q) notFound();
  const jf = "jotform" in q ? q.jotform : null;
  return (
    <>
      <Header title={q.label} />
      <main>
        <a href="/" className="note" style={{ display: "inline-block", marginBottom: 8 }}>‹ Home</a>
        <div className="card">
          <p style={{ marginTop: 0 }}>The in-app version of this form is being built next.</p>
          {jf ? (
            <a className="btn" style={{ textAlign: "center", textDecoration: "none" }} href={`https://form.jotform.com/${jf}`} target="_blank" rel="noreferrer">Use the current Jotform for now</a>
          ) : <p className="note" style={{ marginBottom: 0 }}>For now, keep doing this the way you do today.</p>}
        </div>
      </main>
    </>
  );
}
