import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";

// The Tone Salon Employee Handbook (final, effective Dec 26 2026). Source of truth is the
// handbook project; content/handbook.md + content/handbook-org.svg are copies of its source.
const dir = path.join(process.cwd(), "content");

export type HandbookSection = { id: string; title: string; html: string };

let cached: HandbookSection[] | null = null;

export function handbookSections(): HandbookSection[] {
  if (cached) return cached;
  const md = readFileSync(path.join(dir, "handbook.md"), "utf8");
  const svg = readFileSync(path.join(dir, "handbook-org.svg"), "utf8");
  const parts = md.split(/^## /m).filter((p) => p.trim());
  cached = parts.map((p, i) => {
    const nl = p.indexOf("\n");
    const title = p.slice(0, nl).trim();
    let body = p.slice(nl + 1);
    body = body.replace(/^.*embedded content: Tone org chart.*$/m, `<div class="hb-org">${svg}</div>`);
    const html = (marked.parse(body, { async: false }) as string).replace(/<table>/g, '<div class="hb-tw"><table>').replace(/<\/table>/g, "</table></div>");
    return { id: `s${i + 1}`, title, html };
  });
  return cached;
}

export function handbookPdf(): Buffer {
  return readFileSync(path.join(dir, "Tone-Salon-Employee-Handbook.pdf"));
}
