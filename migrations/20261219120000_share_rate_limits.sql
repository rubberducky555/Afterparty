-- Server-only fixed-window rate limits for public endpoints (e.g. GET /api/share/[token]).
-- Buckets store hashed keys (never raw IPs or raw share tokens).

create table public.rate_limits (
  bucket text primary key,
  window_start timestamptz not null,
  hits int not null default 0
);

alter table public.rate_limits enable row level security; -- no grants, no policies: server only

-- Atomically increment and check whether the request is within `p_max_hits` per `p_window_sec`.
create function public.check_rate_limit(p_bucket text, p_max_hits int, p_window_sec int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(1, p_window_sec));
  v_hits int;
begin
  insert into public.rate_limits (bucket, window_start, hits)
  values (p_bucket, v_now, 1)
  on conflict (bucket) do update
    set window_start = case
      when public.rate_limits.window_start + v_window <= v_now then v_now
      else public.rate_limits.window_start
    end,
    hits = case
      when public.rate_limits.window_start + v_window <= v_now then 1
      else public.rate_limits.hits + 1
    end
  returning hits into v_hits;

  return v_hits <= p_max_hits;
end;
$$;

revoke all on function public.check_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, int, int) to service_role;
