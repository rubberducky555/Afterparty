-- Extend public.rides with offer details (seats, departure time, area, total fare, rounded fare shares, creator).
-- Existing RLS policy (rides_select_member) and SELECT grant on public.rides already cover these columns.

alter table public.rides
  add column seats int not null default 3 check (seats >= 1 and seats <= 8),
  add column depart_at timestamptz,
  add column area text,
  add column total_fare numeric check (total_fare is null or total_fare >= 0),
  add column fare_shares jsonb,
  add column created_by text;
