import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notify } from "@/lib/push";

// Google Drive for "Share my work". Kimber connects her info@ Google account once
// (managers-only setup screen). We keep a refresh token in the managers-only settings
// table and ask only for drive.file: the app can see and change only files it created.

export const APP_URL = "https://tone-team-app.vercel.app";
export const REDIRECT = `${APP_URL}/api/google/callback`;
const SCOPE = "https://www.googleapis.com/auth/drive.file openid email";
const ROOT_NAME = "Tone Team Photos";
const FOLDER = "application/vnd.google-apps.folder";

async function getSetting(key: string): Promise<string | null> {
  const { data } = await supabaseAdmin().from("settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}
export async function setSetting(key: string, value: string) {
  await supabaseAdmin().from("settings").upsert({ key, value });
}

export async function googleClient(): Promise<{ id: string; secret: string } | null> {
  const v = await getSetting("google_client");
  if (!v) return null;
  const c = JSON.parse(v) as { id: string; secret: string };
  return { id: cleanId(c.id), secret: c.secret.trim() };
}

/** iPhone paste can add "https://" or spaces to the Client ID. Strip them. */
export function cleanId(id: string) {
  return id.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").replace(/\s+/g, "");
}

export async function driveStatus() {
  const [client, conn] = await Promise.all([googleClient(), getSetting("google_drive")]);
  const c = conn ? (JSON.parse(conn) as { email?: string; refresh_token: string }) : null;
  const expired = !!(await getSetting("google_drive_expired"));
  return { hasClient: !!client, clientId: client?.id ?? null, email: c?.email ?? null, connected: !!c?.refresh_token, expired };
}

export async function authUrl(state: string) {
  const c = await googleClient();
  if (!c) throw new Error("Google client not set up");
  const p = new URLSearchParams({
    client_id: c.id, redirect_uri: REDIRECT, response_type: "code", scope: SCOPE,
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

/** Trades the one-time code for tokens and saves the refresh token. */
export async function finishConnect(code: string) {
  const c = await googleClient();
  if (!c) throw new Error("Google client not set up");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: REDIRECT, grant_type: "authorization_code" }),
  });
  const j = await r.json();
  if (!r.ok || !j.refresh_token) throw new Error(j.error_description || j.error || "Google did not return a refresh token");
  let email: string | undefined;
  try {
    const payload = JSON.parse(Buffer.from(String(j.id_token).split(".")[1], "base64url").toString());
    email = payload.email;
  } catch { /* email is only for display */ }
  await setSetting("google_drive", JSON.stringify({ refresh_token: j.refresh_token, email }));
  await supabaseAdmin().from("settings").delete().in("key", ["google_drive_expired", "google_alert_at"]);
  cachedToken = null;
  return email;
}

let cachedToken: { token: string; exp: number } | null = null;
async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.token;
  const [c, conn] = await Promise.all([googleClient(), getSetting("google_drive")]);
  if (!c || !conn) throw new Error("Google Drive isn't connected yet. Ask Kimber to connect it.");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, refresh_token: JSON.parse(conn).refresh_token, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  if (!r.ok) {
    if (j.error === "invalid_grant") await driveExpired();
    throw new Error("Google Drive needs a quick reconnect. Kimber has been notified. Try again later today.");
  }
  cachedToken = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cachedToken.token;
}

async function drive(path: string, init: RequestInit = {}) {
  const t = await accessToken();
  const r = await fetch(`https://www.googleapis.com${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${t}` } });
  if (!r.ok) throw new Error(`Drive ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

/** Finds (or makes) a folder by name inside a parent. */
export async function folder(name: string, parent?: string): Promise<string> {
  const query = `name='${q(name)}' and mimeType='${FOLDER}' and trashed=false` + (parent ? ` and '${parent}' in parents` : "");
  const found = await (await drive(`/drive/v3/files?fields=files(id)&q=${encodeURIComponent(query)}`)).json();
  if (found.files?.length) return found.files[0].id;
  const made = await (await drive(`/drive/v3/files?fields=id`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}) }),
  })).json();
  return made.id;
}

/** The top "Tone Team Photos" folder in Kimber's Drive. */
export async function rootFolder(): Promise<string> {
  const saved = await getSetting("google_root_folder");
  if (saved) {
    try {
      const f = await (await drive(`/drive/v3/files/${saved}?fields=id,trashed`)).json();
      if (!f.trashed) return saved;
    } catch { /* deleted: make a new one */ }
  }
  const id = await folder(ROOT_NAME);
  await setSetting("google_root_folder", id);
  return id;
}

export async function textFile(parent: string, name: string, text: string) {
  const boundary = "tone" + Math.random().toString(36).slice(2);
  const body = `--${boundary}\r\ncontent-type: application/json\r\n\r\n${JSON.stringify({ name, parents: [parent], mimeType: "text/plain" })}\r\n--${boundary}\r\ncontent-type: text/plain; charset=UTF-8\r\n\r\n${text}\r\n--${boundary}--`;
  await drive(`/upload/drive/v3/files?uploadType=multipart&fields=id`, { method: "POST", headers: { "content-type": `multipart/related; boundary=${boundary}` }, body });
}

/**
 * Starts a resumable upload and returns its one-time upload address. The phone sends the
 * file straight to Google with it (no sign-in token leaves the server, and big videos
 * don't pass through our server). The Origin header lets the browser use the address.
 */
export async function startUpload(parent: string, f: { name: string; mime: string; size: number; description?: string }) {
  const r = await drive(`/upload/drive/v3/files?uploadType=resumable&fields=id,name`, {
    method: "POST",
    headers: { "content-type": "application/json; charset=UTF-8", "x-upload-content-type": f.mime || "application/octet-stream", "x-upload-content-length": String(f.size), origin: APP_URL },
    body: JSON.stringify({ name: f.name, parents: [parent], description: f.description }),
  });
  const loc = r.headers.get("location");
  if (!loc) throw new Error("Google didn't return an upload address");
  return loc;
}

export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

/**
 * While the Google app is in "Testing", Google ends the Drive connection about every 7 days.
 * When that happens, flag it and ping managers (at most once a day) with a reconnect link.
 */
async function driveExpired() {
  await setSetting("google_drive_expired", new Date().toISOString());
  const last = await getSetting("google_alert_at");
  if (last && Date.now() - Date.parse(last) < 20 * 3600e3) return;
  await setSetting("google_alert_at", new Date().toISOString());
  await notify({ roles: ["manager"] }, { title: "Reconnect Google Drive", body: "Google ended the Drive connection for Share my work. Tap to reconnect (about 20 seconds).", url: "/more/social/manage#drive" });
}

/** Nightly check so Kimber hears about an expired connection before a stylist does. */
export async function checkDrive() {
  const s = await driveStatus();
  if (!s.connected) return;
  try { cachedToken = null; await accessToken(); } catch { /* driveExpired() already ran */ }
}

/** The top "Tone Training" folder for education test-outs (separate from social shares). */
export async function trainingFolder(): Promise<string> {
  const saved = await getSetting("google_training_folder");
  if (saved) {
    try {
      const f = await (await drive(`/drive/v3/files/${saved}?fields=id,trashed`)).json();
      if (!f.trashed) return saved;
    } catch { /* deleted: make a new one */ }
  }
  const id = await folder("Tone Training");
  await setSetting("google_training_folder", id);
  return id;
}

/** Streams one app-created file from Drive (used to show test-out photos to reviewers). */
export async function driveMedia(fileId: string): Promise<Response> {
  return drive(`/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
}
