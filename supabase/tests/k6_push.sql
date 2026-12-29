-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9, K4, K5, K7, K8, K6을
-- 적용한 뒤 실행한다. 가상 데이터만 만들고 끝에 되돌린다.
begin;
set local plpgsql.check_asserts = on;
create temp table fx (k text primary key, v text not null) on commit drop;
grant select on fx to authenticated;
create function pg_temp.f(text) returns text language sql stable as $$ select v from pg_temp.fx where k=$1 $$;
create function pg_temp.be(who text) returns void language plpgsql as $$ begin
  assert pg_temp.f(who) is not null, 'unknown account '||who;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.f(who),'session_id',pg_temp.f('s:'||who),
    'role','authenticated')::text,true);
end $$;
create function pg_temp.push(action text,device text) returns jsonb language sql as $$
  select public.family_push(action,jsonb_build_object('endpoint',device,
    'keys',jsonb_build_object('p256dh',repeat('A',87),'auth',repeat('b',22)))) $$;
create function pg_temp.url(device text) returns text language sql as $$ select 'https://fcm.googleapis.com/fcm/send/'||device $$;
create function pg_temp.assign(who text[],title text,request uuid default null) returns void language sql as $$
  select public.office_homework('assign',jsonb_build_object('subject','math','instructions','','due_at',timestamptz '2099-01-01',
    'title',title,'enrollment_ids',(select jsonb_agg(pg_temp.f('E'||w)) from unnest(who) w),'kind','short','problems','[1]'::jsonb,
    'answer_key','{"version":1,"items":[{"no":1,"type":"short","answer":["비밀정답"],"points":1}]}'::jsonb,'request_id',request)) $$;
create function pg_temp.refused(command text) returns boolean language plpgsql as $$ begin
  execute command; return false;
exception when raise_exception or insufficient_privilege then return true; end $$;
-- 앱 서버가 꺼낸 것을 "기기:종류"로 이은 것
create function pg_temp.take() returns text language sql as $$
  select coalesce(string_agg(x,',' order by x),'') from (select regexp_replace(t->>'endpoint','^.*/','')||':'||(t->>'kind') as x
    from jsonb_array_elements(public.family_push_relay('시험용 값','take')) t) y $$;

do $$
declare k text; u uuid; s uuid; e uuid; admin uuid; begin
  -- P1·Q1은 1번 자녀의 학부모 둘, P1은 2번 자녀도, P3은 3번 자녀, P4는 동의가 없는 4번 자녀, P0은 연결이 없는 계정
  foreach k in array array['admin','P0','P1','Q1','P3','P4','G1'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G%' then lower(k)||'-k6@example.invalid' end,case when k not like 'G%' then now() end,k like 'G%');
    insert into fx values(k,u);
    insert into auth.sessions(user_id) values(u) returning id into s;
    insert into fx values('s:'||k,s);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-k6@example.invalid') returning id into admin;
  foreach k in array array['1','2','3','4'] loop
    insert into public.students(name,created_by) values('테스트학생'||k,admin) returning id into s;
    insert into fx values('S0'||k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,'S0'||k,'A반',true,admin);
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',admin,'{}',admin) returning id into e;
    insert into fx values('ES0'||k,e);
    u := pg_temp.f(case k when '3' then 'P3' when '4' then 'P4' else 'P1' end)::uuid;
    insert into private.guardian_links(student_id,user_id,label,created_by) values(s,u,'학부모 1',admin);
    if k<>'4' then
      insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,u,'test','{child_data}');
    end if;
  end loop;
  insert into private.guardian_links(student_id,user_id,label,created_by) values(pg_temp.f('S01')::uuid,pg_temp.f('Q1')::uuid,'학부모 2',admin);
  insert into private.student_devices(user_id,student_id) values(pg_temp.f('G1')::uuid,pg_temp.f('S01')::uuid);
