-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9, K4, K5, K7, K8을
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

-- 현재 계정이 보는 자녀의 리포트 한 건
create function pg_temp.report(child text,period text) returns jsonb language sql as $$
  select r from jsonb_array_elements(public.family_reports()) c, jsonb_array_elements(c->'reports') r
  where c->>'name'=$1 and r->>'period'=$2 $$;
create function pg_temp.due(task text,due text,sent text default null) returns void language sql as $$
  update private.study_assignments set due_at=(due||'+09')::timestamptz,
    submitted_at=coalesce((sent||'+09')::timestamptz,submitted_at) where title=task $$;

do $$
declare k text; u uuid; s uuid; e uuid; admin uuid; begin
  -- P1은 1·2번 자녀, P2는 3번 자녀의 학부모, P0은 연결이 없는 학부모
  foreach k in array array['admin','P0','P1','P2','G1'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G%' then lower(k)||'-k8@example.invalid' end,case when k not like 'G%' then now() end,k like 'G%');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-k8@example.invalid') returning id into admin;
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

-- 2번 자녀는 수학 한 과목만 듣고 담당 강사가 있다. 1번 자녀는 끝난 영어 수강이 하나 더 있다.
do $$ declare u uuid := gen_random_uuid(); s uuid; e uuid; begin
  insert into auth.users(id,email,email_confirmed_at) values(u,'teacher-k8@example.invalid',now());
  insert into fx values('teacher',u);
  insert into public.staff(name,role,subjects,email) values('테스트강사','teacher','{math}','teacher-k8@example.invalid') returning id into s;
  update public.enrollments set teacher_id=s where id=pg_temp.f('ES02')::uuid;
  insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by)
    select student_id,'english',teacher_id,'{}',created_by from public.enrollments where id=pg_temp.f('ES01')::uuid returning id into e;
  insert into fx values('EN01',e);
  -- 재원 중이지만 연결된 보호자의 동의가 없는 학생. 리포트를 만들지 않는다.
  insert into public.students(name,created_by) select '테스트학생4',created_by from public.students where id=pg_temp.f('S01')::uuid returning id into s;
  insert into fx values('S04',s);
  insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by)
    select s,'math',teacher_id,'{}',created_by from public.enrollments where id=pg_temp.f('ES01')::uuid;
end $$;

set local role authenticated;
do $$ declare t text; sheet jsonb := '{"version":1,"items":[{"no":1,"type":"choice","answer":"3","points":2},
    {"no":2,"type":"short","answer":["비밀정답"],"points":3},{"no":5,"type":"short","answer":["which"],"points":5}]}'; begin
  perform pg_temp.be('admin');
  perform pg_temp.assign('S01','답 숙제',sheet);
  foreach t in array array['사진 숙제','안 낸 숙제','다음 주 숙제','지난주 숙제','영어 숙제','끝난 과목 미제출'] loop
    perform pg_temp.assign('S01',t,null);
  end loop;
  perform pg_temp.assign('S03','남의 숙제',null);
end $$;
reset role;
insert into fx select title,id::text from private.study_assignments;
set local role authenticated;
do $$ begin perform pg_temp.be('G1'); perform pg_temp.send('답 숙제',1,'{"1":"3","2":"틀린답"}'); end $$;
reset role;

-- 2026-05-31은 일요일이면서 말일이다. 기한 경계는 한국 시각 22시다.
update private.study_assignments set enrollment_id=pg_temp.f('EN01')::uuid where title in ('영어 숙제','끝난 과목 미제출');
update public.enrollments set status='ended' where id=pg_temp.f('EN01')::uuid;
do $$ begin
  perform pg_temp.due('답 숙제','2026-05-31 22:00');
  perform pg_temp.due('사진 숙제','2026-05-26 22:00','2026-05-25 20:00');
  perform pg_temp.due('안 낸 숙제','2026-05-27 22:00');
  perform pg_temp.due('다음 주 숙제','2026-05-31 22:01');
  perform pg_temp.due('지난주 숙제','2026-05-24 22:00','2026-05-24 21:00');
  perform pg_temp.due('영어 숙제','2026-05-28 22:00','2026-05-28 21:00');
  perform pg_temp.due('끝난 과목 미제출','2026-05-29 22:00');
  perform pg_temp.due('남의 숙제','2026-05-29 22:00');
  update private.study_assignments set graded_at=now(),wrong='{2}',feedback='풀이가 좋아요' where title='사진 숙제';

  assert private.publish_reports('2026-05-30')=0, '일요일도 말일도 아닌 날';
  begin
    perform private.publish_reports((now() at time zone 'Asia/Seoul')::date+1);
    raise exception 'early';
  exception when raise_exception then assert sqlerrm like '리포트는 마지막 날%', sqlerrm; end;
  assert private.publish_reports('2026-05-31')=6, '동의한 학생 3명의 주간과 월간';
  assert not exists(select from private.study_reports where student_id=pg_temp.f('S04')::uuid), '동의가 없는 학생';
  assert private.publish_reports('2026-05-31')=0, '다시 실행해도 더 만들지 않는다';
end $$;

