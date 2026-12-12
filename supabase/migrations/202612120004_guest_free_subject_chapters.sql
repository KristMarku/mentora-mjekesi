drop index if exists public.topics_one_free_topic_per_field;

create unique index if not exists topics_one_free_root_topic_per_field
  on public.topics (field_id)
  where is_free and parent_id is null;

create unique index if not exists topics_one_free_topic_per_subject
  on public.topics (field_id, parent_id)
  where is_free and parent_id is not null;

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
        or t.is_free
        or (
          (select auth.uid()) is not null
          and (
            private.is_admin()
            or exists (
              select 1 from public.user_field_access a
              where a.user_id = (select auth.uid())
                and a.field_id = q.field_id
                and (a.expires_at is null or a.expires_at > now())
            )
          )
        )
      )
  );
$$;

revoke all on function private.can_access_question(text) from public, anon, authenticated;
grant execute on function private.can_access_question(text) to anon, authenticated;

drop function if exists public.get_quiz_questions(text, text, text, text);

create function public.get_quiz_questions(
  requested_field text,
  requested_mode text,
  requested_topic text default null,
  requested_subject text default null
)
returns table (
  id text,
  topic_id text,
  prompt text,
  choices jsonb,
  image text,
  image_alt text,
  points smallint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  extreme_count integer;
  middle_count integer;
begin
  if requested_mode not in ('trial', 'chapter', 'exam') then
    raise exception 'Unknown quiz mode';
  end if;

  if requested_mode <> 'exam' and requested_subject is not null then
    raise exception 'A subject can only be selected for an exam';
  end if;

  if requested_subject is not null and not exists (
    select 1 from public.topics subject
    where subject.id = requested_subject
      and subject.field_id = requested_field
      and exists (
        select 1 from public.topics child
        where child.parent_id = subject.id and child.field_id = requested_field
      )
  ) then
    raise exception 'Unknown exam subject';
  end if;

  if requested_field = 'specializimi' and requested_mode = 'exam' and requested_subject is not null then
    raise exception 'The specialization simulation draws from both funds';
  end if;

  if requested_mode = 'chapter' and not exists (
    select 1 from public.topics t
    where t.id = requested_topic
      and t.field_id = requested_field
      and (
        t.is_free
        or (
          (select auth.uid()) is not null
          and (
            private.is_admin()
            or exists (
              select 1 from public.user_field_access a
              where a.user_id = (select auth.uid())
                and a.field_id = requested_field
                and (a.expires_at is null or a.expires_at > now())
            )
          )
        )
      )
  ) then
    raise exception 'You do not have access to this chapter';
  end if;

  if requested_mode = 'exam' and not (
    private.is_admin()
    or exists (
      select 1 from public.user_field_access a
      where a.user_id = (select auth.uid())
        and a.field_id = requested_field
        and (a.expires_at is null or a.expires_at > now())
    )
  ) then
    raise exception 'You do not have access to this field';
  end if;

  if requested_mode = 'exam' and requested_field = 'specializimi' then
    extreme_count := floor(random() * 16)::integer + 5;
    middle_count := 50 - (2 * extreme_count);

    return query
      with candidates as (
        select q.id, q.topic_id, q.prompt, q.choices, q.image, q.image_alt, q.points,
          row_number() over (partition by q.points order by random()) as point_rank
        from public.questions q
        where q.field_id = requested_field
      )
      select c.id, c.topic_id, c.prompt, c.choices, c.image, c.image_alt, c.points
      from candidates c
      where (c.points = 1 and c.point_rank <= extreme_count)
         or (c.points = 2 and c.point_rank <= middle_count)
         or (c.points = 3 and c.point_rank <= extreme_count)
      order by random();
    return;
  end if;

  return query
    select q.id, q.topic_id, q.prompt, q.choices, q.image, q.image_alt, q.points
    from public.questions q
    where q.field_id = requested_field
      and (
        (requested_mode = 'trial' and q.is_trial)
        or (requested_mode = 'chapter' and q.topic_id = requested_topic)
        or (
          requested_mode = 'exam'
          and (
            requested_subject is null
            or exists (
              select 1 from public.topics leaf
              where leaf.id = q.topic_id
                and leaf.parent_id = requested_subject
                and leaf.field_id = requested_field
            )
          )
        )
      )
    order by case when requested_mode in ('chapter', 'trial') then q.sort_order end,
             case when requested_mode = 'exam' then random() end,
             q.id
    limit case when requested_mode in ('trial', 'exam') then 50 end;
end;
$$;

revoke all on function public.get_quiz_questions(text, text, text, text) from public;
grant execute on function public.get_quiz_questions(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
