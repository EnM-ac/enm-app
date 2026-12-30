-- K4. 학생 숙제 목록과 제출. F1·S2·K2 뒤에 적용한다. 표는 바꾸지 않고 함수와 저장소 규칙만 더한다.
-- 기존 study 함수와 study-work 규칙은 이메일 계정만 받으므로, 학생 코드로 들어온 기기용을 따로 둔다.
begin;
set local lock_timeout = '5s';

-- 사진 경로: 올린 계정/숙제/사진.jpg
create function private.family_photo_allowed(p_name text, p_mode text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  student uuid := private.family_student(me);
  own boolean;
  task private.study_assignments;
  is_open boolean;
begin
  if student is null or p_name is null
    or p_name !~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$' then
    return false;
  end if;
  own := split_part(p_name,'/',1)=me::text;
  select a.* into task from private.study_assignments a join public.enrollments e on e.id=a.enrollment_id
    where a.id::text=split_part(p_name,'/',2) and e.student_id=student;
  if not found then return false; end if;
  -- 코드를 다시 받으면 계정이 바뀐다. 이미 제출한 사진은 새 기기에서도 볼 수 있다.
  if p_mode='view' then return own or p_name=any(task.photos); end if;
  if not own or p_name=any(task.photos) then return false; end if;
  if p_mode='remove' then
    select a.* into task from private.study_assignments a where a.id=task.id for share;
    return not (p_name=any(task.photos));
  end if;
  if p_mode='upload' and task.graded_at is null then
    select e.status='active' and t.active into is_open
      from public.enrollments e join public.staff t on t.id=e.teacher_id where e.id=task.enrollment_id;
    return is_open and (select count(*) from storage.objects o where o.bucket_id='study-work'
      and o.name like me::text||'/'||task.id::text||'/%') < 12;
  end if;
  return false;
end $$;
revoke execute on function private.family_photo_allowed(text,text) from public, anon, authenticated;
grant execute on function private.family_photo_allowed(text,text) to authenticated;
create policy family_work_insert on storage.objects for insert to authenticated
  with check (bucket_id='study-work' and private.family_photo_allowed(name,'upload'));
create policy family_work_view on storage.objects for select to authenticated
  using (bucket_id='study-work' and private.family_photo_allowed(name,'view'));
create policy family_work_remove on storage.objects for delete to authenticated
  using (bucket_id='study-work' and private.family_photo_allowed(name,'remove'));

create function public.family_homework(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  student uuid := private.family_student(me);
  task private.study_assignments;
  kind text;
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
    -- 정답과 채점 결과는 싣지 않는다. 결과는 K5가 따로 보여 준다.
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
  select k.kind into kind from private.office_answer_keys k where k.assignment_id=task.id;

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
    update private.study_assignments set answers=given,submitted_at=clock_timestamp(),revision=revision+1 where id=task.id;
  else
    -- 사진형과 유형이 없는 기존 숙제. 지금은 1장만 받는다.
    photo := payload->>'photo';
    if photo is null or not (photo=any(task.photos) or exists(select 1 from storage.objects o
        where o.bucket_id='study-work' and o.name=photo and o.owner_id=me::text
          and o.name like me::text||'/'||task.id::text||'/%' and o.metadata->>'mimetype'='image/jpeg'
          and (o.metadata->>'size')::bigint between 1 and 4194304)) then
      raise exception '풀이 사진을 다시 올려 주세요.';
    end if;
    update private.study_assignments set photos=array[photo],submitted_at=clock_timestamp(),revision=revision+1 where id=task.id;
  end if;
  -- 제출이 저장된 지점. K5의 자동 채점과 K6의 학부모 알림을 여기에 잇는다.
  return jsonb_build_object('ok',true,'first',task.submitted_at is null);
exception
  when invalid_text_representation or numeric_value_out_of_range then raise exception '요청 형식을 확인해 주세요.';
end $$;
revoke all on function public.family_homework(text,jsonb) from public, anon, authenticated;
grant execute on function public.family_homework(text,jsonb) to authenticated;
commit;
