-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9, K4, K5, K7, K8, K6, K11, K12를
-- 적용한 뒤 실행한다. 가상 데이터만 만들고 끝에 되돌린다.
begin;
set local plpgsql.check_asserts = on;
create temp table fx (k text primary key, v text not null) on commit drop;
grant select on fx to authenticated;
create function pg_temp.f(text) returns text language sql stable as $$ select v from pg_temp.fx where k=$1 $$;
create function pg_temp.be(who text) returns void language plpgsql as $$ begin
  assert pg_temp.f(who) is not null, 'unknown account '||who;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.f(who),'role','authenticated')::text,true);
end $$;
-- 현재 계정이 받는 과목을 'english,math' 꼴로 이은 것
create function pg_temp.seen() returns text language sql as $$
  select coalesce(string_agg(x,',' order by n),'') from jsonb_array_elements_text(public.family_subjects()) with ordinality s(x,n) $$;

do $$
declare k text; u uuid; s uuid; admin uuid; begin
  -- P1은 1(수학)·2번(영어) 자녀, P2는 3번(두 과목), P3은 4번(수강 없음), P0은 연결 없는 학부모. G1·G3은 학생 기기, G0은 코드를 넣지 않은 기기
  foreach k in array array['admin','P0','P1','P2','P3','G0','G1','G3'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G%' then lower(k)||'-k12@example.invalid' end,case when k not like 'G%' then now() end,k like 'G%');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{english,math}','admin-k12@example.invalid') returning id into admin;
  foreach k in array array['1','2','3','4'] loop
    insert into public.students(name,grade,created_by) values('테스트학생'||k,'중2',admin) returning id into s;
    insert into fx values('S0'||k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,'S0'||k,'A반',true,admin);
    u := pg_temp.f(case k when '3' then 'P2' when '4' then 'P3' else 'P1' end)::uuid;
    insert into private.guardian_links(student_id,user_id,label,created_by) values(s,u,'학부모 1',admin);
    insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,u,'test','{child_data}');
    if k in ('1','3') then insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',admin,'{}',admin); end if;
    if k in ('2','3') then insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'english',admin,'{}',admin); end if;
  end loop;
  insert into private.student_devices(user_id,student_id) values(pg_temp.f('G1')::uuid,pg_temp.f('S01')::uuid),(pg_temp.f('G3')::uuid,pg_temp.f('S03')::uuid);
end $$;

set local role authenticated;
do $$ begin
  perform pg_temp.be('G1'); assert pg_temp.seen()='math', '학생은 본인 과목만';
  perform pg_temp.be('G3'); assert pg_temp.seen()='english,math', '두 과목을 듣는 학생';
  perform pg_temp.be('P1'); assert pg_temp.seen()='english,math', '자녀끼리 과목이 다르면 둘 다';
  perform pg_temp.be('P2'); assert pg_temp.seen()='english,math', '두 과목을 듣는 자녀';
  perform pg_temp.be('P3'); assert pg_temp.seen()='', '수강이 없는 자녀';
  perform pg_temp.be('P0'); assert pg_temp.seen()='', '연결이 없는 학부모';
  perform pg_temp.be('G0'); assert pg_temp.seen()='', '코드를 넣지 않은 기기';
  perform pg_temp.be('admin'); assert pg_temp.seen()='', '관리자는 학생으로도 학부모로도 보지 않는다';
end $$;

-- 쉬는 수강과 끝난 수강, 휴원, 동의 철회, 이메일 미확인, 지워진 계정
reset role;
update public.enrollments set status='paused' where student_id=pg_temp.f('S01')::uuid;
update public.enrollments set status='ended' where student_id=pg_temp.f('S03')::uuid and subject='english';
set local role authenticated;
do $$ begin
  perform pg_temp.be('G1'); assert pg_temp.seen()='math', '쉬는 수강은 남는다';
  perform pg_temp.be('G3'); assert pg_temp.seen()='math', '끝난 수강은 빠진다';
  perform pg_temp.be('P2'); assert pg_temp.seen()='math', '끝난 수강은 빠진다(학부모)';
end $$;
reset role;
update public.students set status='paused' where id=pg_temp.f('S02')::uuid;
set local role authenticated;
do $$ begin perform pg_temp.be('P1'); assert pg_temp.seen()='math', '재원생만'; end $$;
reset role;
update private.guardian_consents set withdrawn_at=now() where student_id=pg_temp.f('S01')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('P1'); assert pg_temp.seen()='', '동의 철회(학부모)';
  perform pg_temp.be('G1'); assert pg_temp.seen()='', '동의 철회(학생 기기)';
end $$;
reset role;
update auth.users set email_confirmed_at=null where id=pg_temp.f('P2')::uuid;
set local role authenticated;
do $$ begin perform pg_temp.be('P2'); assert pg_temp.seen()='', '이메일을 확인하지 않은 학부모'; end $$;
reset role;
update auth.users set deleted_at=now() where id=pg_temp.f('P0')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('P0');
  begin perform public.family_subjects(); exception when raise_exception then return; end;
  assert false, '지워진 계정이 통과함';
end $$;
set local role anon;
do $$ begin
  begin perform public.family_subjects(); exception when insufficient_privilege then return; end;
  assert false, '로그인하지 않은 요청이 통과함';
end $$;
reset role;
select 'PASS: K12 own subjects, children merged, ended, consent, status, denied access' as verification;
rollback;
