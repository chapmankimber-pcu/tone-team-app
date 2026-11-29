-- Learn: every outside-education resource in the Library is a required step on the Associate track
-- (Kimber 2026-11-28: associates visit all resources; stylists just have them for reference).
alter table learn_modules add column if not exists library_id uuid references learn_library(id) on delete set null;

insert into learn_modules (track_id, sort, section, title, kind, submit_what, models_required, checklist, active, library_id)
select 'associate', 100 + l.sort, 'Outside education', l.name, 'quiz',
       'A screenshot of something you finished there, and one thing you will use behind the chair.', 1, '{}',
       l.name not ilike '%envoy%', l.id
from learn_library l
where not exists (select 1 from learn_modules m where m.library_id = l.id);
