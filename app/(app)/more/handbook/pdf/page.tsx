import Back from "@/components/Back";
import PdfShare from "@/components/PdfShare";

// The PDF opens inside the app with a way back. (On a home-screen iPhone app, opening the
// PDF directly replaces the app with no back button.)
// A new deploy changes the address, so phones never show an older cached copy of the PDF.
const V = (process.env.VERCEL_GIT_COMMIT_SHA ?? "1").slice(0, 8);

export default function Page() {
  return (
    <main className="hb-pdf">
      <div className="hb-pdf-bar">
        <Back href="/more/handbook" label="Handbook" />
        <PdfShare src={`/api/handbook?v=${V}`} />
      </div>
      <iframe src={`/api/handbook?v=${V}`} title="Tone Salon Employee Handbook (PDF)" />
    </main>
  );
}
