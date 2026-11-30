-- Salon responsibilities: add laundry checks as a fourth list (Kimber 2026-11-30).
alter table duty_tasks drop constraint if exists duty_tasks_kind_check;
alter table duty_tasks add constraint duty_tasks_kind_check check (kind in ('opening', 'closing', 'last_out', 'laundry'));
