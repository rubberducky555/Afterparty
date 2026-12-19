-- Night Wrapped: opt-in profile flag (off by default) and share token kind separation.
-- Reuses public.shares (128-bit random, SHA-256 hashed, expiring, revocable).

alter table public.profiles
  add column if not exists wrapped_opt_in boolean not null default false;

alter table public.demo_profiles
  add column if not exists wrapped_opt_in boolean not null default false;

grant insert (wrapped_opt_in) on public.profiles to authenticated;
grant update (wrapped_opt_in) on public.profiles to authenticated;

alter table public.shares
  add column if not exists kind text not null default 'emergency'
  check (kind in ('emergency', 'wrapped'));
