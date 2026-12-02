-- Employee product orders (replaces the Jotform "PRODUCT ORDERING FORM", Kimber 2026-12-02).
create table if not exists employee_orders (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  items text not null,
  pay text not null check (pay in ('Paycheck withdrawal', 'Card')),
  paid boolean not null default false,
  status text not null default 'Requested' check (status in ('Requested', 'Ordered', 'Ready', 'Picked up')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table employee_orders enable row level security;
create policy "read own or all orders" on employee_orders for select using (staff_id = (me()).id or is_manager());
create policy "add own order" on employee_orders for insert with check (staff_id = (me()).id);
create policy "update own or manager" on employee_orders for update using (staff_id = (me()).id or is_manager());
create policy "remove own or manager" on employee_orders for delete using (staff_id = (me()).id or is_manager());
