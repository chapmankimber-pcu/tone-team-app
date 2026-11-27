-- Starter content for Tone. Safe to re-run on an empty database.
-- Staff emails are NOT in git: they are added separately (see README).

alter table staff add column if not exists time_off_days int; -- null = unlimited (6+ years, while goals are met)

insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Kimber','Chapman','manager',false,null,null);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Ashleigh','Sackowski','support',false,null,14);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Emerson','Chapman','support',false,null,14);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Delaney','Nidiffer','stylist',false,null,14);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Hannah','Deischer','stylist',false,null,21);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Jalayna','Hutson','stylist',false,null,14);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Jasmine','Ortega','stylist',false,null,14);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Jozie','Mathews','stylist',false,null,14);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Kylie','Kamens','stylist',true,null,21);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Lauren','Harrington','stylist',true,null,21);
insert into staff (first_name,last_name,role,is_trainer,title,time_off_days) values ('Mallery','Apple','stylist',false,'Davines Envoy',14);

insert into duty_tasks (kind,grp,task,sort) values ('opening','9:00 AM','Hot towels prepped for guest hand treatments',1);
insert into duty_tasks (kind,grp,task,sort) values ('opening','9:00 AM','Music on (approved Spotify playlists only)',2);
insert into duty_tasks (kind,grp,task,sort) values ('opening','9:00 AM','Desk ready: Phorest open, day''s schedule checked',3);
insert into duty_tasks (kind,grp,task,sort) values ('opening','10:00 AM','Laundry check',4);
insert into duty_tasks (kind,grp,task,sort) values ('opening','10:00 AM','Waiting area check',5);
insert into duty_tasks (kind,grp,task,sort) values ('opening','10:00 AM','Bathroom check',6);
insert into duty_tasks (kind,grp,task,sort) values ('opening','12:00 PM','Bathroom check',7);
insert into duty_tasks (kind,grp,task,sort) values ('opening','12:00 PM','Laundry check',8);
insert into closing_zones (name,pair) values ('Break Room',true);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Unidentified belongings grouped for collection',9);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Table and chairs wiped with all-purpose cleaner',10);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Countertops wiped down',11);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Microwave wiped down',12);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Laundry items cleaned and organized',13);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Dishes and clutter cleaned up',14);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Trash emptied and rebagged',15);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Break Room','Empty boxes to dumpster',16);
insert into closing_zones (name,pair) values ('Bathroom',false);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Trash removed',17);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Surfaces cleaned with all-purpose cleaner',18);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Mirror wiped down',19);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Toilet and sink wiped down',20);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Stocked: toilet paper, paper towels, soap, refreshments',21);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Floor swept',22);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Shelves dusted',23);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Bathroom','Mirrors dusted',24);
insert into closing_zones (name,pair) values ('Color Bar',true);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Color Bar','Color products put away',25);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Color Bar','Gloves, brushes and clips restocked in jars',26);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Color Bar','Sink cleared; clean items dried and put away',27);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Color Bar','Countertop wiped down',28);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Color Bar','Towel warmer cleared, wiped, turned off (if closing)',29);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Color Bar','Small trash emptied',30);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Color Bar','Faucet and sink wiped clean',31);
insert into closing_zones (name,pair) values ('Shampoo Area',true);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Shampoo Area','Bowls wiped with shower cleaner',32);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Shampoo Area','Chairs wiped with a damp towel',33);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Shampoo Area','Back bar liters and treatment supplies grouped',34);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Shampoo Area','Empty liters replaced or filled',35);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Shampoo Area','Trash removed and bags replaced',36);
insert into closing_zones (name,pair) values ('Waiting Area, Desk & Retail',true);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Amenities stocked; low items added to shopping list',37);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Coffee table and waiting furniture reset',38);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Processing table cleared and wiped',39);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Snack and coffee cabinet wiped',40);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Nespresso filled with filtered water',41);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Trash cleared; small trash emptied',42);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Common area floors swept',43);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Reception desk tidied; computer off if closing',44);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Waiting Area, Desk & Retail','Retail restock and reset',45);
insert into closing_zones (name,pair) values ('Deep Sweep, Mirrors & Drink Tables',false);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Deep Sweep, Mirrors & Drink Tables','Deep sweep under shelves',46);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Deep Sweep, Mirrors & Drink Tables','Deep sweep under book cases',47);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Deep Sweep, Mirrors & Drink Tables','Deep sweep under stations',48);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Deep Sweep, Mirrors & Drink Tables','Deep sweep under shampoo chairs',49);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Deep Sweep, Mirrors & Drink Tables','Deep sweep around baseboards',50);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Deep Sweep, Mirrors & Drink Tables','All mirrors wiped down',51);
insert into duty_tasks (kind,grp,task,sort) values ('closing','Deep Sweep, Mirrors & Drink Tables','Drink tables wiped down',52);
insert into duty_tasks (kind,grp,task,sort) values ('last_out','Last out','Lights off',53);
insert into duty_tasks (kind,grp,task,sort) values ('last_out','Last out','Salon floor swept',54);
insert into duty_tasks (kind,grp,task,sort) values ('last_out','Last out','Devices on chargers',55);
insert into duty_tasks (kind,grp,task,sort) values ('last_out','Last out','Eyevacs emptied',56);
insert into duty_tasks (kind,grp,task,sort) values ('last_out','Last out','All doors locked (triple check)',57);
insert into duty_tasks (kind,grp,task,sort) values ('last_out','Last out','Towel warmer confirmed off',58);

