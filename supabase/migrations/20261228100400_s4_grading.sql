-- S4. Never accept a storage path, staff ID, student ID or enrollment ID from
-- the caller. The current assignment revision pins the submission being viewed.
begin;

-- K5 may reuse this helper only after checking the submission and enrollment.
-- Whitespace inside an answer remains significant. Missing answers are wrong.
create function private.office_wrong_numbers(sheet jsonb, submitted jsonb)
returns integer[] language sql immutable set search_path = '' as $$
  select array(
    select (item->>'no')::integer
    from jsonb_array_elements(sheet->'items') item
    where not exists (
      select 1 from jsonb_array_elements_text(
        case when item->>'type'='choice' then jsonb_build_array(item->'answer') else item->'answer' end
      ) accepted(value)
      where lower(regexp_replace(accepted.value,'^[[:space:]]+|[[:space:]]+$','','g'))
          = lower(regexp_replace(submitted->>(item->>'no'),'^[[:space:]]+|[[:space:]]+$','','g'))
    ) order by (item->>'no')::integer
  )
$$;
revoke execute on function private.office_wrong_numbers(jsonb,jsonb) from public, anon, authenticated;

create function public.office_grading(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor public.staff := private.office_actor();
  task private.study_assignments;
  key_row private.office_answer_keys;
  incorrect integer[];
  note text;
  slot integer;
  object_path text;
begin
  if action is null or action not in ('photo','compare','grade')
    or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text) > 30000 then
    raise exception '채점 요청을 확인해 주세요.';
  end if;
  select h.* into task from private.study_assignments h
    join public.enrollments e on e.id=h.enrollment_id
    join public.students s on s.id=e.student_id
    join public.staff t on t.id=e.teacher_id
    where h.id=(payload->>'id')::uuid and h.submitted_at is not null and private.office_can(e,actor)
      and (action='photo' or (e.status='active' and s.status='active' and t.active and e.subject=any(t.subjects)))
    for update of h for share of e,s,t;
  if not found then raise exception '담당 과목과 제출 상태를 확인해 주세요.'; end if;
  if (payload->'revision') is distinct from to_jsonb(task.revision) then
    raise exception '새 답안 또는 채점 결과가 있어요. 새로고침하고 확인해 주세요.';
  end if;

  if action='photo' then
    slot := (payload->>'index')::integer;
    if slot is null or slot < 0 or slot >= cardinality(task.photos) then
      raise exception '사진이 없어요.';
    end if;
    object_path := task.photos[slot+1];
    if split_part(object_path,'/',2) is distinct from task.id::text
       or private.study_photo_allowed(object_path,'view') is not true then
      raise exception '제출된 사진을 확인할 수 없어요.';
    end if;
    return jsonb_build_object('path',object_path);
  end if;

  if action='compare' then
    -- Suggestions only. In particular, photo submissions are never auto-graded.
    select * into key_row from private.office_answer_keys where assignment_id=task.id;
    if not found or key_row.kind not in ('choice','short','mixed') then
      raise exception '정답지가 없는 숙제는 직접 채점해 주세요.';
    end if;
    incorrect := private.office_wrong_numbers(key_row.answer_key,task.answers);
    return jsonb_build_object('wrong',incorrect);
  end if;

  if jsonb_typeof(payload->'wrong') is distinct from 'array'
     or jsonb_typeof(payload->'feedback') is distinct from 'string'
     or length(payload->>'feedback') > 3000 then
    raise exception '오답 번호와 코멘트를 확인해 주세요.';
  end if;
  incorrect := private.study_numbers(payload->'wrong');
  if not (incorrect <@ task.problems) then raise exception '출제한 문제만 오답으로 표시해 주세요.'; end if;
  note := btrim(payload->>'feedback');
  if note !~ '[^[:space:]]' then note := ''; end if;
  update private.study_assignments set wrong=incorrect,feedback=note,
    graded_at=clock_timestamp(),revision=revision+1 where id=task.id;
  -- Save a changed comment once in the F1 timeline. Regrading with the same
  -- feedback leaves the timeline intact. K6 can notify after the transaction.
  if note <> '' and note is distinct from task.feedback then
    insert into private.study_comments (enrollment_id,assignment_id,author_id,body)
      values (task.enrollment_id,task.id,actor.id,note);
  end if;
  return jsonb_build_object('ok',true);
end $$;
revoke execute on function public.office_grading(text,jsonb) from public, anon;
grant execute on function public.office_grading(text,jsonb) to authenticated;

commit;
