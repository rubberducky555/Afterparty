-- Silent SOS: opt-in profile flag (off by default) and RLS-enforced sender event hiding.
-- Hold-to-SOS events are visible to other group members, never to the sender.

alter table public.profiles
  add column if not exists silent_sos_enabled boolean not null default false;

alter table public.demo_profiles
  add column if not exists silent_sos_enabled boolean not null default false;

grant insert (silent_sos_enabled) on public.profiles to authenticated;
grant update (silent_sos_enabled) on public.profiles to authenticated;

alter table public.group_events
  add column if not exists hide_from_member boolean not null default false;

drop policy if exists "group_events_select_member" on public.group_events;
create policy "group_events_select_member" on public.group_events for select
  to authenticated using (
    group_id in (select private.my_group_ids())
    and (not hide_from_member or member_id is distinct from (select auth.uid()))
  );
