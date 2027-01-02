-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 K12까지와 K17을 적용한 뒤 실행한다. 가상 데이터만 만들고 끝에 되돌린다.
begin;
set local plpgsql.check_asserts = on;
create temp table fx (k text primary key, v text not null) on commit drop;
grant select on fx to authenticated;
create function pg_temp.f(text) returns text language sql stable as $$ select v from pg_temp.fx where k=$1 $$;
create function pg_temp.be(who text) returns void language plpgsql as $$ begin
  assert pg_temp.f(who) is not null, 'unknown account '||who;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.f(who),'role','authenticated')::text,true);
end $$;
create function pg_temp.del(who text, rev integer default 1) returns jsonb language sql as $$
  select public.office_student_delete('student.delete',jsonb_build_object('student_id',pg_temp.f(who),'revision',rev)) $$;
-- 거절된 이유에 들어 있어야 할 말까지 본다.
create function pg_temp.refuse(who text, word text, rev integer default 1) returns void language plpgsql as $$ begin
  begin perform pg_temp.del(who,rev);
  exception when raise_exception or insufficient_privilege then
    assert position(word in sqlerrm)>0, who||': '||sqlerrm; return; end;
  raise exception '삭제되면 안 되는데 됨: %',who;
end $$;
-- 학생 번호가 남은 표. 작업 기록은 일부러 남긴다.
create function pg_temp.left_in(who text) returns text language plpgsql as $$
declare t text; n bigint; r text := ''; begin
  for t in select format('%I.%I',s.nspname,c.relname) from pg_class c join pg_namespace s on s.oid=c.relnamespace
      where s.nspname in ('public','private') and c.relkind in ('r','p') order by 1 loop
    execute format('select count(*) from %s x where position($1 in x::text)>0',t) into n using pg_temp.f(who);
    if n>0 then r := r||t||' '; end if;
  end loop; return btrim(r); end $$;

do $$
declare k text; u uuid; s uuid; e uuid; admin uuid; teacher uuid; begin
  foreach k in array array['admin','teacher','P1','D1','D2'] loop
    u := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at,is_anonymous)
      values(u,case when k not like 'D%' then lower(k)||'-k17@example.invalid' end,case when k not like 'D%' then now() end,k like 'D%');
    insert into fx values(k,u);
  end loop;
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{english,math}','admin-k17@example.invalid') returning id into admin;
  insert into public.staff(name,role,subjects,email) values('테스트강사','teacher','{math}','teacher-k17@example.invalid') returning id into teacher;
  -- 1번은 기록 없음(두 과목, 학부모 연결), 2번은 그대로 남아야 하는 학생, 나머지는 기록이 하나씩 있다.
  foreach k in array array['1','2','sess','money','cs','task','thread','comment','note'] loop
    insert into public.students(name,grade,created_by) values('테스트학생'||k,'중2',admin) returning id into s;
    insert into fx values('S'||k,s);
    insert into private.student_profiles(student_id,code,class_name,under_14,created_by) values(s,'S'||(700+(select count(*) from fx)),'A반',true,admin);
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',teacher,'{}',admin) returning id into e;
    insert into fx values('E'||k,e);
    if k in ('1','2') then
      insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'english',admin,'{}',admin);
      insert into private.guardian_links(student_id,user_id,label,created_by) values(s,pg_temp.f('P1')::uuid,'학부모 1',admin);
      insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,pg_temp.f('P1')::uuid,'test','{child_data}');
      insert into private.student_devices(user_id,student_id) values(pg_temp.f('D'||k)::uuid,s);
      insert into private.student_codes(student_id,code) values(s,'000000000'||k);
      insert into private.office_parent_invites(student_id,token_hash,issued_by) values(s,sha256(k::bytea),admin);
      insert into private.study_reports(student_id,period,period_start,period_end) values(s,'week','2026-12-21','2026-12-27');
      insert into private.rpc_requests(id,staff_id,action,payload_hash,response)
        values(gen_random_uuid(),admin,'student.save','x',jsonb_build_object('data',jsonb_build_object('id',s)));
    end if;
  end loop;
  e := pg_temp.f('Emoney')::uuid;
  insert into public.money_entries(student_id,enrollment_id,kind,amount_krw,note,settings_snapshot,created_by) values(pg_temp.f('Smoney')::uuid,e,'charge',1000,'','{}',admin);
  insert into public.cs_tickets(student_id,contact_name,contact_phone,subject,summary,created_by) values(pg_temp.f('Scs')::uuid,'','','시험','시험',admin);
  insert into private.study_assignments(enrollment_id,title,problems,due_at) values(pg_temp.f('Etask')::uuid,'시험 숙제','{1}',now()+interval '1 day');
  insert into private.study_threads(enrollment_id,student_id,teacher_id,subject,title) values(pg_temp.f('Ethread')::uuid,pg_temp.f('Sthread')::uuid,teacher,'math','시험 질문');
  insert into private.study_comments(enrollment_id,author_id,body) values(pg_temp.f('Ecomment')::uuid,teacher,'시험 코멘트');
  insert into private.study_reports(student_id,period,period_start,period_end,teacher_note) values(pg_temp.f('Snote')::uuid,'week','2026-12-21','2026-12-27','의견');
  insert into public.lesson_credits(id,enrollment_id) values(pg_temp.f('D1')::uuid,pg_temp.f('Esess')::uuid);
  insert into public.sessions(enrollment_id,student_id,teacher_id,subject,starts_at,ends_at,status,credit_id,settings_snapshot,created_by)
    values(pg_temp.f('Esess')::uuid,pg_temp.f('Ssess')::uuid,teacher,'math',now()+interval '1 day',now()+interval '25 hours','scheduled',pg_temp.f('D1')::uuid,'{}',admin);
