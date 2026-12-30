-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9, K4, K5를
-- 적용한 뒤 실행한다. 가상 데이터만 만들고 끝에 되돌린다.
-- K5를 적용하면 답 입력형은 한 번만 낼 수 있어 k4_homework.sql의 재제출 검사는 통과하지 않는다. K4 시험은 K5 적용 전에 한다.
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
create function pg_temp.result(task text) returns jsonb language sql as $$ select public.family_results(pg_temp.f(task)::uuid) $$;
create function pg_temp.assign(who text,title text,sheet jsonb) returns void language sql as $$
  select public.office_homework('assign',jsonb_build_object('subject','math','instructions','','due_at',now()+interval '1 day',
    'title',title,'enrollment_ids',jsonb_build_array(pg_temp.f('E'||who)),'kind',case when sheet is null then 'photo' else 'mixed' end,
    'problems',case when sheet is null then '[1,2]'::jsonb else '[1,2,5]'::jsonb end,'answer_key',sheet)) $$;

do $$
declare k text; u uuid; s uuid; e uuid; admin uuid; begin
  -- P1은 S01, P2는 S02의 학부모, P0은 연결이 없는 학부모, G1b는 다시 받은 코드로 들어온 기기
  foreach k in array array['admin','P0','P1','P2','G1','G1b','G2'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G%' then lower(k)||'-k5@example.invalid' end,case when k not like 'G%' then now() end,k like 'G%');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-k5@example.invalid') returning id into admin;
  foreach k in array array['1','2'] loop
    insert into public.students(name,created_by) values('테스트학생'||k,admin) returning id into s;
    insert into fx values('S0'||k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,'S0'||k,'A반',true,admin);
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',admin,'{}',admin) returning id into e;
    insert into fx values('ES0'||k,e);
    insert into private.guardian_links(student_id,user_id,label,created_by) values(s,pg_temp.f('P'||k)::uuid,'학부모 1',admin);
    insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,pg_temp.f('P'||k)::uuid,'test','{child_data}');
    insert into private.student_devices(user_id,student_id) values(pg_temp.f('G'||k)::uuid,s);
  end loop;
end $$;

set local role authenticated;
do $$ declare sheet jsonb := '{"version":1,"items":[{"no":1,"type":"choice","answer":"3","points":2},
    {"no":2,"type":"short","answer":["비밀정답","Secret Key"],"points":3},{"no":5,"type":"short","answer":["which"],"points":5}]}'; begin
  perform pg_temp.be('admin');
  perform pg_temp.assign('S01','섞임',sheet); perform pg_temp.assign('S01','전부 정답',sheet); perform pg_temp.assign('S01','사진',null);
  perform pg_temp.assign('S01','안 냄',sheet); perform pg_temp.assign('S02','남의 것',sheet);
end $$;
reset role;
insert into fx select title,id::text from private.study_assignments;

set local role authenticated;
do $$ declare got jsonb; msg text; begin
  perform pg_temp.be('G1');
  assert public.family_results()='[]'::jsonb, '채점 전에는 결과가 없다';
  -- 1번 정답, 2번 오답, 5번 비움
  perform pg_temp.send('섞임',1,'{"1":" 3 ","2":"틀린답"}');
  got := pg_temp.result('섞임')->0;
  assert got->>'earned'='2' and got->>'total'='10' and got->'wrong'='[2,5]'::jsonb and got->>'correct'='1' and got->>'count'='3', got::text;
  assert got->'answers'='{"1":"3","2":"틀린답"}'::jsonb and got->'child'='null'::jsonb and got->>'commented'='false';
  -- 앞뒤 공백과 대소문자는 무시하고, 여러 정답 중 하나면 맞다.
  perform pg_temp.send('전부 정답',1,'{"1":"3","2":"  secret KEY ","5":"WHICH"}');
  got := pg_temp.result('전부 정답')->0;
  assert got->>'earned'='10' and got->'wrong'='[]'::jsonb, got::text;
  got := public.family_homework('get',jsonb_build_object('id',pg_temp.f('섞임')))->0;
  assert got->>'graded'='true' and got->>'revision'='2', '제출과 채점은 한 번에 저장된다';
  begin
    perform pg_temp.send('섞임',2,'{"1":"3","2":"비밀정답","5":"which"}');
    raise exception using errcode='XX000', message='채점 뒤 다시 냄';
  exception when raise_exception then get stacked diagnostics msg=message_text; assert msg like '%채점이 끝난%', msg; end;
  -- 목록에는 채점된 것만, 정답은 어디에도 없다.
  got := public.family_results();
  assert jsonb_array_length(got)=2 and not (got->0 ? 'answers') and pg_temp.result('안 냄')='[]'::jsonb;
  assert (got::text||pg_temp.result('섞임')::text||public.family_homework('list')::text
    ||public.family_homework('get',jsonb_build_object('id',pg_temp.f('섞임')))::text
    ||public.family_homework('get',jsonb_build_object('id',pg_temp.f('안 냄')))::text) !~* '비밀정답|secret|which', '정답이 새어 나감';
  assert pg_temp.result('남의 것')='[]'::jsonb;
  assert (got::text||pg_temp.result('섞임')::text) not like '%테스트학생%', '학생 기기에는 실명을 주지 않는다';
  perform pg_temp.be('G2');
  perform pg_temp.send('남의 것',1,'{"1":"1"}');
  assert pg_temp.result('남의 것')->0->>'earned'='0' and pg_temp.result('섞임')='[]'::jsonb;
