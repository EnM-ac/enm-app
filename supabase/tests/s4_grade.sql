-- Requires s1_access and s2_assign. This creates local storage metadata only.
set local role authenticated;
do $$
declare
  path text := pg_temp.f('S01')||'/'||pg_temp.f('photo')||'/'||gen_random_uuid()::text||'.jpg';
  request jsonb := jsonb_build_object('id',pg_temp.f('photo'),'revision',2,'index',0);
  grade jsonb := jsonb_build_object('id',pg_temp.f('choice'),'revision',2,'wrong','[3]'::jsonb,'feedback','다시 풀어 보세요.');
  mixed jsonb := jsonb_build_object('id',pg_temp.f('mixed'),'revision',2);
  short jsonb := jsonb_build_object('id',pg_temp.f('short'),'revision',2);
  item jsonb;
begin
  perform pg_temp.be('math');
  perform pg_temp.reject('office_grading','grade',grade||'{"revision":1}'::jsonb);
  perform pg_temp.be('S01');
  insert into storage.objects(bucket_id,name,owner_id,metadata)
    values('study-work',path,pg_temp.f('S01'),'{"mimetype":"image/jpeg","size":4096}');
  perform pg_temp.be('math');
  assert not exists(select from storage.objects where name=path), 'unsubmitted photo';
  perform pg_temp.be('S01');
  perform public.study('submit',jsonb_build_object('id',pg_temp.f('photo'),'revision',1,
    'photos',jsonb_build_array(path),'solution','풀이'));
  perform public.study('submit',jsonb_build_object('id',pg_temp.f('choice'),'revision',1,
    'answers','{"1":"3","3":"1"}'::jsonb));
  perform pg_temp.reject('office_grading','grade',grade);
  perform pg_temp.reject('office_grading','compare',grade);
  perform pg_temp.be('S02');
  perform public.study('submit',mixed||'{"revision":1,"answers":{"1":"2","2":" HaD GoNe "}}'::jsonb);
  perform pg_temp.reject('office_grading','compare',mixed);
  perform public.study('submit',short||'{"revision":1,"answers":{"2":"had gone"}}'::jsonb);
  perform pg_temp.be('english');
  assert public.office_grading('compare',mixed)='{"wrong":[1]}'::jsonb;
  assert public.office_grading('compare',short)='{"wrong":[]}'::jsonb;
  perform public.office_grading('grade',short||'{"wrong":[],"feedback":""}'::jsonb);
  perform pg_temp.reject('office_grading','grade',grade);
  perform pg_temp.reject('office_grading','compare',grade);
  perform pg_temp.reject('office_grading','photo',request);
  assert not exists(select from storage.objects where name=path), 'cross-subject photo access';
  perform pg_temp.be('math');
  perform pg_temp.reject('office_grading','compare',mixed);
  assert exists(select from storage.objects where name=path), 'submitted photo unavailable';
  assert public.office_grading('photo',request)->>'path'=path;
  perform pg_temp.reject('office_grading','photo',request||'{"index":1}'::jsonb);
  perform pg_temp.reject('office_grading','photo',request||'{"revision":1}'::jsonb);
  perform pg_temp.reject('office_grading','compare',request);
  perform public.office_grading('grade',request||'{"wrong":[1],"feedback":""}'::jsonb);
  assert public.office_grading('compare',grade)='{"wrong":[3]}'::jsonb;
  perform pg_temp.reject('office_grading','grade',grade||'{"wrong":[5]}'::jsonb);
  perform pg_temp.reject('office_grading','grade',grade||'{"wrong":[1,1]}'::jsonb);
  perform public.office_grading('grade',grade);
  perform pg_temp.reject('office_grading','grade',grade);
  perform public.office_grading('grade',grade||'{"revision":3}'::jsonb);
  perform pg_temp.be('S01');
  select a into item from jsonb_array_elements(public.study('load')->'assignments') a
    where a->>'id'=pg_temp.f('choice');
  assert item->>'revision'='4' and item->'wrong'='[3]'::jsonb and item->>'graded_at' is not null;
  assert item->>'feedback'=grade->>'feedback' and item->'answers'='{"1":"3","3":"1"}'::jsonb;
  assert not (item ? 'answer_key');
  perform pg_temp.be('parent');
  perform pg_temp.reject('office_grading','photo',request);
  assert not exists(select from storage.objects where name=path);
  perform pg_temp.be('S02');
  assert public.study('load')::text !~ 'answer_key|went';
end $$;
reset role;
do $$
begin
  assert (select private.office_wrong_numbers(answer_key,'{"1":"3","2":" WENT "}') from private.office_answer_keys
    where assignment_id=pg_temp.f('mixed')::uuid) = '{}'::int[];
  assert (select private.office_wrong_numbers(answer_key,'{"2":"had  gone"}') from private.office_answer_keys
    where assignment_id=pg_temp.f('mixed')::uuid) = array[1,2];
  assert (select count(*) from private.study_comments where assignment_id=pg_temp.f('choice')::uuid)=1,
    'duplicate comments after regrading';
  assert exists(select from private.study_comments c join private.study_assignments h on h.id=c.assignment_id
    where c.assignment_id=pg_temp.f('choice')::uuid and c.author_id=pg_temp.f('staff_math')::uuid
    and c.body=h.feedback and c.enrollment_id=h.enrollment_id);
end $$;
