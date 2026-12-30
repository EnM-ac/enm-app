-- LOCAL ONLY. Run the selected s*.sql files in order in one empty test database
-- session after the legacy schema and migrations. Finish with zz_rollback.sql.
begin;
set local plpgsql.check_asserts = on;

-- Test-only neutral settings for a schema-only empty database; rolled back with fixtures.
insert into public.settings_versions(revision, values)
select 1, jsonb_build_object('lesson_buffer_minutes', 0)
where not exists (select 1 from public.settings_versions);

create temp table fixture (key text primary key, value text not null) on commit drop;
grant select,insert on fixture to authenticated;
create function pg_temp.f(text) returns text language sql stable as $$
  select value from pg_temp.fixture where key=$1
$$;
create function pg_temp.be(account text) returns void language plpgsql as $$
begin
  assert pg_temp.f(account) is not null, 'unknown test account';
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub',pg_temp.f(account),'role','authenticated')::text, true);
end $$;
-- Only a business-rule or permission error counts. Syntax, schema and
-- unexpected data errors must fail the test, as must a successful call.
create function pg_temp.reject(api text, action text, payload jsonb default '{}')
returns void language plpgsql as $$
begin
  begin
    execute format('select public.%I($1,$2)',api) using action,payload;
  exception when raise_exception or insufficient_privilege then return; end;
  raise exception 'unexpectedly allowed %.%', api, action;
end $$;

do $$
declare
  account text;
  uid uuid;
  staff_id uuid;
begin
  assert not exists(select from public.students) and not exists(select from auth.users),
    'use a fresh local database';
  foreach account in array array['admin','math','english','S01','S02','parent','outsider'] loop
    uid := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,aud,role,created_at,updated_at)
      values(uid,account || '@example.invalid',now(),'authenticated','authenticated',now(),now());
    insert into fixture values(account,uid);
  end loop;
  insert into public.staff (name,role,subjects,email)
    values ('테스트관리자','owner','{math}','admin@example.invalid') returning id into staff_id;
  insert into fixture values('staff_admin',staff_id);
end $$;

set local role anon;
do $$ begin
  begin perform public.office_core('load'); raise exception 'anonymous office access';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
do $$
declare subject text; result jsonb;
begin
  perform pg_temp.be('admin');
  foreach subject in array array['math','english'] loop
    result := public.office_core('staff.save',jsonb_build_object(
      'name','테스트강사 '||subject,'email',subject||'@example.invalid','subject',subject));
    insert into fixture values('staff_'||subject,result->>'id');
  end loop;
end $$;
reset role;

do $$
declare subject text; code text; sid uuid; eid uuid; creator uuid := pg_temp.f('staff_admin');
begin
  foreach subject in array array['math','english'] loop
    code := case subject when 'math' then 'S01' else 'S02' end;
    insert into public.students(name,grade,notes,created_by)
      values ('테스트학생'||right(code,1),'중2','INTERNAL_NOTE',creator) returning id into sid;
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by)
      values (sid,code,'A',true,creator);
    insert into public.enrollments(student_id,teacher_id,subject,settings_snapshot,created_by)
      values(sid,pg_temp.f('staff_'||subject)::uuid,subject,'{}',creator) returning id into eid;
    insert into private.study_links(student_id,user_id) values(sid,pg_temp.f(code)::uuid);
    insert into fixture values ('student_'||code,sid),('enrollment_'||subject,eid);
  end loop;
  insert into private.guardian_links(student_id,user_id,label,created_by)
    values(pg_temp.f('student_S01')::uuid,pg_temp.f('parent')::uuid,'보호자',creator);
end $$;