end $$;
insert into private.family_push_config(token_sha256) values(encode(sha256(convert_to('시험용 값','UTF8')),'hex'));

-- 구독 등록 권한과 형식
set local role authenticated;
do $$ declare bad text; begin
  perform pg_temp.be('admin'); perform pg_temp.assign(array['S01'],'구독 전 숙제');
  perform pg_temp.be('G1');
  assert pg_temp.refused($q$select pg_temp.push('subscribe',pg_temp.url('g1'))$q$), '학생 기기는 등록할 수 없다';
  perform pg_temp.be('P0');
  assert pg_temp.refused($q$select pg_temp.push('subscribe',pg_temp.url('p0'))$q$), '연결이 없는 계정';
  perform pg_temp.be('P1');
  foreach bad in array array['http://fcm.googleapis.com/x','https://fcm.googleapis.com','https://fcm.googleapis.com.evil.example/x',
      'https://evil.example/fcm.googleapis.com/x','https://a@fcm.googleapis.com/x','https://fcm.googleapis.com:8080/x',
      'https://127.0.0.1/x','https://push.apple.com.evil.example/x','https://fcm.googleapis.com/x#y','https://fcm.googleapis.com/a b'] loop
    assert pg_temp.refused(format($q$select pg_temp.push('subscribe',%L)$q$,bad)), bad;
  end loop;
  assert pg_temp.refused($q$select public.family_push('subscribe',jsonb_build_object('endpoint',pg_temp.url('x'),'keys','{}'::jsonb))$q$);
  assert pg_temp.refused($q$select public.family_push('subscribe','{}')$q$);
  perform pg_temp.push('subscribe','https://web.push.apple.com/apple');
  assert pg_temp.push('status','https://web.push.apple.com/apple')='true'::jsonb;
  perform pg_temp.push('unsubscribe','https://web.push.apple.com/apple');
  assert pg_temp.push('status','https://web.push.apple.com/apple')='false'::jsonb;

  perform pg_temp.push('subscribe',pg_temp.url('p1a')); perform pg_temp.push('subscribe',pg_temp.url('p1b'));
  perform pg_temp.be('P3'); perform pg_temp.push('subscribe',pg_temp.url('p3'));
  -- 다른 계정의 기기는 있는지도 알 수 없고 지울 수도 없다.
  assert pg_temp.push('status',pg_temp.url('p1a'))='false'::jsonb;
  perform pg_temp.push('unsubscribe',pg_temp.url('p1a'));
  perform pg_temp.be('P4'); perform pg_temp.push('subscribe',pg_temp.url('p4'));
  perform pg_temp.be('P1'); assert pg_temp.push('status',pg_temp.url('p1a'))='true'::jsonb, '남이 지울 수 없다';
  -- 같은 기기에서 다른 학부모로 로그인해 켜면 옮겨진다.
  perform pg_temp.be('P3'); perform pg_temp.push('subscribe',pg_temp.url('moved'));
  perform pg_temp.be('Q1'); perform pg_temp.push('subscribe',pg_temp.url('moved'));
  perform pg_temp.be('P3'); assert pg_temp.push('status',pg_temp.url('moved'))='false'::jsonb;
  -- 표와 서버용 함수를 앱 계정이 직접 쓸 수 없다.
  assert pg_temp.refused('select 1 from private.family_push_devices') and pg_temp.refused('select 1 from private.family_push_events')
    and pg_temp.refused('select 1 from private.family_push_config');
  assert pg_temp.refused($q$select public.family_push_relay('시험용 값','take')$q$);
end $$;
reset role;
set local role anon;
do $$ begin
  assert pg_temp.refused($q$select public.family_push_relay('틀린 값','take')$q$) and pg_temp.refused($q$select public.family_push_relay(null,'take')$q$)
    and pg_temp.refused($q$select public.family_push_relay('시험용 값','devices')$q$), '서버 값을 알아야 한다';
  assert pg_temp.refused($q$select public.family_push('status','{"endpoint":"x"}')$q$);
  assert pg_temp.take()='', '구독 전에 저장된 숙제는 대기열에 없다';
