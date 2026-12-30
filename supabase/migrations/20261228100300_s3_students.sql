-- S3. F1 프로필과 기존 운영실 학생·수강을 한 번에 저장한다.
-- K2가 가입을 담당한다. 기존 24시간 연결 코드는 이 경로에서 만들지 않는다.
begin;

create table private.office_parent_invites (
  student_id uuid primary key references private.student_profiles(student_id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  issued_by uuid not null references public.staff(id),
  issued_at timestamptz not null default clock_timestamp()
);
alter table private.office_parent_invites enable row level security;
revoke all on private.office_parent_invites from public, anon, authenticated;
create policy deny_direct_access on private.office_parent_invites
  for all to authenticated using (false) with check (false);

create function public.office_students(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor public.staff := private.office_actor();
  sid uuid;
  eid uuid;
  old_teacher uuid;
  new_teacher uuid;
  moved integer;
  profile private.student_profiles;
  guardian private.guardian_links;
  student_code text := upper(btrim(payload->>'code'));
  class_label text := btrim(payload->>'class_name');
  secret text;
  result jsonb;
begin
  if actor.id is null or actor.role is null or actor.role not in ('owner','ops') then
    raise exception using errcode='42501', message='관리자만 학생과 보호자 연결을 관리할 수 있어요.';
  end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>8192 then
    raise exception '요청 형식을 확인해 주세요.';
  end if;

  if action='guardians' then
    -- 연결 전 대기 행, 계정 식별자와 초대 코드는 노출하지 않는다.
    return coalesce((select jsonb_agg(jsonb_build_object(
      'id',g.id,'student_id',g.student_id,'label',g.label,
      'consented',exists(select 1 from private.guardian_consents c
        where c.student_id=g.student_id and c.guardian_user_id=g.user_id and c.withdrawn_at is null),
      'login_ready',to_regprocedure('public.family(text,jsonb)') is not null
    ) order by g.created_at,g.id)
      from private.guardian_links g where g.user_id is not null),'[]'::jsonb);
  elsif action='register' then
    sid := (payload->>'student_id')::uuid;
    eid := (payload->>'enrollment_id')::uuid;
    if student_code is null or student_code !~ '^S[0-9]{2,4}$'
       or jsonb_typeof(payload->'under_14') is distinct from 'boolean'
       or coalesce(payload->>'subject','') not in ('english','math')
       or nullif(payload->>'teacher_id','') is null
       or jsonb_typeof(payload->'name') is distinct from 'string'
       or jsonb_typeof(payload->'grade') is distinct from 'string'
       or jsonb_typeof(payload->'class_name') is distinct from 'string'
       or length(class_label) not between 1 and 40
       or length(btrim(payload->>'name')) not between 1 and 80
       or length(btrim(payload->>'grade')) not between 1 and 80
       or concat(payload->>'name',payload->>'grade',class_label) ~ '[[:cntrl:]]' then
      raise exception '학생 정보와 과목, 담당 강사를 확인해 주세요.';
    end if;
    if sid is null and eid is not null then raise exception '학생과 수강 정보를 확인해 주세요.'; end if;
    if eid is not null then
      -- 예약·출결과 같은 잠금을 행보다 먼저 잡아, 담당을 바꾸는 사이에 옛 담당으로 새 수업이 잡히지 않게 한다.
      perform pg_advisory_xact_lock(714032601);
      select e.teacher_id into old_teacher from public.enrollments e where e.id=eid;
    end if;
    -- 기존 입력 검증·변경 이력·수정 충돌 처리를 유지한다. 클라이언트가 보낸 임의 필드는 전달하지 않는다.
    result := private.mutate('student.save', jsonb_strip_nulls(jsonb_build_object(
      'id',sid, 'revision',payload->'revision', 'name',btrim(payload->>'name'),
      'grade',btrim(payload->>'grade'), 'mode',payload->>'mode', 'status',payload->>'student_status')));
    sid := (result #>> '{data,id}')::uuid;
    if sid is null then raise exception '학생 등록 결과를 확인할 수 없어요.'; end if;

    select * into profile from private.student_profiles where student_id=sid for update;
    if found and (profile.code<>student_code or profile.class_name<>class_label
        or profile.under_14<>(payload->>'under_14')::boolean
        or result #>> '{data,status}' <> 'active') then
      delete from private.office_parent_invites where student_id=sid;
    end if;

    insert into private.student_profiles(student_id,code,class_name,under_14,created_by)
      values(sid,student_code,class_label,(payload->>'under_14')::boolean,actor.id)
      on conflict(student_id) do update set code=excluded.code,class_name=excluded.class_name,
        under_14=excluded.under_14;

    result := private.mutate('enrollment.save', jsonb_strip_nulls(jsonb_build_object(
      'id',eid, 'revision',payload->'enrollment_revision', 'student_id',sid, 'subject',payload->>'subject',
      'teacher_id',payload->>'teacher_id', 'status',payload->>'status')));
    eid := (result #>> '{data,id}')::uuid;
    if eid is null then raise exception '수강 등록 결과를 확인할 수 없어요.'; end if;
    new_teacher := (result #>> '{data,teacher_id}')::uuid;
    if old_teacher<>new_teacher then
      -- 예정 수업을 새 담당에게 옮긴다. 완료·결석·취소 기록은 실제 담당으로 둔다.
      -- 먼저 모두 검사하고 한 번에 옮긴다. 하나라도 겹치거나 이동 시간이 부족하면 전체 저장을 취소한다.
      perform private.check_booking(new_teacher,s.student_id,s.starts_at,s.ends_at,s.id)
        from public.sessions s where s.enrollment_id=eid and s.status='scheduled' and s.teacher_id<>new_teacher;
      update public.sessions s set teacher_id=new_teacher,revision=s.revision+1
        where s.enrollment_id=eid and s.status='scheduled' and s.teacher_id<>new_teacher;
      get diagnostics moved = row_count;
      if moved>0 then
        insert into public.audit_log(action,entity_id,created_by,details)
          values('office.sessions_reassign',eid,actor.id,jsonb_build_object(
            'from',old_teacher,'to',new_teacher,'sessions',moved));
      end if;
    end if;
    if not exists(select 1 from public.enrollments where student_id=sid and status='active') then
      delete from private.office_parent_invites where student_id=sid;
    end if;
    return jsonb_build_object('student_id',sid,'enrollment_id',eid);

  elsif action='invite' then
    sid := (payload->>'student_id')::uuid;
    perform 1 from public.students where id=sid and status='active' for update;
    if not found or not exists(select 1 from public.enrollments where student_id=sid and status='active') then
      raise exception '수강 중인 학생에게만 초대 링크를 발급할 수 있어요.';
    end if;
    select * into profile from private.student_profiles where student_id=sid for update;
    if not found or btrim(profile.class_name)='' then
      raise exception '학생 코드와 반을 먼저 등록해 주세요.';
    end if;
    -- 만료 없음. K2는 토큰 해시로 학생을 찾고 현재 프로필·재원 여부·보호자 수·동의를 검증한다.
    -- 같은 학생의 재발급은 직전 초대만 무효화한다. 평문을 감사 기록이나 재시도 캐시에 남기지 않는다.
    secret := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
    insert into private.office_parent_invites(student_id,token_hash,issued_by)
      values(sid,sha256(convert_to(secret,'UTF8')),actor.id)
      on conflict(student_id) do update set token_hash=excluded.token_hash,
        issued_by=excluded.issued_by,issued_at=excluded.issued_at;
    insert into public.audit_log(action,entity_id,created_by) values('office.parent_invite',sid,actor.id);
    return jsonb_build_object('code',profile.code,'class_name',profile.class_name,'token',secret);

  elsif action='reissue' then
    -- S3 can be deployed before K2. Never implement a second code store here.
    if to_regprocedure('public.family(text,jsonb)') is null then
      raise exception '학생 코드 로그인 연결을 준비하고 있어요.';
    end if;
    sid := (payload->>'student_id')::uuid;
    perform 1 from public.students where id=sid and status='active' for update;
    if not found or not exists(select from public.enrollments where student_id=sid and status='active') then
      raise exception '수강 중인 학생만 로그인 코드를 재발급할 수 있어요.';
    end if;
    -- K2 checks for a linked guardian's active consent, rotates the code,
    -- invalidates student sessions and records the administrator in one call.
    result := public.family('issue',jsonb_build_object('student_id',sid,'reissue',true));
    if coalesce(result->>'login_code','') !~ '^[0-9A-HJKMNP-TV-Z]{10}$' then
      raise exception '학생 로그인 코드 형식을 확인해 주세요.';
    end if;
    return jsonb_build_object('login_code',result->>'login_code');

  elsif action='unlink' then
    -- 등록·초대와 같은 순서로 학생 행을 먼저 잠근다. 다른 자녀의 연결은 유지한다.
    select g.student_id into sid from private.guardian_links g where g.id=(payload->>'id')::uuid;
    perform 1 from public.students where id=sid for update;
    delete from private.guardian_links g where g.id=(payload->>'id')::uuid
      and g.student_id=sid and g.user_id is not null returning g.* into guardian;
    if not found then raise exception '이미 해제된 연결이에요. 새로고침해 주세요.'; end if;
    update private.guardian_consents set withdrawn_at=clock_timestamp()
      where student_id=sid and guardian_user_id=guardian.user_id and withdrawn_at is null;
    delete from private.office_parent_invites where student_id=sid;
    insert into public.audit_log(action,entity_id,created_by,details)
      values('office.parent_unlink',guardian.id,actor.id,jsonb_build_object('student_id',sid));
    return jsonb_build_object('ok',true);
  end if;
  raise exception '지원하지 않는 학생 관리 작업이에요.';
exception
  when unique_violation then raise exception '이미 사용 중인 학생 코드예요.';
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception '학생 정보 입력 형식을 확인해 주세요.';
end $$;
revoke all on function public.office_students(text,jsonb) from public, anon, authenticated;
grant execute on function public.office_students(text,jsonb) to authenticated;
commit;
