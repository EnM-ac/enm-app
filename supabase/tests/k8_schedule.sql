-- LOCAL ONLY. 운영 DB에서 실행하지 않는다. 빈 시험 DB에 K8까지와 supabase/schedule/k8_reports_on.sql을 적용한 뒤 실행한다.
begin;
set local plpgsql.check_asserts = on;
do $$ declare a uuid; s uuid; u uuid; begin
  insert into public.staff(name,role,subjects,email) values('테스트관리자','owner','{math}','admin-cron@example.invalid') returning id into a;
  insert into public.students(name,created_by) values('테스트학생1',a) returning id into s;
  insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',a,'{}',a);
  insert into auth.users(email,email_confirmed_at) values('parent-cron-'||s||'@example.invalid',now()) returning id into u;
  insert into private.guardian_links(student_id,user_id,label,created_by) values(s,u,'학부모 1',a);
  insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,u,'test','{child_data}');

  assert private.publish_due_reports('2026-05-31 21:59+09')=0, '22시 전에는 만들지 않고, 처음 켤 때 과거도 만들지 않는다';
  assert private.publish_due_reports('2026-05-31 22:30+09')=2, '일요일이면서 말일';
  assert private.publish_due_reports('2026-06-01 00:20+09')=0, '자정을 넘겨 다시 돌아도 그대로';
  assert private.publish_due_reports('2026-06-09 22:30+09')=1, '놓친 6월 7일';
  assert exists(select from private.study_reports where period='week' and period_end='2026-06-07');

  insert into public.students(name,created_by) values('테스트학생2',a) returning id into s;
  insert into public.enrollments(student_id,subject,teacher_id,settings_snapshot,created_by) values(s,'math',a,'{}',a);
  insert into auth.users(email,email_confirmed_at) values('parent-cron-'||s||'@example.invalid',now()) returning id into u;
  insert into private.guardian_links(student_id,user_id,label,created_by) values(s,u,'학부모 1',a);
  insert into private.guardian_consents(student_id,guardian_user_id,policy_version,items) values(s,u,'test','{child_data}');
  assert private.publish_due_reports('2026-06-10 22:30+09')=0, '새 학생에게 지난 리포트를 만들지 않는다';
  assert private.publish_due_reports('2026-06-15 00:20+09')=2, '자정을 넘겨도 일요일 리포트';
  assert not has_function_privilege('authenticated','private.publish_due_reports(timestamptz)','execute')
    and not has_function_privilege('anon','private.publish_due_reports(timestamptz)','execute');
end $$;
select 'PASS: K8 schedule, cutoff, midnight, catch-up, new student, no grant' as verification;
rollback;
