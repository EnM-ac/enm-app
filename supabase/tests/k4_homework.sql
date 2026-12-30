-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 기존 스키마, F1, S1~S6, K2, K9, K4를
-- 적용한 뒤 실행한다. 가상 데이터만 만들고 끝에 되돌린다.
begin;
set local plpgsql.check_asserts = on;
create temp table fx (k text primary key, v text not null) on commit drop;
grant select,insert on fx to authenticated;
grant select,insert,delete on storage.objects to authenticated;
create function pg_temp.f(text) returns text language sql stable as $$ select v from pg_temp.fx where k=$1 $$;
create function pg_temp.be(who text) returns void language plpgsql as $$ begin
  assert pg_temp.f(who) is not null, 'unknown account '||who;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.f(who),'role','authenticated')::text,true);
end $$;
create function pg_temp.reject(act text,p jsonb,expected text) returns void language plpgsql as $$
declare msg text; begin
  begin perform public.family_homework(act,p);
  exception when raise_exception then
    get stacked diagnostics msg = message_text;
    assert msg like '%'||expected||'%', 'wrong refusal: '||msg; return; end;
  raise exception using errcode='XX000', message='unexpectedly allowed '||act;
end $$;
create function pg_temp.path(who text,task text) returns text language sql volatile as $$
  select pg_temp.f(who)||'/'||pg_temp.f(task)||'/'||gen_random_uuid()||'.jpg' $$;
create function pg_temp.put(who text,name text,kind text default 'image/jpeg') returns void language sql as $$
  insert into storage.objects(bucket_id,name,owner_id,metadata) values('study-work',name,pg_temp.f(who),jsonb_build_object('mimetype',kind,'size',1000)) $$;
create function pg_temp.no_put(who text,name text) returns void language plpgsql as $$ begin
  begin perform pg_temp.put(who,name); exception when insufficient_privilege then return; end;
  raise exception using errcode='XX000', message='upload allowed '||name;
end $$;

do $$
declare k text; u uuid; s uuid; e uuid; admin uuid; begin
  foreach k in array array['admin','P1','G1','G1b','G2','G0'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'G%' then lower(k)||'-k4@example.invalid' end,case when k not like 'G%' then now() end,k like 'G%');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-k4@example.invalid') returning id into admin;
  foreach k in array array['S01','S02'] loop
    insert into public.students(name,created_by) values('테스트학생'||k,admin) returning id into s;
    insert into fx values(k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,k,'A반',true,admin);
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',admin,'{}',admin) returning id into e;
    insert into fx values('E'||k,e);
    insert into private.guardian_links(student_id,user_id,label,created_by)
      select s,pg_temp.f('P1')::uuid,'학부모 1',admin;
    insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,pg_temp.f('P1')::uuid,'test','{child_data}');
  end loop;
  insert into private.student_devices(user_id,student_id) values
    (pg_temp.f('G1')::uuid,pg_temp.f('S01')::uuid),(pg_temp.f('G2')::uuid,pg_temp.f('S02')::uuid);
end $$;

-- 실제 S2 출제 함수로 숙제를 낸다.
set local role authenticated;
do $$ declare base jsonb := jsonb_build_object('subject','math','instructions','안내','due_at',now()+interval '1 day','problems','[1,2]'::jsonb); begin
  perform pg_temp.be('admin');
  perform public.office_homework('assign',base||jsonb_build_object('title','사진','kind','photo','enrollment_ids',jsonb_build_array(pg_temp.f('ES01'))));
  perform public.office_homework('assign',base||jsonb_build_object('title','혼합','kind','mixed','enrollment_ids',jsonb_build_array(pg_temp.f('ES01')),
    'answer_key','{"version":1,"items":[{"no":1,"type":"choice","answer":"3","points":1},{"no":2,"type":"short","answer":["비밀정답"],"points":2}]}'::jsonb));
  perform public.office_homework('assign',base||jsonb_build_object('title','남의 것','kind','photo','enrollment_ids',jsonb_build_array(pg_temp.f('ES02'))));
end $$;
reset role;
insert into fx select case title when '사진' then 'photo' when '혼합' then 'mixed' else 'other' end,id::text from private.study_assignments;