set local role authenticated;
do $$ declare r jsonb; m jsonb; begin
  perform pg_temp.be('P1');
  assert (select string_agg(c->>'name',',' order by n) from jsonb_array_elements(public.family_reports()) with ordinality x(c,n))
    ='테스트학생1,테스트학생2';
  r := pg_temp.report('테스트학생1','week');
  assert r->>'period_start'='2026-05-25' and r->>'period_end'='2026-05-31' and r->>'note'='', r::text;
  -- 손으로 센 값. 답 숙제 1/3문제 2/10점(늦게 냄), 사진 숙제 1/2문제, 안 낸 숙제 1개
  assert r#>'{subjects,math}'='{"assigned":3,"submitted":2,"late":1,"graded":2,"questions":5,"correct":2,"earned":2,"total":10}'::jsonb, r::text;
  assert r#>'{subjects,english}'='{"assigned":1,"submitted":1,"late":0,"graded":0,"questions":0,"correct":0,"earned":null,"total":null}'::jsonb, r::text;
  assert jsonb_array_length(r->'comments')=1 and r#>>'{comments,0,id}'=pg_temp.f('사진 숙제');
  m := pg_temp.report('테스트학생1','month');
  assert m->>'period_start'='2026-05-01' and m#>>'{subjects,math,assigned}'='4' and m#>>'{subjects,math,submitted}'='3', m::text;
  assert (select sum((x->>'earned')::int)=(r#>>'{subjects,math,earned}')::int and sum((x->>'total')::int)=(r#>>'{subjects,math,total}')::int
      and sum((x->>'correct')::int)=(r#>>'{subjects,math,correct}')::int and sum((x->>'count')::int)=(r#>>'{subjects,math,questions}')::int
    from jsonb_array_elements(public.family_results()) x where x->>'title' in ('답 숙제','사진 숙제')), 'K5 결과와 같은 점수';
  assert pg_temp.report('테스트학생2','week')->'subjects'='{}'::jsonb, '숙제가 없어도 발행한다';
  assert public.family_reports()::text !~ '비밀정답|which|틀린답|테스트학생3|풀이가 좋아요';

  -- S5: 한 과목 학생은 담당 강사가, 두 과목 학생은 관리자만 의견을 쓴다.
  perform pg_temp.be('teacher');
  m := public.office_reports('list');
  assert jsonb_array_length(m)=2 and not exists(select from jsonb_array_elements(m) x where x->>'student_id'<>pg_temp.f('S02')), m::text;
  perform public.office_reports('note',jsonb_build_object('id',m#>>'{0,id}','revision',1,'teacher_note','강사 의견'));
  perform pg_temp.be('admin');
  assert public.family_reports()='[]'::jsonb and jsonb_array_length(public.office_reports('list'))=6;
  perform public.office_reports('note',jsonb_build_object('id',r->>'id','revision',1,'teacher_note','관리자 의견'));
  perform public.office_grading('grade',jsonb_build_object('id',pg_temp.f('답 숙제'),'revision',2,'wrong','[]'::jsonb,'feedback',''));
end $$;
reset role;
do $$ begin assert private.publish_reports('2026-05-31')=0; assert private.publish_reports('2026-06-07')=3; end $$;
set local role authenticated;
do $$ declare r jsonb; begin
  perform pg_temp.be('P1');
  r := public.family_reports();
  assert r::text like '%강사 의견%' and r::text like '%관리자 의견%', '의견은 다시 실행해도 남는다';
  select x into r from jsonb_array_elements(r#>'{0,reports}') x where x->>'period_end'='2026-05-31' and x->>'period'='week';
  assert r#>>'{subjects,math,earned}'='2', '발행한 점수는 재채점으로 바뀌지 않는다';
  assert public.family_reports()#>>'{0,reports,0,subjects,math,assigned}'='1', '22시 뒤 기한은 다음 주에 들어간다';
  perform pg_temp.be('P2'); assert public.family_reports()::text !~ '테스트학생[12]|의견';
  perform pg_temp.be('P0'); assert public.family_reports()='[]'::jsonb;
  perform pg_temp.be('G1'); assert public.family_reports()='[]'::jsonb, '학생 기기';
  begin perform private.publish_reports('2026-05-31'); raise exception 'open';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update private.study_reports set published_at=null where student_id=pg_temp.f('S02')::uuid;
update private.guardian_consents set withdrawn_at=clock_timestamp() where student_id=pg_temp.f('S01')::uuid;
set local role authenticated;
do $$ declare r jsonb; begin
  perform pg_temp.be('P1'); r := public.family_reports();
  assert jsonb_array_length(r)=1 and r#>'{0,reports}'='[]'::jsonb, '동의 철회와 발행 전 리포트';
end $$;
reset role;
do $$ declare old integer; begin
  select count(*) into old from private.study_reports where student_id=pg_temp.f('S01')::uuid;
  assert private.publish_reports('2026-06-14')=2, '동의를 철회한 재원생의 리포트는 만들지 않는다';
  assert old=3 and (select count(*) from private.study_reports where student_id=pg_temp.f('S01')::uuid)=old, '이미 낸 리포트는 그대로';
  insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items)
    values(pg_temp.f('S01')::uuid,pg_temp.f('P1')::uuid,'test','{child_data}');
  assert private.publish_reports('2026-06-21')=3, '다시 동의하면 다음 리포트부터 만든다';
end $$;
set local role anon;
do $$ begin
  begin perform public.family_reports(); exception when insufficient_privilege then return; end;
  raise exception '로그인하지 않은 요청이 통과함';
end $$;
reset role;
select 'PASS: K8 week, month, boundary, score parity, rerun, S5 note, frozen, scope, consent' as verification;
rollback;