end $$;
reset role;

-- 출제: 두 자녀에게 한꺼번에 내도 기기마다 한 번. 같은 요청을 다시 보내도 늘지 않는다.
set local role authenticated;
do $$ declare again uuid := gen_random_uuid(); begin
  perform pg_temp.be('admin');
  perform pg_temp.assign(array['S01','S02','S04'],'함께 낸 숙제',again); perform pg_temp.assign(array['S01','S02','S04'],'함께 낸 숙제',again);
end $$;
reset role;
do $$ begin assert (select count(*) from private.family_push_events)=2, '동의 없는 자녀는 빠지고 재전송은 세지 않는다'; end $$;
insert into fx select 'T:'||e.student_id,a.id from private.study_assignments a join public.enrollments e on e.id=a.enrollment_id where a.title='함께 낸 숙제';
set local role anon;
do $$ begin
  assert pg_temp.take()='moved:assign,p1a:assign,p1b:assign', '자녀 1의 학부모 둘';
  assert pg_temp.take()='', '두 번 꺼내지 않는다';
end $$;
reset role;

-- 제출: 처음 낼 때만. 알림 준비가 실패해도 제출은 저장된다.
insert into fx select 'T1',pg_temp.f('T:'||pg_temp.f('S01'));
insert into fx select 'T2',pg_temp.f('T:'||pg_temp.f('S02'));
set local role authenticated;
do $$ begin
  perform pg_temp.be('G1');
  perform public.family_homework('submit',jsonb_build_object('id',pg_temp.f('T1'),'revision',1,'answers','{"1":"답"}'::jsonb));
end $$;
reset role;
update private.study_assignments set submitted_at=clock_timestamp() where id=pg_temp.f('T1')::uuid;
do $$ begin assert (select string_agg(kind,',') from private.family_push_events)='submit', '다시 내도 한 번'; end $$;
-- 앱 서버에 이름·제목·정답·학생 번호를 주지 않는다.
do $$ declare raw text := public.family_push_relay('시험용 값','take')::text; begin
  assert raw like '%"submit"%' and raw !~ '테스트학생|함께 낸|비밀정답|S01' and raw not like '%'||pg_temp.f('S01')||'%';
end $$;

create function pg_temp.broken() returns trigger language plpgsql as $$ begin raise exception '일부러 낸 오류'; end $$;
create trigger k6_broken before insert on private.family_push_events for each row execute function pg_temp.broken();
set local client_min_messages = error;
update private.study_assignments set submitted_at=clock_timestamp(),answers='{"1":"답"}' where id=pg_temp.f('T2')::uuid;
insert into private.study_reports(student_id,period,period_start,period_end,stats,published_at)
  values(pg_temp.f('S01')::uuid,'week','2020-01-06','2020-01-12','{}',now());
do $$ begin
  assert (select submitted_at is not null from private.study_assignments where id=pg_temp.f('T2')::uuid)
    and exists(select 1 from private.study_reports where period_start='2020-01-06'), '알림이 실패해도 저장된다';
  assert not exists(select 1 from private.family_push_events);
end $$;
drop trigger k6_broken on private.family_push_events;
reset client_min_messages;

-- 코멘트: 새 코멘트만. 공지: 대상 학생만. 리포트: 발행된 것만.
insert into fx select 'R1',revision::text from private.study_assignments where id=pg_temp.f('T1')::uuid;
set local role authenticated;
do $$ declare t text := pg_temp.f('T1'); r integer := pg_temp.f('R1')::integer; begin
  perform pg_temp.be('admin');
  perform public.office_grading('grade',jsonb_build_object('id',t,'revision',r,'wrong','[]'::jsonb,'feedback',''));
  perform public.office_grading('grade',jsonb_build_object('id',t,'revision',r+1,'wrong','[]'::jsonb,'feedback','잘했어요'));
  perform public.office_grading('grade',jsonb_build_object('id',t,'revision',r+2,'wrong','[1]'::jsonb,'feedback','잘했어요'));
