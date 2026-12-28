-- In the local s1_access.sql transaction. Keep these assignments for s4_grade.sql.
set local role authenticated;
do $$
declare
  math_id text := pg_temp.f('enrollment_math');
  english_id text := pg_temp.f('enrollment_english');
  p jsonb := jsonb_build_object('subject','math','enrollment_ids',jsonb_build_array(math_id),
    'title','연산','instructions','풀이를 확인해요.','due_at',now()+interval '1 day',
    'kind','choice','problems','[1,3]'::jsonb,'answer_key',
    '{"version":1,"items":[{"no":1,"type":"choice","answer":"3","points":1},
                          {"no":3,"type":"choice","answer":"5","points":1}]}'::jsonb);
  r jsonb;
begin
  perform pg_temp.be('S01');
  perform pg_temp.reject('office_homework','list');
  perform pg_temp.reject('office_homework','assign',p);
  perform pg_temp.be('english');
  perform pg_temp.reject('office_homework','assign',p);
  perform pg_temp.be('math');
  perform pg_temp.reject('office_homework','assign',p||jsonb_build_object('enrollment_ids',jsonb_build_array(math_id,english_id)));
  perform pg_temp.reject('office_homework','assign',p||jsonb_build_object('enrollment_ids',jsonb_build_array(math_id,math_id)));
  perform pg_temp.reject('office_homework','assign',p||jsonb_build_object('due_at',now()-interval '1 day'));
  perform pg_temp.reject('office_homework','assign',p||'{"problems":[1,1]}'::jsonb);
  perform pg_temp.reject('office_homework','assign',p||'{"problems":[1,2]}'::jsonb);
  perform pg_temp.reject('office_homework','assign',p||'{"kind":"photo"}'::jsonb);
  perform pg_temp.reject('office_homework','assign',p||'{"answer_key":null}'::jsonb);
  assert public.office_homework('list') = '[]'::jsonb, 'invalid recipients must roll back the whole batch';

  r := public.office_homework('assign',p||jsonb_build_object('request_id',pg_temp.f('staff_math')));
  assert public.office_homework('assign',p||jsonb_build_object('request_id',pg_temp.f('staff_math')))=r;
  assert r='{"count":1}'::jsonb;
  r := public.office_homework('assign',p||'{"title":"풀이 사진","kind":"photo","answer_key":null}'::jsonb);
  assert r='{"count":1}'::jsonb;
  r := public.office_homework('list');
  assert jsonb_array_length(r)=2 and not exists(
    select 1 from jsonb_array_elements(r) h where h ?| array['answer_key','photos'] or h->'answers'<>'{}'::jsonb);
  insert into fixture select h->>'kind',h->>'id' from jsonb_array_elements(r) h;

  perform pg_temp.be('english');
  assert public.office_homework('list')='[]'::jsonb;
  p := p||jsonb_build_object('subject','english','enrollment_ids',jsonb_build_array(english_id),
    'title','문법','kind','short','problems','[2]'::jsonb,'answer_key',
    '{"version":1,"items":[{"no":2,"type":"short","answer":["went","had gone"],"points":1}]}'::jsonb);
  perform pg_temp.reject('office_homework','assign',jsonb_set(p,'{answer_key,items,0,answer}','[""]'));
  perform public.office_homework('assign',p);
  r := public.office_homework('list');
  assert jsonb_array_length(r)=1 and r#>>'{0,kind}'='short';
  insert into fixture values('short',r#>>'{0,id}');
  perform pg_temp.be('admin');
  assert jsonb_array_length(public.office_homework('list'))=3;

  perform pg_temp.be('S02');
  r := public.study('load');
  assert jsonb_array_length(r->'assignments')=1 and r#>>'{assignments,0,id}'=pg_temp.f('short');
  assert r#>'{assignments,0,answers}'='{}'::jsonb and r::text !~ 'answer_key|went|had gone';
  assert public.portals('load')::text !~ 'answer_key|went|had gone';
  begin perform 1 from private.office_answer_keys; raise exception 'direct key read';
  exception when insufficient_privilege then null; end;
  perform pg_temp.be('S01');
  assert jsonb_array_length(public.study('load')->'assignments')=2;
end $$;
reset role;

-- F1 example with an independently weighted short answer.
set local role authenticated;
do $$
declare
  p jsonb := jsonb_build_object('subject','english','enrollment_ids',jsonb_build_array(pg_temp.f('enrollment_english')),
    'title','혼합형','instructions','','due_at',now()+interval '1 day',
    'kind','mixed','problems','[1,2]'::jsonb,'answer_key',
    '{"version":1,"items":[{"no":1,"type":"choice","answer":"3","points":1},
      {"no":2,"type":"short","answer":["went","had gone"],"points":2}]}'::jsonb);
  visible jsonb;
  bad jsonb;
begin
  perform pg_temp.be('english');
  perform pg_temp.reject('office_homework','assign',p||'{"kind":"choice"}'::jsonb);
  perform pg_temp.reject('office_homework','assign',p#-'{answer_key,items,1,type}');
  perform pg_temp.reject('office_homework','assign',p#-'{answer_key,items,0,points}');
  perform pg_temp.reject('office_homework','assign',jsonb_set(p,'{answer_key,items,0,type}','"photo"'));
  for bad in select value from jsonb_array_elements('[0,101,-1,1.5,null,"2",true]'::jsonb) loop
    perform pg_temp.reject('office_homework','assign',jsonb_set(p,'{answer_key,items,1,points}',bad));
  end loop;
  assert public.office_homework('assign',p)='{"count":1}'::jsonb;
  select h into strict visible from jsonb_array_elements(public.office_homework('list')) h where h->>'kind'='mixed';
  assert visible->'items'='[{"no":1,"type":"choice","points":1},{"no":2,"type":"short","points":2}]'::jsonb;
  assert visible::text !~ 'answer_key|had gone|went';
  insert into fixture values('mixed',visible->>'id');
  perform pg_temp.be('S02');
  assert public.study('load')::text !~ 'answer_key|had gone|went';
  perform pg_temp.be('S01');
  assert not exists(select from jsonb_array_elements(public.study('load')->'assignments') h where h->>'id'=pg_temp.f('mixed'));
end $$;
reset role;
