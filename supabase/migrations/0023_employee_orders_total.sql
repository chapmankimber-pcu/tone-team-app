-- Employee price estimate (50% off retail, Kimber 2026-12-02).
alter table employee_orders add column if not exists est_total numeric(8,2);
