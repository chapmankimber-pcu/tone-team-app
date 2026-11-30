-- Time off to the 2027 handbook rules (Kimber approved 2026-11-29):
-- full-time flag for paid vacation, and make-up tracking for unpaid and sick days.
alter table staff add column if not exists full_time boolean not null default true;
alter table time_off_requests add column if not exists made_up boolean not null default false;
