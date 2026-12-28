set local role authenticated;
do $$
declare
  data jsonb;
  lesson uuid;
  req jsonb;
begin
  perform pg_temp.be('math');
  req=jsonb_build_object('enrollment_id',pg_temp.f('enrollment_math'),'starts_at','2027-01-08T09:00Z','ends_at','2027-01-08T10:00Z','repeat_count',2,'request_id',gen_random_uuid());
  perform pg_temp.reject('office_core','session.bulk',req||jsonb_build_object('enrollment_id',pg_temp.f('enrollment_english')));
  perform public.office_core('session.bulk',req);
  perform public.office_core('session.bulk',req);
  data=public.office_core('load');
  assert jsonb_array_length(data->'sessions')=2;
  lesson=(data#>>'{sessions,0,id}')::uuid;
  req=jsonb_build_object('id',lesson,'revision',1,'status','completed','request_id',gen_random_uuid());
  perform pg_temp.be('english');
  perform pg_temp.reject('office_core','session.attendance',req);
  perform pg_temp.be('math');
  perform public.office_core('session.attendance',req);
  perform public.office_core('learning.journal.save',jsonb_build_object('session_id',lesson,'revision',0,'progress','진도','request_id',gen_random_uuid()));
  assert jsonb_array_length(public.office_core('load')->'lesson_journals')=1;
  perform pg_temp.reject('office_core','material.create','{"subject":"english","title":"예시"}'::jsonb);
  perform public.office_core('material.create','{"subject":"math","title":"예시"}'::jsonb);
  assert jsonb_array_length(public.office_core('load')->'materials')=1;
  perform pg_temp.reject('office_core','money.post');
  perform pg_temp.reject('office_core','cs.ticket.save');
  perform pg_temp.reject('office_core','settings.publish');
  perform pg_temp.be('english');
  assert public.office_core('load')->'sessions'='[]'::jsonb;
  perform pg_temp.be('admin');
  assert jsonb_array_length(public.office_core('load')->'sessions')=2;
  assert jsonb_array_length(public.office_core('load')->'materials')=1;
end $$;
reset role;
