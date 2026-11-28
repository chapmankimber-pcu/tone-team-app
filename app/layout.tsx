import type { Metadata, Viewport } from "next";
import { Noto_Serif_Display, Questrial } from "next/font/google";
import "./globals.css";

const serif = Noto_Serif_Display({ subsets: ["latin"], weight: ["300", "400"], style: ["normal", "italic"], variable: "--font-serif" });
const sans = Questrial({ subsets: ["latin"], weight: "400", variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Tone Team",
  description: "Tone Salon team hub",
  appleWebApp: { capable: true, title: "Tone", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#fffcf8", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <div className="splash" aria-hidden="true">
          <img src="/splash-logo.png" alt="" width={220} height={145} fetchPriority="high" />
          <p>team hub</p>
        </div>
        {children}
      </body>
    </html>
  );
}
