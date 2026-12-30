-- In the local s1_access.sql transaction. S03 exercises the actual registration path.
set local role authenticated;
do $$
declare
  registration jsonb := jsonb_build_object('teacher_id',pg_temp.f('staff_math'),
    'name','테스트학생3','grade','중2','class_name','B','code','S03','under_14',true,
    'subject','math','mode','offline','student_status','active','status','active');
  result jsonb;
  request jsonb;
  invitation jsonb;
  second jsonb;
begin
  perform pg_temp.be('math');
  perform pg_temp.reject('office_students','register',registration);
  perform pg_temp.reject('office_students','guardians');
  perform pg_temp.be('admin');
  perform pg_temp.reject('office_students','register',registration||'{"subject":"english"}'::jsonb);
  perform pg_temp.reject('office_students','register',registration||'{"code":"S01"}'::jsonb);
  result := public.office_students('register',registration);
  insert into fixture values('student_S03',result->>'student_id'),('enrollment_S03',result->>'enrollment_id');
  assert (select count(*) from public.students)=3, 'partial registration';
  assert exists(select from public.enrollments where id=pg_temp.f('enrollment_S03')::uuid
    and teacher_id=pg_temp.f('staff_math')::uuid and student_id=pg_temp.f('student_S03')::uuid);
  request := jsonb_build_object('student_id',pg_temp.f('student_S03'));
  perform pg_temp.be('math');
  perform pg_temp.reject('office_students','invite',request);
  perform pg_temp.be('parent');
  perform pg_temp.reject('office_students','invite',request);
  perform pg_temp.be('admin');
  invitation := public.office_students('invite',request);
  second := public.office_students('invite',request);
  assert invitation->>'code'='S03' and invitation->>'class_name'='B';
  assert invitation->>'token' ~ '^[a-f0-9]{64}$' and invitation->>'token'<>second->>'token';
  -- Only retain a hash in the test session. Never log the invitation itself.
  insert into fixture values('invite_hash',encode(sha256(convert_to(second->>'token','UTF8')),'hex'));
end $$;
reset role;

do $$
declare link uuid; sid uuid := pg_temp.f('student_S03');
begin
  assert exists(select from private.student_profiles where student_id=sid and code='S03' and under_14);
  assert exists(select from private.office_parent_invites where student_id=sid and
    encode(token_hash,'hex')=pg_temp.f('invite_hash'));
  insert into private.guardian_links(student_id,label,user_id,created_by)
    values(sid,'보호자',pg_temp.f('parent')::uuid,pg_temp.f('staff_admin')::uuid) returning id into link;
  insert into fixture values ('guardian_S03',link);
  insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items)
    values(sid,pg_temp.f('parent')::uuid,'test',array['learning']);
end $$;

set local role authenticated;
do $$
declare request jsonb := jsonb_build_object('id',pg_temp.f('guardian_S03'));
begin
  perform pg_temp.be('math');
  perform pg_temp.reject('office_students','unlink',request);
  perform pg_temp.reject('office_students','reissue',jsonb_build_object('student_id',pg_temp.f('student_S03')));
  perform pg_temp.be('parent');
  perform pg_temp.reject('office_students','reissue',jsonb_build_object('student_id',pg_temp.f('student_S03')));
  perform pg_temp.be('admin');
  assert exists(select from jsonb_array_elements(public.office_students('guardians')) g
    where g->>'id'=pg_temp.f('guardian_S03') and g->'consented'='true'::jsonb
      and not g ?| array['user_id','login_code','token']);
  if to_regprocedure('public.family(text,jsonb)') is null then
    perform pg_temp.reject('office_students','reissue',jsonb_build_object('student_id',pg_temp.f('student_S03')));
  else
    assert (public.office_students('reissue',jsonb_build_object('student_id',pg_temp.f('student_S03')))->>'login_code') ~ '^[0-9A-HJKMNP-TV-Z]{10}$';
  end if;
  perform public.office_students('unlink',request);
  perform pg_temp.reject('office_students','reissue',jsonb_build_object('student_id',pg_temp.f('student_S03')));
  assert jsonb_array_length(public.office_students('guardians'))=1, 'unrelated guardian link changed';
end $$;
reset role;
do $$
begin
  assert not exists(select from private.office_parent_invites where student_id=pg_temp.f('student_S03')::uuid);
  assert exists(select from private.guardian_consents where student_id=pg_temp.f('student_S03')::uuid and withdrawn_at is not null);
end $$;

-- 담당 변경: 예정 수업은 새 담당에게 옮기고, 겹치거나 이동 시간이 부족하면 전체를 취소한다. 뒤 시험에 남기지 않는다.
savepoint teacher_change;
set local role authenticated;
do $$
declare
  second text;
  s03 jsonb;