set local role authenticated;
do $$
declare account text; result jsonb; own text; other text;
begin
  foreach account in array array['S01','S02','parent','outsider'] loop
    perform pg_temp.be(account);
    perform pg_temp.reject('office_core','load');
  end loop;
  perform pg_temp.be('admin');
  result := public.office_core('load');
  assert jsonb_array_length(result->'students')=2 and jsonb_array_length(result->'enrollments')=2;
  assert result ? 'billing_invoices' and result->'currentStaff'->>'role'='owner';
  foreach account in array array['math','english'] loop
    perform pg_temp.be(account);
    own := case account when 'math' then 'S01' else 'S02' end;
    other := case account when 'math' then 'S02' else 'S01' end;
    result := public.office_core('load',jsonb_build_object('subject',account));
    assert public.portals('role')->>'role'='teacher';
    assert jsonb_array_length(result->'students')=1 and result#>>'{students,0,code}'=own;
    assert jsonb_array_length(result->'enrollments')=1 and result#>>'{enrollments,0,subject}'=account;
    assert not ((result#>'{students,0}') ?| array['guardian_name','guardian_phone','notes']);
    assert not ((result#>'{enrollments,0}') ?| array['price_krw','settings_snapshot']);
    assert not exists(select from public.students) and not exists(select from public.enrollments);
    perform pg_temp.reject('office_core','load',jsonb_build_object('student_id',pg_temp.f('student_'||other)));
    perform pg_temp.reject('office_core','load',jsonb_build_object('subject',case account when 'math' then 'english' else 'math' end));
    perform pg_temp.reject('office_core','staff.save',jsonb_build_object('subject',account,'name','테스트강사','email','outsider@example.invalid'));
    perform pg_temp.reject('office_core','student.save','{"name":"테스트학생3"}');
    perform pg_temp.reject('app_mutate','student.save','{"name":"테스트학생3"}');
    perform pg_temp.reject('study','load');
  end loop;
end $$;
reset role;
-- Legacy teacher email assignment must use a verified, dedicated login.
insert into auth.users(id,email,aud,role,created_at,updated_at) values (gen_random_uuid(),'unverified@example.invalid','authenticated','authenticated',now(),now());
set local role authenticated;
do $$
declare email text; req jsonb;
begin
perform pg_temp.be('admin');
foreach email in array array['S01@example.invalid','parent@example.invalid','unverified@example.invalid','missing@example.invalid'] loop
begin
req:=jsonb_build_object('id',pg_temp.f('staff_math'),'email',email,'request_id',gen_random_uuid());
perform public.app_mutate('staff.assign_email',req);
raise exception 'unexpectedly assigned %',email;
exception when raise_exception then
assert sqlerrm='인증된 강사 전용 로그인 계정이 필요해요.', sqlerrm;
end;
end loop;
perform public.app_mutate('staff.assign_email',jsonb_build_object('id',pg_temp.f('staff_math'),'email','outsider@example.invalid','request_id',gen_random_uuid()));
perform public.app_mutate('staff.assign_email',jsonb_build_object('id',pg_temp.f('staff_math'),'email','math@example.invalid','request_id',gen_random_uuid()));
end $$;
reset role;
do $$ begin assert exists(select 1 from public.staff where id=pg_temp.f('staff_math')::uuid and email='math@example.invalid'); end $$;
-- A teacher with a scheduled lesson cannot be deactivated after enrollment ends.
savepoint scheduled_guard;
set local role authenticated;
select pg_temp.be('math');
select public.office_core('session.bulk',jsonb_build_object('enrollment_id',pg_temp.f('enrollment_math'),'starts_at','2027-02-01T09:00Z','ends_at','2027-02-01T10:00Z','repeat_count',1,'request_id',gen_random_uuid()));
reset role;
update public.enrollments set status='ended' where id=pg_temp.f('enrollment_math')::uuid;
insert into fixture select 'math_updated',updated_at::text from public.staff where id=pg_temp.f('staff_math')::uuid;
set local role authenticated;
select pg_temp.be('admin');
do $$ begin
begin
perform public.office_core('staff.save',jsonb_build_object('id',pg_temp.f('staff_math'),'name','테스트강사 math','subject','math','active',false,'updated_at',pg_temp.f('math_updated')));
raise exception 'unexpectedly deactivated with a scheduled lesson';
exception when raise_exception then
assert sqlerrm='담당 수강과 예정 수업을 먼저 정리해 주세요.',sqlerrm;
end;
end $$;
reset role;
update public.sessions set status='cancelled' where enrollment_id=pg_temp.f('enrollment_math')::uuid;
set local role authenticated;
select pg_temp.be('admin');
select public.office_core('staff.save',jsonb_build_object('id',pg_temp.f('staff_math'),'name','테스트강사 math','subject','math','active',false,'updated_at',pg_temp.f('math_updated')));
reset role;
do $$ begin assert not (select active from public.staff where id=pg_temp.f('staff_math')::uuid); end $$;
rollback to savepoint scheduled_guard;
