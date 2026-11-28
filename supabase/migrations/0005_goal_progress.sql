-- Custom goals track their own progress (e.g. "Book 6 extension guests": 4 of 6).
alter table goals add column if not exists progress numeric(12,2) not null default 0;
alter table goals add column if not exists unit text; -- e.g. 'guests', 'posts'; null = plain number
-- Let people delete their own custom goals (managers any).
create policy "delete goals" on goals for delete using ((metric = 'custom' and staff_id = (me()).id) or is_manager());
