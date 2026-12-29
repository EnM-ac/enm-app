-- K5. 객관식·단답 자동 채점과 결과 읽기. K4와 S4 뒤에 적용한다. 표는 바꾸지 않는다.
-- 학생 앱에서 낸 답만 바로 채점한다. 기존 study 함수로 낸 숙제와 사진은 선생님이 채점한다.
begin;
set local lock_timeout = '5s';

-- K4 함수에서 답을 저장하는 부분만 바꾼다.
create or replace function public.family_homework(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  student uuid := private.family_student(me);
  task private.study_assignments;
  kind text;
  sheet jsonb;
  given jsonb;
  photo text;
begin
  if action is null or action not in ('list','get','submit') or jsonb_typeof(payload) is distinct from 'object'
      or octet_length(payload::text)>300000 then
    raise exception '요청 형식을 확인해 주세요.';
  end if;
  if student is null then
    if action='list' then return '[]'; end if;
    raise exception '학생 코드로 다시 들어와 주세요.';
  end if;

  if action in ('list','get') then
    -- 정답과 채점 결과는 싣지 않는다. 결과는 family_results가 보여 준다.
    return coalesce((select jsonb_agg(jsonb_build_object(
        'id',a.id,'title',a.title,'subject',e.subject,'due_at',a.due_at,'submitted_at',a.submitted_at,
        'graded',a.graded_at is not null,'kind',coalesce(k.kind,'legacy'),'open',e.status='active' and t.active)
        || case when action='get' then jsonb_build_object('instructions',a.instructions,'problems',a.problems,
          'items',private.office_question_meta(k.answer_key),'answers',a.answers,'photos',a.photos,'revision',a.revision)
          else '{}' end
        order by a.graded_at is not null,a.submitted_at is not null,a.due_at,a.id)
      from private.study_assignments a join public.enrollments e on e.id=a.enrollment_id
      join public.staff t on t.id=e.teacher_id
      left join private.office_answer_keys k on k.assignment_id=a.id
      where e.student_id=student and (action='list' or a.id=(payload->>'id')::uuid)),'[]'::jsonb);
  end if;

  select a.* into task from private.study_assignments a join public.enrollments e on e.id=a.enrollment_id
    where a.id=(payload->>'id')::uuid and e.student_id=student for update of a;
  if not found then raise exception '숙제를 열 수 없어요.'; end if;
  if task.graded_at is not null then raise exception '채점이 끝난 숙제는 다시 제출할 수 없어요.'; end if;
  if payload->'revision' is distinct from to_jsonb(task.revision) then
    raise exception '다른 기기에서 이미 제출했어요. 새로 고친 뒤 확인해 주세요.';
  end if;
  perform 1 from public.enrollments e join public.students s on s.id=e.student_id join public.staff t on t.id=e.teacher_id
    where e.id=task.enrollment_id and e.status='active' and s.status='active' and t.active for share of e,s,t;
  if not found then raise exception '지금 수강 중인 과목의 숙제만 제출할 수 있어요.'; end if;
  select k.kind,k.answer_key into kind,sheet from private.office_answer_keys k where k.assignment_id=task.id;

  if kind in ('choice','short','mixed') then
    given := coalesce(payload->'answers','{}');
    if jsonb_typeof(given)<>'object' then raise exception '답을 다시 확인해 주세요.'; end if;
    if exists(select 1 from jsonb_each(given) a where not (a.key=any(task.problems::text[]))
        or jsonb_typeof(a.value)<>'string' or length(a.value#>>'{}')>500) then
      raise exception '문제 번호와 답 길이(문제당 500자)를 확인해 주세요.';
    end if;
    select coalesce(jsonb_object_agg(a.key,btrim(a.value)),'{}') into given
      from jsonb_each_text(given) a where a.value ~ '[^[:space:]]';
    if given='{}' then raise exception '답을 하나 이상 입력해 주세요.'; end if;
    -- 제출과 채점을 한 번에 저장한다. 비운 문제는 오답이다. 비교 규칙은 운영실의 '정답지와 대조'와 같다.
    update private.study_assignments set answers=given,submitted_at=clock_timestamp(),
      wrong=private.office_wrong_numbers(sheet,given),graded_at=clock_timestamp(),revision=revision+1 where id=task.id;
  else
    -- 사진형과 유형이 없는 기존 숙제는 선생님이 채점한다. 지금은 1장만 받는다.
    photo := payload->>'photo';
    if photo is null or not (photo=any(task.photos) or exists(select 1 from storage.objects o
        where o.bucket_id='study-work' and o.name=photo and o.owner_id=me::text
          and o.name like me::text||'/'||task.id::text||'/%' and o.metadata->>'mimetype'='image/jpeg'
          and (o.metadata->>'size')::bigint between 1 and 4194304)) then
      raise exception '풀이 사진을 다시 올려 주세요.';
    end if;
    update private.study_assignments set photos=array[photo],submitted_at=clock_timestamp(),revision=revision+1 where id=task.id;
  end if;
  -- 제출이 저장된 지점. K6의 학부모 알림을 여기에 잇는다.
  return jsonb_build_object('ok',true,'first',task.submitted_at is null);
exception
  when invalid_text_representation or numeric_value_out_of_range then raise exception '요청 형식을 확인해 주세요.';
end $$;

-- 채점이 끝난 숙제만 보여 준다. 같은 숙제를 아직 내지 않은 친구가 있을 수 있어 정답은 싣지 않는다.
-- 점수는 저장하지 않고 배점과 오답 번호로 계산한다. 선생님이 채점을 고치면 점수도 바뀐다.
create function public.family_results(result uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  is_parent boolean;
  own uuid;
begin
  if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())) then
    raise exception '다시 로그인해 주세요.';
  end if;
  own := private.family_student(me);
  is_parent := own is null and private.study_verified(me);

  return coalesce((select jsonb_agg(x.item order by x.graded_at desc,x.id) from (
    select a.id,a.graded_at,jsonb_build_object('id',a.id,'title',a.title,'subject',e.subject,
        'child',case when is_parent then coalesce(nullif(p.nickname,''),p.code) end,
        'submitted_at',a.submitted_at,'graded_at',a.graded_at,
        'count',cardinality(a.problems),'correct',cardinality(a.problems)-cardinality(a.wrong),
        'earned',s.earned,'total',s.total,'commented',a.feedback ~ '[^[:space:]]')
      || case when result is null then '{}' else jsonb_build_object('problems',a.problems,'wrong',a.wrong,
        'items',private.office_question_meta(k.answer_key),'answers',a.answers,'feedback',a.feedback) end as item
    from private.study_assignments a
    join public.enrollments e on e.id=a.enrollment_id
    join public.students t on t.id=e.student_id
    left join private.student_profiles p on p.student_id=t.id
    left join private.office_answer_keys k on k.assignment_id=a.id
    cross join lateral (
      select sum((q->>'points')::integer) as total,
        sum(case when (q->>'no')::integer=any(a.wrong) then 0 else (q->>'points')::integer end) as earned
      from jsonb_array_elements(k.answer_key->'items') q
    ) s
    where a.graded_at is not null and (result is null or a.id=result)
      and (t.id=own or (is_parent and t.status='active' and private.family_consented(t.id)
        and exists(select 1 from private.guardian_links g where g.student_id=t.id and g.user_id=me)))
    order by a.graded_at desc,a.id limit 100
  ) x),'[]'::jsonb);
end $$;
revoke all on function public.family_results(uuid) from public, anon, authenticated;
grant execute on function public.family_results(uuid) to authenticated;
commit;
