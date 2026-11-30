import Back from "@/components/Back";
import PdfShare from "@/components/PdfShare";

// The PDF opens inside the app with a way back. (On a home-screen iPhone app, opening the
// PDF directly replaces the app with no back button.)
export default function Page() {
  return (
    <main className="hb-pdf">
      <div className="hb-pdf-bar">
        <Back href="/more/handbook" label="Handbook" />
        <PdfShare />
      </div>
      <iframe src="/api/handbook" title="Tone Salon Employee Handbook (PDF)" />
    </main>
  );
}
