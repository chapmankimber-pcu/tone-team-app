// Loom share links look like https://www.loom.com/share/<32-hex id>?sid=…
// The player inside the app uses https://www.loom.com/embed/<id>.
export function loomId(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (!/(^|\.)loom\.com$/.test(u.hostname)) return null;
    const m = u.pathname.match(/([0-9a-f]{32})/i);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}
export const loomEmbed = (id: string) => `https://www.loom.com/embed/${id}`;
export const loomShare = (id: string) => `https://www.loom.com/share/${id}`;
