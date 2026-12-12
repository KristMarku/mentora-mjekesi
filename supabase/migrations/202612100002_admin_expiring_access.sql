alter table public.user_field_access
  add column if not exists expires_at timestamptz;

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
        or t.sort_order = (
          select min(first_topic.sort_order)
          from public.topics first_topic
          where first_topic.field_id = q.field_id
        )
        or (
          (select auth.uid()) is not null
          and (
            private.is_admin()
            or t.is_free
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

create or replace function public.get_quiz_questions(
  requested_field text,
  requested_mode text,
  requested_topic text default null
)
returns table (id text, topic_id text, prompt text, choices jsonb, image text, image_alt text)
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
        t.sort_order = (
          select min(first_topic.sort_order)
          from public.topics first_topic
          where first_topic.field_id = requested_field
        )
        or (
          (select auth.uid()) is not null
          and (t.is_free or private.is_admin() or exists (
            select 1 from public.user_field_access a
            where a.user_id = (select auth.uid()) and a.field_id = requested_field
              and (a.expires_at is null or a.expires_at > now())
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
        and (a.expires_at is null or a.expires_at > now())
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
            and (a.expires_at is null or a.expires_at > now())
        )))
      )
    order by case when requested_mode in ('chapter', 'trial') then q.sort_order end,
             case when requested_mode = 'exam' then random() end,
             q.id
    limit case when requested_mode in ('trial', 'exam') then 50 end;
end;
$$;

revoke all on function public.get_quiz_questions(text, text, text) from public;
grant execute on function public.get_quiz_questions(text, text, text) to anon, authenticated;
revoke all on function private.can_access_question(text) from public, anon, authenticated;
grant execute on function private.can_access_question(text) to anon, authenticated;
