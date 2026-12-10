-- Shopping list: "Backordered" status (Kimber 2026-12-09).
alter table shopping_items drop constraint if exists shopping_items_level_check;
alter table shopping_items add constraint shopping_items_level_check check (level in ('Low', 'Out', 'Backordered'));
