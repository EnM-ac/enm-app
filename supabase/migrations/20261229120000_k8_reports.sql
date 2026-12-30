-- K8. 주간·월간 리포트 생성과 학부모 열람. K7 뒤에 적용한다. 표는 바꾸지 않고 함수 두 개만 더한다.
-- 예약 실행은 여기서 켜지 않는다. 생성 함수는 앱에서 부를 수 없고 DB 관리자만 실행한다.
begin;
set local lock_timeout = '5s';

-- D2(12/22): 주간은 일요일, 월간은 말일에 발행하고 의견이 없어도 발행한다.
-- 매일 불러도 된다. 일요일도 말일도 아니면 0을 돌려준다. 날짜를 주면 놓친 날을 다시 만들 수 있다.
-- 숙제는 기한이 앞 기간 마지막 날 22시(한국) 뒤부터 이번 마지막 날 22시까지인 것을 센다.
-- 그래서 22시 뒤에 언제 실행해도 대상이 같고, 빠지거나 두 번 세는 숙제가 없다.
create function private.publish_reports(day date default (clock_timestamp() at time zone 'Asia/Seoul')::date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  made integer;
begin
  if day is null or clock_timestamp() < (day+time '22:00') at time zone 'Asia/Seoul' then
    raise exception '리포트는 마지막 날 22시부터 만들 수 있어요.';
  end if;
  insert into private.study_reports(student_id,period,period_start,period_end,stats,published_at)
  select t.id,p.period,p.first,day,
    jsonb_build_object('subjects',coalesce(s.subjects,'{}'::jsonb),'comments',coalesce(s.comments,'[]'::jsonb)),clock_timestamp()
  from public.students t
  cross join (
    select 'week' as period,day-6 as first where extract(isodow from day)=7
    union all
    select 'month',date_trunc('month',day::timestamp)::date where extract(day from day+1)=1
  ) p
  -- 발행 때의 값을 저장한다. 뒤에 채점을 고쳐도 이미 낸 리포트는 바뀌지 않는다.
  cross join lateral (
    -- 최상위에 subject를 두지 않는다. S5는 그 값을 리포트 전체의 과목으로 읽는다.
    select jsonb_object_agg(x.subject,x.numbers) as subjects,
      (select jsonb_agg(c order by c->>'due_at',c->>'id') from jsonb_array_elements(jsonb_path_query_array(jsonb_agg(x.comments),'$[*][*]')) c) as comments
    from (
      select e.subject,jsonb_build_object('assigned',count(*),'submitted',count(a.submitted_at),
          'late',count(*) filter (where a.submitted_at>a.due_at),'graded',count(a.graded_at),
          'questions',coalesce(sum(cardinality(a.problems)) filter (where a.graded_at is not null),0),
          'correct',coalesce(sum(cardinality(a.problems)-cardinality(a.wrong)) filter (where a.graded_at is not null),0),
          'earned',sum(k.earned),'total',sum(k.total)) as numbers,
        coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'subject',e.subject,'due_at',a.due_at))
          filter (where a.graded_at is not null and a.feedback ~ '[^[:space:]]'),'[]'::jsonb) as comments
      from private.study_assignments a
      join public.enrollments e on e.id=a.enrollment_id
      cross join lateral (
        -- family_results와 같은 계산
        select sum((q->>'points')::integer) as total,
          sum(case when (q->>'no')::integer=any(a.wrong) then 0 else (q->>'points')::integer end) as earned
        from private.office_answer_keys o, jsonb_array_elements(o.answer_key->'items') q
        where o.assignment_id=a.id and a.graded_at is not null
      ) k
      where e.student_id=t.id and (a.submitted_at is not null or e.status='active')
        and a.due_at>(p.first-1+time '22:00') at time zone 'Asia/Seoul'
        and a.due_at<=(day+time '22:00') at time zone 'Asia/Seoul'
      group by e.subject
    ) x
  ) s
  -- family_reports와 같은 조건. 동의가 없거나 철회된 학생은 학부모에게 보일 수 없으므로 만들지도 않는다.
  where t.status='active' and exists(select 1 from public.enrollments e where e.student_id=t.id and e.status='active')
    and private.family_consented(t.id)
  -- 다시 실행해도 이미 있는 리포트와 선생님 의견(S5)은 건드리지 않는다.
  on conflict (student_id,period,period_start) do nothing;
  get diagnostics made = row_count;
  return made;
end $$;
revoke all on function private.publish_reports(date) from public, anon, authenticated;

-- 연결되고 동의한 자녀의 발행된 리포트만 이름(실명)과 함께 돌려준다. 자녀마다 최근 60개.
create function public.family_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())) then
    raise exception '다시 로그인해 주세요.';
  end if;
  if private.family_student(me) is not null or not private.study_verified(me) then return '[]'; end if;

  return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'reports',r.items) order by t.name,t.id)
    from private.guardian_links g
    join public.students t on t.id=g.student_id
    cross join lateral (
      select coalesce(jsonb_agg(x.item order by x.period_end desc,x.period),'[]'::jsonb) as items from (
        select s.period_end,s.period,jsonb_build_object('id',s.id,'period',s.period,'period_start',s.period_start,
            'period_end',s.period_end,'note',s.teacher_note,
            'subjects',coalesce(s.stats->'subjects','{}'::jsonb),'comments',coalesce(s.stats->'comments','[]'::jsonb)) as item
        from private.study_reports s where s.student_id=t.id and s.published_at<=clock_timestamp()
        order by s.period_end desc,s.period limit 60
      ) x
    ) r
    where g.user_id=me and t.status='active' and private.family_consented(t.id)),'[]'::jsonb);
end $$;
revoke all on function public.family_reports() from public, anon, authenticated;
grant execute on function public.family_reports() to authenticated;
commit;
