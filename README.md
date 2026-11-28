# Tone Team Hub

Phone-first team app for Tone Salon. Data comes from Phorest (read-only); team entries live in Supabase; hosted on Vercel.

## What's built (step 1: foundation)
- Email-link sign-in. Only people on the team list (the `staff` table) get in.
- Roles: manager, stylist, support, plus a Trainer flag.
- Database for goals, duties, time off, shopping list, fixes, 1:1s, extension orders, announcements, events and quotes, with privacy rules (row level security).
- Nightly Phorest sync (`/api/cron/sync`): per-stylist daily sales (net, excl. tax) and rebook counts (same stylist only). Guest names and contact details are never stored.
- Home: countdown, latest announcement, Bloom quote of the week.

## One-time setup
1. **Supabase**: SQL editor → run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql`, then the team email file you were given separately (emails are kept out of git).
2. **Supabase Auth**: Authentication → URL configuration → set Site URL to the Vercel address and add `<vercel address>/auth/callback` as a redirect URL.
3. **Vercel**: import this repo, then add every variable in `.env.example` under Settings → Environment Variables. `CRON_SECRET` can be any long random string.

## Notes
- Phorest: US host only (`platform-us`). The sales export includes guest PII; it's parsed in memory and only totals are kept.
- Phorest sales history starts 2025-12-09.

Live on Vercel (project tone-team-app). Pushing to `main` deploys automatically.

## Checking the nightly sync

Each run writes a row to `sync_runs` (step reached, ok, and counts or the error).
In Supabase SQL editor: `select * from sync_runs order by id desc limit 5;`

After changing any environment variable in Vercel, redeploy (Deployments › latest › Redeploy, or push a commit). Running deployments keep the old values.
