-- Tone Team Hub: first schema.
-- Rule of thumb: Phorest stays the source of truth for sales and bookings.
-- We only store per-stylist daily totals, never guest names, emails or phone numbers.

create type staff_role as enum ('manager', 'stylist', 'support');

create table staff (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  first_name text not null,
  last_name text not null,
  email text unique,
  role staff_role not null,
  is_trainer boolean not null default false,
  title text,                       -- e.g. 'Davines Envoy'
  start_date date,                  -- drives time-off allowance
  phorest_staff_id text unique,     -- links to Phorest
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Who is signed in, as a staff row. Used by every policy below.
create or replace function me() returns staff
language sql stable security definer set search_path = public as $$
  select * from staff where auth_user_id = auth.uid() and active
$$;

create or replace function is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'manager' from staff where auth_user_id = auth.uid() and active), false)
$$;

-- Nightly totals from the Phorest TRANSACTIONS_CSV export (net, excluding tax).
create table daily_sales (
  staff_id uuid not null references staff(id) on delete cascade,
  day date not null,
  service_net numeric(10,2) not null default 0,
  product_net numeric(10,2) not null default 0,
  primary key (staff_id, day)
);

-- Rebook: guests who rebooked with the SAME stylist / that stylist's guest visits.
create table daily_rebook (
  staff_id uuid not null references staff(id) on delete cascade,
  day date not null,
  visits int not null default 0,
  rebooked int not null default 0,
  primary key (staff_id, day)
);

create type goal_metric as enum ('service', 'product', 'rebook', 'custom');

create table goals (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references staff(id) on delete cascade, -- null = team goal
  metric goal_metric not null,
  title text,                        -- for custom goals
  target numeric(12,2) not null,
  starts_on date not null,
  ends_on date not null,
  set_by uuid references staff(id),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table coaching_style (
  staff_id uuid primary key references staff(id) on delete cascade,
  style text not null check (style in ('Cheer me on', 'Just the numbers', 'Push me'))
);

create table announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  posted_by uuid references staff(id),
  posted_at timestamptz not null default now()
);

create table events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz not null,
  all_day boolean not null default false,
  show_countdown boolean not null default false
);

create table quotes (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  author text,                       -- null = original / unattributed
  sort int not null default 0
);

-- Duties: opening (by arrival time), closing (by zone), last out.
create table duty_tasks (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('opening', 'closing', 'last_out')),
  grp text not null,                 -- '9:00 AM' or zone name
  task text not null,
  sort int not null default 0
);

create table closing_zones (
  name text primary key,
  pair boolean not null              -- false = solo zone
);

create table zone_assignments (
  zone text not null references closing_zones(name) on delete cascade,
  month date not null,               -- first day of month
  staff_id uuid not null references staff(id) on delete cascade,
  primary key (zone, month, staff_id)
);

create table duty_checks (
  task_id uuid not null references duty_tasks(id) on delete cascade,
  day date not null,
  done_by uuid references staff(id),
  done_at timestamptz not null default now(),
  primary key (task_id, day)
);

create table time_off_requests (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  kind text not null,
  first_day date not null,
  last_day date not null,
  guest_help boolean not null default false,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_by uuid references staff(id),
  created_at timestamptz not null default now()
);

create table shopping_items (
  id uuid primary key default gen_random_uuid(),
  list text not null check (list in ('Supplies', 'Backbar', 'Retail')),
  item text not null,
  where_to_buy text,
  level text not null check (level in ('Low', 'Out')),
  added_by uuid references staff(id),
  added_at timestamptz not null default now(),
  bought_at timestamptz
);

create table fix_requests (
  id uuid primary key default gen_random_uuid(),
  what text not null,
  reported_by uuid references staff(id),
  status text not null default 'open' check (status in ('open', 'in_progress', 'fixed')),
  created_at timestamptz not null default now()
);

create table one_on_one_requests (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  meet text not null,
  topics text,
  created_at timestamptz not null default now()
);

-- Extension orders: no guest contact details are stored here on purpose.
create table extension_orders (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id),
  guest_label text,                  -- e.g. first name + last initial
  brand text not null, method text not null, unit text not null,
  length text not null, texture text, color text,
  qty int not null, unit_price numeric(10,2) not null,
  tax_rate numeric(5,4) not null,
  paid_status text not null check (paid_status in ('Paid in full', 'Deposit', 'Not yet')),
  status text not null default 'requested',
  created_at timestamptz not null default now()
);

