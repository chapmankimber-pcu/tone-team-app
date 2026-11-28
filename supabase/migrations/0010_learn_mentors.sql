-- Learn: more than one mentor per trainee (Kimber 2026-11-28: Jozie has Kimber, Kylie and Lauren),
-- and Jozie's real starting point (Associate track, currently on Foiling).

alter table learn_enrollments add column if not exists mentor_ids uuid[] not null default '{}';
update learn_enrollments set mentor_ids = array[mentor_id] where mentor_id is not null and mentor_ids = '{}';

create or replace function learn_can_see(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_manager() or exists (
    select 1 from learn_enrollments x
    where x.id = e and (x.staff_id = (me()).id or (me()).id = any (x.mentor_ids))
  )
$$;

-- Jozie on the Associate track with Kylie and Lauren (Kimber sees everyone as manager).
insert into learn_enrollments (staff_id, track_id, started_on, notion_url, mentor_ids)
select j.id, 'associate', current_date, 'https://www.notion.so/30a0a814982c8079832bdc51dd219233',
       array(select id from staff where active and ((first_name = 'Kylie' and last_name = 'Kamens') or (first_name = 'Lauren' and last_name = 'Harrington')))
from staff j where j.first_name = 'Jozie' and j.active
on conflict (staff_id, track_id) do update set mentor_ids = excluded.mentor_ids, notion_url = excluded.notion_url;

-- Everything before Foiling counts as done (finished before the app existed).
insert into learn_submissions (enrollment_id, module_id, staff_id, status, review_note, reviewed_by, reviewed_at)
select e.id, m.id, e.staff_id, case when m.kind = 'week' then 'done' else 'passed' end,
       'Completed before the app', k.id, now()
from learn_enrollments e
join staff j on j.id = e.staff_id and j.first_name = 'Jozie'
join learn_modules m on m.track_id = 'associate' and m.sort < 28 and m.active
left join staff k on k.first_name = 'Kimber' and k.role = 'manager'
where e.track_id = 'associate'
  and not exists (select 1 from learn_submissions s where s.enrollment_id = e.id and s.module_id = m.id);