end $$;
reset role;
-- 사진은 S4에서 선생님이 채점한다.
update private.study_assignments set photos=array['x'],submitted_at=now(),revision=2 where id=pg_temp.f('사진')::uuid;

set local role authenticated;
do $$ declare got jsonb; begin
  perform pg_temp.be('G1'); assert pg_temp.result('사진')='[]'::jsonb, '사진은 자동으로 채점하지 않는다';
  perform pg_temp.be('admin');
  assert public.family_results()='[]'::jsonb, '관리자에게는 학생 결과를 이 함수로 열지 않는다';
  assert public.office_grading('compare',jsonb_build_object('id',pg_temp.f('섞임'),'revision',2))->'wrong'='[2,5]'::jsonb, '운영실 대조와 같다';
  perform public.office_grading('grade',jsonb_build_object('id',pg_temp.f('섞임'),'revision',2,'wrong','[5]'::jsonb,'feedback','2번은 맞는 답이에요'));
  perform public.office_grading('grade',jsonb_build_object('id',pg_temp.f('사진'),'revision',2,'wrong','[2]'::jsonb,'feedback',''));
  perform pg_temp.be('G1');
  got := pg_temp.result('섞임')->0;
  assert got->>'earned'='5' and got->>'feedback'='2번은 맞는 답이에요' and got->>'commented'='true', '고친 채점이 점수에 반영된다';
  got := pg_temp.result('사진')->0;
  assert got->'earned'='null'::jsonb and got->'total'='null'::jsonb and got->>'correct'='1' and got->>'count'='2', got::text;

  -- 학부모는 연결된 자녀만 본다. 남의 결과와 없는 결과는 똑같이 빈 목록이다.
  perform pg_temp.be('P1');
  got := public.family_results();
  assert jsonb_array_length(got)=3 and got->0->>'child'='테스트학생1' and pg_temp.result('섞임')->0->>'earned'='5';
  assert pg_temp.result('섞임')::text !~* '비밀정답|secret|which', '학부모에게도 정답은 싣지 않는다';
  assert pg_temp.result('남의 것')='[]'::jsonb and public.family_results(gen_random_uuid())='[]'::jsonb;
  perform pg_temp.be('P2'); assert jsonb_array_length(public.family_results())=1 and pg_temp.result('섞임')='[]'::jsonb;
  perform pg_temp.be('P0'); assert public.family_results()='[]'::jsonb and pg_temp.result('섞임')='[]'::jsonb;
end $$;
reset role;

-- 코드를 다시 받으면 옛 기기는 못 보고 새 기기는 본다.
update private.student_devices set user_id=pg_temp.f('G1b')::uuid where user_id=pg_temp.f('G1')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('G1'); assert public.family_results()='[]'::jsonb, '끊긴 기기';
  perform pg_temp.be('G1b'); assert jsonb_array_length(public.family_results())=3;
end $$;
reset role;
-- 동의를 거두면 학생과 학부모 모두 못 본다.
update private.guardian_consents set withdrawn_at=clock_timestamp() where student_id=pg_temp.f('S01')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('P1'); assert public.family_results()='[]'::jsonb and pg_temp.result('섞임')='[]'::jsonb, '동의 철회 뒤 학부모';
  perform pg_temp.be('G1b'); assert public.family_results()='[]'::jsonb, '동의 철회 뒤 학생';
end $$;
set local role anon;
do $$ begin
  begin perform public.family_results(); exception when insufficient_privilege then return; end;
  raise exception '로그인하지 않은 요청이 통과함';
end $$;
reset role;
select 'PASS: K5 auto grading, score, no answer leak, teacher regrade, parent scope, reissue, consent' as verification;
rollback;
