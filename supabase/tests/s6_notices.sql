-- S1의 임시 계정·수강을 사용한다. 발행이 거절되면 수신자가 없는 전체 공지도 남지 않아야 한다.
set local role authenticated;
do $$
declare
  base jsonb := '{"subject":"math","title":"수업 안내","body":"연습장을 준비해 주세요."}';
  single_target jsonb := jsonb_build_object('target','student','student_id',pg_temp.f('student_S01'),
    'request_id',gen_random_uuid(),'title','학생 공지');
  items jsonb;
begin
  perform pg_temp.be('math');
  perform pg_temp.reject('office_notices','publish',base||'{"target":"all","subject":null}'::jsonb);
  perform pg_temp.reject('office_notices','publish',base||'{"target":"subject","subject":"english"}'::jsonb);
  perform pg_temp.reject('office_notices','publish',base||jsonb_build_object('target','student','student_id',pg_temp.f('student_S02')));
  perform pg_temp.reject('office_notices','publish',base||'{"target":"class","class_name":"없는 반"}'::jsonb);
  perform pg_temp.reject('office_notices','publish',base||'{"target":"student"}'::jsonb);
  assert public.office_notices('list')='[]'::jsonb;
  assert public.office_notices('publish',base||single_target)='{"count":1}'::jsonb;
  assert public.office_notices('publish',base||single_target)='{"count":1}'::jsonb;
  perform pg_temp.reject('office_notices','publish',base||single_target||'{"title":"다른 요청"}'::jsonb);
  perform public.office_notices('publish',base||'{"target":"class","title":"반 공지","class_name":"A"}'::jsonb);
  perform public.office_notices('publish',base||'{"target":"subject"}'::jsonb);
  items := public.office_notices('list');
  assert jsonb_array_length(items)=3 and items#>>'{0,published_at}' is not null;

  perform pg_temp.be('english');
  assert public.office_notices('list')='[]'::jsonb;
  perform pg_temp.be('admin');
  perform public.office_notices('publish',base||'{"target":"all","title":"전체 공지","subject":null}'::jsonb);
  assert jsonb_array_length(public.office_notices('list'))=4;
  perform pg_temp.be('S01');
  perform pg_temp.reject('office_notices','list');
  perform pg_temp.reject('office_notices','publish',base||single_target);
  perform pg_temp.be('parent');
  perform pg_temp.reject('office_notices','list');
end $$;
reset role;

do $$ begin
  assert (select count(*) from private.notices)=4;
  assert (select count(*) from private.notice_recipients r join private.notices n on n.id=r.notice_id
    where n.title='학생 공지')=1;
  assert not exists(select from private.notice_recipients r join private.notices n on n.id=r.notice_id
    join public.enrollments e on e.id=r.enrollment_id
    left join private.student_profiles p on p.student_id=e.student_id
    where n.title='반 공지' and p.class_name is distinct from 'A');
  assert (select count(*) from private.notice_recipients r join private.notices n on n.id=r.notice_id
    where n.subject='math' and r.enrollment_id=pg_temp.f('enrollment_math')::uuid)=3;
  assert not exists(select from private.notice_recipients r join private.notices n on n.id=r.notice_id
    where n.subject='math' and r.enrollment_id=pg_temp.f('enrollment_english')::uuid);
  assert (select count(*) from private.notice_recipients r join private.notices n on n.id=r.notice_id
    where n.subject is null and r.enrollment_id in (
      pg_temp.f('enrollment_math')::uuid,pg_temp.f('enrollment_english')::uuid))=2;
end $$;
