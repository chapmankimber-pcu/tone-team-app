-- Laundry checks (once an hour) and foil tearing (60 per stylist per shift), Kimber 2026-11-30.
create table if not exists chore_log (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('laundry', 'foils')),
  day date not null,
  what text,                            -- laundry: what was done; foils: count
  staff_id uuid not null references staff(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists chore_log_day on chore_log (day, kind);
alter table chore_log enable row level security;
create policy "team reads chores" on chore_log for select using ((me()).id is not null);
create policy "log own chores" on chore_log for insert with check (staff_id = (me()).id);
create policy "undo own chores" on chore_log for delete using (staff_id = (me()).id or is_manager());
