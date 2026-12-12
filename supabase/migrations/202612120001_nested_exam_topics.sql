alter table public.topics
  add column if not exists parent_id text references public.topics(id) on delete cascade;

create index if not exists topics_parent_sort_idx
  on public.topics (parent_id, sort_order);

alter table public.quiz_attempts
  add column if not exists subject_id text references public.topics(id) on delete set null;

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

drop function if exists public.get_quiz_questions(text, text, text);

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

  if requested_mode <> 'exam' and requested_subject is not null then
    raise exception 'A subject can only be selected for an exam';
  end if;

  if requested_subject is not null and not exists (
    select 1
    from public.topics subject
    where subject.id = requested_subject
      and subject.field_id = requested_field
      and exists (
        select 1 from public.topics child
        where child.parent_id = subject.id and child.field_id = requested_field
      )
  ) then
    raise exception 'Unknown exam subject';
  end if;

  if requested_mode = 'chapter' and not exists (
    select 1 from public.topics t
    where t.id = requested_topic
      and t.field_id = requested_field
      and (select auth.uid()) is not null
      and (
        private.is_admin()
        or t.is_free
        or exists (
          select 1 from public.user_field_access a
          where a.user_id = (select auth.uid())
            and a.field_id = requested_field
            and (a.expires_at is null or a.expires_at > now())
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

  return query
    select q.id, q.topic_id, q.prompt, q.choices, q.image, q.image_alt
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

drop function if exists public.save_exam_quiz_attempt(text, jsonb);
drop function if exists public.save_exam_quiz_attempt(text, jsonb, text);

create function public.save_exam_quiz_attempt(
  requested_field text,
  submitted_answers jsonb,
  requested_subject text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  answer_item jsonb;
  v_question_id text;
  selected_index integer;
  expected_index integer;
  choice_count integer;
  correct_count integer := 0;
  unique_question_count integer;
  saved_attempt_id uuid;
begin
  if current_user_id is null then
    raise exception 'Sign in is required to save a quiz result';
  end if;

  if not (
    private.is_admin()
    or exists (
      select 1 from public.user_field_access a
      where a.user_id = current_user_id
        and a.field_id = requested_field
        and (a.expires_at is null or a.expires_at > now())
    )
  ) then
    raise exception 'You do not have full access to this field';
  end if;

  if jsonb_typeof(submitted_answers) <> 'array'
    or jsonb_array_length(submitted_answers) <> 50 then
    raise exception 'A complete 50 question simulation is required';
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

  select count(distinct item.value ->> 'question_id')
    into unique_question_count
  from jsonb_array_elements(submitted_answers) as item(value);

  if unique_question_count <> 50 then
    raise exception 'Each question must appear only once';
  end if;

  for answer_item in
    select item.value from jsonb_array_elements(submitted_answers) as item(value)
  loop
    v_question_id := answer_item ->> 'question_id';
    if coalesce(answer_item ->> 'selected_index', '') !~ '^[0-9]+$' then
      raise exception 'Invalid answer selection';
    end if;
    selected_index := (answer_item ->> 'selected_index')::integer;

    select k.correct_index, jsonb_array_length(q.choices)
      into expected_index, choice_count
    from public.questions q
    join public.question_keys k on k.question_id = q.id
    where q.id = v_question_id
      and q.field_id = requested_field
      and (
        requested_subject is null
        or exists (
          select 1 from public.topics leaf
          where leaf.id = q.topic_id
            and leaf.parent_id = requested_subject
            and leaf.field_id = requested_field
        )
      );

    if not found or expected_index is null then
      raise exception 'Question is not part of this exam or has no answer key';
    end if;
    if selected_index < 0 or selected_index >= choice_count then
      raise exception 'Selected answer is out of range';
    end if;
    if selected_index = expected_index then
      correct_count := correct_count + 1;
    end if;
  end loop;

  insert into public.quiz_attempts (
    user_id, field_id, subject_id, total_questions, correct_answers
  )
  values (
    current_user_id, requested_field, requested_subject, 50, correct_count
  )
  returning id into saved_attempt_id;

  return saved_attempt_id;
end;
$$;

revoke all on function public.save_exam_quiz_attempt(text, jsonb, text) from public, anon;
grant execute on function public.save_exam_quiz_attempt(text, jsonb, text) to authenticated;

notify pgrst, 'reload schema';