end $$;

set local role authenticated;
do $$ declare k text; begin
  perform pg_temp.be('teacher'); perform pg_temp.refuse('S1','관리자');
  perform pg_temp.be('P1'); perform pg_temp.refuse('S1','');
  perform pg_temp.be('D1'); perform pg_temp.refuse('S1','');
  perform pg_temp.be('admin');
  perform pg_temp.refuse('S1','새로고침',2);
  foreach k in array array['sess','money','cs','task','thread','comment','note'] loop perform pg_temp.refuse('S'||k,'종료'); end loop;
  assert pg_temp.del('S1')='{"ok":true}', '기록 없는 학생은 지운다';
  perform pg_temp.refuse('S1','이미 삭제한');
end $$;
reset role;
do $$ begin
  assert pg_temp.left_in('S1')='public.audit_log', '남은 곳: '||pg_temp.left_in('S1');
  assert (select details ? 'code' and not details ? 'name' from public.audit_log where action='office.student_delete'), '작업 기록에는 코드만';
  assert not exists(select 1 from auth.users where id=pg_temp.f('D1')::uuid), '학생 기기 계정은 지운다';
  assert exists(select 1 from auth.users where id=pg_temp.f('P1')::uuid), '학부모 계정은 남긴다';
  assert exists(select 1 from auth.users where id=pg_temp.f('D2')::uuid) and (select count(*)=2 from public.enrollments where student_id=pg_temp.f('S2')::uuid)
    and exists(select 1 from private.guardian_links where student_id=pg_temp.f('S2')::uuid)
    and exists(select 1 from private.student_codes where student_id=pg_temp.f('S2')::uuid), '다른 학생은 그대로';
  assert (select count(*) from public.students where id in (select v::uuid from fx where k like 'S%'))=8, '나머지 학생은 그대로';
end $$;
set local role anon;
do $$ begin
  begin perform public.office_student_delete('student.delete','{}'); exception when insufficient_privilege then return; end;
  assert false, '로그인하지 않은 요청이 통과함';
end $$;
reset role;
select 'PASS: K17 delete empty student, keep records, guardians, other students, denied access' as verification;
rollback;
