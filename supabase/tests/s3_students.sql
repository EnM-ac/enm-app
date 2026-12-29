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
