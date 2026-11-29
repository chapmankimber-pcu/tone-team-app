// Education hub ("Learn"): shared types and the progress math.

export type Kind = "week" | "model" | "quiz" | "live";
export type Module = {
  id: string; track_id: string; sort: number; section: string | null; title: string; kind: Kind;
  notion_url: string | null; submit_what: string | null; models_required: number; checklist: string[]; active: boolean;
  library_id?: string | null; // outside-education step tied to a Library resource
};
export type Sub = {
  id: string; enrollment_id: string; module_id: string; staff_id: string; subject: string | null;
  formula: string | null; score: string | null; notes: string | null; drive_folder_url: string | null; file_count: number;
  status: "uploading" | "submitted" | "passed" | "redo" | "done"; review_note: string | null; reviewed_at: string | null; created_at: string;
};
export type Enrollment = {
  id: string; staff_id: string; track_id: string; started_on: string; mentor_ids: string[];
  notion_url: string | null; status: "active" | "paused" | "graduated";
};

export const KIND_LABEL: Record<Kind, string> = {
  week: "Weekly to-dos",
  model: "Model test-out",
  quiz: "Quiz or lesson",
  live: "In person with Kimber",
};

export const OUTSIDE_SECTION = "Outside education";
export const OUTSIDE_SUBMIT = "A screenshot of something you finished there, and one thing you will use behind the chair.";

export const MAX_FILES = 10;
export const MAX_VIDEO_SECONDS = 60;
export const FILE_LABELS = ["Before", "After", "Formula", "Cutting map", "Process", "Score"] as const;

export type ModuleState = { done: boolean; passed: number; needed: number; pending: number; redo: Sub | null; label: string };

/** Where one person stands on one module. */
export function moduleState(m: Module, subs: Sub[]): ModuleState {
  const mine = subs.filter((s) => s.module_id === m.id);
  const passed = mine.filter((s) => s.status === "passed" || s.status === "done").length;
  const pending = mine.filter((s) => s.status === "submitted").length;
  const needed = m.kind === "model" ? Math.max(1, m.models_required) : 1;
  const redos = mine.filter((s) => s.status === "redo").sort((a, b) => b.created_at.localeCompare(a.created_at));
  // A redo only matters if nothing newer has been sent in for that module since.
  const latest = [...mine].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const redo = latest && latest.status === "redo" ? redos[0] : null;
  const done = passed >= needed;
  let label: string;
  if (done) label = m.kind === "week" ? "Done" : m.kind === "model" ? "Certified" : "Passed";
  else if (pending) label = `${pending} in review`;
  else if (redo) label = "Redo";
  else if (m.kind === "model") label = `${passed} of ${needed}`;
  else label = m.kind === "live" ? "With Kimber" : "To do";
  return { done, passed, needed, pending, redo, label };
}

export function progress(mods: Module[], subs: Sub[]) {
  const active = mods.filter((m) => m.active);
  const done = active.filter((m) => moduleState(m, subs).done).length;
  return { done, total: active.length, pct: active.length ? Math.round((done / active.length) * 100) : 0 };
}

/** Groups modules by section, keeping sort order. */
export function sections(mods: Module[]): [string, Module[]][] {
  const out: [string, Module[]][] = [];
  for (const m of [...mods].sort((a, b) => a.sort - b.sort)) {
    const name = m.section || "Modules";
    const last = out[out.length - 1];
    if (last && last[0] === name) last[1].push(m);
    else out.push([name, [m]]);
  }
  return out;
}

/** Which tracks someone can open as reference, by role (Kimber 2026-11-28: everyone sees their role's material). */
export function referenceTracks(me: { role: string; is_trainer: boolean }): string[] {
  if (me.role === "manager") return ["stylist", "associate", "support", "trainer"];
  const t = me.role === "support" ? ["support"] : ["stylist", "associate"];
  return me.is_trainer ? [...t, "trainer"] : t;
}

export const name = (s: { first_name: string; last_name?: string } | null | undefined) => (s ? s.first_name : "Someone");
