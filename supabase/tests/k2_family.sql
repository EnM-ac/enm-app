-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S3, K2를
-- 적용한 뒤 실행한다. 가상 데이터만 만들고 끝에 되돌린다.
begin;
set local plpgsql.check_asserts = on;
create temp table fx (k text primary key, v text not null) on commit drop;
grant select,insert,update on fx to authenticated;
create function pg_temp.f(text) returns text language sql stable as $$ select v from pg_temp.fx where k=$1 $$;
create function pg_temp.be(who text) returns void language plpgsql as $$ begin
  assert pg_temp.f(who) is not null, 'unknown account '||who;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.f(who),'role','authenticated')::text,true);
end $$;
create function pg_temp.reject(act text,p jsonb,expected text) returns void language plpgsql as $$
declare msg text; begin
  begin perform public.family(act,p);
  exception when raise_exception then
    get stacked diagnostics msg = message_text;
    assert msg like '%'||expected||'%', 'wrong refusal: '||msg; return; end;
  raise exception using errcode='XX000', message='unexpectedly allowed '||act;
end $$;

do $$
declare k text; u uuid; s uuid; admin uuid; begin
  foreach k in array array['admin','P1','P2','P3','stranger','unverified','G1','G2','G3'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G_' then lower(k)||'-k2@example.invalid' end,
        case when k like 'G_' or k='unverified' then null else now() end,k like 'G_');
    insert into auth.sessions(user_id) values(u);
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-k2@example.invalid') returning id into admin;
  foreach k in array array['S01','S02'] loop
    insert into public.students(name,created_by) values('테스트학생'||k,admin) returning id into s;
    insert into fx values(k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,k,'A반',true,admin);
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',admin,'{}',admin);
  end loop;
end $$;

set local role anon;
do $$ begin
  begin perform public.family('role'); raise exception 'anon role allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
do $$
declare inv jsonb; old jsonb; s1 text := pg_temp.f('S01'); begin
  -- 실제 S3 발급 함수로 만든 링크를 쓴다.
  perform pg_temp.be('admin');
  old := public.office_students('invite',jsonb_build_object('student_id',s1));
  inv := public.office_students('invite',jsonb_build_object('student_id',s1));
  old := jsonb_build_object('student',old->>'code','class',old->>'class_name','invite',old->>'token');
  inv := jsonb_build_object('student',inv->>'code','class',inv->>'class_name','invite',inv->>'token');
  perform pg_temp.be('P1');
  perform pg_temp.reject('join',inv,'보호자 동의');
  inv := inv||'{"child_name":"테스트 학생S01"}';
  old := old||'{"child_name":"테스트학생S01"}';
  perform pg_temp.reject('join',inv||'{"consent":{"version":"2027-01-v1","items":[]}}','보호자 동의');
  perform pg_temp.reject('join',inv||'{"consent":{"version":"2027-01-v1","items":["guardian"]}}','보호자 동의');
  perform pg_temp.reject('join',inv||'{"consent":{"version":"2027-01-v1","items":["guardian","child_data","x"]}}','보호자 동의');
  perform pg_temp.reject('join',inv||'{"consent":{"version":"2027-01-v1","items":"guardian"}}','보호자 동의');
  perform pg_temp.reject('join',inv||'{"consent":{"version":"old","items":["guardian","child_data"]}}','보호자 동의');
  perform pg_temp.reject('join',inv||'{"consent":{"items":["guardian","child_data"]}}','보호자 동의');
  assert public.portals('load')->'children'='[]'::jsonb, '동의 없이 자녀가 보임';
  assert public.family('role')->>'role'='unlinked';
  inv := inv||'{"consent":{"version":"2027-01-v1","items":["guardian","child_data"]}}';
  old := old||'{"consent":{"version":"2027-01-v1","items":["guardian","child_data"]}}';
  insert into fx values('inv',inv::text);
  perform pg_temp.be('admin');
  perform pg_temp.reject('join',inv,'학부모 전용');

  perform pg_temp.be('unverified'); perform pg_temp.reject('join',inv,'이메일 인증');
  perform pg_temp.be('G1');         perform pg_temp.reject('join',inv,'이메일 인증');
  perform pg_temp.be('P1');
  assert public.family('role')->>'role'='unlinked';
  perform pg_temp.reject('join',old,'사용할 수 없는');
  perform pg_temp.reject('join',inv||'{"child_name":"다른이름"}','자녀 이름');
  perform pg_temp.reject('join',inv-'child_name','자녀 이름');
  perform pg_temp.reject('join',inv||'{"student":"S02"}','사용할 수 없는');
  perform pg_temp.reject('join',inv||'{"class":"B반"}','사용할 수 없는');
  perform pg_temp.reject('join','{}','다시 확인');
