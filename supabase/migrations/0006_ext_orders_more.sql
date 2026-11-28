-- Extension orders: fields from the redesigned form.
alter table extension_orders add column if not exists order_type text;
alter table extension_orders add column if not exists color_detail text;
alter table extension_orders add column if not exists amount_paid numeric(10,2);
alter table extension_orders add column if not exists note text;
-- Allowances for staff added later (0-2 years = 14 unpaid days).
update staff set time_off_days = 14 where time_off_days is null and role <> 'manager' and first_name in ('Lyss', 'Test');
