-- Small app settings (e.g. the team calendar's private feed link). Server reads only.
create table settings (key text primary key, value text not null);
alter table settings enable row level security;
create policy "managers read settings" on settings for select using (is_manager());
create policy "managers write settings" on settings for all using (is_manager()) with check (is_manager());
-- The calendar URL itself is inserted in the Supabase SQL editor, not in git.
