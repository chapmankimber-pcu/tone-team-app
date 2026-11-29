-- Learn: requests to attend outside classes. Kimber approves. Allowance = 1% of the person's
-- revenue (services + retail, net excl. tax) so far this calendar year, minus what's approved this year.
create table if not exists learn_requests (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  class_name text not null,
  provider text,
  url text,
  starts_on date,
  ends_on date,
  cost numeric(10,2) not null default 0,
  travel_cost numeric(10,2) not null default 0,
  hours_off numeric(5,1),
  why text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'withdrawn')),
  approved_amount numeric(10,2),
  review_note text,
  reviewed_by uuid references staff(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists learn_requests_staff on learn_requests (staff_id, created_at desc);
alter table learn_requests enable row level security;

create policy "see own requests" on learn_requests for select using (staff_id = (me()).id or is_manager());
create policy "ask for myself" on learn_requests for insert with check (staff_id = (me()).id and status = 'pending');
create policy "withdraw my pending" on learn_requests for update
  using (staff_id = (me()).id and status = 'pending') with check (staff_id = (me()).id and status in ('pending', 'withdrawn'));
create policy "managers decide" on learn_requests for all using (is_manager()) with check (is_manager());
