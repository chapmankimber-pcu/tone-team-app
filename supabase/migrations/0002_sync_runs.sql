-- One row per sync run, so we can see when data last came in and why a run failed.
create table sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  step text,                 -- last step reached
  ok boolean,
  detail text                -- counts on success, error message on failure (never guest data)
);
alter table sync_runs enable row level security;
create policy "managers read sync runs" on sync_runs for select using (is_manager());