-- ---------- Row level security ----------
alter table staff enable row level security;
alter table daily_sales enable row level security;
alter table daily_rebook enable row level security;
alter table goals enable row level security;
alter table coaching_style enable row level security;
alter table announcements enable row level security;
alter table events enable row level security;
alter table quotes enable row level security;
alter table duty_tasks enable row level security;
alter table closing_zones enable row level security;
alter table zone_assignments enable row level security;
alter table duty_checks enable row level security;
alter table time_off_requests enable row level security;
alter table shopping_items enable row level security;
alter table fix_requests enable row level security;
alter table one_on_one_requests enable row level security;
alter table extension_orders enable row level security;

-- Everyone signed in can read the shared stuff.
create policy "team reads staff" on staff for select using ((me()).id is not null);
create policy "team reads announcements" on announcements for select using ((me()).id is not null);
create policy "team reads events" on events for select using ((me()).id is not null);
create policy "team reads quotes" on quotes for select using ((me()).id is not null);
create policy "team reads duty tasks" on duty_tasks for select using ((me()).id is not null);
create policy "team reads zones" on closing_zones for select using ((me()).id is not null);
create policy "team reads zone assignments" on zone_assignments for select using ((me()).id is not null);
create policy "team reads duty checks" on duty_checks for select using ((me()).id is not null);
create policy "team checks duties" on duty_checks for insert with check ((me()).id = done_by);
create policy "team unchecks duties" on duty_checks for delete using ((me()).id is not null);
create policy "team reads shopping" on shopping_items for all using ((me()).id is not null) with check ((me()).id is not null);
create policy "team reads fixes" on fix_requests for all using ((me()).id is not null) with check ((me()).id is not null);

-- Sales and rebook: your own rows; managers see all. Team totals come from a view below.
create policy "own sales" on daily_sales for select using (staff_id = (me()).id or is_manager());
create policy "own rebook" on daily_rebook for select using (staff_id = (me()).id or is_manager());

-- Goals: team goals (staff_id null) visible to all; personal goals to self + manager.
create policy "read goals" on goals for select using (staff_id is null or staff_id = (me()).id or is_manager());
create policy "own custom goals" on goals for insert with check ((metric = 'custom' and staff_id = (me()).id) or is_manager());
create policy "update goals" on goals for update using ((metric = 'custom' and staff_id = (me()).id) or is_manager());

create policy "own coaching" on coaching_style for all using (staff_id = (me()).id or is_manager()) with check (staff_id = (me()).id);

-- Private requests: only the person and managers.
create policy "own time off" on time_off_requests for select using (staff_id = (me()).id or is_manager());
create policy "ask time off" on time_off_requests for insert with check (staff_id = (me()).id);
create policy "decide time off" on time_off_requests for update using (is_manager());
create policy "own 1:1" on one_on_one_requests for select using (staff_id = (me()).id or is_manager());
create policy "ask 1:1" on one_on_one_requests for insert with check (staff_id = (me()).id);
create policy "own ext orders" on extension_orders for select using (staff_id = (me()).id or is_manager() or (me()).role = 'support');
create policy "place ext orders" on extension_orders for insert with check (staff_id = (me()).id);
create policy "update ext orders" on extension_orders for update using (is_manager() or (me()).role = 'support');

-- Managers write the shared content.
create policy "manager writes staff" on staff for all using (is_manager()) with check (is_manager());
create policy "manager writes announcements" on announcements for all using (is_manager()) with check (is_manager());
create policy "manager writes events" on events for all using (is_manager()) with check (is_manager());
create policy "manager writes quotes" on quotes for all using (is_manager()) with check (is_manager());
create policy "manager writes duty tasks" on duty_tasks for all using (is_manager()) with check (is_manager());
create policy "manager writes zone assignments" on zone_assignments for all using (is_manager()) with check (is_manager());

-- Team totals for everyone (no per-person detail).
create or replace function team_month_totals(m date)
returns table(service_net numeric, product_net numeric)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(service_net), 0), coalesce(sum(product_net), 0)
  from daily_sales
  where day >= date_trunc('month', m) and day < date_trunc('month', m) + interval '1 month'
    and (select (me()).id) is not null
$$;
