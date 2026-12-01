-- "This week's to-dos" on Home (Kimber 2026-11-30). Managers set them per week; everyone checks them off.
-- kind 'check' = tap done; kind 'answer' = type a short answer (e.g. "What does Bloom mean to you?").
create table if not exists week_todos (
  id uuid primary key default gen_random_uuid(),
  week_of date not null,               -- Monday of the week
  title text not null,
  link text,
  kind text not null default 'check' check (kind in ('check', 'answer')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists week_todo_done (
  todo_id uuid not null references week_todos(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  answer text,
  done_at timestamptz not null default now(),
  primary key (todo_id, staff_id)
);
alter table week_todos enable row level security;
alter table week_todo_done enable row level security;
create policy "team reads todos" on week_todos for select using ((me()).id is not null);
create policy "managers manage todos" on week_todos for all using (is_manager()) with check (is_manager());
create policy "read own or all done" on week_todo_done for select using (staff_id = (me()).id or is_manager());
create policy "mark own done" on week_todo_done for insert with check (staff_id = (me()).id);
create policy "edit own done" on week_todo_done for update using (staff_id = (me()).id) with check (staff_id = (me()).id);
create policy "undo own done" on week_todo_done for delete using (staff_id = (me()).id);
-- This week (week of Nov 30, 2026). Video links get added in the app.
insert into week_todos (week_of, title, link, kind, sort) values
  ('2026-11-30', 'Watch this week''s huddle', '/more/huddles', 'check', 1),
  ('2026-11-30', 'Watch the app training video', null, 'check', 2),
  ('2026-11-30', 'Watch the concierge page training video', null, 'check', 3),
  ('2026-11-30', 'What does Bloom mean to you?', null, 'answer', 4);
