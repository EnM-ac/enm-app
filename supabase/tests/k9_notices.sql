-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9를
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
create function pg_temp.titles() returns text language sql as $$
  select coalesce(string_agg(x->>'title',',' order by x->>'title'),'') from jsonb_array_elements(public.family_notices()) x $$;

do $$
declare k text; u uuid; s uuid; admin uuid; begin
  foreach k in array array['admin','P1','P2','old','stranger','G1','G2','G0'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G_' then lower(k)||'-k9@example.invalid' end,case when k not like 'G_' then now() end,k like 'G_');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math,english}','admin-k9@example.invalid') returning id into admin;
  foreach k in array array['S01','S02','S03'] loop
    insert into public.students(name,created_by) values('테스트학생'||k,admin) returning id into s;
    insert into fx values(k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,k,case k when 'S01' then 'A반' else 'B반' end,true,admin);
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by)
      values(s,case k when 'S02' then 'english' else 'math' end,admin,'{}',admin);
  end loop;
  insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by)
    values(pg_temp.f('S01')::uuid,'english',admin,'{}',admin);
  -- P1은 S01·S02의 학부모, P2는 S02의 학부모, old는 동의 없이 예전 방식으로 S03에 연결됐다.
  insert into private.guardian_links(student_id,user_id,label,created_by) values
    (pg_temp.f('S01')::uuid,pg_temp.f('P1')::uuid,'학부모 1',admin),
    (pg_temp.f('S02')::uuid,pg_temp.f('P1')::uuid,'학부모 1',admin),
    (pg_temp.f('S02')::uuid,pg_temp.f('P2')::uuid,'학부모 2',admin),
    (pg_temp.f('S03')::uuid,pg_temp.f('old')::uuid,'학부모 1',admin);
  insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items)
    select student_id,user_id,'test','{child_data}' from private.guardian_links where user_id<>pg_temp.f('old')::uuid;
  insert into private.student_devices(user_id,student_id) values
    (pg_temp.f('G1')::uuid,pg_temp.f('S01')::uuid),(pg_temp.f('G2')::uuid,pg_temp.f('S02')::uuid);
  -- 받는 수강이 없는 공지와 예약된 공지는 아무에게도 보이면 안 된다.
  insert into private.notices(author_id,title,body,published_at) values(admin,'주인 없음','x',now()),(admin,'초안','x',null);
  with n as (insert into private.notices(author_id,title,body,published_at) values(admin,'예약','x',now()+interval '1 day') returning id)
    insert into private.notice_recipients select n.id,e.id from n,public.enrollments e;
end $$;

set local role anon;
do $$ begin
  begin perform public.family_notices(); raise exception using errcode='XX000',message='anon allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- 실제 S6 게시 함수로 올린다.
set local role authenticated;
do $$ begin
  perform pg_temp.be('admin');
  perform public.office_notices('publish','{"target":"all","title":"1전체","body":"본문"}');
  perform public.office_notices('publish','{"target":"subject","subject":"english","title":"2영어","body":"본문"}');
  perform public.office_notices('publish','{"target":"class","subject":"math","class_name":"A반","title":"3A반","body":"본문"}');
  perform public.office_notices('publish',jsonb_build_object('target','student','subject','english','student_id',pg_temp.f('S02'),'title','4개인','body','둘째 학생만'));
  assert pg_temp.titles()='1전체,2영어,3A반,4개인', '관리자는 게시된 공지 전부: '||pg_temp.titles();
end $$;
reset role;
insert into fx select 'only', id::text from private.notices where title='4개인';

set local role authenticated;
do $$ declare one jsonb; begin
  perform pg_temp.be('G1'); assert pg_temp.titles()='1전체,2영어,3A반', 'S01: '||pg_temp.titles();
  assert public.family_notices(pg_temp.f('only')::uuid)='[]'::jsonb, '남의 공지를 번호로 열 수 없다';
  assert not exists(select 1 from jsonb_array_elements(public.family_notices()) x where x ? 'body' or x->'children'<>'[]'::jsonb);
  perform pg_temp.be('G2'); assert pg_temp.titles()='1전체,2영어,4개인', 'S02: '||pg_temp.titles();
  one := public.family_notices(pg_temp.f('only')::uuid);
  assert jsonb_array_length(one)=1 and one #>> '{0,body}'='둘째 학생만';
  perform pg_temp.be('P1'); assert pg_temp.titles()='1전체,2영어,3A반,4개인', 'P1: '||pg_temp.titles();
  assert (select x->'children' from jsonb_array_elements(public.family_notices()) x where x->>'title'='1전체')='["S01","S02"]'::jsonb;
  assert (select x->'children' from jsonb_array_elements(public.family_notices()) x where x->>'title'='3A반')='["S01"]'::jsonb;
  perform pg_temp.be('P2'); assert pg_temp.titles()='1전체,2영어,4개인', 'P2: '||pg_temp.titles();
  perform pg_temp.be('old'); assert pg_temp.titles()='', '동의가 없으면 보이지 않는다';
  perform pg_temp.be('stranger'); assert pg_temp.titles()='';
  perform pg_temp.be('G0'); assert pg_temp.titles()='', '코드를 넣지 않은 기기';
end $$;
reset role;
update private.guardian_consents set withdrawn_at=clock_timestamp();
set local role authenticated;
do $$ begin
  perform pg_temp.be('G1'); assert pg_temp.titles()='', '동의 철회 뒤 학생';
  perform pg_temp.be('P1'); assert pg_temp.titles()='', '동의 철회 뒤 학부모';
end $$;
reset role;
select 'PASS: K9 notice recipients, direct id, consent, drafts and scheduled notices' as verification;
rollback;
