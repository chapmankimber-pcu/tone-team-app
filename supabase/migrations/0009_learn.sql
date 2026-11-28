-- Education hub ("Learn"). Lessons live in Notion; progress, test-outs and sign-offs live here.
-- Kimber's rules (2026-11-28): everyone sees only their own progress; a trainer also sees the
-- people they mentor; only managers mark Passed or Redo; files go to Kimber's Google Drive.

create table if not exists learn_tracks (
  id text primary key,                      -- stylist / associate / support / trainer
  name text not null,
  blurb text,
  notion_url text,                          -- the track's master page
  sort int not null default 0
);

-- kind: week = self-checked weekly to-dos (no review)
--       model = model or mannequin test-out (photos + formula/map, optional video), counted per model
--       quiz = lesson quiz or test (screenshot of score, or reflection)
--       live = done in person (check-in, live check); Kimber marks it in the app
create table if not exists learn_modules (
  id uuid primary key default gen_random_uuid(),
  track_id text not null references learn_tracks(id) on delete cascade,
  sort int not null default 0,
  section text,                             -- e.g. 'Weeks', 'Placement certifications'
  title text not null,
  kind text not null check (kind in ('week', 'model', 'quiz', 'live')),
  notion_url text,
  submit_what text,                         -- shown to the trainee on the submit screen
  models_required int not null default 1,   -- for kind = model
  checklist text[] not null default '{}',   -- what Kimber looks for (shown on review)
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists learn_modules_track on learn_modules (track_id, sort);

create table if not exists learn_enrollments (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  track_id text not null references learn_tracks(id) on delete cascade,
  started_on date not null default current_date,
  mentor_id uuid references staff(id) on delete set null,
  notion_url text,                          -- their own Notion hub page
  status text not null default 'active' check (status in ('active', 'paused', 'graduated')),
  created_at timestamptz not null default now(),
  unique (staff_id, track_id)
);

create table if not exists learn_submissions (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references learn_enrollments(id) on delete cascade,
  module_id uuid not null references learn_modules(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  subject text check (subject in ('model', 'mannequin')),
  formula text,                             -- formula or haircutting map notes
  score text,                               -- quiz score, e.g. '94%'
  notes text,
  drive_folder_id text,
  drive_folder_url text,
  file_count int not null default 0,
  status text not null default 'submitted' check (status in ('uploading', 'submitted', 'passed', 'redo', 'done')),
  review_note text,
  reviewed_by uuid references staff(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists learn_submissions_enr on learn_submissions (enrollment_id, module_id);
create index if not exists learn_submissions_status on learn_submissions (status);

create table if not exists learn_submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references learn_submissions(id) on delete cascade,
  drive_file_id text not null,
  name text not null,
  label text,
  mime text,
  size bigint
);

-- Outside education + memberships. Kimber OK'd showing logins to the whole team (2026-11-28).
create table if not exists learn_library (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  what text,
  url text,
  login text,
  password text,
  notes text,
  sort int not null default 0
);

-- Helpers: can the signed-in person see this enrollment? (own, their mentee, or manager)
create or replace function learn_can_see(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_manager() or exists (
    select 1 from learn_enrollments x
    where x.id = e and (x.staff_id = (me()).id or x.mentor_id = (me()).id)
  )
$$;

alter table learn_tracks enable row level security;
alter table learn_modules enable row level security;
alter table learn_enrollments enable row level security;
alter table learn_submissions enable row level security;
alter table learn_submission_files enable row level security;
alter table learn_library enable row level security;

create policy "team reads tracks" on learn_tracks for select using ((me()).id is not null);
create policy "managers edit tracks" on learn_tracks for all using (is_manager()) with check (is_manager());
create policy "team reads modules" on learn_modules for select using ((me()).id is not null);
create policy "managers edit modules" on learn_modules for all using (is_manager()) with check (is_manager());
create policy "team reads library" on learn_library for select using ((me()).id is not null);
create policy "managers edit library" on learn_library for all using (is_manager()) with check (is_manager());

create policy "see own or mentee enrollments" on learn_enrollments for select using (learn_can_see(id));
create policy "managers edit enrollments" on learn_enrollments for all using (is_manager()) with check (is_manager());

create policy "see own or mentee submissions" on learn_submissions for select using (learn_can_see(enrollment_id));
create policy "submit own" on learn_submissions for insert with check (
  staff_id = (me()).id and status in ('uploading', 'submitted', 'done')
  and exists (select 1 from learn_enrollments x where x.id = enrollment_id and x.staff_id = (me()).id)
);
-- Trainees may only touch their own rows that are not yet reviewed, and never set Passed/Redo.
create policy "update own unreviewed" on learn_submissions for update
  using (staff_id = (me()).id and status in ('uploading', 'submitted', 'done'))
  with check (staff_id = (me()).id and status in ('uploading', 'submitted', 'done'));
create policy "delete own unreviewed" on learn_submissions for delete using (staff_id = (me()).id and status in ('uploading', 'submitted', 'done'));
create policy "managers review" on learn_submissions for all using (is_manager()) with check (is_manager());

create policy "files follow submission" on learn_submission_files for select
  using (exists (select 1 from learn_submissions s where s.id = submission_id and learn_can_see(s.enrollment_id)));
create policy "add files to own" on learn_submission_files for insert
  with check (exists (select 1 from learn_submissions s where s.id = submission_id and s.staff_id = (me()).id));

-- ---------- Starting content (Kimber edits all of this in the app) ----------
insert into learn_tracks (id, name, blurb, notion_url, sort) values
  ('stylist', 'Stylist', '90-day onboarding for licensed stylists', 'https://www.notion.so/9ea0a814982c821faaa1810290ad3eb5', 1),
  ('associate', 'Associate Stylist', '39-week associate program', 'https://www.notion.so/3090a814982c8114a4e1d1b975bd6d3a', 2),
  ('support', 'Salon Support', 'Operations associate training', 'https://www.notion.so/2470a814982c80688dc0c21fa48dab0e', 3),
  ('trainer', 'Trainer', 'Tone Trainer levels 0 to 4', 'https://www.notion.so/2f40a814982c805883dfd0a0d42feb08', 4)
on conflict (id) do nothing;

insert into learn_modules (track_id, sort, section, title, kind, submit_what, models_required, checklist) values
  -- Stylist (from Jalayna's hub, Weeks 1-9; later weeks still to be written)
  ('stylist', 10, 'Weeks', 'Week 1: Foundations', 'week', null, 1, '{}'),
  ('stylist', 11, 'Weeks', 'Week 2: Systems & Standards', 'week', null, 1, '{}'),
  ('stylist', 12, 'Weeks', 'Week 3: The Standard in Practice', 'week', null, 1, '{}'),
  ('stylist', 13, 'Weeks', 'Week 4: Depth', 'week', null, 1, '{}'),
  ('stylist', 14, 'Weeks', 'Week 5: The Why Behind the Work', 'week', null, 1, '{}'),
  ('stylist', 15, 'Weeks', 'Week 6: Placement + Tailoring Depth', 'week', null, 1, '{}'),
  ('stylist', 16, 'Weeks', 'Week 7: Placement Reps + Brand Identity', 'week', null, 1, '{}'),
  ('stylist', 17, 'Weeks', 'Week 8: Seamless + Statement + the Guest Journey', 'week', null, 1, '{}'),
  ('stylist', 18, 'Weeks', 'Week 9: Day 60 + the Davines Color Sphere', 'week', null, 1, '{}'),
  ('stylist', 20, 'Tests', 'Upscale Verbiage module test', 'quiz', 'Screenshot of your Blooket result', 1, '{}'),
  ('stylist', 21, 'Tests', 'Consultation Guidelines test', 'quiz', 'Screenshot of your Blooket result', 1, '{}'),
  ('stylist', 30, 'Check-ins with Kimber', 'Day 15 check-in', 'live', null, 1, '{}'),
  ('stylist', 31, 'Check-ins with Kimber', 'Day 30 check-in', 'live', null, 1, '{}'),
  ('stylist', 32, 'Check-ins with Kimber', 'Day 60 check-in', 'live', null, 1, '{}'),
  ('stylist', 40, 'Model test-outs', 'Signature Blowout (coached reps)', 'model', 'Before and after photos. Note the brushes, sectioning and time.', 3,
    '{"Intentional sectioning","Controlled tension","Correct brushes for hair type","Smooth, polished, photo-ready finish","Timing"}'),
  ('stylist', 41, 'Placement certifications', 'Express Placement', 'model', 'Before and after photos, formula, foil count and application time.', 3,
    '{"10 foils or less","Application 15 minutes","All foils angle toward the guest''s point of focus"}'),
  ('stylist', 42, 'Placement certifications', 'Standard Placement', 'model', 'Before and after photos, formula, foil count and application time.', 10,
    '{"20 foils or less","Application 30 minutes"}'),
  ('stylist', 43, 'Placement certifications', 'Seamless Placement', 'model', 'Before and after photos, formula, foil count and application time.', 3,
    '{"25 to 35 foils (over 35 is a fail)","Application 35 to 45 minutes","No teasing, no tapping"}'),
  ('stylist', 44, 'Placement certifications', 'Statement Placement', 'model', 'Before and after photos, formula, foil count and application time.', 3,
    '{"About 50 foils, full scalp","Application 75 to 90 minutes"}'),
  -- Associate (curriculum blocks from the Associate Progress tracker; model counts to be set by Kimber)
  ('associate', 10, 'Getting started', 'Week 1: Onboarding', 'week', null, 1, '{}'),
  ('associate', 20, 'Curriculum', 'Wash & Style (Weeks 1-4)', 'model', 'Before and after photos. Video optional.', 1, '{}'),
  ('associate', 21, 'Curriculum', 'Treatments (Weeks 7-9)', 'model', 'Before and after photos and the treatment used.', 1, '{}'),
  ('associate', 22, 'Curriculum', 'Root Work / Toning (Weeks 10-12)', 'model', 'Before and after photos and the formula.', 1, '{}'),
  ('associate', 23, 'Curriculum', 'Color Theory (Weeks 13-15)', 'model', 'Photos of your work and your formulas.', 1, '{}'),
  ('associate', 24, 'Curriculum', 'Weft Coloring (Weeks 16-18)', 'model', 'Before and after photos of the wefts and the formula.', 1, '{}'),
  ('associate', 25, 'Curriculum', 'Consultations (Weeks 19-21)', 'live', null, 1, '{}'),
  ('associate', 26, 'Curriculum', 'Cutting (Weeks 22-24)', 'model', 'Before and after photos and your haircutting map.', 1, '{}'),
  ('associate', 27, 'Curriculum', 'Selling Confidently (Weeks 25-27)', 'live', null, 1, '{}'),
  ('associate', 28, 'Curriculum', 'Foiling (Weeks 28-30)', 'model', 'Before and after photos, formula, foil count and time.', 1, '{}'),
  ('associate', 29, 'Curriculum', 'Balayage (Weeks 31-33)', 'model', 'Before and after photos and the formula.', 1, '{}'),
  ('associate', 30, 'Curriculum', 'Color Correction (Weeks 34-36)', 'model', 'Before and after photos and the formula.', 1, '{}'),
  ('associate', 31, 'Curriculum', 'Open / Custom Focus (Weeks 37-39)', 'model', 'Whatever your mentor assigned.', 1, '{}'),
  ('associate', 40, 'Curriculum', 'Marketing Funnel (Success Hourglass)', 'quiz', 'Your completed worksheet or reflection.', 1, '{}'),
  -- Salon Support (from Ashleigh's Operations Associate hub)
  ('support', 10, 'Getting started', 'Week 1: Onboarding', 'week', null, 1, '{}'),
  ('support', 20, 'Module 1: Culture & Guest Foundation', 'Understanding our brand & services', 'quiz', 'Quiz score (90% to pass) or your reflection.', 1, '{}'),
  ('support', 21, 'Module 1: Culture & Guest Foundation', 'The Tone Tour', 'live', null, 1, '{}'),
  ('support', 22, 'Module 1: Culture & Guest Foundation', 'Phone scripts & booking language', 'quiz', 'Quiz score (90% to pass) or your reflection.', 1, '{}'),
  ('support', 23, 'Module 1: Culture & Guest Foundation', 'The revenue mindset', 'quiz', 'Quiz score (90% to pass) or your reflection.', 1, '{}'),
  ('support', 30, 'Module 2: Salon Operations', 'Opening & closing procedures', 'live', null, 1, '{}'),
  ('support', 31, 'Module 2: Salon Operations', 'Inventory management', 'quiz', 'Your reflection or a photo of your count.', 1, '{}'),
  ('support', 32, 'Module 2: Salon Operations', 'Phorest', 'live', null, 1, '{}'),
  ('support', 33, 'Module 2: Salon Operations', 'Vish', 'live', null, 1, '{}'),
  ('support', 34, 'Module 2: Salon Operations', 'Par levels', 'quiz', 'Your reflection.', 1, '{}'),
  ('support', 40, 'Module 3: Sales & the Guest Experience', 'Sales psychology & communication', 'quiz', 'Quiz score or your reflection.', 1, '{}'),
  ('support', 41, 'Module 3: Sales & the Guest Experience', 'Closing the sale', 'quiz', 'Quiz score or your reflection.', 1, '{}'),
  ('support', 42, 'Module 3: Sales & the Guest Experience', 'The full guest journey', 'quiz', 'Quiz score or your reflection.', 1, '{}'),
  ('support', 43, 'Module 3: Sales & the Guest Experience', 'Handling unhappy guests', 'quiz', 'Quiz score or your reflection.', 1, '{}'),
  -- Trainer (Tone Trainer Level System)
  ('trainer', 10, 'Levels', 'Level 0: Observe + learn the Tone method', 'live', null, 1, '{}'),
  ('trainer', 11, 'Levels', 'Level 1: Lead guided practice', 'live', null, 1, '{}'),
  ('trainer', 12, 'Levels', 'Level 2: Stop telling, start teaching', 'live', null, 1, '{}'),
  ('trainer', 13, 'Levels', 'Level 3: Mentor the room', 'live', null, 1, '{}'),
  ('trainer', 14, 'Levels', 'Level 4: Certified Trainer', 'live', null, 1, '{}'),
  ('trainer', 20, 'Monthly homework', 'Monthly summit homework', 'quiz', 'Your homework and reflection for this month.', 1, '{}');

insert into learn_library (name, what, url, sort) values
  ('Davines Pro', 'Product education and classes', 'https://davinespro.com/en/us', 1),
  ('Blonde Chronicles', 'Membership', null, 2),
  ('Braggn Beauty', 'Membership', null, 3),
  ('Mod Extensions', 'Membership', null, 4),
  ('Aelilon Education', 'Membership', null, 5),
  ('Davines Envoy (Mallery)', 'Coming soon', null, 6);

-- The Test Stylist account gets the Stylist track so Kimber can see the trainee view.
insert into learn_enrollments (staff_id, track_id, started_on)
select id, 'stylist', current_date from staff where first_name = 'Test' and last_name = 'Stylist'
on conflict do nothing;
