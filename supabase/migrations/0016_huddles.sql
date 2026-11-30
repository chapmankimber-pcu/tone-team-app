-- Weekly huddle library (Kimber approved 2026-11-30).
-- Videos stay on Loom; the app keeps only the link, title, date and notes.
-- New huddles are required: each person marks them watched (button tap, not a view count from Loom).
create table if not exists huddles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  loom_url text not null,
  huddle_date date not null,
  takeaways text,
  covered text,                       -- "12:30 Holiday booking push", one per line
  required boolean not null default true,
  posted_by uuid references staff(id),
  posted_at timestamptz not null default now()
);
create table if not exists huddle_views (
  huddle_id uuid not null references huddles(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  watched_at timestamptz not null default now(),
  primary key (huddle_id, staff_id)
);
alter table huddles enable row level security;
alter table huddle_views enable row level security;
create policy "team reads huddles" on huddles for select using ((me()).id is not null);
create policy "managers add huddles" on huddles for insert with check (is_manager());
create policy "managers edit huddles" on huddles for update using (is_manager()) with check (is_manager());
create policy "managers delete huddles" on huddles for delete using (is_manager());
create policy "read own or all views" on huddle_views for select using (staff_id = (me()).id or is_manager());
create policy "mark own watched" on huddle_views for insert with check (staff_id = (me()).id);
create policy "unmark own watched" on huddle_views for delete using (staff_id = (me()).id);
