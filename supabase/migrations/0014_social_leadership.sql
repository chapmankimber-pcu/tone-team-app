-- Applied from the app (Social settings > "Load leadership ideas" button), not the SQL editor.
-- Don't run this file too, or the ideas will be doubled.
-- Kimber 2026-11-29: managers' post ideas should be leadership focused.
-- 1) Stylist / front desk ideas no longer show to managers.
update social_ideas set roles = array_remove(roles, 'manager')
where 'manager' = any(roles) and array_length(roles, 1) > 1;

-- Drop the 3 starter manager ideas; the set below replaces them.
delete from social_ideas where roles = '{manager}' and idea in ('Why I started Tone', 'We''re hiring / grow with us', 'Team win of the week');

-- 2) Leadership ideas for managers (written from Tone's mission, vision, values and Bloom).
insert into social_ideas (idea, how, kind, roles, months) values
  ('Why I started Tone', 'The short story behind the mission: every woman leaving knowing she is beautiful, inside and out.', 'Post', '{manager}', null),
  ('What leadership looks like on a Tuesday', 'A day-in-the-life of running a salon: the parts guests never see.', 'Reel', '{manager}', null),
  ('A lesson I learned the hard way', 'One mistake from growing the business and what you do differently now.', 'Post', '{manager}', null),
  ('How we grow stylists at Tone', 'Training, mentors, test-outs: what a career path here looks like.', 'Post', '{manager}', null),
  ('We''re hiring: who thrives here', 'Describe the person who fits Tone (Do your best, Serve others, Be extra), not just the job.', 'Post', '{manager}', null),
  ('Team win of the week', 'Celebrate a goal hit, a class passed, or a great review. Tag the stylist.', 'Story', '{manager}', null),
  ('Spotlight a team member', 'One stylist, one photo, why you''re proud of them.', 'Post', '{manager}', null),
  ('Our core values, one at a time', 'Pick one value and show what it looks like in the salon this week.', 'Reel', '{manager}', null),
  ('Behind the scenes: team training day', 'Clips of the team learning together. Leaders invest in their people.', 'Reel', '{manager}', null),
  ('A book, podcast or quote shaping how I lead', 'Only share a quote if you know who really said it.', 'Story', '{manager}', null),
  ('The standard we hold', 'One detail you insist on and why it matters to the guest (Be extra).', 'Post', '{manager}', null),
  ('Ask the owner anything', 'Question sticker for future stylists, guests or other salon owners.', 'Story', '{manager}', null),
  ('Advice for stylists thinking about their next step', 'What you''d tell your younger self about building a career behind the chair.', 'Reel', '{manager}', null),
  ('Elevating Central Indiana', 'What our vision means for our community and the careers of salon professionals.', 'Post', '{manager}', null),
  ('Gratitude post for the team', 'Name what each person brings. Gratitude is in our mission.', 'Post', '{manager}', null),
  ('Culture over ego', 'How we keep a collaborative, no-ego salon and why guests can feel it.', 'Reel', '{manager}', null),
  ('A goal I''m chasing this year', 'Share your own goal publicly. Leaders go first.', 'Story', '{manager}', null),
  ('Planning the year ahead', 'A peek at how you set goals for the team (no private numbers).', 'Story', '{manager}', '{12,1}'),
  ('2027 word of the year: Bloom', 'Why you chose Bloom for the team and what you hope it means for each of them.', 'Post', '{manager}', '{12,1}'),
  ('Year in review: what this team built', 'Carousel of team moments, milestones and growth from this year.', 'Post', '{manager}', '{12}'),
  ('Thank-you to our guests from leadership', 'A personal holiday thank-you from the owner.', 'Reel', '{manager}', '{12}'),
  ('Train the Team kickoff', 'Behind the scenes of the February team training.', 'Story', '{manager}', '{2}'),
  ('Growth season: what we''re planting this spring', 'A Bloom tie-in: new education, new services, new goals.', 'Post', '{manager}', '{3,4,5}'),
  ('Mid-year check-in', 'How the team is tracking toward the year''s goals, in big-picture terms.', 'Story', '{manager}', '{6,7}'),
  ('Salon anniversary reflection', 'What Tone has become since 2020 and who made it happen.', 'Post', '{manager}', null);
