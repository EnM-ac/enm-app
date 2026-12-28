-- S1의 임시 계정으로 K8 생성 전 발행·미발행 리포트를 검수한다.
savepoint test_reports;
do $$
declare sid uuid := pg_temp.f('student_S01'); rid uuid;
begin
  -- 두 과목을 모두 듣는 S01. 과목이 없는 통합 리포트는 관리자에게만 보인다.
  insert into public.enrollments(student_id,teacher_id,subject,settings_snapshot,created_by)
    values(sid,pg_temp.f('staff_english')::uuid,'english','{}',pg_temp.f('staff_admin')::uuid);
  insert into private.study_reports(student_id,period,period_start,period_end,stats,published_at)
    values(sid,'week','2026-12-21','2026-12-27','{"subject":"math","hidden":"OTHER_STATS"}',now())
    returning id into rid;
  insert into fixture values('report_math',rid);
  insert into private.study_reports(student_id,period,period_start,period_end)
    values(sid,'month','2026-12-01','2026-12-31') returning id into rid;
  insert into fixture values('report_shared',rid);
  insert into private.study_reports(student_id,period,period_start,period_end)
    values(pg_temp.f('student_S02')::uuid,'week','2026-12-21','2026-12-27');
end $$;
set local role authenticated;
do $$
declare
  items jsonb;
  edit jsonb := jsonb_build_object('id',pg_temp.f('report_math'),'revision',1,'teacher_note','풀이 과정을 정리했어요.');
begin
  perform pg_temp.be('admin');
  assert jsonb_array_length(public.office_reports('list'))=3;

  perform pg_temp.be('math');
  items := public.office_reports('list');
  assert jsonb_array_length(items)=1 and items#>>'{0,id}'=pg_temp.f('report_math');
  assert items#>>'{0,teacher_note}'='' and items#>>'{0,published_at}' is not null;
  assert items::text !~ 'OTHER_STATS';
  perform pg_temp.reject('office_reports','note',edit||jsonb_build_object('id',pg_temp.f('report_shared')));
  perform pg_temp.reject('office_reports','note',edit||jsonb_build_object('teacher_note',E'두\n줄'));
  perform pg_temp.reject('office_reports','note',edit||jsonb_build_object('teacher_note',repeat('가',501)));
  perform public.office_reports('note',edit);
  perform pg_temp.reject('office_reports','note',edit);
  items := public.office_reports('list');
  assert items#>>'{0,teacher_note}'=edit->>'teacher_note' and items#>>'{0,revision}'='2';

  perform pg_temp.be('english');
  items := public.office_reports('list');
  assert jsonb_array_length(items)=1 and items#>>'{0,subject}'='english';
  assert items#>>'{0,student_id}'=pg_temp.f('student_S02');
  perform pg_temp.reject('office_reports','note',edit||'{"revision":2}'::jsonb);
  perform pg_temp.be('parent');
  perform pg_temp.reject('office_reports','list');
  perform pg_temp.reject('office_reports','note',edit||'{"revision":2}'::jsonb);
end $$;
reset role;

do $$ begin
  assert exists(select from private.study_reports where id=pg_temp.f('report_math')::uuid
    and note_by=pg_temp.f('staff_math')::uuid and teacher_note='풀이 과정을 정리했어요.' and published_at is not null);
end $$;
set local role authenticated;
do $$ begin
  perform pg_temp.be('math');
  perform public.office_reports('note',jsonb_build_object('id',pg_temp.f('report_math'),'revision',2,'teacher_note',''));
  assert public.office_reports('list')#>>'{0,published_at}' is not null;
  assert public.office_reports('list')#>>'{0,teacher_note}'='';
end $$;
reset role;
rollback to test_reports;
release savepoint test_reports;
