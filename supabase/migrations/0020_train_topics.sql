-- Train the Team (Feb 8, 2027): team submits topic ideas on Home until Dec 23, 2026 (Kimber 2026-11-30).
create table if not exists train_topics (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  topic text not null,
  notes text,
  created_at timestamptz not null default now()
);
alter table train_topics enable row level security;
create policy "read own or all topics" on train_topics for select using (staff_id = (me()).id or is_manager());
create policy "add own topic" on train_topics for insert with check (staff_id = (me()).id);
create policy "remove own topic" on train_topics for delete using (staff_id = (me()).id or is_manager());
