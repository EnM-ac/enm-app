-- S2. study('load') serializes all assignment columns for students, so answer
-- keys must never be columns of study_assignments or placed in answers.
begin;

create table private.office_answer_keys (
  assignment_id uuid primary key references private.study_assignments(id) on delete cascade,
  kind text not null check (kind in ('photo','choice','short','mixed')),
  answer_key jsonb,
  author_id uuid not null references public.staff(id),
  check ((kind = 'photo' and answer_key is null) or
         (kind <> 'photo' and answer_key is not null and jsonb_typeof(answer_key) = 'object'))
);
alter table private.office_answer_keys enable row level security;
revoke all on private.office_answer_keys from public, anon, authenticated;
create policy deny_direct_access on private.office_answer_keys
  for all to authenticated using (false) with check (false);

-- The question numbers, types and answers must match one-to-one and in order.
create function private.office_check_key(kind text, questions integer[], sheet jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare
  item jsonb;
  n integer;
begin
  if kind = 'photo' and sheet is null then return; end if;
  if kind is null or kind not in ('short','choice','mixed') or (sheet->'version') is distinct from '1'::jsonb
     or jsonb_typeof(sheet->'items') is distinct from 'array' then
    raise exception '숙제 유형과 정답지 형식을 확인해 주세요.';
  end if;
  if jsonb_array_length(sheet->'items') <> cardinality(questions) then
    raise exception '모든 문제의 정답을 입력해 주세요.';
  end if;
  for n in 1..cardinality(questions) loop
    item := (sheet->'items')->(n - 1);
    if (item->'no') is distinct from to_jsonb(questions[n])
       or coalesce(item->>'type','') not in ('choice','short')
       or (kind <> 'mixed' and item->>'type' is distinct from kind)
       or jsonb_typeof(item->'points') is distinct from 'number'
       or (item->>'points') !~ '^([1-9][0-9]?|100)$' then
      raise exception '각 문항의 번호와 유형, 배점(1~100점)을 확인해 주세요.';
    end if;
    if item->>'type' = 'choice' then
      if jsonb_typeof(item->'answer') is distinct from 'string' or item->>'answer' !~ '^[1-9]$' then
        raise exception '객관식 정답은 1~9 중 하나를 선택해 주세요.';
      end if;
    else
      if jsonb_typeof(item->'answer') is distinct from 'array' then
        raise exception '단답형 정답을 확인해 주세요.';
      end if;
      if jsonb_array_length(item->'answer') not between 1 and 10 or exists (
        select 1 from jsonb_array_elements(item->'answer') x
        where jsonb_typeof(x) <> 'string' or length(x#>>'{}') > 500 or x#>>'{}' !~ '[^[:space:]]'
      ) then raise exception '단답형 정답은 각각 500자 이내로 최대 10개까지 입력해 주세요.'; end if;
    end if;
  end loop;
end $$;
revoke execute on function private.office_check_key(text,integer[],jsonb) from public, anon, authenticated;

-- K4 can use this projection after checking enrollment. Never serialize the
-- original item, even if additional instructor-only fields are added in future.
create function private.office_question_meta(sheet jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'no',item->'no','type',item->'type','points',item->'points'
  ) order by ord),'[]'::jsonb)
  from jsonb_array_elements(sheet->'items') with ordinality as q(item,ord)
$$;
revoke execute on function private.office_question_meta(jsonb) from public, anon, authenticated;