end $$;
reset role;
do $$ begin assert (select string_agg(kind,',') from private.family_push_events)='comment', '빈 코멘트와 같은 코멘트는 알리지 않는다'; end $$;
set local role anon;
do $$ begin assert pg_temp.take()='moved:comment,p1a:comment,p1b:comment'; end $$;
reset role;
set local role authenticated;
do $$ begin
  perform pg_temp.be('admin');
  perform public.office_notices('publish',jsonb_build_object('target','student','subject','math','student_id',pg_temp.f('S03'),'title','한 명 공지','body','내용'));
end $$;
reset role;
set local role anon;
do $$ begin assert pg_temp.take()='p3:notice', '대상이 아닌 학부모는 받지 않는다'; end $$;
reset role;
insert into private.study_reports(student_id,period,period_start,period_end,stats) values(pg_temp.f('S03')::uuid,'week','2020-01-13','2020-01-19','{}');
do $$ begin assert not exists(select 1 from private.family_push_events), '발행 전 리포트'; end $$;
do $$ begin perform private.publish_reports('2026-05-31'); end $$;
set local role anon;
do $$ begin assert pg_temp.take()='moved:report,p1a:report,p1b:report,p3:report', '주간·월간이 함께 나와도 한 번'; end $$;
reset role;

-- 1시간이 지나면 버린다. 저장한 뒤 연결·동의·재원·로그인이 바뀌면 보내지 않는다.
insert into private.family_push_events(student_id,kind,created_at) values(pg_temp.f('S03')::uuid,'notice',now()-interval '61 minutes');
set local role anon;
do $$ begin assert pg_temp.take()='', '늦은 알림'; end $$;
reset role;
do $$ begin assert not exists(select 1 from private.family_push_events); end $$;
insert into private.family_push_events(student_id,kind) select pg_temp.f(s)::uuid,'notice' from unnest(array['S01','S02','S03']) s;
update public.students set status='ended' where id=pg_temp.f('S03')::uuid;
update private.guardian_consents set withdrawn_at=clock_timestamp() where student_id=pg_temp.f('S02')::uuid;
delete from private.guardian_links where student_id=pg_temp.f('S01')::uuid and user_id=pg_temp.f('Q1')::uuid;
delete from auth.sessions where id=pg_temp.f('s:P1')::uuid;
set local role anon;
do $$ begin assert pg_temp.take()='', '퇴원·철회·해제·로그아웃'; end $$;
reset role;
do $$ begin assert not exists(select 1 from private.family_push_devices where user_id=pg_temp.f('P1')::uuid), '로그아웃하면 구독도 지워진다'; end $$;

-- 없어진 구독 정리와 계정당 5대
set local role authenticated;
do $$ begin
  perform pg_temp.be('P3');
  for n in 1..6 loop perform pg_sleep(0.003); perform pg_temp.push('subscribe',pg_temp.url('many'||n)); end loop;
  assert pg_temp.push('status',pg_temp.url('p3'))='false'::jsonb and pg_temp.push('status',pg_temp.url('many1'))='false'::jsonb
    and pg_temp.push('status',pg_temp.url('many6'))='true'::jsonb;
end $$;
reset role;
do $$ begin
  perform public.family_push_relay('시험용 값','drop',array[pg_temp.url('many6')]);
  assert (select count(*) from private.family_push_devices where user_id=pg_temp.f('P3')::uuid)=4;
end $$;
select 'PASS: K6 subscribe scope, endpoint hosts, five kinds, once per device, failure isolation, stale, consent, logout, cleanup' as verification;
rollback;
