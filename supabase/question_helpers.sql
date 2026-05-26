alter table questions add column if not exists truco text not null default '';
alter table questions add column if not exists notas text not null default '';

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'questions' and column_name = 'memory_lock'
  ) then
    execute 'update questions set truco = coalesce(nullif(truco, ''''), memory_lock, '''') where coalesce(truco, '''') = ''''';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'questions' and column_name = 'hint'
  ) then
    execute 'update questions set truco = coalesce(nullif(truco, ''''), hint, '''') where coalesce(truco, '''') = ''''';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'questions' and column_name = 'notes'
  ) then
    execute 'update questions set notas = coalesce(nullif(notas, ''''), notes, '''') where coalesce(notas, '''') = ''''';
  end if;
end $$;

create or replace function import_question_helpers(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  row_id bigint;
  row_subject_id int;
  row_statement text;
  row_truco text;
  row_notas text;
  matched_id bigint;
  by_id int := 0;
  by_fallback int := 0;
  unmatched int := 0;
  updated int := 0;
begin
  for item in select * from jsonb_array_elements(payload)
  loop
    row_id := case
      when coalesce(item->>'id', '') ~ '^\d+$' then (item->>'id')::bigint
      else null
    end;
    row_subject_id := case
      when coalesce(item->>'subject_id', '') ~ '^\d+$' then (item->>'subject_id')::int
      else null
    end;
    row_statement := coalesce(item->>'statement', '');
    row_truco := coalesce(item->>'truco', '');
    row_notas := coalesce(item->>'notas', '');
    matched_id := null;

    if row_id is not null then
      update questions
      set truco = row_truco,
          notas = row_notas
      where id = row_id
      returning id into matched_id;

      if matched_id is not null then
        by_id := by_id + 1;
        updated := updated + 1;
      end if;
    end if;

    if matched_id is null and row_subject_id is not null and btrim(row_statement) <> '' then
      select id into matched_id
      from questions
      where subject_id = row_subject_id
        and lower(regexp_replace(btrim(statement), '\s+', ' ', 'g')) =
            lower(regexp_replace(btrim(row_statement), '\s+', ' ', 'g'))
      order by id
      limit 1;

      if matched_id is not null then
        update questions
        set truco = row_truco,
            notas = row_notas
        where id = matched_id;

        by_fallback := by_fallback + 1;
        updated := updated + 1;
      end if;
    end if;

    if matched_id is null then
      unmatched := unmatched + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'received', jsonb_array_length(payload),
    'updated', updated,
    'matchedById', by_id,
    'matchedByFallback', by_fallback,
    'unmatched', unmatched
  );
end;
$$;