create function public.office_homework(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor public.staff := private.office_actor();
  target_ids uuid[];
  target uuid;
  questions integer[];
  due timestamptz;
  kind text := payload->>'kind';
  sheet jsonb := nullif(payload->'answer_key','null'::jsonb);
  created_id uuid;
  assigned integer := 0;
  request_uuid uuid;
  previous private.rpc_requests;
  fingerprint text;
  response jsonb;
begin
  if action = 'list' then
    -- Only the student's own submissions are included. No object paths or keys.
    return coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',h.id,'enrollment_id',h.enrollment_id,'title',h.title,'instructions',h.instructions,
        'due_at',h.due_at,'problems',h.problems,'kind',coalesce(k.kind,'legacy'),
        'items',private.office_question_meta(k.answer_key),
        'created_at',h.created_at,'submitted_at',h.submitted_at,'solution',h.solution,
        'answers',h.answers,'photo_count',cardinality(h.photos),'graded_at',h.graded_at,
        'wrong',h.wrong,'feedback',h.feedback,'revision',h.revision
      ) order by h.due_at desc,h.id)
      from private.study_assignments h join public.enrollments e on e.id=h.enrollment_id
      left join private.office_answer_keys k on k.assignment_id=h.id
      where private.office_can(e,actor)
    ), '[]'::jsonb);
  end if;
  if action is distinct from 'assign' or jsonb_typeof(payload) is distinct from 'object'
    or octet_length(payload::text) > 2000000 or jsonb_typeof(payload->'enrollment_ids') is distinct from 'array'
    or jsonb_typeof(payload->'title') is distinct from 'string' or payload->>'title' !~ '[^[:space:]]'
    or length(payload->>'title') > 120 or jsonb_typeof(payload->'instructions') is distinct from 'string'
    or length(payload->>'instructions') > 3000 then
    raise exception '숙제 제목과 안내 내용을 확인해 주세요.';
  end if;
  if jsonb_array_length(payload->'enrollment_ids') not between 1 and 100 then
    raise exception '한 번에 수강생 1~100명을 선택해 주세요.';
  end if;
  -- Replaying the same form after losing a response must not create more assignments.
  request_uuid := (payload->>'request_id')::uuid;
  if request_uuid is not null then
    perform pg_advisory_xact_lock(hashtextextended(actor.id::text || request_uuid::text,0));
    fingerprint := encode(sha256(convert_to(payload::text,'UTF8')),'hex');
    select * into previous from private.rpc_requests where staff_id=actor.id and id=request_uuid;
    if found then
      if previous.action<>'office.assign' or previous.payload_hash<>fingerprint then
        raise exception '다른 요청에 사용한 번호예요. 새로고침해 주세요.';
      end if;
      return previous.response;
    end if;
  end if;
  target_ids := array(select value::uuid from jsonb_array_elements_text(payload->'enrollment_ids'));
  questions := private.study_numbers(payload->'problems');
  if cardinality(questions) < 1 then raise exception '문제 번호를 한 개 이상 입력해 주세요.'; end if;
  perform private.office_check_key(kind,questions,sheet);
  due := (payload->>'due_at')::timestamptz;
  if due is null or not isfinite(due) or due <= clock_timestamp() then
    raise exception '마감은 현재 시각 이후로 정해 주세요.';
  end if;

  -- Lock active rows in a stable order. A stale class selection, duplicate
  -- enrollment or out-of-scope recipient rolls back the whole batch.
  for target in
    select e.id from public.enrollments e
    join public.students s on s.id=e.student_id
    join public.staff t on t.id=e.teacher_id
    where e.id=any(target_ids) and e.subject=payload->>'subject' and e.status='active'
      and s.status='active' and t.active and e.subject=any(t.subjects) and private.office_can(e,actor)
    order by e.id for share of e,s,t
  loop
    insert into private.study_assignments(enrollment_id,title,instructions,due_at,problems)
      values(target,btrim(payload->>'title'),btrim(payload->>'instructions'),due,questions)
      returning id into created_id;
    insert into private.office_answer_keys(assignment_id,kind,answer_key,author_id)
      values(created_id,kind,sheet,actor.id);
    assigned := assigned + 1;
  end loop;
  if assigned <> cardinality(target_ids) then
    raise exception '수강 상태나 담당 과목이 바뀌었어요. 새로고침한 후 대상을 다시 선택해 주세요.';
  end if;
  response := jsonb_build_object('count',assigned);
  if request_uuid is not null then
    insert into private.rpc_requests(id,staff_id,action,payload_hash,response)
      values(request_uuid,actor.id,'office.assign',fingerprint,response);
  end if;
  return response;
end $$;
revoke execute on function public.office_homework(text,jsonb) from public, anon;
grant execute on function public.office_homework(text,jsonb) to authenticated;

commit;
