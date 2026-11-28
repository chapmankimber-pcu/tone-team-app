"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LoadingBar from "@/components/LoadingBar";

const I: Record<string, string> = {
  "/": '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  "/today": '<path d="M4 6h16v14H4zM4 10h16M9 3v5M15 3v5"/>',
  "/menu": '<path d="M4 12l8-8h8v8l-8 8z"/><circle cx="15.5" cy="8.5" r="1.3"/>',
  "/goals": '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  "/more": '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
};
const TABS: [string, string][] = [["/", "Home"], ["/today", "Today"], ["/menu", "Menu"], ["/goals", "Goals"], ["/more", "More"]];

export default function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Main">
      <LoadingBar />
      {TABS.map(([href, label]) => {
        const on = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: I[href] }} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