begin
  perform pg_temp.be('admin');
  second := public.office_core('staff.save','{"name":"테스트강사 math2","email":"outsider@example.invalid","subject":"math"}')->>'id';
  insert into fixture values('staff_math2',second);
  -- S01은 완료 수업 1개와 예정 수업 1개(1/15 09:00Z)가 있다. 잇단 예정 수업을 하나 더한다.
  perform public.office_core('session.bulk',jsonb_build_object('enrollment_id',pg_temp.f('enrollment_math'),
    'starts_at','2027-01-15T10:00Z','ends_at','2027-01-15T11:00Z','repeat_count',1));
  -- 새 담당은 S03을 가르치고, 옮길 수업 뒤 15분 간격으로 자기 수업이 있다.
  select jsonb_build_object('student_id',st.id,'revision',st.revision,'enrollment_id',en->>'id',
      'enrollment_revision',en->'revision','teacher_id',second,'name','테스트학생3','grade','중2','class_name','B',
      'code','S03','under_14',true,'subject','math','mode','offline','student_status','active','status','active')
    into s03 from jsonb_to_recordset(public.office_core('load')->'students') st(id uuid,revision integer)
    cross join jsonb_array_elements(public.office_core('load')->'enrollments') en
    where st.id=pg_temp.f('student_S03')::uuid and en->>'student_id'=st.id::text;
  perform public.office_students('register',s03);
  perform public.office_core('session.bulk',jsonb_build_object('enrollment_id',pg_temp.f('enrollment_S03'),
    'starts_at','2027-01-15T11:15Z','ends_at','2027-01-15T12:15Z','repeat_count',1));
end $$;
reset role;
do $$
begin
  insert into fixture select 'move',jsonb_build_object('student_id',st.id,'revision',st.revision,'enrollment_id',e.id,
      'enrollment_revision',e.revision,'teacher_id',pg_temp.f('staff_math2'),'name',st.name,'grade','고1','class_name','A',
      'code','S01','under_14',true,'subject','math','mode',st.mode,'student_status','active','status','active')::text
    from public.students st join public.enrollments e on e.student_id=st.id where st.id=pg_temp.f('student_S01')::uuid;
end $$;
-- 이동 시간 30분이면 15분 간격은 거절된다. 학생 정보도 함께 취소되어야 한다.
savepoint buffer_30;
set local role authenticated;
do $$
begin
  perform pg_temp.be('admin');
  perform public.office_core('settings.publish',jsonb_build_object('values','{"lesson_buffer_minutes":30}'::jsonb,
    'revision',public.office_core('load')#>'{settings_versions,0,revision}'));
  perform pg_temp.reject('office_students','register',pg_temp.f('move')::jsonb);
end $$;
reset role;
do $$
begin
  assert (select grade from public.students where id=pg_temp.f('student_S01')::uuid)='중2', '거절된 저장이 학생 정보를 바꿈';
  assert (select teacher_id from public.enrollments where id=pg_temp.f('enrollment_math')::uuid)=pg_temp.f('staff_math')::uuid;
  assert not exists(select from public.sessions where enrollment_id=pg_temp.f('enrollment_math')::uuid
    and teacher_id<>pg_temp.f('staff_math')::uuid), '거절된 저장이 수업을 옮김';
  assert not exists(select from public.audit_log where action='office.sessions_reassign');
end $$;
rollback to savepoint buffer_30;
set local role authenticated;
do $$
declare seen jsonb; target jsonb;
begin
  perform pg_temp.be('math');
  perform pg_temp.reject('office_students','register',pg_temp.f('move')::jsonb);
  perform pg_temp.be('admin');
  perform public.office_students('register',pg_temp.f('move')::jsonb);
  -- 옛 담당에게는 사라지고 새 담당은 보고 출결 처리할 수 있다.
  perform pg_temp.be('math');
  assert public.office_core('load')->'sessions'='[]'::jsonb;
  perform pg_temp.be('outsider');
  select jsonb_agg(x) into seen from jsonb_array_elements(public.office_core('load')->'sessions') x
    where x->>'enrollment_id'=pg_temp.f('enrollment_math');
  assert jsonb_array_length(seen)=2, '새 담당이 옮긴 수업을 보지 못함';
  target := seen->0;
  perform public.office_core('session.attendance',jsonb_build_object('id',target->>'id',
    'revision',target->'revision','status','completed'));
end $$;
reset role;
do $$
declare eid uuid := pg_temp.f('enrollment_math')::uuid;
begin
  assert (select count(*) from public.sessions where enrollment_id=eid and teacher_id=pg_temp.f('staff_math')::uuid
    and status='completed')=1, '완료 기록의 담당이 바뀜';
  assert (select count(*) from public.audit_log where action='office.sessions_reassign' and entity_id=eid
    and details=jsonb_build_object('from',pg_temp.f('staff_math'),'to',pg_temp.f('staff_math2'),'sessions',2))=1;
end $$;
rollback to savepoint teacher_change;
