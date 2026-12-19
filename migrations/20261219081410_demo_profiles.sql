-- Profiles for the demo group's fake members (SPEC §10). profiles.id references auth."user"(id),
-- so ids without an account can't have a row there. Server only, like invites and shares.

create table public.demo_profiles (       -- same columns as profiles, plus held_by
  id text primary key,                    -- 'demo-<seat>'
  name text, email text, phone text,
  home_label text, home_lat double precision, home_lng double precision,
  emergency_name text, emergency_phone text,
  consent_location boolean not null default false,
  consent_emergency boolean not null default false,
  safety_mode boolean not null default false,
  created_at timestamptz not null default now(),
  held_by text                            -- the real account in this seat; null = the fake member
);

alter table public.demo_profiles enable row level security;   -- no grants, no policies: server only
