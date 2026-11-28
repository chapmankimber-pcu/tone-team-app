import type { Metadata, Viewport } from "next";
import { Noto_Serif_Display, Questrial } from "next/font/google";
import "./globals.css";
import Splash from "@/components/Splash";

// Runs before first paint: the splash shows once per app session (not on reloads or tab switches).
const SPLASH_GATE = `try{if(sessionStorage.getItem("tone-splash")){window.__toneSplashSkip=true;var s=document.createElement("style");s.textContent=".splash{display:none!important}";document.head.appendChild(s)}else{sessionStorage.setItem("tone-splash","1")}}catch(e){}`;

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
      <head>
        <script dangerouslySetInnerHTML={{ __html: SPLASH_GATE }} />
      </head>
      <body>
        <Splash />
        {children}
      </body>
    </html>
  );
}
