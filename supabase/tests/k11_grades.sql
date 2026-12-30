-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9, K4, K5, K7, K8, K6, K11을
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
-- 현재 계정이 보는 학생 코드와 학년을 'S01=초3,S02=-' 꼴로 이은 것. 모르는 id는 ?로 나온다.
create function pg_temp.seen() returns text language sql as $$
  select coalesce(string_agg(coalesce(x.k,'?')||'='||coalesce(c->>'grade','-'),',' order by x.k),'')
  from jsonb_array_elements(public.family_grades()) c left join pg_temp.fx x on x.v=c->>'id' $$;

do $$
declare k text; u uuid; s uuid; admin uuid; begin
  -- P1은 1·2번 자녀, P2는 3번 자녀의 학부모, P0은 연결이 없는 학부모. G1은 1번 학생 기기, G0은 코드를 넣지 않은 기기
  foreach k in array array['admin','P0','P1','P2','G0','G1'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G%' then lower(k)||'-k11@example.invalid' end,case when k not like 'G%' then now() end,k like 'G%');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-k11@example.invalid') returning id into admin;
  foreach k in array array['1','2','3'] loop
    -- 2번 자녀는 학년 칸이 비어 있다(표의 기본값).
    insert into public.students(name,grade,created_by) values('테스트학생'||k,case k when '1' then ' 초3 ' when '3' then '고2' else '' end,admin) returning id into s;
    insert into fx values('S0'||k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,'S0'||k,'A반',true,admin);
    u := pg_temp.f(case when k='3' then 'P2' else 'P1' end)::uuid;
    insert into private.guardian_links(student_id,user_id,label,created_by) values(s,u,'학부모 1',admin);
    insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,u,'test','{child_data}');
  end loop;
  insert into private.student_devices(user_id,student_id) values(pg_temp.f('G1')::uuid,pg_temp.f('S01')::uuid);
end $$;

set local role authenticated;
do $$ begin
  perform pg_temp.be('G1'); assert pg_temp.seen()='S01=초3', '학생은 본인 학년만';
  perform pg_temp.be('P1'); assert pg_temp.seen()='S01=초3,S02=-', '학부모는 자기 자녀만, 빈 학년은 null';
  perform pg_temp.be('P2'); assert pg_temp.seen()='S03=고2', '다른 가정의 자녀는 나오지 않는다';
  perform pg_temp.be('P0'); assert pg_temp.seen()='', '연결이 없는 학부모';
  perform pg_temp.be('G0'); assert pg_temp.seen()='', '코드를 넣지 않은 기기';
  perform pg_temp.be('admin'); assert pg_temp.seen()='', '관리자는 학생으로도 학부모로도 보지 않는다';
  perform pg_temp.be('P1');
  assert (select array_agg(distinct k order by k) from jsonb_array_elements(public.family_grades()) c, jsonb_object_keys(c) k)=array['grade','id'], 'id와 학년만 싣는다';
  -- 앱은 리포트의 자녀 id로 학년을 찾는다.
  assert (select count(*) from jsonb_array_elements(public.family_reports()) r
    join jsonb_array_elements(public.family_grades()) g on g->>'id'=r->>'id')=2, '리포트와 같은 자녀 id';
end $$;

-- 휴원, 동의 철회, 이메일 미확인, 연결 해제, 지워진 계정
reset role;
update public.students set status='paused' where id=pg_temp.f('S02')::uuid;
set local role authenticated;
do $$ begin perform pg_temp.be('P1'); assert pg_temp.seen()='S01=초3', '재원생만'; end $$;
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
update auth.users set email_confirmed_at=now() where id=pg_temp.f('P2')::uuid;
delete from private.guardian_links where student_id=pg_temp.f('S03')::uuid;
insert into private.guardian_links(student_id,user_id,label,created_by)
  select pg_temp.f('S03')::uuid,pg_temp.f('P0')::uuid,'학부모 2',id from public.staff where email='admin-k11@example.invalid';
insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(pg_temp.f('S03')::uuid,pg_temp.f('P0')::uuid,'test','{child_data}');
set local role authenticated;
do $$ begin
  perform pg_temp.be('P2'); assert pg_temp.seen()='', '연결이 끊긴 학부모';
  perform pg_temp.be('P0'); assert pg_temp.seen()='S03=고2', '새로 연결된 학부모';
end $$;
reset role;
update auth.users set deleted_at=now() where id=pg_temp.f('P0')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('P0');
  begin perform public.family_grades(); exception when raise_exception then return; end;
  assert false, '지워진 계정이 통과함';
end $$;
set local role anon;
do $$ begin
  begin perform public.family_grades(); exception when insufficient_privilege then return; end;
  assert false, '로그인하지 않은 요청이 통과함';
end $$;
reset role;
select 'PASS: K11 own grade, linked children only, empty grade, consent, status, no name, denied access' as verification;
rollback;
