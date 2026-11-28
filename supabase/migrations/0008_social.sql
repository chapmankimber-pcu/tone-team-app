-- Social media: post ideas, posting goals, each person's own content plan,
-- and "Share my work" uploads (files live in Google Drive; we keep the notes + links).

create table if not exists social_ideas (
  id uuid primary key default gen_random_uuid(),
  idea text not null,
  how text,                                   -- one line on how to shoot it
  kind text not null check (kind in ('Reel', 'Post', 'Story')),
  roles text[] not null default '{stylist}',  -- stylist / support / manager
  months int[],                               -- null = any month
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table social_ideas enable row level security;
create policy "team reads ideas" on social_ideas for select using ((me()).id is not null);
create policy "managers edit ideas" on social_ideas for all using (is_manager()) with check (is_manager());

-- One row per role. Numbers are per week. Draft values, Kimber to approve/edit.
create table if not exists social_goals (
  role text primary key check (role in ('stylist', 'support', 'manager')),
  feed_per_week int not null default 0,
  story_days_per_week int not null default 0,
  shares_per_week int not null default 0,
  note text
);
alter table social_goals enable row level security;
create policy "team reads social goals" on social_goals for select using ((me()).id is not null);
create policy "managers edit social goals" on social_goals for all using (is_manager()) with check (is_manager());

-- Each person's own plan. Private to them (managers can read).
create table if not exists social_plan (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  idea text not null,
  kind text not null check (kind in ('Reel', 'Post', 'Story')),
  plan_day date not null,
  posted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists social_plan_staff_day on social_plan (staff_id, plan_day);
alter table social_plan enable row level security;
create policy "own plan" on social_plan for all using (staff_id = (me()).id) with check (staff_id = (me()).id);
create policy "managers read plans" on social_plan for select using (is_manager());

create table if not exists social_shares (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff(id) on delete cascade,
  service text not null,
  products text,
  guest_tag text,
  notes text,
  consent boolean not null check (consent),
  drive_folder_id text,
  drive_folder_url text,
  file_count int not null default 0,
  status text not null default 'uploading' check (status in ('uploading', 'done', 'partial')),
  created_at timestamptz not null default now()
);
alter table social_shares enable row level security;
create policy "own shares" on social_shares for all using (staff_id = (me()).id) with check (staff_id = (me()).id);
create policy "managers read shares" on social_shares for select using (is_manager());

create table if not exists social_share_files (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references social_shares(id) on delete cascade,
  drive_file_id text not null,
  name text not null,
  label text,
  mime text,
  size bigint
);
alter table social_share_files enable row level security;
create policy "share files follow share" on social_share_files for all
  using (exists (select 1 from social_shares s where s.id = share_id and (s.staff_id = (me()).id or is_manager())))
  with check (exists (select 1 from social_shares s where s.id = share_id and s.staff_id = (me()).id));

-- DRAFT posting goals (Kimber approves or edits in the app).
insert into social_goals (role, feed_per_week, story_days_per_week, shares_per_week, note) values
  ('stylist', 2, 3, 2, 'Feed: 1 post of your work + 1 education or personal post. Stories: your week behind the chair, a product you love, people who inspire you.'),
  ('support', 0, 2, 1, 'Stories: salon life, new retail, the guest experience. Share 1 behind-the-scenes moment with Tone each week.'),
  ('manager', 2, 3, 2, 'Same as stylists. Lead by example.')
on conflict (role) do nothing;

-- Starter ideas, written from Tone's mission, values (Do your best, Serve others, Be extra) and Bloom.
insert into social_ideas (idea, how, kind, roles, months) values
  -- any month, stylists
  ('Before & after of your favorite service this week', 'Same light, same angle for both shots. Window light beats overhead light.', 'Post', '{stylist,manager}', null),
  ('The big reveal', 'Film the chair spin or the first look in the mirror. Keep it under 15 seconds.', 'Reel', '{stylist,manager}', null),
  ('Blow-dry in 15 seconds', 'Speed up a full blowout and end on the finished shape.', 'Reel', '{stylist,manager}', null),
  ('Color formula story: why this shade?', 'Explain the guest''s goal and how you got there. Skip the exact formula if you''d rather keep it.', 'Post', '{stylist,manager}', null),
  ('Introduce yourself', 'A photo of you plus 3 things: your specialty, how long you''ve been at Tone, one fun fact.', 'Post', '{stylist,manager,support}', null),
  ('You behind the chair', 'Ask a teammate to snap you mid-service. Candid beats posed.', 'Story', '{stylist,manager}', null),
  ('One styling tip guests can do at home', 'Show it on a guest or yourself. One tip only, under 30 seconds.', 'Reel', '{stylist,manager}', null),
  ('Product I reach for every day', 'Hold it up, say why in one sentence, show it on hair.', 'Story', '{stylist,manager,support}', null),
  ('Davines product spotlight', 'Pick one Davines product, show the texture, and say who it''s for.', 'Reel', '{stylist,manager}', null),
  ('Myth vs. truth', 'Bust one hair myth guests ask you about (trims, washing daily, heat).', 'Reel', '{stylist,manager}', null),
  ('Consultation 101: what to bring', 'Inspo photos, honest about box dye, your routine. Ends with "book a consult."', 'Post', '{stylist,manager}', null),
  ('A guest who made your day', 'With their OK: what made the visit special. Serve others, out loud.', 'Story', '{stylist,manager}', null),
  ('Be extra: the details', 'The little things at Tone: the drinks menu, the cape, the finishing touch.', 'Reel', '{stylist,manager,support}', null),
  ('Stylist shoutout', 'Hype a teammate''s recent work and tag them.', 'Story', '{stylist,manager,support}', null),
  ('What''s happening in your life right now', 'One personal moment. People book people.', 'Story', '{stylist,manager,support}', null),
  ('Extensions: the transformation', 'Before, the install process, then the after. Tag the brand if you used one.', 'Reel', '{stylist,manager}', null),
  ('Texture or curl spotlight', 'Show the cut or style dry and moving, not just a still.', 'Reel', '{stylist,manager}', null),
  ('Maintenance tip: how long this color lasts', 'Pair a fresh photo with "here''s when to rebook and why."', 'Post', '{stylist,manager}', null),
  ('Education day recap', 'What you learned at your last class and one thing you''re trying.', 'Story', '{stylist,manager}', null),
  ('Ask me anything about hair', 'Use the question sticker, then answer in your next stories.', 'Story', '{stylist,manager}', null),
  ('Your station, your vibe', 'A slow pan of your station set up and ready for the day.', 'Story', '{stylist,manager}', null),
  ('Gloss or toner refresh: before & after', 'Quick service, big change. Show the shine in motion.', 'Reel', '{stylist,manager}', null),
  -- any month, front desk
  ('Good morning from Tone', 'Lights on, music on, the coffee bar ready. 10 seconds.', 'Story', '{support,manager}', null),
  ('New on the retail shelf', 'Hold up the product and say who it''s for in one line.', 'Story', '{support,manager}', null),
  ('Meet the front desk', 'Who greets you at Tone and how they help (booking, questions, rebooking).', 'Post', '{support,manager}', null),
  ('Amenities menu moment', 'Show a drink being made for a guest. Be extra.', 'Story', '{support,manager}', null),
  ('Openings this week', 'Text sticker with open times plus "call or book online." Check with stylists first.', 'Story', '{support,manager}', null),
  ('Behind the scenes: restock day', 'Boxes, shelves, the backbar. The work guests never see.', 'Story', '{support,manager}', null),
  ('Team birthday or work anniversary', 'Celebrate a teammate (with their OK).', 'Story', '{support,manager,stylist}', null),
  -- manager
  ('Why I started Tone', 'A short story about the mission: every woman leaving knowing she is beautiful, inside and out.', 'Post', '{manager}', null),
  ('We''re hiring / grow with us', 'What career growth at Tone looks like. Ties to our vision for salon professionals.', 'Post', '{manager}', null),
  ('Team win of the week', 'A goal hit, a class passed, a great review. Celebrate wins.', 'Story', '{manager}', null),
  -- December
  ('Holiday party hair', 'Three quick looks for the holiday party: sleek, waves, a bow.', 'Reel', '{stylist,manager}', '{12}'),
  ('Gift cards for the person who has everything', 'Show the gift card, then a guest walking out happy.', 'Story', '{stylist,support,manager}', '{12}'),
  ('Last call before the holidays', 'Remind followers the salon closes Dec 23. Post early in December.', 'Story', '{stylist,support,manager}', '{12}'),
  ('Stocking stuffers under $40', 'Line up retail favorites. Check prices in the Menu tab first.', 'Post', '{support,stylist,manager}', '{12}'),
  ('Winter hair care: fight the dry', 'One product or treatment that helps winter hair.', 'Reel', '{stylist,manager}', '{12,1,2}'),
  ('Year in hair', 'Carousel of your favorite looks from this year.', 'Post', '{stylist,manager}', '{12}'),
  ('Deep conditioning treatment', 'Show the treatment going on and the shine after.', 'Reel', '{stylist,manager}', '{12,1,2}'),
  -- January / February
  ('2027 word of the year: Bloom', 'What Bloom means to you this year, in your own words.', 'Post', '{stylist,support,manager}', '{1}'),
  ('New year, new color', 'A dramatic change from this month, before & after.', 'Reel', '{stylist,manager}', '{1}'),
  ('Book your year ahead', 'Why prebooking means you never get stuck without a spot.', 'Story', '{stylist,support,manager}', '{1}'),
  ('Valentine''s glam', 'A romantic style or a gloss refresh. Gift cards make a good Valentine''s gift.', 'Reel', '{stylist,manager}', '{2}'),
  ('Galentine''s at Tone', 'Friends booking together. Show the fun.', 'Story', '{stylist,support,manager}', '{2}'),
  ('Training day at Tone', 'Behind the scenes of the team learning together.', 'Story', '{stylist,manager}', '{2}'),
  -- spring
  ('Spring blonding season', 'Brighten-up before & afters as the weather turns.', 'Reel', '{stylist,manager}', '{3,4,5}'),
  ('Bloom where you''re planted', 'A spring look plus a line on how you''re growing this year.', 'Post', '{stylist,manager}', '{3,4,5}'),
  ('Prom and wedding season', 'Updo or soft waves, start to finish.', 'Reel', '{stylist,manager}', '{3,4,5}'),
  ('Mother''s Day gift card', 'Gift cards for mom. Post the week before.', 'Story', '{stylist,support,manager}', '{5}'),
  -- summer
  ('Pool and sun protection for color', 'How to keep color from fading in summer.', 'Reel', '{stylist,manager}', '{6,7,8}'),
  ('Easy summer styles', 'A braid or claw-clip look guests can do in 2 minutes.', 'Reel', '{stylist,manager}', '{6,7,8}'),
  ('Vacation-ready hair', 'What to book before a trip and what to pack.', 'Post', '{stylist,manager}', '{6,7}'),
  ('Back to school bangs and trims', 'Quick refresh before school starts.', 'Story', '{stylist,support,manager}', '{8}'),
  -- fall
  ('Fall color transformation', 'Warm, rich tones going into fall: before & after.', 'Reel', '{stylist,manager}', '{9,10,11}'),
  ('Lived-in color for busy months', 'Low-maintenance color that grows out soft.', 'Post', '{stylist,manager}', '{9,10}'),
  ('Halloween at Tone', 'Team costumes or a spooky look.', 'Story', '{stylist,support,manager}', '{10}'),
  ('Thankful for our guests', 'A gratitude post. Gratitude is in our mission.', 'Post', '{stylist,support,manager}', '{11}'),
  ('Book your holiday appointment now', 'Holiday spots fill fast. Post early in November.', 'Story', '{stylist,support,manager}', '{11}');