insert into quotes (text,author,sort) values ('Growth is quiet work. Keep watering what you want to see bloom.',null,0);
insert into quotes (text,author,sort) values ('You don''t rush a bloom. You give it light and keep showing up.',null,1);
insert into quotes (text,author,sort) values ('Every great season starts as something small you chose to tend.',null,2);
insert into quotes (text,author,sort) values ('Bloom where you''re planted, then plant something new.',null,3);

insert into events (title,starts_at,all_day,show_countdown) values ('Train the Team','2027-02-08 00:00:00-05',true,true);
insert into announcements (title,body) values ('Save the date: Train the Team','Train the Team is Monday, February 8, 2027. More details coming soon.');

-- December 2026 goals: 17% over each stylist's Aug-Oct 2026 monthly average (net, excl. tax). Chosen by Kimber 2026-11-27.
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',8140,'2026-12-01','2026-12-31' from staff where first_name='Delaney';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',1750,'2026-12-01','2026-12-31' from staff where first_name='Delaney';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',9520,'2026-12-01','2026-12-31' from staff where first_name='Hannah';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',1680,'2026-12-01','2026-12-31' from staff where first_name='Hannah';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',8060,'2026-12-01','2026-12-31' from staff where first_name='Jalayna';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',670,'2026-12-01','2026-12-31' from staff where first_name='Jalayna';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',4130,'2026-12-01','2026-12-31' from staff where first_name='Jasmine';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',660,'2026-12-01','2026-12-31' from staff where first_name='Jasmine';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',960,'2026-12-01','2026-12-31' from staff where first_name='Jozie';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',540,'2026-12-01','2026-12-31' from staff where first_name='Jozie';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',13430,'2026-12-01','2026-12-31' from staff where first_name='Kylie';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',1630,'2026-12-01','2026-12-31' from staff where first_name='Kylie';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',16020,'2026-12-01','2026-12-31' from staff where first_name='Lauren';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',3770,'2026-12-01','2026-12-31' from staff where first_name='Lauren';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'service',8370,'2026-12-01','2026-12-31' from staff where first_name='Mallery';
insert into goals (staff_id,metric,target,starts_on,ends_on) select id,'product',1120,'2026-12-01','2026-12-31' from staff where first_name='Mallery';
