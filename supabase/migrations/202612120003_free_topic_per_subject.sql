drop index if exists public.topics_one_free_topic_per_field;

create unique index if not exists topics_one_free_root_topic_per_field
  on public.topics (field_id)
  where is_free and parent_id is null;

create unique index if not exists topics_one_free_topic_per_subject
  on public.topics (field_id, parent_id)
  where is_free and parent_id is not null;
