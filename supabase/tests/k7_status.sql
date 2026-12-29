-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9, K4, K5, K7을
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
create function pg_temp.send(task text,revision integer,answers jsonb) returns jsonb language sql as $$
  select public.family_homework('submit',jsonb_build_object('id',pg_temp.f(task),'revision',revision,'answers',answers)) $$;
create function pg_temp.assign(who text,title text,sheet jsonb) returns void language sql as $$
  select public.office_homework('assign',jsonb_build_object('subject','math','instructions','','due_at',now()+interval '1 day',
    'title',title,'enrollment_ids',jsonb_build_array(pg_temp.f('E'||who)),'kind',case when sheet is null then 'photo' else 'mixed' end,
    'problems',case when sheet is null then '[1,2]'::jsonb else '[1,2,5]'::jsonb end,'answer_key',sheet)) $$;

-- 현재 계정이 보는 자녀 이름을 쉼표로 이은 것
create function pg_temp.names() returns text language sql as $$
  select coalesce(string_agg(c->>'name',',' order by c->>'name'),'') from jsonb_array_elements(public.family_status()) c $$;
create function pg_temp.task(title text) returns jsonb language sql as $$
  select h from jsonb_array_elements(public.family_status()) c, jsonb_array_elements(c->'homework') h where h->>'title'=$1 $$;

do $$
declare k text; u uuid; s uuid; e uuid; admin uuid; begin
  -- P1은 1·2번 자녀, P2는 3번 자녀의 학부모, P0은 연결이 없는 학부모
  foreach k in array array['admin','P0','P1','P2','G1'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G%' then lower(k)||'-k7@example.invalid' end,case when k not like 'G%' then now() end,k like 'G%');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-k7@example.invalid') returning id into admin;
  foreach k in array array['1','2','3'] loop
    insert into public.students(name,created_by) values('테스트학생'||k,admin) returning id into s;
    insert into fx values('S0'||k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,'S0'||k,'A반',true,admin);
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',admin,'{}',admin) returning id into e;
    insert into fx values('ES0'||k,e);
    u := pg_temp.f(case when k='3' then 'P2' else 'P1' end)::uuid;
    insert into private.guardian_links(student_id,user_id,label,created_by) values(s,u,'학부모 1',admin);
    insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,u,'test','{child_data}');
  end loop;
  insert into private.student_devices(user_id,student_id) values(pg_temp.f('G1')::uuid,pg_temp.f('S01')::uuid);
end $$;

set local role authenticated;
do $$ declare sheet jsonb := '{"version":1,"items":[{"no":1,"type":"choice","answer":"3","points":2},
    {"no":2,"type":"short","answer":["비밀정답"],"points":3},{"no":5,"type":"short","answer":["which"],"points":5}]}'; begin
  perform pg_temp.be('admin');
  perform pg_temp.assign('S01','답 숙제',sheet); perform pg_temp.assign('S01','사진 숙제',null);
  perform pg_temp.assign('S01','안 낸 숙제',sheet); perform pg_temp.assign('S03','남의 숙제',sheet);
end $$;
reset role;
insert into fx select title,id::text from private.study_assignments;
update private.study_assignments set photos=array['x'],submitted_at=now()-interval '1 hour',revision=2 where title='사진 숙제';

set local role authenticated;
do $$ declare got jsonb; begin
  perform pg_temp.be('G1');
  perform pg_temp.send('답 숙제',1,'{"1":"3","2":"틀린답"}');
  assert public.family_status()='[]'::jsonb, '학생 기기에는 학부모 현황과 실명을 주지 않는다';

  perform pg_temp.be('P1');
  assert pg_temp.names()='테스트학생1,테스트학생2', pg_temp.names();
  got := public.family_status();
  assert jsonb_array_length(got#>'{0,homework}')=3 and got#>'{1,homework}'='[]'::jsonb, '숙제가 없는 자녀도 보인다';
  assert (select string_agg(h->>'title',',' order by n) from jsonb_array_elements(got#>'{0,homework}') with ordinality x(h,n))
    ='안 낸 숙제,답 숙제,사진 숙제', '미제출 먼저, 그다음 최근 제출';
  got := pg_temp.task('안 낸 숙제');
  assert got->'submitted_at'='null'::jsonb and got->>'graded'='false' and got->'total'='null'::jsonb;
  got := pg_temp.task('사진 숙제');
  assert got->>'submitted_at' is not null and got->>'graded'='false', '채점 전 제출도 알림 없이 확인된다';
  got := pg_temp.task('답 숙제');
  assert got->>'earned'='2' and got->>'total'='10' and got->>'commented'='false';
  assert (select got @> jsonb_build_object('earned',r->'earned','total',r->'total','correct',r->'correct','count',r->'count')
    from jsonb_array_elements(public.family_results(pg_temp.f('답 숙제')::uuid)) r), '목록과 상세의 점수가 같다';
  assert public.family_status()::text !~ '비밀정답|which|틀린답|남의 숙제|테스트학생3|study-work';

  -- 선생님이 채점을 고치면 목록과 상세가 함께 바뀐다.
  perform pg_temp.be('admin');
  assert public.family_status()='[]'::jsonb, '자녀가 없는 관리자';
  perform public.office_grading('grade',jsonb_build_object('id',pg_temp.f('답 숙제'),'revision',2,'wrong','[5]'::jsonb,'feedback','잘했어요'));
  perform public.office_grading('grade',jsonb_build_object('id',pg_temp.f('사진 숙제'),'revision',2,'wrong','[2]'::jsonb,'feedback',''));
  perform pg_temp.be('P1');
  got := pg_temp.task('답 숙제');
  assert got->>'earned'='5' and got->>'commented'='true'
    and public.family_results(pg_temp.f('답 숙제')::uuid)->0->>'earned'='5';
  got := pg_temp.task('사진 숙제');
  assert got->>'graded'='true' and got->'total'='null'::jsonb and got->>'correct'='1' and got->>'count'='2';

  perform pg_temp.be('P2'); assert pg_temp.names()='테스트학생3' and pg_temp.task('답 숙제') is null;
  perform pg_temp.be('P0'); assert public.family_status()='[]'::jsonb;
end $$;
reset role;

-- 수강이 끝나면 미제출은 빠지고 낸 기록은 남는다.
update public.enrollments set status='ended' where id=pg_temp.f('ES01')::uuid;
set local role authenticated;
do $$ begin perform pg_temp.be('P1'); assert pg_temp.task('안 낸 숙제') is null and pg_temp.task('답 숙제') is not null; end $$;
reset role;
-- 동의를 거두거나 연결을 끊은 자녀만 빠진다.
update private.guardian_consents set withdrawn_at=clock_timestamp() where student_id=pg_temp.f('S01')::uuid;
set local role authenticated;
do $$ begin perform pg_temp.be('P1'); assert pg_temp.names()='테스트학생2', '동의 철회'; end $$;
reset role;
delete from private.guardian_links where student_id=pg_temp.f('S02')::uuid;
set local role authenticated;
do $$ begin perform pg_temp.be('P1'); assert public.family_status()='[]'::jsonb, '연결 해제'; end $$;
set local role anon;
do $$ begin
  begin perform public.family_status(); exception when insufficient_privilege then return; end;
  raise exception '로그인하지 않은 요청이 통과함';
end $$;
reset role;
select 'PASS: K7 children, unsubmitted, score parity, scope, no name leak, ended course, consent' as verification;
rollback;
