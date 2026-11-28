-- Amenities menu shown on Home (complimentary drinks and snacks). Managers edit.
create table amenities (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('Drinks', 'Snacks')),
  item text not null,
  options text,
  sort int not null default 0
);
alter table amenities enable row level security;
create policy "team reads amenities" on amenities for select using ((me()).id is not null);
create policy "manager writes amenities" on amenities for all using (is_manager()) with check (is_manager());

insert into amenities (section, item, options, sort) values
 ('Drinks', 'Peppermint Mocha Latte', 'Hot or iced', 1),
 ('Drinks', 'Grinch Matcha', 'Hot or iced', 2),
 ('Drinks', 'Italian Espresso & Chocolate', null, 3),
 ('Drinks', 'House Maple Latte', 'Hot or iced', 4),
 ('Drinks', 'Water', 'Still or sparkling', 5),
 ('Drinks', 'Soda', 'Coke, Diet Coke, Coke Zero, Sprite, Dr Pepper', 6),
 ('Snacks', 'Assorted Chips', null, 1),
 ('Snacks', 'Grass-fed Protein Sticks', null, 2),
 ('Snacks', 'Movie Theatre Popcorn', null, 3),
 ('Snacks', 'Sweet Snack', null, 4);

-- Guest retention per stylist, computed nightly from Phorest appointments.
-- A guest counts as retained if they came back to the SAME stylist within 90 days.
create table stylist_retention (
  staff_id uuid not null references staff(id) on delete cascade,
  as_of date not null,
  window_start date not null,
  window_end date not null,
  guests int not null,
  returned int not null,
  primary key (staff_id, as_of)
);
alter table stylist_retention enable row level security;
create policy "own retention" on stylist_retention for select using (staff_id = (me()).id or is_manager());
