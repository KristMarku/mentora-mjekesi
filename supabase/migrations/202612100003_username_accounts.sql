alter table public.profiles
  add column if not exists username text;

with source_names as (
  select
    id,
    coalesce(nullif(lower(regexp_replace(split_part(coalesce(email, ''), '@', 1), '[^a-zA-Z0-9_.-]', '', 'g')), ''), 'user') as base_name,
    count(*) over (
      partition by coalesce(nullif(lower(regexp_replace(split_part(coalesce(email, ''), '@', 1), '[^a-zA-Z0-9_.-]', '', 'g')), ''), 'user')
    ) as name_count
  from public.profiles
  where username is null
)
update public.profiles p
set username = case
  when source_names.name_count = 1 then source_names.base_name
  else left(source_names.base_name, 22) || '_' || left(source_names.id::text, 8)
end
from source_names
where p.id = source_names.id;

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username))
  where username is not null;
