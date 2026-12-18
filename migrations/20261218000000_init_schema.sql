-- init schema: SPEC §6 tables, grants and RLS.
-- User ids are `text` because auth.uid() returns text (backend-rls.md, backend-data.md).
-- Writes to everything except `profiles` go through route handlers with service_role.

-- ---------------------------------------------------------------- tables

create table public.profiles (            -- one row per user; private to its owner
  id text primary key default auth.uid()
     references auth."user"(id) on delete cascade,
  name text, email text, phone text,
  home_label text, home_lat double precision, home_lng double precision,
  emergency_name text, emergency_phone text,
  consent_location boolean not null default false,
  consent_emergency boolean not null default false,
  safety_mode boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  venue_label text, venue_lat double precision, venue_lng double precision, venue_station text,
  venue_area text,                        -- 6-char geohash (~1 km), for the crowd pulse
  night_date date, night_start timestamptz,
  created_by text not null,
  status text not null default 'planning' check (status in ('planning','live','done')),
  allow_member_invites boolean not null default true,
  created_at timestamptz not null default now()
);
create index groups_venue_area_night_idx on public.groups (venue_area, night_date);

create table public.members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id text not null,
  name text,
  invited_by text, invite_depth int not null default 0,   -- 0 creator, 1 friend, 2 friend of friend
  role text not null default 'passenger' check (role in ('driver','passenger')), seats int,
  route jsonb, leave_by timestamptz, expected_home timestamptz, deadline timestamptz,
  buddy_id text, ride_id uuid,
  status text not null default 'out' check (status in ('out','on_the_way','late','reached','escalated')),
  last_lat double precision, last_lng double precision, last_location_at timestamptz,
  cab jsonb,                              -- { plate, driverName, at }
  reached_at timestamptz,
  escalation_step int not null default 0, next_action_at timestamptz,   -- §8.4
  share_token text,
  primary key (group_id, user_id)
);
create index members_user_id_idx on public.members (user_id);

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  type text check (type in ('car','cab')), driver_id text,
  passenger_ids text[], drop_order text[], eta_by_member jsonb, fare_per_head numeric
);
create index rides_group_id_idx on public.rides (group_id);

create table public.group_events (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  type text not null,                     -- nudge, buddy_alert, group_alert, emergency_sms, emergency_call, reached, late, sos, vouch, cab, need_ride, sms_failed
  member_id text, at timestamptz not null default now(), detail text
);
create index group_events_group_at_idx on public.group_events (group_id, at desc);

create table public.invites (
  token text primary key,
  group_id uuid references public.groups(id) on delete cascade,
  inviter_id text, depth int, active boolean default true
);

create table public.shares (
  token text primary key,
  group_id uuid references public.groups(id) on delete cascade,
  user_id text, expires_at timestamptz, active boolean default true
);

create table public.bedrock_usage (
  day date primary key,
  calls int not null default 0,
  est_usd numeric not null default 0
);

-- ---------------------------------------------------------------- RLS on everywhere

alter table public.profiles      enable row level security;
alter table public.groups        enable row level security;
alter table public.members       enable row level security;
alter table public.rides         enable row level security;
alter table public.group_events  enable row level security;
alter table public.invites       enable row level security;   -- no grants, no policies: server only
alter table public.shares        enable row level security;   -- no grants, no policies: server only
alter table public.bedrock_usage enable row level security;   -- no grants, no policies: server only

-- ---------------------------------------------------------------- profiles: own row only

create policy "profiles_select_own" on public.profiles for select
  to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert
  to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update
  to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

grant select on public.profiles to authenticated;
grant insert (id, name, email, phone, home_label, home_lat, home_lng,
              emergency_name, emergency_phone, consent_location, consent_emergency, safety_mode)
  on public.profiles to authenticated;
grant update (name, email, phone, home_label, home_lat, home_lng,
              emergency_name, emergency_phone, consent_location, consent_emergency, safety_mode)
  on public.profiles to authenticated;

-- ---------------------------------------------------------------- group data: members read, nobody writes
-- A policy on members that reads members recurses, so the caller's groups come from a
-- security definer function in a private schema (backend-rls.md, "Members who see each other").

create schema private;
create function private.my_group_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select group_id from public.members where user_id = (select auth.uid()) $$;
grant usage on schema private to authenticated;
grant execute on function private.my_group_ids() to authenticated;

create policy "groups_select_member" on public.groups for select
  to authenticated using (id in (select private.my_group_ids()));
create policy "members_select_member" on public.members for select
  to authenticated using (group_id in (select private.my_group_ids()));
create policy "rides_select_member" on public.rides for select
  to authenticated using (group_id in (select private.my_group_ids()));
create policy "group_events_select_member" on public.group_events for select
  to authenticated using (group_id in (select private.my_group_ids()));

grant select on public.groups, public.members, public.rides, public.group_events to authenticated;
