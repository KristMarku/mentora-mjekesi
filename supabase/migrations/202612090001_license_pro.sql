create schema if not exists private;
grant usage on schema private to anon, authenticated;

create table if not exists public.fields (
  id text primary key,
  title text not null,
  sort_order integer not null default 0
);

create table if not exists public.topics (
  id text primary key,
  field_id text not null references public.fields(id) on delete cascade,
  title text not null,
  sort_order integer not null default 0,
  is_free boolean not null default false
);

create unique index if not exists topics_one_free_topic_per_field
  on public.topics (field_id) where is_free;

create table if not exists public.questions (
  id text primary key,
  field_id text not null references public.fields(id) on delete cascade,
  topic_id text not null references public.topics(id) on delete cascade,
  prompt text not null,
  choices jsonb not null,
  image text,
  image_alt text,
  sort_order integer not null default 0,
  is_trial boolean not null default false
);

create index if not exists questions_field_topic_idx
  on public.questions (field_id, topic_id, sort_order);

create table if not exists public.question_keys (
  question_id text primary key references public.questions(id) on delete cascade,
  correct_index integer not null check (correct_index >= 0),
  explanation text
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.user_field_access (
  user_id uuid not null references auth.users(id) on delete cascade,
  field_id text not null references public.fields(id) on delete cascade,
  granted_by uuid references auth.users(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, field_id)
);

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_license_pro on auth.users;
create trigger on_auth_user_created_license_pro
  after insert on auth.users
  for each row execute procedure private.handle_new_user();

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_admin
  );
$$;

create or replace function private.can_access_question(question_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.questions q
    join public.topics t on t.id = q.topic_id
    where q.id = question_id
      and (
        q.is_trial
        or (
          t.sort_order = (
            select min(first_topic.sort_order)
            from public.topics first_topic
            where first_topic.field_id = q.field_id
          )
        )
        or (
          (select auth.uid()) is not null
          and (
            private.is_admin()
            or t.is_free
            or exists (
              select 1 from public.user_field_access a
              where a.user_id = (select auth.uid()) and a.field_id = q.field_id
            )
          )
        )
      )
  );
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;
revoke all on function private.can_access_question(text) from public, anon, authenticated;
grant execute on function private.can_access_question(text) to anon, authenticated;

alter table public.fields enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.question_keys enable row level security;
alter table public.profiles enable row level security;
alter table public.user_field_access enable row level security;

drop policy if exists fields_read on public.fields;
create policy fields_read on public.fields for select to anon, authenticated using (true);

drop policy if exists topics_read on public.topics;
create policy topics_read on public.topics for select to anon, authenticated using (true);

drop policy if exists questions_read_if_entitled on public.questions;
create policy questions_read_if_entitled on public.questions
  for select to anon, authenticated
  using (private.can_access_question(id));

drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.is_admin());

drop policy if exists field_access_read_self_or_admin on public.user_field_access;
create policy field_access_read_self_or_admin on public.user_field_access
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());

drop policy if exists field_access_insert_admin on public.user_field_access;
create policy field_access_insert_admin on public.user_field_access
  for insert to authenticated with check (private.is_admin());

drop policy if exists field_access_delete_admin on public.user_field_access;
create policy field_access_delete_admin on public.user_field_access
  for delete to authenticated using (private.is_admin());

grant select on public.fields, public.topics, public.questions to anon, authenticated;
grant select on public.profiles, public.user_field_access to authenticated;
grant insert, delete on public.user_field_access to authenticated;
revoke all on public.question_keys from public, anon, authenticated;

create or replace function public.get_quiz_questions(
  requested_field text,
  requested_mode text,
  requested_topic text default null
)
returns table (
  id text,
  topic_id text,
  prompt text,
  choices jsonb,
  image text,
  image_alt text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if requested_mode not in ('trial', 'chapter', 'exam') then
    raise exception 'Unknown quiz mode';
  end if;

  if requested_mode = 'chapter' and not exists (
      select 1 from public.topics t
      where t.id = requested_topic and t.field_id = requested_field
        and (
          (t.sort_order = (
            select min(first_topic.sort_order)
            from public.topics first_topic
            where first_topic.field_id = requested_field
          ))
          or (
            (select auth.uid()) is not null
            and (t.is_free or private.is_admin() or exists (
              select 1 from public.user_field_access a
              where a.user_id = (select auth.uid()) and a.field_id = requested_field
            ))
          )
        )
  ) then
    raise exception 'You do not have access to this chapter';
  end if;

  if requested_mode = 'exam' and not (
    private.is_admin()
    or exists (
      select 1 from public.user_field_access a
      where a.user_id = (select auth.uid()) and a.field_id = requested_field
    )
  ) then
    raise exception 'You do not have access to this field';
  end if;

  return query
    select q.id, q.topic_id, q.prompt, q.choices, q.image, q.image_alt
    from public.questions q
    where q.field_id = requested_field
      and (
        (requested_mode = 'trial' and q.is_trial)
        or (requested_mode = 'chapter' and q.topic_id = requested_topic)
        or (requested_mode = 'exam' and (private.is_admin() or exists (
          select 1 from public.user_field_access a
          where a.user_id = (select auth.uid()) and a.field_id = requested_field
        )))
      )
    order by case when requested_mode in ('chapter', 'trial') then q.sort_order end,
             case when requested_mode = 'exam' then random() end,
             q.id
    limit case when requested_mode in ('trial', 'exam') then 50 end;
end;
$$;

drop function if exists public.submit_quiz_answer(text, integer);

create function public.submit_quiz_answer(
  requested_question text,
  submitted_index integer
)
returns table (is_correct boolean, correct_index integer, explanation text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  expected_index integer;
  answer_explanation text;
begin
  if not private.can_access_question(requested_question) then
    raise exception 'You do not have access to this question';
  end if;

  select k.correct_index, k.explanation
    into expected_index, answer_explanation
  from public.question_keys k
  where k.question_id = requested_question;

  if expected_index is null then
    raise exception 'Question answer is unavailable';
  end if;

  return query select submitted_index = expected_index, expected_index, answer_explanation;
end;
$$;

revoke all on function public.get_quiz_questions(text, text, text) from public;
grant execute on function public.get_quiz_questions(text, text, text) to anon, authenticated;
revoke all on function public.submit_quiz_answer(text, integer) from public;
grant execute on function public.submit_quiz_answer(text, integer) to anon, authenticated;
