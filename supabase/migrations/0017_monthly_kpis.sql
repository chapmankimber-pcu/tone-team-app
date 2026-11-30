-- Monthly KPI scorecard (Kimber 2026-11-30). Filled on the 1st for the month before, from Phorest.
-- Raw counts are stored; the app works out the rates (prebook %, upgrade rate, utilization, tickets).
create table if not exists monthly_kpis (
  staff_id uuid not null references staff(id) on delete cascade,
  month date not null,                 -- first day of the month
  visits int not null default 0,       -- guest visits (one guest, one stylist, one day)
  color_guests int not null default 0,
  treatments int not null default 0,   -- upgrade services sold
  treatment_visits int not null default 0, -- visits with at least one upgrade
  prebooked int not null default 0,    -- visits that left with the next visit booked (same stylist)
  new_guests int not null default 0,   -- guests whose Phorest first visit was this month
  retention int,                       -- 90-day return % at month end (null if not tracked yet)
  service_net numeric not null default 0,
  product_net numeric not null default 0,
  booked_minutes int not null default 0,
  scheduled_minutes int,               -- from Phorest work schedule (null if Phorest has none)
  computed_at timestamptz not null default now(),
  primary key (staff_id, month)
);
alter table monthly_kpis enable row level security;
create policy "own kpis" on monthly_kpis for select using (staff_id = (me()).id or is_manager());
