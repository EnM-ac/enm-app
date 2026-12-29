-- LOCAL ONLY. Run separately on a disposable, empty test DB after the
-- legacy schemas, F1, S1, S3 and K2. Never run against production.
-- auth.sessions.user_id must reference auth.users(id) ON DELETE CASCADE.
begin;
set local plpgsql.check_asserts = on;

do $$ begin
  if to_regprocedure('public.office_students(text,jsonb)') is null
    or to_regprocedure('public.family(text,jsonb)') is null then
    raise exception 'S3 and K2 must both be installed';
  end if;
  if exists(select from auth.users) or exists(select from auth.sessions)
    or exists(select from public.students) then
    raise exception 'use a fresh empty local test database';
  end if;
end $$;

create temp table qa_family (name text primary key, uid uuid not null) on commit drop;
grant select on qa_family to authenticated;
create function pg_temp.qa_login(who text) returns void language plpgsql as $$
declare
  account uuid;
begin
  select uid into strict account from pg_temp.qa_family where name=who;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',account,'role','authenticated')::text,true);
end $$;
create function pg_temp.qa_refused(act text,payload jsonb,reason text) returns void language plpgsql as $$
begin
  begin
    perform public.family(act,payload);
  exception when raise_exception then
    assert position(reason in sqlerrm)>0, 'wrong denial for '||act;
    return;
  end;
  raise exception 'unexpectedly accepted %',act;
end $$;

create function pg_temp.deny_reissue(sid uuid,expected text) returns void language plpgsql as $$
begin
  begin
    perform public.office_students('reissue',jsonb_build_object('student_id',sid));
  exception when raise_exception or insufficient_privilege then
    assert sqlstate=expected, 'incorrect office refusal';
    if expected='P0001' then assert sqlerrm like '%동의%', 'consent gate not reached'; end if;
    return;
  end;
  raise exception 'unexpectedly allowed office reissue';
end $$;

do $$
declare who text; uid uuid; sid uuid; owner_id uuid;
begin
  foreach who in array array['admin','teacher','guardian','old_a','old_b','new_device'] loop
    insert into auth.users(id,email,email_confirmed_at,is_anonymous) values(gen_random_uuid(),
      case when who in ('admin','teacher','guardian') then who||'-qa@example.invalid' end,
      case when who in ('admin','teacher','guardian') then now() end,
      who not in ('admin','teacher','guardian')
    ) returning id into uid;
    insert into auth.sessions(id,user_id) values(gen_random_uuid(),uid);
    insert into qa_family values(who,uid);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-qa@example.invalid') returning id into owner_id;
  insert into public.staff(name,role,subjects,email) values('테스트강사','teacher','{math}','teacher-qa@example.invalid');
  insert into public.students(name,created_by) values('테스트학생1',owner_id) returning id into sid;
  insert into qa_family values('S01',sid);
  insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(sid,'S01','A반',true,owner_id);
  insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(sid,'math',owner_id,'{}',owner_id);
end $$;
set local role authenticated;
do $$
declare
  sid uuid := (select uid from qa_family where name='S01');
  req jsonb := jsonb_build_object('student_id',sid,'reissue',true);
  invite jsonb; join_data jsonb; old_code text; fresh text; who text; guardian_id text;
begin
  perform pg_temp.qa_login('admin');
  perform pg_temp.qa_refused('issue',req,'동의');
  perform pg_temp.deny_reissue(sid,'P0001');
  invite := public.office_students('invite',jsonb_build_object('student_id',sid));
  join_data := jsonb_build_object('student',invite->>'code','class',invite->>'class_name',
    'invite',invite->>'token','child_name','테스트학생1','consent','{"version":"2027-01-v1","items":["guardian","child_data"]}'::jsonb);
  perform pg_temp.qa_login('guardian');
  perform public.family('join',join_data);
  perform pg_temp.deny_reissue(sid,'42501');
  old_code:=public.family('issue',req-'reissue')->>'login_code';
  foreach who in array array['old_a','old_b'] loop
    perform pg_temp.qa_login(who);
    perform public.family('login',jsonb_build_object('code',old_code));
    assert public.family('role')->>'role'='student';
  end loop;
  perform pg_temp.qa_login('teacher');
  perform pg_temp.qa_refused('issue',req,'연결된 자녀만');
  perform pg_temp.deny_reissue(sid,'42501');
  perform pg_temp.qa_login('admin');
  assert public.office_students('guardians')#>>'{0,consented}'='true';
  assert public.office_students('guardians')#>>'{0,login_ready}'='true';
  assert public.office_students('guardians')::text !~ 'login_code|token|user_id';
  fresh:=public.office_students('reissue',jsonb_build_object('student_id',sid))->>'login_code';
  assert position(fresh in public.office_students('guardians')::text)=0;
  assert fresh ~ '^[0-9A-HJKMNP-TV-Z]{10}$' and fresh<>old_code;
  foreach who in array array['old_a','old_b'] loop
    perform pg_temp.qa_login(who);
    perform pg_temp.qa_refused('role','{}','다시 로그인');
  end loop;
  perform pg_temp.qa_login('new_device');
  perform pg_temp.qa_refused('login',jsonb_build_object('code',old_code),'확인해');
  perform public.family('login',jsonb_build_object('code',fresh));
  assert public.family('role')->>'role'='student';
  perform pg_temp.qa_login('admin');
  guardian_id:=public.office_students('guardians')#>>'{0,id}';
  perform public.office_students('unlink',jsonb_build_object('id',guardian_id));
  perform pg_temp.qa_refused('issue',req,'동의');
  perform pg_temp.deny_reissue(sid,'P0001');
  perform pg_temp.qa_login('guardian');
  assert public.family('children')='[]'::jsonb;
  perform pg_temp.qa_refused('join',join_data,'사용할 수 없는 초대');
  perform pg_temp.qa_login('new_device');
  assert public.family('role')->>'role'='unlinked';
end $$;
reset role;
do $$ begin
  assert (select count(*) from auth.sessions)=4;
  assert (select count(*) from auth.users)=4;
  assert not exists(select from auth.users where id in (select uid from qa_family where name in ('old_a','old_b')));
  assert (select count(*) from public.audit_log where action='family.student_code')=1;
  assert not exists(select from private.guardian_consents where withdrawn_at is null);
  assert not exists(select from private.office_parent_invites);
end $$;
select 'PASS: office_students admin-only reissue, 2 old sessions removed, new code only, last guardian unlink' as verification;
rollback;
