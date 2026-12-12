create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  field_id text not null references public.fields(id) on delete cascade,
  total_questions smallint not null default 50 check (total_questions = 50),
  correct_answers smallint not null check (correct_answers between 0 and 50),
  score_points smallint generated always as (correct_answers * 2) stored,
  created_at timestamptz not null default now()
);

create index if not exists quiz_attempts_user_created_idx
  on public.quiz_attempts (user_id, created_at desc);

alter table public.quiz_attempts enable row level security;

drop policy if exists quiz_attempts_read_own on public.quiz_attempts;
create policy quiz_attempts_read_own on public.quiz_attempts
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.quiz_attempts from public, anon, authenticated;
grant select on public.quiz_attempts to authenticated;

create or replace function public.save_exam_quiz_attempt(
  requested_field text,
  submitted_answers jsonb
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
    where q.id = v_question_id and q.field_id = requested_field;

    if not found or expected_index is null then
      raise exception 'Question is not part of this field or has no answer key';
    end if;
    if selected_index < 0 or selected_index >= choice_count then
      raise exception 'Selected answer is out of range';
    end if;
    if selected_index = expected_index then
      correct_count := correct_count + 1;
    end if;
  end loop;

  insert into public.quiz_attempts (user_id, field_id, total_questions, correct_answers)
  values (current_user_id, requested_field, 50, correct_count)
  returning id into saved_attempt_id;

  return saved_attempt_id;
end;
$$;

revoke all on function public.save_exam_quiz_attempt(text, jsonb) from public, anon;
grant execute on function public.save_exam_quiz_attempt(text, jsonb) to authenticated;