end $$;
reset role;
-- 오래된 초대도 그대로 쓸 수 있다.
update private.office_parent_invites set issued_at=now()-interval '400 days';
set local role authenticated;
do $$
declare inv jsonb := pg_temp.f('inv')::jsonb; s1 text := pg_temp.f('S01'); me jsonb := jsonb_build_object('student_id',pg_temp.f('S01')); begin
  perform pg_temp.be('P1');
  assert public.family('join',inv)->>'student_id'=s1;
  perform public.family('join',inv); -- 두 번 눌러도 한 번만 연결된다
  assert public.family('role')->>'role'='parent';
  assert public.portals('role')->>'role'='parent', '기존 앱에서도 학부모';
  assert jsonb_array_length(public.portals('load')->'children')=1;
  assert public.family('children') #>> '{0,consented}'='true';
  perform public.family('nickname',me||'{"nickname":" 초록별 "}');
  assert public.family('children') #>> '{0,nickname}'='초록별';
  perform pg_temp.reject('nickname',me||'{"nickname":" "}','1~20자');
  perform pg_temp.be('P2'); perform public.family('join',inv);
  perform pg_temp.be('P3'); perform pg_temp.reject('join',inv,'이미 2명');
  assert public.family('role')->>'role'='unlinked';
  assert public.family('children')='[]'::jsonb;
  perform pg_temp.reject('issue',me,'연결된 자녀만');
  perform pg_temp.reject('nickname',me||'{"nickname":"x"}','연결된 자녀만');
  perform pg_temp.be('admin');
  assert jsonb_array_length(public.office_students('guardians'))=2, '관리자에게 두 학부모가 보인다';
end $$;
reset role;
-- 예전 24시간 코드 경로로도 3번째는 막힌다.
do $$ begin
  begin insert into private.guardian_links(student_id,user_id,label,created_by)
    select pg_temp.f('S01')::uuid,pg_temp.f('P3')::uuid,'예전 경로',id from public.staff where email='admin-k2@example.invalid';
    raise exception using errcode='XX000',message='third guardian allowed';
  exception when raise_exception then null; end;
  assert (select count(*) from private.guardian_consents)=2, '학부모마다 동의 한 번';
  assert (select bool_and(policy_version='2027-01-v1' and items=array['guardian','child_data'] and consented_at is not null) from private.guardian_consents);
end $$;

set local role authenticated;
do $$
declare me jsonb := jsonb_build_object('student_id',pg_temp.f('S01')); code text; begin
  perform pg_temp.be('P1');
  code := public.family('issue',me)->>'login_code';
  assert code ~ '^[0-9A-HJKMNP-TV-Z]{10}$';
  insert into fx values('code',code);
  perform pg_temp.be('P2');
  assert public.family('issue',me)->>'login_code'=code, '다시 봐도 같은 코드';
  assert public.family('children') #>> '{0,login_code}'=code;
  perform pg_temp.reject('login',jsonb_build_object('code',code),'로그아웃');
  perform pg_temp.be('G1');
  perform pg_temp.reject('login','{"code":"0000000000"}','확인해');
  perform pg_temp.reject('login','{}','확인해');
  perform public.family('login',jsonb_build_object('code',lower(left(code,5))||'-'||right(code,5)));
  assert public.family('role')->>'role'='student';
  perform pg_temp.reject('children','{}','이메일 인증');
  perform pg_temp.reject('issue',me,'이메일 인증');
  -- 익명 학생은 기존 함수와 운영 표에 닿지 못한다.
  begin perform public.portals('load'); raise exception using errcode='XX000',message='legacy open';
  exception when raise_exception then null; end;
  assert (select count(*) from public.students)=0, '익명 계정이 운영 표를 읽음';
  perform pg_temp.be('G2'); perform public.family('login',jsonb_build_object('code',code));
end $$;
reset role;
do $$ begin assert (select count(*) from private.student_devices)=2, '기기 두 대'; end $$;

set local role authenticated;
do $$
declare me jsonb := jsonb_build_object('student_id',pg_temp.f('S01'),'reissue',true); code text; begin
  perform pg_temp.be('P2');
  code := public.family('issue',me)->>'login_code';
  assert code<>pg_temp.f('code');
  perform pg_temp.be('G1'); perform pg_temp.reject('role','{}','다시 로그인');
  perform pg_temp.be('G3'); perform pg_temp.reject('login',jsonb_build_object('code',pg_temp.f('code')),'확인해');
  perform public.family('login',jsonb_build_object('code',code));
  assert public.family('role')->>'role'='student';
  perform pg_temp.be('admin');
  assert public.family('issue',me)->>'login_code'<>code, '관리자 재발급';
end $$;
reset role;
do $$ begin
  assert not exists(select 1 from auth.users where is_anonymous), '재발급 뒤 익명 계정이 남음';
  assert (select count(*) from auth.sessions)=6, '학생 세션만 지워진다';
  assert (select count(*) from auth.users)=6;
end $$;
-- 동의를 철회하면 코드도 보이지 않는다.
update private.guardian_consents set withdrawn_at=clock_timestamp();
set local role authenticated;
do $$ begin
  perform pg_temp.be('P1');
  assert public.family('children') #>> '{0,login_code}' is null;
  -- 예전 방식으로 연결돼 동의가 없는 경우에도 코드는 나오지 않는다.
  perform pg_temp.reject('issue',jsonb_build_object('student_id',pg_temp.f('S01')),'동의');
  begin perform 1 from private.student_codes; raise exception using errcode='XX000',message='direct read';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: K2 invite, two guardians, consent gate, student code, reissue, denied access' as verification;
rollback;
