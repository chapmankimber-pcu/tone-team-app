-- Push notifications: one row per phone/browser that said "Allow".
create table if not exists push_subscriptions (
  endpoint text primary key,
  staff_id uuid not null references staff(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table push_subscriptions enable row level security;
create policy "own push subs" on push_subscriptions for all using (staff_id = (me()).id) with check (staff_id = (me()).id);
-- Time off: the front desk always moves guests; the stylist picks a make-up shift if needed.
alter table time_off_requests add column if not exists makeup_shift text;