set local role authenticated;
do $$ declare got jsonb; id jsonb; p1 text; p2 text; begin
  perform pg_temp.be('G0'); assert public.family_homework('list')='[]'::jsonb; perform pg_temp.reject('get','{}','학생 코드');
  perform pg_temp.be('P1'); assert public.family_homework('list')='[]'::jsonb, '학부모 화면은 K7';
  perform pg_temp.reject('submit','{}','학생 코드');

  perform pg_temp.be('G1');
  got := public.family_homework('list');
  assert jsonb_array_length(got)=2 and not exists(select 1 from jsonb_array_elements(got) x where x->>'title'='남의 것' or x ? 'answers');
  assert public.family_homework('get',jsonb_build_object('id',pg_temp.f('other')))='[]'::jsonb;
  got := public.family_homework('get',jsonb_build_object('id',pg_temp.f('mixed')));
  assert got::text not like '%비밀정답%' and not (got #> '{0,items,0}' ? 'answer'), '정답이 새어 나감';
  assert got #>> '{0,items,1,type}'='short';

  -- 답 입력형
  id := jsonb_build_object('id',pg_temp.f('mixed'),'revision',1);
  perform pg_temp.reject('submit',id,'하나 이상');
  perform pg_temp.reject('submit',id||'{"answers":{"1":"  "}}','하나 이상');
  perform pg_temp.reject('submit',id||'{"answers":{"9":"1"}}','문제 번호');
  perform pg_temp.reject('submit',id||'{"answers":{"1":3}}','문제 번호');
  perform pg_temp.reject('submit',id||'{"answers":[]}','답을 다시');
  perform pg_temp.reject('submit',id||'{"revision":"1","answers":{"1":"3"}}','다른 기기');
  perform pg_temp.reject('submit',id||jsonb_build_object('id',pg_temp.f('other'),'answers','{"1":"3"}'::jsonb),'열 수 없어요');
  assert public.family_homework('submit',id||'{"answers":{"1":" 3 ","2":""}}')->>'first'='true';
  got := public.family_homework('get',id)->0;
  assert got->'answers'='{"1":"3"}'::jsonb and got->>'submitted_at' is not null and got->>'graded'='false';
  perform pg_temp.reject('submit',id||'{"answers":{"1":"4"}}','다른 기기');
  assert public.family_homework('submit',id||'{"revision":2,"answers":{"1":"3","2":"x"}}')->>'first'='false', '채점 전에는 고쳐 낼 수 있다';

  -- 사진형
  id := jsonb_build_object('id',pg_temp.f('photo'),'revision',1);
  p1 := pg_temp.path('G1','photo'); p2 := pg_temp.path('G1','photo');
  perform pg_temp.reject('submit',id,'사진');
  perform pg_temp.reject('submit',id||jsonb_build_object('photo',p1),'사진');
  perform pg_temp.no_put('G1',pg_temp.path('G1','other'));
  perform pg_temp.no_put('G1',pg_temp.path('G2','photo'));
  perform pg_temp.no_put('G1',replace(p1,'.jpg','.png'));
  perform pg_temp.put('G1',p1); perform pg_temp.put('G1',p2);
  perform pg_temp.be('G2');
  assert not exists(select 1 from storage.objects), '남의 사진이 보임';
  perform pg_temp.no_put('G2',pg_temp.path('G2','photo'));
  perform pg_temp.be('G1');
  perform public.family_homework('submit',id||jsonb_build_object('photo',p1));
  delete from storage.objects;
  assert (select count(*) from storage.objects)=1 and exists(select 1 from storage.objects where name=p1), '제출한 사진은 못 지우고 남은 초안만 지운다';
  insert into fx values('p1',p1);

  -- 운영실(S4)이 같은 제출을 본다.
  perform pg_temp.be('admin');
  assert public.office_grading('photo',id||'{"revision":2,"index":0}')->>'path'=p1;
  assert exists(select 1 from storage.objects where name=p1), '선생님이 사진을 열 수 있다';
  assert public.office_grading('compare',jsonb_build_object('id',pg_temp.f('mixed'),'revision',3))->'wrong'='[2]'::jsonb;
  perform public.office_grading('grade',jsonb_build_object('id',pg_temp.f('mixed'),'revision',3,'wrong','[2]'::jsonb,'feedback','잘했어요'));
  perform pg_temp.be('G1');
  perform pg_temp.reject('submit',jsonb_build_object('id',pg_temp.f('mixed'),'revision',4,'answers','{"1":"3"}'::jsonb),'채점이 끝난');
  assert (public.family_homework('get',jsonb_build_object('id',pg_temp.f('mixed')))->0->>'graded')='true';
  perform pg_temp.be('P1'); assert not exists(select 1 from storage.objects), '학부모 사진 보기는 K7에서 정한다';
end $$;
reset role;

-- 새 코드로 다른 기기에 들어와도 제출한 사진이 보이고, 그대로 다시 낼 수 있다.
update private.student_devices set user_id=pg_temp.f('G1b')::uuid where user_id=pg_temp.f('G1')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('G1'); assert not exists(select 1 from storage.objects) and public.family_homework('list')='[]'::jsonb, '끊긴 기기';
  perform pg_temp.be('G1b'); assert (select count(*) from storage.objects)=1;
  perform public.family_homework('submit',jsonb_build_object('id',pg_temp.f('photo'),'revision',2,'photo',pg_temp.f('p1')));
end $$;
reset role;
update public.enrollments set status='ended' where id=pg_temp.f('ES01')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('G1b');
  perform pg_temp.no_put('G1b',pg_temp.path('G1b','photo'));
  perform pg_temp.reject('submit',jsonb_build_object('id',pg_temp.f('photo'),'revision',3,'photo',pg_temp.f('p1')),'수강 중');
end $$;
reset role;
select 'PASS: K4 list, no answer leak, answers, photo ownership, resubmit, reissued device, S4 handoff' as verification;
rollback;
