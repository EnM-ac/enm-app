-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 K6까지와 supabase/schedule/k6_push_on.sql을 적용한 뒤 실행한다.
-- net.http_post는 부른 기록을 net.calls(url text)에 남기는 가짜여야 한다.
begin;
set local plpgsql.check_asserts = on;
do $$ declare a uuid; s uuid; p uuid; session uuid; begin
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-wake@example.invalid') returning id into a;
  insert into auth.users(email,email_confirmed_at) values('parent-wake@example.invalid',now()) returning id into p;
  insert into auth.sessions(user_id) values(p) returning id into session;
  for n in 1..3 loop
    insert into public.students(name,created_by) values('테스트학생'||n,a) returning id into s;
    insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',a,'{}',a);
    insert into private.guardian_links(student_id,user_id,label,created_by) values(s,p,'학부모 1',a);
    insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,p,'test','{child_data}');
  end loop;
  perform private.publish_reports('2026-05-31');
  assert not exists(select 1 from net.calls), '받을 기기가 없으면 깨우지 않는다';
  delete from private.study_reports;
  insert into private.family_push_devices(endpoint,user_id,session_id,keys) values('https://fcm.googleapis.com/x',p,session,'{}');
  assert private.publish_reports('2026-05-31')=6;
  assert (select count(*) from private.family_push_events)=6;
  assert (select array_agg(url) from net.calls)=array['https://enm-parent.vercel.app/api/push'], '여러 명을 한 번에 저장해도 한 번만 깨운다';
end $$;
select 'PASS: K6 wake once per transaction, no device no call' as verification;
rollback;
