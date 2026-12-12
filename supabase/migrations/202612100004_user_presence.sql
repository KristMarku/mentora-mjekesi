create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now()
);

alter table public.user_presence enable row level security;

drop policy if exists user_presence_read_admin on public.user_presence;
create policy user_presence_read_admin on public.user_presence
  for select to authenticated
  using (private.is_admin());

grant select on public.user_presence to authenticated;
revoke all on public.user_presence from anon, public;

create or replace function public.heartbeat_presence()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.user_presence (user_id, last_seen)
  values ((select auth.uid()), now())
  on conflict (user_id) do update set last_seen = now();
$$;

revoke all on function public.heartbeat_presence() from public, anon;
grant execute on function public.heartbeat_presence() to authenticated;
