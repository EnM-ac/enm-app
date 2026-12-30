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

-- K8 모양으로 발행한 스냅샷과 수강 변경을 분리해 시험한다.
do $$ declare new_id uuid; begin
  update private.study_reports set stats='{
    "subjects":{"math":{"assigned":4,"submitted":2,"graded":1,"correct":1,"questions":2,"earned":1,"total":2},
                "english":{"assigned":2,"submitted":1,"graded":1,"late":1}},
    "comments":[{"title":"HIDDEN_COMMENT"}]
  }' where id=pg_temp.f('report_shared')::uuid;
  update private.study_reports set stats='{
    "subjects":{"english":{"assigned":3,"submitted":2,"late":1,"graded":1,"correct":0,"questions":2,
                       "earned":null,"total":null,"feedback":"HIDDEN_FEEDBACK"}},
    "comments":[{"title":"HIDDEN_COMMENT"}]
  }' where student_id=pg_temp.f('student_S02')::uuid;
  -- 현재 영어를 수강하지만 아래 스냅샷은 수학 과목의 기존 기록이다.
  insert into private.study_reports(student_id,period,period_start,period_end,stats,teacher_note)
    values(pg_temp.f('student_S02')::uuid,'month','2026-11-01','2026-11-30',
      '{"subjects":{"math":{"assigned":1,"submitted":1,"graded":1}}}', 'OLD_MATH_NOTE') returning id into new_id;
  insert into fixture values('report_stale',new_id);
  assert private.office_report_summary('{"english":{"assigned":{"payload":"SECRET"},"submitted":0,"earned":-1,"total":"15"},
      "anything":{"assigned":15}}')='{"english":{"submitted":0}}'::jsonb;
  assert private.office_report_summary('{}')='{}'::jsonb;
  assert private.office_report_summary('null') is null;
  assert not has_function_privilege('authenticated','private.office_report_summary(jsonb)','EXECUTE');
end $$;
set local role authenticated;
do $$ declare rows jsonb; one jsonb; begin
  perform pg_temp.be('admin');
  rows:=public.office_reports('list');
  select x into strict one from jsonb_array_elements(rows) x where x->>'id'=pg_temp.f('report_shared');
  assert one->>'subject' is null and one#>>'{subjects,math,earned}'='1' and one#>>'{subjects,english,late}'='1';
  assert rows::text !~ 'HIDDEN_|OTHER_STATS';
  perform public.office_reports('note',jsonb_build_object('id',pg_temp.f('report_shared'),'teacher_note','통합 의견','revision',1));

  perform pg_temp.be('english');
  rows:=public.office_reports('list');
  assert jsonb_array_length(rows)=1 and rows#>'{0,subjects}'=
    '{"english":{"assigned":3,"submitted":2,"late":1,"graded":1,"correct":0,"questions":2}}'::jsonb;
  assert rows::text !~ 'HIDDEN_|OLD_MATH_NOTE|통합 의견|math';
  perform pg_temp.reject('office_reports','note',jsonb_build_object('id',pg_temp.f('report_stale'),'teacher_note','거절','revision',1));
  perform pg_temp.be('math');
  rows:=public.office_reports('list');
  assert jsonb_array_length(rows)=1 and rows#>>'{0,id}'=pg_temp.f('report_math');
  assert rows#>'{0,subjects}'='null'::jsonb and rows::text !~ '통합 의견';
end $$;
reset role;

-- 두 과목 수강생은 이번에 숙제가 한 과목뿐이어도 통합 의견을 강사에게 노출하지 않는다.
update private.study_reports set stats='{"subjects":{"english":{"assigned":1,"submitted":0,"graded":0}}}'
  where id=pg_temp.f('report_shared')::uuid;
set local role authenticated;
do $$ begin
  perform pg_temp.be('english');
  assert public.office_reports('list')::text !~ '통합 의견';
  perform pg_temp.reject('office_reports','note',jsonb_build_object('id',pg_temp.f('report_shared'),'teacher_note','거절','revision',2));
end $$;
reset role;
rollback to test_reports;
release savepoint test_reports;
