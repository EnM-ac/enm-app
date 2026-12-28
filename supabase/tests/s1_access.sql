-- LOCAL ONLY. Run the selected s*.sql files in order in one empty test database
-- session after the legacy schema and migrations. Finish with zz_rollback.sql.
begin;
set local plpgsql.check_asserts = on;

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
